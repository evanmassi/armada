import type { ClaudeHookEvent, ClaudeHookEventKind } from '@shared/sessions/sessionSchemas';
import type { ActivityState } from '@renderer/app/stores/sessionActivityStore';

const ENTER = '\r';
const ESCAPE = '\x1b';

const STATE_BY_HOOK_EVENT: Record<ClaudeHookEventKind, ActivityState> = {
  sessionStarted: 'idle',
  promptSubmitted: 'working',
  turnEnded: 'waiting',
  permissionRequested: 'approval',
};

type ActivityHookEvent = Pick<ClaudeHookEvent, 'kind' | 'backgroundTasks'>;

interface ActivityTracker {
  recordHookEvent(event: ActivityHookEvent): void;
  recordInput(data: string): void;
  recordExit(): void;
}

type ActivityChangeHandler = (state: ActivityState, backgroundTasks: readonly string[]) => void;

const stateOf = ({ kind, backgroundTasks = [] }: ActivityHookEvent): ActivityState =>
  kind === 'turnEnded' && backgroundTasks.length > 0 ? 'background' : STATE_BY_HOOK_EVENT[kind];

export function createActivityTracker(onChange: ActivityChangeHandler): ActivityTracker {
  let state: ActivityState = 'idle';
  let backgroundTasks: readonly string[] = [];

  const set = (next: ActivityState, nextBackgroundTasks: readonly string[] = [], isForced = false): void => {
    const isUnchanged = next === state && nextBackgroundTasks.join('\n') === backgroundTasks.join('\n');
    if (state === 'exited' || (!isForced && isUnchanged)) return;
    state = next;
    backgroundTasks = nextBackgroundTasks;
    onChange(state, backgroundTasks);
  };

  onChange(state, backgroundTasks);

  return {
    // PITFALL: a session start after /clear re-emits idle even when already idle so the store republishes under the new session id.
    recordHookEvent: (event) => set(stateOf(event), event.backgroundTasks, event.kind === 'sessionStarted'),
    recordInput: (data) => {
      const isEnter = data.includes(ENTER);
      const isEscape = data === ESCAPE;
      if (state === 'approval' && (isEnter || isEscape)) set('working');
      else if (state === 'working' && isEscape) set('waiting');
      else if (state === 'waiting' && isEnter) set('idle');
    },
    recordExit: () => set('exited'),
  };
}
