import { useState, type CSSProperties } from 'react';
import type { PinnedDiagram } from '@shared/workspace/workspaceSchemas';
import { confirmDestructiveAction } from '@renderer/app/stores/confirmationStore';
import { TRUNCATED_TOOLTIP_PROPS } from '@renderer/app/tooltips';
import { useWorkspaceQuery } from '@renderer/domains/workspace';
import { StrokeIconButton } from '@renderer/shared/ui/components/StrokeIconButton';
import { DIALOG_EXIT_MS, useDialogPresence } from '@renderer/shared/ui/hooks/useDialogPresence';
import { useDiagramPins } from '../../../hooks/useDiagramPins';
import { DIAGRAM_SAVE_LABELS, useDiagramSave } from '../../../hooks/useDiagramSave';
import { useExistingPinnedDiagrams } from '../../../hooks/useExistingPinnedDiagrams';
import { groupPinsByConversation, type PinnedDiagramEntry } from '../../../model/pinnedDiagramGroups';
import { openSourceConversationLabel, PIN_LABEL } from '../../../model/pinnedDiagramLabels';
import { DiagramViewDialog } from '../dock/DiagramViewDialog';
import { DiagramGalleryCard } from './DiagramGalleryCard';

const TITLE_ID = 'diagram-gallery-dialog-title';

type DiagramSource = Pick<PinnedDiagram, 'sessionId' | 'cwd'>;

const pinKeyOf = ({ tileId, fileName }: PinnedDiagram): string => `${tileId}/${fileName}`;

interface DiagramGalleryDialogProps {
  isOpen: boolean;
  cwd: string | undefined;
  projectName: string;
  conversationTitles: ReadonlyMap<string, string>;
  onOpenConversation(source: DiagramSource): void;
  onClose(): void;
}

export function DiagramGalleryDialog({ isOpen, cwd, projectName, conversationTitles, onOpenConversation, onClose }: DiagramGalleryDialogProps) {
  const { dialogRef, isShown, isLeaving, backdropDismissProps } = useDialogPresence(isOpen);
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
      {...backdropDismissProps(onClose)}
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

interface DiagramGalleryGridProps {
  cwd: string;
  conversationTitles: ReadonlyMap<string, string>;
  onOpenConversation(source: DiagramSource): void;
}

function DiagramGalleryGrid({ cwd, conversationTitles, onOpenConversation }: DiagramGalleryGridProps) {
  const { unpin } = useDiagramPins();
  const { existing, isPending } = useExistingPinnedDiagrams();
  const boards = useWorkspaceQuery().data?.boards ?? [];
  const [openedKey, setOpenedKey] = useState<string>();
  const openTileIds = new Set(boards.flatMap((board) => board.tiles.map((tile) => tile.id)));
  const entries = existing
    .filter(({ pin }) => pin.cwd === cwd)
    .sort((a, b) => b.pin.pinnedAt - a.pin.pinnedAt)
    .map((entry): PinnedDiagramEntry => ({ ...entry, conversationTitle: conversationTitles.get(entry.pin.sessionId) }));
  const openedEntry = entries.find(({ pin }) => pinKeyOf(pin) === openedKey);

  const openSource = ({ sessionId, cwd: sourceCwd }: PinnedDiagram): void => {
    setOpenedKey(undefined);
    onOpenConversation({ sessionId, cwd: sourceCwd });
  };

  const confirmUnpin = async ({ tileId, fileName }: PinnedDiagram): Promise<void> => {
    const isConfirmed = await confirmDestructiveAction({
      title: 'Unpin diagram',
      message: openTileIds.has(tileId)
        ? `Unpin ${fileName}? It will be deleted at the first Armada start after its tile closes, or after 14 days without changes.`
        : `Unpin ${fileName}? Its tile is closed, so it will be deleted the next time Armada starts.`,
      actionLabel: 'Unpin',
    });
    if (!isConfirmed) return;
    setOpenedKey(undefined);
    unpin(tileId, fileName);
  };

  if (isPending) return null;
  return (
    <div className="max-h-[70vh] overflow-y-auto px-5 pt-3 pb-5">
      {entries.length === 0 ? (
        <p className="text-[13px] text-muted">No pinned diagrams for this project yet. Pin one from the bar above a tile's diagram.</p>
      ) : (
        groupPinsByConversation(entries).map(({ conversationTitle, entries: groupEntries }) => (
          <section key={conversationTitle ? groupEntries[0]!.pin.sessionId : 'unknown'} className="mb-5 last:mb-0">
            <h3 className="mb-2 flex min-w-0 items-center gap-1.5">
              <span className="readout truncate text-[12px] text-fg" {...TRUNCATED_TOOLTIP_PROPS}>
                {conversationTitle ?? 'Other'}
              </span>
              {conversationTitle && (
                <StrokeIconButton icon="claude" label={openSourceConversationLabel(conversationTitle)} onClick={() => openSource(groupEntries[0]!.pin)} />
              )}
            </h3>
            <div className="diagram-gallery-grid">
              {groupEntries.map(({ pin, diagram }) => (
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
        ))
      )}
      {openedEntry && (
        <PinnedDiagramFullView
          entry={openedEntry}
          onClose={() => setOpenedKey(undefined)}
          onUnpin={() => void confirmUnpin(openedEntry.pin)}
          onOpenConversation={() => openSource(openedEntry.pin)}
        />
      )}
    </div>
  );
}

interface PinnedDiagramFullViewProps {
  entry: PinnedDiagramEntry;
  onClose(): void;
  onUnpin(): void;
  onOpenConversation(): void;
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
          {conversationTitle && <StrokeIconButton icon="claude" label={openSourceConversationLabel(conversationTitle)} onClick={onOpenConversation} />}
          <StrokeIconButton icon="pin" label={PIN_LABEL} pressed onClick={onUnpin} />
          <StrokeIconButton icon="save" label={DIAGRAM_SAVE_LABELS[diagram.format]} onClick={() => save(diagram)} disabled={isSaving} />
        </>
      }
    />
  );
}
