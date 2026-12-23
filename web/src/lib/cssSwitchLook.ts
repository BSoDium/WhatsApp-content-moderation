const TRACK = 'data-[size=default]:h-[22px] data-[size=default]:w-[50px] data-checked:bg-active data-unchecked:bg-foreground/20 dark:data-unchecked:bg-foreground/20';
const THUMB =
  '*:data-[slot=switch-thumb]:h-[18px]! *:data-[slot=switch-thumb]:w-[29px]! *:data-[slot=switch-thumb]:bg-white! *:data-[slot=switch-thumb]:duration-200 *:data-[slot=switch-thumb]:data-checked:translate-x-[18px]! *:data-[slot=switch-thumb]:data-unchecked:translate-x-px!';

/** The glass switch's shape and colour as classes for the shadcn switch. */
export const CSS_SWITCH_LOOK = `${TRACK} ${THUMB}`;
