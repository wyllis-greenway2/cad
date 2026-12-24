// The mini lessons of the Move and repeat group (`dec_mini_lessons`): each chapter has a practice model of blocks and columns built from fixed numbers.
import { XY, applyStep, block, free, fromRing, inBar, lastStep, type Chapter, type Course, type Step } from "./kit.ts";
import type { Facts } from "../facts.ts";
import type { Target } from "../lessons.ts";
import type { Vec3 } from "../../../math/vec.ts";
import { run, scene } from "../../session.ts";
import { drawChain, drawCircle, drawRectangle } from "../../../operation/build.ts";
import { mateRelation } from "../../../operation/mates.ts";
import type { Ref } from "../../../shared/ref.ts";

/** the middle of the top of a block that stands at `x` and is `h` high (the top is seen from the home view, whichever way the sides face) */
const top = (x: number, h: number): Target => ({ spot: [[x, 0, h] as Vec3] });
const has = (f: Facts, name: string): boolean => !!f.things?.includes(name);
/** double-click a body to take all of it */
const takeBody = (say: string, at: Target, when: (f: Facts) => boolean = (f) => free(f) && !f.pick.whole): Step => ({ id: "body", title: "Pick the block", say, how: "dblclick", when, target: [at] });

type Base = Parameters<Chapter["build"]>[0];
/**
 * Two bodies are pulled up in one command: the page's kernel answers later, and a second step made while it is still answering is refused (`session.ts` `run`). So the figures are drawn first and both extrusions go
 * in one batch, under step ids of their own, which name the bodies too (`x_` and the step).
 */
function pair(base: Base, draw: readonly [(s: Base) => { command: Parameters<typeof run>[1]; parts: readonly string[] }, number][]): Base {
  let s = base;
  const steps = draw.map(([figure, depth], i) => {
    const f = figure(s);
    s = run(s, f.command);
    return { type: "addStep" as const, step: { id: `s_10${i + 1}`, type: "extrude" as const, parts: f.parts as never, params: { depth } } };
  });
  return run(s, { type: "batch", commands: steps });
}
const square = (x: number, size: number) => (s: Base) => { const f = drawRectangle(scene(s), XY, [x - size / 2, -size / 2, 0], [x + size / 2, size / 2, 0], [1, 0, 0], [0, 1, 0]); return { command: f.command, parts: f.lines }; };
const ring = (x: number, radius: number) => (s: Base) => { const f = drawCircle(scene(s), XY, [x, 0, 0], radius); return { command: f.command, parts: [f.circle] }; };
const one = (s: Base) => block(s, 40, 30, 20);

const moveBody: Chapter = {
  id: "move",
  name: "Move a body",
  ops: ["move"],
  build: one,
  done: ["added:move"],
  steps: [
    applyStep(["move"]),
    { id: "drag", title: "Move it", say: "Drag one of the arrows.", how: "pull", stay: true, when: (f) => f.mover === "move", target: [{ mover: "arrows" }] },
    takeBody("Double-click the block.", top(0, 20)),
  ],
};
const rotateBody: Chapter = {
  id: "rotate",
  name: "Rotate a body",
  ops: ["rotate"],
  build: one,
  done: ["added:turn"],
  steps: [
    applyStep(["rotate"]),
    { id: "drag", title: "Turn it", say: "Drag one of the curved arrows.", how: "pull", stay: true, when: (f) => f.mover === "rotate", target: [{ mover: "turns" }] },
    ...fromRing((f) => f.pick.whole, "place", "Move", "op:rotate", "Rotate", ["rotate"]),
    takeBody("Double-click the block.", top(0, 20)),
  ],
};
const EDGE: Target = { spot: [[20, -15, 20], [20, 15, 20]] };
const moveEdge: Chapter = {
  id: "edge",
  name: "Move an edge",
  ops: ["move"],
  build: one,
  done: ["added:move", "added:reshape", "used:move"],
  must: { ok: (f) => !lastStep(f, "move")?.made?.some((r) => r.startsWith("b/") && r.endsWith("/o")), say: "That moved the whole block. Try again: click one edge first." },
  steps: [
    applyStep(["move"]),
    { id: "drag", title: "Reshape the block", say: "Drag an arrow. The edge goes with it.", how: "pull", stay: true, when: (f) => inBar(f, "move"), target: [{ mover: "arrows" }] },
    ...fromRing((f) => f.pick.edges >= 1, "place", "Move", "op:move", "Move", ["move"]),
    { id: "pick", title: "Pick an edge", say: "Click the lit edge of the top.", how: "click", when: (f) => !inBar(f, "move") && f.pick.edges === 0 && !f.ring.open, target: [EDGE] },
  ],
};

