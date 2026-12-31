// One look for the small controls that sit over the view (`in_300`): a white pill, and choices in it that are teal when on and white when off. The Similar chip, the join / separate chip of Combine and the group chip are all made of these.
import { t } from "../shared/i18n.ts";
import { iconSvg } from "./icons.ts";
import { settings } from "../shared/settings.ts";
import { C, CONTROL, SHADOW, V, MASK_ON, WEIGHT, styleProperties, LAYER, RADIUS, SPACE, SPACE_PX, PAD, PULSE_ROOM, fontOf, lineOf, halfOf } from "../shared/style.ts";
import type { Palette, TEXT_SIZE } from "../shared/style.ts";
/**
 * The page is given the colours of a table (`shared/style.ts`, the one place for them, `dec_feature_dark_theme`, `in_2704`): each becomes a custom property on the page (`--c-paper`, ...), which is what every `C.name` in a style
 * refers to. Done once when this file is loaded, with the light table; the dark theme hands in its own (`main.ts`: `applyTheme`), and everything that is CSS follows.
 */
export function installStyle(table: Palette = V, root: { style: { setProperty(name: string, value: string): void } } | undefined = typeof document === "undefined" ? undefined : document.documentElement): void {
  if (!root?.style?.setProperty) return;
  for (const [name, value] of styleProperties(table)) root.style.setProperty(name, value);
}
installStyle();
/** A finger is the pointer (a phone or a tablet): what is pressed is at least 44 px across (`touch-hit-targets-too-small`). */
/** A window too small for everything to stand out: everything is in one scrolling row at the bottom, the X Y Z buttons fold behind the XYZ button, a name is typed over the keypad. It follows the window, not the device: a small window on a desktop is the same as a phone (`in_2982`). */
export const smallWindow = (): boolean => typeof innerWidth === "number" && (innerWidth <= 600 || innerHeight <= 480);
/** How much of the page the strip at the bottom takes. */
export const bottomBarHeight = (): number => document.getElementById("bottombar")?.offsetHeight ?? 0;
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
export const ROW_DRAG = { opacity: ".4", line: 3, noteGap: 5, notePad: PAD.label } as const;
export const TOUCH_MIN = CONTROL.touch;
/** The one size of a control in the full width bar: the tool's icon, its check and cross, X Y Z, Undo and Redo, and the height of every word button there; a finger gets 44 (`in_2770`). */
export const BAR_BTN = COARSE ? TOUCH_MIN : CONTROL.normal;
// ---- THE TWO SHAPES OF A CONTROL (`dec_control_styles`): the round pill and the squarer, borderless one, with one badge and one number box. Every control is one of these with its options. ----

