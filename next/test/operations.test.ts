// Operations and arrows (pull, extrude, round, chamfer, typed numbers): the descriptions of `interaction/operations.ts`, the steps they make (`interaction/extrude.ts`), the one rule that places an arrow (`interaction/arrowspot.ts`) and the controller that holds an open operation (`controllers/operationcontrol.ts`), with no page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { home, project, rightOf, viewHeight, forwardDepth, type Cam } from "../src/view/camera.ts";
import { settings } from "../src/settings.ts";
import type { V3 } from "../src/geometry/vec.ts";
import type { Frame } from "../src/view/planes.ts";
import type { Step } from "../src/engine/steps/steps.ts";
import { stretchRecipe } from "../src/interaction/stretch.ts";
import { loftOp, revolveOp, sweepOp, type LoftOperation, type SweepOperation } from "../src/interaction/operations.ts";
import { copyOp, extrudeOp, hollowOp, mirrorOp, pushOp, repeatOp, scaleOp, roundOp, type PullInfo } from "../src/interaction/operations.ts";
import { extrudeSteps } from "../src/interaction/extrude.ts";
import { mint } from "../src/engine/kernel/id.ts";
import { activeOf, nextNumber, okNumber, stepped, withValue } from "../src/interaction/operation.ts";
import { asideMm, spotBeside, wayAcross } from "../src/interaction/arrowspot.ts";
import { createOperations, type OperationHost } from "../src/controllers/operationcontrol.ts";
import type { Operation } from "../src/interaction/operation.ts";

const W = 1100, H = 720;
const id = { base: "f", pieces: [] } as never;
const frame: Frame = { origin: [0, 0, 5], normal: [0, 0, 1], u: [1, 0, 0] };
const region = { pick: [5, 2.5] as [number, number], loops: [[[0, 0], [10, 0], [10, 5], [0, 5]]] as [number, number][][], centre: [5, 2.5] as [number, number], area: 50 };
const sketchDef = {} as never;
const kindsOf = (steps: readonly Step[]) => steps.map((s) => s.kind);
/** the controller with a host that records what it is told */
function rig() {
  const changes: Step[][] = [], said: string[] = [];
  const host: OperationHost = {
    view: () => ({ cam: home(), w: W, h: H }),
    pick: () => null, recipe: () => [], busy: () => false,
    change: (s) => { changes.push(s); }, ask: async () => ({ ok: false, why: "no" }), say: (t) => { said.push(t); }, tilt: () => {},
  };
  return { ops: createOperations(host), changes, said };
}
const facePush = (more = false): Operation =>
  pushOp({
    ref: id, body: "e1", at: [0, 0, 0], normal: [0, 0, 1], positions: new Float32Array(9),
    kinds: [{ mode: "push", ok: true, why: "", suggested: true }, { mode: "edit", ok: true, why: "", suggested: false }],
    ...(more ? { more: [{ ref: { base: "g", pieces: [] } as never, normal: [1, 0, 0] as V3, positions: new Float32Array(9) }] } : {}),
  });
const edgeRound = (): Operation => roundOp({ body: "e1", edges: [{ a: id, b: id }] as never, kind: "fillet", at: [0, 0, 0], normal: [0, 0, 1] }, 2);
/** where the arrow's middle is on the screen (the camera looks at the origin) */
const mid = () => { const q = project(home(), [0, 0, 0], W, H); return [q.x, q.y] as const; };

test("[K16] pulling an extrude out makes a solid body, into a body a see-through cut; a pull of nothing makes nothing", () => {
  const free = extrudeOp({ key: "k", frame, def: sketchDef, region, source: null, current: () => null }, 0);
  assert.equal((free.ghost as { adds?: boolean }).adds, true, "a drawing with no body: a body is made, whichever way");
  assert.equal((free.withPull(-4)!.ghost as { adds?: boolean }).adds, true);
  const onBody = extrudeOp({ key: "k", frame, def: sketchDef, region, source: { face: id, body: "e1" }, current: () => "e1" }, 0);
  assert.equal((onBody.withPull(6)!.ghost as { adds?: boolean }).adds, true, "pulled out of a body it adds");
  const cut = onBody.withPull(-6)!;
  assert.equal((cut.ghost as { adds?: boolean }).adds, false, "pushed into a body it is drawn as a cut");
  assert.equal((cut.ghost as { d: number }).d, -6);
  assert.deepEqual(onBody.plan([]), { kind: "nothing" }, "a pull of nothing makes nothing");
});

test("[K16] Enter applies an open operation, Esc gives it up, and a number of nothing makes nothing", () => {
  let r = rig();
  r.ops.open(extrudeOp({ key: "k", frame, def: sketchDef, region, source: null, current: () => null }, 7));
  assert.equal(r.ops.key("Enter"), true);
  assert.equal(r.changes.length, 1, "Enter made the steps");
  assert.deepEqual(kindsOf(r.changes[0]!), ["sketch", "extrude"]);
  assert.equal(r.ops.debug().pull, null, "and the operation is closed");
  r = rig();
  r.ops.open(extrudeOp({ key: "k", frame, def: sketchDef, region, source: null, current: () => null }, 7));
  assert.equal(r.ops.cancel(), true);
  assert.equal(r.changes.length, 0, "Esc made nothing");
  assert.equal(r.ops.debug().pull, null);
  r = rig();
  r.ops.open(extrudeOp({ key: "k", frame, def: sketchDef, region, source: null, current: () => null }, 0));
  assert.equal(r.ops.valid(), false, "a distance of nothing is not valid");
  r.ops.apply();
  assert.equal(r.changes.length, 0, "a pull of nothing makes nothing");
});

