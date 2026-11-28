import { useState, type CSSProperties } from 'react';
import { useQueries } from '@tanstack/react-query';
import type { DiagramSummary } from '@shared/diagrams/diagramSchemas';
import type { PinnedDiagram } from '@shared/workspace/workspaceSchemas';
import { confirmDestructiveAction } from '@renderer/app/stores/confirmationStore';
import { TRUNCATED_TOOLTIP_PROPS } from '@renderer/app/tooltips';
import { useWorkspaceQuery } from '@renderer/domains/workspace';
import { StrokeIconButton } from '@renderer/shared/ui/components/StrokeIconButton';
import { DIALOG_EXIT_MS, useDialogPresence } from '@renderer/shared/ui/hooks/useDialogPresence';
import { useDiagramPins } from '../../../hooks/useDiagramPins';
import { DIAGRAM_SAVE_LABELS, useDiagramSave } from '../../../hooks/useDiagramSave';
import { tileDiagramsQueryOptions } from '../../../hooks/useTileDiagramsQuery';
import { groupPinsByConversation } from '../../../model/pinnedDiagramGroups';
import { openSourceConversationLabel, UNPIN_LABEL } from '../../../model/pinnedDiagramLabels';
import { DiagramViewDialog } from '../dock/DiagramViewDialog';
import { DiagramGalleryCard } from './DiagramGalleryCard';

const TITLE_ID = 'diagram-gallery-dialog-title';

const pinKeyOf = ({ tileId, fileName }: PinnedDiagram): string => `${tileId}/${fileName}`;

interface PinnedDiagramEntry {
  pin: PinnedDiagram;
  diagram: DiagramSummary;
  conversationTitle?: string;
}

interface DiagramSource {
  sessionId: string;
  cwd: string;
}

interface DiagramGalleryGridProps {
  cwd: string;
  conversationTitles: ReadonlyMap<string, string>;
  onOpenConversation(source: DiagramSource): void;
}

interface DiagramGalleryDialogProps {
  isOpen: boolean;
  cwd: string | undefined;
  projectName: string;
  conversationTitles: ReadonlyMap<string, string>;
  onOpenConversation(source: DiagramSource): void;
  onClose(): void;
}

export function DiagramGalleryDialog({ isOpen, cwd, projectName, conversationTitles, onOpenConversation, onClose }: DiagramGalleryDialogProps) {
  const { dialogRef, isShown, isLeaving } = useDialogPresence(isOpen);
  return (
    <dialog
      ref={dialogRef}
      className="hud-dialog diagram-gallery-dialog tone-plate"
      style={{ '--notice-exit': `${DIALOG_EXIT_MS}ms` } as CSSProperties}
      data-tone="info"
      data-leaving={isLeaving || undefined}
      aria-labelledby={TITLE_ID}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      {isShown && cwd && (
        <>
          <header className="flex items-center gap-2 pt-3.5 pr-3 pl-5">
            <h2 id={TITLE_ID} className="readout tone-text flex-1 text-[12px]">
              Pinned diagrams · {projectName}
            </h2>
            <button type="button" className="hud-glyph text-muted" data-tone="neutral" data-glyph="×" onClick={onClose} aria-label="Close">
              ×
            </button>
          </header>
          <DiagramGalleryGrid cwd={cwd} conversationTitles={conversationTitles} onOpenConversation={onOpenConversation} />
        </>
      )}
    </dialog>
  );
}

