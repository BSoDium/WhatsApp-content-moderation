import { useRef, type RefObject } from 'react';
import { drawTrack, scaleOptics } from '@/components/liquid-glass/controls/glass/draw';
import { PRESS, pressedLens, sliderOptics, stepSpring, type Spring } from '@/components/liquid-glass/controls/glass/physics';
import { useGlassCanvas } from '@/components/liquid-glass/controls/glass/useGlassCanvas';
import { KNOB, KNOB_INSET, KNOB_TRAVEL, PX_PER_UNIT, SWITCH_ON_COLOR, TRACK } from '@/lib/switchShape';

export interface SwitchLensInput {
  on: boolean;
  pressed: boolean;
  // Where a drag holds the thumb, from 0 to 1. Null when nothing does.
  dragPosition: number | null;
}

interface SwitchLensProps {
  // Read on every frame, so that a drag doesn't render anything.
  input: RefObject<SwitchLensInput>;
  startOn: boolean;
  // The first frame is on screen: what the lens stands in for can be hidden.
  onDrawn: () => void;
  // Back at rest, looking like the plain switch again.
  onSettled: () => void;
}

// Room around the track for the raised lens and its shadow, in design units.
const MARGIN = { x: 60, top: 50, bottom: 130 };
const WIDTH_PX = (TRACK.w + MARGIN.x * 2) * PX_PER_UNIT;
const HEIGHT_PX = (TRACK.h + MARGIN.top + MARGIN.bottom) * PX_PER_UNIT;

// The rest are the kit's own values for its switch.
const LENS_SCALE = 1.55;
const REFRACTION = 26;
const FULLY_ROUND = 999;
const KIT_LENS_HEIGHT = 120;
const LENS = { w: KNOB.w * LENS_SCALE, h: KNOB.h * LENS_SCALE };
const OPTICS = { ...scaleOptics(sliderOptics, LENS.h / KIT_LENS_HEIGHT), refraction: REFRACTION, cornerRadius: FULLY_ROUND };
const DRAG_SPRING = { omega: 40, zeta: 1 };
const TRAVEL_SPRING = { omega: 15, zeta: 0.7 };
const TRAVELLING_DISTANCE = 0.08;
const KNOB_COLORS = { frostCenter: '#ffffff', frostEdge: '#e9ebef' };
// As in `CSS_SWITCH_LOOK`, so that the track doesn't change shade when the lens takes over.
const OFF_TRACK_ALPHA = 0.2;

/** The kit's glass switch as a drawing only, laid over a switch that handles the input. It exists while that switch is being used, which is what makes it affordable in a long list. */
export function SwitchLens({ input, startOn, onDrawn, onSettled }: SwitchLensProps) {
  const position = useRef<Spring>({ x: startOn ? 1 : 0, v: 0 });
  const press = useRef<Spring>({ x: 0, v: 0 });
  const drawn = useRef(false);

  const { canvasRef } = useGlassCanvas({
    width: WIDTH_PX,
    height: HEIGHT_PX,
    unit: PX_PER_UNIT,
    cursorLight: true,
    step(dt, reducedMotion) {
      const { on, pressed, dragPosition } = input.current;
      const target = dragPosition ?? (on ? 1 : 0);
      let moving = false;
      if (reducedMotion) {
        position.current = { x: target, v: 0 };
        press.current = { x: pressed ? 1 : 0, v: 0 };
      } else {
        const spring = dragPosition === null ? TRAVEL_SPRING : DRAG_SPRING;
        const travelling = dragPosition === null && Math.abs(position.current.x - target) > TRAVELLING_DISTANCE;
        const sliding = stepSpring(position.current, target, spring.omega, spring.zeta, dt);
        const swelling = stepSpring(press.current, pressed || travelling ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
        moving = sliding || swelling;
      }
      if (!moving && !pressed && dragPosition === null && drawn.current) onSettled();
      // Frames stop once this returns false. One more has to follow the first, to notice that it settled, and under reduced motion a held press has no movement to report.
      return moving || !drawn.current || (reducedMotion && pressed);
    },
    draw(track) {
      const { x } = position.current;
      track.globalAlpha = OFF_TRACK_ALPHA;
      drawTrack(track, {
        x: MARGIN.x * PX_PER_UNIT,
        y: (MARGIN.top + TRACK.h / 2) * PX_PER_UNIT,
        length: TRACK.w * PX_PER_UNIT,
        height: TRACK.h * PX_PER_UNIT,
        fillEnd: (MARGIN.x + TRACK.w) * PX_PER_UNIT,
        track: getComputedStyle(canvasRef.current!).color,
        accent: SWITCH_ON_COLOR,
        fillOpacity: Math.min(1, Math.max(0, x)),
      });
      if (!drawn.current) {
        drawn.current = true;
        onDrawn();
      }
      return {
        ...pressedLens(press.current.x, KNOB, LENS, 1, OPTICS),
        ...KNOB_COLORS,
        x: MARGIN.x + KNOB_INSET + KNOB.w / 2 + x * KNOB_TRAVEL,
        y: MARGIN.top + TRACK.h / 2,
        stretchX: 1,
        stretchY: 1,
        shiftX: 0,
      };
    },
  });

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute z-10 text-foreground [--glass-surface:#f5f5f5] dark:[--glass-surface:#1c1c1c]"
      style={{ left: -MARGIN.x * PX_PER_UNIT, top: -MARGIN.top * PX_PER_UNIT, width: WIDTH_PX, height: HEIGHT_PX }}
    />
  );
}
