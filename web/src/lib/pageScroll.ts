interface PageScroll {
  // How far the page being left is scrolled.
  leaving: number;
  // Where the page being opened was left, or 0 when it always starts at its top.
  saved: number;
  // Whether both pages show the KPI tiles.
  sharesTiles: boolean;
  // The scroll position that takes the tiles out of view.
  tilesEnd: number;
}

/** On phones one pane scrolls every page. Tiles in view on both pages keep their place on screen, so the page opens as far scrolled as the last one. */
export function openingScrollTop({ leaving, saved, sharesTiles, tilesEnd }: PageScroll): number {
  return sharesTiles && leaving < tilesEnd && saved < tilesEnd ? leaving : saved;
}
