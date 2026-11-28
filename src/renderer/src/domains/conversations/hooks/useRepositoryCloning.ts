import { useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { CloneRepositoryRequest, GitHubRepository } from '@shared/projects/projectSchemas';
import { useNotificationStore } from '@renderer/app/stores/notificationStore';
import { armadaClient } from '@renderer/infrastructure/ipc/armadaClient';

export function useRepositoryCloning(onCloned: (cwd: string) => void) {
  const notify = useNotificationStore((state) => state.notify);
  const dismiss = useNotificationStore((state) => state.dismiss);
  const clone = useMutation({ mutationFn: (request: CloneRepositoryRequest) => armadaClient.projects.cloneRepository(request) });
  const onClonedRef = useRef(onCloned);
  onClonedRef.current = onCloned;

  return async (repository: GitHubRepository): Promise<void> => {
    const destination = await armadaClient.projects.pickCloneDestination(repository);
    if (!destination) return;
    const { parentFolder, existingClone } = destination;
    if (existingClone) {
      notify(`${repository.name} is already in ${parentFolder}. Opening it.`, 'warning');
      onClonedRef.current(existingClone);
      return;
    }
    const cloningNoticeId = notify(`Cloning ${repository.owner}/${repository.name}…`, 'info', { isLasting: true });
    // PITFALL: the mutation cache already shows a failed clone, so the rejection is dropped here instead of reaching the caller's notifyError a second time.
    const cwd = await clone.mutateAsync({ repository, parentFolder }).catch(() => undefined);
    dismiss(cloningNoticeId);
    if (!cwd) return;
    notify(`Cloned ${repository.owner}/${repository.name} to ${cwd}`, 'success');
    onClonedRef.current(cwd);
  };
}
