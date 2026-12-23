// One look for the small controls that sit over the view (`in_300`): a dark pill, and choices in it that are teal when on and pale when off. The Similar chip, the join / separate chip of Combine and the group chip are all made of these.
import { t } from "../shared/i18n.ts";
import { iconSvg } from "./icons.ts";
import { settings } from "../shared/settings.ts";
import { C, SHADOW, V, MASK_ON, styleProperties, LAYER, RADIUS, SPACE, PULSE_ROOM, fontOf, lineOf, halfOf } from "../shared/style.ts";
import type { Palette } from "../shared/style.ts";
/**
 * The page is given the colours of a table (`shared/style.ts`, the one place for them, `dec_feature_dark_theme`, `in_2704`): each becomes a custom property on the page (`--c-paper`, ...), which is what every `C.name` in a style
 * refers to. Done once when this file is loaded, with the app's one table; another table handed in here is all a second theme would take for everything that is CSS (nothing in the app does that: no theme is offered).
 */
export function installStyle(table: Palette = V, root: { style: { setProperty(name: string, value: string): void } } | undefined = typeof document === "undefined" ? undefined : document.documentElement): void {
  if (!root?.style?.setProperty) return;
  for (const [name, value] of styleProperties(table)) root.style.setProperty(name, value);
}
installStyle();
/** A finger is the pointer (a phone or a tablet): what is pressed is at least 44 px across (`touch-hit-targets-too-small`). */
/** A window too small for everything to stand out: the bar is there only while it holds something, the X Y Z row folds behind the +, a name is typed over the keypad. It follows the window, not the device: a small window on a desktop is the same as a phone (`in_2982`). */
export const smallWindow = (): boolean => typeof innerWidth === "number" && (innerWidth <= 600 || innerHeight <= 480);
/** How much of the page the strip at the bottom takes: none while the + has put it away (`ui/controls.ts`). */
export const bottomBarHeight = (): number => { if (document.documentElement.dataset.bar === "shut") return 0; return document.getElementById("bottombar")?.offsetHeight ?? 0; };
export const COARSE = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
/**
 * The icons of a row of the History list (`in_2005`, and the suppress icon of `dec_feature_history_rows`, `in_2704`): four places that never change, an eye, a pencil, the suppress icon and the bin, standing
 * side by side with no gap between them. Each place is this wide: four of them take the room the three took with the row's gap between them (3 x 26 + 3 x 6 = 96 px, now 6 + 4 x 23 = 98 px), so the name of a
 * step keeps its length (`in_2704`: "the name must stay readable"). A finger needs the full 26 px, so a touch screen keeps it and gives the fourth icon 14 px of the name.
 */
export const ROW_ICONS = { places: 4, width: COARSE ? 26 : 23, height: 26 } as const;
/** How a suppressed step's name is drawn: struck through and dimmed, so it reads as there and switched off. */
export const SUPPRESSED_LOOK = { decoration: "line-through", opacity: ".5" } as const;
/**
 * A row of the History list while it is dragged to another place (`dec_feature_history_rows`, `in_2705`): the rows that move are dimmed where they stand; a line across the list shows where they will land,
 * `line` px thick, in the selection's colour, or in the colour of a refusal when they may not land there, with why in a small note `noteGap` px under it.
 */
export const ROW_DRAG = { opacity: ".4", line: 3, noteGap: 5, notePad: "3px 7px" } as const;
export const TOUCH_MIN = 44;
/** The one size of a control in the full width bar: the tool's icon, its check and cross, X Y Z, Undo and Redo, and the height of every word button there; a finger gets 44 (`in_2770`). */
export const BAR_BTN = COARSE ? TOUCH_MIN : 34;
/** The dark pill that holds a label and its choices. */
/** The white tag (`in_3002`, `in_3005`): the pill of a message or a bar that floats over the view, white with ink text and the buttons' shadow; its button stands in it as high as it. */
export const PILL_WHITE_CSS = `;background:${C.paper};color:${C.ink};box-shadow:${SHADOW.button}`;
export const PILL = `position:fixed;z-index:${LAYER.control};display:none;align-items:center;gap:${SPACE.row};height:${COARSE ? TOUCH_MIN : 36}px;padding:0 12px;border-radius:${halfOf(COARSE ? TOUCH_MIN : 36)};background:${C.pill};color:${C.onDark};font:${fontOf("body")};white-space:nowrap;user-select:none;-webkit-user-select:none;touch-action:manipulation`;
export const WHITE_PILL = PILL + PILL_WHITE_CSS;
/**
 * THE BUTTON WITH WORDS (`in_2962`, `in_2965`, `dec_ui_unification`): one shape, the long round button of "Exit sketch", for every button that has words, at one size, in two colours: `light` (the white one) and
 * `accent` (the blue one: what goes on, a choice that is on, Link), and `pulsePill` makes either breathe blue. The tutorial bar, the notices, the pages and the sketch bar all draw it from here.
 */