/** THE ROUND PILL's colours: `light` (the white one), `accent` (filled teal: what goes on, a choice that is on, Link), `danger` (a way out: red edge and icon), `mark` (white with a teal edge). */
export type PillTone = "light" | "accent" | "danger" | "mark";
const PILL_TONE: Record<PillTone, { fill: string; ink: string; edge: string }> = {
  light: { fill: C.paper, ink: C.ink, edge: C.line },
  accent: { fill: C.teal, ink: C.ink, edge: C.teal },
  danger: { fill: C.paper, ink: C.red, edge: C.red },
  mark: { fill: C.paper, ink: C.ink, edge: C.teal },
};
export interface PillShape {
  /** `small`: 26 high (a finger: 40), plain words, `SPACE.row` at the sides (a finger: `loose`); `normal` (the default): 34 (a finger: 44, `BAR_BTN`), strong words, `SPACE.wide` at the sides */
  size?: "small" | "normal";
  /** a height of its own in px, the same for a mouse and a finger (else from `size`) */
  height?: number;
  tone?: PillTone;
  /** over the tone's: the edge, the fill, the words and icon */
  edge?: string;
  fill?: string;
  ink?: string;
  /** a 2 px edge (the pull circle) */
  bold?: boolean;
  /** no fill, no edge seen (it keeps its room), no shadow */
  bare?: boolean;
  /** it floats over the view */
  shadow?: boolean;
  /** only an icon, and it stays a circle: as wide as high, no room at the sides */
  circle?: boolean;
  /** the room at each side in px (else from `size`) */
  pad?: number;
  /** the narrowest it may be in px (default: its height, so one icon is a circle that grows with what is added; 0: none) */
  min?: number;
}
/** The one definition of the round pill: its look only. What is pressed adds `cursor`, `touch-action` and the rest (`pillCss`, `roundButton`); a bubble does not (it is dragged). */
export function pillShape(o: PillShape = {}, extra = ""): string {
  const small = o.size === "small", tone = PILL_TONE[o.tone ?? "light"];
  const h = o.height ?? (small ? (COARSE ? CONTROL.smallTouch : CONTROL.small) : BAR_BTN);
  const pad = o.circle ? 0 : o.pad ?? (small ? (COARSE ? SPACE_PX.loose : SPACE_PX.row) : SPACE_PX.wide);
  const edge = o.bare ? "transparent" : o.edge ?? tone.edge, fill = o.bare ? "transparent" : o.fill ?? tone.fill;
  return `box-sizing:border-box;display:${o.circle ? "flex;flex:none" : "inline-flex"};align-items:center;justify-content:center;gap:${SPACE.tight};height:${h}px;${o.circle ? `width:${h}px;min-width:0` : `min-width:${o.min ?? h}px`};padding:0 ${pad}px;border-radius:${halfOf(h)};border:${lineOf(edge, o.bold ? "bold" : "hair")};background:${fill};color:${o.ink ?? tone.ink};font:${fontOf("body", small ? undefined : "strong")};white-space:nowrap${o.shadow && !o.bare ? `;box-shadow:${SHADOW.control}` : ""}${extra ? `;${extra}` : ""}`;
}
/** THE MESSAGE BAR (`in_3002`, `in_3005`): a message or a bar that floats over the view is the round pill at its normal height with plain words, a shadow and no edge, so a button in it is exactly as high as it. It is hidden until shown (`display:flex`); where it stands is appended. */
export const WHITE_PILL = pillShape({ pad: SPACE_PX.loose, shadow: true, min: 0 }, `position:fixed;z-index:${LAYER.control};display:none;border:0;gap:${SPACE.row};font:${fontOf("body")};user-select:none;-webkit-user-select:none;touch-action:manipulation`);
/** How faded what cannot be pressed is. */
const DISABLED = "0.45";
const pressable = (live: boolean, faded: string = DISABLED): string => `cursor:${live ? "pointer" : "default"};opacity:${live ? 1 : faded};user-select:none;-webkit-user-select:none;touch-action:manipulation`;
/**
 * THE BUTTON WITH WORDS (`in_2962`, `in_2965`, `dec_ui_unification`): the round pill at its normal size, pressed, in two colours: `light` and `accent`, and `pulsePill` makes either breathe. The tutorial bar, the
 * notices, the pages and the sketch bar all draw it from here.
 */
export const pillCss = (tone: PillTone = "light", _size?: unknown, live = true): string => `${pillShape({ tone })};${pressable(live)}`;
/** A button that is filled keeps its fill while it breathes, and only the ring moves: the breath's fill is its own colour. (So the fill is set before the breath is started.) */
function keepFill(el: HTMLElement): void {
  const fill = el.style.background;
  if (([C.teal, C.tealStrong, C.amber, C.green, C.red] as string[]).includes(fill)) el.style.setProperty?.("--breath-fill", fill);
  else el.style.removeProperty?.("--breath-fill");
}
/** A breath: the ring comes and goes, and a button that is not filled takes on the tint with it. */
const breath = (name: string, ring: string, tint: string): string => `@keyframes ${name}{0%,100%{box-shadow:0 0 0 0 transparent;background:var(--breath-fill,${C.paper})}50%{box-shadow:0 0 0 4px ${ring};background:var(--breath-fill,${tint})}}`;
let breathes = false;
/** Makes a button breathe teal, slowly, as the Exit sketch button does while a mode is open (`in_2397`). */
export function pulsePill(el: HTMLElement): void {
  if (!breathes && typeof document !== "undefined") {
    breathes = true;
    const st = document.createElement("style");
    st.textContent = breath("sketchBreath", C.tealGlow, C.tealSelected);
    document.head.appendChild(st);
  }
  keepFill(el);
  el.style.animation = "sketchBreath 2.6s ease-in-out infinite";
}
let breathesWarn = false;
/** Makes a button breathe amber, as pulsePill does teal: something needs doing that is not the usual next step (work not saved, `in_3019`). */
export function pulseWarn(el: HTMLElement): void {
  if (!breathesWarn && typeof document !== "undefined") {
    breathesWarn = true;
    const st = document.createElement("style");
    st.textContent = breath("warnBreath", C.amberRing, C.amberSelected);
    document.head.appendChild(st);
  }
  keepFill(el);
  el.style.animation = "warnBreath 2.2s ease-in-out infinite";
}
/** One choice in a pill: teal when on, white when off. */
const choiceCss = (on: boolean, live = true, focus = false): string => `${focus ? `outline:${lineOf(C.ink, "bold")};outline-offset:1px;` : ""}${pillCss(on ? "accent" : "light", undefined, live)}`;
/** A pill that is a row of choices: `onPick` is told which was clicked. Taps and presses on it do not reach the view. */
export function choiceRow(parent: HTMLElement, choices: { id: string; text: string; title: string; on: boolean; live?: boolean; /** the one the keyboard is on (Tab, `in_664`) */ focus?: boolean }[], onPick: (id: string) => void): void {
  parent.replaceChildren(...choices.map((c) => {
    const b = document.createElement("span");
    b.style.cssText = choiceCss(c.on, c.live !== false, !!c.focus);
    b.dataset.guideChoice = c.id; // (the guide points at it, in any language)
    b.title = c.title;
    b.textContent = c.text;
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    b.addEventListener("click", (e) => { e.stopPropagation(); if (c.live !== false) onPick(c.id); });
    return b;
  }));
}

