// One look for the small controls that sit over the view (`in_300`): a dark pill, and choices in it that are teal when on and pale when off. The Similar chip, the join / separate chip of Combine and the group chip are all made of these.
import { iconSvg } from "./icons.ts";
import { settings } from "../shared/settings.ts";
/** A finger is the pointer (a phone or a tablet): what is pressed is at least 44 px across (`touch-hit-targets-too-small`). */
export const COARSE = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
export const TOUCH_MIN = 44;
/** The dark pill that holds a label and its choices. */
export const PILL = `position:fixed;z-index:7;display:none;align-items:center;gap:8px;height:${COARSE ? TOUCH_MIN : 36}px;padding:0 12px;border-radius:${COARSE ? TOUCH_MIN / 2 : 18}px;background:rgba(32,34,38,.92);color:#fff;font:13px system-ui,sans-serif;white-space:nowrap;user-select:none;-webkit-user-select:none;touch-action:manipulation`;
/** One choice in a pill: teal when on, pale when off. */
const choiceCss = (on: boolean, live = true, focus = false, light = false): string => `${focus ? `outline:2px solid ${light ? "#2b2b2d" : "#fff"};outline-offset:1px;` : ""}display:inline-flex;align-items:center;gap:3px;cursor:${live ? "pointer" : "default"};padding:${COARSE && live ? "11px 12px" : "3px 8px"};border-radius:12px;opacity:${live ? 1 : 0.45};background:${on ? "#1ab8b3" : light ? "#eef0f2" : "rgba(255,255,255,.16)"};color:${on ? "#06312f" : light ? "#2b2b2d" : "#fff"}`;
/** A pill that is a row of choices: `onPick` is told which was clicked. Taps and presses on it do not reach the view. */
export function choiceRow(parent: HTMLElement, choices: { id: string; text: string; title: string; on: boolean; live?: boolean; /** the one the keyboard is on (Tab, `in_664`) */ focus?: boolean }[], onPick: (id: string) => void, light = false): void {
  parent.replaceChildren(...choices.map((c) => {
    const b = document.createElement("span");
    b.style.cssText = choiceCss(c.on, c.live !== false, !!c.focus, light);
    b.title = c.title;
    b.textContent = c.text;
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    b.addEventListener("click", (e) => { e.stopPropagation(); if (c.live !== false) onPick(c.id); });
    return b;
  }));
}

// ---- THE ROUND BUTTON AND THE NUMBER PILL (`in_667`, `dec_ui_unification`): the two shapes everything else is made of ----

/** How a round button reads: `light` on the view (white), `dark` on a dark pill, `danger` for a way out (red), `accent` for a mark that is not pressed (teal edge). */
export type Tone = "light" | "dark" | "danger" | "accent";
const TONE: Record<Tone, { bg: string; border: string; color: string }> = {
  light: { bg: "#fff", border: "#d6d7db", color: "#2b2b2d" },
  dark: { bg: "rgba(255,255,255,.14)", border: "transparent", color: "inherit" },
  danger: { bg: "#fff", border: "#c0392b", color: "#c0392b" },
  accent: { bg: "#fff", border: "#1ab8b3", color: "#2b2b2d" },
};
/** A round button with an icon: the one look of every round control (the ring's bubbles, the suggestions, the sheet's controls, the mode switch, the bar's check and cross). It draws; `onPress` makes it press. A button that is not `live` is faded and does nothing. */
export function roundButton(o: { icon?: string; size?: number; tone?: Tone; title?: string; live?: boolean; /** a darker edge, for a control that stands on the model */ edge?: string; /** a mark that is shown, not pressed: keeps its size under a finger */ mark?: boolean }): HTMLDivElement {
  const { live = true } = o;
  const size = COARSE && live && !o.mark ? Math.max(o.size ?? 30, TOUCH_MIN) : o.size ?? 30;
  const { tone = "light" } = o;
  const t = TONE[tone];
  const b = document.createElement("div");
  if (o.icon) b.innerHTML = iconSvg(o.icon);
  if (o.title) b.title = o.title;
  const edge = o.edge ?? t.border;
  b.style.cssText = `box-sizing:border-box;display:flex;align-items:center;justify-content:center;flex:none;width:${size}px;height:${size}px;border-radius:50%;background:${t.bg};border:1px solid ${edge};color:${t.color};cursor:${live ? "pointer" : "default"};opacity:${live ? 1 : 0.38};user-select:none;-webkit-user-select:none;touch-action:manipulation${tone === "dark" ? "" : ";box-shadow:0 1px 6px rgba(0,0,0,.14)"}`;
  if (live && tone === "light") { // (pointing at one lights its edge, the same everywhere)
    b.addEventListener("pointerenter", () => { b.style.borderColor = "#1ab8b3"; b.style.background = "#e8f7f6"; });
    b.addEventListener("pointerleave", () => { b.style.borderColor = edge; b.style.background = t.bg; });
  }
  return b;
}
/** Make a control press: a press on it is not the view's (no tap or drag of the page), and a click runs `fn`. */
export function onPress(el: HTMLElement, fn: () => void): void {
  el.addEventListener("pointerdown", (e) => e.stopPropagation());
  el.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
}
/** The white pill that carries a number (a constraint's bubble, a typed number, a mate): its height, its edge `border`, its shadow and its type; `extra` is the rest (where it stands, what it does). */
export const bubbleCss = (border: string = settings.theme.sketch.bubbleBorder, extra = ""): string => `display:flex;align-items:center;gap:3px;height:${COARSE ? 40 : 26}px;box-sizing:border-box;padding:0 ${COARSE ? 10 : 7}px;border-radius:${COARSE ? 20 : 13}px;background:#fff;border:1px solid ${border};box-shadow:0 1px 6px rgba(0,0,0,.12);font:13px system-ui,sans-serif;color:#2b2b2d;white-space:nowrap;${extra}`;
/** A button with words, for pages and dialogs (not over the view): plain, `primary` (filled teal: what goes on) or `on` (a choice that is chosen). */
export function textButton(label: string, o: { tone?: "plain" | "primary"; on?: boolean; click?: () => void } = {}): HTMLButtonElement {
  const fill = o.tone === "primary" || o.on;
  const b = document.createElement("button");
  b.textContent = label;
  b.style.cssText = `padding:9px 16px;border-radius:8px;border:1px solid ${fill ? "#1d7f84" : "#cfd0d4"};background:${fill ? (o.tone === "primary" ? "#1d7f84" : "#1ab8b3") : "#fff"};color:${fill ? "#fff" : "#222"};font:inherit;cursor:pointer;min-height:40px`;
  if (o.click) b.addEventListener("click", o.click);
  return b;
}
/** A page or dialog opened by a press on a menu row: on a touch screen the click that ends that press arrives after it, on whatever now stands under the finger (a setting would be changed). The click is let through only a moment after it opened. Call the returned function when it opens. */
export function guardOpenClicks(el: HTMLElement, ms = 450): () => void {
  let until = 0;
  el.addEventListener("click", (e) => { if (performance.now() < until) { e.stopPropagation(); e.preventDefault(); } }, true);
  return () => { until = performance.now() + ms; };
}

