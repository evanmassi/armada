import type { DiagramSummary } from '@shared/diagrams/diagramSchemas';
import type { PinnedDiagram } from '@shared/workspace/workspaceSchemas';

export interface PinnedDiagramEntry {
  pin: PinnedDiagram;
  diagram: DiagramSummary;
  conversationTitle: string | undefined;
}

interface PinnedDiagramGroup {
  conversationTitle: string | undefined;
  entries: PinnedDiagramEntry[];
}

export function groupPinsByConversation(newestFirst: PinnedDiagramEntry[]): PinnedDiagramGroup[] {
  const groups = new Map<string, PinnedDiagramGroup>();
  const unknown: PinnedDiagramGroup = { conversationTitle: undefined, entries: [] };
  for (const entry of newestFirst) {
    if (!entry.conversationTitle) {
      unknown.entries.push(entry);
      continue;
    }
    const group = groups.get(entry.pin.sessionId) ?? { conversationTitle: entry.conversationTitle, entries: [] };
    group.entries.push(entry);
    groups.set(entry.pin.sessionId, group);
  }
  return unknown.entries.length > 0 ? [...groups.values(), unknown] : [...groups.values()];
}
