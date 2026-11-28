import { useEffect, useRef, useState } from 'react';
import type { Conversation, Project } from '@shared/conversations/conversationTypes';
import { GLOBAL_SHORTCUTS, isGlobalShortcut } from '@renderer/app/keyboardShortcuts';
import { useBoardSelectionStore } from '@renderer/app/stores/boardSelectionStore';
import { notifyError, useNotificationStore } from '@renderer/app/stores/notificationStore';
import { useSessionActivityStore } from '@renderer/app/stores/sessionActivityStore';
import { BoardLayoutModeControls, BoardPanel, BoardSwitcherBar, findClaudeTile, useBoardsEditor } from '@renderer/domains/boards';
import { ConversationSidebarPanel, useConversationTitles, useProjectColors, useProjectNames } from '@renderer/domains/conversations';
import { DiagramGalleryDialog, useTileDiagramArrivals } from '@renderer/domains/diagrams';
import { IntegrationBanner, useDiagramFolderTrustQuery } from '@renderer/domains/integration';
import { disposeLiveTerminalsExcept } from '@renderer/domains/terminal';
import { AppUpdateBanner, AppVersionIndicator } from '@renderer/domains/updates';
import { ClaudeSettingsButton } from '@renderer/domains/settings';
import { UsageIndicator } from '@renderer/domains/usage';
import { adjustTerminalFontSize, resetTerminalFontSize, useWorkspaceEditor, useWorkspaceQuery } from '@renderer/domains/workspace';
import { armadaClient } from '@renderer/infrastructure/ipc/armadaClient';
import { ConfirmationDialog } from '@renderer/shared/ui/components/ConfirmationDialog';
import { NotificationBar } from '@renderer/shared/ui/components/NotificationBar';
import { getErrorMessage } from '@renderer/shared/utils/getErrorMessage';

const DEFAULT_BOARD_NAME = 'Board';
const PROJECT_BOARD_TILE_COUNT = 3;
const DIAGRAM_FOLDER_TRUSTED_NOTICE = 'Diagram folder trusted. New tiles will no longer ask.';
const DIAGRAM_FOLDER_DECLINED_NOTICE = 'Diagram folder not trusted, so Claude Code will keep asking on new tiles.';

