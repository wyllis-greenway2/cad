// The lessons (`dec_learn_guide`): data, in the order a new person meets them. A lesson says what to try (`say`), when it makes sense (`when`, read from the facts of `facts.ts`), what finishes it (`done`: any one of these actions; an action
// that shows the person already knows more than the lesson asks counts too), which real part of the page to pulse (`target`) and how to show the gesture (`demo`, drawn by `ui/guidedemo.ts`). Nothing here draws or reads the page
// (the steps of game mode read the settings for their words: which keys fly, and whether Space is held or switched).
// A new lesson is one entry; the order is the order of teaching; a lesson that needs another first says `after`.
import type { ActionId, Facts } from "./facts.ts";
import { settings } from "../../shared/settings.ts";
import { FLY_ACTIONS } from "../keymap.ts";
import { KEY_ACTIONS, specText } from "../preferences.ts";
import { touchWords } from "../../shared/words.ts";

export type Env = "mouse" | "trackpad" | "touch" | "pen";
export const ENVS: readonly { id: Env; label: string; blurb: string; built: boolean }[] = [
  { id: "mouse", label: "Mouse", blurb: "a mouse with a wheel", built: true },
  { id: "trackpad", label: "Trackpad", blurb: "a laptop's trackpad", built: true },
  { id: "touch", label: "Touch screen", blurb: "a phone or a tablet", built: true },
  { id: "pen", label: "Pen or stylus", blurb: "a pen on a tablet or a screen", built: true },
];

/** which real part of the page to pulse blue; the app's own resolver (`ui/guidetargets.ts`) finds where it is on the screen, and nothing is pulsed when it is not there */
/**
 * A target is one of two kinds, and a lesson never mixes the methods (`in_2640`):
 *  - a SCREEN target is something of the page itself (a button, a list row, a bubble): found by its selector, pointed at by its middle; it is where the page puts it, whatever the view;
 *  - a MODEL target is a part of the model (an edge, a face, an arrow of the orb): worked out from the model and the camera each picture, so it follows the view, and it always comes with an exact place on it to go to
 *    (`learn.ts` `aimed`), never the middle of an outline.
 */
export type ScreenTarget =
  | { dom: readonly string[] } // the first of these selectors that finds an element on show
  | { ringItem: string }; // a button of the real ring, when it is open (the id the menu's items have)
export type ModelTarget =
  | { pane: 0 | 1 | 2 } // a little pane of a world plane
  | { region: true } // the closed part of a drawing the next click would pick
  | { arrow: true } // the pull arrow that stands
  | { face: "side" | "top" } // a face of the body
  | { circleEdge: "big" | "small" } // the line of the biggest (or smallest) drawn circle, at a point on it
  | { rim: true } // the edge round the top of the body
  | { mover: "arrows" | "turns" }; // the mover orb's straight or curved arrows
export type Target = ScreenTarget | ModelTarget;
/** a target of the page (not of the model) */
export const isScreen = (t: Target): t is ScreenTarget => "dom" in t || "ringItem" in t;

/** the gesture shown in the world itself (`ui/guideworld.ts`): a ghost pointer, arrows and the picture of the input drawn over the real model, by what the lesson is about; no words (the words are the tag's) */
export interface WorldAnim { kind: "orbit" | "pan" | "zoom" | "click" | "pick2" | "rightclick" | "ring" | "circle" | "pull" | "keys"; keys?: readonly string[]; /** how the keys are pressed (`KeyPress`) */ press?: KeyPress; /** a tool put away (the right button on free space): the icon of the tool, which rides on the pointer and is gone after the press */ drop?: string; /** the click is in free space: the pointer goes to the part of the screen farthest from the model */ free?: true; /** a circle drawn in the real model: the circle of the gesture is on the middle of the one that is there, smaller (a circle on the same centre) */ on?: "drawn"; /** the Space key of the keys picture flashes red (game mode was let go, or Space tapped too soon) */ warn?: true }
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
  scene: Scene;
}
export type Scene =
  | { kind: "cube"; move: "orbit" | "pan" | "zoom" }
  | { kind: "panes" }
  | { kind: "ring"; level: string; pick?: string; open: number }
  | { kind: "circle"; fill?: true }
  | { kind: "pull"; what: "extrude" | "diameter" | "through" | "side" }
  | { kind: "rim" }
  | { kind: "history" }
  | { kind: "exit" }
  | { kind: "bar"; button: "cut" | "normalTo"; on: boolean } // the sketch bar at the bottom: its Cross section or Normal to button pressed (`on`: it was lit before)
  | { kind: "pair"; what: "offer" | "pick" | "choose" | "line" } // two circles: the amber offer clicked, both picked, Concentric chosen, the bigger one's line clicked
  | { kind: "tabs" } // the History list's three buttons, Sketches pressed
  | { kind: "pill" }
  | { kind: "sketchRow" }
  | { kind: "rename" }
  | { kind: "lock" }
  | { kind: "keys"; keys: readonly string[]; press?: KeyPress; /** the picture of turning the view: a crosshair and a pointer sweeping across it, with Space held under it (`in_2766`) */ look?: boolean }
  | { kind: "mover"; what: "one" | "several" | "turn" };

