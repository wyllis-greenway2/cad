// What the guide knows of the page (`dec_learn_guide`): a small plain record of facts, made again each picture from the app's state (`read.ts`), and the actions a change of them shows. Pure: two records in, the actions out.
// A lesson is finished by an action (`ActionId`), and every action has one place that says it happened: either `observe` below (a fact changed) or an `emit` at the one place in the app that knows it (the view's drag, a key), listed in `ACTIONS`.
// So when the app changes, the guide changes in one of two named places, and `read.ts` and the intents tapped in `learn.ts` are the two places that name them.

export interface StepFact {
  id: string;
  kind: string;
  /** a round's `fillet` or `chamfer` */ mode?: string;
}
export interface Facts {
  /** the right-click ring: open, and whose items it shows (`root`, or a group's id such as `sketch`) */
  ring: { open: boolean; level: string };
  /** the view is flat on a plane (a pane or an X Y Z button turned it there, or sketching turned it) */
  straight: boolean;
  /** sketch mode is on (the Exit sketch button stands at the bottom) */
  sketching: boolean;
  /** the id of the tool armed (null: none) */
  tool: string | null;
  /** circles drawn, on any plane, and on planes that sit on a body's face */
  circles: number;
  faceCircles: number;
  /** sketch planes begun on a body's face */
  facePlanes: number;
  /** a closed part of a drawing is picked */
  region: boolean;
  /** an arrow to pull stands (an operation is open with one) */
  arrow: boolean;
  /** what is picked on a body: a face, edges, the whole body */
  pick: { whole: boolean; faces: number; edges: number };
  steps: readonly StepFact[];
  bodies: number;
  /** the step list is showing */
  history: boolean;
  /** a number is being typed, or a handle is being dragged: nothing is put in front of the hands */
  busy: boolean;
}

/** every thing a lesson can wait for; `observed` ones are found by `observe`, `emitted` ones are said by the one place that knows them (the note says where) */
export const ACTIONS = {
  "view.orbit": { how: "emitted", where: "the orbit intent (a drag of the view), counted in `learn.ts`" },
  "view.pan": { how: "emitted", where: "intents: pan" },
  "view.zoom": { how: "emitted", where: "the zoom intent" },
  "sketch.exit": { how: "observed", where: "sketch mode is left (Exit sketch)" },
  "face.picked": { how: "observed", where: "a face of a body is picked" },
  "edge.picked": { how: "observed", where: "an edge of a body is picked" },
  "face.ring": { how: "observed", where: "the ring opens while a face is picked" },
  "face.pencil": { how: "observed", where: "the Sketch group opens while a face is picked" },
  "face.tool": { how: "observed", where: "the Circle tool is armed on a sketch of a body's face" },
  "view.free": { how: "observed", where: "the view leaves a flat view square to a plane" },
  "plane.chosen": { how: "observed", where: "the view turns square to a plane (a click on a pane, the X Y Z buttons)" },
  "ring.open": { how: "observed", where: "the ring opens" },
  "ring.sketch": { how: "observed", where: "the ring shows the Sketch group" },
  "tool.circle": { how: "observed", where: "the Circle tool is armed" },
  "circle.drawn": { how: "observed", where: "a circle is added to a drawing" },
  "region.picked": { how: "observed", where: "a closed part of a drawing is picked" },
  "extrude.made": { how: "observed", where: "an Extrude step is added" },
  "extrude.face": { how: "observed", where: "an Extrude step is added while a circle stands on a sketch on a body's face" },
  "face.pulled": { how: "observed", where: "a Push / pull step is added (a face or wall dragged)" },
  "rim.rounded": { how: "observed", where: "a Round step is added (a fillet or a chamfer)" },
  "face.sketch": { how: "observed", where: "a sketch plane is begun on a body's face" },
  "face.circle": { how: "observed", where: "a circle is added to a drawing on a body's face" },
  "history.open": { how: "observed", where: "the step list is shown" },
  "history.rename": { how: "emitted", where: "the rename intent (a step or a sketch renamed in the History list)" },
  "history.number": { how: "emitted", where: "the stepSet intent (a number of a step typed over in the History list)" },
  "undo.used": { how: "emitted", where: "the undo intent (Ctrl+Z or the Undo button)" },
  "redo.used": { how: "emitted", where: "the redo intent (Ctrl+Y or the Redo button)" },
  "body.picked": { how: "observed", where: "a whole body is picked (the mover orb comes)" },
  "body.moved": { how: "observed", where: "a Move step is added" },
  "body.turned": { how: "observed", where: "a Turn step is added" },
} as const;
export type ActionId = keyof typeof ACTIONS;

const count = (f: Facts, kind: string, mode?: string): number =>
  f.steps.filter((s) => s.kind === kind && (mode === undefined || s.mode === mode)).length;

/** the actions that going from `prev` to `cur` shows (none on the first picture, so a model that is opened does not count as something done) */
export function observe(prev: Facts | null, cur: Facts): ActionId[] {
  if (!prev) return [];
  const out: ActionId[] = [];
  const up = (a: number, b: number) => b > a;
  if (!prev.ring.open && cur.ring.open) out.push("ring.open");
  if (!prev.straight && cur.straight) out.push("plane.chosen");
  if (prev.straight && !cur.straight) out.push("view.free");
  if (prev.sketching && !cur.sketching) out.push("sketch.exit");
  if (cur.pick.faces > prev.pick.faces) out.push("face.picked");
  if (cur.pick.edges > prev.pick.edges) out.push("edge.picked");
  if (!prev.ring.open && cur.ring.open && cur.pick.faces > 0) out.push("face.ring");
  if (cur.ring.open && cur.ring.level === "sketch" && !(prev.ring.open && prev.ring.level === "sketch") && cur.pick.faces > 0) out.push("face.pencil");
  if (cur.tool === "circle" && prev.tool !== "circle" && cur.facePlanes > 0) out.push("face.tool");
  if (cur.ring.open && cur.ring.level === "sketch" && !(prev.ring.open && prev.ring.level === "sketch")) out.push("ring.sketch");
  if (cur.tool === "circle" && prev.tool !== "circle") out.push("tool.circle");
  if (up(prev.circles, cur.circles)) out.push("circle.drawn");
  if (up(prev.faceCircles, cur.faceCircles)) out.push("face.circle");
  if (!prev.region && cur.region) out.push("region.picked");
  if (up(count(prev, "extrude"), count(cur, "extrude"))) out.push("extrude.made");
  if (up(count(prev, "extrude"), count(cur, "extrude")) && cur.faceCircles > 0) out.push("extrude.face");
  if (up(count(prev, "push"), count(cur, "push"))) out.push("face.pulled");
  if (up(count(prev, "round"), count(cur, "round"))) out.push("rim.rounded");
  if (up(prev.facePlanes, cur.facePlanes)) out.push("face.sketch");
  if (!prev.history && cur.history) out.push("history.open");
  if (!prev.pick.whole && cur.pick.whole) out.push("body.picked");
  if (up(count(prev, "move"), count(cur, "move"))) out.push("body.moved");
  if (up(count(prev, "turn"), count(cur, "turn"))) out.push("body.turned");
  return out;
}
