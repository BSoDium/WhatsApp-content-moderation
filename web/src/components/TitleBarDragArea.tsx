import type { CSSProperties } from 'react';
import { titleBarRowHeight } from '@/lib/titleBar';
import { useTitleBarArea } from '@/lib/useTitleBarArea';

/**
 * Lets the window be moved by its title bar when the page is drawn under it.
 * Render it before everything else: controls opt out with `app-region: no-drag`,
 * and only those that come later in the document can.
 */
export function TitleBarDragArea() {
  const area = useTitleBarArea();
  if (!area) return null;
  // The header's row is only in the title bar from `lg:` up. Below that, the page's own controls start right under the bar.
  const heights = { '--bar': `${area.height}px`, '--row': `${titleBarRowHeight(area)}px` } as CSSProperties;
  return <div aria-hidden="true" className="fixed inset-x-0 top-0 h-(--bar) lg:h-(--row) [app-region:drag]" style={heights} />;
}
