import type { DiagramDock, LayoutMode, TileLayout } from '@shared/workspace/workspaceSchemas';
import { useWorkspaceEditor, useWorkspaceQuery } from '@renderer/domains/workspace';
import {
  addBoard,
  addTile,
  applyLayouts,
  createBoard,
  moveTile,
  moveTiles,
  nudgeTile,
  rebindClaudeTile,
  reflowFreeLayout,
  removeBoard,
  removeTiles,
  renameBoard,
  scaleLaneWeight,
  scaleTileWeight,
  setLaneOrder,
  setLaneWeights,
  setLayoutMode,
  setNotesText,
  setRowWeights,
  setTileWeights,
  swapTiles,
  toggleLaneCollapsed,
  toggleTileCollapsed,
  updateDiagramDock,
  type BoardSeed,
  type PositionedLayout,
  type TileSeed,
} from '../model/boardEdits';

export function useBoardsEditor() {
  const { edit } = useWorkspaceEditor();
  const currentWorkspace = useWorkspaceQuery().data;

  return {
    createBoard: (seed: BoardSeed): string => {
      const board = createBoard(seed, currentWorkspace);
      edit((workspace) => addBoard(workspace, board));
      return board.id;
    },
    renameBoard: (boardId: string, name: string) => edit((workspace) => renameBoard(workspace, boardId, name)),
    removeBoard: (boardId: string) => edit((workspace) => removeBoard(workspace, boardId)),
    moveTilesToBoard: (fromBoardId: string, tileIds: string[], toBoardId: string) =>
      edit((workspace) => moveTiles(workspace, fromBoardId, tileIds, toBoardId)),
    moveTilesToNewBoard: (fromBoardId: string, tileIds: string[], seed: BoardSeed): string => {
      const board = createBoard(seed);
      edit((workspace) => moveTiles(addBoard(workspace, board), fromBoardId, tileIds, board.id));
      return board.id;
    },
    setLayoutMode: (boardId: string, layoutMode: LayoutMode) => edit((workspace) => setLayoutMode(workspace, boardId, layoutMode)),
    addTile: (boardId: string, seed: TileSeed, afterTileId?: string) =>
      edit((workspace) => addTile(workspace, boardId, seed, afterTileId)),
    removeTiles: (boardId: string, tileIds: string[]) => edit((workspace) => removeTiles(workspace, boardId, tileIds)),
    rebindClaudeTile: (boardId: string, tileId: string, sessionId: string) =>
      edit((workspace) => rebindClaudeTile(workspace, boardId, tileId, sessionId)),
    updateDiagramDock: (tileId: string, change: Partial<DiagramDock>) => edit((workspace) => updateDiagramDock(workspace, tileId, change)),
    setNotesText: (boardId: string, tileId: string, text: string) => edit((workspace) => setNotesText(workspace, boardId, tileId, text)),
    swapTiles: (boardId: string, tileIdA: string, tileIdB: string) =>
      edit((workspace) => swapTiles(workspace, boardId, tileIdA, tileIdB)),
    moveTile: (boardId: string, tileId: string, step: -1 | 1) => edit((workspace) => moveTile(workspace, boardId, tileId, step)),
    setTileWeights: (boardId: string, weights: Record<string, number>) =>
      edit((workspace) => setTileWeights(workspace, boardId, weights)),
    scaleTileWeight: (boardId: string, tileId: string, factor: number) =>
      edit((workspace) => scaleTileWeight(workspace, boardId, tileId, factor)),
    toggleTileCollapsed: (boardId: string, tileId: string) => edit((workspace) => toggleTileCollapsed(workspace, boardId, tileId)),
    setLaneWeights: (boardId: string, weights: Record<string, number>) => edit((workspace) => setLaneWeights(workspace, boardId, weights)),
    scaleLaneWeight: (boardId: string, key: string, factor: number) => edit((workspace) => scaleLaneWeight(workspace, boardId, key, factor)),
    toggleLaneCollapsed: (boardId: string, key: string) => edit((workspace) => toggleLaneCollapsed(workspace, boardId, key)),
    setLaneOrder: (boardId: string, laneOrder: string[]) => edit((workspace) => setLaneOrder(workspace, boardId, laneOrder)),
    setRowWeights: (boardId: string, rowWeights: number[]) => edit((workspace) => setRowWeights(workspace, boardId, rowWeights)),
    applyLayouts: (boardId: string, layouts: PositionedLayout[]) => edit((workspace) => applyLayouts(workspace, boardId, layouts)),
    reflowFreeLayout: (boardId: string, containerHeightPx: number) =>
      edit((workspace) => reflowFreeLayout(workspace, boardId, containerHeightPx)),
    nudgeTile: (boardId: string, tileId: string, delta: Partial<TileLayout>) =>
      edit((workspace) => nudgeTile(workspace, boardId, tileId, delta)),
  };
}