const MOVE_COURSE: Course = { id: "move", name: "Move and rotate", group: "Move", chapters: [moveBody, rotateBody, moveEdge] };

// ---- align, mates, glue ----
const two = (s: Base) => pair(s, [[square(-35, 30), 20], [square(35, 30), 30]]);
const align: Chapter = {
  id: "align",
  name: "Align two bodies",
  ops: ["align"],
  build: two,
  done: ["used:align", "added:move", "rel:mate"],
  steps: [
    { id: "bubble", title: "Choose how", say: "Click one of the bubbles.", how: "click", when: (f) => f.picked >= 2 && !f.ring.open, target: [{ dom: ['[data-guide-part="offer"]'] }] },
    { id: "to", title: "Where it goes", say: "Click the top of the tall block.", how: "click", when: (f) => inBar(f, "align") && f.picked === 1, target: [top(35, 30)] },
    { id: "from", title: "What moves", say: "Click the top of the low block.", how: "click", when: (f) => inBar(f, "align") && f.picked === 0, target: [top(-35, 20)] },
    ...fromRing(() => true, "place", "Move", "motion:align", "Align", ["align"]),
  ],
};
const glue: Chapter = {
  id: "glue",
  name: "Glue bodies",
  ops: ["glue"],
  build: two,
  done: ["added:glue"],
  steps: [
    ...fromRing((f) => f.bodiesPicked >= 2, "place", "Move", "motion:glue", "Glue", ["glue"]),
    { id: "other", title: "Add the other", say: "Shift-double-click the tall block.", how: "dblclick", when: (f) => free(f) && f.bodiesPicked === 1, target: [top(35, 30)] },
    takeBody("Double-click the low block.", top(-35, 20), (f) => free(f) && f.bodiesPicked === 0),
  ],
};
const unglue: Chapter = {
  id: "unglue",
  name: "Unglue",
  ops: ["unglue"],
  build: (s) => run(two(s), { type: "glue", bodies: ["x_s_101", "x_s_102"] }),
  done: ["removed:glue"],
  steps: [
    ...fromRing((f) => f.bodiesPicked >= 1, "place", "Move", "motion:unglue", "Unglue", ["unglue"]),
    takeBody("Double-click the low block.", top(-35, 20)),
  ],
};

const mateOf = (mode: "parallel" | "coaxial", a: string, b: string, at: Vec3, to: Vec3, dir: Vec3, radius: readonly [number, number], id: string) => {
  const part = (body: string, point: Vec3, radius: number) => ({ ref: `b/${body}/o` as Ref, body: `b/${body}/o` as Ref, bodyId: body, point, dir, radius });
  const mover = part(a, at, radius[0]), other = part(b, to, radius[1]);
  return { type: "addRelation" as const, relation: mateRelation(id, mode, 0, mover, other, { mover, other }, false) };
};
const mates: Chapter = {
  id: "mates",
  name: "See the mates",
  ops: [],
  build: (s) => run(two(s), mateOf("parallel", "x_s_101", "x_s_102", [-35, 0, 0], [35, 0, 0], [0, 0, -1], [0, 0], "m_001")),
  done: ["added:mateslist"],
  steps: fromRing(() => true, "place", "Move", "assembly:mates", "Mates", []),
};

const ASSEMBLE: Course = { id: "assemble", name: "Align, mates and glue", group: "Move", chapters: [align, mates, glue, unglue] };

