// Keyed to the table's own width, not the viewport: the sheet is resizable, so a wide screen can still host a narrow table.
// A wide table has four columns. A narrow one keeps only the message's cell, which then holds the rest too.
export const WIDE_HEADER = 'hidden @[52rem]:table-header-group';
export const WIDE_CELL = 'hidden px-4 py-2.5 align-top pointer-coarse:py-3 @[52rem]:table-cell';
export const WIDE_FLEX = 'hidden @[52rem]:flex';
export const NARROW_ONLY = '@[52rem]:hidden';

// Narrow rows are divided like the contact list's, from where the text starts to the edge.
const NARROW_DIVIDER = 'before:absolute before:top-0 before:right-0 before:left-4 before:h-px before:bg-border group-first/row:before:hidden @[52rem]:before:hidden';
export const ACTIVITY_ROW = 'group/row border-0 hover:bg-group-hover has-aria-expanded:bg-group-hover @[52rem]:border-b';
export const MESSAGE_CELL = `relative px-4 py-3 align-top whitespace-normal @[52rem]:pointer-fine:py-2.5 ${NARROW_DIVIDER}`;