export function App() {
  const { data: workspace, isPending, isError, error } = useWorkspaceQuery();
  const { edit } = useWorkspaceEditor();
  const editor = useBoardsEditor();
  const { ensureColor } = useProjectColors();
  const nameOf = useProjectNames();
  const conversationTitles = useConversationTitles();
  const { activeBoardId, openedBoardIds, focusedTileId, selectBoard, focusTile, setFocusedTile } = useBoardSelectionStore();
  const boardAreaRef = useRef<HTMLDivElement>(null);
  const notify = useNotificationStore((state) => state.notify);
  const { data: diagramFolderTrust } = useDiagramFolderTrustQuery();
  const [trustSetupSessionId, setTrustSetupSessionId] = useState<string>();
  const [galleryCwd, setGalleryCwd] = useState<string>();
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  useTileDiagramArrivals((tileId, fileName) => editor.updateDiagramDock(tileId, { isOpen: true, selectedFileName: fileName }));

  const boards = workspace?.boards ?? [];
  const activeBoard = boards.find((board) => board.id === activeBoardId) ?? boards[0];
  const resolvedActiveBoardId = activeBoard?.id;
  const focusedTile = activeBoard?.tiles.find((tile) => tile.id === focusedTileId);
  const focusedCwd = focusedTile?.cwd ?? activeBoard?.projectCwd;
  const trustSetupTile = workspace && trustSetupSessionId ? findClaudeTile(workspace, trustSetupSessionId) : undefined;
  const trustSetupActivity = useSessionActivityStore((state) => (trustSetupTile ? state.byTileId[trustSetupTile.tile.id]?.state : undefined));
  const isDiagramFolderTrusted = diagramFolderTrust?.isTrusted === true;

  useEffect(() => {
    if (resolvedActiveBoardId && resolvedActiveBoardId !== activeBoardId) selectBoard(resolvedActiveBoardId);
  }, [resolvedActiveBoardId, activeBoardId, selectBoard]);

  useEffect(() => {
    if (!workspace) return;
    const tileIds = new Set(workspace.boards.flatMap((board) => board.tiles.map((tile) => tile.id)));
    disposeLiveTerminalsExcept(tileIds);
    if (focusedTileId !== undefined && !tileIds.has(focusedTileId)) setFocusedTile(undefined);
  }, [workspace, focusedTileId, setFocusedTile]);

  useEffect(() => {
    if (!trustSetupTile || (!isDiagramFolderTrusted && trustSetupActivity !== 'exited')) return;
    editor.removeTiles(trustSetupTile.boardId, [trustSetupTile.tile.id]);
    setTrustSetupSessionId(undefined);
    notify(isDiagramFolderTrusted ? DIAGRAM_FOLDER_TRUSTED_NOTICE : DIAGRAM_FOLDER_DECLINED_NOTICE, isDiagramFolderTrusted ? 'success' : 'warning');
  }, [trustSetupTile, isDiagramFolderTrusted, trustSetupActivity, editor, notify]);

  const ensureActiveBoard = (): string => resolvedActiveBoardId ?? editor.createBoard({ name: DEFAULT_BOARD_NAME });

  const boardFor = (cwd: string, keepOnCurrentBoard: boolean): string => {
    const isForeignProjectBoard = activeBoard?.projectCwd !== undefined && activeBoard.projectCwd !== cwd;
    if (keepOnCurrentBoard || !isForeignProjectBoard) return ensureActiveBoard();
    const own = boards.find((board) => board.projectCwd === cwd);
    const boardId = own?.id ?? editor.createBoard({ name: nameOf(cwd), projectCwd: cwd });
    selectBoard(boardId);
    return boardId;
  };

  const openConversation = (conversation: Pick<Conversation, 'sessionId' | 'cwd'>, keepOnCurrentBoard = false): void => {
    const existing = workspace && findClaudeTile(workspace, conversation.sessionId);
    if (existing) {
      focusTile(existing.boardId, existing.tile.id);
      return;
    }
    ensureColor(conversation.cwd);
    editor.addTile(boardFor(conversation.cwd, keepOnCurrentBoard), { kind: 'claude', sessionId: conversation.sessionId, cwd: conversation.cwd });
  };

  const startSession = (cwd: string, keepOnCurrentBoard = false, afterTileId?: string): string => {
    const sessionId = crypto.randomUUID();
    ensureColor(cwd);
    editor.addTile(boardFor(cwd, keepOnCurrentBoard), { kind: 'claude', sessionId, cwd }, afterTileId);
    return sessionId;
  };

  const openShell = (cwd: string, afterTileId: string): void =>
    editor.addTile(ensureActiveBoard(), { kind: 'shell', cwd }, afterTileId);

  const openProjectBoard = (project: Project): void => {
    const existing = boards.find((board) => board.projectCwd === project.cwd);
    if (existing) {
      selectBoard(existing.id);
      return;
    }
    ensureColor(project.cwd);
    const tiles = project.conversations
      .slice(0, PROJECT_BOARD_TILE_COUNT)
      .map((conversation) => ({ kind: 'claude' as const, sessionId: conversation.sessionId, cwd: conversation.cwd }));
    selectBoard(editor.createBoard({ name: nameOf(project.cwd), projectCwd: project.cwd, tiles }));
  };

  const createBoard = (): void => selectBoard(editor.createBoard({ name: `${DEFAULT_BOARD_NAME} ${boards.length + 1}` }));

  const startSessionNearFocus = async (): Promise<void> => {
    const cwd = focusedCwd ?? activeBoard?.tiles.map((tile) => tile.cwd).find(Boolean);
    if (cwd) {
      startSession(cwd, true, focusedTile?.id);
      return;
    }
    const picked = await armadaClient.projects.pickFolder();
    if (picked) startSession(picked, true);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (!isGlobalShortcut(event)) return;
      event.preventDefault();
      if (event.key === GLOBAL_SHORTCUTS.newSession) startSessionNearFocus().catch(notifyError);
      else if (event.key === GLOBAL_SHORTCUTS.fontSmaller) edit((current) => adjustTerminalFontSize(current, -1));
      else if (event.key === GLOBAL_SHORTCUTS.fontReset) edit(resetTerminalFontSize);
      else edit((current) => adjustTerminalFontSize(current, 1));
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  });

  return (
    <div className="flex h-full">
      <ConversationSidebarPanel
        headerControls={<ClaudeSettingsButton />}
        footer={
          <>
            <UsageIndicator />
            <AppVersionIndicator />
          </>
        }
        onOpenConversation={openConversation}
        onOpenProjectBoard={openProjectBoard}
        onStartSession={startSession}
        onOpenDiagramGallery={(cwd) => {
          setGalleryCwd(cwd);
          setIsGalleryOpen(true);
        }}
      />
      <main className="flex min-w-0 flex-1 flex-col">
        <AppUpdateBanner />
        <IntegrationBanner onTrustDiagramFolder={(folder) => setTrustSetupSessionId(startSession(folder, true))} />
        <BoardSwitcherBar
          boards={boards}
          activeBoardId={resolvedActiveBoardId}
          onSelect={selectBoard}
          onCreate={createBoard}
          onRename={editor.renameBoard}
          onRemove={editor.removeBoard}
        >
          {activeBoard && (
            <BoardLayoutModeControls
              layoutMode={activeBoard.layoutMode}
              onChange={(layoutMode) => editor.setLayoutMode(activeBoard.id, layoutMode)}
              onReflow={() => editor.reflowFreeLayout(activeBoard.id, boardAreaRef.current?.clientHeight ?? 0)}
            />
          )}
        </BoardSwitcherBar>
        <div ref={boardAreaRef} className="surface-field relative min-h-0 flex-1">
          {isPending && <p className="p-6 text-muted">Loading workspace…</p>}
          {isError && <p className="p-6 text-danger">{getErrorMessage(error)}</p>}
          {boards.map((board) => (
            <BoardPanel
              key={board.id}
              board={board}
              isActive={board.id === resolvedActiveBoardId}
              shouldMountTerminals={openedBoardIds.includes(board.id)}
              onOpenShell={openShell}
              onStartSession={(cwd) => startSession(cwd, true)}
            />
          ))}
        </div>
      </main>
      <DiagramGalleryDialog
        isOpen={isGalleryOpen}
        cwd={galleryCwd}
        projectName={galleryCwd ? nameOf(galleryCwd) : ''}
        conversationTitles={conversationTitles}
        onOpenConversation={(source) => {
          setIsGalleryOpen(false);
          openConversation(source);
        }}
        onClose={() => setIsGalleryOpen(false)}
      />
      <NotificationBar />
      <ConfirmationDialog />
    </div>
  );
}