test("[K17] an extrude is a sketch step and an extrude step; later it is joined by a combine: add with the plane's direction, cut against it", () => {
  const plain = extrudeSteps([], null, sketchDef, frame, [5, 2.5], 8);
  assert.deepEqual(kindsOf(plain), ["sketch", "extrude"]);
  assert.equal((plain[1]!.params as { d: number }).d, 8);
  assert.deepEqual(plain[1]!.inputs, [plain[0]!.id], "the extrude is of the sketch");
  const join = extrudeSteps([], "x9", sketchDef, frame, [5, 2.5], 8);
  assert.deepEqual(kindsOf(join), ["sketch", "extrude", "combine"]);
  assert.deepEqual(join[2]!.params, { mode: "add" });
  assert.deepEqual(join[2]!.inputs, ["x9", join[1]!.id], "joined to the model as it is now");
  const cut = extrudeSteps([], "x9", sketchDef, frame, [5, 2.5], -3, { face: id, body: "e1" });
  assert.deepEqual(cut[2]!.params, { mode: "cut" }, "against the direction with a body there it cuts");
  assert.deepEqual(cut[0]!.inputs, ["e1"], "a sketch on a face is of the body");
  assert.deepEqual(extrudeSteps(cut, "x9", sketchDef, frame, [5, 2.5], 1).map((s) => s.id).filter((i) => cut.some((c) => c.id === i)), [], "ids already in the recipe are not used again");
});

test("[K24] a face pulled out adds and in cuts: the arrow stands at the face's place along its normal, the number is typed over, applying makes a push step", () => {
  const op = facePush();
  assert.deepEqual(op.handle, { kind: "pull", base: [0, 0, 0], normal: [0, 0, 1] });
  assert.equal(op.options.find((o) => o.on)?.id, "push");
  const out = op.withPull(4)!, into = op.withPull(-2.5)!, typed = withValue(op, 10)!;
  assert.equal(activeOf(out)!.value, 4);
  assert.equal(activeOf(typed)!.value, 10);
  const stepOf = (o: Operation) => { const p = o.plan([]); assert.equal(p.kind, "steps"); return (p as { steps: Step[] }).steps; };
  assert.deepEqual(stepOf(out).map((s) => [s.kind, (s.params as { dist: number }).dist]), [["push", 4]]);
  assert.deepEqual(stepOf(into).map((s) => [s.kind, (s.params as { dist: number }).dist]), [["push", -2.5]]);
  assert.equal(stepOf(typed)[0]!.inputs[0], "e1", "the push is of the body");
  assert.deepEqual(op.plan([]), { kind: "nothing" });
});

test("[K25] round and chamfer: one size, pulled out a round and in a chamfer, a size of nothing or less makes nothing, applying makes a round step", () => {
  const r = edgeRound();
  assert.equal(activeOf(r)!.value, 2);
  const c = r.withPull(-3)!;
  assert.equal(c.options.find((o) => o.on)?.id, "chamfer");
  assert.equal(activeOf(c)!.value, 3);
  assert.equal(r.withPull(1.5)!.options.find((o) => o.on)?.id, "fillet");
  assert.equal(withValue(r, 0), null);
  assert.equal(withValue(r, -1), null);
  assert.equal(r.withPull(0.001), null);
  const p = c.plan([]);
  assert.equal(p.kind, "steps");
  const s = (p as { steps: Step[] }).steps[0]!;
  assert.equal(s.kind, "round");
  assert.deepEqual({ size: (s.params as { size: number }).size, mode: (s.params as { mode: string }).mode }, { size: 3, mode: "chamfer" });
  assert.equal((s.params as { edges: unknown[] }).edges.length, 1);
});

test("[K31 K73] one rule places an arrow: 44 px from the click across the thing the way the camera's right goes, on the thing; the click when none", () => {
  const cam: Cam = home();
  const click: V3 = [3, 4, 5];
  const mm = asideMm(cam, H, click);
  assert.ok(Math.abs(mm - (settings.helpers.arrowAsidePx * viewHeight(cam, forwardDepth(cam, click))) / H) < 1e-9, "the step is arrowAsidePx pixels, in mm where the click is");
  assert.equal(settings.helpers.arrowAsidePx, 44);
  const way = wayAcross(cam, [0, 0, 1]);
  assert.ok(Math.abs(way[2]) < 1e-9, "the way lies in the surface");
  const r = rightOf(cam);
  assert.ok(way[0] * r[0] + way[1] * r[1] > 0.99, "and is the camera's right laid in it");
  const n: V3 = [r[0], r[1], r[2]], across = wayAcross(cam, n);
  assert.ok(Math.abs(across[0] * n[0] + across[1] * n[1] + across[2] * n[2]) < 1e-9 && Math.hypot(...across) > 0.99, "a surface facing along the camera's right: up laid in it instead");
  const onPlane = (p: V3): V3 => [p[0], p[1], 0];
  const q = spotBeside([0, 0, 0], [1, 0, 0], 10, onPlane);
  assert.deepEqual(q, [10, 0, 0], "a step along the way, on the thing");
  assert.deepEqual(spotBeside([0, 0, 0], [1, 0, 0], 10, (p) => [Math.max(-20, Math.min(p[0], 4)), 0, 0]), [-10, 0, 0], "the other side when one is too near the click");
  assert.deepEqual(spotBeside([1, 2, 3], [1, 0, 0], 10, () => [1, 2, 3]), [1, 2, 3], "the click itself when the thing has no place away from it");
});