function DiagramGalleryGrid({ cwd, conversationTitles, onOpenConversation }: DiagramGalleryGridProps) {
  const { pins, unpin } = useDiagramPins();
  const boards = useWorkspaceQuery().data?.boards ?? [];
  const openTileIds = new Set(boards.flatMap((board) => board.tiles.map((tile) => tile.id)));
  const [openedKey, setOpenedKey] = useState<string>();
  const projectPins = pins.filter((pin) => pin.cwd === cwd).sort((a, b) => b.pinnedAt - a.pinnedAt);
  const tileIds = [...new Set(projectPins.map((pin) => pin.tileId))];
  const tileDiagrams = useQueries({ queries: tileIds.map(tileDiagramsQueryOptions) });
  const entries = projectPins.flatMap((pin): PinnedDiagramEntry[] => {
    const diagram = tileDiagrams[tileIds.indexOf(pin.tileId)]?.data?.find((candidate) => candidate.fileName === pin.fileName);
    return diagram ? [{ pin, diagram, conversationTitle: pin.sessionId && conversationTitles.get(pin.sessionId) }] : [];
  });
  const openedEntry = entries.find(({ pin }) => pinKeyOf(pin) === openedKey);

  const openSourceOf = ({ sessionId, cwd: sourceCwd }: PinnedDiagram): (() => void) | undefined =>
    sessionId ? () => onOpenConversation({ sessionId, cwd: sourceCwd }) : undefined;

  const confirmUnpin = async ({ tileId, fileName }: PinnedDiagram): Promise<void> => {
    const isConfirmed = await confirmDestructiveAction({
      title: 'Unpin diagram',
      message: openTileIds.has(tileId)
        ? `Unpin ${fileName}? It will be deleted once its tile is closed, or after 14 days without changes.`
        : `Unpin ${fileName}? Its tile is closed, so it will be deleted the next time Armada starts.`,
      actionLabel: 'Unpin',
    });
    if (!isConfirmed) return;
    setOpenedKey(undefined);
    unpin(tileId, fileName);
  };

  return (
    <div className="max-h-[70vh] overflow-y-auto px-5 pt-3 pb-5">
      {entries.length === 0 ? (
        <p className="text-[13px] text-muted">No pinned diagrams for this project yet. Pin one from the bar above a tile's diagram.</p>
      ) : (
        groupPinsByConversation(entries).map((group) => {
          const openSource = group.conversationTitle ? openSourceOf(group.entries[0]!.pin) : undefined;
          return (
            <section key={group.sessionId ?? 'unknown'} className="mb-5 last:mb-0">
              <h3 className="mb-2 flex min-w-0 items-center gap-1.5">
                <span className="readout truncate text-[12px] text-fg" {...TRUNCATED_TOOLTIP_PROPS}>
                  {group.conversationTitle ?? 'Other'}
                </span>
                {group.conversationTitle && openSource && (
                  <StrokeIconButton icon="claude" label={openSourceConversationLabel(group.conversationTitle)} onClick={openSource} />
                )}
              </h3>
              <div className="diagram-gallery-grid">
                {group.entries.map(({ pin, diagram }) => (
                  <DiagramGalleryCard
                    key={pinKeyOf(pin)}
                    tileId={pin.tileId}
                    diagram={diagram}
                    onOpen={() => setOpenedKey(pinKeyOf(pin))}
                    onUnpin={() => void confirmUnpin(pin)}
                  />
                ))}
              </div>
            </section>
          );
        })
      )}
      {openedEntry && (
        <PinnedDiagramFullView
          entry={openedEntry}
          onClose={() => setOpenedKey(undefined)}
          onUnpin={() => void confirmUnpin(openedEntry.pin)}
          onOpenConversation={openSourceOf(openedEntry.pin)}
        />
      )}
    </div>
  );
}

interface PinnedDiagramFullViewProps {
  entry: PinnedDiagramEntry;
  onClose(): void;
  onUnpin(): void;
  onOpenConversation: (() => void) | undefined;
}

function PinnedDiagramFullView({ entry: { pin, diagram, conversationTitle }, onClose, onUnpin, onOpenConversation }: PinnedDiagramFullViewProps) {
  const { save, isSaving } = useDiagramSave(pin.tileId);

  return (
    <DiagramViewDialog
      tileId={pin.tileId}
      diagram={diagram}
      isFullView
      onExitFullView={onClose}
      fullViewActions={
        <>
          {conversationTitle && onOpenConversation && (
            <StrokeIconButton icon="claude" label={openSourceConversationLabel(conversationTitle)} onClick={onOpenConversation} />
          )}
          <StrokeIconButton icon="pin" label={UNPIN_LABEL} pressed onClick={onUnpin} />
          <StrokeIconButton icon="save" label={DIAGRAM_SAVE_LABELS[diagram.format]} onClick={() => save(diagram)} disabled={isSaving} />
        </>
      }
    />
  );
}
