import { useQueryClient } from '@tanstack/react-query';
import type { Tile } from '@shared/workspace/workspaceSchemas';
import { useDiagramPins } from './useDiagramPins';
import { tileDiagramsQueryOptions } from './useTileDiagramsQuery';

const warningFor = (count: number): string =>
  `${count === 1 ? '1 unpinned diagram' : `${count} unpinned diagrams`} will be deleted the next time Armada starts. Pin any you want to keep first.`;

export function useUnpinnedDiagramsWarning(): (tiles: Tile[]) => Promise<string | undefined> {
  const queryClient = useQueryClient();
  const { isPinned } = useDiagramPins();
  return async (tiles) => {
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
