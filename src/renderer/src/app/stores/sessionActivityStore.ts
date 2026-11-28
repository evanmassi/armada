import { create } from 'zustand';
import { withoutKey } from '@renderer/shared/utils/withoutKey';

export type ActivityState = 'working' | 'background' | 'waiting' | 'approval' | 'idle' | 'exited';

const NO_BACKGROUND_TASKS: readonly string[] = [];

interface ActivityEntry {
  sessionId: string | undefined;
  state: ActivityState;
  backgroundTasks: readonly string[];
}

interface SessionActivityState {
  byTileId: Record<string, ActivityEntry>;
  setActivity(tileId: string, sessionId: string | undefined, state: ActivityState, backgroundTasks?: readonly string[]): void;
  clearActivity(tileId: string): void;
}

const isSameEntry = (entry: ActivityEntry | undefined, next: ActivityEntry): boolean =>
  entry !== undefined &&
  entry.state === next.state &&
  entry.sessionId === next.sessionId &&
  entry.backgroundTasks.length === next.backgroundTasks.length &&
  entry.backgroundTasks.every((task, index) => task === next.backgroundTasks[index]);

export const useSessionActivityStore = create<SessionActivityState>((set) => ({
  byTileId: {},
  setActivity: (tileId, sessionId, state, backgroundTasks = NO_BACKGROUND_TASKS) =>
    set((current) => {
      const next = { sessionId, state, backgroundTasks };
      return isSameEntry(current.byTileId[tileId], next) ? current : { byTileId: { ...current.byTileId, [tileId]: next } };
    }),
  clearActivity: (tileId) =>
    set((current) => ({ byTileId: withoutKey(current.byTileId, tileId) })),
}));

export const selectActivityBySession = (byTileId: Record<string, ActivityEntry>): Map<string, ActivityState> =>
  new Map(
    Object.values(byTileId)
      .filter((entry): entry is ActivityEntry & { sessionId: string } => entry.sessionId !== undefined)
      .map((entry) => [entry.sessionId, entry.state]),
  );
