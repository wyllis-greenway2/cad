// The mini lesson of loft and sweep (`dec_mini_lessons`, `in_3251`: every thing the operation can do). Loft: two or three outlines that are not on one middle, smooth or ruled, outlines with
// different numbers of sides, start points, distances, a hollow one, and a loft opened again. Sweep: a path the shape does not sit on, placed on the path or kept where it is drawn, a hollow
// shape, and a sweep opened again. Things are picked first (click, then Shift and click), then the operation is taken from the menu.
import { block, inBar, lastStep, onRing, points, stepNum, XY, type Chapter, type Course, type Must, type Step } from "./kit.ts";
import type { Facts } from "../facts.ts";
import { drawArc, drawChain, drawCircle, drawPolygon } from "../../../operation/build.ts";
import { figureParams, nextId, type Scene } from "../../../operation/scene.ts";
import type { Command } from "../../../operation/commands.ts";
import { drawnRef, type Ref } from "../../../shared/ref.ts";
import type { Vec3 } from "../../../math/vec.ts";
import { run, scene, type Session } from "../../session.ts";

// (`watchAll`: a step is taken though the kernel is still working on the one before; a practice model is made all at once)
const add = (s: Session, f: (sc: Scene) => Command): Session => run(s, f(scene(s)), { watchAll: true });

// ---- outlines on planes of their own ----
interface Outline { at: Vec3; r: number; /** 0: a circle */ sides: number; /** where the first corner stands */ first?: number; /** a circle inside it: the outline is a ring */ hole?: number }
const planeRef = (i: number): Ref => drawnRef(`loftplane${i}`);
/** the outlines, each on a level plane of its own (the floor for one at height 0) */
const outlines = (list: readonly Outline[]) => (s0: Session): Session => list.reduce((s, o, i) => {
  let out = s, plane: Ref = XY;
  if (o.at[2] !== 0) {
    plane = planeRef(i);
    out = run(out, { type: "addPart", part: { ref: plane, kind: "plane", origin: "drawn", plane: null, movable: true, at: [0, 0, o.at[2]], u: [1, 0, 0], v: [0, 1, 0] } } as Command, { watchAll: true });
  }
  out = add(out, (sc) => (o.sides ? drawPolygon(sc, plane, o.at, o.r, o.sides, o.first ?? 0, [1, 0, 0], [0, 1, 0]) : drawCircle(sc, plane, o.at, o.r)).command);
  return o.hole ? add(out, (sc) => drawCircle(sc, plane, o.at, o.hole!).command) : out;
}, s0);

