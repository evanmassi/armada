import type { DiagramSummary } from '@shared/diagrams/diagramSchemas';
import { StrokeIconButton, StrokeIconDrawing } from '@renderer/shared/ui/components/StrokeIconButton';
import { useRenderedDiagramQuery } from '../../../hooks/useRenderedDiagramQuery';
import { diagramPageUrl } from '../../../model/diagramPageUrl';
import { svgImageSource } from '../../../model/diagramSvg';
import { PIN_LABEL } from '../../../model/pinnedDiagramLabels';

const UPDATED_FORMAT = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

interface DiagramGalleryCardProps {
  tileId: string;
  diagram: DiagramSummary;
  onOpen(): void;
  onUnpin(): void;
}

export function DiagramGalleryCard({ tileId, diagram, onOpen, onUnpin }: DiagramGalleryCardProps) {
  return (
    <div className="diagram-gallery-card relative flex min-w-0 flex-col">
      <span className="diagram-gallery-preview grid place-items-center">
        {diagram.format === 'html' ? (
          <>
            <iframe
              className="diagram-gallery-page"
              sandbox="allow-scripts"
              src={diagramPageUrl(tileId, diagram)}
              title={diagram.fileName}
              tabIndex={-1}
              aria-hidden="true"
              loading="lazy"
            />
            <span className="diagram-gallery-play-badge text-accent">
              <StrokeIconDrawing icon="play" className="h-4 w-4" />
            </span>
          </>
        ) : (
          <StaticDiagramPreview tileId={tileId} diagram={diagram} />
        )}
      </span>
      <span className="truncate px-2 pt-1.5 text-[13px] text-fg">{diagram.fileName}</span>
      <span className="px-2 pb-1.5 text-[11px] text-muted">{UPDATED_FORMAT.format(diagram.updatedAt)}</span>
      <button type="button" className="absolute inset-0" onClick={onOpen} aria-label={`Open ${diagram.fileName} in full view`} data-tooltip="Open in full view" />
      <span className="absolute top-1 right-1">
        <StrokeIconButton icon="pin" label={PIN_LABEL} pressed onClick={onUnpin} />
      </span>
    </div>
  );
}

function StaticDiagramPreview({ tileId, diagram }: Pick<DiagramGalleryCardProps, 'tileId' | 'diagram'>) {
  const { data: svg, isError } = useRenderedDiagramQuery(tileId, diagram);
  if (isError) return <span className="text-[11px] text-danger">Could not draw</span>;
  if (svg === undefined) return null;
  if (diagram.format === 'mermaid') return <span className="diagram-mermaid diagram-gallery-mermaid" dangerouslySetInnerHTML={{ __html: svg }} />;
  return <img className="max-h-full max-w-full select-none" src={svgImageSource(svg)} alt="" draggable={false} />;
}
