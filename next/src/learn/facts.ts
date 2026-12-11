// What the guide knows of the page (`dec_learn_guide`): a small plain record of facts, made again each picture from the controllers (`app/learnwire.ts`), and the actions a change of them shows. Pure: two records in, the actions out.
// A lesson is finished by an action (`ActionId`), and every action has one place that says it happened: either `observe` below (a fact changed) or an `emit` at the one place in the app that knows it (the view's drag, a key), listed in `ACTIONS`.
// So when the app changes, the guide changes in one of two named places, and `dev/learn-check.ts` shows which lesson or action lost its footing.

export interface StepFact {
  id: string;
  kind: string;
  /** a round's `fillet` or `chamfer` */ mode?: string;
}
export interface Facts {
  /** the right-click ring: open, and whose items it shows (`root`, or a group's id such as `group:sketch`) */
  ring: { open: boolean; level: string };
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
export const NOTHING: Facts = {
  ring: { open: false, level: "root" },
  tool: null,
  circles: 0,
  faceCircles: 0,
  facePlanes: 0,
  region: false,
  arrow: false,
  pick: { whole: false, faces: 0, edges: 0 },
  steps: [],
  bodies: 0,
  history: false,
  busy: false,
};

/** every thing a lesson can wait for; `observed` ones are found by `observe`, `emitted` ones are said by the one place that knows them (the note says where) */
export const ACTIONS = {
  "view.orbit": { how: "emitted", where: "view/input.ts intents: orbit (a drag of the view), counted in `app/learnwire.ts` `tap`" },
  "view.pan": { how: "emitted", where: "intents: pan" },
  "view.zoom": { how: "emitted", where: "intents: zoom and gesture" },
  "plane.chosen": { how: "emitted", where: "a click on a pane turns the view straight to its plane; the X, Y, Z buttons" },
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
  "history.rename": { how: "emitted", where: "a step is renamed in the step list (not built yet)" },
  "history.number": { how: "emitted", where: "a number of a sketch step is typed over in the step list" },
  "undo.used": { how: "emitted", where: "app/keys.ts: Ctrl+Z" },
  "redo.used": { how: "emitted", where: "app/keys.ts: Ctrl+Y" },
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
  if (cur.ring.open && cur.ring.level === "group:sketch" && !(prev.ring.open && prev.ring.level === "group:sketch")) out.push("ring.sketch");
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