test("[K31 K65] the arrow has a head at each end and is centred on its anchor; pulled it MOVES with the pull and is not stretched", () => {
  const { ops } = rig();
  ops.open(facePush(), true);
  const before = ops.drawing(null)!.handles[0]!;
  assert.equal(before.both, true, "a head at each end");
  assert.equal(before.points.length, 3);
  assert.deepEqual(before.points[1], [0, 0, 0], "its middle is at the anchor");
  const len0 = Math.hypot(before.points[2]![0]! - before.points[0]![0]!, before.points[2]![1]! - before.points[0]![1]!, before.points[2]![2]! - before.points[0]![2]!);
  const [x, y] = mid();
  assert.equal(ops.grab(x, y), true);
  ops.grabMove(x, y - 70);
  const pulled = ops.debug().pull!.pulled as number;
  assert.notEqual(pulled, 0, "the drag pulled");
  const after = ops.drawing(null)!.handles[0]!;
  assert.ok(Math.abs(after.points[1]![2]! - pulled) < 1e-9 && Math.abs(after.points[1]![0]!) < 1e-9, "its middle is the anchor plus the pull");
  const len1 = Math.hypot(after.points[2]![0]! - after.points[0]![0]!, after.points[2]![1]! - after.points[0]![1]!, after.points[2]![2]! - after.points[0]![2]!);
  assert.ok(Math.abs(len1 - len0) < 1e-9, `the same length: ${len0} then ${len1}`);
});

test("[K36] digits typed with an arrow showing begin the operation with that number: setting it makes it", () => {
  const { ops, changes } = rig();
  ops.open(facePush(), true);
  ops.askNumber(); // the first digit opens the number's box
  ops.typedBegun();
  ops.subject()!.on.set("d", 10);
  assert.equal(changes.length, 1, "Enter on the number made the operation");
  const s = changes[0]![0]!;
  assert.deepEqual([s.kind, (s.params as { dist: number }).dist], ["push", 10]);
  assert.equal(ops.debug().pull, null);
});

test("[K38] several faces are pulled together by one number, each along its own normal, one step each, and with no Move kind", () => {
  const op = facePush(true);
  assert.equal(op.options.length, 0, "no kinds to choose from");
  const p = withValue(op, 3)!.plan([]);
  assert.equal(p.kind, "steps");
  const steps = (p as { steps: Step[] }).steps;
  assert.deepEqual(kindsOf(steps), ["push", "push"]);
  assert.deepEqual(steps.map((s) => (s.params as { dist: number }).dist), [3, 3]);
  assert.deepEqual(steps[1]!.inputs, [steps[0]!.id], "each pushes the body the one before made");
  const g = op.withPull(3)!.ghost as { faceMove: { positions: Float32Array } };
  assert.ok(g.faceMove, "the ghost shows all the faces moved");
});

test("[K40] an arrow that came by itself shows no number until it is taken (dragged, a kind chosen, digits typed); the Extrude tool's shows it at once", () => {
  const facts = (r: ReturnType<typeof rig>) => r.ops.subject()!.info.facts.length;
  let r = rig();
  r.ops.open(facePush(), true);
  assert.equal(facts(r), 0, "untouched: no number");
  r.ops.askNumber();
  assert.equal(facts(r), 1, "digits typed show it");
  r = rig(); r.ops.open(facePush(), true); r.ops.option("edit");
  assert.equal(facts(r), 1, "a kind chosen shows it");
  r = rig(); r.ops.open(facePush(), true);
  const [x, y] = mid();
  r.ops.grab(x, y); r.ops.grabMove(x, y - 40); r.ops.grabEnd();
  assert.equal(facts(r), 1, "dragged shows it");
  r = rig(); r.ops.open(extrudeOp({ key: "k", frame, def: sketchDef, region, source: null, current: () => null }, 0));
  assert.equal(facts(r), 1, "the Extrude tool's shows it at once");
});

test("[K46] a pull arrow that is pressed is selected: it stays teal (hot) after the press, and is hot while pointed at", () => {
  const { ops } = rig();
  ops.open(facePush(), true);
  assert.deepEqual(ops.drawing(null)!.hot, [], "at rest it is not");
  const [x, y] = mid();
  assert.deepEqual(ops.drawing({ x, y })!.hot.length, 1, "pointed at it is");
  assert.deepEqual(ops.drawing({ x: 5, y: 5 })!.hot, []);
  assert.equal(ops.grab(x, y), true);
  assert.equal(ops.drawing(null)!.hot.length, 1, "pressed it is");
  ops.grabEnd();
  assert.equal(ops.drawing(null)!.hot.length, 1, "and it stays so when let go");
});

test("[K51] Arrow Up and Down change the live value of an open operation by a tenth", () => {
  const { ops } = rig();
  ops.open(facePush(), true);
  for (let i = 0; i < 3; i++) assert.equal(ops.key("ArrowUp"), true);
  assert.equal(ops.debug().pull!.d, 0.3);
  ops.key("ArrowDown");
  assert.equal(ops.debug().pull!.d, 0.2);
  const r = rig();
  r.ops.open(edgeRound(), true);
  r.ops.key("ArrowUp");
  assert.equal(r.ops.debug().pull!.d, 2.1, "a round of 2 is 2.1");
});

