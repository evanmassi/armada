import { describe, expect, it } from 'vitest';
import type { Tile, Workspace } from '@shared/workspace/workspaceSchemas';
import {
  addBoard,
  addTile,
  applyLayouts,
  findFreePosition,
  GRID_COLUMNS,
  hasLayoutChanged,
  moveTile,
  moveTiles,
  nudgeTile,
  rebindClaudeTile,
  reflowFreeLayout,
  scaleTileWeight,
  setLaneOrder,
  setLaneWeights,
  setNotesText,
  setTileWeights,
  swapTiles,
  toggleLaneCollapsed,
  toggleTileCollapsed,
  updateDiagramDock,
} from './boardEdits';
import { HELPER_COLUMN_KEY } from './lanes';

const tile = (id: string, x: number, y: number, w: number, h: number, weight = 1, cwd = 'C:\\dev'): Tile => ({
  kind: 'claude',
  id,
  sessionId: id,
  cwd,
  layout: { x, y, w, h },
  weight,
  isCollapsed: false,
});

const workspaceWith = (...tiles: Tile[]): Workspace => ({
  boards: [{ id: 'board', name: 'Board', layoutMode: 'auto', rowWeights: [], lanes: {}, laneOrder: [], tiles }],
  projectColors: { 'C:\\dev': 'red' },
  pinnedSessionIds: [],
  pinnedDiagrams: [],
  preferences: { terminalFontSize: 13 },
  sidebar: { width: 288, groups: [], projectOrder: [], archivedProjectCwds: [], archivedSessionIds: [], projectAliases: {}, projectExpansion: {} },
});

const tileIds = (workspace: Workspace): string[] => workspace.boards[0]!.tiles.map((item) => item.id);

describe('findFreePosition', () => {
  it('fills the first row before starting a new one', () => {
    expect(findFreePosition([tile('a', 0, 0, 6, 14)], 6, 14)).toEqual({ x: 6, y: 0 });
    expect(findFreePosition([tile('a', 0, 0, 6, 14), tile('b', 6, 0, 6, 14)], 6, 14)).toEqual({ x: 0, y: 14 });
  });
});

describe('addTile', () => {
  it('appends a unit-weight tile at a free position and leaves project colors untouched', () => {
    const workspace = addTile(workspaceWith(tile('a', 0, 0, 6, 14)), 'board', { kind: 'claude', sessionId: 'new', cwd: 'C:\\dev' });
    const added = workspace.boards[0]!.tiles[1]!;
    expect(added.layout).toEqual({ x: 6, y: 0, w: 6, h: 14 });
    expect(added.weight).toBe(1);
    expect(added.isCollapsed).toBe(false);
    expect(workspace.projectColors).toEqual({ 'C:\\dev': 'red' });
  });

  it('places a tile after the last tile from the same project', () => {
    const start = workspaceWith(tile('a', 0, 0, 4, 6, 1, 'C:\\one'), tile('b', 4, 0, 4, 6, 1, 'C:\\two'), tile('c', 8, 0, 4, 6, 1, 'C:\\one'));
    const withShell = addTile(start, 'board', { kind: 'shell', cwd: 'C:\\one' });
    expect(withShell.boards[0]!.tiles.map((item) => item.kind)).toEqual(['claude', 'claude', 'claude', 'shell']);
    const withTwo = addTile(start, 'board', { kind: 'claude', sessionId: 'd', cwd: 'C:\\two' });
    expect(tileIds(withTwo)).toEqual(['a', 'b', withTwo.boards[0]!.tiles[2]!.id, 'c']);
  });

  it('places a tile directly after an anchor tile when asked', () => {
    const workspace = addTile(workspaceWith(tile('a', 0, 0, 4, 6), tile('b', 4, 0, 4, 6)), 'board', { kind: 'notes', text: '' }, 'a');
    expect(workspace.boards[0]!.tiles.map((item) => item.kind)).toEqual(['claude', 'notes', 'claude']);
  });

  it('reopens a conversation in the closed tile that holds its pinned diagrams', () => {
    const pinnedFrom = (tileId: string, pinnedAt: number) => ({ tileId, fileName: 'flow.html', cwd: 'C:\\dev', sessionId: 'kept', pinnedAt });
    const withPins = { ...workspaceWith(tile('open', 0, 0, 6, 14)), pinnedDiagrams: [pinnedFrom('older', 1), pinnedFrom('newer', 2), pinnedFrom('open', 3)] };
    const reopened = addTile(withPins, 'board', { kind: 'claude', sessionId: 'kept', cwd: 'C:\\dev' });
    expect(tileIds(reopened)).toEqual(['open', 'newer']);
    const unrelated = addTile(withPins, 'board', { kind: 'claude', sessionId: 'other', cwd: 'C:\\dev' });
    expect(tileIds(unrelated)[1]).not.toMatch(/older|newer|open/);
  });
});