// ---- taking the tool from the menu, with the things picked first ----
/** right-click, Shape, then the item (`ready`: what is to be picked is picked) */
function take(op: "loft" | "sweep", name: string, ready: (f: Facts) => boolean): Step[] {
  const away = (f: Facts): boolean => !inBar(f, op);
  return [
    { id: "item", title: `Pick ${name}`, say: `Click ${name} in the menu.`, how: "ring", when: (f) => away(f) && onRing(f, "shape") && ready(f), target: [{ ringItem: `op:${op}` }] },
    { id: "group", title: "Open Shape", say: "Click Shape in the menu.", how: "ring", when: (f) => away(f) && onRing(f, "root") && ready(f), target: [{ ringItem: "shape" }] },
    { id: "ring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "menu", when: (f) => away(f) && !f.ring.open && ready(f) },
  ];
}
const finish = (op: "loft" | "sweep", when: (f: Facts) => boolean = () => true): Step => ({ id: "apply", title: "Make it", say: "Click an empty spot.", how: "space", when: (f) => inBar(f, op) && !!f.options?.length && when(f) && !f.dragging });
/** a choice of the bottom bar that is on */
const on = (f: Facts, id: string): boolean => !!f.options?.includes(id);
const chip = (group: "Loft" | "Sweep", id: string) => [{ dom: [`[data-guide-choice="${group}:${id}"]`] }] as const;
const press = (id: string, title: string, say: string, when: (f: Facts) => boolean, group: "Loft" | "Sweep", c: string): Step => ({ id, title, say, how: "click", when, target: chip(group, c) });

// ---- picking ----
/** one thing to pick: what it is called and the place to click */
interface Pick { /** the sentence, whole, so it is one entry to translate (Shift for all but the first) */ say: string; spot: Vec3 }
/** the picks in order, one step each: the first by a click, the others with Shift held; a pick beyond them is taken back by Esc */
function picks(op: "loft" | "sweep", list: readonly Pick[]): Step[] {
  return list.map((p, i): Step => ({
    id: `pick${i}`,
    title: i ? "Add the next" : "Pick the first",
    say: p.say,
    how: "click",
    when: (f) => !inBar(f, op) && !f.ring.open && f.picked === i,
    target: [{ spot: [p.spot] }],
  })).reverse();
}
/** too much is picked (or the menu stands open over the wrong picks): all is let go */
const letGoStep = (op: "loft" | "sweep", n: number): Step => ({ id: "over", title: "Start again", say: "Press Esc to let go of the picks.", how: "type", stay: true, when: (f) => !inBar(f, op) && f.picked > n });
/** a piece of the model was undone */
const redo = (op: "loft" | "sweep"): Step => ({ id: "redo", title: "Bring it back", say: "Press Ctrl+Y to bring it back.", how: "type", stay: true, when: (f) => !!f.redoable && !inBar(f, op), target: [{ dom: ['[data-guide-part="redo"]'] }] });
/** another operation or tool is in the bar */
const away = (op: "loft" | "sweep"): Step => ({ id: "away", title: "Put this away first", say: "Press Esc.", how: "type", stay: true, when: (f) => f.bar !== null && !inBar(f, op) });
const flat = (op: "loft" | "sweep"): Step => ({ id: "flat", title: "Turn the view back", say: "The view is flat. Drag the view to turn it.", how: "orbit", stay: true, when: (f) => f.straight && !inBar(f, op) });
// (a line of the path picked first brings up its bubbles over the shape: the shape is picked first, the path after)
const shapeFirst: Step = { id: "shape", title: "The shape first", say: "Press Esc, then click the shape first.", how: "type", stay: true, when: (f) => !inBar(f, "sweep") && f.picked > 0 && !f.region && !f.circlesPicked };
const picked = (op: "loft" | "sweep", list: readonly Pick[], name: string): Step[] => [redo(op), flat(op), ...(op === "sweep" ? [shapeFirst] : []), ...take(op, name, (f) => f.picked === list.length), ...picks(op, list), letGoStep(op, list.length), away(op)];
/** the bar was opened and cannot make anything from what is picked: put it away and pick first */
const short = (op: "loft" | "sweep"): Step => ({ id: "short", title: "Pick first", say: "Press Esc, then pick the shapes.", how: "type", stay: true, when: (f) => inBar(f, op) && !f.options?.length });

// ---- loft ----
const BIG: Outline = { at: [0, 0, 0], r: 22, sides: 0 };
const two = outlines([BIG, { at: [18, 0, 40], r: 10, sides: 0 }]);
const TWO: Pick[] = [{ say: "Click the big circle.", spot: [-12, -8, 0] }, { say: "Hold Shift and click the small circle.", spot: [18, 2, 40] }];
/** three circles off one another, for the loft that is opened again */
const rounds = outlines([{ at: [0, 0, 0], r: 18, sides: 0 }, { at: [20, 8, 28], r: 7, sides: 0 }, { at: [-4, 0, 56], r: 13, sides: 0 }]);
/** a circle, a hexagon and a square, none above another */
const three = outlines([{ at: [0, 0, 0], r: 20, sides: 0 }, { at: [18, 8, 30], r: 10, sides: 6 }, { at: [-4, 0, 58], r: 15, sides: 4 }]);
const THREE: Pick[] = [{ say: "Click the circle.", spot: [-10, -9, 0] }, { say: "Hold Shift and click the hexagon.", spot: [18, 8, 30] }, { say: "Hold Shift and click the square.", spot: [-4, -3, 58] }];
const mixed = outlines([{ at: [0, 0, 0], r: 22, sides: 0 }, { at: [14, 6, 40], r: 13, sides: 6 }]);
const MIXED: Pick[] = [{ say: "Click the circle.", spot: [-12, -8, 0] }, { say: "Hold Shift and click the hexagon.", spot: [14, 6, 40] }];
const tube = outlines([{ at: [0, 0, 0], r: 22, sides: 0, hole: 14 }, { at: [16, 0, 45], r: 14, sides: 0, hole: 8 }]);
const TUBE: Pick[] = [{ say: "Click the big ring.", spot: [13, -13, 0] }, { say: "Hold Shift and click the small ring.", spot: [24, -8, 45] }];
const apart = outlines([{ at: [2, -8, 0], r: 18, sides: 0 }, { at: [26, 0, 30], r: 10, sides: 0 }]);
const APART: Pick[] = [{ say: "Click the big circle.", spot: [14, -18, 0] }, { say: "Hold Shift and click the small circle.", spot: [26, 2, 30] }];
/** a loft through three outlines already made straight (with two, smooth and ruled are the same shape), so it can be opened again */
const madeLoft = (s0: Session): Session => {
  const s = rounds(s0);
  const [a, ...rest] = Object.values(scene(s).parts).filter((p) => p.kind === "circle" && p.origin === "drawn").map((p) => ({ outer: [p.ref], holes: [] }));
  return run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "loft", parts: a!.outer, params: { ...figureParams([a!, ...rest]), ruled: 1 } } }, { watchAll: true });
};
const loftChapter = (id: string, name: string, build: (s: Session) => Session, list: readonly Pick[], own: readonly Step[] = [], done: Chapter["done"] = ["added:loft"]): Chapter => ({
  id,
  name,
  ops: ["loft"],
  build,
  done,
  steps: [...own, finish("loft"), short("loft"), ...picked("loft", list, "Loft")],
});

