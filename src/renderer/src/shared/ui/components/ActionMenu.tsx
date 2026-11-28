import { useCallback, useRef, useState, type MouseEvent } from 'react';
import { ActionContextMenu, type ContextMenuOpening } from './ActionContextMenu';
import type { ActionMenuEntry } from './ActionMenuList';

interface ActionMenuProps {
  label: string;
  entries: ActionMenuEntry[];
}

export function ActionMenu({ label, entries }: ActionMenuProps) {
  const [opening, setOpening] = useState<ContextMenuOpening>();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpening(undefined), []);

  const toggle = (event: MouseEvent<HTMLButtonElement>): void => {
    if (opening) {
      close();
      return;
    }
    setOpening({ anchor: event.currentTarget.getBoundingClientRect(), isOpenedByKeyboard: event.detail === 0, isEndAligned: true });
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="hud-glyph px-1 text-muted"
        data-glyph="⋮"
        onClick={toggle}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={opening !== undefined}
      >
        ⋮
      </button>
      {opening && <ActionContextMenu {...opening} entries={entries} triggerRef={buttonRef} onClose={close} />}
    </>
  );
}
