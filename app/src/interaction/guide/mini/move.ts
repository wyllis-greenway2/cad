// The mini lessons of the Move and repeat group (`dec_mini_lessons`): each chapter has a practice model of blocks and columns built from fixed numbers.
import { XY, applyStep, block, free, fromRing, inBar, lastStep, type Chapter, type Course, type Step, mm } from "./kit.ts";
import type { Facts } from "../facts.ts";
import type { Target } from "../lessons.ts";
import type { Vec3 } from "../../../math/vec.ts";
import { run, scene } from "../../session.ts";
import { drawChain, drawCircle, drawRectangle } from "../../../operation/build.ts";
import { mateRelation } from "../../../operation/mates.ts";
import { drawnRef, type Ref } from "../../../shared/ref.ts";
import { nextId } from "../../../operation/scene.ts";
import type { Command } from "../../../operation/commands.ts";

/** the middle of the top of a block that stands at `x` and is `h` high (the top is seen from the home view, whichever way the sides face) */
const top = (x: number, h: number): Target => ({ spot: [[x, 0, h] as Vec3] });
const has = (f: Facts, name: string): boolean => !!f.things?.includes(name);
/** double-click a body to take all of it */
const takeBody = (say: string, at: Target, when: (f: Facts) => boolean = (f) => free(f) && !f.pick.whole): Step => ({ id: "body", title: "Pick the block", say, how: "dblclick", when, target: [at] });
/** a step with what it points at; `more` holds pictures of its own */
const step = (id: string, title: string, say: string, how: Step["how"], when: (f: Facts) => boolean, target: readonly Target[] = [], more: Partial<Step> = {}): Step => ({ id, title, say, how, stay: true, when: (f) => when(f) && !f.dragging, ...(target.length ? { target } : {}), ...more });
const dom = (...selectors: string[]): Target => ({ dom: selectors });
/** a press of keys, with the keys drawn */
const keys = (id: string, title: string, say: string, pressed: readonly string[], when: (f: Facts) => boolean): Step => step(id, title, say, "type", when, [], { demo: { track: [[0, 120, 66], [1, 120, 66]], scene: { kind: "keys", keys: pressed } }, world: { kind: "keys", keys: pressed } });
const offer = (id: string, title: string, say: string, option: string, when: (f: Facts) => boolean): Step => step(id, title, say, "click", when, [dom(`[data-guide-offer="${option}"]`)]);

type Base = Parameters<Chapter["build"]>[0];
/**
 * Bodies are pulled up in one command: the page's kernel answers later, and a second step made while it is still answering is refused (`session.ts` `run`). So the figures are drawn first and the extrusions go
 * in one batch, under step ids of their own, which name the bodies too (`x_` and the step).
 */
function pair(base: Base, draw: readonly (readonly [(s: Base) => { command: Parameters<typeof run>[1]; parts: readonly string[] }, number])[]): Base {
  let s = base;
  const steps = draw.map(([figure, depth], i) => {
    const f = figure(s);
    s = run(s, f.command);
    return { type: "addStep" as const, step: { id: `s_10${i + 1}`, type: "extrude" as const, parts: f.parts as never, params: { depth } } };
  });
  return run(s, { type: "batch", commands: steps });
}
const square = (x: number, size: number, plane: Ref = XY, z = 0) => (s: Base) => { const f = drawRectangle(scene(s), plane, [x - size / 2, -size / 2, z], [x + size / 2, size / 2, z], [1, 0, 0], [0, 1, 0]); return { command: f.command, parts: f.lines }; };
const ring = (x: number, radius: number) => (s: Base) => { const f = drawCircle(scene(s), XY, [x, 0, 0], radius); return { command: f.command, parts: [f.circle] }; };
const one = (s: Base) => block(s, 40, 30, 20);