export interface Lesson {
  id: string;
  /** the name on the progress bar */ name: string;
  /** the tag's headline and its one sentence */ title: string;
  say: string;
  /** any of these finishes it */ done: readonly ActionId[];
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

// ---- game mode (`dec_game_mode_lesson`, `in_2707`: "a section in the beginning of the tutorial about how to use game mode ... early after the world view manipulation lessons of drag, pan, zoom etc.") ----
// The four steps come right after Zoom. Their words and pictures are made from the person's own settings (`gameAsSet`): Space held or switched (`settings.input.spaceFly`), the flying keys as they are set, and
// the action that has a flying key while game mode is off (D: Dimension, `in_2702`). What stands in the list below is the same made from the settings as they are when this file is read (the app's usual ones).
// What a person must be told stands on the steps that wait for the person: the first (it stands until Space goes down) says how game mode begins and ends, where Hold and Toggle are set, and that it needs a
// keyboard; the third (it stands until the keys have flown the view) says what a flying key is outside game mode. The last step only says to let go: it goes the moment that is done, so nothing else is on it.
export type GameInput = { spaceFly: "hold" | "toggle"; keys: Record<string, string[]> };
const SPACE = "Space";
const ARROWS: readonly string[] = ["←", "↑", "↓", "→"];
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
      if (other) return ` ${specText(spec)} is ${labelOf(fly)} while game mode is on and ${labelOf(other)} while it is off.`;
    }
  return "";
}
/** the sentence of a game mode step, for a way of working and the person's settings */
export function gameSay(id: string, env: Env, g: GameInput): string {
  const hold = g.spaceFly === "hold";
  switch (id) {
    case "gameOn":
      return `${hold
        ? "Press the Space bar and HOLD it down: keep your finger on it all the time, and do not let go (a tap is not enough). Game mode is on only while Space is down: a crosshair shows at the middle of the view, and the view flies as in a game. If you let go, game mode ends and this step comes back."
        : "Press the Space bar once. That is game mode: a crosshair shows at the middle of the view, and the view flies as in a game. It stays on until Space is pressed again."} In Settings, Keyboard, Space (game mode) can be set to ${hold ? "Toggle: Space then switches game mode on, and Space again switches it off" : "Hold: game mode is then on only while Space is held down"}. Game mode needs a keyboard: on a touch screen the view is moved with the fingers only.`;
    case "gameLook": {
      const how = env === "trackpad"
        ? "slide a finger on the trackpad: the view turns from where the eye is, as the pointer moves across the crosshair. The arrow keys turn it too, and are the way if your laptop switches the trackpad off while a key is down."
        : "move the mouse: the view turns from where the eye is, as the pointer moves across the crosshair. The arrow keys turn it too.";
      return hold ? `Keep the Space bar held down (do not let go) and ${how}` : how[0]!.toUpperCase() + how.slice(1);
    }
    case "gameFly": {
      const [f, l, b, r] = FLY_ORDER.map((a) => keyOf(g.keys, a) ?? "no key");
      return `${hold ? "Keep holding Space down and press" : "Press"} the flying keys: ${f} flies forward, ${b} back, ${l} left and ${r} right.${sharedKeySay(g.keys)}`;
    }
    case "gameEnd":
      return `${hold ? "LET GO of the Space bar now: lift your finger off it." : "Press Space again."} Game mode ends, and the letter keys are the tools' again.`;
    default:
      return "";
  }
}
/** game mode was on in this section and is off now, before the flight was flown (Space let go too soon, or switched off): the first step comes back, red, to say how to begin again (`held` outlives a flight, `flight.ts`; a flown flight has learned the section, so never reaches here) */
export const letGo = (f: Facts): boolean => !f.game.on && f.game.held;
/** the sentence put before the first step's own when game mode was let go */
export const gameAgain = (g: GameInput): string =>
  g.spaceFly === "hold" ? "You let go of Space, so game mode ended. HOLD the Space bar down again, and keep it down. " : "Game mode is off. Press Space once to switch it on again. ";
/** the keys of a game mode step's picture, and how they are pressed */
export function gameKeys(id: string, g: GameInput): { keys: readonly string[]; press?: KeyPress; look?: boolean } {
  const hold = g.spaceFly === "hold",
    others = id === "gameLook" ? ARROWS : id === "gameFly" ? FLY_ORDER.map((a) => keyOf(g.keys, a)).filter((k): k is string => k !== null) : [];
  if (id === "gameOn") return hold ? { keys: [SPACE], press: "held" } : { keys: [SPACE] };
  if (id === "gameEnd") return hold ? { keys: [SPACE], press: "released" } : { keys: [SPACE] };
  if (id === "gameLook") return hold ? { keys: [SPACE], press: "held", look: true } : { keys: [], look: true };
  return hold ? { keys: [SPACE, ...others], press: "held" } : { keys: others, press: "turns" };
}
export const GAME_STEPS: readonly string[] = ["gameOn", "gameLook", "gameFly", "gameEnd"];
/** a game mode step with its words and its two pictures as the settings have game mode */
function gameAsSet<T extends Pick<Lesson, "id" | "say" | "demo"> & { world?: WorldAnim }>(l: T, env: Env, g: GameInput): T {
  const k = gameKeys(l.id, g);
  return { ...l, ...(l.id === "gameEnd" ? { title: g.spaceFly === "hold" ? "Let go of Space" : "Press Space again" } : {}), say: gameSay(l.id, env, g), demo: { track: l.demo.track, scene: { kind: "keys", ...k } }, ...(l.world ? { world: { kind: "keys", keys: k.keys, ...(k.press ? { press: k.press } : {}) } } : {}) };
}
const gameStep = (id: string, name: string, title: string, done: readonly ActionId[], when: (f: Facts) => boolean, counts?: "look" | "fly"): Lesson =>
  gameAsSet({ id, seq: "game", name, title, say: "", done, when, ...(counts ? { counts } : {}), world: { kind: "keys" }, demo: { track: still(120, 66), scene: { kind: "keys", keys: [] } } }, "mouse", settings.input);

