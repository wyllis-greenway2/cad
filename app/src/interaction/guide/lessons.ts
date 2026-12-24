// The lessons (`dec_learn_guide`): data, in the order a new person meets them. A lesson says what to try (`say`), when it makes sense (`when`, read from the facts of `facts.ts`), what finishes it (`done`: any one of these actions; an action
// that shows the person already knows more than the lesson asks counts too), which real part of the page to pulse (`target`) and how to show the gesture (`demo`, drawn by `ui/guidedemo.ts`). Nothing here draws or reads the page
// (the steps of game mode read the settings for their words: which keys fly, and whether Space is held or switched).
// A new lesson is one entry; the order is the order of teaching; a lesson that needs another first says `after`.
import { cutDown, type ActionId, type Facts } from "./facts.ts";
import { settings } from "../../shared/settings.ts";
import { FLY_ACTIONS } from "../keymap.ts";
import { KEY_ACTIONS, specText } from "../preferences.ts";
import { touchWords } from "../../shared/words.ts";
import { gestureAsSet, saidCaps, saidText } from "./said.ts";
import type { ActionName, ControlSettings, Env } from "../bindings.ts";

export type { Env };
export const ENVS: readonly { id: Env; label: string; blurb: string; built: boolean }[] = [
  { id: "mouse", label: "Mouse", blurb: "a mouse with a wheel", built: true },
  { id: "trackpad", label: "Trackpad", blurb: "a laptop's trackpad", built: true },
  { id: "touch", label: "Touch screen", blurb: "a phone or a tablet", built: true },
  { id: "pen", label: "Pen or stylus", blurb: "a pen on a tablet or a screen", built: true },
];

/** which real part of the page to pulse teal; the app's own resolver (`ui/guidetargets.ts`) finds where it is on the screen, and nothing is pulsed when it is not there */
/**
 * A target is one of two kinds, and a lesson never mixes the methods (`in_2640`):
 *  - a SCREEN target is something of the page itself (a button, a list row, a bubble): found by its selector, pointed at by its middle; it is where the page puts it, whatever the view;
 *  - a MODEL target is a part of the model (an edge, a face, an arrow of the orb): worked out from the model and the camera each picture, so it follows the view, and it always comes with an exact place on it to go to
 *    (`learn.ts` `aimed`), never the middle of an outline.
 */
export type ScreenTarget =
  | { dom: readonly string[] } // the first of these selectors that finds an element on show
  | { ringItem: string } // a button of the real ring, when it is open (the id the menu's items have)
  | { tab: "handle" | "figure"; /** the pointer goes in from the tab instead of out (a chamfer) */ in?: true }; // a finger's pull tab (`ui/touchcursor.ts`): the one of an arrow, or the last point of a figure; the pointer goes from it the way it is pulled
export type ModelTarget =
  | { pane: 0 | 1 | 2 } // a little pane of a world plane
  | { region: true } // the closed part of a drawing the next click would pick
  | { arrow: true } // the pull arrow that stands
  | { face: "side" | "top" } // a face of the body
  | { circleEdge: "big" | "small" } // the line of the biggest (or smallest) drawn circle, at a point on it
  | { rim: true } // the edge round the top of the body
  | { round: true } // the face of a fillet or chamfer already on the body
  | { mover: "arrows" | "turns" } // the mover orb's straight or curved arrows
  | { handle: string } // one handle of the open operation, by its id (`gizmo.ts`: `rev:turn:x`, `piv:y`, ...): an arrow at its tip, a ring at a place on it
  | { spot: readonly (readonly [number, number, number])[] }; // a place of a mini lesson's practice model, in mm (its numbers are fixed, `mini/kit.ts`): one point is pointed at; more are a line, pointed at in its middle
export type Target = ScreenTarget | ModelTarget;
/** a target of the page (not of the model) */
export const isScreen = (t: Target): t is ScreenTarget => "dom" in t || "ringItem" in t || "tab" in t;

/** the gesture shown in the world itself (`ui/guideworld.ts`): a ghost pointer, arrows and the picture of the input drawn over the real model, by what the lesson is about; no words (the words are the tag's) */
export interface WorldAnim { kind: "orbit" | "pan" | "zoom" | "click" | "dblclick" | "pick2" | "rightclick" | "ring" | "circle" | "pull" | "keys"; /** a pull: the pointer goes back along the arrow, in past the edge (a chamfer), not out along it (a round) */ way?: "in" | "through"; keys?: readonly string[]; /** a view gesture: the button that is down, where it is not the kind's usual one */ button?: Button; /** keys held all through */ mods?: readonly string[]; /** how the keys are pressed (`KeyPress`) */ press?: KeyPress; /** a tool put away (the right button on free space): the icon of the tool, which rides on the pointer and is gone after the press */ drop?: string; /** the click is in free space: the pointer goes to the part of the screen farthest from the model */ free?: true; /** a circle drawn in the real model: the circle of the gesture is on the middle of the one that is there, smaller (a circle on the same centre) */ on?: "drawn"; /** the Space key of the keys picture flashes red (game mode was let go, or Space tapped too soon) */ warn?: true; /** the circle menu: the items picked in it, one for each ring opened (left out: the one the next step asks for, `learn.ts`) */ picks?: readonly string[] }
/**
 * How the keys of a picture are pressed (left out: all together and let go, a chord such as Ctrl + Z). `held`: the first key is held down all through, drawn as a long bar under the others (Space under W A S D), and
 * the others are pressed one after another; `turns`: every key is pressed in its turn, none held; `released`: the first key, a bar, is down and then let go (`dec_game_mode_lesson`).
 */
export type KeyPress = "held" | "turns" | "released";
export type Button = "left" | "right" | "middle";
/** the gesture shown on the little stage (240 x 132): where the pointer goes (t from 0 to 1, x, y), which button is down, the wheel, and the picture beside it */
export interface Demo {
  track: readonly (readonly [number, number, number])[];
  hold?: readonly { from: number; to: number; button: Button }[];
  wheel?: readonly { from: number; to: number; dir: 1 | -1 }[];
  /** the wheel is turned round in Settings (`settings.input.wheelReversed`): a notch forward goes away, so the picture zooms the other way for the same turn of the wheel */
  wheelReversed?: boolean;
  /** keys held all through, as their caps ("Ctrl") */ mods?: readonly string[];
  /** a hand with no mouse: none is drawn */ noMouse?: true;
  scene: Scene;
}
export type Scene =
  | { kind: "cube"; move: "orbit" | "pan" | "zoom" }
  | { kind: "panes" }
  | { kind: "ring"; level: string; pick?: string; open: number; /** an item of the ring that `pick` opens, picked next */ then?: string; /** what is in the hand, where it is not a mouse */ hand?: "trackpad" | "touch" | "pen" }
  | { kind: "circle"; fill?: true; /** a circle there already (the top of the cylinder): the new one is drawn from its middle, concentric (`in_3086`) */ around?: true }
  | { kind: "pull"; what: "extrude" | /** a face pushed in: the arrow and the face go down */ "push" | "diameter" | "through" | "side" | "top" }
  | { kind: "rim"; /** the edge is rounded or chamfered already: the picture stands still, for the apply */ done?: true; /** which of the steps of the round the picture is of: the click on the edge, the pull in, the pull out; none: both ways one after the other (`in_2906`) */ way?: "pick" | "in" | "out" }
  | { kind: "orbIcon" } // the mover of a body, the pointer clicking the icon on its orb (it switches to turning)
  | { kind: "pickBody" } // a body, its side clicked twice, the whole body picked
  | { kind: "history" }
  | { kind: "exit" }
  | { kind: "bar"; button: "cut" | "offset" | "normalTo"; on: boolean } // the sketch bar at the bottom: its Cross section or Normal to button pressed (`on`: it was lit before)
  | { kind: "pair"; what: "offer" | "pick" | "choose" | "line" } // two circles: the amber offer clicked, both picked, Concentric chosen, the bigger one's line clicked
  | { kind: "tabs"; /** the button pressed */ tab?: "Sketches" | "Bodies" } // the History list's three buttons, one of them pressed
  | { kind: "pill" }
  | { kind: "sketchRow"; /** the icon of the row the step is about (the pencil when left out) */ what?: "eye" | "pencil"; /** a body's row, not a sketch's; `off`: its eye is closed, and the press opens it */ body?: true; off?: true }
  | { kind: "rename" }
  | { kind: "lock" }
  | { kind: "keys"; keys: readonly string[]; press?: KeyPress; /** the picture of turning the view: a crosshair and a pointer sweeping across it, with Space held under it (`in_2766`) */ look?: boolean }
  | { kind: "mover"; what: "one" | "several" | "turn" }
  | { kind: "lesson"; /** the picture of a mini lesson's chapter (`ui/lessonpics.ts`), by course and chapter */ pic: string; /** what the hand does on it */ act: "click" | "dblclick" | "drag" | "menu" | "apply" };

export interface Lesson {
  id: string;
  /** the name on the progress bar */ name: string;
  /** the tag's headline and its one sentence */ title: string;
  say: string;
  /** any of these finishes it */ done: readonly ActionId[];
  /** a view gesture: its sentence and both pictures are made from the list of controls (`said.ts`) */ act?: ActionName;
  /** the numbers of `say` that are lengths, in mm: those to be typed, and those read off the page or told (`said.ts`) */ mm?: readonly (number | string)[];
  shows?: readonly number[];
  when: (f: Facts) => boolean;
  /** a lesson on its own: the lessons (sequences) that come before it */ after?: readonly string[];
  target?: readonly Target[];
  demo: Demo;
  /** the same gesture drawn over the real model; without it the little stage is used */ world?: WorldAnim;
  /** known already, from how the page stands now: it is never shown */ satisfied?: (f: Facts) => boolean;
  /** the sequence this step is of (a lesson on its own is its own sequence) */ seq?: string;
  /** shown even when what it points at is not on the page at the moment (the pointer waits; the step does not fall back to an earlier one) */ stay?: true;
  /** the state does not tell this step from an earlier one (flat on the plane again): it is said once in a run of its sequence */ once?: true;
  /** not shown yet: what the page lacks before it can be taught */ missing?: string;
  /** game mode: what of a flight is counted while this step is on show, and only then (turning the view, or flying with the keys; `flight.ts`) */ counts?: "look" | "fly";
}

