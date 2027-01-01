// The one window of the left (`in_2074`): the History list stands where its icon stands, and everything else that is a window on the left (the gear box, the fastener tool, the questions of Import and Export, the lists opened from the ⋯ list)
// stands in the same place, the same size, with the same corner and the same header row, in place of the History list. They take turns: the newest covers the others, and when it goes the one under it is there again. The icon at the
// corner is the cross of whichever is on top. It knows nothing of what a window holds.
import { ICON_AT, growFrom, stay } from "./look.ts";
import { C, LAYER, RADIUS, SHADOW, SPACE, TEXT_SIZE, WEIGHT, fontOf, lineOf, SPACE_PX } from "../shared/style.ts";

/** Where and how large the window is: the History list's own size. */
export const SLOT = { left: ICON_AT.side, top: ICON_AT.top, width: 320, maxHeight: "min(70vh, calc(100vh - 24px - var(--keypad-h, 0px)))", /** the room kept at the far side, so a window never covers the icon of the corner across (the icon, its gap and the margin) `in_2773` */ clear: ICON_AT.size + 2 * ICON_AT.side };
/** Below this width the History list and the ⋯ list have no room side by side (`in_2773`): each takes the whole width, with the other's icon in its far corner, and one is open at a time (`in_4220`). */
const NARROW = 2 * (SLOT.width + SLOT.left) + 3 * SLOT.left;
export const narrowPage = (): boolean => typeof innerWidth === "number" && innerWidth < NARROW;
/** The History list's greatest height on a narrow page: the model is worked on while it is open, so it leaves room to see it, and scrolls. */
const NARROW_LIST_HEIGHT = "min(45vh, calc(100vh - 24px - var(--keypad-h, 0px)))";
/** The place and size of the window, as styles. */
export const slotCss = (side: "left" | "right" = "left"): string => `position:fixed;${side}:${SLOT.left}px;top:${SLOT.top}px;width:min(${SLOT.width}px,calc(100vw - ${SLOT.left + SLOT.clear}px));max-height:${SLOT.maxHeight};box-sizing:border-box;overflow-y:auto`;