describe('addBoard', () => {
  it('seeds a project board with tiles in order', () => {
    const workspace = addBoard(workspaceWith(), 'project-board', {
      name: 'armada',
      projectCwd: 'C:\\dev',
      tiles: [
        { kind: 'claude', sessionId: 'x', cwd: 'C:\\dev' },
        { kind: 'claude', sessionId: 'y', cwd: 'C:\\dev' },
      ],
    });
    const board = workspace.boards.find((candidate) => candidate.id === 'project-board')!;
    expect(board.projectCwd).toBe('C:\\dev');
    expect(board.tiles.map((item) => (item.kind === 'claude' ? item.sessionId : ''))).toEqual(['x', 'y']);
  });

  it('hands a closed tile to only one of the conversations that pinned in it', () => {
    const pinned = (sessionId: string, pinnedAt: number) => ({ tileId: 'shared', fileName: `${sessionId}.html`, cwd: 'C:\\dev', sessionId, pinnedAt });
    const workspace = addBoard({ ...workspaceWith(), pinnedDiagrams: [pinned('before-clear', 1), pinned('after-clear', 2)] }, 'project-board', {
      name: 'armada',
      tiles: [
        { kind: 'claude', sessionId: 'before-clear', cwd: 'C:\\dev' },
        { kind: 'claude', sessionId: 'after-clear', cwd: 'C:\\dev' },
      ],
    });
    const tileIds = workspace.boards.find((board) => board.id === 'project-board')!.tiles.map((item) => item.id);
    expect(tileIds.filter((id) => id === 'shared')).toHaveLength(1);
    expect(new Set(tileIds).size).toBe(2);
  });
});

describe('setNotesText', () => {
  it('updates notes tiles only', () => {
    const notes: Tile = { kind: 'notes', id: 'n', text: '', layout: { x: 0, y: 0, w: 3, h: 6 }, weight: 1, isCollapsed: false };
    const workspace = setNotesText(workspaceWith(tile('a', 0, 0, 3, 6), notes), 'board', 'n', 'hello');
    expect(workspace.boards[0]!.tiles[1]).toMatchObject({ kind: 'notes', text: 'hello' });
    expect(setNotesText(workspace, 'board', 'a', 'x').boards[0]!.tiles[0]).toEqual(tile('a', 0, 0, 3, 6));
  });
});

describe('swapTiles and moveTile', () => {
  const three = workspaceWith(tile('a', 0, 0, 4, 6), tile('b', 4, 0, 4, 6), tile('c', 8, 0, 4, 6));

  it('swaps two tiles by id and ignores unknown ids', () => {
    expect(tileIds(swapTiles(three, 'board', 'a', 'c'))).toEqual(['c', 'b', 'a']);
    expect(tileIds(swapTiles(three, 'board', 'a', 'zzz'))).toEqual(['a', 'b', 'c']);
  });

  it('moves a tile one step and stops at the edges', () => {
    expect(tileIds(moveTile(three, 'board', 'b', 1))).toEqual(['a', 'c', 'b']);
    expect(tileIds(moveTile(three, 'board', 'a', -1))).toEqual(['a', 'b', 'c']);
  });

  it('steps past a board-wide note that is not part of the layout', () => {
    const withNote = addTile(workspaceWith(tile('a', 0, 0, 4, 6), tile('b', 4, 0, 4, 6)), 'board', { kind: 'notes', text: '' });
    const noteId = withNote.boards[0]!.tiles[2]!.id;
    expect(tileIds(moveTile(withNote, 'board', 'a', 1))).toEqual(['b', 'a', noteId]);
    expect(tileIds(moveTile(withNote, 'board', 'b', 1))).toEqual(['a', 'b', noteId]);
  });

  it('steps past a collapsed tile, and moves a collapsed tile only among collapsed ones', () => {
    const collapsed = toggleTileCollapsed(toggleTileCollapsed(workspaceWith(tile('a', 0, 0, 4, 6), tile('b', 4, 0, 4, 6), tile('c', 8, 0, 4, 6), tile('d', 0, 6, 4, 6)), 'board', 'b'), 'board', 'd');
    expect(tileIds(moveTile(collapsed, 'board', 'a', 1))).toEqual(['c', 'b', 'a', 'd']);
    expect(tileIds(moveTile(collapsed, 'board', 'b', 1))).toEqual(['a', 'd', 'c', 'b']);
  });
});