test("[K58] a pull on a round wall shows its diameter as the number: 50 typed on a 40 wall is an offset of 5", () => {
  const kinds: PullInfo[] = [{ mode: "offset", ok: true, why: "", suggested: true, cylinder: { r: 20, point: [0, 0, 0], dir: [0, 0, 1] } }];
  const base = { ref: id, body: "e1", at: [20, 0, 10] as V3, normal: [1, 0, 0] as V3, positions: new Float32Array(9), kinds };
  const boss = pushOp({ ...base, wall: { r: 20, grows: true } });
  assert.equal(activeOf(boss)!.value, 40, "the number is the diameter");
  const typed = withValue(boss, 50)!;
  assert.equal(activeOf(typed)!.value, 50);
  const steps = (typed.plan([]) as { steps: Step[] }).steps;
  assert.deepEqual([steps[0]!.kind, (steps[0]!.params as { dist: number }).dist], ["offsetFace", 5]);
  const hole = withValue(pushOp({ ...base, wall: { r: 20, grows: false } }), 50)!;
  assert.equal(((hole.plan([]) as { steps: Step[] }).steps[0]!.params as { dist: number }).dist, -5, "a hole's wall goes the other way");
});

test("[K102] a pull on a round wall made from a circle, or on a round or chamfer face, edits that step's own number: no ghost slides the face, the number is the diameter or the size", () => {
  const wallKinds: PullInfo[] = [
    { mode: "edit", ok: true, why: "", suggested: true },
    { mode: "offset", ok: false, why: "a face beside the wall is round", suggested: false, cylinder: { r: 20, point: [0, 0, 0], dir: [0, 0, 1] } },
  ];
  const base = { ref: id, body: "e1", at: [20, 0, 10] as V3, normal: [1, 0, 0] as V3, positions: new Float32Array(9) };
  const post = pushOp({ ...base, kinds: wallKinds, wall: { r: 20, grows: true } });
  assert.equal(activeOf(post)!.value, 40, "the number is the diameter");
  assert.equal(post.ghost, null, "a wall changes its radius: it is not slid along one direction");
  const ask = (withValue(post, 50)!.plan([]) as { ask: { what: string; dist: number; grows?: boolean } }).ask;
  assert.deepEqual([ask.what, ask.dist, ask.grows], ["originalEdit", 5, true]);
  const hole = withValue(pushOp({ ...base, kinds: wallKinds, wall: { r: 20, grows: false } }), 50)!;
  assert.equal((hole.plan([]) as { ask: { dist: number; grows?: boolean } }).ask.grows, false, "a hole's wall goes the other way");
  const chamfer = pushOp({ ...base, kinds: [{ mode: "edit", ok: true, why: "", suggested: true, size: 2.34 }] });
  assert.equal(activeOf(chamfer)!.value, 2.34, "the number is the size of the chamfer");
  assert.equal(chamfer.ghost, null);
  const bigger = withValue(chamfer, 3)!;
  assert.equal(Math.round((bigger.plan([]) as { ask: { dist: number } }).ask.dist * 100) / 100, -0.66, "a bigger size is a push in");
});