// ---- joints ----
// (a second body beside the post: with one body alone, Pivot answers "this is not a body of the model")
const post = (s: Base) => pair(s, [[ring(0, 15), 25], [ring(-45, 8), 10]]);
const POST: Target = { spot: [[10.6, 10.6, 12]] };
const takePost = (say: string): Step => ({ id: "body", title: "Pick the post", say, how: "dblclick", when: (f) => free(f) && !f.pick.whole, target: [POST] });
const pivoted = (s: Base) => run(post(s), { type: "pivot", body: "x_s_101", point: [0, 0, 0], dir: [0, 0, 1] });
const pivot: Chapter = {
  id: "pivot",
  name: "Make it turn",
  ops: ["pivot"],
  build: post,
  done: ["added:pivot"],
  steps: [
    ...fromRing((f) => f.pick.side >= 1, "place", "Move", "motion:pivot", "Pivot", ["pivot"]),
    { id: "wall", title: "Pick the round side", say: "Click the round side of the post.", how: "click", when: (f) => free(f) && f.pick.side === 0, target: [POST] },
  ],
};
const play: Chapter = {
  id: "play",
  name: "Play a joint",
  ops: ["play"],
  build: pivoted,
  done: ["added:motion"],
  steps: [
    ...fromRing((f) => f.pick.whole, "place", "Move", "motion:play", "Play", ["play"]),
    takePost("Double-click the round side of the post."),
  ],
};
const stop: Chapter = {
  id: "stop",
  name: "Stop turning",
  ops: [],
  build: pivoted,
  done: ["removed:pivot"],
  steps: [
    ...fromRing((f) => f.pick.whole, "place", "Move", "motion:unpivot", "Stop turning", ["pivot"]),
    takePost("Double-click the round side of the post."),
  ],
};

// two wheels with a hole, each over a pin of its own it is mated to. The wheels are drawn on a plane 10 mm up, so they are bodies apart from the pins; all is drawn first, then pulled up in the one command
const UP = "d/p_1" as Ref;
const wheels = (s: Base) => {
  let drawn = run(s, { type: "addPart", part: { ref: UP, kind: "plane", origin: "drawn", plane: null, movable: false, at: [0, 0, 10], u: [1, 0, 0], v: [0, 1, 0] } });
  const up: Parameters<typeof run>[1][] = [];
  const draw = (plane: Ref, x: number, z: number, radius: number, step: string | null) => {
    const f = drawCircle(scene(drawn), plane, [x, 0, z], radius);
    drawn = run(drawn, f.command);
    if (step) up.push({ type: "addStep", step: { id: step, type: "extrude", parts: [f.circle], params: { depth: 8 } } });
  };
  draw(XY, -25, 0, 4, "s_101");
  draw(XY, 25, 0, 4, "s_102");
  draw(UP, -25, 10, 18, "s_103");
  draw(UP, -25, 10, 4.2, null);
  draw(UP, 25, 10, 12, "s_104");
  draw(UP, 25, 10, 4.2, null);
  const made = run(drawn, { type: "batch", commands: up });
  const on = run(made, mateOf("coaxial", "x_s_103", "x_s_101", [-25, 0, 10], [-25, 0, 0], [0, 0, 1], [18, 4], "m_001"));
  return run(on, mateOf("coaxial", "x_s_104", "x_s_102", [25, 0, 10], [25, 0, 0], [0, 0, 1], [12, 4], "m_002"));
};
const link: Chapter = {
  id: "link",
  name: "Link two joints",
  ops: ["link"],
  build: wheels,
  done: ["added:couple"],
  steps: [
    ...fromRing((f) => f.bodiesPicked >= 2, "place", "Move", "motion:link", "Link joints", ["link"]),
    { id: "other", title: "Add the other", say: "Shift-double-click the small wheel.", how: "dblclick", when: (f) => free(f) && f.bodiesPicked === 1, target: [{ spot: [[25, 8, 18]] }] },
    { id: "body", title: "Pick a wheel", say: "Double-click the big wheel.", how: "dblclick", when: (f) => free(f) && f.bodiesPicked === 0, target: [{ spot: [[-25, 12, 18]] }] },
  ],
};

const JOINTS: Course = { id: "joints", name: "Joints", group: "Move", chapters: [pivot, play, stop, link] };

// ---- copy, paste, mirror ----
const copy: Chapter = {
  id: "copy",
  name: "Copy and paste",
  ops: ["copy", "paste"],
  build: one,
  done: ["added:pasted"],
  steps: [
    ...fromRing((f) => has(f, "copied"), "repeat", "Repeat", "clipboard:paste", "Paste", []).map((s) => ({ ...s, when: (f: Facts) => has(f, "copied") && s.when(f) })),
    ...fromRing((f) => f.pick.whole, "repeat", "Repeat", "op:copy", "Copy", ["copy"]).map((s) => ({ ...s, when: (f: Facts) => !has(f, "copied") && s.when(f) })),
    takeBody("Double-click the block.", top(0, 20), (f) => free(f) && !f.pick.whole && !has(f, "copied")),
  ],
};
const mirror: Chapter = {
  id: "mirror",
  name: "Mirror a copy",
  ops: ["mirror"],
  build: one,
  done: ["used:mirror"],
  steps: [
    applyStep(["mirror"], () => true),
    ...fromRing((f) => f.pick.whole, "repeat", "Repeat", "op:mirror", "Mirror copy", ["mirror"]),
    takeBody("Double-click the block.", top(0, 20)),
  ],
};

