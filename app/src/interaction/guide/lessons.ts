// The lessons (`dec_learn_guide`): data, in the order a new person meets them. A lesson says what to try (`say`), when it makes sense (`when`, read from the facts of `facts.ts`), what finishes it (`done`: any one of these actions; an action
// that shows the person already knows more than the lesson asks counts too), which real part of the page to pulse (`target`) and how to show the gesture (`demo`, drawn by `ui/guidedemo.ts`). Nothing here draws or reads the page.
// A new lesson is one entry; the order is the order of teaching; a lesson that needs another first says `after`.
import type { ActionId, Facts } from "./facts.ts";

export type Env = "mouse" | "trackpad" | "touch" | "pen";
export const ENVS: readonly { id: Env; label: string; blurb: string; built: boolean }[] = [
  { id: "mouse", label: "Mouse", blurb: "a mouse with a wheel", built: true },
  { id: "trackpad", label: "Trackpad", blurb: "a laptop's trackpad", built: true },
  { id: "touch", label: "Touch screen", blurb: "a phone or a tablet", built: false },
  { id: "pen", label: "Pen or stylus", blurb: "a pen on a tablet or a screen", built: false },
];

/** which real part of the page to pulse blue; the app's own resolver (`ui/guidetargets.ts`) finds where it is on the screen, and nothing is pulsed when it is not there */
export type Target =
  | { dom: readonly string[] } // the first of these selectors that finds an element on show
  | { pane: 0 | 1 | 2 } // a little pane of a world plane
  | { ringItem: string } // a button of the real ring, when it is open (the id the menu's items have)
  | { region: true } // the closed part of a drawing the next click would pick
  | { arrow: true } // the pull arrow that stands
  | { face: "side" | "top" } // a face of the body
  | { rim: true } // the edge round the top of the body
  | { mover: "arrows" | "turns" } // the mover orb's straight or curved arrows

