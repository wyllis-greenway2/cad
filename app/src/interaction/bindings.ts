// THE ONE LIST OF CONTROLS (`dec_controls_one_list`, `in_3474`, `in_3475`): what to do for each action, under the settings in use and with the hand in use. The input recognisers read the rules at the top of this
// file (`input/mouse.ts`, `input/scroll.ts`), so what the list says and what the app does come from one place; a lesson names an ACTION and takes its sentence and its picture from here, never a button of its own.
// What the list says for a finger (`input/touch.ts`), for the keys and for Alt with the arrows is checked against the recogniser for every preset and hand by `test/bindings.test.ts`. Pure: no DOM.
import type { Mods } from "../shared/input.ts";
import type { settings } from "../shared/settings.ts";
import { t } from "../shared/i18n.ts";
import { specText } from "./preferences.ts";

export type ControlSettings = Pick<typeof settings.input, "middleButton" | "wheelReversed" | "scrollMode" | "keys">;
export type Env = "mouse" | "trackpad" | "touch" | "pen";

// ---- the rules the recognisers read ----

/** What a press of a mouse button (or a pen: the tip is 0, the side button 2) begins, with what is held. "click" is a click when it does not move and orbits when it does; "menu" the same with the menu. */
export type PressAction = "orbit" | "pan" | "click" | "menu";
export function pressAction(button: number, m: Mods, spaceHeld: boolean, s: Pick<ControlSettings, "middleButton">): PressAction {
  if (button === 1) return s.middleButton === "orbit" && !m.ctrl && !m.shift ? "orbit" : "pan"; // (pan, unless Settings say the middle button turns the view: then Shift with it pans, `in_2691` question 26; Ctrl with it is the round select brush, `in_3794`)
  if (button === 2) return m.shift ? "pan" : "menu"; // a right click without moving is the menu; dragging orbits (decided on move)
  if (spaceHeld || (m.alt && m.shift)) return "pan";
  if (m.alt) return "orbit";
  return "click"; // a plain left press: a click if it does not move, else orbit; held, a selection rectangle
}
/** Whether a scroll pans (true) or zooms (false) by what is held and by the scrolling setting, or null: "Automatic" judges by the scroll itself (a wheel's notch zooms, a trackpad's fine steps pan). `panKey`: Alt. */
export function scrollPans(mode: ControlSettings["scrollMode"], m: Mods, panKey: boolean): boolean | null {
  if (m.ctrl) return false; // a pinch
  if (panKey || m.shift) return true;
  return mode === "pan" ? true : mode === "zoom" ? false : null;
}
/** -1 where the wheel is turned round (`in_2691` question 26): a wheel's notch only, never a pinch (Ctrl) nor a trackpad's scroll. */
export const wheelSign = (s: Pick<ControlSettings, "wheelReversed">, m: Mods, notch: boolean): 1 | -1 => (s.wheelReversed && !m.ctrl && notch ? -1 : 1);

// ---- the list ----

/** What a lesson asks the person to do. `confirm`: apply or keep what is open; `putAway`: put the tool in hand away; `drag`: drag a handle or an arrow; `key:<id>`: an action of the Keyboard list (`KEY_ACTIONS`). */
export type ActionName = "orbit" | "pan" | "zoom" | "click" | "doubleClick" | "drag" | "menu" | "confirm" | "putAway" | `key:${string}`;
export type ModKey = "ctrl" | "shift" | "alt";
export type Button = "left" | "middle" | "right";
/**
 * One way of doing an action: everything the pictures need. `button`: of a mouse or a trackpad, and of a pen ("left" the tip, "right" the side button); none for a finger. `fingers`: on a trackpad or a screen.
 * `mods`: keys held all through. `keys`: the keys pressed, as they are written on the page. `forwardIsIn` (a wheel): rolling forward comes closer. `ui`: a button of the page to press (`data-guide-part`).
 */
export type Gesture =
  | { kind: "click" | "doubleClick" | "hold" | "drag" | "glide" | "slide" | "pinch"; button?: Button; fingers?: 1 | 2; mods?: readonly ModKey[] }
  | { kind: "wheel"; forwardIsIn: boolean; mods?: readonly ModKey[] }
  | { kind: "keys"; keys: readonly string[]; /** the binding itself ("mod+z"); none for the arrows */ spec?: string; mods?: readonly ModKey[] }
  | { kind: "button"; ui: "undo" | "redo" | "barCheck" };
export interface Control { action: ActionName; env: Env; /** what is taught: the sentence and the picture are of this one */ main: Gesture; /** other ways that work too */ also: readonly Gesture[] }

const MOD_LABEL: Record<ModKey, string> = { ctrl: "Ctrl", shift: "Shift", alt: "Alt" };
/** The labels of the keys held with a gesture, for the pictures. */
export const modLabels = (g: Gesture): string[] => ("mods" in g ? (g.mods ?? []).map((m) => MOD_LABEL[m]) : []);
export const ARROW_KEYS: readonly string[] = ["←", "↑", "↓", "→"];
/** The first key of a Keyboard action as keys to press (["Ctrl", "Z"]), or null when it has none. */
export function keysOf(id: string, s: Pick<ControlSettings, "keys">): { keys: string[]; spec: string } | null {
  const spec = s.keys[id]?.[0];
  return spec ? { keys: specText(spec).split("+"), spec } : null;
}
/** The same as a sentence writes it ("Ctrl + Z"), or null. */
export const keyText = (id: string, s: Pick<ControlSettings, "keys">): string | null => keysOf(id, s)?.keys.join(" + ") ?? null;