// ---- named numbers, a chamfer of two distances, hollow (`dec_operation_packaging`, the first slice) ----
const edgeA = { a: mint("A", "end"), b: mint("A", "side") } as never;
const chamferArgs = { body: "A", edges: [edgeA], kind: "chamfer" as const, at: [0, 0, 0] as V3, normal: [0, 1, 0] as V3 };
test("[K86] an operation's numbers are named: Tab goes round them, a typed value goes to the active one, and a number of nothing is refused for that number alone", () => {
  const one = roundOp(chamferArgs, 2);
  assert.equal(one.numbers.length, 1, "a plain chamfer has one number");
  assert.equal(nextNumber(one), "size", "Tab on the only number stays on it");
  const two = one.withOption("two");
  assert.deepEqual(two.numbers.map((n) => n.id), ["size", "size2"]);
  assert.equal(two.active, "size");
  const second = two.withActive(nextNumber(two));
  assert.equal(second.active, "size2");
  assert.equal(nextNumber(second), "size", "Tab on the last goes back to the first");
  const typed = withValue(second, 5)!;
  assert.equal(typed.numbers[1]!.value, 5, "the typed value went to the active number");
  assert.equal(typed.numbers[0]!.value, 2, "and the other stayed");
  assert.equal(second.withNumber("size2", 0), null, "a number of nothing is refused");
  assert.equal(second.withNumber("size", 3)!.numbers[1]!.value, two.numbers[1]!.value, "the other number is not refused or changed for it");
});
test("[K87] a chamfer of two distances: the second starts as the first, Swap faces shows only then, and the step carries size2 and swap", () => {
  const c = roundOp(chamferArgs, 2),
    two = c.withOption("two");
  assert.deepEqual(two.numbers.map((n) => n.value), [2, 2], "the second begins as the first");
  assert.ok(!c.options.some((o) => o.id === "swap"), "no swap with one distance");
  assert.ok(two.options.find((o) => o.id === "swap"), "swap with two");
  assert.equal(two.options.find((o) => o.id === "two")!.on, true);
  assert.equal(two.options.find((o) => o.id === "chamfer")!.on, false);
  const set = two.withNumber("size2", 1)!.withOption("swap");
  const p = set.plan([]);
  assert.equal(p.kind, "steps");
  const st = (p as { steps: { kind: string; params: Record<string, unknown> }[] }).steps[0]!;
  assert.equal(st.kind, "round");
  assert.deepEqual([st.params.mode, st.params.size, st.params.size2, st.params.swap], ["chamfer", 2, 1, true]);
  const plain = (c.plan([]) as { steps: { params: Record<string, unknown> }[] }).steps[0]!.params;
  assert.ok(!("size2" in plain) && !("swap" in plain), "one distance has neither");
  const back = set.withOption("fillet");
  assert.equal(back.numbers.length, 1, "a round has one number");
  assert.ok(!("size2" in (back.plan([]) as { steps: { params: Record<string, unknown> }[] }).steps[0]!.params));
  assert.equal(set.withPull(1.5)!.numbers.length, 1, "pulled out again it is a round with no second");
});
const faceIds = ["top", "wall", "floor"].map((r) => mint("A", r));
const hollowArgs = { body: "A", faces: [faceIds[0]!], all: faceIds, at: [0, 0, 0] as V3, normal: [0, 0, 1] as V3 };
test("[K88] hollow leaves the faces picked open (or keeps them), has one number, the arrow pulled in, and makes a shell step; nothing for a wall of nothing", () => {
  const h = hollowOp(hollowArgs, 2);
  assert.equal(h.numbers.length, 1);
  assert.equal(h.pulled, -2, "the arrow is pulled in by the wall");
  assert.equal(h.withPull(-3)!.numbers[0]!.value, 3);
  assert.equal(h.withPull(1), null, "pulled out is not a wall");
  assert.equal(withValue(h, 0), null);
  const p = h.plan([]) as unknown as { steps: { kind: string; params: { faces: unknown[]; t: number } }[] };
  assert.equal(p.steps[0]!.kind, "shell");
  assert.equal(p.steps[0]!.params.faces.length, 1);
  assert.equal(p.steps[0]!.params.t, 2);
  const keep = h.withOption("keep").plan([]) as unknown as typeof p;
  assert.equal(keep.steps[0]!.params.faces.length, 2, "keeping the one picked opens the other two");
  const all = hollowOp({ ...hollowArgs, faces: faceIds }, 2);
  assert.equal(all.options.find((o) => o.id === "keep")!.enabled, false, "all faces picked: nothing to keep open");
  assert.equal(all.withOption("keep").plan([]).kind, "nothing");
  // closed: no face open, the body's whole picked (no face) or the chip
  const whole = hollowOp({ ...hollowArgs, faces: [] }, 2);
  assert.equal(whole.options.find((o) => o.id === "closed")!.on, true, "a whole body begins closed");
  const cs = (whole.plan([]) as unknown as { steps: { kind: string; params: Record<string, unknown> }[] }).steps[0]!;
  assert.deepEqual([cs.kind, cs.params.closed, (cs.params.faces as unknown[]).length, cs.params.in !== undefined], ["shell", true, 0, true]);
  const chip = h.withOption("closed");
  assert.equal(chip.options.find((o) => o.id === "closed")!.on, true, "the chip closes it");
  assert.equal((chip.plan([]) as unknown as { steps: { params: Record<string, unknown> }[] }).steps[0]!.params.closed, true);
  assert.equal(whole.options.find((o) => o.id === "open")!.enabled, false, "no face picked: nothing to leave open");
});

test("[K89] a number is stepped by its own step and takes only what it says; an operation may have no numbers; the handle has a kind", () => {
  const mm = { id: "a", title: "A", value: 2.3 },
    count = { id: "n", title: "Count", value: 3, step: 1, min: 2, integer: true, unit: "" as const },
    deg = { id: "g", title: "Angle", value: 360, step: 1, unit: "deg" as const };
  assert.equal(stepped(mm, true), 2.4, "a tenth more, with no float tail");
  assert.equal(stepped(mm, false), 2.2);
  assert.equal(stepped(count, true), 4);
  assert.equal(stepped(count, false), 2);
  assert.equal(stepped(deg, false), 359);
  assert.ok(okNumber(mm, -5), "a number with no limits takes any number");
  assert.ok(!okNumber(mm, Infinity) && !okNumber(mm, NaN));
  assert.ok(okNumber(count, 2) && !okNumber(count, 1), "a count has its least");
  assert.ok(!okNumber(count, 2.5), "and is whole");
  // an operation with no numbers
  const none = roundOp(chamferArgs, 2),
    bare: Operation = { ...none, numbers: [], active: "" };
  assert.equal(activeOf(bare), null);
  assert.equal(withValue(bare, 3), null, "no value can be set on it");
  assert.equal(nextNumber(bare), "", "and Tab has nowhere to go");
  assert.equal(none.handle?.kind, "pull");
});

test("[K90] mirror is driven by the orb: no number, a plane as its frame, one mirror step", () => {
  const f: Frame = { origin: [5, 0, 0], u: [0, 1, 0], v: [0, 0, 1], normal: [1, 0, 0] } as Frame;
  const op = mirrorOp({ body: "b1", id: "mirror:1", frame: f });
  assert.equal(op.handle?.kind, "orb");
  assert.deepEqual([op.numbers.length, op.options.length], [0, 0]);
  assert.equal(activeOf(op), null);
  const g: Frame = { origin: [0, 3, 0], u: [1, 0, 0], v: [0, 0, 1], normal: [0, 5, 0] } as Frame;
  const moved = op.withFrame!(g);
  const st = (moved.plan([]) as unknown as { steps: { kind: string; params: { plane: { point: V3; normal: V3 } } }[] }).steps;
  assert.equal(st.length, 1);
  assert.equal(st[0]!.kind, "mirror");
  assert.deepEqual(st[0]!.params.plane.point, [0, 3, 0]);
  assert.deepEqual(st[0]!.params.plane.normal, [0, 1, 0], "the normal is made a unit");
});

