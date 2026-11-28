import { useEffect, type RefObject } from 'react';

export function useOutsidePress(refs: RefObject<HTMLElement | null>[], onOutsidePress: () => void): void {
  useEffect(() => {
    const handlePress = (event: MouseEvent): void => {
      if (!refs.some((ref) => ref.current?.contains(event.target as Node))) onOutsidePress();
    };
    document.addEventListener('mousedown', handlePress);
    return () => document.removeEventListener('mousedown', handlePress);
  }, [refs, onOutsidePress]);
}
