import { expect, test } from 'vitest';
import { browsingListPane, detailPaneTarget, detailPaneWidth, listPaneTarget, CONTENT_MAX_WIDTH_PX, PANE_SIDE_PADDING_PX, WIDE_CONTENT_MAX_WIDTH_PX, WIDE_VIEWPORT_MIN_PX } from './paneLayout';

const MAX_PANE_WIDTH = CONTENT_MAX_WIDTH_PX + 2 * PANE_SIDE_PADDING_PX;

test('a mid-size viewport gets the single capped column, centered', () => {
  expect(browsingListPane(1300)).toEqual({ width: MAX_PANE_WIDTH, marginLeft: (1300 - MAX_PANE_WIDTH) / 2 });
});

test('a wide viewport is filled up to the wide cap', () => {
  expect(browsingListPane(WIDE_VIEWPORT_MIN_PX)).toEqual({ width: WIDE_VIEWPORT_MIN_PX, marginLeft: 0 });
  expect(browsingListPane(2560).width).toBe(WIDE_CONTENT_MAX_WIDTH_PX + 2 * PANE_SIDE_PADDING_PX);
});

test('on wide viewports an open contact leaves the list more than half, up to its cap', () => {
  for (const vw of [1400, 1440, 1728, 1920, 2560, 3440]) {
    const { width } = listPaneTarget(true, true, vw);
    expect(width).toBe(vw - detailPaneWidth(vw));
    expect(width as number).toBeGreaterThan(vw / 2);
    expect(width as number).toBeLessThanOrEqual(browsingListPane(vw).width);
  }
});

test('a viewport narrower than the cap fills it with no margin', () => {
  expect(browsingListPane(900)).toEqual({ width: 900, marginLeft: 0 });
});

test('the browsing column is always centered', () => {
  for (const vw of [1024, 1100, 1300, 1920, 2560]) {
    const { width, marginLeft } = browsingListPane(vw);
    expect(marginLeft * 2 + width).toBe(vw);
  }
});

test('below the desktop breakpoint the list is full width and the detail overlays', () => {
  expect(listPaneTarget(false, false, 800)).toEqual({ width: '100%', marginLeft: 0 });
  expect(listPaneTarget(false, true, 800)).toEqual({ width: '100%', marginLeft: 0 });
  expect(detailPaneTarget(false, true, 800)).toEqual({ width: '100%', x: 0, opacity: 1 });
});

test('both breakpoints target the same properties, so crossing one never keeps stale geometry', () => {
  for (const expanded of [true, false]) {
    expect(Object.keys(detailPaneTarget(false, expanded, 800)).sort()).toEqual(Object.keys(detailPaneTarget(true, expanded, 1200)).sort());
    expect(Object.keys(listPaneTarget(false, expanded, 800)).sort()).toEqual(Object.keys(listPaneTarget(true, expanded, 1200)).sort());
  }
});

test('with a contact open the list takes the left half', () => {
  expect(listPaneTarget(true, true, 1200)).toEqual({ width: 600, marginLeft: 0 });
});

test('the detail pane is at rest (x = 0) and visible when open', () => {
  expect(detailPaneTarget(true, true, 1200)).toEqual({ width: 600, x: 0, opacity: 1 });
});

test('closed, the detail pane starts exactly at the browsing list pane right edge', () => {
  for (const vw of [1024, 1150, 1300, 1440, 1920, 2560]) {
    const list = browsingListPane(vw);
    const detailNaturalLeft = vw - detailPaneWidth(vw);
    const { x, opacity } = detailPaneTarget(true, false, vw);
    expect(opacity).toBe(0);
    expect(detailNaturalLeft + (x as number)).toBe(list.marginLeft + list.width);
  }
});
