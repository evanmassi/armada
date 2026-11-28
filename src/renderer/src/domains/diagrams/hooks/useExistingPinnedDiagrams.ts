import { useQueries } from '@tanstack/react-query';
import type { DiagramSummary } from '@shared/diagrams/diagramSchemas';
import type { PinnedDiagram } from '@shared/workspace/workspaceSchemas';
import { useWorkspaceQuery } from '@renderer/domains/workspace';
import { tileDiagramsQueryOptions } from './useTileDiagramsQuery';

interface ExistingPinnedDiagram {
  pin: PinnedDiagram;
  diagram: DiagramSummary;
}

export function useExistingPinnedDiagrams(): { existing: ExistingPinnedDiagram[]; isPending: boolean } {
  const pins = useWorkspaceQuery().data?.pinnedDiagrams ?? [];
  const tileIds = [...new Set(pins.map((pin) => pin.tileId))];
  const tileDiagrams = useQueries({ queries: tileIds.map(tileDiagramsQueryOptions) });
  const existing = pins.flatMap((pin): ExistingPinnedDiagram[] => {
    const diagram = tileDiagrams[tileIds.indexOf(pin.tileId)]?.data?.find((candidate) => candidate.fileName === pin.fileName);
    return diagram ? [{ pin, diagram }] : [];
  });
  return { existing, isPending: tileDiagrams.some((query) => query.isPending) };
}

export function usePinnedDiagramCounts(): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const { pin } of useExistingPinnedDiagrams().existing) counts.set(pin.cwd, (counts.get(pin.cwd) ?? 0) + 1);
  return counts;
}
