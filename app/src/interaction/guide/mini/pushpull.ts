// The Push pull mini lesson (`dec_mini_lessons`, `in_3251`: "an exhaustive set of things that operation can do"): one chapter for each, each on a model made to show it. What is pulled is picked first (a click,
// or Shift-clicks for several), then Push pull is pressed in the menu. A pull makes its step as soon as the arrow is let go, so a chapter is finished when the operation is applied and kept (`kept:pull`).
import { applyStep, block, column, inBar, INWARD, onRing, XY, type Chapter, type Course, type Step, mm } from "./kit.ts";
import type { Demo, Target, WorldAnim } from "../lessons.ts";
import type { Facts } from "../facts.ts";
import { drawCircle, drawRectangle } from "../../../operation/build.ts";
import { nextId } from "../../../operation/scene.ts";
import type { Command } from "../../../operation/commands.ts";
import { run, scene, type Session } from "../../session.ts";
import { drawnRef, type Ref } from "../../../shared/ref.ts";
import type { Vec3 } from "../../../math/vec.ts";

// ---- the practice models ----
const add = (s: Session, c: Command): Session => run(s, c, { watchAll: true }); // (`watchAll`: a model is made all at once, before the kernel has answered)
const box = (s: Session): Session => block(s, 60, 40, 20);
const circle = (s: Session, plane: Ref, at: Vec3, r: number): Session => add(s, drawCircle(scene(s), plane, at, r).command);
const flatCircle = (s: Session): Session => circle(s, XY, [0, 0, 0], 20);
const twoCircles = (s: Session): Session => circle(circle(s, XY, [-22, 0, 0], 13), XY, [22, 0, 0], 13);
const rings = (s: Session): Session => circle(circle(s, XY, [0, 0, 0], 22), XY, [0, 0, 0], 11);
/** the block with a circle drawn on its top, on a sketch plane of its own */
const onTop = (s: Session): Session => {
  const plane = drawnRef("lessonplane");
  const out = add(box(s), { type: "addPart", part: { ref: plane, kind: "plane", origin: "drawn", plane: null, movable: true, at: [0, 0, 20], u: [1, 0, 0], v: [0, 1, 0] } } as Command);
  return circle(out, plane, [0, 0, 20], 11);
};
/** a low block and a tall one beside it, two bodies: the low one's top can be pulled level with the other's */
const pair = (s: Session): Session => {
  const tall = block(s, 24, 30, 26, [-20, 0, 0]);
  const fig = drawRectangle(scene(tall), XY, [2, -15, 0], [30, 15, 0], [1, 0, 0], [0, 1, 0]);
  const out = add(tall, fig.command);
  return add(out, { type: "addStep", step: { id: nextId(scene(out), "s"), type: "extrude", parts: fig.lines, params: { depth: 12, mode: "new" } } });
};
/** a plate with a round hole through it */
const holed = (s: Session): Session => {
  const rect = drawRectangle(scene(s), XY, [-30, -20, 0], [30, 20, 0], [1, 0, 0], [0, 1, 0]);
  const a = add(s, rect.command);
  const hole = drawCircle(scene(a), XY, [0, 0, 0], 11);
  const b = add(a, hole.command);
  return add(b, { type: "addStep", step: { id: nextId(scene(b), "s"), type: "extrude", parts: rect.lines, params: { depth: 14, holes: hole.circle } } });
};
/** the block, its height typed once before and so locked */
const locked = (s: Session): Session => {
  const out = box(s);
  const step = scene(out).steps.find((x) => x.type === "extrude")!;
  return add(out, { type: "setStepParams", id: step.id, params: { locked: 1 } });
};

// ---- places in them (the home view looks from +X +Y) ----
const TOP: readonly Vec3[] = [[0, 0, 20]];
const FRONT: readonly Vec3[] = [[0, 20, 10]];
const REGION: readonly Vec3[] = [[8, -6, 0]];
const LEFT: readonly Vec3[] = [[-22, 6, 0]];
const RIGHT: readonly Vec3[] = [[22, 6, 0]];
const BAND: readonly Vec3[] = [[11.5, 11.5, 0]];
const ON_TOP: readonly Vec3[] = [[4, 4, 20]];
const WALL: readonly Vec3[] = [[12.73, 12.73, 15]];
const HOLE: readonly Vec3[] = [[-7.8, -7.8, 11]];
const LOW: readonly Vec3[] = [[18, 4, 12]];

