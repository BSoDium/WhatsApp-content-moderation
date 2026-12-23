// The list column's content is at most this wide; the pane adds the same 2rem of side padding (`lg:px-8`) each side, which is also the least margin the content keeps on narrow desktops.
export const CONTENT_MAX_WIDTH_PX = 896;
export const PANE_SIDE_PADDING_PX = 32;

// From here up the page has room for two contact columns, both while browsing and next to an open contact, so opening one never reflows the list.
export const WIDE_VIEWPORT_MIN_PX = 1400;
export const WIDE_CONTENT_MAX_WIDTH_PX = 1760;

const HALF = 0.5;
const WIDE_DETAIL_SHARE = 0.36;
const WIDE_DETAIL_MIN_PX = 500;
const WIDE_DETAIL_MAX_PX = 760;

export function isWideViewport(viewportWidth: number): boolean {
  return viewportWidth >= WIDE_VIEWPORT_MIN_PX;
}

export function browsingListPane(viewportWidth: number) {
  const contentMax = isWideViewport(viewportWidth) ? WIDE_CONTENT_MAX_WIDTH_PX : CONTENT_MAX_WIDTH_PX;
  const width = Math.min(viewportWidth, contentMax + 2 * PANE_SIDE_PADDING_PX);
  return { width, marginLeft: (viewportWidth - width) / 2 };
}

export function detailPaneWidth(viewportWidth: number): number {
  if (!isWideViewport(viewportWidth)) return viewportWidth * HALF;
  const preferred = Math.min(Math.max(viewportWidth * WIDE_DETAIL_SHARE, WIDE_DETAIL_MIN_PX), WIDE_DETAIL_MAX_PX);
  // On ultra-wide screens the list stops at its own cap and the contact takes what is left.
  return Math.max(preferred, viewportWidth - browsingListPane(viewportWidth).width);
}

export function listPaneTarget(isDesktop: boolean, expanded: boolean, viewportWidth: number) {
  if (!isDesktop) return { width: '100%', marginLeft: 0 };
  if (expanded) return { width: viewportWidth - detailPaneWidth(viewportWidth), marginLeft: 0 };
  return browsingListPane(viewportWidth);
}

// Closed `x` starts the detail pane's left edge at the browsing list pane's right edge, so both edges travel the same distance.
// Both layouts must set the same keys: Framer Motion leaves a property at its last value when the next target omits it, so a missing `width` or `x` would carry one breakpoint's geometry into the other.
export function detailPaneTarget(isDesktop: boolean, expanded: boolean, viewportWidth: number) {
  if (!isDesktop) return { width: '100%', x: 0, opacity: 1 };
  const list = browsingListPane(viewportWidth);
  const width = detailPaneWidth(viewportWidth);
  return {
    width,
    x: expanded ? 0 : list.marginLeft + list.width - (viewportWidth - width),
    opacity: expanded ? 1 : 0,
  };
}
