import type { Tile } from '@shared/workspace/workspaceSchemas';
import { confirmDestructiveAction } from '@renderer/app/stores/confirmationStore';
import { useUnpinnedDiagramsWarning } from '@renderer/domains/diagrams';

interface TileCloseConfirmation {
  title: string;
  question: string;
  actionLabel: string;
  asksWithoutWarning: boolean;
}

export function useTileCloseConfirmation(): (tiles: Tile[], confirmation: TileCloseConfirmation) => Promise<boolean> {
  const unpinnedDiagramsWarningFor = useUnpinnedDiagramsWarning();
  return async (tiles, { title, question, actionLabel, asksWithoutWarning }) => {
    const warning = await unpinnedDiagramsWarningFor(tiles);
    if (!warning && !asksWithoutWarning) return true;
    return confirmDestructiveAction({ title, message: warning ? `${question} ${warning}` : question, actionLabel });
  };
}
