export interface Place {
  scroller: HTMLElement;
  // The rows in view and where they are on screen, first the best one to hold on to.
  rows: { element: HTMLElement; top: number }[];
}

function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return null;
}

/** The `[data-place]` rows being read inside `root`, or null while the first one is still in view, or nothing is. */
export function placeOf(root: HTMLElement, coveredTopPx: number): Place | null {
  const elements = [...root.querySelectorAll<HTMLElement>('[data-place]')];
  const scroller = scrollerOf(root);
  if (!scroller || elements.length === 0) return null;

  const view = scroller.getBoundingClientRect();
  const viewTop = view.top + coveredTopPx;
  if (elements[0].getBoundingClientRect().top >= viewTop) return null;

  const visible = elements.map((element) => ({ element, rect: element.getBoundingClientRect() })).filter(({ rect }) => rect.bottom > viewTop && rect.top < view.bottom);
  // A row cut off at the top may itself change height, so a whole one is a better hold.
  const whole = visible.filter(({ rect }) => rect.top >= viewTop);
  const cut = visible.filter(({ rect }) => rect.top < viewTop);
  return { scroller, rows: [...whole, ...cut].map(({ element, rect }) => ({ element, top: rect.top })) };
}
