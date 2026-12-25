import { Component, createRef, type ReactNode } from 'react';
import { placeOf, type Place } from '@/lib/readingPlace';

interface KeepPlaceProps {
  // Covers the top of what scrolls, if anything does.
  coveredTopPx: number;
  children: ReactNode;
}

/**
 * Holds the `[data-place]` rows being read where they are on screen when an
 * update adds, removes or resizes something above them. Once the first row is
 * in view it lets new ones push the list down. A class, because only
 * `getSnapshotBeforeUpdate` can measure the page right before React changes it.
 * The browser's own scroll anchoring is off here (see `useListReorder`).
 */
export class KeepPlace extends Component<KeepPlaceProps, object, Place | null> {
  private readonly rootRef = createRef<HTMLDivElement>();

  getSnapshotBeforeUpdate(): Place | null {
    return this.rootRef.current && placeOf(this.rootRef.current, this.props.coveredTopPx);
  }

  componentDidUpdate(_props: KeepPlaceProps, _state: object, place: Place | null): void {
    const row = place?.rows.find(({ element }) => element.isConnected);
    if (!place || !row) return;
    const shift = row.element.getBoundingClientRect().top - row.top;
    if (shift !== 0) place.scroller.scrollTop += shift;
  }

  render() {
    return (
      <div ref={this.rootRef} className="contents">
        {this.props.children}
      </div>
    );
  }
}
