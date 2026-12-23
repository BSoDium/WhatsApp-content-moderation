import { useTitleBarArea } from '@/lib/useTitleBarArea';

/**
 * Lets the window be moved by its title bar when the page is drawn under it.
 * Render it before everything else: controls opt out with `app-region: no-drag`,
 * and only those that come later in the document can.
 */
export function TitleBarDragArea() {
  const area = useTitleBarArea();
  if (!area) return null;
  return <div aria-hidden="true" className="fixed inset-x-0 top-0 [app-region:drag]" style={{ height: area.height }} />;
}