// ---- move and turn ----
const moving = (f: Facts): boolean => f.mover === "move" && !f.xf?.orient;
const turning = (f: Facts): boolean => f.mover === "rotate" && !f.xf?.orient;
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
const typedMove: Chapter = {
  id: "typed",
  name: "Type the distance",
  ops: ["move"],
  build: one,
  done: ["added:move"],
  steps: [
    mm(keys("typed", "Type X and Y", "Type 10, press Tab, type 5, then press Enter.", ["1", "0", "Tab", "5", "Enter"], moving), [10, 5]),
    takeBody("Double-click the block.", top(0, 20)),
  ],
};
const axis: Chapter = {
  id: "axis",
  name: "Hold one or two axes",
  ops: ["move"],
  build: one,
  done: ["added:move"],
  steps: [
    step("free", "Drag the block", "Drag the block itself. It moves only along the held axes.", "drag", (f) => moving(f) && (f.xf?.held ?? 0) >= 2, [{ spot: [[20, -6, 8]] }]),
    step("second", "Hold a second axis", "Shift-click the arrow along X.", "click", (f) => moving(f) && f.xf?.held === 1, [{ handle: "move:x" }]),
    step("first", "Hold an axis", "Click the arrow that points up.", "click", (f) => moving(f) && !f.xf?.held, [{ handle: "move:z" }]),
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
const angle: Chapter = {
  id: "angle",
  name: "Type an angle",
  ops: ["rotate"],
  build: one,
  done: ["added:turn"],
  steps: [
    keys("type", "Type the angle", "Type 30, then press Enter.", ["3", "0", "Enter"], (f) => turning(f) && f.xf?.axis === 0),
    step("ring", "Choose the axis", "Click the ring that turns about X.", "click", (f) => turning(f) && f.xf?.axis !== 0, [{ handle: "rot:x" }]),
    step("switch", "Switch to turning", "Click the round arrow on the orb.", "click", moving, [dom('[data-guide-part="modeSwitch"]')]),
    takeBody("Double-click the block.", top(0, 20)),
  ],
};
const CORNER: Target = { spot: [[20, 15, 20]] };
const orient: Chapter = {
  id: "orient",
  name: "Turn about a corner",
  ops: ["rotate"],
  build: one,
  done: ["added:turn"],
  steps: [
    keys("type", "Type the angle", "Type 45, then press Enter.", ["4", "5", "Enter"], (f) => turning(f) && !!f.xf?.placed),
    step("turn", "Switch to turning", "Click the icon on the orb.", "click", (f) => moving(f) && !!f.xf?.placed, [dom('[data-guide-part="modeSwitch"]')]),
    step("back", "Done placing", "The orb is on the corner. Click its icon again.", "click", (f) => !!f.xf?.orient && f.xf.placed, [dom('[data-guide-part="modeSwitch"]')]),
    step("corner", "Put the orb on a corner", "Click the near corner of the top.", "click", (f) => !!f.xf?.orient && !f.xf.placed, [CORNER]),
    step("orient", "Orient the orb", "Click the icon again: now the orb itself can be placed.", "click", (f) => turning(f) && !f.xf?.placed, [dom('[data-guide-part="modeSwitch"]')]),
    step("switch", "Switch the orb", "Click the round arrow on the orb.", "click", (f) => moving(f) && !f.xf?.placed, [dom('[data-guide-part="modeSwitch"]')]),
    takeBody("Double-click the block.", top(0, 20)),
  ],
};
const zero: Chapter = {
  id: "zero",
  name: "Count from a new zero",
  ops: [],
  build: one,
  done: ["added:orbref"],
  steps: [
    step("zero", "Set the zero", "Click 0 here. Typed numbers now count from this point.", "click", (f) => !!f.xf?.orient && f.xf.placed && !!f.options?.includes("orb:ref"), [dom('[data-guide-choice="Orb:orb:zero"]')]),
    step("rel", "Relative numbers", "Click Absolute, so the numbers are Relative.", "click", (f) => !!f.xf?.orient && f.xf.placed, [dom('[data-guide-choice="Orb:orb:ref"]')]),
    step("corner", "Put the orb on a corner", "Click the near corner of the top.", "click", (f) => !!f.xf?.orient && !f.xf.placed, [CORNER]),
    step("orient", "Orient the orb", "Click the icon again: now the orb itself can be placed.", "click", turning, [dom('[data-guide-part="modeSwitch"]')]),
    step("switch", "Switch the orb", "Click the round arrow on the orb.", "click", moving, [dom('[data-guide-part="modeSwitch"]')]),
    takeBody("Double-click the block.", top(0, 20)),
  ],
};
/** a part of the block moved, not the whole of it (a move step made on a body) */
const onlyPart = (say: string): Chapter["must"] => ({ ok: (f) => !lastStep(f, "move")?.made?.some((r) => r.startsWith("b/") && r.endsWith("/o")), say });
const EDGE: Target = { spot: [[20, -15, 20], [20, 15, 20]] };
const moveEdge: Chapter = {
  id: "edge",
  name: "Move an edge",
  ops: ["move"],
  must: onlyPart("That moved the whole block. Try again: click one edge first."),
  build: one,
  done: ["added:move", "added:reshape", "used:move"],
  steps: [
    applyStep(["move"]),
    { id: "drag", title: "Reshape the block", say: "Drag an arrow. The edge goes with it.", how: "pull", stay: true, when: (f) => inBar(f, "move"), target: [{ mover: "arrows" }] },
    ...fromRing((f) => f.pick.edges >= 1, "place", "Move", "op:move", "Move", ["move"]),
    { id: "pick", title: "Pick an edge", say: "Click the lit edge of the top.", how: "click", when: (f) => !inBar(f, "move") && f.pick.edges === 0 && !f.ring.open, target: [EDGE] },
  ],
};
const moveCorner: Chapter = {
  id: "corner",
  name: "Move a corner",
  ops: ["move"],
  must: onlyPart("That moved the whole block. Try again: click one corner first."),
  build: one,
  done: ["added:move", "added:reshape", "used:move"],
  steps: [
    applyStep(["move"]),
    step("drag", "Pull the corner", "Drag an arrow. Only the corner moves.", "pull", (f) => inBar(f, "move"), [{ mover: "arrows" }]),
    keys("m", "Start Move", "Press M.", ["M"], (f) => !inBar(f, "move") && f.picked >= 1 && !f.ring.open),
    step("pick", "Pick a corner", "Click the near corner of the top.", "click", (f) => !inBar(f, "move") && f.picked === 0 && !f.ring.open, [CORNER]),
  ],
};

const MOVE_COURSE: Course = { id: "move", name: "Move and rotate", group: "Move", chapters: [moveBody, typedMove, axis, rotateBody, angle, orient, zero, moveEdge, moveCorner] };

// ---- align, mates, glue ----
const two = (s: Base) => pair(s, [[square(-35, 30), 20], [square(35, 30), 30]]);
const LOW = top(-35, 20), TALL = top(35, 30);
/** pick the two tops: the align bubbles come by themselves */
const tops: Step[] = [
  step("second", "Pick the second face", "Shift-click the top of the tall block.", "click", (f) => free(f) && f.picked === 1, [TALL]),
  step("first", "Pick the first face", "Click the top of the low block. It will move.", "click", (f) => free(f) && f.picked === 0, [LOW]),
];
const moved = (f: Facts): boolean => f.steps.some((x) => x.kind === "move");
const faces = (id: string, name: string, option: string, title: string, say: string): Chapter => ({
  id,
  name,
  ops: ["align"],
  build: two,
  done: ["added:move"],
  steps: [offer("bubble", title, say, option, (f) => f.picked >= 2 && !f.ring.open), ...tops],
});
const align = faces("align", "Align: touching", "align:touching", "Touching", "Click Touching. The low block goes against the tall one.");
const level = faces("level", "Align: level", "align:level", "Level with it", "Click Level with it: both faces at one height.");
const centred = faces("centred", "Align: centred", "align:centred", "Centred", "Click Centred: the faces share one middle.");
const clicks: Chapter = {
  id: "clicks",
  name: "Align by two clicks",
  ops: ["align"],
  build: two,
  done: ["added:move"],
  steps: [
    step("bubble", "Choose how", "Click one of the bubbles.", "click", (f) => f.picked >= 2 && !f.ring.open, [dom('[data-guide-offer^="align:"]')]),
    step("to", "Where it goes", "Click the top of the tall block.", "click", (f) => inBar(f, "align") && f.picked === 1, [TALL]),
    step("from", "What moves", "Click the top of the low block.", "click", (f) => inBar(f, "align") && f.picked === 0, [LOW]),
    ...fromRing(() => true, "place", "Move", "motion:align", "Align", ["align"]),
  ],
};
const gap: Chapter = {
  id: "gap",
  name: "Align with a gap",
  ops: ["align"],
  build: two,
  done: ["removed:gap"],
  steps: [
    keys("enter", "Keep the gap", "Press Enter.", ["Enter"], (f) => !!f.xf?.gap),
    mm(keys("type", "Type the gap", "Type 5.", ["5"], (f) => moved(f) && !f.xf?.gap), [5]),
    offer("bubble", "Touching first", "Click Touching.", "align:touching", (f) => !moved(f) && f.picked >= 2 && !f.ring.open),
    ...tops.map((x) => ({ ...x, when: (f: Facts) => !moved(f) && x.when(f) })),
  ],
};
const lock: Chapter = {
  id: "lock",
  name: "Keep it with a padlock",
  ops: ["align"],
  build: two,
  done: ["rel:mate"],
  steps: [
    step("lock", "Keep them touching", "Click the padlock. The touch stays as a mate.", "click", (f) => moved(f), [dom('[data-guide-offer^="align:lock:touching"]')]),
    offer("bubble", "Touching first", "Click Touching.", "align:touching", (f) => !moved(f) && f.picked >= 2 && !f.ring.open),
    ...tops.map((x) => ({ ...x, when: (f: Facts) => !moved(f) && x.when(f) })),
  ],
};
const flush: Chapter = {
  id: "flush",
  name: "Mate two faces",
  ops: ["align"],
  build: two,
  done: ["rel:mate"],
  steps: [
    step("flush", "Flush mate", "Click the Mate flush bubble.", "click", (f) => f.picked >= 2 && has(f, "offersall"), [dom('[data-guide-act="mate:flush"]')]),
    step("more", "More choices", "Click the three dots. Mate parallel is here too.", "click", (f) => f.picked >= 2 && !has(f, "offersall"), [dom('[data-guide-offer="offers:all"]')]),
    ...tops,
  ],
};
/** both bodies picked whole, then the Align tool */
const bothBodies = (second: Target): Step[] => [
  ...fromRing((f) => f.bodiesPicked >= 2, "place", "Move", "motion:align", "Align", ["align"]),
  step("other", "Add the other", "Shift-double-click the tall block.", "dblclick", (f) => free(f) && f.bodiesPicked === 1, [second]),
  takeBody("Double-click the low block.", LOW, (f) => free(f) && f.bodiesPicked === 0),
];
const bodies: Chapter = {
  id: "bodies",
  name: "Align whole bodies",
  ops: ["align"],
  build: two,
  done: ["added:move"],
  steps: [offer("bubble", "Line up the middles", "Click Middle level along Z. Other bubbles use a side.", "align:midZ", (f) => inBar(f, "align") && f.bodiesPicked >= 2), ...bothBodies(TALL)],
};
const sides: Chapter = {
  id: "sides",
  name: "Line up the sides",
  ops: ["align"],
  build: two,
  done: ["added:move"],
  steps: [
    step("low", "A side along X", "Click Low side level along X.", "click", (f) => inBar(f, "align") && has(f, "offersall"), [dom('[data-guide-offer="align:lowX"]')]),
    step("more", "More choices", "Click the three dots.", "click", (f) => inBar(f, "align") && f.bodiesPicked >= 2 && !has(f, "offersall"), [dom('[data-guide-offer="offers:all"]')]),
    ...bothBodies(TALL),
  ],
};
/** three blocks, unevenly apart along X */
const three = (s: Base) => pair(s, [[square(-45, 20), 20], [square(-15, 20), 20], [square(45, 20), 20]]);
const gaps: Chapter = {
  id: "gaps",
  name: "Equal gaps",
  ops: ["align"],
  build: three,
  done: ["added:move"],
  steps: [
    step("gaps", "Space them evenly", "Click Equal gaps.", "click", (f) => inBar(f, "align") && has(f, "offersall"), [dom('[data-guide-offer="align:gaps"]')]),
    step("more", "More choices", "Click the three dots.", "click", (f) => inBar(f, "align") && f.bodiesPicked >= 3 && !has(f, "offersall"), [dom('[data-guide-offer="offers:all"]')]),
    ...fromRing((f) => f.bodiesPicked >= 3, "place", "Move", "motion:align", "Align", ["align"]),
    step("third", "Add the third", "Shift-double-click the right block.", "dblclick", (f) => free(f) && f.bodiesPicked === 2, [top(45, 20)]),
    step("second", "Add the second", "Shift-double-click the middle block.", "dblclick", (f) => free(f) && f.bodiesPicked === 1, [top(-15, 20)]),
    takeBody("Double-click the left block.", top(-45, 20), (f) => free(f) && f.bodiesPicked === 0),
  ],
};
const PLANE_UP = "d/p_1" as Ref;
/** a block that floats 15 mm over the floor */
const floating = (s: Base) => pair(run(s, { type: "addPart", part: { ref: PLANE_UP, kind: "plane", origin: "drawn", plane: null, movable: false, at: [0, 0, 15], u: [1, 0, 0], v: [0, 1, 0] } }), [[square(0, 30, PLANE_UP, 15), 20]]);
const ground: Chapter = {
  id: "ground",
  name: "Down to the ground",
  ops: ["align"],
  build: floating,
  done: ["added:move"],
  steps: [
    step("bubble", "Drop it", "Click Down to the ground.", "click", (f) => inBar(f, "align") && f.bodiesPicked >= 1, [dom('[data-guide-offer="align:ground"]')]),
    ...fromRing((f) => f.bodiesPicked >= 1, "place", "Move", "motion:align", "Align", ["align"]),
    takeBody("Double-click the floating block.", top(0, 35), (f) => free(f) && f.bodiesPicked === 0),
  ],
};
/** pick both blocks for a tool of the Move group */
const pickBoth: Step[] = [
  step("other", "Add the other", "Shift-double-click the tall block.", "dblclick", (f) => free(f) && f.bodiesPicked === 1, [TALL]),
  takeBody("Double-click the low block.", LOW, (f) => free(f) && f.bodiesPicked === 0),
];
const glue: Chapter = {
  id: "glue",
  name: "Glue bodies",
  ops: ["glue"],
  build: two,
  done: ["added:glue"],
  steps: [...fromRing((f) => f.bodiesPicked >= 2, "place", "Move", "motion:glue", "Glue", ["glue"]), ...pickBoth],
};
const unglue: Chapter = {
  id: "unglue",
  name: "Unglue",
  ops: ["unglue"],
  build: (s) => run(two(s), { type: "glue", bodies: ["x_s_101", "x_s_102"] }),
  done: ["removed:glue"],
  steps: [
    ...fromRing((f) => f.bodiesPicked >= 1, "place", "Move", "motion:unglue", "Unglue", ["unglue"]),
    takeBody("Double-click the low block.", LOW),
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

const ASSEMBLE: Course = { id: "assemble", name: "Align, mates and glue", group: "Move", chapters: [align, level, centred, clicks, gap, lock, flush, bodies, sides, gaps, ground, mates, glue, unglue] };

// ---- groups and looking ----
const group: Chapter = {
  id: "group",
  name: "Group bodies",
  ops: ["group"],
  build: two,
  done: ["added:group"],
  steps: [keys("key", "Group them", "Press Ctrl+G. Then one click takes both.", ["Ctrl", "G"], (f) => free(f) && f.bodiesPicked >= 2), ...pickBoth],
};
const ungroup: Chapter = {
  id: "ungroup",
  name: "Ungroup",
  ops: ["ungroup"],
  build: (s) => run(two(s), { type: "group", id: "g_001", items: ["b/x_s_101/o", "b/x_s_102/o"] }),
  done: ["removed:group"],
  steps: [
    keys("key", "Take it apart", "Press Ctrl+Shift+G.", ["Ctrl", "Shift", "G"], (f) => f.bodiesPicked >= 1),
    takeBody("Double-click the low block. The group is picked.", LOW, (f) => free(f) && f.bodiesPicked === 0),
  ],
};
const isolate: Chapter = {
  id: "isolate",
  name: "Isolate a body",
  ops: ["isolate"],
  build: two,
  done: ["removed:isolated"],
  steps: [
    step("exit", "Show the others", "Click Exit Isolation.", "click", (f) => has(f, "isolated"), [dom("[data-exit-isolate]")]),
    step("go", "Isolate it", "Click Isolate at the bottom.", "click", (f) => !has(f, "isolated") && f.bodiesPicked >= 1, [dom("[data-isolate]")]),
    takeBody("Double-click the low block.", LOW, (f) => free(f) && f.bodiesPicked === 0 && !has(f, "isolated")),
  ],
};
const explode: Chapter = {
  id: "explode",
  name: "Exploded view",
  ops: ["explode"],
  build: two,
  done: ["removed:exploded"],
  steps: [
    step("exit", "Put it back", "The slider spreads them. Then click Exit Exploded View.", "click", (f) => has(f, "exploded"), [dom("[data-exit-exploded]")]),
    ...fromRing(() => true, "view", "View", "assembly:explode", "Exploded view", []).map((x) => ({ ...x, when: (f: Facts) => !has(f, "exploded") && x.when(f) })),
  ],
};
// (the view opens with each body half as far again from the middle: the tall block's top is then here)
const APART: Target = { spot: [[52.5, 0, 30]] };
const explodeMove: Chapter = {
  id: "arrange",
  name: "Move a part in the exploded view",
  ops: ["explode"],
  build: two,
  done: ["added:explodemoved"],
  steps: [
    step("drag", "Move it", "Drag one of the arrows. The model is not changed.", "pull", (f) => has(f, "explodepick"), [{ mover: "arrows" }]),
    step("pick", "Pick a part", "Click the top of the tall block.", "click", (f) => has(f, "exploded") && !has(f, "explodepick"), [APART]),
    ...fromRing(() => true, "view", "View", "assembly:explode", "Exploded view", []).map((x) => ({ ...x, when: (f: Facts) => !has(f, "exploded") && x.when(f) })),
  ],
};
const LOOK: Course = { id: "groups", name: "Groups and views", group: "Move", chapters: [group, ungroup, isolate, explode, explodeMove] };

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
const playButton: Chapter = {
  id: "playbutton",
  name: "The play button",
  ops: [],
  build: pivoted,
  done: ["added:motion"],
  steps: [
    step("go", "Play it", "Click the play button by the post.", "click", (f) => f.bodiesPicked >= 1, [dom('[data-guide-item^="body:play:"]', '[data-guide-act^="body:play:"]')]),
    takePost("Double-click the round side of the post."),
  ],
};
const motionBar = (part: string): Target => dom(`[data-guide-part="${part}"]`);
const running = (f: Facts): boolean => !!f.play;
const control: Chapter = {
  id: "control",
  name: "Pause, turn back, keep",
  ops: [],
  build: pivoted,
  done: ["removed:motion"],
  steps: [
    step("keep", "Keep a pose", "Drag the slider to a pose, then click Keep pose.", "click", (f) => running(f) && !f.play!.playing && f.play!.reversed, [motionBar("motionKeep")]),
    step("back", "Other way round", "Click the two arrows.", "click", (f) => running(f) && !f.play!.playing && !f.play!.reversed, [motionBar("motionReverse")]),
    step("pause", "Pause it", "Click the pause button.", "click", (f) => running(f) && f.play!.playing, [motionBar("motionPlay")]),
    ...fromRing((f) => f.pick.whole, "place", "Move", "motion:play", "Play", ["play"]).map((x) => ({ ...x, when: (f: Facts) => !running(f) && x.when(f) })),
    { ...takePost("Double-click the round side of the post."), when: (f) => !running(f) && free(f) && !f.pick.whole },
  ],
};
const speed: Chapter = {
  id: "speed",
  name: "Change the speed",
  ops: [],
  build: pivoted,
  done: ["removed:motion"],
  steps: [
    step("close", "Stop playing", "Click the cross. The joint goes back.", "click", (f) => running(f) && f.play!.speed !== 1, [motionBar("motionClose")]),
    step("clock", "Faster", "Click the clock twice. Holding and dragging it works too.", "click", (f) => running(f) && f.play!.speed === 1, [motionBar("motionSpeed")]),
    ...fromRing((f) => f.pick.whole, "place", "Move", "motion:play", "Play", ["play"]).map((x) => ({ ...x, when: (f: Facts) => !running(f) && x.when(f) })),
    { ...takePost("Double-click the round side of the post."), when: (f) => !running(f) && free(f) && !f.pick.whole },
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
const BIG: Target = { spot: [[-25, 12, 18]] }, SMALL: Target = { spot: [[25, 8, 18]] };
const link: Chapter = {
  id: "link",
  name: "Link two joints",
  ops: ["link"],
  build: wheels,
  done: ["added:couple"],
  steps: [
    ...fromRing((f) => f.bodiesPicked >= 2, "place", "Move", "motion:link", "Link joints", ["link"]),
    { id: "other", title: "Add the other", say: "Shift-double-click the small wheel.", how: "dblclick", when: (f) => free(f) && f.bodiesPicked === 1, target: [SMALL] },
    { id: "body", title: "Pick a wheel", say: "Double-click the big wheel.", how: "dblclick", when: (f) => free(f) && f.bodiesPicked === 0, target: [BIG] },
  ],
};
const coupled = (f: Facts): boolean => has(f, "couple");
const ratio: Chapter = {
  id: "ratio",
  name: "Set the link ratio",
  ops: [],
  build: wheels,
  done: ["added:ratio"],
  steps: [
    step("num", "Turn twice as far", "Type 2 in the box with the times sign, then press Tab.", "type", (f) => coupled(f) && running(f), [dom('[data-guide-part="linkRatio"]')]),
    ...fromRing((f) => f.pick.whole, "place", "Move", "motion:play", "Play", ["play"]).map((x) => ({ ...x, when: (f: Facts) => coupled(f) && !running(f) && x.when(f) })),
    { id: "again", title: "Pick the big wheel", say: "Double-click the big wheel.", how: "dblclick", when: (f) => coupled(f) && !running(f) && free(f) && !f.pick.whole, target: [BIG] },
    ...fromRing((f) => f.bodiesPicked >= 2, "place", "Move", "motion:link", "Link joints", ["link"]).map((x) => ({ ...x, when: (f: Facts) => !coupled(f) && x.when(f) })),
    { id: "other", title: "Add the other", say: "Shift-double-click the small wheel.", how: "dblclick", when: (f) => !coupled(f) && free(f) && f.bodiesPicked === 1, target: [SMALL] },
    { id: "body", title: "Pick a wheel", say: "Double-click the big wheel.", how: "dblclick", when: (f) => !coupled(f) && free(f) && f.bodiesPicked === 0, target: [BIG] },
  ],
};

const JOINTS: Course = { id: "joints", name: "Joints", group: "Move", chapters: [pivot, play, playButton, control, speed, stop, link, ratio] };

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
const copyKeys: Chapter = {
  id: "keys",
  name: "Copy with the keys",
  ops: ["copy", "paste"],
  build: one,
  done: ["added:pasted"],
  steps: [
    keys("paste", "Paste", "Press Ctrl+V. The copy lands beside.", ["Ctrl", "V"], (f) => has(f, "copied")),
    keys("copy", "Copy", "Press Ctrl+C.", ["Ctrl", "C"], (f) => f.pick.whole && !has(f, "copied")),
    takeBody("Double-click the block.", top(0, 20), (f) => free(f) && !f.pick.whole && !has(f, "copied")),
  ],
};
const duplicate: Chapter = {
  id: "duplicate",
  name: "Duplicate",
  ops: [],
  build: one,
  done: ["added:body"],
  steps: [
    keys("dup", "Duplicate", "Press Ctrl+D: copy and paste in one.", ["Ctrl", "D"], (f) => f.pick.whole),
    takeBody("Double-click the block.", top(0, 20)),
  ],
};
const mirrorTool = (f: Facts): boolean => f.pick.whole && !inBar(f, "mirror");
const mirrorMenu = fromRing(mirrorTool, "repeat", "Repeat", "op:mirror", "Mirror copy", ["mirror"]);
const mirror: Chapter = {
  id: "mirror",
  name: "Mirror a copy",
  ops: ["mirror"],
  build: one,
  done: ["used:mirror"],
  steps: [applyStep(["mirror"], () => true), ...mirrorMenu, takeBody("Double-click the block.", top(0, 20))],
};
const mirrorPlane: Chapter = {
  id: "plane",
  name: "Move the mirror plane",
  ops: ["mirror"],
  build: one,
  done: ["used:mirror"],
  steps: [
    { ...applyStep(["mirror"], (f) => f.mir?.axis === 1 && f.mir.at === 25), say: "Click an empty spot." },
    mm(keys("type", "Place the plane", "Type 25, then press Enter.", ["2", "5"], (f) => inBar(f, "mirror") && f.mir?.axis === 1), [25]),
    step("axis", "Across Y", "Click the arrow along Y. The plane turns across it.", "click", (f) => inBar(f, "mirror") && f.mir?.axis !== 1, [{ handle: "mir:y" }]),
    ...mirrorMenu,
    takeBody("Double-click the block.", top(0, 20)),
  ],
};
const mirrorFace: Chapter = {
  id: "face",
  name: "Mirror across a face",
  ops: ["mirror"],
  build: two,
  done: ["used:mirror"],
  steps: [
    applyStep(["mirror"], (f) => !!f.mir?.turned),
    step("face", "Use a face", "Click the top of the tall block: the plane goes there.", "click", (f) => inBar(f, "mirror"), [TALL]),
    ...mirrorMenu,
    takeBody("Double-click the low block.", LOW),
  ],
};

/** a long block with a round boss near one end, added by an extrusion of its own: a feature that can be repeated by itself */
const bossed = (s: Base): Base => {
  const plane = drawnRef("lessonboss");
  const add = (at: Base, c: Command): Base => run(at, c, { watchAll: true }); // (`watchAll`: a model is made all at once, before the kernel has answered)
  const flat = add(block(s, 60, 30, 10), { type: "addPart", part: { ref: plane, kind: "plane", origin: "drawn", plane: null, movable: true, at: [0, 0, 10], u: [1, 0, 0], v: [0, 1, 0] } } as Command);
  const fig = drawCircle(scene(flat), plane, [-18, 0, 10], 6);
  const drawn = add(flat, fig.command);
  return add(drawn, { type: "addStep", step: { id: nextId(scene(drawn), "s"), type: "extrude", parts: [fig.circle], params: { depth: 8, mode: "add" } } });
};
const pickBoss: Step = { id: "boss", title: "Pick a feature", say: "Click the top of the boss.", how: "click", when: (f) => free(f) && !f.pick.faces, target: [{ spot: [[-18, 0, 18]] }] };
const thisFeature = (f: Facts): boolean => !!f.options?.includes("repeat:feature");
const mirrorFeature: Chapter = {
  id: "feature",
  name: "Mirror one feature",
  ops: ["mirror"],
  build: bossed,
  done: ["used:mirror"],
  steps: [
    applyStep(["mirror"], thisFeature),
    step("feature", "The boss only", "Click This feature: only the boss is mirrored.", "click", (f) => inBar(f, "mirror") && !thisFeature(f), [dom('[data-guide-choice="Repeat:repeat:feature"]')]),
    ...fromRing((f) => !!f.pick.faces, "repeat", "Repeat", "op:mirror", "Mirror copy", ["mirror"]),
    pickBoss,
  ],
};

const COPY: Course = { id: "copy", name: "Copy and mirror", group: "Repeat", chapters: [copy, copyKeys, duplicate, mirror, mirrorPlane, mirrorFace, mirrorFeature] };

// ---- repeats ----
const small = (s: Base) => block(s, 16, 16, 12);
/** the small block with a far marker, so the view starts wide enough to pull copies in */
const wide = (s: Base) => pair(s, [[square(0, 16), 12], [square(-90, 6), 2]]);
const chipBox = (index: number): Target => dom(`input[data-chip-index="${index}"]`);
const repeating = (item: string, itemName: string, kind: string): Step[] => [
  ...fromRing((f) => f.pick.whole, "repeat", "Repeat", item, itemName, [kind]),
  takeBody("Double-click the block.", top(0, 12)),
];
const linear = repeating("op:linear", "Line repeat", "linear");
const circular = repeating("op:circular", "Round repeat", "circular");
const lineOpen = (f: Facts): boolean => !!f.rep && !f.rep.round;
const roundOpen = (f: Facts): boolean => !!f.rep?.round;
const repeat = (id: string, name: string, kind: "linear" | "circular", steps: readonly Step[]): Chapter => ({ id, name, ops: [kind], build: small, done: ["added:pattern", `used:${kind}`], must: only(kind)!, steps });
/** the repeat asked for, and no other */
const only = (mode: "linear" | "circular"): Chapter["must"] => ({ ok: (f) => lastStep(f, "pattern")?.params?.mode === mode, say: mode === "linear" ? "That was another repeat. Try again: click Line repeat." : "That was another repeat. Try again: click Round repeat." });
const line: Chapter = { ...repeat("line", "Line repeat", "linear", [
  keys("apply", "Make the copies", "Press Enter.", ["Enter"], (f) => lineOpen(f) && f.rep!.count >= 3),
  step("pull", "Pull more copies", "Drag the arrow at the second block outward.", "pull", lineOpen, [{ handle: "cnt:x" }]),
  ...linear,
]), build: wide };
const spacing = repeat("spacing", "Set count and distance", "linear", [
  keys("apply", "Make the copies", "Press Enter.", ["Enter"], (f) => lineOpen(f) && f.rep!.count === 4 && f.rep!.apart === 30),
  mm(step("apart", "The distance", "Click the Apart box and type 30.", "type", (f) => lineOpen(f) && f.rep!.count === 4, [chipBox(1)]), [30]),
  step("count", "How many", "Click the Copies box and type 4.", "type", lineOpen, [chipBox(0)]),
  ...linear,
]);
const standAlone: Chapter = { ...repeat("separate", "Separate copies", "linear", [
  keys("apply", "Make the copies", "Press Enter.", ["Enter"], (f) => lineOpen(f) && f.rep!.indep),
  step("indep", "Stand alone", "Click Independent: each copy can then be edited.", "click", lineOpen, [dom('[data-guide-choice="Copies:repeat:independent"]')]),
  ...linear,
]), must: { ok: (f) => (lastStep(f, "pattern")?.params?.mode ?? "linear") === "linear", say: "That was another repeat. Try again: click Line repeat." } }; // (copies that stand alone leave no repeat step to read)
const round = repeat("round", "Round repeat", "circular", [
  keys("apply", "Make them", "Press Enter.", ["Enter"], (f) => roundOpen(f) && f.rep!.count === 6 && f.rep!.angle === 180),
  step("angle", "The angle", "Click the degrees box and type 180.", "type", (f) => roundOpen(f) && f.rep!.count === 6, [chipBox(1)]),
  step("count", "How many", "Click the n box and type 6.", "type", roundOpen, [chipBox(0)]),
  ...circular,
]);
const switching = repeat("switch", "Line or round", "circular", [
  keys("apply", "Make them", "Press Enter.", ["Enter"], roundOpen),
  step("switch", "Turn it round", "Click the icon on the orb.", "click", lineOpen, [dom('[data-guide-part="modeSwitch"]')]),
  ...linear,
]);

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

const oneFeature: Chapter = {
  id: "feature",
  name: "Repeat one feature",
  ops: ["linear"],
  build: bossed,
  done: ["added:pattern", "used:linear"],
  steps: [
    keys("apply", "Make the copies", "Press Enter.", ["Enter"], (f) => lineOpen(f) && f.rep!.count === 3 && f.rep!.apart === 18 && thisFeature(f)),
    step("feature", "The boss only", "Click This feature: only the boss is repeated.", "click", (f) => lineOpen(f) && !thisFeature(f), [dom('[data-guide-choice="Repeat:repeat:feature"]')]),
    mm(step("apart", "The distance", "Click the Apart box and type 18.", "type", (f) => lineOpen(f) && f.rep!.count === 3, [chipBox(1)]), [18]),
    step("count", "How many", "Click the Copies box and type 3.", "type", lineOpen, [chipBox(0)]),
    ...fromRing((f) => !!f.pick.faces, "repeat", "Repeat", "op:linear", "Line repeat", ["linear"]),
    pickBoss,
  ],
};

/** the small block and a second one off to the side: a corner of it is the point the copies turn round */
const offCentre = (s: Base) => pair(s, [[square(0, 16), 12], [square(44, 8), 12]]);
const turnedAbout = (f: Facts): boolean => Math.abs((f.rep?.cx ?? 0) - 48) < 0.01;
const centre: Chapter = {
  id: "centre",
  name: "Turn about another point",
  must: only("circular")!,
  ops: ["circular"],
  build: offCentre,
  done: ["added:pattern"],
  steps: [
    keys("apply", "Make them", "Press Enter.", ["Enter"], (f) => roundOpen(f) && turnedAbout(f)),
    step("point", "The new centre", "Click the top corner of the small block.", "click", (f) => roundOpen(f) && !!f.rep!.ball && !turnedAbout(f), [{ spot: [[48, 4, 12]] }]),
    step("ball", "Move the centre", "Click the ball at the middle of the circle.", "click", (f) => roundOpen(f) && !f.rep!.ball && !turnedAbout(f), [{ handle: "pivot" }]),
    ...circular,
  ],
};

const REPEAT: Course = { id: "repeat", name: "Line, round and path repeat", group: "Repeat", chapters: [line, spacing, standAlone, switching, round, path, independent, oneFeature, centre] };

export const MOVE: readonly Course[] = [MOVE_COURSE, ASSEMBLE, LOOK, JOINTS, COPY, REPEAT];