test("[K91] repeat: a count, the orb's step in a line, the orb's axis and a turn round an axis", () => {
  const f = (x: number): Frame => ({ origin: [x, 0, 0], u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 2] }) as Frame;
  const op = repeatOp({ body: "b1", id: "repeat:1", start: [0, 0, 0] }, f(0));
  assert.equal(op.handle?.kind, "orb");
  assert.deepEqual(op.numbers.map((n) => [n.id, n.value]), [["n", 3]]);
  assert.equal(op.plan([]).kind, "nothing", "the orb has not moved: every copy would lie on the body");
  const moved = op.withFrame!(f(10)).withNumber("n", 4)!;
  const st = (moved.plan([]) as unknown as { steps: { kind: string; params: Record<string, unknown> }[] }).steps[0]!;
  assert.deepEqual([st.kind, st.params.kind, st.params.count, st.params.by], ["pattern", "linear", 4, [10, 0, 0]]);
  assert.equal(op.withNumber("deg", 90), null, "no turn in a line");
  const round = op.withOption("circular").withFrame!(f(0));
  assert.deepEqual(round.numbers.map((n) => [n.id, n.value]), [["n", 3], ["deg", 360]]);
  assert.equal(round.withNumber("deg", 720)!.numbers[1]!.value, 360, "never more than a whole turn");
  const cs = (round.withNumber("deg", 90)!.plan([]) as unknown as { steps: { params: { kind: string; deg: number; axis: { dir: V3 } } }[] }).steps[0]!.params;
  assert.deepEqual([cs.kind, cs.deg, cs.axis.dir], ["circular", 90, [0, 0, 1]]);
});

test("[K92] copy: the orb is where the copy goes; no number; a linear pattern of 2", () => {
  const f = (y: number): Frame => ({ origin: [0, y, 0], u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1] }) as Frame;
  const op = copyOp({ body: "b1", id: "copy:1", start: [0, 0, 0] }, f(0));
  assert.equal(op.handle?.kind, "orb");
  assert.deepEqual([op.numbers.length, op.options.length], [0, 0]);
  assert.equal(op.plan([]).kind, "nothing", "the orb has not moved: the copy would lie on the body");
  const st = (op.withFrame!(f(7)).plan([]) as unknown as { steps: { kind: string; params: Record<string, unknown> }[] }).steps[0]!;
  assert.deepEqual([st.kind, st.params.kind, st.params.count, st.params.by], ["pattern", "linear", 2, [0, 7, 0]]);
});

test("[K93] scale: the orb is the pivot, one factor, one scale step", () => {
  const f: Frame = { origin: [1, 2, 3], u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1] } as Frame;
  const op = scaleOp({ body: "b1", id: "scale:1" }, f);
  assert.equal(op.handle?.kind, "orb");
  assert.deepEqual(op.numbers.map((n) => [n.id, n.value]), [["k", 1]]);
  assert.equal(op.plan([]).kind, "nothing", "a factor of 1 changes nothing");
  assert.equal(op.withNumber("k", 0), null);
  assert.equal(op.withNumber("k", -2), null);
  const st = (op.withNumber("k", 2)!.plan([]) as unknown as { steps: { kind: string; params: Record<string, unknown> }[] }).steps[0]!;
  assert.deepEqual([st.kind, st.params.k, st.params.pivot], ["scale", 2, [1, 2, 3]]);
  const moved = op.withNumber("k", 2)!.withFrame!({ ...f, origin: [0, 0, 0] });
  assert.deepEqual((moved.plan([]) as unknown as { steps: { params: { pivot: V3 } }[] }).steps[0]!.params.pivot, [0, 0, 0]);
});

test("[K94] scale each way alone stretches the recipe, exactly, or says why not", () => {
  const box = (extra: Step[] = []): Step[] => [
    { id: "sk", kind: "sketchPolygon", params: { points: [[0, 0], [40, 0], [40, 30], [0, 30]] }, inputs: [] },
    { id: "A", kind: "extrude", params: { d: 20 }, inputs: ["sk"] },
    ...extra,
  ];
  const r = stretchRecipe(box(), [2, 1, 0.5], [0, 0, 0]);
  assert.ok("steps" in r);
  assert.deepEqual(r.steps[0]!.params.points, [[0, 0], [80, 0], [80, 30], [0, 30]]);
  assert.equal(r.steps[1]!.params.d, 10, "the distance along the plane's normal (z) is scaled by z's factor");
  assert.equal(r.steps[0]!.id, "sk", "the steps keep their names, so the faces keep theirs");
  // about a pivot not at the origin, a plane that is moved along its normal moves with it
  const up = stretchRecipe([{ id: "sk", kind: "sketchPolygon", params: { points: [[0, 0], [4, 0], [4, 4]], offset: 10 }, inputs: [] }], [1, 1, 2], [0, 0, 5]);
  assert.ok("steps" in up);
  assert.equal(up.steps[0]!.params.offset, 15);
  // a plane facing along X: local x is world y, local y is world z
  const yz = stretchRecipe([{ id: "sk", kind: "sketchPolygon", params: { plane: "YZ", points: [[1, 1], [2, 1], [2, 2]] }, inputs: [] }], [1, 3, 5], [0, 0, 0]);
  assert.ok("steps" in yz);
  assert.deepEqual(yz.steps[0]!.params.points, [[3, 5], [6, 5], [6, 10]]);
  // a move is stretched along each axis
  const mv = stretchRecipe(box([{ id: "m1", kind: "move", params: { by: [10, 10, 10] }, inputs: ["A"] }]), [2, 1, 3], [0, 0, 0]);
  assert.ok("steps" in mv);
  assert.deepEqual(mv.steps[2]!.params.by, [20, 10, 30]);
  // what would not stay exact is refused in words
  const circle: Step[] = [{ id: "c", kind: "sketchCircle", params: { r: 5 }, inputs: [] }];
  assert.ok("why" in stretchRecipe(circle, [2, 1, 1], [0, 0, 0]), "a circle would be an ellipse");
  assert.ok("steps" in stretchRecipe(circle, [2, 2, 1], [0, 0, 0]), "but not when the two ways across it are alike");
  assert.ok("why" in stretchRecipe(box([{ id: "R", kind: "round", params: { edges: [], size: 1 }, inputs: ["A"] }]), [2, 1, 1], [0, 0, 0]));
  assert.ok("why" in stretchRecipe(box(), [0, 1, 1], [0, 0, 0]), "a factor of nothing");
  // the operation: the chip, three numbers, the refusal
  const op = scaleOp({ body: "A", id: "scale:1" }, { origin: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1] } as Frame);
  const per = op.withOption("axes");
  assert.deepEqual(per.numbers.map((n) => n.id), ["kx", "ky", "kz"]);
  assert.equal(per.plan(box()).kind, "nothing");
  const two = per.withNumber("kx", 2)!;
  const plan = two.plan(box());
  assert.equal(plan.kind, "steps");
  assert.equal(two.plan([...box(), { id: "R", kind: "round", params: { edges: [], size: 1 }, inputs: ["A"] }]).kind, "refuse");
  assert.equal(scaleOp({ body: "A", id: "s", several: true }, { origin: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1] } as Frame).options[0]!.enabled, false);
});