const LOFTS: readonly Chapter[] = [
  loftChapter("loft", "Loft two shapes", two, TWO),
  loftChapter("sides", "Match different sides", mixed, MIXED, [
    finish("loft", (f) => on(f, "split")),
    press("split", "Split to match", "The sides differ. Click Split to match.", (f) => inBar(f, "loft") && !on(f, "split"), "Loft", "split"),
  ]),
  loftChapter("three", "Loft through three, smooth or ruled", three, THREE, [
    finish("loft", (f) => on(f, "split") && on(f, "ruled")),
    press("split", "Split to match", "The sides differ. Click Split to match.", (f) => inBar(f, "loft") && !on(f, "split"), "Loft", "split"),
    press("ruled", "Make it straight", "It is smooth now. Click Ruled.", (f) => inBar(f, "loft") && on(f, "split") && on(f, "smooth"), "Loft", "ruled"),
  ]),
  loftChapter("gap", "Set the distance", apart, APART, [
    finish("loft", (f) => on(f, "straight") && on(f, "gap")),
    { mm: [60], id: "type", title: "Type the distance", say: "Click the number between them, type 60, press Enter.", how: "type", stay: true, when: (f) => inBar(f, "loft") && on(f, "straight") && !on(f, "gap"), target: [{ dom: ['input[data-chip-index="10"]'] }] },
    press("straight", "Measure straight", "Click Straight line.", (f) => inBar(f, "loft") && on(f, "normal") && !on(f, "gap"), "Loft", "straight"),
  ]),
  loftChapter("tube", "Loft a hollow shape", tube, TUBE),
  {
    id: "again",
    name: "Change a loft later",
    ops: ["loft"],
    build: madeLoft,
    done: ["used:loft"],
    steps: [
      redo("loft"),
      finish("loft", (f) => on(f, "smooth")),
      press("smooth", "Make it smooth", "Click Smooth at the bottom.", (f) => inBar(f, "loft") && on(f, "ruled"), "Loft", "smooth"),
      { id: "pencil", title: "Open the step", say: "Click the pencil beside the loft.", how: "click", when: (f) => !inBar(f, "loft") && f.history, target: [{ dom: ['[data-step] [data-guide-part="numbers"]'] }] },
      { id: "list", title: "Open History", say: "Click History.", how: "click", when: (f) => !inBar(f, "loft") && !f.history, target: [{ dom: ['[data-guide-part="history"]'] }] },
    ],
  },
];