export type PillTone = "light" | "accent";
export const pillCss = (tone: PillTone = "light", _size?: unknown, live = true): string => {
  const [bg, fg, edge] = tone === "accent" ? [C.teal, C.inkOnTeal, C.teal] : [C.paper, C.ink, C.line];
  return `box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:${SPACE.bubble};height:${BAR_BTN}px;min-width:${BAR_BTN}px;padding:0 18px;border-radius:${halfOf(BAR_BTN)};border:${lineOf(edge)};background:${bg};color:${fg};font:${fontOf("body", "strong")};white-space:nowrap;cursor:${live ? "pointer" : "default"};opacity:${live ? 1 : 0.45};user-select:none;-webkit-user-select:none;touch-action:manipulation`;
};
let breathes = false;
/** Makes a button breathe blue, slowly, as the Exit sketch button does while a mode is open (`in_2397`). */
export function pulsePill(el: HTMLElement): void {
  if (!breathes && typeof document !== "undefined") {
    breathes = true;
    const st = document.createElement("style");
    st.textContent = `@keyframes sketchBreath{0%,100%{box-shadow:0 0 0 0 ${C.tealGlow0};background:${C.paper}}50%{box-shadow:0 0 0 4px ${C.tealGlow45};background:${C.tealPressed}}}`;
    document.head.appendChild(st);
  }
  el.style.animation = "sketchBreath 2.6s ease-in-out infinite";
}
let breathesWarn = false;
/** Makes a button breathe yellow, as pulsePill does blue: something needs doing that is not the usual next step (work not saved, `in_3019`). */
export function pulseWarn(el: HTMLElement): void {
  if (!breathesWarn && typeof document !== "undefined") {
    breathesWarn = true;
    const st = document.createElement("style");
    st.textContent = `@keyframes warnBreath{0%,100%{box-shadow:0 0 0 0 transparent;background:${C.paper}}50%{box-shadow:0 0 0 4px ${C.amberRing};background:${C.amberFill}}}`;
    document.head.appendChild(st);
  }
  el.style.animation = "warnBreath 2.2s ease-in-out infinite";
}
/** One choice in a pill: teal when on, pale when off. */
const choiceCss = (on: boolean, live = true, focus = false, light = false): string => `${focus ? `outline:${lineOf(light ? C.ink : C.onDark, "bold")};outline-offset:1px;` : ""}${pillCss(on ? "accent" : "light", undefined, live)}`;
/** A pill that is a row of choices: `onPick` is told which was clicked. Taps and presses on it do not reach the view. */
export function choiceRow(parent: HTMLElement, choices: { id: string; text: string; title: string; on: boolean; live?: boolean; /** the one the keyboard is on (Tab, `in_664`) */ focus?: boolean }[], onPick: (id: string) => void, light = false): void {
  parent.replaceChildren(...choices.map((c) => {
    const b = document.createElement("span");
    b.style.cssText = choiceCss(c.on, c.live !== false, !!c.focus, light);
    b.dataset.guideChoice = c.id; // (the guide points at it, in any language)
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
  light: { bg: C.paper, border: C.line, color: C.ink },
  dark: { bg: C.buttonOnDark, border: "transparent", color: "inherit" },
  danger: { bg: C.paper, border: C.danger, color: C.danger },
  accent: { bg: C.paper, border: C.teal, color: C.ink },
};
/** A round button with an icon: the one look of every round control (the ring's bubbles, the suggestions, the sheet's controls, the mode switch, the bar's check and cross). It draws; `onPress` makes it press. A button that is not `live` is faded and does nothing. */
export function roundButton(o: { icon?: string; size?: number; tone?: Tone; title?: string; live?: boolean; /** a darker edge, for a control that stands on the model */ edge?: string; /** a mark that is shown, not pressed: keeps its size under a finger */ mark?: boolean }): HTMLDivElement {
  const { live = true } = o;
  const size = COARSE && live && !o.mark ? Math.max(o.size ?? BAR_BTN, TOUCH_MIN) : o.size ?? BAR_BTN; // (a button and an icon are one thing: the same height, an icon the same width, `in_2971`)
  const { tone = "light" } = o;
  const t = TONE[tone];
  const b = document.createElement("div");
  if (o.icon) b.innerHTML = iconSvg(o.icon);
  if (o.title) b.title = o.title;
  const edge = o.edge ?? t.border;
  // (an icon is the button of the same pill, made as wide as it is tall: one definition, `in_2974`)
  b.style.cssText = `${pillCss("light", "bar", live)};display:flex;flex:none;width:${size}px;height:${size}px;min-width:0;padding:0;border-radius:${RADIUS.circle};background:${t.bg};border:${lineOf(edge)};color:${t.color};opacity:${live ? 1 : 0.38}${tone === "dark" ? "" : `;box-shadow:${SHADOW.button}`}`;
  if (live && tone === "light") { // (pointing at one lights its edge, the same everywhere)
    b.addEventListener("pointerenter", () => { b.style.borderColor = C.teal; b.style.background = C.tealHoverFill; });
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
export const bubbleCss = (border: string = settings.theme.sketch.bubbleBorder, extra = ""): string => `display:flex;align-items:center;gap:${SPACE.bubble};height:${COARSE ? 40 : 26}px;box-sizing:border-box;padding:0 ${COARSE ? 10 : 7}px;border-radius:${halfOf(COARSE ? 40 : 26)};background:${C.paper};border:${lineOf(border)};box-shadow:${SHADOW.bubble};font:${fontOf("body")};color:${C.ink};white-space:nowrap;${extra}`;
/** A button with words, for pages and dialogs (not over the view): plain, `primary` (filled teal: what goes on) or `on` (a choice that is chosen). */
export function textButton(label: string, o: { tone?: "plain" | "primary"; on?: boolean; click?: () => void } = {}): HTMLButtonElement {
  const fill = !!o.on; // (blue is for a choice that is on, not for a button that is only pressed: every plain button is white, `in_2968`)
  const b = document.createElement("button");
  b.textContent = t(label); // (in the language chosen, `q_languages`)
  b.style.cssText = `${pillCss(fill ? "accent" : "light", "bar")};min-height:${BAR_BTN}px`; // (the one button with words, `in_2962`)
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
export const WINDOW = `background:${C.paper};border:${lineOf(C.line)};border-radius:${RADIUS.window};box-shadow:${SHADOW.frame};padding:4px;font:${fontOf("page")};color:${C.ink}`; // (every corner as round as the icon it comes out of, `in_2002`)
export const WINDOW_ROW = `padding:11px 14px;border-radius:${RADIUS.row};min-height:22px`; // (tap targets of about 44 px)
export const ROW_HOVER = C.rowHover;
export const ROW_LIT = C.rowLit;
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
  st.textContent = `.cad-window::-webkit-scrollbar{width:10px}.cad-window::-webkit-scrollbar-track{background:transparent;margin:20px 0}.cad-window::-webkit-scrollbar-thumb{background:${C.scrollThumb};border-radius:${RADIUS.scrollThumb};border:${lineOf(C.paper, "heavy")}}.cad-window::-webkit-scrollbar-button{display:none}@supports not selector(::-webkit-scrollbar){.cad-window{scrollbar-width:thin;scrollbar-color:${C.scrollThumb} transparent}}`;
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

/**
 * A row that runs past the screen's edge scrolls sideways and shows that it does (`in_2808`): a soft fade at an edge with more behind it, only while the row can be scrolled that way, gone when it cannot. One helper for every such
 * row (the operation bar's choices). The fade is a mask on the row itself, so it adds nothing that could take a press; a finger drags the row sideways (`touch-action:pan-x`) and its press is not the view's. Returns a function that
 * looks again (the row is looked at again on its own when it scrolls, changes size or has its children replaced).
 */
export function scrollCue(row: HTMLElement, fade = 18): () => void {
  Object.assign(row.style, { overflowX: "auto", overflowY: "hidden", maxWidth: "100%", minWidth: "0", touchAction: "pan-x", scrollbarWidth: "none", whiteSpace: "nowrap", paddingBlock: `${PULSE_ROOM}px`, marginBlock: `-${PULSE_ROOM}px` }); // (nowrap: the choices keep their whole words, and the row is what scrolls; the room above and below is where a flash's glow shows instead of being cut by the scroll, `in_2811`)
  const look = (): void => {
    const room = row.scrollWidth - row.clientWidth;
    const before = room > 1 && row.scrollLeft > 1, after = room > 1 && row.scrollLeft < room - 1;
    const mask = !before && !after ? "none" : `linear-gradient(to right,${before ? "transparent" : MASK_ON} 0,${MASK_ON} ${fade}px,${MASK_ON} calc(100% - ${fade}px),${after ? "transparent" : MASK_ON} 100%)`;
    row.style.maskImage = mask;
    row.style.setProperty("-webkit-mask-image", mask);
  };
  row.addEventListener("scroll", look, { passive: true });
  row.addEventListener("pointerdown", (e) => e.stopPropagation()); // (a press on the row, between its choices, is not the view's: no orbit starts under a finger that scrolls it)
  if (typeof ResizeObserver === "function") new ResizeObserver(look).observe(row);
  if (typeof MutationObserver === "function") new MutationObserver(look).observe(row, { childList: true, subtree: true, characterData: true });
  window.addEventListener("resize", look);
  return look;
}