test("[K94] the page's own sketch is stretched with its numbers", () => {
  const sketch = (cons: unknown[], extra: Record<string, unknown> = {}): Step[] => [
    {
      id: "s1",
      kind: "sketch",
      params: {
        frame: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] },
        points: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 40, y: 0 }, { id: "c", x: 40, y: 30 }, { id: "d", x: 0, y: 30 }],
        lines: [{ id: "ab", a: "a", b: "b" }, { id: "bc", a: "b", b: "c" }, { id: "cd", a: "c", b: "d" }, { id: "da", a: "d", b: "a" }],
        pick: [[20, 15]],
        constraints: cons,
        ...extra,
      },
      inputs: [],
    } as unknown as Step,
    { id: "e1", kind: "extrude", params: { d: 20 }, inputs: ["s1"] },
  ];
  const cons = [
    { id: "k1", kind: "horizontal", parts: ["ab"] },
    { id: "k2", kind: "length", parts: ["ab"], value: 40 },
    { id: "k3", kind: "length", parts: ["bc"], value: 30 },
    { id: "k4", kind: "perpendicular", parts: ["ab", "bc"] },
  ];
  const r = stretchRecipe(sketch(cons), [2, 3, 0.5], [0, 0, 0]);
  assert.ok("steps" in r, JSON.stringify(r));
  const p = r.steps[0]!.params as unknown as { points: { x: number; y: number }[]; pick: number[][]; constraints: { id: string; value?: number }[] };
  assert.deepEqual(p.points.map((q) => [q.x, q.y]), [[0, 0], [80, 0], [80, 90], [0, 90]]);
  assert.deepEqual(p.pick, [[40, 45]]);
  assert.deepEqual(p.constraints.filter((c) => c.value).map((c) => [c.id, c.value]), [["k2", 80], ["k3", 90]], "a length along x is scaled by x's factor, along y by y's");
  assert.equal(r.steps[1]!.params.d, 10);
  // a relation that would not hold is refused in words
  const eq = stretchRecipe(sketch([{ id: "k5", kind: "tangent", parts: ["ab", "bc"] }]), [2, 3, 1], [0, 0, 0]);
  assert.ok("why" in eq && /tangent/.test(eq.why));
  // all the same across the plane: everything holds, a radius is scaled
  const same = stretchRecipe(sketch([{ id: "k6", kind: "tangent", parts: ["ab", "bc"] }, { id: "k7", kind: "radius", parts: ["c1"], value: 5 }]), [2, 2, 3], [0, 0, 0]);
  assert.ok("steps" in same);
  assert.equal((same.steps[0]!.params as unknown as { constraints: { value?: number }[] }).constraints[1]!.value, 10);
  // a sketch on a face is refused
  assert.ok("why" in stretchRecipe(sketch([], { face: "x" }), [2, 1, 1], [0, 0, 0]));
});

test("[K96] revolve: the orb is the axis, one angle, a sketch, a revolve and a combine", () => {
  const frame: Frame = { origin: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1] } as Frame;
  const loops = [[[10, 0], [20, 0], [20, 30], [10, 30]]] as [number, number][][];
  const op = revolveOp({
    key: "k",
    frame,
    def: { points: [] } as never,
    region: { pick: [15, 15], loops, centre: [15, 15], area: 300 },
    current: () => "A",
    id: "revolve:k",
  });
  assert.equal(op.handle?.kind, "orb");
  assert.deepEqual(op.numbers.map((n) => [n.id, n.value]), [["deg", 360]]);
  assert.deepEqual(op.handle?.kind === "orb" && op.handle.frame.origin, [10, 15, 0], "the axis begins on the figure's left side");
  assert.deepEqual(op.handle?.kind === "orb" && op.handle.frame.u, [0, 1, 0], "along the plane's own v axis");
  assert.equal(op.withNumber("deg", 0), null);
  assert.equal(op.withNumber("deg", 361), null);
  const st = (op.withNumber("deg", 90)!.plan([]) as unknown as { steps: Step[] }).steps;
  assert.deepEqual(st.map((s) => s.kind), ["sketch", "revolve", "combine"]);
  assert.equal(st[1]!.params.deg, 90);
  assert.deepEqual(st[1]!.params.axis, { point: [10, 15, 0], dir: [0, 1, 0] });
  const turned = op.withFrame!({ ...frame, origin: [0, 0, 0], u: [0, 0, 2] } as Frame);
  assert.deepEqual(((turned.plan([]) as unknown as { steps: Step[] }).steps[1]!.params.axis as { dir: V3 }).dir, [0, 0, 1], "the direction is made a unit");
  assert.equal(op.label, "Revolve");
});

