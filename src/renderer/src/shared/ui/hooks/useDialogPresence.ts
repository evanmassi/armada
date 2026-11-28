import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';

export const DIALOG_EXIT_MS = 220;

export function useDialogPresence(isOpen: boolean) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isPressOnBackdrop = useRef(false);
  const [isShown, setIsShown] = useState(isOpen);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      setIsShown(true);
      setIsLeaving(false);
      if (!dialog.open) dialog.showModal();
      return;
    }
    if (!dialog.open) return;
    setIsLeaving(true);
    const closeTimer = window.setTimeout(() => {
      dialog.close();
      setIsShown(false);
      setIsLeaving(false);
    }, DIALOG_EXIT_MS);
    return () => window.clearTimeout(closeTimer);
  }, [isOpen]);

  // PITFALL: a drag that starts in a field and ends past the dialog's edge clicks the dialog itself, so only a press that also began there dismisses it.
  const backdropDismissProps = (onDismiss: () => void) => ({
    onPointerDown: (event: PointerEvent<HTMLDialogElement>) => {
      isPressOnBackdrop.current = event.target === event.currentTarget;
    },
    onClick: (event: MouseEvent<HTMLDialogElement>) => {
      if (isPressOnBackdrop.current && event.target === event.currentTarget) onDismiss();
    },
  });

  return { dialogRef, isShown, isLeaving, backdropDismissProps };
}
