import { useState } from 'react';

// True when the panes are heading to a new open/close state or the header into or out of the title bar, false when only the viewport changed. Kept in state (adjusted during render) rather than a ref, so it survives discarded renders and stays put across unrelated re-renders.
export function useAnimatePanes(panelOpen: boolean, hasTitleBar: boolean, viewportWidth: number): boolean {
  const [previous, setPrevious] = useState({ panelOpen, hasTitleBar, viewportWidth });
  const [animate, setAnimate] = useState(false);

  if (previous.panelOpen !== panelOpen || previous.hasTitleBar !== hasTitleBar || previous.viewportWidth !== viewportWidth) {
    setPrevious({ panelOpen, hasTitleBar, viewportWidth });
    setAnimate(previous.panelOpen !== panelOpen || previous.hasTitleBar !== hasTitleBar);
  }

  return animate;
}