test("[K99] loft in the page: shapes added in order, chips, refused with one, steps with several", () => {
  const frame = (z: number): Frame => ({ origin: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1] }) as Frame;
  const shape = (key: string, z: number, at: [number, number]): { key: string; frame: Frame; def: never; region: { pick: [number, number]; loops: [number, number][][]; centre: [number, number]; area: number } } => ({
    key,
    frame: frame(z),
    def: { points: [] } as never,
    region: { pick: at, loops: [[[0, 0], [10, 0], [10, 10], [0, 10]]], centre: [5, 5], area: 100 },
  });
  const one = loftOp([shape("a", 0, [5, 5])], { current: () => "A" });
  assert.equal(one.handle, null);
  assert.deepEqual([one.numbers.length, one.kind], [0, "loft"]);
  assert.equal(one.plan([]).kind, "refuse", "one shape is not a loft");
  assert.match(one.say ?? "", /1 of at least 2/);
  // a second shape from another plane, a third; the same one twice is not taken
  assert.equal(one.withPick!(loftOp([shape("a", 0, [5, 5])])), null, "the same shape twice");
  const two = one.withPick!(loftOp([shape("b", 20, [5, 5])])) as LoftOperation;
  assert.equal(two.sections.length, 2);
  const three = two.withPick!(loftOp([shape("c", 30, [5, 5])])) as LoftOperation;
  assert.deepEqual(three.sections.map((x) => x.key), ["a", "b", "c"], "in the order clicked");
  assert.match(two.say ?? "", /2 of at least 2/);
  // the steps: a sketch for each, a loft with nothing it was not asked for, a combine that adds
  const plain = (two.plan([]) as unknown as { steps: Step[] }).steps;
  assert.deepEqual(plain.map((s) => s.kind), ["sketch", "sketch", "loft", "combine"]);
  assert.deepEqual(plain[2]!.params, {});
  assert.deepEqual(plain[2]!.inputs, [plain[0]!.id, plain[1]!.id]);
  assert.deepEqual(plain[3]!.inputs, ["A", plain[2]!.id]);
  // the chips
  const ids = two.options.map((o) => o.id);
  assert.deepEqual(ids.slice(0, 4), ["smooth", "ruled", "split", "nosplit"]);
  assert.ok(ids.includes("start:1") && ids.includes("rev:1"));
  const chosen = two.withOption("ruled").withOption("split").withOption("start:1").withOption("start:1").withOption("rev:0");
  const lp = ((chosen.plan([]) as unknown as { steps: Step[] }).steps[2]!).params;
  assert.deepEqual(lp, { ruled: true, split: true, shift: [0, 2], rev: [true, false] });
  assert.equal(chosen.options.find((o) => o.id === "rev:0")!.label, "Forward 1", "and back");
});

test("[K101] sweep in the page: a shape and a path in either order, chips, refused with one, steps with both", () => {
  const frame = (z: number): Frame => ({ origin: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1] }) as Frame;
  const shape = { key: "a", frame: frame(0), def: { points: [] } as never, region: { pick: [5, 5] as [number, number], loops: [[[0, 0], [10, 0], [10, 10], [0, 10]]] as [number, number][][], centre: [5, 5] as [number, number], area: 100 } };
  const path = { key: "p", frame: frame(0), def: { points: [], pick: [[1, 1]] } as never };
  const cur = { current: () => "A" };
  const a = sweepOp(shape, null, cur);
  assert.equal(a.handle, null);
  assert.equal(a.numbers.length, 0);
  assert.equal(a.plan([]).kind, "refuse", "a shape with no path");
  assert.match(a.say ?? "", /pick the path/);
  assert.equal(a.withPick!(sweepOp(shape, null)), null, "a second shape is not taken");
  const both = a.withPick!(sweepOp(null, path)) as SweepOperation;
  assert.ok(both.shape && both.path);
  // the other order
  const b = sweepOp(null, path, cur);
  assert.match(b.say ?? "", /pick the shape/);
  assert.ok((b.withPick!(sweepOp(shape, null)) as SweepOperation).shape);
  // the steps
  const st = (both.plan([]) as unknown as { steps: Step[] }).steps;
  assert.deepEqual(st.map((s) => s.kind), ["sketch", "sketch", "sweep", "combine"]);
  assert.deepEqual(st[2]!.inputs, [st[0]!.id, st[1]!.id]);
  assert.deepEqual(st[2]!.params, { place: "path" }, "a new sweep stands the shape on the path");
  assert.equal("pick" in st[1]!.params, false, "the path is the whole drawing, with no place");
  assert.deepEqual(st[0]!.params.pick, [[5, 5]]);
  assert.deepEqual(st[3]!.inputs, ["A", st[2]!.id]);
  // the chips
  assert.deepEqual(both.options.map((o) => [o.id, o.on]), [["path", true], ["sketch", false]]);
  assert.equal(((both.withOption("sketch").plan([]) as unknown as { steps: Step[] }).steps[2]!).params.place, "sketch");
  assert.equal(both.label, "Sweep");
});