export const MOUSE: readonly Lesson[] = [
  {
    id: "orbit",
    world: { kind: "orbit" },
    name: "Rotate the view",
    title: "Rotate the view",
    say: "Hold the left button on an empty spot and drag. (Held still for a moment first, the drag draws a box that selects instead.)", // (the hold of a box select was said nowhere, `in_2691` question 28, `in_2689`, `sw-box-select-needs-hold`)
    done: ["view.orbit"],
    when: idle,
    demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "cube", move: "orbit" } },
  },
  {
    id: "pan",
    world: { kind: "pan" },
    name: "Pan the view",
    title: "Pan the view",
    say: "Hold the middle button (the wheel) and drag. Shift + the right button does the same.",
    done: ["view.pan"],
    when: idle,
    demo: { track: [[0, 90, 80], [0.15, 90, 80], [0.75, 150, 60], [1, 150, 60]], hold: [{ from: 0.15, to: 0.75, button: "middle" }], scene: { kind: "cube", move: "pan" } },
  },
  {
    id: "zoom",
    world: { kind: "zoom" },
    name: "Zoom the view",
    title: "Zoom",
    say: "Roll the mouse wheel: forward to come closer, back to go away.",
    done: ["view.zoom"],
    when: idle,
    demo: { track: still(120, 70), wheel: [{ from: 0.15, to: 0.45, dir: -1 }, { from: 0.55, to: 0.85, dir: 1 }], scene: { kind: "cube", move: "zoom" } },
  },
  // game mode, right after the lessons on moving the view (`in_2707`). Each step is read from the page: game mode on or off, and what this flight has done (`facts.ts` `game`); the section is learned when a
  // flight in which the view was flown ends (`game.flown`), so Space tapped by accident does not pass it. Turning the view counts only while "Look around" is on show and flying only while "Fly with the keys"
  // is (`counts`), so each of the two is read before it is passed, and a flight no step asked for passes nothing: the section is shown to someone who already flies too, once.
  gameStep("gameOn", "Game mode", "Game mode: fly through the model", ["game.held", "game.flown"], (f) => (f.game.on ? !f.game.held : idle(f))), // (off, the step stands whatever the last flight left behind: Space let go midway (`letGo`) or the bar dragged back over the section; `held` outlives a flight, `flight.ts`)  (done when Space has been held for a moment, not at the first touch: a tap starts game mode and ends it at once, `in_2766`)
  gameStep("gameLook", "Look around", "Look around", ["game.look", "game.flown"], (f) => f.game.on && !f.game.looked, "look"),
  gameStep("gameFly", "Fly", "Fly with the keys", ["game.fly", "game.flown"], (f) => f.game.on && f.game.looked && !f.game.flew, "fly"),
  gameStep("gameEnd", "End game mode", "End game mode", ["game.flown"], (f) => f.game.on && f.game.looked && f.game.flew),
  {
    id: "plane",
    world: { kind: "click" },
    name: "Choose a sketch plane",
    title: "Choose a plane to sketch on",
    say: "Click one of the little panes by the origin. The view turns square to it.",
    done: ["plane.chosen", "tool.circle", "circle.drawn"],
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
    say: "Right-click on an empty spot. Every tool is in the ring that opens.",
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
    say: "In the ring, click the pencil.",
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
    say: "Click where the middle goes, move out, and click again to set the size. You can also type the diameter.",
    done: ["circle.drawn"],
    when: (f) => f.tool === "circle" && f.circles === 0,
    demo: { track: [[0, 60, 90], [0.2, 100, 66], [0.3, 100, 66], [0.65, 140, 66], [1, 140, 66]], hold: [{ from: 0.25, to: 0.33, button: "left" }, { from: 0.68, to: 0.76, button: "left" }], scene: { kind: "circle" } },
  },
  {
    id: "dropTool",
    seq: "circle",
    world: { kind: "rightclick", drop: "circle" },
    name: "Put the tool away",
    title: "Put the Circle tool away",
    say: "The Circle tool is still in your hand. Click the right button on an empty spot to put it away.",
    done: ["tool.dropped"],
    when: (f) => f.tool === "circle" && f.circles >= 1 && f.faceCircles === 0 && steps(f, "extrude") === 0,
    demo: { track: [[0, 100, 66], [0.4, 36, 108], [1, 36, 108]], hold: [{ from: 0.5, to: 0.62, button: "right" }], scene: { kind: "circle" } }, // (the pointer leaves the circle for an empty corner, and the right button is pressed there)
  },
  {
    id: "view3d",
    seq: "solid",
    name: "Look at it in 3D",
    title: "Turn the view into 3D",
    say: "The view is flat on the sketch. Hold the left button on an empty spot and drag a little, to see the circle in 3D.",
    done: ["view.free", "view.orbit", "region.picked", "extrude.made"],
    when: (f) => f.circles >= 1 && f.faceCircles === 0 && f.straight && steps(f, "extrude") === 0 && !f.pending,
    world: { kind: "orbit" },
    demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "cube", move: "orbit" } },
  },
  {
    id: "region",
    seq: "solid",
    world: { kind: "click" },
    name: "Pick the inside of a sketch",
    title: "Pick the circle",
    say: "Click inside the circle. It lights up, and an arrow appears.",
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
    say: "Drag the arrow away from the circle. The circle becomes a solid as you pull.",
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
    title: "Click out to apply it",
    say: "Click the right button on an empty spot, away from the body, to drop the operation and apply the extrusion. The sketch tucks itself away.",
    done: ["op.applied"],
    when: (f) => f.pending && steps(f, "round") === 0 && steps(f, "push") === 0 && steps(f, "extrude") <= 1 && f.pick.edges === 0,
    demo: { track: [[0, 150, 60], [0.4, 40, 100], [1, 40, 100]], hold: [{ from: 0.5, to: 0.6, button: "right" }], scene: { kind: "circle", fill: true } },
  },
  {
    id: "sidePick",
    seq: "side",
    name: "Pick the side of the cylinder",
    title: "Click the side of the cylinder",
    say: "Click the curved side of the cylinder. It lights up, and its arrow appears.",
    done: ["face.picked", "face.pulled"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && f.facePlanes === 0 && f.pick.faces === 0 && !f.sketching,
    target: [{ face: "side" }],
    world: { kind: "click" },
    demo: { track: [[0, 80, 100], [0.4, 128, 70], [1, 128, 70]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "pull", what: "side" } },
  },
  {
    id: "diameter",
    seq: "side",
    name: "Change the diameter",
    title: "Change the diameter",
    say: "Drag the arrow out to make the cylinder wider, or in to make it narrower.",
    done: ["face.pulled"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && f.facePlanes === 0 && f.pick.faces >= 1 && !f.sketching,
    target: [{ arrow: true }],
    world: { kind: "pull" },
    demo: { track: [[0, 130, 100], [0.2, 150, 66], [0.3, 150, 66], [0.75, 178, 66], [1, 178, 66]], hold: [{ from: 0.1, to: 0.18, button: "left" }, { from: 0.3, to: 0.75, button: "left" }], scene: { kind: "pull", what: "diameter" } },
  },
  {
    id: "rimPick",
    seq: "edge",
    name: "Pick the top edge",
    title: "Click the edge round the top",
    say: "Click the circle round the top of the cylinder, where the top meets the side. It lights up, and an arrow appears.",
    done: ["edge.picked", "rim.rounded"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && f.facePlanes === 0 && f.pick.edges === 0 && !f.sketching,
    target: [{ rim: true }],
    world: { kind: "click" },
    demo: { track: [[0, 150, 40], [0.1, 150, 40], [0.45, 120, 60], [1, 120, 60]], hold: [{ from: 0.4, to: 0.5, button: "left" }], scene: { kind: "rim" } },
  },
  {
    id: "rim",
    seq: "edge",
    name: "Round or chamfer the edge",
    title: "Round or chamfer the edge",
    say: "Drag the arrow out for a round (fillet), or in for a chamfer.",
    done: ["rim.rounded"],
    when: (f) => f.bodies >= 1 && f.pick.edges >= 1 && steps(f, "extrude") >= 1 && !f.sketching,
    target: [{ arrow: true }],
    world: { kind: "pull" },
    demo: { track: [[0, 150, 40], [0.1, 150, 40], [0.45, 120, 60], [0.55, 120, 60], [0.9, 170, 30], [1, 170, 30]], hold: [{ from: 0.1, to: 0.45, button: "left" }, { from: 0.55, to: 0.9, button: "left" }], scene: { kind: "rim" } },
  },
  {
    id: "move",
    world: { kind: "pull" },
    name: "Move a body",
    title: "Move the body",
    say: "Click the body to pick it. Drag one arrow to slide along that axis. Shift-click two arrows, then drag, to slide in their plane.",
    done: ["body.moved"],
    when: (f) => f.bodies >= 1,
    after: ["edge"],
    target: [{ mover: "arrows" }],
    demo: { track: [[0, 120, 66], [0.1, 120, 66], [0.4, 170, 66], [0.55, 150, 100], [1, 150, 100]], hold: [{ from: 0.1, to: 0.4, button: "left" }, { from: 0.65, to: 0.95, button: "left" }], scene: { kind: "mover", what: "one" } },
  },
  {
    id: "turn",
    world: { kind: "pull" },
    name: "Rotate a body",
    title: "Rotate the body",
    say: "With the body picked, drag a curved arrow to turn it about that axis.",
    done: ["body.turned"],
    when: (f) => f.bodies >= 1,
    after: ["move"],
    target: [{ mover: "turns" }],
    demo: { track: [[0, 150, 40], [0.15, 150, 40], [0.8, 190, 80], [1, 190, 80]], hold: [{ from: 0.15, to: 0.8, button: "left" }], scene: { kind: "mover", what: "turn" } },
  },
  {
    id: "history",
    seq: "history",
    world: { kind: "click" },
    name: "Open the history",
    title: "Open the history",
    say: "Click the History icon at the upper left. Every step you made is listed there, and the sketch that went away is in it.",
    done: ["history.open"],
    when: (f) => steps(f, "extrude") >= 1 && !f.pending && !f.sketching && !f.history && f.bodies >= 1 && f.panel === null,
    target: [{ dom: ['[data-guide-part="history"]'] }],
    demo: { track: [[0, 120, 100], [0.4, 26, 24], [1, 26, 24]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "history" } },
  },
  {
    id: "sketchesTab",
    seq: "history",
    world: { kind: "click" },
    name: "Open the sketches",
    title: "Click Sketches",
    say: "At the top of the list are three buttons. Click Sketches to see the sketches you drew.",
    done: ["sketches.open"],
    when: (f) => f.history && steps(f, "extrude") >= 1,
    target: [{ dom: ['[data-guide-part="tab:sketches"]'] }],
    demo: { track: [[0, 120, 100], [0.4, 150, 30], [1, 150, 30]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "tabs" } },
  },
  {
    id: "sketchEdit",
    seq: "history",
    world: { kind: "click" },
    name: "Edit the sketch",
    title: "Edit your sketch",
    say: "Click the pencil on your sketch's row. The view goes to its plane, and you can draw in it again.",
    done: ["sketch.edit"],
    when: (f) => f.panel === "sketches" && !f.sketching && steps(f, "extrude") >= 1,
    target: [{ dom: ['[data-guide-part="sketchEdit"]'] }],
    demo: { track: [[0, 80, 100], [0.4, 174, 71], [1, 174, 71]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "sketchRow" } },
  },
  {
    id: "circle2",
    seq: "coaxial",
    world: { kind: "circle", on: "drawn" },
    name: "Draw a circle on the same centre",
    title: "Draw one more circle inside",
    say: "Right-click, pick the pencil, then Circle. Click on the middle of the first circle (the centre snaps, so both share a centre), and click again for a smaller size.",
    done: ["circle.drawn"],
    when: (f) => f.editing && f.sketching && f.circles < 2 && steps(f, "extrude") >= 1,
    demo: { track: [[0, 60, 90], [0.2, 100, 66], [0.3, 100, 66], [0.65, 118, 66], [1, 118, 66]], hold: [{ from: 0.25, to: 0.33, button: "left" }, { from: 0.68, to: 0.76, button: "left" }], scene: { kind: "circle" } },
  },
  {
    id: "applyOffer",
    seq: "coaxial",
    world: { kind: "click" },
    name: "Apply the suggested constraint",
    title: "Click the suggested constraint",
    say: "Snapping to the centre only suggests a constraint: the amber icon. Nothing is held until you click it. Click it to make the two circles concentric. (If it has gone, put the tool away and click the bigger circle's line, and it comes back.)",
    done: ["circle.joined"],
    stay: true, // (read from the model: the circle tool is still armed and the two share a centre; the bubble stands as long as the sketch is open (`in_2675`), so the pointer's click lands on it)
    when: (f) => f.editing && f.sketching && f.circles >= 2 && f.tool === "circle" && f.coaxial && !f.joined,
    target: [{ dom: ['[data-guide-part="offer"][data-guide-offer*="concentric"]'] }],
    demo: { track: [[0, 60, 100], [0.4, 118, 56], [1, 118, 56]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "pair", what: "offer" } },
  },
  {
    id: "dropTool2",
    seq: "coaxial",
    world: { kind: "rightclick", drop: "circle" },
    name: "Put the tool away",
    title: "Put the Circle tool away",
    say: "Click the right button on an empty spot to put the Circle tool away.",
    done: ["edit.dropped"],
    when: (f) => f.editing && f.sketching && f.tool === "circle" && f.circles >= 2 && f.diameters === 0 && (f.joined || !f.coaxial),
    demo: { track: [[0, 100, 66], [0.4, 36, 108], [1, 36, 108]], hold: [{ from: 0.5, to: 0.62, button: "right" }], scene: { kind: "circle" } },
  },
  {
    // the suggestion stands only a few seconds; it comes back when a circle is picked (the part remembers what fits, `in_2620`)
    id: "reoffer",
    seq: "coaxial",
    world: { kind: "click" },
    name: "Click the suggested constraint",
    title: "Click the suggested constraint",
    say: "Click the amber icon to make the two circles concentric. If it has gone, click the line of the bigger circle: it comes back (or the chip that says how many more fit: the list has Concentric).",
    done: ["circle.joined"],
    when: (f) => f.editing && f.sketching && f.circles >= 2 && f.tool === null && f.coaxial && !f.joined,
    target: [{ dom: ['[data-guide-part="offer"][data-guide-offer*="concentric"]', '[data-guide-part="offer"][data-guide-offer="offers:all"]'] }, { circleEdge: "big" }],
    demo: { track: [[0, 60, 100], [0.4, 118, 56], [1, 118, 56]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "pair", what: "offer" } },
  },
  {
    // a circle drawn too far off the middle gets no suggestion: the two are picked and the constraint is chosen from what fits
    id: "joinPick",
    seq: "coaxial",
    world: { kind: "pick2" },
    name: "Pick both circles",
    title: "Pick both circles",
    say: "The two circles do not share a centre, so nothing was suggested. Click one circle, hold Shift and click the other.",
    done: ["circle.joined"],
    when: (f) => f.editing && f.sketching && f.circles >= 2 && !f.coaxial && !f.joined && f.circlesPicked < 2,
    target: [{ circleEdge: "big" }, { circleEdge: "small" }],
    demo: { track: [[0, 60, 100], [0.3, 100, 66], [0.6, 120, 60], [1, 120, 60]], hold: [{ from: 0.28, to: 0.35, button: "left" }, { from: 0.58, to: 0.65, button: "left" }], scene: { kind: "pair", what: "pick" } },
  },
  {
    // both circles are picked: the constraint is chosen from what fits. What is nearly true is on show; the rest is behind the "more that fit" chip, so the pointer goes to Concentric when it is on show and to the chip when it is not, and the step reads the model only (two circles picked), not which of the two the page shows now
    id: "joinChoose",
    seq: "coaxial",
    world: { kind: "click" },
    name: "Choose Concentric",
    title: "Choose Concentric",
    say: "Click Concentric, the two rings, and the two circles move to one centre. If it is not on show, click the chip that says how many more fit: the whole list comes out.",
    done: ["circle.joined"],
    stay: true,
    when: (f) => f.editing && f.sketching && f.circles >= 2 && !f.coaxial && !f.joined && f.circlesPicked >= 2,
    target: [{ dom: ['[data-guide-part="offer"][data-guide-offer*="concentric"]', '[data-guide-part="offer"][data-guide-offer="offers:all"]'] }],
    demo: { track: [[0, 60, 100], [0.4, 118, 56], [1, 118, 56]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "pair", what: "choose" } },
  },
  {
    id: "view3dEdit",
    seq: "coaxial",
    once: true,
    name: "Look at it in 3D",
    title: "Turn the view into 3D",
    say: "Press on an empty spot and drag a little, to see the two circles in 3D.",
    done: ["edit.free"],
    when: (f) => f.editing && f.sketching && f.circles >= 2 && f.tool === null && f.straight && f.diameters === 0,
    world: { kind: "orbit" },
    demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "cube", move: "orbit" } },
  },
  {
    id: "cutOn",
    seq: "coaxial",
    name: "Cut view",
    title: "Switch on the cut view",
    say: "Click the Cross section button in the sketch bar at the bottom. The body is cut along the sketch plane, so you can see the sketch inside it.",
    done: ["cut.on"],
    when: (f) => f.editing && f.sketching && f.circles >= 2 && !f.straight && !f.cut && f.diameters === 0,
    target: [{ dom: ['[data-guide-part="cut"]'] }],
    world: { kind: "click" },
    demo: { track: [[0, 60, 40], [0.45, 120, 100], [1, 120, 100]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "bar", button: "cut", on: false } },
  },
  {
    id: "orthoBack",
    seq: "coaxial",
    name: "Back to the plane",
    title: "Look straight at the plane",
    say: "Click the Normal to button in the sketch bar. The view turns square to the sketch plane again, so the numbers are easy to set.",
    done: ["edit.flat"],
    when: (f) => f.editing && f.sketching && f.circles >= 2 && !f.straight && f.cut && f.diameters === 0,
    target: [{ dom: ['[data-guide-part="normalTo"]'] }],
    world: { kind: "click" },
    demo: { track: [[0, 60, 40], [0.45, 120, 100], [1, 120, 100]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "bar", button: "normalTo", on: false } },
  },
  {
    id: "diaPick",
    seq: "dimension",
    world: { kind: "click" },
    name: "Pick the bigger circle",
    title: "Click the bigger circle's line",
    say: "Click the line of the bigger circle, at the spot lit. It is picked, and its diameter appears in a box.",
    done: ["circle.picked"],
    when: (f) => f.editing && f.sketching && f.circles >= 2 && f.tool === null && f.straight && f.diameters === 0 && !f.pickedCircle,
    target: [{ circleEdge: "big" }],
    demo: { track: [[0, 80, 100], [0.4, 150, 66], [1, 150, 66]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "pair", what: "line" } },
  },
  {
    id: "diaType",
    seq: "dimension",
    world: { kind: "click" },
    name: "Type the diameter",
    title: "Type the diameter",
    say: "Click the number in the box and type a size, then press Enter. Make it clearly bigger than the small circle, so there is room between the circles.",
    done: ["diameter.set"],
    stay: true, // (read from the model: a circle is picked. The box comes a picture after the pick; without this the step fell back to "Click the bigger circle's line" whenever the box was not on the page yet)
    when: (f) => f.editing && f.sketching && f.circles >= 2 && f.straight && f.diameters === 0 && f.pickedCircle,
    target: [{ dom: ['[data-guide-part="dimNumber"]'] }],
    demo: { track: [[0, 80, 100], [0.4, 150, 66], [1, 150, 66]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "pill" } },
  },
  {
    id: "diaLock",
    seq: "dimension",
    name: "Lock the dimension",
    title: "Lock the dimension",
    say: "Click the little lock beside the number. A locked dimension holds its size while you work on the rest.",
    done: ["diameter.locked"],
    when: (f) => f.editing && f.sketching && f.diameters >= 1 && f.locked === 0,
    target: [{ dom: ['[data-guide-part="dimLock"]'] }],
    world: { kind: "click" },
    demo: { track: [[0, 80, 100], [0.4, 150, 70], [1, 150, 70]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "lock" } },
  },
  {
    id: "view3dBack",
    seq: "finish",
    name: "Back to 3D",
    title: "Turn the view into 3D again",
    say: "Press on an empty spot and drag a little, to look at the sketch in 3D again.",
    done: ["edit.back"],
    when: (f) => f.editing && f.sketching && f.diameters >= 1 && f.straight,
    world: { kind: "orbit" },
    demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "cube", move: "orbit" } },
  },
  {
    id: "cutOff",
    seq: "finish",
    name: "Cut view off",
    title: "Switch off the cut view",
    say: "Click the Cross section button again to put the whole body back.",
    done: ["cut.off"],
    when: (f) => f.editing && f.sketching && f.diameters >= 1 && !f.straight && f.cut,
    target: [{ dom: ['[data-guide-part="cut"]'] }],
    world: { kind: "click" },
    demo: { track: [[0, 60, 40], [0.45, 120, 100], [1, 120, 100]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "bar", button: "cut", on: true } },
  },
  {
    id: "extrudeSmall",
    seq: "finish",
    name: "Extrude the smaller circle",
    title: "Pull the smaller circle up",
    say: "Click inside the smaller circle (not the ring around it), then drag its arrow up, and click on an empty spot to apply.",
    done: ["extrude.again"],
    when: (f) => f.editing && f.diameters >= 1 && !f.straight && !f.cut && steps(f, "extrude") < 2,
    target: [{ region: true }, { arrow: true }],
    world: { kind: "pull" },
    demo: { track: [[0, 150, 100], [0.2, 150, 100], [0.7, 150, 42], [1, 150, 42]], hold: [{ from: 0.2, to: 0.7, button: "left" }], scene: { kind: "pull", what: "extrude" } },
  },
  {
    id: "faceRing",
    seq: "sideSketch",
    name: "Open the circle menu on the side",
    title: "Open the circle menu",
    say: "With the side of the cylinder picked, right-click on an empty spot. The ring opens.",
    done: ["face.ring", "face.pencil", "face.sketch"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && f.facePlanes === 0 && f.pick.faces >= 1 && !f.ring.open && f.tool === null && !f.sketching,
    world: { kind: "ring" },
    demo: { track: still(120, 66), hold: [{ from: 0.15, to: 0.3, button: "right" }], scene: { kind: "ring", level: "root", open: 0.3 } },
  },
  {
    id: "facePencil",
    seq: "sideSketch",
    name: "Open Sketch on the side",
    title: "Open Sketch",
    say: "Click the pencil. A sketch begins on the side of the cylinder.",
    done: ["face.pencil", "face.sketch"],
    when: (f) => f.pick.faces >= 1 && f.facePlanes === 0 && f.ring.open && f.ring.level === "root",
    target: [{ ringItem: "sketch" }],
    world: { kind: "click" },
    demo: { track: [[0, 120, 66], [0.12, 120, 66], [0.6, 120, 22], [1, 120, 22]], hold: [{ from: 0.1, to: 0.2, button: "right" }, { from: 0.72, to: 0.8, button: "left" }], scene: { kind: "ring", level: "root", pick: "sketch", open: 0.2 } },
  },
  {
    id: "faceReopen",
    seq: "sideSketch",
    name: "Open the circle menu again",
    title: "Open the circle menu",
    say: "The sketch on the side is still open. Right-click on an empty spot to open the ring again, then the pencil, then Circle.",
    done: ["ring.open", "face.circle"],
    when: (f) => f.facePlanes >= 1 && f.faceCircles === 0 && f.sketching && !f.ring.open && f.tool === null,
    world: { kind: "ring" },
    demo: { track: still(120, 66), hold: [{ from: 0.15, to: 0.3, button: "right" }], scene: { kind: "ring", level: "root", open: 0.3 } },
  },
  {
    id: "facePencil2",
    seq: "sideSketch",
    name: "Open Sketch again",
    title: "Open Sketch",
    say: "Click the pencil, then Circle.",
    done: ["ring.sketch", "face.circle"],
    when: (f) => f.facePlanes >= 1 && f.faceCircles === 0 && f.sketching && f.ring.open && f.ring.level === "root" && f.tool === null,
    target: [{ ringItem: "sketch" }],
    world: { kind: "click" },
    demo: { track: [[0, 120, 66], [0.12, 120, 66], [0.6, 120, 22], [1, 120, 22]], hold: [{ from: 0.1, to: 0.2, button: "right" }, { from: 0.72, to: 0.8, button: "left" }], scene: { kind: "ring", level: "root", pick: "sketch", open: 0.2 } },
  },
  {
    id: "faceTool",
    seq: "sideSketch",
    name: "Pick Circle on the side",
    title: "Pick Circle",
    say: "Click the circle.",
    done: ["face.tool", "face.circle"],
    when: (f) => f.facePlanes >= 1 && f.faceCircles === 0 && f.ring.open && f.ring.level === "sketch" && f.tool === null,
    target: [{ ringItem: "tool:circle" }],
    world: { kind: "click" },
    demo: { track: [[0, 120, 22], [0.5, 150, 40], [1, 150, 40]], hold: [{ from: 0.65, to: 0.75, button: "left" }], scene: { kind: "ring", level: "sketch", pick: "tool:circle", open: 0 } },
  },
  {
    id: "faceCircle",
    seq: "sideSketch",
    name: "Draw on the side",
    title: "Draw another circle",
    say: "Click where the middle goes, then click again to set the size. It is drawn on the side of the cylinder.",
    done: ["face.circle"],
    when: (f) => f.facePlanes >= 1 && f.faceCircles === 0 && f.tool === "circle",
    world: { kind: "circle" },
    demo: { track: [[0, 60, 90], [0.2, 100, 66], [0.3, 100, 66], [0.65, 124, 66], [1, 124, 66]], hold: [{ from: 0.25, to: 0.33, button: "left" }, { from: 0.68, to: 0.76, button: "left" }], scene: { kind: "circle" } },
  },
  {
    id: "faceExit",
    seq: "sideSketch",
    name: "Leave the sketch on the side",
    title: "Leave the sketch",
    say: "Click Exit sketch at the bottom.",
    done: ["sketch.exit", "extrude.face"],
    when: (f) => f.faceCircles >= 1 && f.sketching && steps(f, "extrude") < 2,
    target: [{ dom: ['[data-guide-part="exitSketch"]'] }],
    world: { kind: "click" },
    demo: { track: [[0, 60, 40], [0.45, 120, 100], [1, 120, 100]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "exit" } },
  },
  {
    id: "through",
    seq: "sideSketch",
    world: { kind: "pull" },
    name: "Extrude through",
    title: "Extrude it through the side",
    say: "Click inside the new circle, then drag its arrow into the cylinder, past the other side.",
    done: ["extrude.face"],
    when: (f) => f.faceCircles >= 1 && !f.sketching && steps(f, "extrude") < 2,
    target: [{ region: true }, { arrow: true }],
    demo: { track: [[0, 190, 70], [0.2, 190, 70], [0.8, 110, 70], [1, 110, 70]], hold: [{ from: 0.2, to: 0.8, button: "left" }], scene: { kind: "pull", what: "through" } },
  },
  {
    id: "rename",
    world: { kind: "click" },
    name: "Rename a step",
    title: "Rename the sketch",
    say: "Double-click the name of a sketch or a body in the history and type a new one.",
    done: ["history.rename"],
    when: (f) => f.history,
    demo: { track: [[0, 80, 100], [0.4, 100, 74], [1, 100, 74]], hold: [{ from: 0.2, to: 0.27, button: "left" }, { from: 0.32, to: 0.39, button: "left" }], scene: { kind: "rename" } },
  },
  {
    id: "editNumber",
    world: { kind: "click" },
    name: "Edit a sketch",
    title: "Change the sketch's size",
    say: "Click the pencil on a step in the history, type a bigger number and press Enter. The body follows.",
    done: ["history.number"],
    when: (f) => f.history && f.steps.length >= 1,
    target: [{ dom: ['[data-guide-part="numbers"]'] }],
    demo: { track: [[0, 80, 100], [0.4, 150, 66], [1, 150, 66]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "pill" } },
  },
  {
    id: "undo",
    world: { kind: "keys", keys: ["Ctrl", "Z"] },
    name: "Undo",
    title: "Undo",
    say: "Press Ctrl + Z to take the last thing back.",
    done: ["undo.used"],
    when: (f) => f.steps.length >= 2,
    demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Ctrl", "Z"] } },
  },
  {
    id: "redo",
    world: { kind: "keys", keys: ["Ctrl", "Y"] },
    name: "Redo",
    title: "Redo",
    say: "Press Ctrl + Y to bring it back.",
    done: ["redo.used"],
    when: (f) => f.steps.length >= 1,
    after: ["undo"],
    demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Ctrl", "Y"] } },
  },
];