// ---- the round pill as a round button (`in_667`, `dec_ui_unification`) ----

/** How a round button reads: `light` on the view (white), `danger` for a way out (red), `accent` for a mark that is not pressed (teal edge). */
export type Tone = "light" | "danger" | "accent";
/** A round button with an icon: the one look of every round control (the ring's bubbles, the suggestions, the sheet's controls, the mode switch, the bar's check and cross). It draws; `onPress` makes it press. A button that is not `live` is faded and does nothing. */
export function roundButton(o: { icon?: string; size?: number; tone?: Tone; title?: string; live?: boolean; /** a darker edge, for a control that stands on the model */ edge?: string; /** a mark that is shown, not pressed: keeps its size under a finger */ mark?: boolean; /** only the icon: no box round it until it is pointed at */ bare?: boolean; /** no shadow: it stands in a card or a bar */ flat?: boolean; /** `false`: the caller colours it by its state, and pointing at it changes nothing */ hover?: boolean }): HTMLDivElement {
  const { live = true, tone = "light" } = o;
  const size = COARSE && live && !o.mark ? Math.max(o.size ?? BAR_BTN, TOUCH_MIN) : o.size ?? BAR_BTN; // (a button and an icon are one thing: the same height, an icon the same width, `in_2971`)
  const look: PillTone = tone === "accent" ? "mark" : tone;
  const b = document.createElement("div");
  if (o.icon) b.innerHTML = iconSvg(o.icon);
  if (o.title) b.title = o.title;
  const edge = o.bare ? "transparent" : o.edge ?? PILL_TONE[look].edge, fill = o.bare ? "transparent" : PILL_TONE[look].fill;
  b.style.cssText = `${pillShape({ tone: look, height: size, circle: true, edge, bare: !!o.bare, shadow: !o.flat })};${pressable(live, "0.38")}`;
  if (live && tone === "light" && o.hover !== false) { // (pointing at one lights its edge, the same everywhere)
    b.addEventListener("pointerenter", () => { b.style.borderColor = C.teal; b.style.background = C.tealHover; });
    b.addEventListener("pointerleave", () => { b.style.borderColor = edge; b.style.background = fill; });
  }
  return b;
}
/** Make a control press: a press on it is not the view's (no tap or drag of the page), and a click runs `fn`. */
export function onPress(el: HTMLElement, fn: () => void): void {
  el.addEventListener("pointerdown", (e) => e.stopPropagation());
  el.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
}
/** The pill that carries a number (a constraint's bubble, a typed number, a mate): the small round pill with its edge `border` and its shadow, as wide as what it holds; `extra` is the rest (where it stands, what it does). */
export const bubbleCss = (border: string = settings.theme.sketch.bubbleBorder, extra = ""): string => pillShape({ size: "small", edge: border, shadow: true, min: 0 }, `display:flex;${extra}`);