/** nothing is going on that a tag could get in the way of: no tool, no ring, no arrow, no picked figure */
const idle = (f: Facts): boolean => f.tool === null && !f.ring.open && !f.arrow && !f.region;
const steps = (f: Facts, kind: string) => f.steps.filter((s) => s.kind === kind).length;
const still = (x: number, y: number): Demo["track"] => [[0, x, y], [1, x, y]];
/** the little stage's picture of opening the circle menu: the right button, the ring comes out, the pointer goes to the item wanted and clicks it */
export const ringDemo = (picks: readonly string[] = [], env: Env = "mouse"): Demo => ({ track: [[0, 120, 66], [0.12, 120, 66], [1, 120, 66]], hold: [{ from: 0.1, to: env === "touch" ? 0.28 : 0.2, button: "right" }, { from: 0.64, to: 0.71, button: "left" }, ...(picks[1] ? [{ from: 0.84, to: 0.91, button: "left" as const }] : [])], scene: { kind: "ring", level: "root", open: env === "touch" ? 0.28 : 0.2, ...(picks[0] ? { pick: picks[0] } : {}), ...(picks[1] ? { then: picks[1] } : {}), ...(env !== "mouse" ? { hand: env } : {}) } });

// ---- game mode (`dec_game_mode_lesson`, `in_2707`: "a section in the beginning of the tutorial about how to use game mode ... early after the world view manipulation lessons of drag, pan, zoom etc.") ----
// The four steps come right after Zoom. Their words and pictures are made from the person's own settings (`gameAsSet`): Space held or switched (`settings.input.spaceFly`), the flying keys as they are set, and
// the action that has a flying key while game mode is off (D: Dimension, `in_2702`). What stands in the list below is the same made from the settings as they are when this file is read (the app's usual ones).
// What a person must be told stands on the steps that wait for the person: the first (it stands until Space goes down) says how game mode begins and ends, where Hold and Toggle are set, and that it needs a
// keyboard; the third (it stands until the keys have flown the view) says what a flying key is outside game mode. The last step only says to let go: it goes the moment that is done, so nothing else is on it.
export type GameInput = { spaceFly: "hold" | "toggle"; keys: Record<string, string[]>; /** which of the flying keys (forward, left, back, right) have moved the view in this flight: the step asks for the rest (`in_2897`) */ flown?: readonly boolean[]; /** the same for the four arrow keys (left, up, down, right) that turn the view: the look step asks for the rest (`in_2902`) */ arrowed?: readonly boolean[] };
const SPACE = "Space";
export const ARROWS: readonly string[] = ["←", "↑", "↓", "→"];
/** the first key of an action as the Settings page writes it ("W", "Shift+W"), or null when it has none */
const keyOf = (keys: Record<string, string[]>, action: string): string | null => { const spec = keys[action]?.[0]; return spec ? specText(spec) : null; };
const labelOf = (action: string): string => KEY_ACTIONS.find((a) => a.id === action)?.label ?? action;
/** the flying keys in the order of the picture and of the sentence: forward, left, back, right (W A S D as the app has them) */
const FLY_ORDER: readonly string[] = ["flyForward", "flyLeft", "flyBack", "flyRight"].filter((a) => FLY_ACTIONS.includes(a));
/** a flying key that is another action's while game mode is off, said as the Settings page says it; "" when no key is both */
function sharedKeySay(keys: Record<string, string[]>): string {
  for (const fly of [...FLY_ORDER].reverse()) // (Fly right first: D and Dimension are the pair the app has from the start)
    for (const spec of keys[fly] ?? []) {
      const other = Object.keys(keys).find((a) => !FLY_ACTIONS.includes(a) && (keys[a] ?? []).includes(spec));
      if (other) return ` (${specText(spec)} is ${labelOf(other)} outside game mode.)`; // (translated as one tail, `dec_languages`)
    }
  return "";
}
/** the sentence of a game mode step, for a way of working and the person's settings */
export function gameSay(id: string, env: Env, g: GameInput): string {
  const hold = g.spaceFly === "hold";
  switch (id) {
    case "gameOn":
      return hold ? "Hold Space down to enter game mode." : "Press Space to enter game mode.";
    case "gameLook": {
      const done = g.arrowed ?? [],
        rest = ARROWS.filter((_, k) => !done[k]),
        part = rest.length > 0 && rest.length < ARROWS.length;
      if (env === "trackpad" || part) { // (a trackpad is often dead while a key is down, `in_2696`: only the arrow keys; and for a mouse too once some are pressed: what is left of them)
        const list = rest.length === 1 ? rest[0]! : `${rest.slice(0, -1).join(", ")} and ${rest[rest.length - 1]}`;
        return part ? (hold ? `Press ${list} too while holding Space.` : `Press ${list} too.`) : hold ? "Press each arrow key while holding Space." : "Press each arrow key to look around.";
      }
      return hold ? "Move the mouse or press the arrow keys while holding Space." : "Move the mouse or press the arrow keys to look around.";
    }
    case "gameFly": {
      const all = FLY_ORDER.map((a) => keyOf(g.keys, a) ?? "no key"),
        rest = all.filter((_, k) => !g.flown?.[k]),
        left = rest.length ? rest : all,
        none = left.length === all.length,
        list = left.length === 1 ? left[0]! : `${left.slice(0, -1).join(", ")} and ${left[left.length - 1]}`; // (each key is asked for by itself, `in_2897`: what is left to press is said as the keys are used)
      const press = none ? (hold ? `Press each of ${list} while holding Space.` : `Press each of ${list} to move.`) : hold ? `Press ${list} too while holding Space.` : `Press ${list} too to move.`;
      return `${press}${sharedKeySay(g.keys)}`;
    }
    case "gameEnd":
      return hold ? "Let go of Space." : "Press Space again.";
    default:
      return "";
  }
}
/** game mode was on in this section and is off now, before the flight was flown (Space let go too soon, or switched off): the first step comes back, red, to say how to begin again (`held` outlives a flight, `flight.ts`; a flown flight has learned the section, so never reaches here) */
export const letGo = (f: Facts): boolean => !f.game.on && f.game.held;
/** the sentence put before the first step's own when game mode was let go */
export const gameAgain = (g: GameInput): string =>
  g.spaceFly === "hold" ? "Game mode ended. " : "Game mode is off. Press Space once to switch it on. ";
/** the keys of a game mode step's picture, and how they are pressed */
export function gameKeys(id: string, g: GameInput, env: Env = "mouse"): { keys: readonly string[]; press?: KeyPress; look?: boolean } {
  const hold = g.spaceFly === "hold",
    others = id === "gameLook" ? ARROWS : id === "gameFly" ? FLY_ORDER.map((a) => keyOf(g.keys, a)).filter((k): k is string => k !== null) : [];
  if (id === "gameOn") return hold ? { keys: [SPACE], press: "held" } : { keys: [SPACE] };
  if (id === "gameEnd") return hold ? { keys: [SPACE], press: "released" } : { keys: [SPACE] };
  if (id === "gameLook") { const look = env === "mouse"; return hold ? { keys: [SPACE, ...ARROWS], press: "held", ...(look ? { look } : {}) } : { keys: [...ARROWS], press: "turns", ...(look ? { look } : {}) }; } // (the arrow keys are in the picture for a mouse and a trackpad alike; the pointer's sweep only for a mouse, `in_2902`)
  return hold ? { keys: [SPACE, ...others], press: "held" } : { keys: others, press: "turns" };
}
/** the labels of the flying keys as the picture has them, in the order of the flight's `keys`: the ones the flight has used are ticked (`in_2897`) */
export const flyLabels = (g: GameInput): string[] => FLY_ORDER.map((a) => keyOf(g.keys, a) ?? "no key");
export const GAME_STEPS: readonly string[] = ["gameOn", "gameLook", "gameFly", "gameEnd"];
/** a game mode step with its words and its two pictures as the settings have game mode */
function gameAsSet<T extends Pick<Lesson, "id" | "say" | "demo"> & { world?: WorldAnim }>(l: T, env: Env, g: GameInput): T {
  const k = gameKeys(l.id, g, env);
  return { ...l, ...(l.id === "gameEnd" ? { title: g.spaceFly === "hold" ? "Let go of Space" : "Press Space again" } : {}), say: gameSay(l.id, env, g), demo: { track: l.demo.track, scene: { kind: "keys", ...k } }, ...(l.world ? { world: { kind: "keys", keys: k.keys, ...(k.press ? { press: k.press } : {}) } } : {}) };
}
const gameStep = (id: string, name: string, title: string, done: readonly ActionId[], when: (f: Facts) => boolean, counts?: "look" | "fly"): Lesson =>
  gameAsSet({ id, seq: "game", name, title, say: "", done, when, ...(counts ? { counts } : {}), world: { kind: "keys" }, demo: { track: still(120, 66), scene: { kind: "keys", keys: [] } } }, "mouse", settings.input);

