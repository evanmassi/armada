import { beforeEach, describe, expect, it } from 'vitest';
import type { ActivityState } from '@renderer/app/stores/sessionActivityStore';
import { createActivityTracker } from './activityTracker';

describe('createActivityTracker', () => {
  const states: ActivityState[] = [];
  let tracker: ReturnType<typeof createActivityTracker>;

  beforeEach(() => {
    states.length = 0;
    tracker = createActivityTracker((state) => states.push(state));
  });

  it('follows the hook events through a turn', () => {
    tracker.recordHookEvent({ kind: 'promptSubmitted' });
    tracker.recordHookEvent({ kind: 'permissionRequested' });
    tracker.recordInput('\r');
    tracker.recordHookEvent({ kind: 'turnEnded' });
    expect(states).toEqual(['idle', 'working', 'approval', 'working', 'waiting']);
  });

  it('treats Enter as answering only once Claude is waiting', () => {
    tracker.recordHookEvent({ kind: 'promptSubmitted' });
    tracker.recordInput('queued\r');
    expect(states).toEqual(['idle', 'working']);
    tracker.recordHookEvent({ kind: 'turnEnded' });
    tracker.recordInput('next\r');
    expect(states).toEqual(['idle', 'working', 'waiting', 'idle']);
  });

  it('treats Escape as an interrupt while working and as an answer while approving', () => {
    tracker.recordHookEvent({ kind: 'promptSubmitted' });
    tracker.recordInput('\x1b');
    tracker.recordHookEvent({ kind: 'promptSubmitted' });
    tracker.recordHookEvent({ kind: 'permissionRequested' });
    tracker.recordInput('\x1b');
    expect(states).toEqual(['idle', 'working', 'waiting', 'working', 'approval', 'working']);
  });

  it('ignores arrow keys and typing', () => {
    tracker.recordHookEvent({ kind: 'turnEnded' });
    tracker.recordInput('\x1b[A');
    tracker.recordInput('abc');
    expect(states).toEqual(['idle', 'waiting']);
  });

  it('stays exited once the process ends', () => {
    tracker.recordHookEvent({ kind: 'promptSubmitted' });
    tracker.recordExit();
    tracker.recordHookEvent({ kind: 'turnEnded' });
    tracker.recordInput('\r');
    expect(states).toEqual(['idle', 'working', 'exited']);
  });

  it('shows background work after a turn until a later turn ends with none left', () => {
    const reported: string[][] = [];
    tracker = createActivityTracker((state, backgroundTasks) => {
      states.push(state);
      reported.push([...backgroundTasks]);
    });
    tracker.recordHookEvent({ kind: 'promptSubmitted' });
    tracker.recordHookEvent({ kind: 'turnEnded', backgroundTasks: ['Audit pull changes'] });
    tracker.recordInput('next\r');
    tracker.recordHookEvent({ kind: 'promptSubmitted' });
    tracker.recordHookEvent({ kind: 'turnEnded', backgroundTasks: [] });
    expect(states.slice(-4)).toEqual(['working', 'background', 'working', 'waiting']);
    expect(reported.at(-3)).toEqual(['Audit pull changes']);
    expect(reported.at(-1)).toEqual([]);
  });

  it('re-emits idle on a session start so a rebound session is republished', () => {
    tracker.recordHookEvent({ kind: 'sessionStarted' });
    expect(states).toEqual(['idle', 'idle']);
  });
});