const one = (main: Gesture, ...also: Gesture[]): { main: Gesture; also: Gesture[] } => ({ main, also });
const drag = (button: Button | undefined, ...mods: ModKey[]): Gesture => ({ kind: "drag", ...(button ? { button } : { fingers: 1 as const }), ...(mods.length ? { mods } : {}) });
const click = (button?: Button, fingers?: 2): Gesture => ({ kind: "click", ...(button ? { button } : {}), ...(fingers ? { fingers } : {}) });
const ARROWS_PAN: Gesture = { kind: "keys", keys: ARROW_KEYS, mods: ["alt"] };
const PINCH: Gesture = { kind: "pinch", fingers: 2 };

function gestures(action: ActionName, env: Env, s: ControlSettings): { main: Gesture; also: Gesture[] } | null {
  const hand = env === "touch"; // (a finger has no buttons)
  if (action.startsWith("key:")) {
    const id = action.slice(4);
    if ((env === "touch" || env === "pen") && (id === "undo" || id === "redo")) return one({ kind: "button", ui: id });
    const k = env === "touch" ? null : keysOf(id, s);
    return k ? one({ kind: "keys", ...k }) : null;
  }
  switch (action) {
    case "orbit":
      if (env === "mouse") return s.middleButton === "orbit" ? one(drag("middle"), drag("left"), drag("right")) : one(drag("left"), drag("right"), drag("left", "alt"));
      return one(drag(hand ? undefined : "left"));
    case "pan":
      if (env === "mouse") return one(s.middleButton === "orbit" ? drag("middle", "shift") : drag("middle"), ARROWS_PAN, drag("right", "shift"));
      if (env === "trackpad") return one({ kind: "glide", fingers: 1, mods: ["alt"] }, ARROWS_PAN);
      if (env === "pen") return one({ kind: "slide", fingers: 2 }, drag("left", "alt", "shift"));
      return one({ kind: "slide", fingers: 2 });
    case "zoom":
      if (env !== "mouse") return one(PINCH);
      return one(s.scrollMode === "pan" ? { kind: "wheel", forwardIsIn: true, mods: ["ctrl"] } : { kind: "wheel", forwardIsIn: !s.wheelReversed }); // (set to pan, only Ctrl with the wheel zooms, and that is not turned round)
    case "click":
      return one(click(hand ? undefined : "left"));
    case "doubleClick":
      return one({ kind: "doubleClick", ...(hand ? {} : { button: "left" as const }) });
    case "drag":
      return one(drag(hand ? undefined : "left"));
    case "menu":
      if (env === "touch") return one({ kind: "hold", fingers: 1 });
      return one(click("right", env === "trackpad" ? 2 : undefined));
    case "confirm":
    case "putAway":
      if (env === "touch") return one(action === "confirm" ? click() : { kind: "button", ui: "barCheck" });
      return one(click("right", env === "trackpad" ? 2 : undefined));
    default:
      return null;
  }
}
/** How `action` is done with this hand under these settings, or null when it cannot be (a Keyboard action with no key, or with no keyboard). */
export function controlFor(action: ActionName, env: Env, s: ControlSettings): Control | null {
  const g = gestures(action, env, s);
  return g ? { action, env, ...g } : null;
}

// ---- the words ----

/**
 * The sentence for an action, whole and in the language chosen, or null: for `orbit`, `pan`, `zoom`, `menu`, `confirm`, `putAway` and the key actions. `click`, `doubleClick` and `drag` have none: their sentence
 * names what is clicked or dragged, is the lesson's own, and no setting changes it. It is made from the settings each time it is asked: ask again each picture, do not keep it.
 */
export function sayFor(action: ActionName, env: Env, s: ControlSettings): string | null {
  const c = controlFor(action, env, s);
  if (!c) return null;
  const g = c.main;
  if (g.kind === "keys") return t("Press {0}.", g.keys.join(" + "));
  if (g.kind === "button") return g.ui === "undo" ? t("Tap Undo.") : g.ui === "redo" ? t("Tap Redo.") : t("Tap the pulsing button at the bottom.");
  switch (action) {
    case "orbit":
      if (env === "trackpad") return t("Press and drag with one finger.");
      if (env === "touch") return t("Drag one finger on the view.");
      if (env === "pen") return t("Drag the pen on the view.");
      return g.kind === "drag" && g.button === "middle" ? t("Drag the scroll wheel, or click and drag the view.") : t("Click and drag the view.");
    case "pan":
      if (env === "trackpad") return t("Hold Alt/Option and slide one finger, or press the arrow keys.");
      if (env === "touch") return t("Slide two fingers on the view.");
      if (env === "pen") return t("Slide two fingers, or hold Alt + Shift and drag the pen.");
      return modLabels(g).length ? t("Hold Shift and drag the scroll wheel. Or hold Alt/Option and press the arrow keys.") : t("Click and drag the scroll wheel. Or hold Alt/Option and press the arrow keys.");
    case "zoom":
      if (g.kind !== "wheel") return t("Pinch two fingers.");
      if (g.mods?.length) return t("Hold Ctrl and roll the mouse wheel.");
      return g.forwardIsIn ? t("Scroll the wheel.") : t("Roll the mouse wheel: back to come closer, forward to go away.");
    case "menu":
    case "confirm":
    case "putAway":
      if (env === "touch") return action === "menu" ? t("Press and hold an empty spot.") : t("Tap an empty spot.");
      if (env === "pen") return action === "menu" ? t("Hold the side button and tap an empty spot.") : t("Side-button tap an empty spot.");
      return env === "trackpad" ? t("Two-finger click an empty spot.") : t("Right-click an empty spot.");
    default:
      return null;
  }
}
