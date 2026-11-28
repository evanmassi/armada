import { describe, expect, it } from 'vitest';
import { groupPinsByConversation, type PinnedDiagramEntry } from './pinnedDiagramGroups';

const TILE_ID = '00000000-0000-4000-8000-000000000001';

const entry = (fileName: string, sessionId: string, conversationTitle?: string): PinnedDiagramEntry => ({
  pin: { tileId: TILE_ID, fileName, cwd: 'C:\\dev', sessionId, pinnedAt: 0 },
  diagram: { fileName, format: 'mermaid', updatedAt: 0 },
  conversationTitle,
});

describe('groupPinsByConversation', () => {
  it('groups pins by conversation in the order their newest pin appears, unknown sources last', () => {
    const groups = groupPinsByConversation([
      entry('push.html', 'git', 'Git push'),
      entry('old.mmd', 'deleted-earlier'),
      entry('dose.html', 'pk', 'Dose response'),
      entry('merge.mmd', 'git', 'Git push'),
      entry('gone.svg', 'deleted-later'),
    ]);
    expect(groups.map((group) => [group.conversationTitle, group.entries.map(({ pin }) => pin.fileName)])).toEqual([
      ['Git push', ['push.html', 'merge.mmd']],
      ['Dose response', ['dose.html']],
      [undefined, ['old.mmd', 'gone.svg']],
    ]);
  });

  it('adds no unknown group when every source is known', () => {
    expect(groupPinsByConversation([entry('push.html', 'git', 'Git push')])).toHaveLength(1);
  });
});
