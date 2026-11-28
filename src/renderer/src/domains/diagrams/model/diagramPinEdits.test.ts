import { describe, expect, it } from 'vitest';
import { workspaceSchema, type PinnedDiagram } from '@shared/workspace/workspaceSchemas';
import { pinDiagram, unpinDiagram } from './diagramPinEdits';

const TILE_ID = '00000000-0000-4000-8000-000000000001';
const FLOW: PinnedDiagram = { tileId: TILE_ID, fileName: 'flow.html', cwd: 'C:\\dev\\armada', sessionId: '00000000-0000-4000-8000-000000000002', pinnedAt: 1 };
const MAP: PinnedDiagram = { ...FLOW, fileName: 'map.mmd', pinnedAt: 2 };
const emptyWorkspace = workspaceSchema.parse({ boards: [], projectColors: {} });

describe('diagramPinEdits', () => {
  it('pins a diagram once', () => {
    const pinned = pinDiagram(pinDiagram(emptyWorkspace, FLOW), { ...FLOW, pinnedAt: 9 });
    expect(pinned.pinnedDiagrams).toEqual([FLOW]);
  });

  it('unpins only the named diagram', () => {
    const pinned = pinDiagram(pinDiagram(emptyWorkspace, FLOW), MAP);
    expect(unpinDiagram(pinned, TILE_ID, 'flow.html').pinnedDiagrams).toEqual([MAP]);
  });
});