/** the same lessons for a laptop's trackpad: what the hands do differs in the view (orbit, pan, zoom) and in the right click; the rest of the gestures are the same press and drag. The demonstrations have no mouse drawn. */
const TRACKPAD: readonly Lesson[] = MOUSE.map((l): Lesson => {
  const flat = (d: Demo): Demo => ({ track: d.track, scene: d.scene });
  switch (l.id) {
    case "orbit":
      return { ...l, say: "Press the trackpad down on an empty spot with one finger and drag, without letting go (or tap, then press and drag).", world: { kind: "orbit" }, demo: flat(l.demo) };
    case "pan":
      return { ...l, say: "Hold the Alt key (Option on a Mac) and slide two fingers on the trackpad: the view follows them, up, down and sideways. (Alt with one finger gliding, no press, pans too. Without Alt, two fingers do what Settings, Scrolling, says.)", world: { kind: "pan" }, demo: flat(l.demo) };
    case "zoom":
      return { ...l, say: "Pinch two fingers together or apart on the trackpad.", world: { kind: "zoom" }, demo: { track: l.demo.track, scene: l.demo.scene } };
    case "ring":
    case "sketch":
      return { ...l, say: l.id === "ring" ? "Click with two fingers (or press the lower right corner) on an empty spot. Every tool is in the ring that opens." : l.say, world: l.world, demo: flat(l.demo) };
    case "gameLook":
      return { ...l, say: gameSay(l.id, "trackpad", settings.input) }; // (a trackpad is often dead while a key is down, so the arrows are what is taught there, `in_2696`; the pictures are keys already)
    case "view3d":
      return { ...l, say: "The view is flat on the sketch. Press with one finger on an empty spot and drag a little, to see the circle in 3D. Then it can be pulled into a solid.", demo: flat(l.demo) };
    default:
      return { ...l, demo: flat(l.demo) };
  }
});

