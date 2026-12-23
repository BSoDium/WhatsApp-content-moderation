import { useLayoutEffect, useState } from 'react';

interface ElementSize {
  width: number;
  height: number;
}

/** Layout size of an element, ignoring CSS transforms. `null` until the returned ref is attached and measured. */
export function useElementSize(): [(element: HTMLElement | null) => void, ElementSize | null] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState<ElementSize | null>(null);

  useLayoutEffect(() => {
    if (!element) return;
    const measure = () => setSize({ width: element.offsetWidth, height: element.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      setSize(null);
    };
  }, [element]);

  return [setElement, size];
}