/** the gesture shown in the world itself (`ui/guideworld.ts`): a ghost pointer and arrows drawn over the real model, by what the lesson is about; `label` is the little caption beside it */
export interface WorldAnim { kind: "orbit" | "pan" | "zoom" | "click" | "rightclick" | "circle" | "pull" | "keys"; label?: string; keys?: readonly string[] }
export type Button = "left" | "right" | "middle";
/** the gesture shown on the little stage (240 x 132): where the pointer goes (t from 0 to 1, x, y), which button is down, the wheel, and the picture beside it */
export interface Demo {
  track: readonly (readonly [number, number, number])[];
  hold?: readonly { from: number; to: number; button: Button }[];
  wheel?: readonly { from: number; to: number; dir: 1 | -1 }[];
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
  | { kind: "pill" }
  | { kind: "keys"; keys: readonly string[] }
  | { kind: "mover"; what: "one" | "several" | "turn" };

export interface Lesson {
  id: string;
  /** the name on the progress bar */ name: string;
  /** the tag's headline and its one sentence */ title: string;
  say: string;
  /** any of these finishes it */ done: readonly ActionId[];
  when: (f: Facts) => boolean;
  /** known already, from how the page stands now (the step list is open): it is never shown */ satisfied?: (f: Facts) => boolean;
  after?: readonly string[];
  target?: readonly Target[];
  demo: Demo;
  /** the same gesture drawn over the real model; without it the little stage is used */ world?: WorldAnim;
  /** not shown yet: what the page lacks before it can be taught */ missing?: string;
}

/** nothing is going on that a tag could get in the way of: no tool, no ring, no arrow, no picked figure */
const idle = (f: Facts): boolean => f.tool === null && !f.ring.open && !f.arrow && !f.region;
const steps = (f: Facts, kind: string) => f.steps.filter((s) => s.kind === kind).length;
const still = (x: number, y: number): Demo["track"] => [[0, x, y], [1, x, y]];

export const MOUSE: readonly Lesson[] = [
  {
    id: "orbit",
    world: { kind: "orbit", label: "hold the left button and drag" },
    name: "Rotate the view",
    title: "Rotate the view",
    say: "Hold the left button on an empty spot and drag.",
    done: ["view.orbit"],
    when: idle,
    demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "cube", move: "orbit" } },
  },
  {
    id: "pan",
    world: { kind: "pan", label: "hold the middle button and drag" },
    name: "Pan the view",
    title: "Pan the view",
    say: "Hold the middle button (the wheel) and drag. Shift + the right button does the same.",
    done: ["view.pan"],
    when: idle,
    demo: { track: [[0, 90, 80], [0.15, 90, 80], [0.75, 150, 60], [1, 150, 60]], hold: [{ from: 0.15, to: 0.75, button: "middle" }], scene: { kind: "cube", move: "pan" } },
  },
  {
    id: "zoom",
    world: { kind: "zoom", label: "roll the wheel" },
    name: "Zoom the view",
    title: "Zoom",
    say: "Roll the mouse wheel: forward to come closer, back to go away.",
    done: ["view.zoom"],
    when: idle,
    demo: { track: still(120, 70), wheel: [{ from: 0.15, to: 0.45, dir: -1 }, { from: 0.55, to: 0.85, dir: 1 }], scene: { kind: "cube", move: "zoom" } },
  },
  {
    id: "plane",
    world: { kind: "click", label: "click" },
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
    world: { kind: "rightclick", label: "right-click" },
    name: "Open the circle menu",
    title: "Open the circle menu",
    say: "Right-click on an empty spot. Every tool is in the ring that opens.",
    done: ["ring.open", "ring.sketch", "tool.circle", "circle.drawn"],
    when: (f) => idle(f),
    demo: { track: still(120, 66), hold: [{ from: 0.15, to: 0.3, button: "right" }], scene: { kind: "ring", level: "root", open: 0.3 } },
  },
  {
    id: "sketch",
    world: { kind: "click", label: "click" },
    name: "Open Sketch",
    title: "Open Sketch",
    say: "In the ring, click the pencil.",
    done: ["ring.sketch", "tool.circle", "circle.drawn"],
    when: (f) => f.tool === null && !f.arrow && !f.region && f.ring.level === "root",
    target: [{ ringItem: "sketch" }],
    demo: { track: [[0, 120, 66], [0.12, 120, 66], [0.6, 120, 22], [1, 120, 22]], hold: [{ from: 0.1, to: 0.2, button: "right" }, { from: 0.72, to: 0.8, button: "left" }], scene: { kind: "ring", level: "root", pick: "sketch", open: 0.2 } },
  },
  {
    id: "circleTool",
    world: { kind: "click", label: "click" },
    name: "Pick Circle",
    title: "Pick Circle",
    say: "Click the circle.",
    done: ["tool.circle", "circle.drawn"],
    when: (f) => f.tool === null && !f.arrow && !f.region,
    target: [{ ringItem: "tool:circle" }],
    demo: { track: [[0, 120, 22], [0.5, 150, 40], [1, 150, 40]], hold: [{ from: 0.65, to: 0.75, button: "left" }], scene: { kind: "ring", level: "sketch", pick: "tool:circle", open: 0 } },
  },
  {
    id: "drawCircle",
    world: { kind: "circle", label: "click the middle, then click out" },
    name: "Draw a circle",
    title: "Draw a circle",
    say: "Click where the middle goes, move out, and click again to set the size. You can also type the diameter.",
    done: ["circle.drawn"],
    when: (f) => f.tool === "circle",
    demo: { track: [[0, 60, 90], [0.2, 100, 66], [0.3, 100, 66], [0.65, 140, 66], [1, 140, 66]], hold: [{ from: 0.25, to: 0.33, button: "left" }, { from: 0.68, to: 0.76, button: "left" }], scene: { kind: "circle" } },
  },
  {
    id: "view3d",
    name: "Look at it in 3D",
    title: "Turn the view into 3D",
    say: "The view is flat on the sketch. Hold the left button on an empty spot and drag a little, to see the circle in 3D. Then it can be pulled into a solid.",
    done: ["view.free", "region.picked", "extrude.made"],
    when: (f) => f.circles >= 1 && f.straight && !f.region && !f.arrow && steps(f, "extrude") === 0,
    world: { kind: "orbit", label: "drag out of the flat view" },
    demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "cube", move: "orbit" } },
  },
  {
    id: "region",
    world: { kind: "click", label: "click inside" },
    name: "Pick the inside of a sketch",
    title: "Pick the circle",
    say: "Put the Circle tool away (Esc), then click inside the circle. It lights up, and an arrow appears.",
    done: ["region.picked", "extrude.made"],
    when: (f) => f.circles >= 1 && !f.region && !f.arrow && steps(f, "extrude") === 0,
    target: [{ region: true }],
    demo: { track: [[0, 60, 100], [0.4, 120, 66], [1, 120, 66]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "circle", fill: true } },
  },
  {
    id: "extrude",
    world: { kind: "pull", label: "drag away" },
    name: "Extrude",
    title: "Pull it into a solid",
    say: "Drag the arrow away from the sketch. Click on an empty spot to finish.",
    done: ["extrude.made"],
    when: (f) => f.arrow && steps(f, "extrude") === 0,
    target: [{ arrow: true }],
    demo: { track: [[0, 150, 100], [0.2, 150, 100], [0.7, 150, 42], [1, 150, 42]], hold: [{ from: 0.2, to: 0.7, button: "left" }], scene: { kind: "pull", what: "extrude" } },
  },
  {
    id: "diameter",
    world: { kind: "pull", label: "drag out or in" },
    name: "Change the diameter",
    title: "Change the diameter",
    say: "Click the side of the cylinder, then drag its arrow out to widen it or in to narrow it.",
    done: ["face.pulled"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1,
    target: [{ face: "side" }, { arrow: true }],
    demo: { track: [[0, 130, 100], [0.2, 150, 66], [0.3, 150, 66], [0.75, 178, 66], [1, 178, 66]], hold: [{ from: 0.1, to: 0.18, button: "left" }, { from: 0.3, to: 0.75, button: "left" }], scene: { kind: "pull", what: "diameter" } },
  },
  {
    id: "rim",
    world: { kind: "pull", label: "out: round, in: chamfer" },
    name: "Round or chamfer an edge",
    title: "Round or chamfer the top edge",
    say: "Click the edge round the top, then drag its arrow out for a round, or in for a chamfer.",
    done: ["rim.rounded"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1,
    target: [{ rim: true }, { arrow: true }],
    demo: { track: [[0, 150, 40], [0.1, 150, 40], [0.45, 120, 60], [0.55, 120, 60], [0.9, 170, 30], [1, 170, 30]], hold: [{ from: 0.1, to: 0.45, button: "left" }, { from: 0.55, to: 0.9, button: "left" }], scene: { kind: "rim" } },
  },
  {
    id: "faceSketch",
    world: { kind: "click", label: "click the side" },
    name: "Sketch on a face",
    title: "Start a sketch on the side",
    say: "Click the side of the cylinder, then choose Sketch in the bar that appears.",
    done: ["face.sketch", "face.circle"],
    when: (f) => f.bodies >= 1 && steps(f, "extrude") >= 1 && f.facePlanes === 0,
    target: [{ face: "side" }],
    demo: { track: [[0, 80, 100], [0.4, 128, 70], [1, 128, 70]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "pull", what: "side" } },
  },
  {
    id: "faceCircle",
    world: { kind: "circle", label: "click the middle, then click out" },
    name: "Draw on the face",
    title: "Draw another circle",
    say: "Right-click, open Sketch, pick Circle, and draw a small circle on the face.",
    done: ["face.circle"],
    when: (f) => f.facePlanes >= 1 && f.faceCircles === 0,
    demo: { track: [[0, 60, 90], [0.2, 100, 66], [0.3, 100, 66], [0.65, 124, 66], [1, 124, 66]], hold: [{ from: 0.25, to: 0.33, button: "left" }, { from: 0.68, to: 0.76, button: "left" }], scene: { kind: "circle" } },
  },
  {
    id: "through",
    world: { kind: "pull", label: "drag into the body" },
    name: "Extrude through",
    title: "Extrude it through the side",
    say: "Click inside the new circle, then drag its arrow into the cylinder, past the other side.",
    done: ["extrude.face"],
    when: (f) => f.faceCircles >= 1,
    target: [{ region: true }, { arrow: true }],
    demo: { track: [[0, 190, 70], [0.2, 190, 70], [0.8, 110, 70], [1, 110, 70]], hold: [{ from: 0.2, to: 0.8, button: "left" }], scene: { kind: "pull", what: "through" } },
  },
  {
    id: "history",
    world: { kind: "click", label: "click" },
    name: "Open the history",
    title: "Open the history",
    say: "Click the History icon at the upper left. Every step you made is listed there.",
    done: ["history.open"],
    satisfied: (f) => f.history,
    when: (f) => steps(f, "extrude") >= 1 && !f.history,
    target: [{ dom: ['[data-guide-part="history"]'] }],
    demo: { track: [[0, 120, 100], [0.4, 26, 24], [1, 26, 24]], hold: [{ from: 0.45, to: 0.52, button: "left" }], scene: { kind: "history" } },
  },
  {
    id: "rename",
    world: { kind: "click", label: "double-click the name" },
    name: "Rename a step",
    title: "Rename the sketch",
    say: "Double-click the name of a sketch or a body in the history and type a new one.",
    done: ["history.rename"],
    when: (f) => f.history,
    after: ["history"],
    demo: { track: still(120, 66), scene: { kind: "pill" } },
  },
  {
    id: "editNumber",
    world: { kind: "click", label: "click" },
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
  {
    id: "move",
    world: { kind: "pull", label: "drag an arrow" },
    name: "Move a body",
    title: "Move the body",
    say: "Click the body to pick it. Drag one arrow to slide along that axis. Shift-click two arrows, then drag, to slide in their plane.",
    done: ["body.moved"],
    when: (f) => f.bodies >= 1,
    target: [{ mover: "arrows" }],
    demo: { track: [[0, 120, 66], [0.1, 120, 66], [0.4, 170, 66], [0.55, 150, 100], [1, 150, 100]], hold: [{ from: 0.1, to: 0.4, button: "left" }, { from: 0.65, to: 0.95, button: "left" }], scene: { kind: "mover", what: "one" } },
  },
  {
    id: "turn",
    world: { kind: "pull", label: "drag a curved arrow" },
    name: "Rotate a body",
    title: "Rotate the body",
    say: "With the body picked, drag a curved arrow to turn it about that axis.",
    done: ["body.turned"],
    when: (f) => f.bodies >= 1,
    after: ["move"],
    target: [{ mover: "turns" }],
    demo: { track: [[0, 150, 40], [0.15, 150, 40], [0.8, 190, 80], [1, 190, 80]], hold: [{ from: 0.15, to: 0.8, button: "left" }], scene: { kind: "mover", what: "turn" } },
  },
];

/** the same lessons for a laptop's trackpad: what the hands do differs in the view (orbit, pan, zoom) and in the right click; the rest of the gestures are the same press and drag. The demonstrations have no mouse drawn. */
const TRACKPAD: readonly Lesson[] = MOUSE.map((l): Lesson => {
  const flat = (d: Demo): Demo => ({ track: d.track, scene: d.scene });
  switch (l.id) {
    case "orbit":
      return { ...l, say: "Press the trackpad down on an empty spot with one finger and drag, without letting go (or tap, then press and drag).", world: { kind: "orbit", label: "press and drag with one finger" }, demo: flat(l.demo) };
    case "pan":
      return { ...l, say: "Slide two fingers on the trackpad, as you would scroll a page.", world: { kind: "pan", label: "slide two fingers" }, demo: flat(l.demo) };
    case "zoom":
      return { ...l, say: "Pinch two fingers together or apart on the trackpad.", world: { kind: "zoom", label: "pinch" }, demo: { track: l.demo.track, scene: l.demo.scene } };
    case "ring":
    case "sketch":
      return { ...l, say: l.id === "ring" ? "Click with two fingers (or press the lower right corner) on an empty spot. Every tool is in the ring that opens." : l.say, world: l.world && l.id === "ring" ? { kind: "rightclick", label: "two-finger click" } : l.world, demo: flat(l.demo) };
    case "view3d":
      return { ...l, say: "The view is flat on the sketch. Press with one finger on an empty spot and drag a little, to see the circle in 3D. Then it can be pulled into a solid.", demo: flat(l.demo) };
    default:
      return { ...l, demo: flat(l.demo) };
  }
});

/** the lessons for a way of working (an empty list: the guide for it is not written yet) */
export const lessonsFor = (env: Env): readonly Lesson[] => (env === "mouse" ? MOUSE : env === "trackpad" ? TRACKPAD : []);
