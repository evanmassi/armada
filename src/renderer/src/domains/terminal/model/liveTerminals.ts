import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import type { Unsubscribe } from '@shared/armadaApi';
import type { ClaudeHookEvent, OpenSessionRequest, SessionLaunch } from '@shared/sessions/sessionSchemas';
import { isGlobalShortcut, tileFocusMoveOf } from '@renderer/app/keyboardShortcuts';
import { useBoardSelectionStore } from '@renderer/app/stores/boardSelectionStore';
import { notifyError } from '@renderer/app/stores/notificationStore';
import { useSessionActivityStore } from '@renderer/app/stores/sessionActivityStore';
import { useSessionStatusStore } from '@renderer/app/stores/sessionStatusStore';
import { armadaClient } from '@renderer/infrastructure/ipc/armadaClient';
import { readDesignToken } from '@renderer/shared/utils/readDesignToken';
import { createActivityTracker } from './activityTracker';
import { handleClipboardKey, handleContextMenu } from './terminalClipboard';
import { enableTerminalLinks } from './terminalLinks';
import { quotePathForInput } from './terminalPathInput';

const SELECTION_ALPHA_HEX = '44';
const SCROLLBAR_HOVER_ALPHA_HEX = '8c';
const REFIT_DEBOUNCE_MS = 80;

const DROPPED_FILES_TYPE = 'Files';

// PITFALL: Claude Code attaches every image path in a paste only when each sits on its own line; a shell would run each line.
const DROPPED_PATH_SEPARATOR: Record<SessionLaunch['kind'], string> = { claude: '\n', shell: ' ' };

const terminalAppearance = () => {
  const accent = readDesignToken('--color-accent');
  return {
    theme: {
      background: readDesignToken('--color-tile'),
      foreground: readDesignToken('--color-fg'),
      cursor: accent,
      selectionBackground: `${accent}${SELECTION_ALPHA_HEX}`,
      scrollbarSliderBackground: readDesignToken('--color-edge-strong'),
      scrollbarSliderHoverBackground: `${accent}${SCROLLBAR_HOVER_ALPHA_HEX}`,
      scrollbarSliderActiveBackground: accent,
    },
    fontFamily: readDesignToken('--font-mono'),
  };
};

const SESSION_ROTATION_SOURCES = new Set<string>(['clear', 'resume', 'fork']);

// PITFALL: a claude started by Claude inside the tile inherits the tile id and reports its own session; only a rotation of the tile's own session rebinds.
const isSessionRotation = (event: ClaudeHookEvent): boolean =>
  event.kind === 'sessionStarted' && event.source !== undefined && SESSION_ROTATION_SOURCES.has(event.source);

type SessionReboundHandler = (sessionId: string) => void;

export interface LiveTerminal {
  attach(container: HTMLElement, onSessionRebound: SessionReboundHandler): void;
  detach(): void;
  setFontSize(fontSize: number): void;
  focus(): void;
}

interface LiveTerminalOptions {
  launch: SessionLaunch;
  fontSize: number;
}

interface Attachment {
  resizeObserver: ResizeObserver;
  listeners: AbortController;
}

class LiveTerminalEntry implements LiveTerminal {
  private terminal: Terminal;
  private fit = new FitAddon();
  private attachment: Attachment | undefined;
  private terminalId: string | undefined;
  private isDisposed = false;
  private subscriptions: Unsubscribe[] = [];
  private refitTimer: number | undefined;
  private onSessionRebound: SessionReboundHandler = () => undefined;

  constructor(
    private tileId: string,
    private launch: SessionLaunch,
    fontSize: number,
  ) {
    this.terminal = new Terminal({ ...terminalAppearance(), fontSize, cursorBlink: true, macOptionIsMeta: true });
    this.terminal.loadAddon(this.fit);
    this.terminal.attachCustomKeyEventHandler(
      (event) => !isGlobalShortcut(event) && tileFocusMoveOf(event) === undefined && !handleClipboardKey(this.terminal, event),
    );
  }

  attach(container: HTMLElement, onSessionRebound: SessionReboundHandler): void {
    this.onSessionRebound = onSessionRebound;
    this.detach();
    const isFirstAttach = this.terminal.element === undefined;
    if (isFirstAttach) this.openTerminal(container);
    else container.appendChild(this.terminal.element!);
    this.refit();
    const listeners = new AbortController();
    const { signal } = listeners;
    container.addEventListener('contextmenu', (event) => handleContextMenu(this.terminal, event), { signal });
    container.addEventListener('dragover', (event) => this.acceptDroppedFiles(event), { signal });
    container.addEventListener('drop', (event) => this.pasteDroppedFiles(event), { signal });
    const resizeObserver = new ResizeObserver(() => this.scheduleRefit());
    resizeObserver.observe(container);
    this.attachment = { resizeObserver, listeners };
    if (isFirstAttach) this.openSession();
  }

  detach(): void {
    if (!this.attachment) return;
    window.clearTimeout(this.refitTimer);
    this.attachment.resizeObserver.disconnect();
    this.attachment.listeners.abort();
    this.terminal.element?.remove();
    this.attachment = undefined;
  }

  setFontSize(fontSize: number): void {
    this.terminal.options.fontSize = fontSize;
    if (this.attachment) this.refit();
  }