describe('moveTiles', () => {
  const withTarget = (workspace: Workspace, ...tiles: Tile[]): Workspace => ({
    ...workspace,
    boards: [...workspace.boards, { id: 'target', name: 'Target', layoutMode: 'auto', rowWeights: [], lanes: {}, laneOrder: [], tiles }],
  });
  const tileIdsOn = (workspace: Workspace, boardId: string): string[] => workspace.boards.find((board) => board.id === boardId)!.tiles.map((item) => item.id);

  it('keeps the tile id so its session keeps running, and places it after its project siblings without overlap', () => {
    const start = withTarget(workspaceWith(tile('a', 0, 0, 4, 6), tile('b', 4, 0, 4, 6)), tile('x', 0, 0, 6, 6), tile('y', 6, 0, 6, 6, 1, 'C:\\other'));
    const moved = moveTiles(start, 'board', ['b'], 'target');
    expect(tileIdsOn(moved, 'board')).toEqual(['a']);
    expect(tileIdsOn(moved, 'target')).toEqual(['x', 'b', 'y']);
    expect(moved.boards[1]!.tiles[1]!.layout).toEqual({ x: 0, y: 6, w: 4, h: 6 });
  });

  it('moves several tiles in board order and leaves the source board empty', () => {
    const moved = moveTiles(withTarget(workspaceWith(tile('a', 0, 0, 4, 6), tile('b', 4, 0, 4, 6))), 'board', ['b', 'a'], 'target');
    expect(tileIdsOn(moved, 'board')).toEqual([]);
    expect(tileIdsOn(moved, 'target')).toEqual(['a', 'b']);
  });

  it('ignores a move onto the same board or to a board that does not exist', () => {
    const start = withTarget(workspaceWith(tile('a', 0, 0, 4, 6)));
    expect(moveTiles(start, 'board', ['a'], 'board')).toBe(start);
    expect(moveTiles(start, 'board', ['a'], 'missing')).toBe(start);
  });
});

describe('toggleTileCollapsed', () => {
  it('flips one tile and leaves the others expanded', () => {
    const start = workspaceWith(tile('a', 0, 0, 4, 6), tile('b', 4, 0, 4, 6));
    const collapsed = toggleTileCollapsed(start, 'board', 'b');
    expect(collapsed.boards[0]!.tiles.map((item) => item.isCollapsed)).toEqual([false, true]);
    expect(toggleTileCollapsed(collapsed, 'board', 'b')).toEqual(start);
  });
});

describe('weights', () => {
  it('sets and clamps tile weights', () => {
    const workspace = setTileWeights(workspaceWith(tile('a', 0, 0, 4, 6), tile('b', 4, 0, 4, 6)), 'board', { a: 9, b: 0.01 });
    expect(workspace.boards[0]!.tiles.map((item) => item.weight)).toEqual([4, 0.25]);
  });

  it('scales a single tile weight', () => {
    expect(scaleTileWeight(workspaceWith(tile('a', 0, 0, 4, 6, 2)), 'board', 'a', 1.5).boards[0]!.tiles[0]!.weight).toBe(3);
  });
});

describe('lanes', () => {
  it('stores lane weights, collapse state, and order per board', () => {
    const start = workspaceWith(tile('a', 0, 0, 4, 6));
    const weighted = setLaneWeights(start, 'board', { 'C:\\dev': 2.5, 'C:\\x': 0.1 });
    expect(weighted.boards[0]!.lanes).toEqual({ 'C:\\dev': { weight: 2.5, isCollapsed: false }, 'C:\\x': { weight: 0.25, isCollapsed: false } });
    expect(toggleLaneCollapsed(weighted, 'board', 'C:\\dev').boards[0]!.lanes['C:\\dev']).toEqual({ weight: 2.5, isCollapsed: true });
    expect(setLaneOrder(start, 'board', ['C:\\x', 'C:\\dev']).boards[0]!.laneOrder).toEqual(['C:\\x', 'C:\\dev']);
  });

  it('keeps the helper column at its narrower default width when it is first collapsed', () => {
    const collapsed = toggleLaneCollapsed(workspaceWith(tile('a', 0, 0, 4, 6)), 'board', HELPER_COLUMN_KEY);
    expect(collapsed.boards[0]!.lanes[HELPER_COLUMN_KEY]).toEqual({ weight: 0.5, isCollapsed: true });
  });
});

