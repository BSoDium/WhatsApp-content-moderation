import { fieldOverlap } from './fieldOverlap';

// Chrome and Edge only, and only over HTTPS or on localhost. TypeScript's DOM types leave it out.
interface VirtualKeyboard extends EventTarget {
  overlaysContent: boolean;
  readonly boundingRect: DOMRectReadOnly;
}

const HEIGHT_PROPERTY = '--keyboard-height';
const NON_TYPING_INPUTS = new Set(['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'file', 'color', 'date', 'datetime-local', 'time', 'month', 'week']);

let keyboardHeight = 0;
let lastTouchY: number | null = null;

function typingTarget(): HTMLElement | null {
  const field = document.activeElement;
  if (field instanceof HTMLTextAreaElement) return field;
  return field instanceof HTMLInputElement && !NON_TYPING_INPUTS.has(field.type) ? field : null;
}

function scrollerOf(element: Element | null): HTMLElement | null {
  for (let parent = element?.parentElement; parent; parent = parent.parentElement) {
    // A box that only scrolls sideways reports `auto` here too.
    if (parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return null;
}

// A popover lies outside the page it belongs to and follows its button, so that page is what has to scroll. All of it is kept in view, for the buttons under the field.
function revealTarget(field: HTMLElement): { box: DOMRect; scroller: HTMLElement | null } {
  const popover = field.closest<HTMLElement>('[data-slot="popover-content"]');
  if (!popover) return { box: field.getBoundingClientRect(), scroller: scrollerOf(field) };
  return { box: popover.getBoundingClientRect(), scroller: scrollerOf(document.querySelector(`[aria-controls="${CSS.escape(popover.id)}"]`)) };
}

function revealField(): void {
  const field = typingTarget();
  if (!field || keyboardHeight === 0) return;
  const { box, scroller } = revealTarget(field);
  const distance = fieldOverlap({
    top: box.top,
    bottom: box.bottom,
    // In a long text the line that was tapped matters, not the end of the field.
    focusY: field instanceof HTMLTextAreaElement ? lastTouchY : null,
    viewTop: scroller?.getBoundingClientRect().top ?? 0,
    viewBottom: window.innerHeight - keyboardHeight,
  });
  if (distance > 0) scroller?.scrollBy({ top: distance, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

/**
 * Lets a phone's keyboard slide over the page instead of shrinking it. Chrome
 * shrinks the page before the keyboard has slid in, and the gap shows the
 * window's white background. In exchange the page has to keep the focused field
 * above the keyboard itself: `--keyboard-height` gives it room to scroll, and
 * the field is scrolled into view as the keyboard opens. Browsers without the
 * API keep their own behaviour.
 */
export function initKeyboardOverlay(): void {
  const keyboard = (navigator as Navigator & { virtualKeyboard?: VirtualKeyboard }).virtualKeyboard;
  if (!keyboard) return;
  keyboard.overlaysContent = true;
  keyboard.addEventListener('geometrychange', () => {
    keyboardHeight = keyboard.boundingRect.height;
    document.documentElement.style.setProperty(HEIGHT_PROPERTY, `${keyboardHeight}px`);
    revealField();
  });
  document.addEventListener('pointerdown', (event) => (lastTouchY = event.clientY), { capture: true, passive: true });
  // Moving to another field leaves the keyboard as it is.
  document.addEventListener('focusin', () => requestAnimationFrame(revealField));
}