// ---- a finger and a pen (`in_2847`) ----
// Both are the mouse lessons again, made like the trackpad's: the same order, the same `when` and `done` (the app's intents are the same whatever made them), the words and the picture of the hand changed where the hands differ.
// What the input really does is read from `input/touch.ts` (a finger) and `input/mouse.ts` (a pen is a mouse there: the tip is the left button, the pen's side button is the right one, and it hovers):
//  - a finger: one finger drags to turn the view, two fingers slide to pan and pinch to zoom, a tap is a click, a press and hold is the ring (the right click); while a figure is drawn a tap sets a point and the next
//    point has a drag handle, and a tap on empty space with an operation open applies it (a tool in hand is put away with the cross of the bar); the phone's Shift key beside Undo stands for the keyboard's.
//  - a pen: the tip turns the view like the left button, the side button makes the right click, there is no wheel and no middle button, so two fingers (if the screen takes touch) or Space + the tip pan and two fingers pinch.
// Game mode needs the keyboard and a held mouse (`dec_game_mode_lesson`): neither set has its section.
interface HandWords { say?: string; title?: string; world?: WorldAnim; target?: readonly Target[]; demo?: Demo }
const flat = (d: Demo): Demo => ({ track: d.track, scene: d.scene });
const UNDO_BUTTON: readonly Target[] = [{ dom: ['[data-guide-part="undo"]'] }];
const REDO_BUTTON: readonly Target[] = [{ dom: ['[data-guide-part="redo"]'] }];
/** the mouse lessons for a hand with no mouse: a finger's lessons say it with `touchWords` first (tap for click, the check for Enter), then `words` (by lesson id) says what the hands do differently */
function forHand(env: "touch" | "pen", words: Readonly<Record<string, HandWords>>): readonly Lesson[] {
  return MOUSE.filter((l) => !GAME_STEPS.includes(l.id)).map((l): Lesson => {
    const base = env === "touch" ? { ...l, say: touchWords(l.say), title: touchWords(l.title) } : l;
    const w = words[l.id] ?? {};
    return { ...base, ...w, demo: w.demo ?? flat(l.demo) };
  });
}
const TOUCH: readonly Lesson[] = forHand("touch", {
  orbit: { say: "Touch an empty spot with one finger and drag, without lifting." },
  pan: { say: "Slide two fingers across the screen together: the view follows them." },
  zoom: { say: "Pinch: bring two fingers together to go away, spread them apart to come closer." },
  ring: { say: "Press and hold one finger on an empty spot, without moving it. Every tool is in the ring that opens." },
  drawCircle: { say: "Tap where the middle goes. A second point appears with a handle: drag the handle to set the size, then tap anywhere to set it. You can also type the diameter." },
  dropTool: { say: "The Circle tool is still in your hand. Tap the cross on the bar at the bottom to put it away." },
  view3d: { say: "The view is flat on the sketch. Touch an empty spot with one finger and drag a little, to see the circle in 3D." },
  extrude: { say: "Drag the arrow's handle away from the circle. The circle becomes a solid as you pull." },
  apply: { say: "Tap an empty spot, away from the body, to drop the operation and apply the extrusion (the check does the same). The sketch tucks itself away." },
  circle2: { say: "Press and hold on an empty spot for the ring, tap the pencil, then Circle. Tap on the middle of the first circle (the centre snaps, so both share a centre), drag the second point's handle in for a smaller size, and tap to set it." },
  joinPick: { say: "The two circles do not share a centre, so nothing was suggested. Tap the Shift key beside Undo (it stays on), then tap one circle and the other." },
  dropTool2: { say: "Tap the cross on the bar at the bottom to put the Circle tool away." },
  view3dEdit: { say: "Touch an empty spot with one finger and drag a little, to see the two circles in 3D." },
  view3dBack: { say: "Touch an empty spot with one finger and drag a little, to look at the sketch in 3D again." },
  extrudeSmall: { say: "Tap inside the smaller circle (not the ring around it), then drag its arrow's handle up, and tap an empty spot to apply." },
  diameter: { say: "Drag the arrow's handle out to make the cylinder wider, or in to make it narrower." },
  rim: { say: "Drag the arrow's handle out for a round (fillet), or in for a chamfer." },
  faceRing: { say: "With the side of the cylinder picked, press and hold on an empty spot. The ring opens." },
  faceReopen: { say: "The sketch on the side is still open. Press and hold on an empty spot to open the ring again, then tap the pencil, then Circle." },
  faceCircle: { say: "Tap where the middle goes, drag the second point's handle for the size, and tap to set it. It is drawn on the side of the cylinder." },
  through: { say: "Tap inside the new circle, then drag its arrow's handle into the cylinder, past the other side." },
  undo: { say: "Tap the Undo button to take the last thing back.", target: UNDO_BUTTON, world: { kind: "click" }, demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Undo"] } } },
  redo: { say: "Tap the Redo button to bring it back.", target: REDO_BUTTON, world: { kind: "click" }, demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Redo"] } } },
  move: { say: "Tap the body to pick it. Drag one arrow's handle to slide along that axis." },
});
const PEN: readonly Lesson[] = forHand("pen", {
  orbit: { say: "Press the pen's tip on an empty spot and drag, without lifting. (Held still for a moment first, the drag draws a box that selects instead.)" },
  pan: { say: "Slide two fingers across the screen together, or hold the Space key and drag with the pen." },
  zoom: { say: "Pinch: two fingers together or apart on the screen." },
  ring: { say: "Press the pen's side button and tap an empty spot: that is the right click. Every tool is in the ring that opens. (No side button? Press and hold a finger on an empty spot.)" },
  dropTool: { say: "The Circle tool is still in your hand. Press the pen's side button and tap an empty spot to put it away." },
  apply: { say: "Press the pen's side button and tap an empty spot, away from the body, to drop the operation and apply the extrusion. The sketch tucks itself away." },
  circle2: { say: "Press the side button and tap an empty spot, pick the pencil, then Circle. Click on the middle of the first circle (the centre snaps, so both share a centre), and click again for a smaller size." },
  dropTool2: { say: "Press the pen's side button and tap an empty spot to put the Circle tool away." },
  faceRing: { say: "With the side of the cylinder picked, press the pen's side button and tap an empty spot. The ring opens." },
  faceReopen: { say: "The sketch on the side is still open. Press the side button and tap an empty spot to open the ring again, then the pencil, then Circle." },
  undo: { say: "Tap the Undo button (or press Ctrl + Z on a keyboard) to take the last thing back.", target: UNDO_BUTTON, world: { kind: "click" } },
  redo: { say: "Tap the Redo button (or press Ctrl + Y on a keyboard) to bring it back.", target: REDO_BUTTON, world: { kind: "click" } },
});

/** the lessons for a way of working */
/**
 * A mouse lesson as the person's own settings have the mouse (`in_2691` question 26, `dec_first_setup_presets`): the middle button set to rotate (Ctrl or Shift with it pans, `input/mouse.ts`) and the
 * wheel turned round (`input/scroll.ts`) change what the hands do for Pan and Zoom, so the sentence and the little picture say that, not the app's usual way. The steps of game mode are said by how Space
 * is set (held or switched) and by the flying keys as they are set (`gameAsSet`). Every other lesson is given back as it is.
 */
export function lessonAsSet<T extends Pick<Lesson, "id" | "say" | "demo"> & { world?: WorldAnim }>(l: T, env: Env, input: { middleButton: "pan" | "orbit"; wheelReversed: boolean } & Partial<GameInput>): T {
  if (GAME_STEPS.includes(l.id) && input.spaceFly && input.keys) return gameAsSet(l, env, { spaceFly: input.spaceFly, keys: input.keys }); // (game mode's steps, for a mouse and a trackpad alike: Space held or switched, and the keys as they are set, `dec_game_mode_lesson`)
  if (env !== "mouse") return l;
  if (l.id === "pan" && input.middleButton === "orbit") return { ...l, say: "Hold the Ctrl key and the middle button (the wheel) and drag. Shift + the right button does the same." };
  if (l.id === "zoom" && input.wheelReversed) return { ...l, say: "Roll the mouse wheel: back to come closer, forward to go away.", demo: { ...l.demo, wheelReversed: true, ...(l.demo.wheel ? { wheel: l.demo.wheel.map((w) => ({ ...w, dir: -w.dir as 1 | -1 })) } : {}) } };
  return l;
}
export const lessonsFor = (env: Env): readonly Lesson[] => (env === "mouse" ? MOUSE : env === "trackpad" ? TRACKPAD : env === "touch" ? TOUCH : PEN);

/** Sequences (`dec_learn_guide`): steps that go in order until a success state. Which step is shown is read from the state of the program each picture (the first step whose `when` holds), so a sequence that was broken off (a tool put away, a menu closed) begins again from the step the state calls for. A sequence is learned when its success action happens. */
export interface Sequence { id: string; name: string; steps: readonly Lesson[]; done: readonly ActionId[]; after: readonly string[]; satisfied?: (f: Facts) => boolean }
const SEQ_META: Record<string, { name: string; done: readonly ActionId[]; after?: readonly string[] }> = {
  game: { name: "Game mode", done: ["game.flown"] },
  circle: { name: "Draw a circle", done: ["tool.dropped"] },
  solid: { name: "Make it a solid", done: ["op.applied"] },
  history: { name: "The history and its sketches", done: ["sketch.edit"], after: ["turn"] },
  coaxial: { name: "A circle on the same centre", done: ["edit.flat"], after: ["history"] },
  dimension: { name: "A dimension and its lock", done: ["diameter.locked"], after: ["coaxial"] },
  finish: { name: "Extrude the smaller circle", done: ["extrude.again"], after: ["dimension"] },
  side: { name: "Change the diameter", done: ["face.pulled"], after: ["solid"] },
  edge: { name: "Round or chamfer the edge", done: ["rim.rounded"], after: ["side"] },
  sideSketch: { name: "Sketch on the side", done: ["extrude.face"], after: ["finish"] },
};
/** the sequences of a list of lessons, in the order of teaching */
export function sequencesOf(lessons: readonly Lesson[]): Sequence[] {
  const out: Sequence[] = [];
  for (const l of lessons) {
    const id = l.seq ?? l.id,
      at = out.find((q) => q.id === id);
    if (at) { (at.steps as Lesson[]).push(l); continue; }
    const m = SEQ_META[id];
    out.push(m ? { id, name: m.name, steps: [l], done: m.done, after: m.after ?? [] } : { id, name: l.name, steps: [l], done: l.done, after: l.after ?? [], ...(l.satisfied ? { satisfied: l.satisfied } : {}) });
  }
  return out;
}
/**
 * The way out of a sketch, offered whenever a sketch is open and no step of the course fits what is on the page, however the sketch was entered (the ring, the history's pencil, a face) and whatever was done in it
 * (`in_2849`, `in_2850`: the person was left in an open sketch with nothing pointing at Exit sketch). It is not part of the order of teaching: `learn.ts` takes it only when `pick` finds nothing.
 */
export const LEAVE: Lesson = {
  id: "leaveSketch", name: "Leave the sketch", title: "Leave the sketch", say: "Click Exit sketch at the bottom when you have done what you came to do in this sketch. The sketch closes and the view goes back to the model.", done: ["sketch.exit"], when: (f) => f.sketching,
  target: [{ dom: ['[data-guide-part="exitSketch"]'] }], world: { kind: "click" }, demo: { track: [[0, 60, 40], [0.45, 120, 100], [1, 120, 100]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "exit" } },
};
export const LEAVE_SEQ: Sequence = { id: "leaveSketch", name: "Leave the sketch", steps: [LEAVE], done: ["sketch.exit"], after: [] };
/** said when a sequence is broken off in a way no step fits (another tool is armed, a ring is open): the way back */
export const BACKOUT: Lesson = { id: "backout", name: "Back out", title: "Put this away first", say: "Press Esc to put the tool or the menu away. The lesson then goes on from where you are.", done: [], when: () => false, world: { kind: "keys", keys: ["Esc"] }, demo: { track: still(120, 66), scene: { kind: "keys", keys: ["Esc"] } } };

export const sequencesFor = (env: Env): Sequence[] => sequencesOf(lessonsFor(env));