interface Taker { id: string; el: HTMLElement; close(): void }
const makeSlot = (side: "left" | "right") => {
const stack: Taker[] = [];
const listeners = new Set<() => void>();
const NAMES: Record<string, string> = { list: "List", tool: "Tool" };
/** The words on a window's bar: its header (`slotHeader`), or what it was given, or its id. */
const titleOf = (t: Taker): string => t.el.querySelector("[data-slot-title]")?.textContent || t.el.dataset.slotTitle || NAMES[t.id] || t.id;
// The windows that are open at once stand as bars under the one that is open (`in_2673`): only the newest is open, the others are folded to a bar with a plus; opening one folds the rest.
const bars = document.createElement("div");
bars.style.cssText = `position:fixed;${side}:${SLOT.left}px;width:min(${SLOT.width}px,calc(100vw - ${SLOT.left + SLOT.clear}px));display:none;flex-direction:column;gap:${SPACE.tight};z-index:${LAYER.window};pointer-events:auto`;
let watched: HTMLElement | null = null;
const watcher = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => place());
/** Where the left's window (and the bars folded under it) ends on the page, px; 0: none is open. Messages stand under it, not over it (`in_4221`). */
const bottom = (): number => {
  const top = stack[stack.length - 1];
  if (!top || !top.el.offsetHeight) return 0;
  return stack.length > 1 && bars.offsetHeight ? bars.offsetTop + bars.offsetHeight : top.el.offsetTop + top.el.offsetHeight;
};
// (on a narrow page the window is as wide as the page, so what stands at the top middle has to come under it: `--under-list`)
const tell = (): void => {
  if (side !== "left" || typeof document === "undefined") return;
  const b = narrowPage() ? bottom() : 0, root = document.documentElement;
  if (b) root.style.setProperty("--under-list", `${b + SPACE_PX.close}px`); else root.style.removeProperty("--under-list");
};
const place = (): void => { placeBars(); tell(); };
const placeBars = (): void => {
  const top = stack[stack.length - 1];
  if (!top || stack.length < 2) { bars.style.display = "none"; return; }
  bars.style.top = `${top.el.offsetTop + top.el.offsetHeight + SPACE_PX.close}px`;
  bars.style.display = "flex";
};
if (typeof document !== "undefined") { document.body.appendChild(bars); addEventListener("resize", place); }
const bar = (t: Taker): HTMLElement => {
  const b = document.createElement("div");
  b.dataset.slotBar = t.id;
  b.style.cssText = `display:flex;align-items:center;gap:${SPACE.close};box-sizing:border-box;height:30px;padding:0 ${SPACE.close} 0 ${SPACE.loose};background:${C.paper};border:${lineOf(C.line)};border-radius:${RADIUS.card};box-shadow:${SHADOW.control};font:${fontOf("body", "strong")};color:${C.ink};cursor:pointer;user-select:none;-webkit-user-select:none`;
  const w = document.createElement("span"); w.textContent = titleOf(t); w.style.cssText = "flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
  const mk = (glyph: string, title: string, go: () => void): HTMLElement => { const x = document.createElement("span"); x.textContent = glyph; x.title = title; x.style.cssText = `width:22px;text-align:center;font-size:${TEXT_SIZE.large};line-height:22px;border-radius:${RADIUS.small};color:${C.faded}`; x.addEventListener("pointerdown", (e) => e.stopPropagation()); x.addEventListener("click", (e) => { e.stopPropagation(); go(); }); return x; };
  b.append(w, mk("+", "Open it (the open one folds)", () => open(t)), mk("×", "Close it", () => t.close()));
  b.addEventListener("click", () => open(t));
  for (const ev of ["pointerdown", "pointerup", "wheel", "contextmenu"]) b.addEventListener(ev, (e) => e.stopPropagation());
  return b;
};
const apply = (): void => {
  stack.forEach((t, i) => { const v = i === stack.length - 1 ? "" : "hidden"; if (t.el.style.visibility !== v) t.el.style.visibility = v; });
  const top = stack[stack.length - 1] ?? null;
  if (top?.el !== watched) { if (watched) watcher?.unobserve(watched); watched = top?.el ?? null; if (watched) watcher?.observe(watched); }
  bars.replaceChildren(...stack.slice(0, -1).reverse().map(bar));
  place();
  for (const l of listeners) l();
};
/** A window folded to its bar is opened: it goes on top and the one that was open folds. */
const open = (t: Taker): void => {
  const at = stack.indexOf(t);
  if (at < 0 || at === stack.length - 1) return;
  stack.splice(at, 1); stack.push(t);
  stay(t.el);
  apply();
  growFrom(t.el, side);
};
return {
  bottom,
  /** A window is open and stands in the slot (again, if it was: it goes on top). `el` is what is folded when another is on top; `close` is what the corner's cross does while it is on top. */
  take(id: string, el: HTMLElement, close: () => void): void {
    ensureStyle();
    const was = stack.findIndex((t) => t.id === id);
    if (was === stack.length - 1 && was >= 0) { stack[was]!.close = close; return; }
    if (was >= 0) stack.splice(was, 1);
    stack.push({ id, el, close });
    el.dataset.slotWindow = id;
    stay(el);
    apply();
    growFrom(el, side); // (out of its icon, as the History list comes, `in_2000`)
  },
  /** The window is shut. */
  leave(id: string): void {
    const at = stack.findIndex((t) => t.id === id);
    if (at < 0) return;
    const [t] = stack.splice(at, 1);
    if (t) { t.el.style.visibility = ""; delete t.el.dataset.collapsed; } // (a window that is shut is whole when it is opened again)
    apply();
  },
  /** The window on top, or none. */
  get top(): string | null { return stack.length ? stack[stack.length - 1]!.id : null; },
  /** The cross at the corner was pressed: the window on top is closed. False when none is open. */
  closeTop(): boolean { const t = stack[stack.length - 1]; if (!t) return false; t.close(); return true; },
  /** Every window is closed, each once: a window leaves the slot when the page is drawn next, not at once, so asking "is one still open" again and again never ends (the ⋯ button with the History list open on a narrow page froze the page, `in_3028`). */
  closeAll(): void {
    const asked = new Set<string>();
    for (let id = stack.length ? stack[stack.length - 1]!.id : null; id && !asked.has(id); id = stack.length ? stack[stack.length - 1]!.id : null) { asked.add(id); stack[stack.length - 1]!.close(); }
  },
  onChange(fn: () => void): void { listeners.add(fn); },
};
};
/** The window of the left (the History list's place), and the window of the right (the ⋯ list's place: Export stands there, `in_2252`): each its own stack, its icon the corner's cross. */
export const slot = makeSlot("left");
export const rightSlot = makeSlot("right");
const CHEVRON = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="transition:transform .15s"><path d="M3.5 10.5L8 6l4.5 4.5"/></svg>`;
let styled = false;
const ensureStyle = (): void => {
  if (styled || typeof document === "undefined") return;
  styled = true;
  const st = document.createElement("style");
  // (a window that stands in a clear full-page veil, as a dialog does: the veil lets the page through while the window is folded)
  // a folded window shows only what holds its fold button (its header row): the rest is hidden, not taken away, so what is typed and chosen in it is still there when it is opened again (`in_2779`)
  st.textContent = `[data-slot-window][data-collapsed]{overflow:hidden!important;padding-bottom:${SPACE.tight}!important;max-height:none!important}[data-slot-window][data-collapsed]>:not(:has([data-collapse-btn])){display:none!important}[data-slot-window][data-collapsed] [data-collapse-btn] svg{transform:rotate(180deg)}[data-slot-window]{pointer-events:auto}[data-veil]:has(>[data-slot-window][data-collapsed]){pointer-events:none}[data-collapse-btn]:hover{background:${C.tealHover}}`
    // on a narrow page (`data-full-narrow`: "list" the History's windows, "menu" the ⋯ list): the whole width, the header's words clear of the icon in the far corner, the History's kept low (`in_4220`)
    + `@media (max-width:${NARROW - 0.02}px){[data-full-narrow]{width:calc(100vw - ${2 * SLOT.left}px)!important;max-width:none!important}[data-full-narrow="list"]:not([data-collapsed]){max-height:${NARROW_LIST_HEIGHT}!important}[data-full-narrow] [data-far-pad],[data-full-narrow] [data-slot-title]{padding-right:${ICON_AT.size + SPACE_PX.close}px!important}}`;
  document.head.appendChild(st);
};
/** Fold a window to its header, or open it again, without closing it: what it is doing (an operation, a tool, what is typed) goes on, and the model can be seen whole (`in_2779`). */
function toggleCollapsed(win: HTMLElement): void {
  if (win.dataset.collapsed) delete win.dataset.collapsed; else win.dataset.collapsed = "1";
}
/**
 * The button that folds a window to its header and opens it again, for the header row of any window of the slot (`slotHeader` has it; a window with a header of its own puts this in it). It stands at the end of the row away from the corner's
 * cross, and points up while the window is open and down while it is folded (the header's words, between the cross and the arrow, are the window's name).
 */
export function collapseToggle(side: "left" | "right" = "left"): HTMLButtonElement {
  ensureStyle();
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.collapseBtn = "1";
  b.title = "Fold this window away, without closing it";
  b.setAttribute("aria-label", "Fold or open this window");
  b.innerHTML = CHEVRON;
  b.style.cssText = `flex:none;order:${side === "left" ? 9 : -1};display:flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;margin:0 ${side === "left" ? `${SPACE.hair} 0 ${SPACE.close}` : `${SPACE.close} 0 ${SPACE.hair}`};border:0;border-radius:${RADIUS.small};background:transparent;color:${C.faded};cursor:pointer`;
  b.addEventListener("pointerdown", (e) => e.stopPropagation());
  b.addEventListener("click", (e) => { e.stopPropagation(); const w = b.closest<HTMLElement>("[data-slot-window]"); if (w) { toggleCollapsed(w); b.title = w.dataset.collapsed ? "Open this window again" : "Fold this window away, without closing it"; } });
  return b;
}
/** On a screen so narrow that the window reaches under the icon at the other corner (a phone: 296 px wide of 320), the title keeps clear of that icon too, so it is not read under the ⋯ button (`in_2808`, the Export title read "...rt"). */
const farPad = (): number => { if (typeof innerWidth !== "number") return SPACE_PX.tight; const w = Math.min(SLOT.width, innerWidth - 2 * SLOT.left), over = SLOT.left + w - (innerWidth - ICON_AT.side - ICON_AT.size); return over > 0 ? Math.round(over) + SPACE_PX.close : SPACE_PX.tight; };
/** The header row of a window: the title where the History list has its buttons, clear of the icon in the corner, and the fold button at the other end. */
export function slotHeader(text: string, side: "left" | "right" = "left"): HTMLDivElement {
  const t = document.createElement("div");
  t.dataset.slotTitle = "1";
  t.style.cssText = `display:flex;align-items:center;box-sizing:border-box;min-height:${ICON_AT.size - 2}px;margin:0 -10px ${SPACE.tight};position:sticky;top:-4px;z-index:${LAYER.stickyHead};background:${C.paper};padding:${side === "left" ? `${SPACE.tight} ${farPad()}px 0 ${ICON_AT.size + 2}px` : `${SPACE.tight} ${ICON_AT.size + 2}px 0 ${farPad()}px`};font-weight:${WEIGHT.strong};font-size:${TEXT_SIZE.heading}`;
  const name = document.createElement("span");
  name.textContent = text;
  name.style.cssText = "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
  t.append(name, collapseToggle(side));
  return t;
}