const COPY: Course = { id: "copy", name: "Copy and mirror", group: "Repeat", chapters: [copy, mirror] };

// ---- repeats ----
const small = (s: Parameters<Chapter["build"]>[0]) => block(s, 16, 16, 12);
const repeat = (id: string, name: string, item: string, itemName: string, kind: string, pull: Step, say: string): Chapter => ({
  must: { ok: (f) => lastStep(f, "pattern")?.params?.mode === kind, say },
  id,
  name,
  ops: [kind],
  build: small,
  done: ["added:pattern", `used:${kind}`],
  steps: [
    pull,
    ...fromRing((f) => f.pick.whole, "repeat", "Repeat", item, itemName, [kind]),
    takeBody("Double-click the block.", top(0, 12)),
  ],
});
const line = repeat("line", "Line repeat", "op:linear", "Line repeat", "linear", { id: "apply.linear", title: "Make the copies", say: "Press Enter.", how: "type", when: (f) => inBar(f, "linear") }, "That was another repeat. Try again: click Line repeat.");
const round = repeat("round", "Round repeat", "op:circular", "Round repeat", "circular", { id: "apply.circular", title: "How many", say: "Type 3, then press Enter.", how: "type", when: (f) => inBar(f, "circular") }, "That was another repeat. Try again: click Round repeat.");

const repeated = (f: Facts): boolean => has(f, "bodyrepeat");
const independent: Chapter = {
  id: "independent",
  name: "Make copies independent",
  ops: [],
  build: small,
  done: ["removed:bodyrepeat"],
  steps: [
    ...fromRing((f) => repeated(f) && f.pick.whole, "repeat", "Repeat", "repeat:independent", "Make independent", []).map((s) => ({ ...s, when: (f: Facts) => repeated(f) && !inBar(f, "linear") && s.when(f) })),
    { id: "again", title: "Pick the copy", say: "Double-click the new copy.", how: "dblclick", when: (f) => repeated(f) && free(f) && !f.pick.whole, target: [top(20, 12)] },
    { id: "apply.linear", title: "Make the copies", say: "Press Enter.", how: "type", when: (f) => inBar(f, "linear") },
    ...fromRing((f) => !repeated(f) && f.pick.whole, "repeat", "Repeat", "op:linear", "Line repeat", ["linear"]).map((s) => ({ ...s, when: (f: Facts) => !repeated(f) && s.when(f) })),
    takeBody("Double-click the block.", top(0, 12), (f) => free(f) && !f.pick.whole && !repeated(f)),
  ],
};

// a small square and a line beside it, drawn on the floor: the square is repeated along the line
const track = (s: Base) => {
  const a = drawRectangle(scene(s), XY, [-34, -4, 0], [-26, 4, 0], [1, 0, 0], [0, 1, 0]), one = run(s, a.command);
  return run(one, drawChain(scene(one), XY, [[-30, -15, 0], [30, -15, 0]]).command);
};
const path: Chapter = {
  id: "path",
  name: "Path repeat",
  must: { ok: (f) => !!f.repeats?.includes("path"), say: "That was another repeat. Try again: click Path repeat." },
  ops: ["pathrepeat"],
  build: track,
  view: "top",
  done: ["added:pattern"],
  steps: [
    { id: "ok", title: "Make them", say: "Press Enter.", how: "type", when: (f) => !!f.asking, stay: true },
    ...fromRing((f) => f.picked >= 2, "repeat", "Repeat", "repeat:path", "Path repeat", []),
    { id: "line", title: "Add the path", say: "Shift-click the long line.", how: "click", when: (f) => free(f) && f.region, target: [{ spot: [[0, -15, 0]] }] },
    { id: "shape", title: "Pick the shape", say: "Click inside the small square.", how: "click", when: (f) => free(f) && !f.region, target: [{ spot: [[-30, 0, 0]] }] },
  ],
};

const REPEAT: Course = { id: "repeat", name: "Line, round and path repeat", group: "Repeat", chapters: [line, round, path, independent] };

export const MOVE: readonly Course[] = [MOVE_COURSE, ASSEMBLE, JOINTS, COPY, REPEAT];
