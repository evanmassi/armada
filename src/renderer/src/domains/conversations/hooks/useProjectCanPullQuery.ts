import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@renderer/app/queryKeys';
import { armadaClient } from '@renderer/infrastructure/ipc/armadaClient';

const CAN_PULL_STALE_MS = 30_000;

export const useProjectCanPullQuery = (cwd: string) =>
  useQuery({
    queryKey: queryKeys.projectCanPull(cwd),
    queryFn: () => armadaClient.projects.canPull({ cwd }),
    staleTime: CAN_PULL_STALE_MS,
  });