// ---- sweep ----
/** the path: straight, a tight bend one way, a wide bend the other (all on the floor), the start at its left end */
const X0 = -50, Y0 = -30;
const path = (s: Session): Session => {
  const p = (x: number, y: number): Vec3 => [X0 + x, Y0 + y, 0];
  let out = add(s, (sc) => drawChain(sc, XY, [p(0, 0), p(25, 0)], false, { reuse: true }).command);
  out = add(out, (sc) => drawArc(sc, XY, p(25, 0), p(46.21, 8.79), p(55, 30), [0, 0, 1])!.command);
  return add(out, (sc) => drawArc(sc, XY, p(55, 30), p(68.18, 61.82), p(100, 75), [0, 0, 1])!.command);
};
/** the shape on an upright plane square to the path's start, `side` mm off it */
const shaped = (side: number, ...radii: number[]) => (s: Session): Session => {
  let out = path(s);
  out = run(out, { type: "addPart", part: { ref: drawnRef("sweepplane"), kind: "plane", origin: "drawn", plane: null, movable: true, at: [X0, 0, 0], u: [0, 1, 0], v: [0, 0, 1] } } as Command, { watchAll: true });
  for (const r of radii) out = add(out, (sc) => drawCircle(sc, drawnRef("sweepplane"), [X0, Y0 + side, 0], r).command);
  return out;
};
const PATH: Pick[] = [
  { say: "Hold Shift and click the first line.", spot: [X0 + 12, Y0, 0] },
  { say: "Hold Shift and click the next curve.", spot: [X0 + 46.21, Y0 + 8.79, 0] },
  { say: "Hold Shift and click the last curve.", spot: [X0 + 68.18, Y0 + 61.82, 0] },
];
const off = 24;
const shapePick = (say: string, r: number): Pick => ({ say, spot: [X0, Y0 - off, r] });
const SWEPT: Pick[] = [shapePick("Click inside the circle.", 3), ...PATH];
const PIPE: Pick[] = [shapePick("Click the ring.", 7.5), ...PATH];
const sweepShape = shaped(-off, 9);
const sweepChapter = (id: string, name: string, build: (s: Session) => Session, list: readonly Pick[], own: readonly Step[] = []): Chapter => ({
  id,
  name,
  ops: ["sweep"],
  build,
  done: ["added:sweep"],
  steps: [...own, finish("sweep"), short("sweep"), ...picked("sweep", list, "Sweep")],
});
const madeSweep = (s0: Session): Session => {
  const s = sweepShape(s0);
  const sc = scene(s);
  const circle = Object.values(sc.parts).find((p) => p.kind === "circle" && p.origin === "drawn")!;
  const lines = Object.values(sc.parts).filter((p) => p.kind === "line" && p.origin === "drawn").map((p) => p.ref);
  return run(s, { type: "addStep", step: { id: nextId(sc, "s"), type: "sweep", parts: [circle.ref], params: { path: lines.join(","), place: "path" } } }, { watchAll: true });
};

