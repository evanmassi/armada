import { useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type RefObject } from 'react';
import { ActionMenuList, focusFirstMenuItem, type ActionMenuEntry } from './ActionMenuList';
import { FloatingPanel, type FloatingAnchor } from './FloatingPanel';

export interface ContextMenuOpening {
  anchor: FloatingAnchor;
  isOpenedByKeyboard: boolean;
  isEndAligned?: boolean;
}

interface ActionContextMenuProps extends ContextMenuOpening {
  entries: ActionMenuEntry[];
  triggerRef?: RefObject<HTMLElement | null>;
  onClose(): void;
}

export function contextMenuOpeningOf(event: ReactMouseEvent<HTMLElement>): ContextMenuOpening {
  event.preventDefault();
  const isOpenedByKeyboard = event.clientX === 0 && event.clientY === 0;
  const anchor = isOpenedByKeyboard
    ? event.currentTarget.getBoundingClientRect()
    : { left: event.clientX, right: event.clientX, top: event.clientY, bottom: event.clientY };
  return { anchor, isOpenedByKeyboard };
}

export function ActionContextMenu({ anchor, isOpenedByKeyboard, isEndAligned, entries, triggerRef, onClose }: ActionContextMenuProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const [opener] = useState(() => document.activeElement);

  useLayoutEffect(() => {
    if (isOpenedByKeyboard) focusFirstMenuItem(listRef.current);
    else listRef.current?.focus();
  }, [isOpenedByKeyboard]);

  const dismiss = (): void => {
    onClose();
    if (opener instanceof HTMLElement) opener.focus();
  };

  return (
    <FloatingPanel anchor={anchor} isEndAligned={isEndAligned} triggerRef={triggerRef} onClose={onClose}>
      <ActionMenuList entries={entries} listRef={listRef} onChosen={onClose} onDismiss={dismiss} />
    </FloatingPanel>
  );
}
