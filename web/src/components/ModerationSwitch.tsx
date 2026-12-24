import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { getGlassEngine } from '@/components/liquid-glass/engine';
import { Switch } from '@/components/ui/switch';
import { SwitchLens, type SwitchLensInput } from '@/components/SwitchLens';
import { CSS_SWITCH_LOOK } from '@/lib/cssSwitchLook';
import { useSolidGlass } from '@/lib/solidGlass';
import { endDrag, moveGesture, startGesture, type SwitchGesture } from '@/lib/switchGesture';
import { KNOB_TRAVEL_PX } from '@/lib/switchShape';
import { useStableCallback } from '@/lib/useStableCallback';
import { useRequestedChecked } from '@/lib/useRequestedChecked';
import { cn } from '@/lib/utils';

interface ModerationSwitchProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => Promise<void>;
  onHeldChange?: (held: boolean) => void;
}

// A thumb that starts a scroll on a switch must not make it swell first.
const TOUCH_PRESS_DELAY_MS = 80;
const GESTURE_ENDINGS = ['pointerup', 'pointercancel', 'lostpointercapture'] as const;

/** The click that ends a drag would toggle the switch once more, or open the contact where the browser gives it to the row. */
function swallowNextClick(): void {
  const swallow = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener('click', swallow, { capture: true, once: true });
  // The browser sends that click, if any, right after the release.
  setTimeout(() => window.removeEventListener('click', swallow, { capture: true }));
}

/**
 * A switch for long lists: plain CSS at rest, the kit's glass while it is
 * pressed, dragged or moving. `GlassSwitch` keeps a canvas for as long as it is
 * on the page, and stops the list from scrolling under a thumb that lands on it.
 */
export function ModerationSwitch({ label, checked, disabled, onCheckedChange, onHeldChange }: ModerationSwitchProps) {
  const solid = useSolidGlass();
  const { shown, saving, request } = useRequestedChecked(checked, onCheckedChange);
  // `startOn`: where the switch was when the lens took over. `drawn`: the lens is on screen, so the plain switch can hide.
  const [lens, setLens] = useState<{ startOn: boolean; drawn: boolean } | null>(null);
  const lensInput = useRef<SwitchLensInput>({ on: checked, pressed: false, dragPosition: null });
  const gesture = useRef<{ pointerId: number; state: SwitchGesture } | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hasGlass = !solid && getGlassEngine() !== null;

  useEffect(() => () => clearTimeout(pressTimer.current), []);
  useEffect(() => {
    lensInput.current.on = shown;
  }, [shown]);

  function raiseLens(): void {
    if (hasGlass) setLens((current) => current ?? { startOn: shown, drawn: false });
  }

  function press(): void {
    clearTimeout(pressTimer.current);
    lensInput.current.pressed = true;
    raiseLens();
  }

  function change(next: boolean): void {
    raiseLens();
    lensInput.current.on = next;
    void request(next);
  }

  // The same function for as long as the row is on the page, so that a later render can remove what an earlier one added.
  const handleLostRelease = useStableCallback((event: globalThis.PointerEvent) => void release(event));

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>): void {
    if (!hasGlass || disabled || event.button !== 0 || gesture.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { pointerId: event.pointerId, state: startGesture(event.clientX, event.timeStamp, shown) };
    onHeldChange?.(true);
    // Should the row still be moved or removed, the release goes elsewhere, and without this the list would stay frozen and the lens raised.
    for (const type of GESTURE_ENDINGS) window.addEventListener(type, handleLostRelease);
    if (event.pointerType === 'touch') pressTimer.current = setTimeout(press, TOUCH_PRESS_DELAY_MS);
    else press();
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>): void {
    const current = gesture.current;
    if (!current || event.pointerId !== current.pointerId) return;
    current.state = moveGesture(current.state, event.clientX, event.timeStamp, KNOB_TRAVEL_PX);
    if (!current.state.dragging) return;
    if (!lensInput.current.pressed) press();
    lensInput.current.dragPosition = current.state.position;
  }

  function release(event: Pick<PointerEvent, 'pointerId'>): SwitchGesture | null {
    const current = gesture.current;
    if (!current || event.pointerId !== current.pointerId) return null;
    clearTimeout(pressTimer.current);
    gesture.current = null;
    onHeldChange?.(false);
    for (const type of GESTURE_ENDINGS) window.removeEventListener(type, handleLostRelease);
    lensInput.current.pressed = false;
    lensInput.current.dragPosition = null;
    return current.state;
  }

  function handlePointerUp(event: PointerEvent<HTMLButtonElement>): void {
    const released = release(event);
    // A plain press is left to the click that follows it.
    if (!released?.dragging) return;
    swallowNextClick();
    const next = endDrag(released, event.clientX, event.timeStamp);
    if (next !== shown) change(next);
  }

  return (
    <span data-glass-switch={lens ? '' : undefined} className="relative inline-flex shrink-0 rounded-full has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
      <Switch
        aria-label={label}
        title={label}
        checked={shown}
        disabled={disabled}
        aria-busy={saving}
        onCheckedChange={change}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={release}
        onLostPointerCapture={release}
        className={cn('cursor-pointer touch-pan-y transition-colors focus-visible:ring-0', CSS_SWITCH_LOOK, lens?.drawn && 'opacity-0')}
      />
      {lens && <SwitchLens input={lensInput} startOn={lens.startOn} onDrawn={() => setLens({ ...lens, drawn: true })} onSettled={() => setLens(null)} />}
    </span>
  );
}
