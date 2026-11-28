import type { PinnedDiagram } from '@shared/workspace/workspaceSchemas';
import { useWorkspaceEditor, useWorkspaceQuery } from '@renderer/domains/workspace';
import { pinDiagram, unpinDiagram } from '../model/diagramPinEdits';

export function useDiagramPins() {
  const pins = useWorkspaceQuery().data?.pinnedDiagrams ?? [];
  const { edit } = useWorkspaceEditor();
  return {
    pins,
    isPinned: (tileId: string, fileName: string) => pins.some((pin) => pin.tileId === tileId && pin.fileName === fileName),
    pin: (diagram: Omit<PinnedDiagram, 'pinnedAt'>) => edit((workspace) => pinDiagram(workspace, { ...diagram, pinnedAt: Date.now() })),
    unpin: (tileId: string, fileName: string) => edit((workspace) => unpinDiagram(workspace, tileId, fileName)),
  };
}