// a groove: the path lies on the top of a block and the shape stands at its start, so the sweep cuts
const TOP = 12;
const groove = (s0: Session): Session => {
  let out = block(s0, 100, 80, TOP);
  const top = drawnRef("sweeptop"), end = drawnRef("sweepend");
  const plane = (ref: Ref, at: Vec3, u: Vec3, v: Vec3): Session => run(out, { type: "addPart", part: { ref, kind: "plane", origin: "drawn", plane: null, movable: true, at, u, v } } as Command, { watchAll: true });
  out = plane(top, [0, 0, TOP], [1, 0, 0], [0, 1, 0]);
  out = add(out, (sc) => drawChain(sc, top, [[-40, -20, TOP], [-10, -20, TOP]], false, { reuse: true }).command);
  out = add(out, (sc) => drawArc(sc, top, [-10, -20, TOP], [11.21, -11.21, TOP], [20, 10, TOP], [0, 0, 1])!.command);
  out = plane(end, [-40, 0, TOP], [0, 1, 0], [0, 0, 1]);
  return add(out, (sc) => drawCircle(sc, end, [-40, -20, TOP], 6).command);
};
const GROOVE: Pick[] = [
  { say: "Click inside the circle.", spot: [-40, -20, TOP + 3] },
  { say: "Hold Shift and click the line.", spot: [-25, -20, TOP] },
  { say: "Hold Shift and click the curve.", spot: [11.21, -11.21, TOP] },
];

const SWEEPS: readonly Chapter[] = [
  sweepChapter("sweep", "Sweep along a path", sweepShape, SWEPT),
  sweepChapter("stay", "Keep the shape where it is", sweepShape, SWEPT, [
    finish("sweep", (f) => on(f, "sketch")),
    press("from", "Keep it where it is", "The circle jumped onto the line. Click From the sketch.", (f) => inBar(f, "sweep") && on(f, "path"), "Sweep", "sketch"),
  ]),
  sweepChapter("pipe", "Sweep a pipe", shaped(-off, 9, 6), PIPE),
  { ...sweepChapter("groove", "Cut a groove", groove, GROOVE), done: ["added:sweep"] },
  {
    id: "again-sweep",
    name: "Change a sweep later",
    ops: ["sweep"],
    build: madeSweep,
    done: ["used:sweep"],
    steps: [
      redo("sweep"),
      finish("sweep", (f) => on(f, "sketch")),
      press("from", "Move it off the line", "Click From the sketch.", (f) => inBar(f, "sweep") && on(f, "path"), "Sweep", "sketch"),
      { id: "pencil", title: "Open the step", say: "Click the pencil beside the sweep.", how: "click", when: (f) => !inBar(f, "sweep") && f.history, target: [{ dom: ['[data-step] [data-guide-part="numbers"]'] }] },
      { id: "list", title: "Open History", say: "Click History.", how: "click", when: (f) => !inBar(f, "sweep") && !f.history, target: [{ dom: ['[data-guide-part="history"]'] }] },
    ],
  },
];

// ---- what a loft or a sweep must come out as ----
const sweptFrom: Must = { ok: (f) => lastStep(f, "sweep")?.params?.place === "sketch", say: "The shape is on the line. Try again: click From the sketch." };
const MUST: Readonly<Record<string, Must>> = {
  three: { ok: (f) => stepNum(f, "loft", "ruled") === 1, say: "That loft is smooth. Try again: click Ruled." },
  gap: { mm: [60], ok: (f) => points(f).some((a) => points(f).some((b) => Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - 60) < 0.5)) || points(f).some(([, , z]) => Math.abs(z - 60) < 0.5), say: "The distance was not changed. Try again: type 60." },
  again: { ok: (f) => stepNum(f, "loft", "ruled") !== 1 },
  stay: sweptFrom,
  "again-sweep": sweptFrom,
};

export const LOFT_SWEEP: Course = {
  id: "loft-sweep",
  name: "Loft and sweep",
  group: "Shape",
  chapters: [...LOFTS, ...SWEEPS].map((c) => (MUST[c.id] ? { ...c, must: MUST[c.id]! } : c)),
};
