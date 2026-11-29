// The styles that overlays on the page repeat, written once: each is the very text it stands for, so a style made from them is the one it was.
/** an overlay that stands where it is put on the page, not where the page scrolls */
export const FIXED = "position:fixed";
/** things side by side, in the middle of the line */
export const ROW = "display:flex;align-items:center";
/** things in a column */
export const COLUMN = "display:flex;flex-direction:column";
/** one thing, in the middle of its box both ways */
export const CENTRED = "display:flex;align-items:center;justify-content:center";
/** text that is not picked up by a drag over it */
export const NO_SELECT = "user-select:none;-webkit-user-select:none";
export const BOLD = "font-weight:600";
/** the box a number is typed in, over what it replaces: as wide as what is in it */
export const numberInput = (chars: number): string =>
  `width:${Math.max(4, chars)}ch;font:inherit;font-weight:600;border:0;outline:0;background:transparent;padding:0`;
