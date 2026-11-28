import { DIAGRAM_PAGE_SCHEME, type DiagramSummary } from '@shared/diagrams/diagramSchemas';

export const diagramPageUrl = (tileId: string, { fileName, updatedAt }: DiagramSummary): string =>
  `${DIAGRAM_PAGE_SCHEME}://${tileId}/${encodeURIComponent(fileName)}?v=${updatedAt}`;
