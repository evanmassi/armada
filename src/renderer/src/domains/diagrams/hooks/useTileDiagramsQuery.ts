import { queryOptions, useQuery } from '@tanstack/react-query';
import { queryKeys } from '@renderer/app/queryKeys';
import { armadaClient } from '@renderer/infrastructure/ipc/armadaClient';

export const tileDiagramsQueryOptions = (tileId: string) =>
  queryOptions({
    queryKey: queryKeys.tileDiagrams(tileId),
    queryFn: () => armadaClient.diagrams.list({ tileId }),
    staleTime: Infinity,
  });

export const useTileDiagramsQuery = (tileId: string) => useQuery(tileDiagramsQueryOptions(tileId));
