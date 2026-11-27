import { useEffect, useRef, useState } from 'react';

export const DIALOG_EXIT_MS = 220;

export function useDialogPresence(isOpen: boolean) {
  const dialogRef = useRef<HTMLDialogElement>(null);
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

  return { dialogRef, isShown, isLeaving };
}