// THE ONE LOOK OF A WINDOW THAT AN ICON OPENS (`in_2000`): the ⋯ list and the History list are the same box with the same rows. The box stands where its icon stood, so the icon is its corner and
// turns into the cross that closes it; it grows out of that corner.
export const WINDOW = "background:#fff;border:1px solid #cfd0d4;border-radius:20px;box-shadow:0 6px 24px rgba(0,0,0,.14);padding:4px;font:14px system-ui,sans-serif;color:#2b2b2d"; // (every corner as round as the icon it comes out of, `in_2002`)
export const WINDOW_ROW = "padding:11px 14px;border-radius:7px;min-height:22px"; // (tap targets of about 44 px)
export const ROW_HOVER = "#eef6f6";
export const ROW_LIT = "#dff1f0";
/** where the icons that open a window stand, and their size: the window's corner is the icon's */
export const ICON_AT = { top: 12, side: 12, size: 40 };
const moving = new WeakMap<HTMLElement, Animation>();
const FRAMES = [{ transform: "scale(.12)", opacity: 0.3 }, { transform: "scale(1)", opacity: 1 }];
/** The window comes out of its icon: it grows from the corner the icon is in. */
export function growFrom(el: HTMLElement, side: "left" | "right"): void {
  moving.get(el)?.cancel();
  el.style.transformOrigin = `top ${side}`;
  const a = (el as { animate?: HTMLElement["animate"] }).animate?.(FRAMES, { duration: 150, easing: "ease-out" });
  if (a) moving.set(el, a);
}
/** The window goes back into its icon (`in_2002`): the same, the other way round, and `then` once it is gone (at once where nothing can be animated). A window that is opened again meanwhile stays. */
export function shrinkInto(el: HTMLElement, side: "left" | "right", then: () => void): void {
  moving.get(el)?.cancel();
  el.style.transformOrigin = `top ${side}`;
  const a = (el as { animate?: HTMLElement["animate"] }).animate?.([...FRAMES].reverse(), { duration: 150, easing: "ease-in" });
  if (!a) { then(); return; }
  moving.set(el, a);
  a.onfinish = () => { if (moving.get(el) === a) { moving.delete(el); then(); } };
}
/** A window that is opened while it was going away stays as it is. */
export function stay(el: HTMLElement): void { moving.get(el)?.cancel(); moving.delete(el); }
/** The scroll bar of a window (`in_2002`): thin, with no arrows, and kept clear of the round corners it cut through. */
export function windowScroll(el: HTMLElement): void {
  el.classList.add("cad-window");
  if (document.getElementById("cad-window-style")) return;
  const st = document.createElement("style");
  st.id = "cad-window-style";
  st.textContent = ".cad-window::-webkit-scrollbar{width:10px}.cad-window::-webkit-scrollbar-track{background:transparent;margin:20px 0}.cad-window::-webkit-scrollbar-thumb{background:#c9cbd0;border-radius:5px;border:3px solid #fff}.cad-window::-webkit-scrollbar-button{display:none}@supports not selector(::-webkit-scrollbar){.cad-window{scrollbar-width:thin;scrollbar-color:#c9cbd0 transparent}}";
  document.head.appendChild(st);
}

/** A window with a header that stays and a body that scrolls under it (`in_2123`): the ⋯ list and the History list are built the same, so a long one of either scrolls the same way and the icon in the corner never covers a row. */
export function windowFrame(el: HTMLElement): { head: HTMLDivElement; body: HTMLDivElement } {
  const head = document.createElement("div"), body = document.createElement("div");
  el.dataset.guideWindow = ""; // (a window: the guide's tag steps out of its way, `dec_learn_guide`)
  head.style.cssText = "flex:none";
  body.style.cssText = "flex:1 1 auto;min-height:0;overflow-y:auto;scrollbar-gutter:stable";
  windowScroll(body);
  Object.assign(el.style, { flexDirection: "column", overflow: "hidden" });
  el.replaceChildren(head, body);
  return { head, body };
}
