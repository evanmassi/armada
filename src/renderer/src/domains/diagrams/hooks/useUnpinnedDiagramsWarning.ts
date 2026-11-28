import { useQueryClient } from '@tanstack/react-query';
import type { Tile, Workspace } from '@shared/workspace/workspaceSchemas';
import { queryKeys } from '@renderer/app/queryKeys';
import { tileDiagramsQueryOptions } from './useTileDiagramsQuery';

const warningFor = (count: number): string =>
  `${count === 1 ? '1 unpinned diagram' : `${count} unpinned diagrams`} will be deleted the next time Armada starts. Pin any you want to keep first.`;

export function useUnpinnedDiagramsWarning(): (tiles: Tile[]) => Promise<string | undefined> {
  const queryClient = useQueryClient();
  return async (tiles) => {
    const pins = queryClient.getQueryData<Workspace>(queryKeys.workspace)?.pinnedDiagrams ?? [];
    const isPinned = (tileId: string, fileName: string): boolean => pins.some((pin) => pin.tileId === tileId && pin.fileName === fileName);
    const counts = await Promise.all(
      tiles
        .filter((tile) => tile.kind === 'claude')
        .map((tile) =>
          queryClient.ensureQueryData(tileDiagramsQueryOptions(tile.id)).then(
            (diagrams) => diagrams.filter((diagram) => !isPinned(tile.id, diagram.fileName)).length,
            () => 0,
          ),
        ),
    );
    const count = counts.reduce((total, tileCount) => total + tileCount, 0);
    return count > 0 ? warningFor(count) : undefined;
  };
}
