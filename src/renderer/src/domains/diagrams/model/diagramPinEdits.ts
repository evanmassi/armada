import type { PinnedDiagram, Workspace } from '@shared/workspace/workspaceSchemas';

const isSameDiagram = (pin: PinnedDiagram, tileId: string, fileName: string): boolean => pin.tileId === tileId && pin.fileName === fileName;

export const pinDiagram = (workspace: Workspace, pin: PinnedDiagram): Workspace =>
  workspace.pinnedDiagrams.some((existing) => isSameDiagram(existing, pin.tileId, pin.fileName))
    ? workspace
    : { ...workspace, pinnedDiagrams: [...workspace.pinnedDiagrams, pin] };

export const unpinDiagram = (workspace: Workspace, tileId: string, fileName: string): Workspace => ({
  ...workspace,
  pinnedDiagrams: workspace.pinnedDiagrams.filter((pin) => !isSameDiagram(pin, tileId, fileName)),
});