const MOUSE: readonly Lesson[] = [
  {
    id: "orbit",
    act: "orbit",
    world: { kind: "orbit" },
    name: "Rotate the view",
    title: "Rotate the view",
    say: "Click and drag the view.", // (the hold of a box select was said nowhere, `in_2691` question 28, `in_2689`, `sw-box-select-needs-hold`)
    done: ["view.orbit"],
    when: idle,
    demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "cube", move: "orbit" } },
  },
  {
    id: "pan",
    act: "pan",
    world: { kind: "pan" },
    name: "Pan the view",
    title: "Pan the view",
    say: "Click and drag the scroll wheel. Or hold Alt/Option and press the arrow keys.",
    done: ["view.pan"],
    when: idle,
    demo: { track: [[0, 90, 80], [0.15, 90, 80], [0.75, 150, 60], [1, 150, 60]], hold: [{ from: 0.15, to: 0.75, button: "middle" }], scene: { kind: "cube", move: "pan" } },
  },
  {
    id: "zoom",
    act: "zoom",
    world: { kind: "zoom" },
    name: "Zoom the view",
    title: "Zoom",
    say: "Scroll the wheel.",
    done: ["view.zoom"],
    when: idle,
    demo: { track: still(120, 70), wheel: [{ from: 0.15, to: 0.45, dir: -1 }, { from: 0.55, to: 0.85, dir: 1 }], scene: { kind: "cube", move: "zoom" } },
  },
  // game mode, right after the lessons on moving the view (`in_2707`). Each step is read from the page: game mode on or off, and what this flight has done (`facts.ts` `game`); the section is learned when a
  // flight in which the view was flown ends (`game.flown`), so Space tapped by accident does not pass it. Turning the view counts only while "Look around" is on show and flying only while "Fly with the keys"
  // is (`counts`), so each of the two is read before it is passed, and a flight no step asked for passes nothing: the section is shown to someone who already flies too, once.
  gameStep("gameOn", "Game mode", "Game mode", ["game.held", "game.flown"], (f) => (f.game.on ? !f.game.held : idle(f))), // (off, the step stands whatever the last flight left behind: Space let go midway (`letGo`) or the bar dragged back over the section; `held` outlives a flight, `flight.ts`)  (done when Space has been held for a moment, not at the first touch: a tap starts game mode and ends it at once, `in_2766`)
  gameStep("gameLook", "Look around", "Look around", ["game.look", "game.flown"], (f) => f.game.on && !f.game.looked, "look"),
  gameStep("gameFly", "Fly", "Fly", ["game.fly", "game.flown"], (f) => f.game.on && f.game.looked && !f.game.flew, "fly"),
  gameStep("gameEnd", "End game mode", "Let go of Space", ["game.flown"], (f) => f.game.on && f.game.looked && f.game.flew),
  {
    id: "plane",
    world: { kind: "click" },
    name: "Choose a sketch plane",
    title: "Choose a plane",
    say: "Click a pane by the origin.",
    done: ["plane.chosen", "circle.drawn"], // (arming the tool with no plane is not choosing one, `in_3061`)
    when: idle,
    target: [{ pane: 2 }],
    demo: { track: [[0, 60, 100], [0.4, 130, 80], [1, 130, 80]], hold: [{ from: 0.5, to: 0.62, button: "left" }], scene: { kind: "panes" } },
  },
  {
    id: "ring",
    seq: "circle",
    world: { kind: "ring" },
    name: "Open the circle menu",
    title: "Open the circle menu",
    say: "Right-click an empty spot.",
    done: ["ring.open", "ring.sketch", "tool.circle", "circle.drawn"],
    when: (f) => idle(f) && f.circles === 0,
    demo: { track: still(120, 66), hold: [{ from: 0.15, to: 0.3, button: "right" }], scene: { kind: "ring", level: "root", open: 0.3 } },
  },
  {
    id: "sketch",
    seq: "circle",
    world: { kind: "click" },
    name: "Open Sketch",
    title: "Open Sketch",
    say: "Click the pencil.",
    done: ["ring.sketch", "tool.circle", "circle.drawn"],
    when: (f) => f.tool === null && !f.arrow && !f.region && f.ring.open && f.ring.level === "root" && f.circles === 0,
    target: [{ ringItem: "sketch" }],
    demo: { track: [[0, 120, 66], [0.12, 120, 66], [0.6, 120, 22], [1, 120, 22]], hold: [{ from: 0.1, to: 0.2, button: "right" }, { from: 0.72, to: 0.8, button: "left" }], scene: { kind: "ring", level: "root", pick: "sketch", open: 0.2 } },
  },
  {
    id: "circleTool",
    seq: "circle",
    world: { kind: "click" },
    name: "Pick Circle",
    title: "Pick Circle",
    say: "Click the circle.",
    done: ["tool.circle", "circle.drawn"],
    when: (f) => f.tool === null && !f.arrow && !f.region && f.ring.open && f.ring.level === "sketch" && f.circles === 0,
    target: [{ ringItem: "tool:circle" }],
    demo: { track: [[0, 120, 22], [0.5, 150, 40], [1, 150, 40]], hold: [{ from: 0.65, to: 0.75, button: "left" }], scene: { kind: "ring", level: "sketch", pick: "tool:circle", open: 0 } },
  },
  {
    id: "drawCircle",
    seq: "circle",
    world: { kind: "circle" },
    name: "Draw a circle",
    title: "Draw a circle",
    say: "Click the centre, then click for the size. Or type the diameter.",
    done: ["circle.drawn"],
    when: (f) => f.tool === "circle" && f.circles === 0 && f.sketching, // (with no sketch open, the view looking along a plane, the tool has nowhere to draw: the step asked for clicks that do nothing; `notice.ts` says what is missing, `in_3045`)
    demo: { track: [[0, 60, 90], [0.2, 100, 66], [0.3, 100, 66], [0.65, 140, 66], [1, 140, 66]], hold: [{ from: 0.25, to: 0.33, button: "left" }, { from: 0.68, to: 0.76, button: "left" }], scene: { kind: "circle" } },
  },
  {
    id: "dropTool",
    seq: "circle",
    world: { kind: "rightclick", drop: "circle" },
    name: "Put the tool away",
    title: "Put the tool away",
    say: "Right-click an empty spot.",
    done: ["tool.dropped"],
    when: (f) => f.tool === "circle" && f.circles >= 1 && f.faceCircles === 0 && steps(f, "extrude") === 0,
    demo: { track: [[0, 100, 66], [0.4, 36, 108], [1, 36, 108]], hold: [{ from: 0.5, to: 0.62, button: "right" }], scene: { kind: "circle" } }, // (the pointer leaves the circle for an empty corner, and the right button is pressed there)
  },
  {
    id: "view3d",
    act: "orbit",
    seq: "solid",
    name: "Look at it in 3D",
    title: "Turn the view into 3D",
    say: "Click and drag the view.",
    done: ["view.free", "view.orbit", "region.picked", "extrude.made"],
    when: (f) => f.circles >= 1 && f.faceCircles === 0 && f.straight && steps(f, "extrude") === 0 && !f.pending && !f.sketching, // (not in the open sketch: the view stays flat there whatever is dragged, so the step asked for what could not be done; Exit sketch is offered then, `in_3029`)
    world: { kind: "orbit" },
    demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "cube", move: "orbit" } },
  },
  {
    id: "region",
    seq: "solid",
    world: { kind: "click" },
    name: "Pick the inside of a sketch",
    title: "Pick the circle",
    say: "Click inside the circle.",
    done: ["region.picked", "extrude.made"],
    when: (f) => f.circles >= 1 && f.faceCircles === 0 && !f.region && !f.arrow && steps(f, "extrude") === 0 && !f.pending,
    target: [{ region: true }],
    demo: { track: [[0, 60, 100], [0.4, 120, 66], [1, 120, 66]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "circle", fill: true } },
  },
  {
    id: "extrude",
    seq: "solid",
    world: { kind: "pull" },
    name: "Extrude",
    title: "Pull it into a solid",
    say: "Drag the arrow.",
    done: ["extrude.pulled", "extrude.made"],
    when: (f) => f.arrow && steps(f, "extrude") === 0 && !f.pending,
    target: [{ arrow: true }],
    demo: { track: [[0, 150, 100], [0.2, 150, 100], [0.7, 150, 42], [1, 150, 42]], hold: [{ from: 0.2, to: 0.7, button: "left" }], scene: { kind: "pull", what: "extrude" } },
  },
  {
    id: "apply",
    seq: "solid",
    world: { kind: "rightclick", free: true },
    name: "Apply the extrusion",
    title: "Apply it",
    say: "Right-click an empty spot.",
    done: ["op.applied", "kept:pull"], // (a dragged pull has made its step before it is applied, so the apply adds none: `kept:pull` says it stayed)
    when: (f) => f.pending && steps(f, "round") === 0 && steps(f, "push") === 0 && steps(f, "extrude") <= 1 && f.pick.edges === 0,
    demo: { track: [[0, 150, 60], [0.4, 40, 100], [1, 40, 100]], hold: [{ from: 0.5, to: 0.6, button: "right" }], scene: { kind: "circle", fill: true } },
  },
  {
    id: "history",
    seq: "history",
    world: { kind: "click" },
    name: "Open the history",
    title: "Open the history",
    say: "Click the History icon.",
    done: ["history.open"],
    when: (f) => steps(f, "extrude") >= 1 && !f.pending && !f.sketching && !f.history && f.bodies >= 1 && f.panel === null,
    target: [{ dom: ['[data-guide-part="history"]'] }],
    demo: { track: [[0, 120, 100], [0.4, 26, 24], [1, 26, 24]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "history" } },
  },
  {
    id: "bodiesTab",
    seq: "history",
    world: { kind: "click" },
    name: "Open the bodies",
    title: "Show the bodies",
    say: "Click Bodies.",
    done: ["bodies.open"],
    when: (f) => (f.panel === "history" || f.panel === "sketches") && steps(f, "extrude") >= 1 && !f.sketching && f.hiddenBodies === 0 && !f.pass.sketchPutAway,
    target: [{ dom: ['[data-guide-part="tab:bodies"]'] }],
    demo: { track: [[0, 120, 100], [0.4, 214, 30], [1, 214, 30]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "tabs", tab: "Bodies" } },
  },
  {
    id: "bodyHide",
    seq: "history",
    world: { kind: "click" },
    name: "Hide the body",
    title: "Hide the body",
    say: "Click the eye on the body's row.",
    done: ["body.hidden"],
    when: (f) => f.panel === "bodies" && steps(f, "extrude") >= 1 && !f.sketching && f.hiddenBodies === 0 && !f.pass.sketchPutAway,
    target: [{ dom: ['[data-guide-part="bodyEye"]'] }],
    demo: { track: [[0, 80, 100], [0.4, 150, 71], [1, 150, 71]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "sketchRow", what: "eye", body: true } },
  },
  {
    id: "sketchesTab",
    seq: "history",
    world: { kind: "click" },
    name: "Open the sketches",
    title: "Show the sketches",
    say: "Click Sketches.",
    done: ["sketches.open"],
    when: (f) => (f.panel === "history" || f.panel === "bodies") && steps(f, "extrude") >= 1 && (f.hiddenBodies > 0 ? !f.pass.sketchPutAway : f.shown), // (the body hidden, to look at its sketch; or a sketch left shown, to put it away)
    target: [{ dom: ['[data-guide-part="tab:sketches"]'] }],
    demo: { track: [[0, 120, 100], [0.4, 150, 30], [1, 150, 30]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "tabs", tab: "Sketches" } },
  },
  {
    id: "sketchShow",
    seq: "history",
    world: { kind: "click" },
    name: "Show a sketch",
    title: "Show the sketch",
    say: "Click the eye on its row.",
    done: ["sketch.shown"],
    when: (f) => f.panel === "sketches" && !f.sketching && !f.shown && f.hiddenBodies > 0 && !f.pass.sketchPutAway && steps(f, "extrude") >= 1,
    target: [{ dom: ['[data-guide-part="sketchEye"]'] }],
    demo: { track: [[0, 80, 100], [0.4, 150, 71], [1, 150, 71]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "sketchRow", what: "eye" } },
  },
  {
    id: "sketchHide",
    seq: "history",
    world: { kind: "click" },
    name: "Put the sketch away",
    title: "Put the sketch away",
    say: "Click the eye again.",
    done: ["sketch.hidden"],
    when: (f) => f.shown && !f.sketching && (f.hiddenBodies > 0 || f.pass.sketchPutAway) && steps(f, "extrude") >= 1,
    target: [{ dom: ['[data-guide-part="sketchEye"]'] }],
    demo: { track: [[0, 80, 100], [0.4, 150, 71], [1, 150, 71]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "sketchRow", what: "eye" } },
  },
  {
    id: "bodiesTabAgain",
    seq: "history",
    world: { kind: "click" },
    name: "Open the bodies",
    title: "Show the bodies",
    say: "Click Bodies.",
    done: ["bodies.open"],
    when: (f) => (f.panel === "history" || f.panel === "sketches") && steps(f, "extrude") >= 1 && !f.sketching && f.hiddenBodies > 0 && f.pass.sketchPutAway && !f.shown,
    target: [{ dom: ['[data-guide-part="tab:bodies"]'] }],
    demo: { track: [[0, 120, 100], [0.4, 214, 30], [1, 214, 30]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "tabs", tab: "Bodies" } },
  },
  {
    id: "bodyShow",
    seq: "history",
    world: { kind: "click" },
    name: "Show the body",
    title: "Show the body",
    say: "Click the eye again.",
    done: ["body.shown"],
    when: (f) => f.panel === "bodies" && steps(f, "extrude") >= 1 && !f.sketching && f.hiddenBodies > 0 && f.pass.sketchPutAway,
    target: [{ dom: ['[data-guide-part="bodyEye"]'] }],
    demo: { track: [[0, 80, 100], [0.4, 150, 71], [1, 150, 71]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "sketchRow", what: "eye", body: true, off: true } },
  },
  {
    id: "sketchesTabAgain",
    seq: "history",
    world: { kind: "click" },
    name: "Open the sketches",
    title: "Show the sketches",
    say: "Click Sketches.",
    done: ["sketches.open"],
    when: (f) => (f.panel === "history" || f.panel === "bodies") && steps(f, "extrude") >= 1 && f.hiddenBodies === 0 && f.pass.bodyShownAgain,
    target: [{ dom: ['[data-guide-part="tab:sketches"]'] }],
    demo: { track: [[0, 120, 100], [0.4, 150, 30], [1, 150, 30]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "tabs", tab: "Sketches" } },
  },
  {
    id: "sketchEdit",
    seq: "history",
    world: { kind: "click" },
    name: "Edit the sketch",
    title: "Edit your sketch",
    say: "Click the pencil on its row.",
    done: ["sketch.edit"],
    when: (f) => f.panel === "sketches" && !f.sketching && !f.shown && f.hiddenBodies === 0 && f.pass.bodyShownAgain && steps(f, "extrude") >= 1,
    target: [{ dom: ['[data-guide-part="sketchEdit"]'] }],
    demo: { track: [[0, 80, 100], [0.4, 174, 71], [1, 174, 71]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "sketchRow" } },
  },
  {
    id: "historyClose",
    seq: "history",
    once: true,
    world: { kind: "click" },
    name: "Close the history",
    title: "Close the history",
    say: "Click the History icon again.",
    done: ["history.closed"],
    when: (f) => f.editing && f.sketching && f.panel !== null && steps(f, "extrude") >= 1, // (the list stays open over the sketch, and takes a good part of a phone's screen)
    target: [{ dom: ['[data-guide-part="history"]'] }],
    demo: { track: [[0, 120, 100], [0.4, 26, 24], [1, 26, 24]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "history" } },
  },
  {
    id: "view3dEdit",
    act: "orbit",
    seq: "history",
    name: "Look at it in 3D",
    title: "Turn the view into 3D",
    say: "Click and drag the view.",
    done: ["edit.free"],
    when: (f) => f.editing && f.sketching && f.straight && f.offsets === 0,
    world: { kind: "orbit" },
    demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "cube", move: "orbit" } },
  },
  {
    id: "cutOn",
    seq: "history",
    once: true,
    name: "Cut view",
    title: "Cut the view",
    say: "Click Cross section.",
    done: ["cut.on"],
    when: (f) => f.editing && f.sketching && !f.straight && !f.cut && f.offsets === 0 && !f.arrow, // (not while the offset arrow is open: its own step is, `in_3068`)
    target: [{ dom: ['[data-guide-part="cut"]'] }],
    world: { kind: "click" },
    demo: { track: [[0, 60, 40], [0.45, 120, 100], [1, 120, 100]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "bar", button: "cut", on: false } },
  },
  {
    id: "offsetPlane",
    seq: "history",
    world: { kind: "click" },
    name: "Offset the plane",
    title: "Set a plane at a distance",
    say: "Click Offset plane.",
    done: ["plane.offset"],
    stay: true, // (the bar's button gives way to the check mark while the distance is set)
    when: (f) => f.editing && f.sketching && !f.straight && f.offsets === 0 && !f.arrow,
    target: [{ dom: ['[data-guide-part="offsetPlane"]'] }],
    demo: { track: [[0, 60, 40], [0.45, 78, 108], [1, 78, 108]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "bar", button: "offset", on: false } },
  },
  {
    id: "offsetSet",
    seq: "history",
    world: { kind: "pull" },
    name: "Set the distance",
    title: "Set the distance",
    say: "Drag the arrow, then click an empty spot.",
    done: ["plane.offset"],
    when: (f) => f.editing && f.sketching && f.arrow && (!f.pending || f.dragging), // (also once the plane is counted while its distance is still open: the next steps wait for the arrow to be done with, `in_3085`; once it has been pulled and let go, `offsetApply` asks for the button, `in_3120`)
    target: [{ arrow: true }],
    demo: { track: [[0, 120, 100], [0.2, 120, 100], [0.7, 120, 50], [1, 120, 50]], hold: [{ from: 0.2, to: 0.7, button: "left" }], scene: { kind: "bar", button: "offset", on: true } },
  },
  {
    id: "offsetApply",
    seq: "history",
    world: { kind: "click", free: true },
    name: "Apply it",
    title: "Apply it",
    say: "Click an empty spot.",
    done: ["plane.offset"],
    when: (f) => f.editing && f.sketching && f.arrow && f.pending && !f.dragging,
    demo: { track: [[0, 150, 60], [0.4, 40, 100], [1, 40, 100]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "circle", fill: true } },
  },
  {
    id: "cutOff",
    seq: "history",
    once: true,
    name: "Cut view off",
    title: "Put the cut view away",
    say: "Click Cross section again.",
    done: ["cut.off"],
    when: (f) => f.editing && f.sketching && f.cut && f.offsets >= 1 && !f.arrow, // (after the plane is set, `in_3154`)
    target: [{ dom: ['[data-guide-part="cut"]'] }],
    world: { kind: "click" },
    demo: { track: [[0, 60, 40], [0.45, 46, 108], [1, 46, 108]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "bar", button: "cut", on: true } },
  },
  {
    id: "view3dAgain",
    act: "orbit",
    seq: "history",
    once: true,
    name: "Look at it in 3D again",
    title: "Turn the view round again",
    say: "Click and drag the view.",
    done: ["edit.free"],
    when: (f) => f.editing && f.sketching && f.straight && f.offsets >= 1 && !f.arrow,
    world: { kind: "orbit" },
    demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "cube", move: "orbit" } },
  },
  {
    id: "orthoBack",
    seq: "history",
    name: "Back to the plane",
    title: "Look straight at the plane",
    say: "Click Normal to.",
    done: ["edit.flat"],
    when: (f) => f.editing && f.sketching && !f.straight && f.offsets >= 1 && !f.arrow, // (once: the plane looked at straight is not asked for again after the turn back; not while the offset arrow is open, `in_3085`)
    once: true,
    target: [{ dom: ['[data-guide-part="normalTo"]'] }],
    world: { kind: "click" },
    demo: { track: [[0, 60, 40], [0.45, 120, 100], [1, 120, 100]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "bar", button: "normalTo", on: false } },
  },
  {
    id: "sketchExit",
    seq: "history",
    world: { kind: "click" },
    name: "Leave the sketch",
    title: "Leave the sketch",
    say: "Click Exit sketch at the bottom.",
    done: ["sketch.left"],
    when: (f) => f.editing && f.sketching && f.straight && f.offsets >= 1 && !f.arrow,
    target: [{ dom: ['[data-guide-part="exitSketch"]'] }],
    demo: { track: [[0, 60, 40], [0.45, 120, 100], [1, 120, 100]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "exit" } },
  },
  {
    id: "sidePick",
    seq: "side",
    name: "Pick the side of the cylinder",
    title: "Pick the side",
    say: "Click the curved side.",
    done: ["face.picked", "face.pulled"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && f.facePlanes === 0 && f.pick.side === 0 && !f.sketching && !(f.arrow && f.pick.flat === 0) && !f.pending, // (a flat face picked is not the side: the lesson asks for the side again, `in_3033`; not while the side is being pulled: its pick is not counted for a moment then, and the step fell back to "pick the side" in a loop, `in_2989`)
    target: [{ face: "side" }],
    world: { kind: "click" },
    demo: { track: [[0, 80, 100], [0.4, 128, 70], [1, 128, 70]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "pull", what: "side" } },
  },
  {
    id: "diameter",
    seq: "side",
    name: "Change the diameter",
    title: "Change the diameter",
    say: "Drag the arrow.",
    done: ["face.pulled"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && f.facePlanes === 0 && (f.pick.side >= 1 || (f.arrow && !f.pending && f.pick.flat === 0)) && !f.sketching, // (the arrow of a flat face changes a height, not a diameter, `in_3033`; once the pull is open it is the next step's)
    stay: true, // (it stands while the arrow is dragged, whatever is counted as picked then)
    target: [{ arrow: true }],
    world: { kind: "pull" },
    demo: { track: [[0, 130, 100], [0.2, 150, 66], [0.3, 150, 66], [0.75, 178, 66], [1, 178, 66]], hold: [{ from: 0.1, to: 0.18, button: "left" }, { from: 0.3, to: 0.75, button: "left" }], scene: { kind: "pull", what: "diameter" } },
  },
  {
    id: "diameterApply",
    seq: "side",
    world: { kind: "rightclick", free: true },
    name: "Keep the new diameter",
    title: "Apply it",
    say: "Right-click an empty spot.",
    done: ["face.pulled"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && f.facePlanes === 0 && f.pending && !f.flatPull && !f.sketching, // (a wall pulled stays open until it is kept: a click elsewhere takes it back, so the lesson says how to keep it, `in_3061`)
    stay: true,
    demo: { track: [[0, 150, 60], [0.4, 40, 100], [1, 40, 100]], hold: [{ from: 0.5, to: 0.6, button: "right" }], scene: { kind: "circle", fill: true } },
  },
  {
    id: "rimPick",
    seq: "edge",
    name: "Pick the top edge",
    title: "Pick the top edge",
    say: "Click the circle round the top.",
    done: ["edge.picked", "rim.rounded"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && steps(f, "round") === 0 && f.facePlanes === 0 && f.pick.edges === 0 && !f.sketching, // (a square edge to start from: once the body has a round, the next step asks for the round itself)
    target: [{ rim: true }],
    world: { kind: "click" },
    demo: { track: [[0, 150, 40], [0.1, 150, 40], [0.45, 120, 60], [1, 120, 60]], hold: [{ from: 0.4, to: 0.5, button: "left" }], scene: { kind: "rim", way: "pick" } },
  },
  {
    id: "roundPick",
    seq: "edge",
    name: "Pick the rounded edge",
    title: "Pick the round",
    say: "Click the rounded edge itself, to change it.",
    done: ["edge.picked", "face.picked", "rim.rounded"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && steps(f, "round") >= 1 && f.facePlanes === 0 && f.pick.edges === 0 && f.pick.faces === 0 && !f.sketching,
    target: [{ round: true }],
    world: { kind: "click" },
    demo: { track: [[0, 150, 40], [0.1, 150, 40], [0.45, 130, 52], [1, 130, 52]], hold: [{ from: 0.4, to: 0.5, button: "left" }], scene: { kind: "rim", way: "pick" } },
  },
  {
    id: "rim",
    seq: "edge",
    name: "Round or chamfer the edge",
    title: "Round or chamfer",
    say: "Drag the arrow out to round, or in to chamfer.",
    done: ["rim.fillet", "rim.chamfer"],
    when: (f) => f.bodies >= 1 && (f.pick.edges >= 1 || (f.pick.faces >= 1 && steps(f, "round") >= 1)) && steps(f, "extrude") >= 1 && !f.sketching && !f.rim.fillet && !f.rim.chamfer,
    stay: true,
    target: [{ arrow: true }],
    world: { kind: "pull" },
    demo: { track: [[0, 150, 40], [0.1, 150, 40], [0.9, 170, 30], [1, 170, 30]], hold: [{ from: 0.1, to: 0.9, button: "left" }], scene: { kind: "rim", way: "out" } },
  },
  {
    id: "rimIn",
    seq: "edge",
    name: "Chamfer the edge",
    title: "Chamfer the edge",
    say: "Now drag the arrow in, past the edge, to chamfer.",
    done: ["rim.chamfer"],
    when: (f) => f.bodies >= 1 && (f.pick.edges >= 1 || (f.pick.faces >= 1 && steps(f, "round") >= 1)) && steps(f, "extrude") >= 1 && !f.sketching && f.rim.fillet && !f.rim.chamfer,
    stay: true,
    target: [{ arrow: true }],
    world: { kind: "pull", way: "in" },
    demo: { track: [[0, 150, 40], [0.1, 150, 40], [0.9, 120, 60], [1, 120, 60]], hold: [{ from: 0.1, to: 0.9, button: "left" }], scene: { kind: "rim", way: "in" } },
  },
  {
    id: "rimOut",
    seq: "edge",
    name: "Round the edge",
    title: "Round the edge",
    say: "Now drag the arrow out to round.",
    done: ["rim.fillet"],
    when: (f) => f.bodies >= 1 && (f.pick.edges >= 1 || (f.pick.faces >= 1 && steps(f, "round") >= 1)) && steps(f, "extrude") >= 1 && !f.sketching && f.rim.chamfer && !f.rim.fillet,
    stay: true,
    target: [{ arrow: true }],
    world: { kind: "pull" },
    demo: { track: [[0, 150, 40], [0.1, 150, 40], [0.9, 170, 30], [1, 170, 30]], hold: [{ from: 0.1, to: 0.9, button: "left" }], scene: { kind: "rim", way: "out" } },
  },
  {
    id: "movePick",
    seq: "move",
    world: { kind: "dblclick" },
    name: "Pick the whole body",
    title: "Pick the body",
    say: "Double-click the side to pick the whole body.",
    done: ["body.picked", "body.moved"],
    when: (f) => f.bodies >= 1 && f.mover === "none",
    target: [{ face: "side" }],
    demo: { track: [[0, 60, 40], [0.35, 112, 84], [1, 112, 84]], hold: [{ from: 0.4, to: 0.46, button: "left" }, { from: 0.54, to: 0.6, button: "left" }], scene: { kind: "pickBody" } },
  },
  {
    id: "moveBack",
    seq: "move",
    world: { kind: "keys", keys: ["M"] },
    name: "Bring the move arrows back",
    title: "Back to the move arrows",
    say: "Press M for the move arrows.",
    done: ["body.moved"],
    when: (f) => f.bodies >= 1 && f.mover === "rotate",
    demo: { track: still(120, 66), scene: { kind: "keys", keys: ["M"] } },
  },
  {
    id: "move",
    seq: "move",
    world: { kind: "pull" },
    name: "Move a body",
    title: "Move the body",
    say: "Drag an arrow.",
    done: ["body.moved"],
    when: (f) => f.bodies >= 1 && f.mover === "move",
    target: [{ mover: "arrows" }],
    demo: { track: [[0, 120, 66], [0.1, 120, 66], [0.4, 170, 66], [0.55, 150, 100], [1, 150, 100]], hold: [{ from: 0.1, to: 0.4, button: "left" }, { from: 0.65, to: 0.95, button: "left" }], scene: { kind: "mover", what: "one" } },
  },
  {
    id: "turnPick",
    seq: "turn",
    world: { kind: "dblclick" },
    name: "Pick the whole body",
    title: "Pick the body",
    say: "Double-click the side to pick the whole body.",
    done: ["body.picked", "body.turned"],
    when: (f) => f.bodies >= 1 && f.mover === "none",
    target: [{ face: "side" }],
    demo: { track: [[0, 60, 40], [0.35, 112, 84], [1, 112, 84]], hold: [{ from: 0.4, to: 0.46, button: "left" }, { from: 0.54, to: 0.6, button: "left" }], scene: { kind: "pickBody" } },
  },
  {
    id: "turnMode",
    seq: "turn",
    world: { kind: "click" },
    name: "Switch to rotate",
    title: "Switch to rotate",
    say: "Click the icon on the orb.",
    done: ["body.turned"],
    when: (f) => f.bodies >= 1 && f.mover === "move",
    target: [{ dom: ['[data-guide-part="modeSwitch"]'] }],
    demo: { track: [[0, 60, 40], [0.4, 110, 66], [1, 110, 66]], hold: [{ from: 0.5, to: 0.58, button: "left" }], scene: { kind: "orbIcon" } },
  },
  {
    id: "turn",
    seq: "turn",
    world: { kind: "pull" },
    name: "Rotate a body",
    title: "Rotate the body",
    say: "Drag a curved arrow.",
    done: ["body.turned"],
    when: (f) => f.bodies >= 1 && f.mover === "rotate",
    target: [{ mover: "turns" }],
    demo: { track: [[0, 150, 40], [0.15, 150, 40], [0.8, 190, 80], [1, 190, 80]], hold: [{ from: 0.15, to: 0.8, button: "left" }], scene: { kind: "mover", what: "turn" } },
  },
  {
    id: "facePick",
    seq: "sideSketch",
    name: "Pick the top of the cylinder",
    title: "Pick the top",
    say: "Click the flat circle on top.",
    done: ["face.flat", "face.sketch"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && f.facePlanes === 0 && f.pick.flat === 0 && !f.sketching && !f.ring.open && f.tool === null, // (a cone, a fillet or the whole body picked is not a flat face to sketch on: the pencil did nothing and "Put this away first" came back in a loop, `in_3033`)
    target: [{ face: "top" }],
    world: { kind: "click" },
    demo: { track: [[0, 80, 100], [0.4, 120, 46], [1, 120, 46]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "pull", what: "top" } },
  },
  {
    id: "faceRing",
    seq: "sideSketch",
    name: "Open the circle menu on the top",
    title: "Open the circle menu",
    say: "Right-click an empty spot.",
    done: ["face.ring", "face.pencil", "face.sketch"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && f.facePlanes === 0 && f.pick.flat >= 1 && !f.ring.open && f.tool === null && !f.sketching,
    world: { kind: "ring" },
    demo: { track: still(120, 66), hold: [{ from: 0.15, to: 0.3, button: "right" }], scene: { kind: "ring", level: "root", open: 0.3 } },
  },
  {
    id: "facePencil",
    seq: "sideSketch",
    name: "Open Sketch on the top",
    title: "Open Sketch",
    say: "Click the pencil.",
    done: ["face.pencil", "face.sketch"],
    when: (f) => f.pick.flat >= 1 && f.facePlanes === 0 && !f.sketching && f.ring.open && f.ring.level === "root",
    target: [{ ringItem: "sketch" }],
    world: { kind: "click" },
    demo: { track: [[0, 120, 66], [0.12, 120, 66], [0.6, 120, 22], [1, 120, 22]], hold: [{ from: 0.1, to: 0.2, button: "right" }, { from: 0.72, to: 0.8, button: "left" }], scene: { kind: "ring", level: "root", pick: "sketch", open: 0.2 } },
  },
  {
    id: "faceReopen",
    seq: "sideSketch",
    name: "Open the circle menu again",
    title: "Open the circle menu",
    say: "Right-click, then the pencil, then Circle.",
    done: ["ring.open", "face.circle"],
    when: (f) => (f.facePlanes >= 1 || f.faceSketching) && f.faceCircles === 0 && f.sketching && !f.ring.open && f.tool === null,
    world: { kind: "ring", picks: ["sketch", "tool:circle"] },
    demo: { track: still(120, 66), hold: [{ from: 0.15, to: 0.3, button: "right" }], scene: { kind: "ring", level: "root", open: 0.3 } },
  },
  {
    id: "facePencil2",
    seq: "sideSketch",
    name: "Open Sketch again",
    title: "Open Sketch",
    say: "Click the pencil, then Circle.",
    done: ["ring.sketch", "face.circle"],
    when: (f) => (f.facePlanes >= 1 || f.faceSketching) && f.faceCircles === 0 && f.sketching && f.ring.open && f.ring.level === "root" && f.tool === null,
    target: [{ ringItem: "sketch" }],
    world: { kind: "click" },
    demo: { track: [[0, 120, 66], [0.12, 120, 66], [0.6, 120, 22], [1, 120, 22]], hold: [{ from: 0.1, to: 0.2, button: "right" }, { from: 0.72, to: 0.8, button: "left" }], scene: { kind: "ring", level: "root", pick: "sketch", open: 0.2 } },
  },
  {
    id: "faceTool",
    seq: "sideSketch",
    name: "Pick Circle on the top",
    title: "Pick Circle",
    say: "Click the circle.",
    done: ["face.tool", "face.circle"],
    when: (f) => (f.facePlanes >= 1 || f.faceSketching) && f.faceCircles === 0 && f.ring.open && f.ring.level === "sketch" && f.tool === null,
    target: [{ ringItem: "tool:circle" }],
    world: { kind: "click" },
    demo: { track: [[0, 120, 22], [0.5, 150, 40], [1, 150, 40]], hold: [{ from: 0.65, to: 0.75, button: "left" }], scene: { kind: "ring", level: "sketch", pick: "tool:circle", open: 0 } },
  },
  {
    id: "faceCircle",
    seq: "sideSketch",
    name: "Draw on the top",
    title: "Draw a circle on the top",
    say: "Click the middle of the top, then click for the size.",
    done: ["face.circle"],
    when: (f) => (f.facePlanes >= 1 || f.faceSketching) && f.faceCircles === 0 && f.tool === "circle",
    world: { kind: "circle", on: "drawn" }, // (drawn from the middle of the circle on top, the amber guide lines at it: concentric, `in_3086`)
    demo: { track: [[0, 60, 90], [0.2, 120, 66], [0.3, 120, 66], [0.65, 148, 66], [1, 148, 66]], hold: [{ from: 0.25, to: 0.33, button: "left" }, { from: 0.68, to: 0.76, button: "left" }], scene: { kind: "circle", around: true } },
  },
  {
    id: "faceJoin",
    seq: "sideSketch",
    world: { kind: "click" },
    name: "Make it concentric",
    title: "Make it concentric",
    say: "Click the amber icon.",
    done: ["circle.joined"],
    stay: true, // (the offer stands while the circle tool is armed)
    when: (f) => f.faceCircles >= 1 && f.sketching && f.tool === "circle" && !f.joined && f.offers >= 1, // (an off-centre circle has no amber icon: the step waits for it, `in_3068`)
    target: [{ dom: ['[data-guide-part="offer"][data-guide-offer*="concentric"]', '[data-guide-part="offer"][data-guide-offer="offers:all"]'] }],
    demo: { track: [[0, 60, 100], [0.4, 118, 56], [1, 118, 56]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "pair", what: "offer" } },
  },
  {
    id: "faceDrop",
    seq: "sideSketch",
    world: { kind: "rightclick", drop: "circle" },
    name: "Put the tool away",
    title: "Put the tool away",
    say: "Right-click an empty spot.",
    done: ["tool.dropped"],
    when: (f) => f.faceCircles >= 1 && f.sketching && f.tool === "circle" && (f.joined || f.offers === 0), // (a circle off the middle has no amber icon to click: the tool is put away without it, `in_3068`)
    demo: { track: [[0, 100, 66], [0.4, 36, 108], [1, 36, 108]], hold: [{ from: 0.5, to: 0.62, button: "right" }], scene: { kind: "circle" } },
  },
  {
    id: "faceExit",
    seq: "sideSketch",
    name: "Leave the sketch on the top",
    title: "Leave the sketch",
    say: "Click Exit sketch.",
    done: ["sketch.exit", "extrude.face"],
    when: (f) => f.faceCircles >= 1 && f.sketching && f.tool === null && steps(f, "extrude") < 2, // (the "turn the view into 3D" step before it is gone: the view is locked flat in a new face sketch, whatever is dragged, so it asked for what could not be done, `in_3045`)
    target: [{ dom: ['[data-guide-part="exitSketch"]'] }],
    world: { kind: "click" },
    demo: { track: [[0, 60, 40], [0.45, 120, 100], [1, 120, 100]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "exit" } },
  },
  {
    id: "through",
    seq: "sideSketch",
    world: { kind: "pull", way: "through" }, // (the arrow is dragged back, down through the part: not out along it, which would make a part, `in_3086`)
    name: "Extrude through",
    title: "Cut it through",
    say: "Click inside the circle, then drag its arrow down through the part.",
    done: ["extrude.through"],
    when: (f) => f.faceCircles >= 1 && !f.sketching && (steps(f, "extrude") < 2 || f.pending),
    target: [{ region: true }, { arrow: true }],
    demo: { track: [[0, 120, 20], [0.2, 120, 20], [0.8, 120, 90], [1, 120, 90]], hold: [{ from: 0.2, to: 0.8, button: "left" }], scene: { kind: "pull", what: "through" } },
  },
  {
    id: "throughBack",
    seq: "sideSketch",
    world: { kind: "keys", keys: ["Ctrl", "Z"] },
    name: "Extrude through",
    title: "That added a part",
    say: "Press Ctrl + Z, then drag the arrow down.",
    done: ["extrude.through"],
    stay: true,
    when: (f) => f.faceCircles >= 1 && !f.sketching && steps(f, "extrude") >= 2 && !f.pending && !cutDown(f) && !f.dragging,
    demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Ctrl", "Z"] } },
  },
  {
    id: "undo",
    world: { kind: "keys", keys: ["Ctrl", "Z"] },
    name: "Undo",
    title: "Undo",
    say: "Press Ctrl + Z.",
    done: ["undo.used"],
    when: (f) => f.steps.length >= 1,
    after: ["sideSketch"], // (the last lesson but Redo: after the cut through the top, `in_2930`)
    demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Ctrl", "Z"] } },
  },
  {
    id: "redo",
    world: { kind: "keys", keys: ["Ctrl", "Y"] },
    name: "Redo",
    title: "Redo",
    say: "Press Ctrl + Y.",
    done: ["redo.used"],
    when: (f) => f.redoable, // (Redo greyed has nothing to teach: `notice.ts` says to undo first)
    after: ["undo", "sideSketch"], // (an Undo done early is learned, and the course stays on its lesson instead of jumping here)
    demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Ctrl", "Y"] } },
  },
];

/** the mouse's words where a trackpad's hands differ: a right click is a two-finger click, a drag of the view is a press and drag with one finger */
const trackpadWords = (t: string): string => t.replace(/Right-click/g, "Two-finger click").replace(/right-click/g, "two-finger click").replace(/Click and drag the view/g, "Press and drag the view with one finger");
/** the same lessons for a laptop's trackpad: what the hands do differs in the view (orbit, pan, zoom) and in the right click; the rest of the gestures are the same press and drag. The demonstrations have no mouse drawn. */
const TRACKPAD: readonly Lesson[] = MOUSE.map((l): Lesson => {
  const flat = (d: Demo): Demo => ({ track: d.track, scene: d.scene });
  switch (l.id) {
    case "orbit":
      return { ...l, say: "Press and drag with one finger.", world: { kind: "orbit" }, demo: flat(l.demo) };
    case "pan":
      return { ...l, say: "Hold Alt/Option and slide one finger, or press the arrow keys.", world: { kind: "pan" }, demo: flat(l.demo) };
    case "zoom":
      return { ...l, say: "Pinch two fingers.", world: { kind: "zoom" }, demo: { track: l.demo.track, scene: l.demo.scene } };
    case "ring":
    case "sketch":
      return { ...l, say: l.id === "ring" ? "Two-finger click an empty spot." : l.say, world: l.world, demo: flat(l.demo) };
    case "gameLook":
      return { ...l, say: gameSay(l.id, "trackpad", settings.input) }; // (a trackpad is often dead while a key is down, so the arrows are what is taught there, `in_2696`; the pictures are keys already)
    case "view3d":
      return { ...l, say: "Press and drag with one finger.", demo: flat(l.demo) };
    default:
      return { ...l, say: trackpadWords(l.say), title: trackpadWords(l.title), demo: flat(l.demo) }; // (a trackpad has no right button and drags the view with a press: the words of the later lessons said so too late, `in_3045`)
  }
});

// ---- a finger and a pen (`in_2847`) ----
// Both are the mouse lessons again, made like the trackpad's: the same order, the same `when` and `done` (the app's intents are the same whatever made them), the words and the picture of the hand changed where the hands differ.
// What the input really does is read from `input/touch.ts` (a finger) and `input/mouse.ts` (a pen is a mouse there: the tip is the left button, the pen's side button is the right one, and it hovers):
//  - a finger: one finger drags to turn the view, two fingers slide to pan and pinch to zoom, a tap is a click, a press and hold is the ring (the right click); while a figure is drawn a tap sets a point and the next
//    point has a drag handle, and a tap on empty space with an operation open applies it (a tool in hand is put away with the cross of the bar); the phone's Shift key beside Undo stands for the keyboard's.
//  - a pen: the tip turns the view like the left button, the side button makes the right click, there is no wheel and no middle button, so two fingers (if the screen takes touch) or Space + the tip pan and two fingers pinch.
// Game mode needs the keyboard and a held mouse (`dec_game_mode_lesson`): neither set has its section.
interface HandWords { say?: string; title?: string; world?: WorldAnim; target?: readonly Target[]; demo?: Demo; stay?: true }
const flat = (d: Demo): Demo => ({ track: d.track, scene: d.scene });
const UNDO_BUTTON: readonly Target[] = [{ dom: ['[data-guide-part="undo"]'] }];
const REDO_BUTTON: readonly Target[] = [{ dom: ['[data-guide-part="redo"]'] }];
/** the mouse lessons for a hand with no mouse: a finger's lessons say it with `touchWords` first (tap for click, the check for Enter), then `words` (by lesson id) says what the hands do differently */
function forHand(env: "touch" | "pen", words: Readonly<Record<string, HandWords>>): readonly Lesson[] {
  return MOUSE.filter((l) => !GAME_STEPS.includes(l.id) && !(env === "touch" && l.id === "zoom")).map((l): Lesson => {
    const base = env === "touch" ? { ...l, say: touchWords(l.say), title: touchWords(l.title) } : l;
    const w = words[l.id] ?? {};
    return { ...base, ...w, demo: w.demo ?? flat(l.demo) };
  });
}
/**
 * What a finger does differently (`in_2941`): a tap sets a point and a press and hold is the ring; an arrow or a point being drawn has a round pull tab by it (`ui/touchcursor.ts`) that the finger drags, so the pointer in the world
 * stands on the tab and pulls it, not on the arrow; a tool is put away with the check of the bottom bar, there is no right click to do it. The words are said in the page's own bottom line (`ui/guide.ts` `line`).
 */
const TRIPLE_TAP = "Tap the side three times, quickly, to pick the whole body.";
const TOUCH_BASE: readonly Lesson[] = forHand("touch", {
  orbit: { say: "Drag one finger on the view." },
  pan: { say: "Slide two fingers on the view." }, // (no Zoom step on a finger: a pinch is known, and a slide always zooms a little, so two steps could never both pass, `in_2962`)
  plane: { say: "Tap XYZ, then tap Z.", target: [{ dom: ['[data-guide-part="lookZ"]'] }, { dom: ['[data-guide-part="barMore"]'] }], world: { kind: "click" } }, // (the buttons wait behind XYZ: it is pointed at first, then Z, which turns the view square to the plane, `in_2970`)
  ring: { say: "Press and hold an empty spot." },
  drawCircle: { say: "Tap the centre of the circle." },
  dropTool: { say: "Tap the pulsing button at the bottom.", world: { kind: "click" }, target: [{ dom: ['[data-guide-part="barCheck"]'] }] },
  view3d: { say: "Drag one finger on the view." },
  extrude: { say: "Drag the arrow's tab.", target: [{ tab: "handle" }, { arrow: true }] },
  apply: { say: "Tap an empty spot." },
  diameterApply: { say: "Tap an empty spot." },
  view3dEdit: { say: "Drag one finger on the view." },
  view3dAgain: { say: "Drag one finger on the view." },
  offsetSet: { say: "Drag the arrow's tab, then tap an empty spot.", target: [{ tab: "handle" }, { arrow: true }] },
  offsetApply: { say: "Tap an empty spot." },
  diameter: { say: "Drag the arrow's tab.", target: [{ tab: "handle" }, { arrow: true }] },
  rim: { say: "Drag the tab out to round, or in to chamfer.", target: [{ tab: "handle" }, { arrow: true }] },
  rimIn: { say: "Now drag the tab in, past the edge, to chamfer.", target: [{ tab: "handle", in: true }, { arrow: true }] },
  rimOut: { say: "Now drag the tab out to round.", target: [{ tab: "handle" }, { arrow: true }] },
  faceRing: { say: "Press and hold an empty spot." },
  faceReopen: { say: "Press and hold, then the pencil, then Circle." },
  faceCircle: { say: "Tap the middle of the top." },
  faceDrop: { say: "Tap the pulsing button at the bottom.", world: { kind: "click" }, target: [{ dom: ['[data-guide-part="barCheck"]'] }] },
  faceOrbit: { say: "Drag one finger on the view." },
  throughBack: { say: "Tap Undo, then drag the arrow's tab down.", target: UNDO_BUTTON },
  through: { say: "Tap inside the circle, then drag the arrow's tab down through the part.", target: [{ tab: "handle" }, { region: true }, { arrow: true }] },
  undo: { say: "Tap Undo.", stay: true, target: UNDO_BUTTON, world: { kind: "click" }, demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Undo"] } } },
  redo: { say: "Tap Redo.", stay: true, target: REDO_BUTTON, world: { kind: "click" }, demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Redo"] } } },
  move: { say: "Tap an arrow, then drag its tab.", target: [{ tab: "handle" }, { mover: "arrows" }] }, // (only the arrow chosen has a tab, `in_2999`)
  moveBack: { say: "Tap the icon on the orb until the straight arrows come back.", world: { kind: "click" }, target: [{ dom: ['[data-guide-part="modeSwitch"]'] }] },
  movePick: { say: TRIPLE_TAP }, // (the first tap lifts the pull's helper, whose next tap is an apply: a double tap cannot reach the body, `in_3082`)
  turnPick: { say: TRIPLE_TAP },
  turnMode: { say: "Tap the icon on the orb." },
  turn: { say: "Drag a curved arrow's tab.", target: [{ tab: "handle" }, { mover: "turns" }] },
});
/** the circle's size is a tab to pull once the centre is tapped: a step of its own, shown when the tab is on the page */
const touchTabStep = (l: Lesson, id: string, name: string, say: string): Lesson[] => [
  { ...l, id, name, title: l.title, say, world: { kind: "pull" }, target: [{ tab: "figure" }], when: (f) => l.when(f) && f.tabs >= 1 && !f.pulled },
  // once the tab has been pulled the size is set: the pointer leaves the tab for the pulsing button that makes the circle (`in_2959`)
  { ...l, id: `${id}Made`, name, title: l.title, say: "Tap the pulsing button at the bottom.", world: { kind: "click" }, target: [{ dom: ['[data-guide-part="barCheck"]'] }], when: (f) => l.when(f) && f.tabs >= 1 && f.pulled },
];
const TOUCH: readonly Lesson[] = TOUCH_BASE.flatMap((l): Lesson[] => {
  if (l.id === "drawCircle") return [{ ...l, when: (f) => TOUCH_BASE.find((x) => x.id === "drawCircle")!.when(f) && f.tabs === 0 }, ...touchTabStep(l, "drawCircleSize", "Pull the tab for the size", "Drag the tab out for the size, then tap the pulsing button at the bottom.")];
  if (l.id === "faceCircle") return [{ ...l, when: (f) => TOUCH_BASE.find((x) => x.id === "faceCircle")!.when(f) && f.tabs === 0 }, ...touchTabStep(l, "faceCircleSize", "Pull the tab for the size", "Drag the tab out for the size, then tap the pulsing button at the bottom.")];
  // a row of the Sketches list shows its eye and pencil only when it is the chosen one (a finger has no pointer to rest on it): the row is tapped first
  if (l.id === "sketchShow" || l.id === "sketchEdit" || l.id === "bodyHide") {
    const body = l.id === "bodyHide",
      again = l.id === "sketchEdit",
      shows = TOUCH_BASE.find((x) => x.id === l.id)!.when;
    const row: Lesson = { ...l, id: body ? "bodyRow" : again ? "sketchRowAgain" : "sketchRow", name: body ? "Choose the body" : "Choose the sketch", title: body ? "Choose the body" : "Choose the sketch", say: body ? "Tap the body's row." : "Tap the sketch's row.", done: [body ? "body.row" : "sketch.row"], target: [{ dom: [body ? '[data-guide-part="bodyRow"]' : '[data-guide-part="sketchRow"]'] }], world: { kind: "click" }, when: (f) => shows(f) && (body ? f.bodyEyes : f.eyes) === 0 };
    delete (row as { once?: true }).once;
    return [row, l];
  }
  // a round left open is applied with the check of the bar before the next lesson (a tap on a body does not apply it)
  if (l.id === "movePick") {
    const apply: Lesson = { ...l, id: "roundApply", name: "Apply the round", title: "Apply the round", say: "Tap the pulsing button at the bottom.", done: ["op.applied", "kept:fillet", "kept:chamfer"], target: [{ dom: ['[data-guide-part="barCheck"]'] }, { dom: ['[data-guide-part="apply"]'] }], world: { kind: "click" }, when: (f) => f.bodies >= 1 && f.mover === "none" && f.tabs >= 1 && (f.rim.fillet || f.rim.chamfer) };
    return [apply, l];
  }
  return [l];
});
const PEN: readonly Lesson[] = forHand("pen", {
  orbit: { say: "Drag the pen on the view." },
  pan: { say: "Slide two fingers, or hold Alt + Shift and drag the pen." }, // (Space held is game mode, not a pan: the pen's drag with Space turned the view, `in_3045`)
  zoom: { say: "Pinch two fingers." },
  ring: { say: "Hold the side button and tap an empty spot." }, // (a pen pressed and held does not open the ring: only the side button does, `in_3068`)
  dropTool: { say: "Side-button tap an empty spot." },
  offsetApply: { say: "Tap an empty spot." },
  apply: { say: "Side-button tap an empty spot." },
  diameterApply: { say: "Side-button tap an empty spot." },
  circle2: { say: "Side-button tap, pick the pencil, then Circle. Tap the first circle's centre, then tap for the size." },
  dropTool2: { say: "Side-button tap an empty spot." },
  faceDrop: { say: "Side-button tap an empty spot." },
  view3dAgain: { say: "Drag the pen on the view." },
  faceRing: { say: "Side-button tap an empty spot." },
  faceReopen: { say: "Side-button tap, then the pencil, then Circle." },
  undo: { say: "Tap Undo.", stay: true, target: UNDO_BUTTON, world: { kind: "click" }, demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Undo"] } } },
  throughBack: { say: "Tap Undo, then drag the arrow down.", target: UNDO_BUTTON, world: { kind: "click" } },
  redo: { say: "Tap Redo.", stay: true, target: REDO_BUTTON, world: { kind: "click" }, demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Redo"] } } },
  view3d: { say: "Drag the pen on the view." },
  view3dEdit: { say: "Drag the pen on the view." },
  view3dBack: { say: "Drag the pen on the view." },
});

/**
 * A step as the person has the app (`dec_controls_one_list`, `said.ts`): the settings (the middle button, the wheel, the scrolling, the keys, the length units) and the hand. A view gesture is made whole from the
 * list of controls; in every other step the keys, the right click and the lengths it writes are said and drawn as they are now. The steps of game mode are said by how Space is set (held or switched) and by the
 * flying keys as they are set (`gameAsSet`). Ask again each picture.
 */
export function lessonAsSet<T extends Pick<Lesson, "id" | "say" | "demo" | "act" | "mm" | "shows"> & { world?: WorldAnim }>(l: T, env: Env, input: { middleButton: "pan" | "orbit"; wheelReversed: boolean; scrollMode?: ControlSettings["scrollMode"] } & Partial<GameInput>): T {
  if (GAME_STEPS.includes(l.id) && input.spaceFly && input.keys) return gameAsSet(l, env, { spaceFly: input.spaceFly, keys: input.keys, ...(input.flown ? { flown: input.flown } : {}), ...(input.arrowed ? { arrowed: input.arrowed } : {}) }); // (game mode's steps, for a mouse and a trackpad alike: Space held or switched, and the keys as they are set, `dec_game_mode_lesson`)
  const s: ControlSettings = { middleButton: input.middleButton, wheelReversed: input.wheelReversed, scrollMode: input.scrollMode ?? "auto", keys: input.keys ?? settings.input.keys };
  if (l.act) return gestureAsSet(l, l.act, env, s);
  const caps = l.demo.scene.kind === "keys" ? l.demo.scene.keys : null;
  return {
    ...l,
    say: saidText(l.say, env, s, l),
    demo: { ...l.demo, ...(caps ? { scene: { ...l.demo.scene, keys: saidCaps(caps, s, l) } as Scene } : {}), ...(env === "mouse" ? {} : { noMouse: true as const }) },
    ...(l.world?.keys ? { world: { ...l.world, keys: saidCaps(l.world.keys, s, l) } } : {}),
  };
}
export const lessonsFor = (env: Env): readonly Lesson[] => (env === "mouse" ? MOUSE : env === "trackpad" ? TRACKPAD : env === "touch" ? TOUCH : PEN);

/** Sequences (`dec_learn_guide`): steps that go in order until a success state. Which step is shown is read from the state of the program each picture (the first step whose `when` holds), so a sequence that was broken off (a tool put away, a menu closed) begins again from the step the state calls for. A sequence is learned when its success action happens. */
export interface Sequence { id: string; name: string; steps: readonly Lesson[]; done: readonly ActionId[]; after: readonly string[]; /** the page cannot be gone on from: the model is made again and this is said (`mini/kit.ts`) */ astray?: { when: (f: Facts) => boolean; say: string }; satisfied?: (f: Facts) => boolean; /** a mini lesson: what shows the part was done the wrong way, and what is said as its model is made again */ wrong?: { action: ActionId; say: string } }
const SEQ_META: Record<string, { name: string; done: readonly ActionId[]; after?: readonly string[]; satisfied?: (f: Facts) => boolean }> = {
  game: { name: "Game mode", done: ["game.flown"] },
  circle: { name: "Draw a circle", done: ["tool.dropped"] },
  solid: { name: "Make it a solid", done: ["op.applied", "kept:pull"], satisfied: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && !f.pending }, // (a solid already stands, from Redo or a file: nothing to make, and the lessons after it were held back by it, `in_3045`)
  history: { name: "The history and its sketches", done: ["sketch.left"], after: ["solid"] },
  side: { name: "Change the diameter", done: ["face.pulled"], after: ["history"] },
  edge: { name: "Round or chamfer the edge", done: ["rim.both"], after: ["side"] }, // (not `rim.rounded`: the first pull already makes the step, and both ways are asked for)
  move: { name: "Move the body", done: ["body.moved"], after: ["edge"] },
  turn: { name: "Rotate the body", done: ["body.turned"], after: ["move"] },
  sideSketch: { name: "Sketch on the top", done: ["extrude.through"], after: ["turn"] },
};
/** the sequences of a list of lessons, in the order of teaching */
function sequencesOf(lessons: readonly Lesson[]): Sequence[] {
  const out: Sequence[] = [];
  for (const l of lessons) {
    const id = l.seq ?? l.id,
      at = out.find((q) => q.id === id);
    if (at) { (at.steps as Lesson[]).push(l); continue; }
    const m = SEQ_META[id];
    out.push(m ? { id, name: m.name, steps: [l], done: m.done, after: m.after ?? [], ...(m.satisfied ? { satisfied: m.satisfied } : {}) } : { id, name: l.name, steps: [l], done: l.done, after: l.after ?? [], ...(l.satisfied ? { satisfied: l.satisfied } : {}) });
  }
  return out;
}
/**
 * The way out of a sketch, offered whenever a sketch is open and no step of the course fits what is on the page, however the sketch was entered (the ring, the history's pencil, a face) and whatever was done in it
 * (`in_2849`, `in_2850`: the person was left in an open sketch with nothing pointing at Exit sketch). It is not part of the order of teaching: `learn.ts` takes it only when `pick` finds nothing.
 */
export const LEAVE: Lesson = {
  id: "leaveSketch", name: "Leave the sketch", title: "Leave the sketch", say: "Click Exit sketch at the bottom.", done: ["sketch.exit"], when: (f) => f.sketching,
  target: [{ dom: ['[data-guide-part="exitSketch"]'] }], world: { kind: "click" }, demo: { track: [[0, 60, 40], [0.45, 120, 100], [1, 120, 100]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "exit" } },
};
/** the way out as a hand without a mouse has it: no mouse in the picture, a tap for a click (`in_3068`) */
export const leaveFor = (env: Env): Lesson => (env === "mouse" ? LEAVE : { ...LEAVE, ...(env === "touch" ? { say: touchWords(LEAVE.say) } : {}), demo: flat(LEAVE.demo) });
export const LEAVE_SEQ: Sequence = { id: "leaveSketch", name: "Leave the sketch", steps: [LEAVE], done: ["sketch.exit"], after: [] };
/** said when a sequence is broken off in a way no step fits (another tool is armed, a ring is open): the way back */
export const BACKOUT: Lesson = { id: "backout", name: "Back out", title: "Put this away first", say: "Press Esc to put the tool or menu away; the lesson then continues.", done: [], when: () => false, world: { kind: "keys", keys: ["Esc"] }, demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Esc"] } } };

export const sequencesFor = (env: Env): Sequence[] => sequencesOf(lessonsFor(env));
