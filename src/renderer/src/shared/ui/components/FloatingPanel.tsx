import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useOutsidePress } from '../hooks/useOutsidePress';

export interface FloatingAnchor {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface FloatingPanelProps {
  anchor: FloatingAnchor;
  isEndAligned?: boolean;
  triggerRef?: RefObject<HTMLElement | null>;
  shouldCloseOnWindowBlur?: boolean;
  onClose(): void;
  children: ReactNode;
}

const WINDOW_MARGIN_PX = 4;

const clampToWindow = (start: number, size: number, windowSize: number): number =>
  Math.max(WINDOW_MARGIN_PX, Math.min(start, windowSize - size - WINDOW_MARGIN_PX));

export function FloatingPanel({ anchor, isEndAligned = false, triggerRef, shouldCloseOnWindowBlur = true, onClose, children }: FloatingPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: anchor.left, y: anchor.bottom });
  const insideRefs = useMemo(() => (triggerRef ? [panelRef, triggerRef] : [panelRef]), [triggerRef]);
  useOutsidePress(insideRefs, onClose);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const place = (): void => {
      const fitsBelow = anchor.bottom + panel.offsetHeight + WINDOW_MARGIN_PX <= window.innerHeight;
      setPosition({
        x: clampToWindow(isEndAligned ? anchor.right - panel.offsetWidth : anchor.left, panel.offsetWidth, window.innerWidth),
        y: clampToWindow(fitsBelow ? anchor.bottom : anchor.top - panel.offsetHeight, panel.offsetHeight, window.innerHeight),
      });
    };
    place();
    const resizeObserver = new ResizeObserver(place);
    resizeObserver.observe(panel);
    return () => resizeObserver.disconnect();
  }, [anchor, isEndAligned]);

  useEffect(() => {
    const closeUnlessInside = (event: Event): void => {
      if (!(event.target instanceof Node && panelRef.current?.contains(event.target))) onClose();
    };
    const listeners = new AbortController();
    window.addEventListener('scroll', closeUnlessInside, { capture: true, signal: listeners.signal });
    window.addEventListener('resize', onClose, { signal: listeners.signal });
    if (shouldCloseOnWindowBlur) window.addEventListener('blur', onClose, { signal: listeners.signal });
    return () => listeners.abort();
  }, [onClose, shouldCloseOnWindowBlur]);

  return createPortal(
    <div ref={panelRef} className="fixed z-50" style={{ left: position.x, top: position.y }}>
      {children}
    </div>,
    document.body,
  );
}
