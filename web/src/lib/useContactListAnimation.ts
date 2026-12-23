import { useEffect } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { fadeAndSlide } from '@/lib/listReorderAnimation';

/** Animates rows entering, leaving and reordering. Off until `ready`, or the first load would play it for the whole list. */
export function useContactListAnimation(ready: boolean) {
  const [listRef, setEnabled] = useAutoAnimate<HTMLUListElement>(fadeAndSlide);

  useEffect(() => {
    if (!ready) {
      setEnabled(false);
      return;
    }
    const frame = requestAnimationFrame(() => setEnabled(true));
    return () => cancelAnimationFrame(frame);
  }, [ready, setEnabled]);

  return listRef;
}