// ---- THE SQUARER, BORDERLESS SHAPE (`dec_control_styles`): History tabs and row icons, either/or toggles, small drop-down menus, number pad keys ----

/** `plain` (no fill until pointed at), `lit` (the row or tab that is on: the selected tint), `chosen` (filled teal), `pale` (a key, or a toggle not chosen). */
export type SquareState = "plain" | "lit" | "chosen" | "pale";
const SQUARE: Record<SquareState, { fill: string; strong: boolean }> = {
  plain: { fill: "transparent", strong: false },
  lit: { fill: C.tealSelected, strong: true },
  chosen: { fill: C.teal, strong: true },
  pale: { fill: C.pale, strong: false },
};
export interface SquareShape {
  state?: SquareState;
  /** `false`: faded, and pointing at it changes nothing (that it does nothing is the caller's) */
  live?: boolean;
  /** in px (default 32) */
  height?: number;
  /** the narrowest it may be in px (default 26) */
  min?: number;
  /** the room at each side in px (default `SPACE.loose`; 0 for only an icon) */
  pad?: number;
  /** the size of the words (default `page`) */
  size?: keyof typeof TEXT_SIZE;
  /** strong words whatever the state (a pale key or toggle); `lit` and `chosen` are strong anyway */
  strong?: boolean;
}
export function squareCss(o: SquareShape = {}, extra = ""): string {
  const { state = "plain", live = true } = o, look = SQUARE[state];
  return `box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:${SPACE.close};height:${o.height ?? CONTROL.square}px;min-width:${o.min ?? CONTROL.row}px;padding:0 ${o.pad ?? SPACE_PX.loose}px;border:0;border-radius:${RADIUS.box};background:${look.fill};color:${C.ink};font:${fontOf(o.size ?? "page", look.strong || o.strong ? "strong" : undefined)};white-space:nowrap;${pressable(live)}${extra ? `;${extra}` : ""}`;
}
/** Puts a squarer control in another state: only what a state changes is set, so where it stands and whether it shows are left alone. */
export function setSquare(el: HTMLElement, state: SquareState, o: { live?: boolean; strong?: boolean } = {}): void {
  const { live = true } = o;
  el.dataset.look = state;
  el.dataset.dead = live ? "" : "1";
  Object.assign(el.style, { background: SQUARE[state].fill, fontWeight: SQUARE[state].strong || o.strong ? WEIGHT.strong : WEIGHT.plain, opacity: live ? "1" : DISABLED, cursor: live ? "pointer" : "default" });
}
/** Pointing at a squarer control (or a row of a menu) that is `plain` or `pale` tints it, and leaving gives back the fill of the state it is in then. Wire it once. */
export function squareHover(el: HTMLElement): void {
  const state = (): SquareState => (el.dataset.look as SquareState | undefined) ?? "plain";
  el.addEventListener("pointerenter", () => { if (el.dataset.dead !== "1" && (state() === "plain" || state() === "pale")) el.style.background = C.tealHover; });
  el.addEventListener("pointerleave", () => { el.style.background = SQUARE[state()].fill; });
}
/** Makes `el` (a button or a div) a squarer control: its whole style, its state and its hover. Once for an element; after that, `setSquare`. */
export function squareButton<E extends HTMLElement>(el: E, o: SquareShape = {}, extra = ""): E {
  el.style.cssText = squareCss(o, extra);
  el.dataset.look = o.state ?? "plain";
  el.dataset.dead = o.live === false ? "1" : "";
  squareHover(el);
  return el;
}
/** A small drop-down list and one row of it (the row's hover: `squareHover`): no edge, the windows' shadow. */
export const MENU = `background:${C.paper};border:0;border-radius:${RADIUS.card};padding:${SPACE.tight};box-shadow:${SHADOW.frame};color:${C.ink}`;
export const MENU_ROW = `display:flex;align-items:center;gap:${SPACE.row};padding:${PAD.field};border-radius:${RADIUS.small};font:${fontOf("body")};white-space:nowrap`;

// ---- THE BADGE AND THE NUMBER BOX ----