  focus(): void {
    this.terminal.focus();
  }

  dispose(): void {
    this.isDisposed = true;
    this.detach();
    this.subscriptions.forEach((unsubscribe) => unsubscribe());
    if (this.terminalId) armadaClient.sessions.close({ terminalId: this.terminalId });
    useSessionActivityStore.getState().clearActivity(this.tileId);
    useSessionStatusStore.getState().clearStatus(this.tileId);
    this.terminal.dispose();
  }

  private openTerminal(container: HTMLElement): void {
    this.terminal.open(container);
    enableTerminalLinks(this.terminal, (target) => {
      const sessionFolder = useSessionStatusStore.getState().byTileId[this.tileId]?.cwd;
      const baseFolders = sessionFolder ? [sessionFolder, this.launch.cwd] : [this.launch.cwd];
      armadaClient.links.open({ target, baseFolders }).catch(notifyError);
    });
  }

  private acceptDroppedFiles(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes(DROPPED_FILES_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  private pasteDroppedFiles(event: DragEvent): void {
    event.preventDefault();
    const paths = [...(event.dataTransfer?.files ?? [])].map((file) => armadaClient.files.getDroppedPath(file)).filter((path) => path !== '');
    if (paths.length === 0) return;
    this.terminal.paste(paths.map(quotePathForInput).join(DROPPED_PATH_SEPARATOR[this.launch.kind]));
    this.terminal.focus();
  }

  private scheduleRefit(): void {
    window.clearTimeout(this.refitTimer);
    this.refitTimer = window.setTimeout(() => this.refit(), REFIT_DEBOUNCE_MS);
  }

  // PITFALL: a tile on a hidden board reports its CSS width ("100%") instead of 0, which FitAddon reads as 100px and shrinks the pty to about 11 columns.
  private refit(): void {
    if (this.terminal.element?.parentElement?.clientWidth) this.fit.fit();
  }

  private openSession(): void {
    const { terminal, tileId } = this;
    terminal.textarea?.addEventListener('focus', () => useBoardSelectionStore.getState().setFocusedTile(tileId));
    const { setActivity } = useSessionActivityStore.getState();
    const { setStatus, clearStatus } = useSessionStatusStore.getState();
    let boundSessionId = this.launch.kind === 'claude' ? this.launch.sessionId : undefined;
    const activity = createActivityTracker((state, backgroundTasks) => setActivity(tileId, boundSessionId, state, backgroundTasks));
    const size = { cols: terminal.cols, rows: terminal.rows };
    const request: OpenSessionRequest =
      this.launch.kind === 'claude'
        ? { kind: 'claude', sessionId: this.launch.sessionId, cwd: this.launch.cwd, tileId, ...size }
        : { kind: 'shell', cwd: this.launch.cwd, ...size };

    armadaClient.sessions
      .open(request)
      .then((ref) => {
        if (this.isDisposed) {
          armadaClient.sessions.close(ref);
          return;
        }
        const { terminalId } = ref;
        this.terminalId = terminalId;
        this.subscriptions.push(
          armadaClient.sessions.onOutput((event) => {
            if (event.terminalId === terminalId) terminal.write(event.data);
          }),
          armadaClient.sessions.onExit((event) => {
            if (event.terminalId !== terminalId) return;
            terminal.write(`\r\n[exited with code ${event.exitCode}]\r\n`);
            activity.recordExit();
            clearStatus(tileId);
          }),
          armadaClient.sessions.onClaudeHookEvent((event) => {
            if (event.terminalId !== terminalId) return;
            if (event.sessionId !== boundSessionId) {
              if (!isSessionRotation(event)) return;
              boundSessionId = event.sessionId;
              this.onSessionRebound(event.sessionId);
            }
            activity.recordHookEvent(event);
          }),
          armadaClient.sessions.onStatus((status) => {
            if (status.terminalId === terminalId && status.sessionId === boundSessionId) setStatus(tileId, status);
          }),
        );
        terminal.onData((data) => {
          armadaClient.sessions.write({ terminalId, data });
          activity.recordInput(data);
        });
        terminal.onResize(({ cols, rows }) => armadaClient.sessions.resize({ terminalId, cols, rows }));
        terminal.focus();
      })
      .catch(notifyError);
  }
}

const liveTerminals = new Map<string, LiveTerminalEntry>();

// PITFALL: terminals are keyed by tile, not by React position, so a tile that changes row or panel keeps its process.
export function acquireLiveTerminal(tileId: string, { launch, fontSize }: LiveTerminalOptions): LiveTerminal {
  let entry = liveTerminals.get(tileId);
  if (!entry) {
    entry = new LiveTerminalEntry(tileId, launch, fontSize);
    liveTerminals.set(tileId, entry);
  }
  return entry;
}

export function disposeLiveTerminal(tileId: string): void {
  liveTerminals.get(tileId)?.dispose();
  liveTerminals.delete(tileId);
}

export function disposeLiveTerminalsExcept(keptTileIds: ReadonlySet<string>): void {
  for (const tileId of [...liveTerminals.keys()]) {
    if (!keptTileIds.has(tileId)) disposeLiveTerminal(tileId);
  }
}
