import type { PinnedDiagram } from '@shared/workspace/workspaceSchemas';

interface GroupablePin {
  pin: PinnedDiagram;
  conversationTitle?: string;
}

export interface PinnedDiagramGroup<T extends GroupablePin> {
  sessionId: string | undefined;
  conversationTitle: string | undefined;
  entries: T[];
}

export function groupPinsByConversation<T extends GroupablePin>(newestFirst: T[]): PinnedDiagramGroup<T>[] {
  const groups = new Map<string, PinnedDiagramGroup<T>>();
  const unknown: PinnedDiagramGroup<T> = { sessionId: undefined, conversationTitle: undefined, entries: [] };
  for (const entry of newestFirst) {
    const { sessionId } = entry.pin;
    if (!sessionId || !entry.conversationTitle) {
      unknown.entries.push(entry);
      continue;
    }
    const group = groups.get(sessionId) ?? { sessionId, conversationTitle: entry.conversationTitle, entries: [] };
    group.entries.push(entry);
    groups.set(sessionId, group);
  }
  return unknown.entries.length > 0 ? [...groups.values(), unknown] : [...groups.values()];
}
