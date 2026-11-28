import { useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Workspace } from '@shared/workspace/workspaceSchemas';
import { queryKeys } from '@renderer/app/queryKeys';
import { confirmDestructiveAction } from '@renderer/app/stores/confirmationStore';
import { useNotificationStore } from '@renderer/app/stores/notificationStore';
import { useSessionActivityStore, type ActivityState } from '@renderer/app/stores/sessionActivityStore';
import { armadaClient } from '@renderer/infrastructure/ipc/armadaClient';

const BUSY_STATES: ReadonlySet<ActivityState | undefined> = new Set(['working', 'background', 'approval']);

const commitsPulled = (count: number): string => (count === 1 ? '1 commit' : `${count} commits`);

export function useProjectPull(onStartSession: (cwd: string) => void) {
  const queryClient = useQueryClient();
  const notify = useNotificationStore((state) => state.notify);
  const dismiss = useNotificationStore((state) => state.dismiss);
  const pull = useMutation({ mutationFn: (cwd: string) => armadaClient.projects.pull({ cwd }) });
  const onStartSessionRef = useRef(onStartSession);
  onStartSessionRef.current = onStartSession;
  const isPulling = useRef(false);
  const warningNoticeId = useRef<string>(undefined);

  const isSessionBusyIn = (cwd: string): boolean => {
    const { byTileId } = useSessionActivityStore.getState();
    const boards = queryClient.getQueryData<Workspace>(queryKeys.workspace)?.boards ?? [];
    return boards.some((board) => board.tiles.some((tile) => tile.kind === 'claude' && tile.cwd === cwd && BUSY_STATES.has(byTileId[tile.id]?.state)));
  };

  const warn = (message: string, cwd: string): void => {
    warningNoticeId.current = notify(message, 'warning', {
      isLasting: true,
      action: { label: 'Open session', onSelect: () => onStartSessionRef.current(cwd) },
    });
  };

  const pullProject = async (cwd: string, projectName: string): Promise<void> => {
    if (isSessionBusyIn(cwd)) {
      const isConfirmed = await confirmDestructiveAction({
        title: 'Pull while Claude works',
        message: `A session in ${projectName} is working right now. Pulling can change files it is editing.`,
        actionLabel: 'Pull anyway',
      });
      if (!isConfirmed) return;
    }
    if (warningNoticeId.current) dismiss(warningNoticeId.current);
    const pullingNoticeId = notify(`Pulling ${projectName}…`, 'info', { isLasting: true });
    // PITFALL: the mutation cache already shows a failed pull, so the rejection is dropped here rather than left unhandled.
    const result = await pull.mutateAsync(cwd).catch(() => undefined);
    dismiss(pullingNoticeId);
    if (!result) return;
    if (result.kind === 'localChanges') warn(`${projectName} has changes on this computer that aren't committed, so it was not pulled.`, cwd);
    else if (result.kind === 'diverged') warn(`This computer and the remote both have new commits in ${projectName}, so pulling needs a merge.`, cwd);
    else if (result.commitCount === 0) notify(`${projectName} is already up to date.`, 'info');
    else notify(`Pulled ${commitsPulled(result.commitCount)} into ${projectName}.`, 'success');
  };

  return async (cwd: string, projectName: string): Promise<void> => {
    if (isPulling.current) return;
    isPulling.current = true;
    try {
      await pullProject(cwd, projectName);
    } finally {
      isPulling.current = false;
    }
  };
}
