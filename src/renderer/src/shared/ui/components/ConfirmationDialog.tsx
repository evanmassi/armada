import { useState, type CSSProperties } from 'react';
import { useConfirmationStore } from '@renderer/app/stores/confirmationStore';
import { DIALOG_EXIT_MS, useDialogPresence } from '../hooks/useDialogPresence';
import { ToneIcon } from './ToneIcon';

const TITLE_ID = 'confirmation-dialog-title';

export function ConfirmationDialog() {
  const pending = useConfirmationStore((state) => state.pending);
  const settle = useConfirmationStore((state) => state.settle);
  const { dialogRef, isShown, isLeaving } = useDialogPresence(pending !== undefined);
  const [shown, setShown] = useState(pending);
  if (pending && pending !== shown) setShown(pending);

  return (
    <dialog
      ref={dialogRef}
      className="hud-dialog confirmation-dialog tone-plate"
      style={{ '--notice-exit': `${DIALOG_EXIT_MS}ms` } as CSSProperties}
      data-tone="danger"
      data-leaving={isLeaving || undefined}
      role="alertdialog"
      aria-labelledby={TITLE_ID}
      onCancel={(event) => {
        event.preventDefault();
        settle(false);
      }}
      onClick={(event) => event.target === event.currentTarget && settle(false)}
    >
      {isShown && shown && (
        <div className="py-4 pr-[18px] pl-5">
          <h2 id={TITLE_ID} className="readout tone-text mb-1.5 flex items-center gap-2 text-[12px]">
            <ToneIcon tone="danger" />
            {shown.title}
          </h2>
          <p className="mb-4 text-[14px] leading-relaxed">{shown.message}</p>
          <div className="flex justify-end gap-2">
            <button type="button" className="readout hud-button text-muted" onClick={() => settle(false)}>
              Cancel
            </button>
            <button type="button" className="readout hud-button tone-text" data-tone="danger" onClick={() => settle(true)}>
              {shown.actionLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