export type BadgeTone = "teal" | "amber" | "red" | "green";
const BADGE_TONE: Record<BadgeTone, { fill: string; ink: string }> = {
  teal: { fill: C.teal, ink: C.ink },
  amber: { fill: C.amber, ink: C.onBright },
  red: { fill: C.red, ink: C.white },
  green: { fill: C.green, ink: C.onBright },
};
/** The one badge: 16 high, a circle until its words are wider; never pressed. `extra` says where it stands. */
export function badgeCss(tone: BadgeTone = "teal", extra = ""): string {
  const { fill, ink } = BADGE_TONE[tone];
  return `box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:${CONTROL.badge}px;min-width:${CONTROL.badge}px;padding:0 ${SPACE.tight};border-radius:${halfOf(CONTROL.badge)};background:${fill};color:${ink};font:${fontOf("badge", "heavy", CONTROL.badge)};white-space:nowrap;pointer-events:none${extra ? `;${extra}` : ""}`;
}
/** A badge with a few signs or a small icon in it, or empty (a dot). */
export function badge(tone: BadgeTone = "teal", o: { text?: string; icon?: string; css?: string } = {}): HTMLSpanElement {
  const b = document.createElement("span");
  b.style.cssText = badgeCss(tone, o.icon ? `padding:0;${o.css ?? ""}` : o.css); // (an icon needs no room at the sides: the badge stays a circle)
  if (o.icon) {
    b.innerHTML = iconSvg(o.icon);
    const svg = b.firstElementChild as HTMLElement | null;
    if (svg) { svg.style.width = `${CONTROL.badgeIcon}px`; svg.style.height = `${CONTROL.badgeIcon}px`; }
  } else if (o.text) b.textContent = o.text;
  return b;
}
/** THE BOX words or a number are typed or picked in (an input, a select, a text area): a hair edge (`bold`: 2 px) of `edge`, the words of what it stands in. `extra` is the rest (its width, its font). */
export const fieldCss = (o: { edge?: string; bold?: boolean } = {}, extra = ""): string => `box-sizing:border-box;padding:${PAD.field};border:${lineOf(o.edge ?? C.line, o.bold ? "bold" : "hair")};border-radius:${RADIUS.box};background:${C.paper};color:${C.ink};font:inherit${extra ? `;${extra}` : ""}`;
/** The one box a number is typed in: strong figures to the right. The focus edge and the edge of a refusal are the caller's (`edge` at rest). */
export const numberBoxCss = (o: { width?: number; edge?: string } = {}, extra = ""): string => fieldCss({ edge: o.edge }, `width:${o.width ?? CONTROL.numberBox}px;font:${fontOf("page", "strong")};text-align:right;outline:none;user-select:text;-webkit-user-select:text${extra ? `;${extra}` : ""}`);

// ---- A CARD AND A ROW ----

/** A card on a page or in a dialog: a box with a hair edge round a part of it (a section of Settings). Where it stands (its margin) is in `extra`. */
export const cardCss = (extra = ""): string => `box-sizing:border-box;background:${C.paper};color:${C.ink};border:${lineOf(C.line)};border-radius:${RADIUS.card};padding:${PAD.card}${extra ? `;${extra}` : ""}`;
/** A row of settings or of a panel: ruled off from the one above by a faint line. How its parts stand side by side is in `extra`; `dense`: a row of a long list of them. */
export const ruledRowCss = (extra = "", dense = false): string => `padding:${dense ? PAD.dense : PAD.row};border-top:${lineOf(C.pale)}${extra ? `;${extra}` : ""}`;

/** A button with words, for pages and dialogs (not over the view): plain, `primary` (filled teal: what goes on) or `on` (a choice that is chosen). */
export function textButton(label: string, o: { tone?: "plain" | "primary"; on?: boolean; click?: () => void } = {}): HTMLButtonElement {
  const fill = !!o.on; // (teal is for a choice that is on, not for a button that is only pressed: every plain button is white, `in_2968`)
  const b = document.createElement("button");
  b.textContent = t(label); // (in the language chosen, `q_languages`)
  b.style.cssText = `${pillCss(fill ? "accent" : "light", "bar")};min-height:${BAR_BTN}px`; // (the one button with words, `in_2962`)
  if (o.click) b.addEventListener("click", o.click);
  return b;
}
/** The cross that dismisses one message (`in_3488`): a small mark after its words, as large as a finger needs. */
export function messageCross(dismiss: () => void): HTMLElement {
  const x = document.createElement("span");
  x.title = "Dismiss this message"; x.setAttribute("role", "button"); x.setAttribute("aria-label", "Dismiss this message");
  x.innerHTML = iconSvg("cross");
  x.style.cssText = `display:inline-flex;flex:none;align-items:center;justify-content:center;vertical-align:middle;width:${COARSE ? TOUCH_MIN : 30}px;height:${COARSE ? 36 : 26}px;margin:-6px -6px -6px ${SPACE.tight};cursor:pointer;color:${C.faded};opacity:.8`;
  x.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); });
  x.addEventListener("click", (e) => { e.stopPropagation(); dismiss(); });
  return x;
}

