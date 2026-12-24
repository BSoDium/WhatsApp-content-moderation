// The glass canvas takes a literal colour, not a CSS variable: this is Tailwind's emerald-500, the app's "active" accent.
export const SWITCH_ON_COLOR = '#10b981';

// The kit's small switch, in its own design units, so that a switch in the contact list matches the ones in Settings. The kit doesn't export them.
export const TRACK = { w: 137, h: 60 };
export const KNOB = { w: 81, h: 51 };
export const KNOB_INSET = (TRACK.h - KNOB.h) / 2;
export const KNOB_TRAVEL = TRACK.w - KNOB.w - KNOB_INSET * 2;
const SWITCH_HEIGHT_PX = 22;
export const PX_PER_UNIT = SWITCH_HEIGHT_PX / TRACK.h;
export const KNOB_TRAVEL_PX = KNOB_TRAVEL * PX_PER_UNIT;
