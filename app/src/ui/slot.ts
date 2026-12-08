// The one window of the left (`in_2074`): the History list stands where its icon stands, and everything else that is a window on the left (the gear box, the fastener tool, the questions of Import and Export, the lists opened from the ⋯ list)
// stands in the same place, the same size, with the same corner and the same header row, in place of the History list. They take turns: the newest covers the others, and when it goes the one under it is there again. The icon at the
// corner is the cross of whichever is on top. It knows nothing of what a window holds.
import { ICON_AT, growFrom, stay } from "./look.ts";

/** Where and how large the window is: the History list's own size. */
export const SLOT = { left: ICON_AT.side, top: ICON_AT.top, width: 320, maxHeight: "70vh" };
/** The place and size of the window, as styles. */
export const slotCss = (side: "left" | "right" = "left"): string => `position:fixed;${side}:${SLOT.left}px;top:${SLOT.top}px;width:min(${SLOT.width}px,calc(100vw - ${2 * SLOT.left}px));max-height:${SLOT.maxHeight};box-sizing:border-box;overflow-y:auto`;

interface Taker { id: string; el: HTMLElement; close(): void }
const makeSlot = (side: "left" | "right") => {
const stack: Taker[] = [];
const listeners = new Set<() => void>();
const apply = (): void => {
  stack.forEach((t, i) => { const v = i === stack.length - 1 ? "" : "hidden"; if (t.el.style.visibility !== v) t.el.style.visibility = v; });
  for (const l of listeners) l();
};
return {
  /** A window is open and stands in the slot (again, if it was: it goes on top). `el` is what is covered when another is on top; `close` is what the corner's cross does while it is on top. */
  take(id: string, el: HTMLElement, close: () => void): void {
    const was = stack.findIndex((t) => t.id === id);
    if (was === stack.length - 1 && was >= 0) { stack[was]!.close = close; return; }
    if (was >= 0) stack.splice(was, 1);
    stack.push({ id, el, close });
    stay(el);
    apply();
    growFrom(el, side); // (out of its icon, as the History list comes, `in_2000`)
  },
  /** The window is shut. */
  leave(id: string): void {
    const at = stack.findIndex((t) => t.id === id);
    if (at < 0) return;
    const [t] = stack.splice(at, 1);
    if (t) t.el.style.visibility = "";
    apply();
  },
  /** The window on top, or none. */
  get top(): string | null { return stack.length ? stack[stack.length - 1]!.id : null; },
  /** The cross at the corner was pressed: the window on top is closed. False when none is open. */
  closeTop(): boolean { const t = stack[stack.length - 1]; if (!t) return false; t.close(); return true; },
  onChange(fn: () => void): void { listeners.add(fn); },
};
};
/** The window of the left (the History list's place), and the window of the right (the ⋯ list's place: Export stands there, `in_2252`): each its own stack, its icon the corner's cross. */
export const slot = makeSlot("left");
export const rightSlot = makeSlot("right");
/** The header row of a window: the title where the History list has its buttons, clear of the icon in the corner. */
export function slotHeader(text: string, side: "left" | "right" = "left"): HTMLDivElement {
  const t = document.createElement("div");
  t.textContent = text;
  t.style.cssText = `display:flex;align-items:center;box-sizing:border-box;min-height:${ICON_AT.size - 2}px;margin:0 -10px 4px;padding:${side === "left" ? `0 4px 0 ${ICON_AT.size + 2}px` : `0 ${ICON_AT.size + 2}px 0 4px`};font-weight:600;font-size:15px`;
  return t;
}