/** The red icon beside the words of an error: the words themselves are the ink (`dec_control_styles`). A warning that is not an error carries the amber `badge` with the same icon. */
export function warnMark(): HTMLSpanElement {
  const mark = document.createElement("span");
  mark.innerHTML = iconSvg("warn");
  mark.style.cssText = `display:inline-flex;vertical-align:text-bottom;margin-right:${SPACE.close};color:${C.red}`;
  return mark;
}
/** A page or dialog opened by a press on a menu row: on a touch screen the click that ends that press arrives after it, on whatever now stands under the finger (a setting would be changed). The click is let through only a moment after it opened. Call the returned function when it opens. */
export function guardOpenClicks(el: HTMLElement, ms = 450): () => void {
  let until = 0;
  el.addEventListener("click", (e) => { if (performance.now() < until) { e.stopPropagation(); e.preventDefault(); } }, true);
  return () => { until = performance.now() + ms; };
}

// THE ONE LOOK OF A WINDOW THAT AN ICON OPENS (`in_2000`): the ⋯ list and the History list are the same box with the same rows. The box stands where its icon stood, so the icon is its corner and
// turns into the cross that closes it; it grows out of that corner.
export const WINDOW = `background:${C.paper};border:${lineOf(C.line)};border-radius:${RADIUS.window};box-shadow:${SHADOW.frame};padding:${SPACE.tight};font:${fontOf("page")};color:${C.ink}`; // (every corner as round as the icon it comes out of, `in_2002`)
export const WINDOW_ROW = `padding:${SPACE.loose};border-radius:${RADIUS.small};min-height:20px`; // (tap targets of about 44 px)
export const ROW_HOVER = C.tealHover;
export const ROW_LIT = C.tealSelected;
/** where the icons that open a window stand, and their size (the round pill: 34, a finger 44): the window's corner is the icon's */
export const ICON_AT = { top: 12, side: 12, size: BAR_BTN };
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
  st.textContent = `.cad-window::-webkit-scrollbar{width:10px}.cad-window::-webkit-scrollbar-track{background:transparent;margin:${RADIUS.window} 0}.cad-window::-webkit-scrollbar-thumb{background:${C.line};border-radius:${RADIUS.small};border:${lineOf(C.paper, "heavy")}}.cad-window::-webkit-scrollbar-button{display:none}@supports not selector(::-webkit-scrollbar){.cad-window{scrollbar-width:thin;scrollbar-color:${C.line} transparent}}`;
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

/** A tool's own windows of settings over the view: each gets a button at its top that puts it away, and a press anywhere else in the page puts it away too. A press on the view is the tool's to hear (it closes the window
 * and keeps the tool in hand), and the buttons that open the windows are left to do so. */
export function toolWindows(panels: readonly HTMLElement[], openers: readonly HTMLElement[], close: () => void): void {
  for (const p of panels) {
    const top = document.createElement("div");
    top.style.cssText = "display:flex;justify-content:flex-end;position:sticky;top:0;height:0;overflow:visible;z-index:1";
    const b = roundButton({ icon: "minus", size: 24, tone: "light", title: t("Minimize") });
    b.setAttribute("aria-label", t("Minimize"));
    b.style.margin = "-8px -8px 0 0";
    onPress(b, close);
    top.append(b);
    p.prepend(top);
    p.style.paddingTop = "22px"; // (room for the button above the first row)
  }
  window.addEventListener("pointerdown", (e) => {
    const at = e.target;
    if (!(at instanceof Element) || at instanceof HTMLCanvasElement || !panels.some((p) => p.style.display !== "none")) return;
    if (![...panels, ...openers].some((el) => el.contains(at))) close();
  }, { capture: true });
}