describe('moveTile beside a helper column', () => {
  it('steps past shells, which live in the helper column', () => {
    const withShell = addTile(workspaceWith(tile('a', 0, 0, 4, 6)), 'board', { kind: 'shell', cwd: 'C:\\dev' }, 'a');
    const shellId = withShell.boards[0]!.tiles[1]!.id;
    const withSecond = addTile(withShell, 'board', { kind: 'claude', sessionId: 'b', cwd: 'C:\\dev' });
    const secondId = withSecond.boards[0]!.tiles[2]!.id;
    expect(tileIds(moveTile(withSecond, 'board', 'a', 1))).toEqual([secondId, shellId, 'a']);
  });
});

describe('reflowFreeLayout', () => {
  it('rewrites free layouts from the tiling so tiles fill the visible area', () => {
    const workspace = reflowFreeLayout(workspaceWith(tile('a', 0, 0, 3, 6), tile('b', 0, 30, 3, 6)), 'board', 24 * 20 + 8 * 21);
    expect(workspace.boards[0]!.tiles.map((item) => item.layout)).toEqual([
      { x: 0, y: 0, w: 6, h: 20 },
      { x: 6, y: 0, w: 6, h: 20 },
    ]);
  });
});

describe('applyLayouts and nudgeTile', () => {
  it('clamps positions inside the grid', () => {
    const workspace = applyLayouts(workspaceWith(tile('a', 0, 0, 6, 14)), 'board', [{ i: 'a', x: 10, y: 0, w: 6, h: 14 }]);
    expect(workspace.boards[0]!.tiles[0]!.layout.x).toBe(GRID_COLUMNS - 6);
  });

  it('nudges by a delta without going below the minimum size', () => {
    const workspace = nudgeTile(workspaceWith(tile('a', 2, 0, 3, 6)), 'board', 'a', { x: -1, w: -1 });
    expect(workspace.boards[0]!.tiles[0]!.layout).toEqual({ x: 1, y: 0, w: 3, h: 6 });
  });
});

describe('hasLayoutChanged', () => {
  it('is false when every layout matches the board', () => {
    const board = workspaceWith(tile('a', 0, 0, 6, 14)).boards[0]!;
    expect(hasLayoutChanged(board, [{ i: 'a', x: 0, y: 0, w: 6, h: 14 }])).toBe(false);
    expect(hasLayoutChanged(board, [{ i: 'a', x: 1, y: 0, w: 6, h: 14 }])).toBe(true);
  });
});

describe('rebindClaudeTile', () => {
  it('points the tile at the new session id', () => {
    const workspace = workspaceWith(tile('a', 0, 0, 6, 14));
    const next = rebindClaudeTile(workspace, 'board', 'a', 'fresh');
    expect(next.boards[0]!.tiles[0]).toMatchObject({ kind: 'claude', sessionId: 'fresh' });
  });

  it('returns the same workspace when the id is unchanged or the tile is not a claude tile', () => {
    const notes: Tile = { kind: 'notes', id: 'n', text: '', layout: { x: 0, y: 0, w: 6, h: 14 }, weight: 1, isCollapsed: false };
    const workspace = workspaceWith(tile('a', 0, 0, 6, 14), notes);
    expect(rebindClaudeTile(workspace, 'board', 'a', 'a')).toBe(workspace);
    expect(rebindClaudeTile(workspace, 'board', 'n', 'fresh')).toBe(workspace);
  });
});

describe('updateDiagramDock', () => {
  it('starts a Claude tile from the default dock and merges each change into it', () => {
    const opened = updateDiagramDock(workspaceWith(tile('a', 0, 0, 6, 14)), 'a', { isOpen: true, selectedFileName: 'flow.mmd' });
    const resized = updateDiagramDock(opened, 'a', { heightFraction: 0.3 });
    const claudeTile = resized.boards[0]!.tiles[0]!;
    expect(claudeTile.kind === 'claude' && claudeTile.diagramDock).toEqual({ isOpen: true, heightFraction: 0.3, selectedFileName: 'flow.mmd' });
  });

  it('returns the same workspace when nothing changes, so no save follows', () => {
    const opened = updateDiagramDock(workspaceWith(tile('a', 0, 0, 6, 14)), 'a', { isOpen: true, selectedFileName: 'flow.mmd' });
    expect(updateDiagramDock(opened, 'a', { isOpen: true, selectedFileName: 'flow.mmd' })).toBe(opened);
    expect(updateDiagramDock(opened, 'closed-tile', { isOpen: true })).toBe(opened);
  });

  it('leaves tiles that are not Claude tiles alone', () => {
    const notes: Tile = { kind: 'notes', id: 'n', text: '', layout: { x: 0, y: 0, w: 6, h: 14 }, weight: 1, isCollapsed: false };
    const workspace = workspaceWith(notes);
    expect(updateDiagramDock(workspace, 'n', { isOpen: true })).toBe(workspace);
  });
});