// ---- the steps ----
const open = (f: Facts): boolean => inBar(f, "pushpull", "extrude");
/** the menu, once what is to be pulled is picked */
const tool = (ready: (f: Facts) => boolean): Step[] => [
  { id: "item", title: "Pick Push pull", say: "Click Push pull in the menu.", how: "ring", when: (f) => !open(f) && onRing(f, "shape"), target: [{ ringItem: "op:pushpull" }] },
  { id: "group", title: "Open Shape", say: "Click Shape in the menu.", how: "ring", when: (f) => !open(f) && onRing(f, "root"), target: [{ ringItem: "shape" }] },
  { id: "ring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "menu", when: (f) => !open(f) && !f.ring.open && ready(f) },
];
const pick = (id: string, title: string, say: string, spot: readonly Vec3[], when: (f: Facts) => boolean): Step => ({ id, title, say, how: "click", when: (f) => !open(f) && !f.ring.open && when(f), target: [{ spot }] });
const pickTop = pick("face", "Pick a face", "Click the top of the block.", TOP, (f) => f.pick.faces === 0);
const pickCircle = pick("region", "Pick the circle", "Click inside the circle.", REGION, (f) => !f.region);
const faceTool = tool((f) => f.pick.faces >= 1);
const circleTool = tool((f) => f.region);
const ARROW: readonly Target[] = [{ tab: "handle" }, { arrow: true }];
/** the arrow, in the open operation; `inward`: the pictures of a push */
const drag = (title: string, say: string, inward = false, when: (f: Facts) => boolean = () => true, id = "drag"): Step => ({ id, title, say, how: "pull", stay: true, when: (f) => open(f) && f.arrow && !f.dragging && when(f), target: ARROW, ...(inward ? INWARD : {}) });
const keys = (...k: string[]): { demo: Demo; world: WorldAnim } => ({ demo: { track: [[0, 120, 66], [1, 120, 66]], scene: { kind: "keys", keys: k } }, world: { kind: "keys", keys: k } });
const type = (title: string, say: string, k: string, when: (f: Facts) => boolean = () => true): Step => ({ id: "type", title, say, how: "type", ...keys(k, "Enter"), stay: true, when: (f) => open(f) && when(f) });
const apply = (when: (f: Facts) => boolean = (f) => f.pending): Step => applyStep(["pushpull", "extrude"], when);

const chapter = (id: string, name: string, ops: readonly string[], build: Chapter["build"], steps: readonly Step[], wrong?: Chapter["wrong"], done: Chapter["done"] = ["kept:pull"]): Chapter => ({ id, name, ops, build, done, ...(wrong ? { wrong } : {}), steps });
const pushedIn = (say: string, typed?: readonly number[]): Chapter["wrong"] => ({ action: "added:pushin", say, ...(typed ? { mm: typed } : {}) });
const pushedOut = (say: string): Chapter["wrong"] => ({ action: "added:pushout", say });

export const PUSH_PULL: Course = {
  id: "push-pull",
  name: "Push pull",
  group: "Shape",
  chapters: [
    chapter("sketch", "Pull a sketch into a solid", ["extrude", "pushpull"], flatCircle, [
      apply(),
      drag("Pull it up", "Drag the upper arrow away from the circle."),
      ...circleTool,
      pickCircle,
    ]),

    chapter("face", "Pull a face", ["pushpull"], box, [
      apply(),
      drag("Pull the face", "Drag the arrow away from the block."),
      ...faceTool,
      pickTop,
    ], pushedIn("That pushed it in. Try again: drag the arrow away from the block.")),

    chapter("push", "Push a face in", ["pushpull"], box, [
      apply(),
      drag("Push the face", "Drag the arrow in, past the face.", true),
      ...faceTool,
      pickTop,
    ], pushedOut("That pulled it out. Try again: drag the arrow in, past the face.")),

    chapter("through", "Push right through", ["pushpull"], box, [
      apply(),
      drag("Take it all away", "Drag the arrow down, past the bottom of the block.", true),
      ...faceTool,
      pickTop,
    ], pushedOut("That pulled it out. Try again: drag the arrow down, past the bottom.")),

    chapter("type", "Type the thickness", ["pushpull"], box, [
      mm(type("Type the height", "Type 30, then press Enter.", "3"), [30]),
      ...faceTool,
      pickTop,
    ], pushedIn("That made it thinner. Try again: type 30.", [30])),

    chapter("minus", "A minus cuts inward", ["pushpull"], box, [
      mm(type("Type a cut", "Type -5, then press Enter.", "-"), [-5]),
      ...faceTool,
      pickTop,
    ], pushedOut("That made it thicker. Try again: type the minus first.")),

    chapter("faces", "Several faces at once", ["pushpull"], box, [
      apply(),
      drag("Pull both", "Drag the arrow away from the block."),
      ...tool((f) => f.pick.faces >= 2),
      pick("second", "Add a face", "Hold Shift and click the front face.", FRONT, (f) => f.pick.faces === 1),
      pickTop,
    ], pushedIn("That pushed them in. Try again: drag the arrow away from the block.")),

    chapter("both", "Both ways from a sketch", ["extrude"], flatCircle, [
      apply((f) => f.pending && !!f.bothWays),
      drag("Pull both ways", "Drag the upper arrow away from the circle.", false, (f) => !!f.bothWays),
      { id: "other", title: "Take both halves", say: "Hold Shift and click the lower arrow.", how: "click", stay: true, when: (f) => open(f) && !f.bothWays && f.half === "pull", target: [{ handle: "pull:in" }] },
      { id: "half", title: "Take one half", say: "Click the upper arrow once.", how: "click", stay: true, when: (f) => open(f) && !f.bothWays && f.half !== "pull", target: [{ handle: "pull" }] },
      ...circleTool,
      pickCircle,
    ], undefined, ["kept:both"]),

    chapter("cut", "Cut with a sketch", ["extrude"], onTop, [
      apply(),
      drag("Push it in", "Drag the lower arrow down, into the block.", true),
      ...circleTool,
      pick("region", "Pick the circle", "Click inside the circle.", ON_TOP, (f) => !f.region),
    ], pushedOut("That raised a boss. Try again: drag the lower arrow into the block.")),

    chapter("band", "A sketch with a hole in it", ["extrude"], rings, [
      apply(),
      drag("Pull up a tube", "Drag the upper arrow away from the circles."),
      ...circleTool,
      pick("region", "Pick the ring", "Click between the two circles.", BAND, (f) => !f.region),
    ]),

    chapter("sketches", "Two sketches at once", ["extrude"], twoCircles, [
      apply(),
      drag("Pull both", "Drag the upper arrow away from the circles."),
      ...tool((f) => f.picked >= 2),
      pick("second", "Add the other", "Hold Shift and click inside the other circle.", RIGHT, (f) => f.picked === 1),
      pick("region", "Pick a circle", "Click inside the left circle.", LEFT, (f) => f.picked === 0),
    ]),

    chapter("diameter", "A round side", ["pushpull"], (s) => column(s, 18, 30), [
      apply(),
      drag("Widen the post", "Drag the arrow away from the post."),
      ...faceTool,
      pick("wall", "Pick the wall", "Click the round side of the post.", WALL, (f) => f.pick.faces === 0),
    ]),

    chapter("hole", "Resize a hole", ["pushpull"], holed, [
      mm(type("Type the diameter", "Type 30, then press Enter.", "3"), [30]),
      ...faceTool,
      pick("wall", "Pick the hole", "Click the wall inside the hole.", HOLE, (f) => f.pick.faces === 0),
    ]),

    chapter("flush", "Stop flush with another body", ["pushpull"], pair, [
      apply((f) => f.pending && Math.abs((f.pushed ?? 0) - 52) < 0.01),
      drag("Meet the taller block", "Drag the arrow up until it snaps level with the tall block."),
      ...faceTool,
      pick("face", "Pick the low top", "Click the top of the low block.", LOW, (f) => f.pick.faces === 0),
    ]),

    chapter("unlock", "Free a locked size", ["pushpull"], locked, [
      apply(),
      drag("Now it moves", "Drag the arrow away from the block.", false, (f) => !f.steps.some((x) => x.locked)),
      { id: "lock", title: "Unlock the size", say: "Click the lock by the number.", how: "click", stay: true, when: (f) => open(f) && !!f.lockSaid && f.steps.some((x) => !!x.locked), target: [{ dom: ['[data-lock="0"]'] }] },
      drag("Try the locked arrow", "Drag the arrow. The typed height is locked.", false, (f) => f.steps.some((x) => !!x.locked), "try"),
      ...faceTool,
      pickTop,
    ], pushedIn("That made it thinner. Try again: drag the arrow away from the block.")),

    chapter("later", "Change it from the History", ["extrude"], box, [
      mm(type("Type the new height", "Type 20+15, then press Enter. A sum works.", "2", (f) => f.arrow), ["20+15"]),
      { id: "pencil", title: "Open the step again", say: "Click the pencil next to the extrusion.", how: "click", when: (f) => !open(f) && f.panel === "history", target: [{ dom: ['[data-step-kind="body"] [data-guide-part="numbers"]'] }] },
      { id: "history", title: "Open the History", say: "Click the History button.", how: "click", when: (f) => !open(f) && f.panel !== "history", target: [{ dom: ['[data-guide-part="history"]'] }] },
    ]),
  ],
};
