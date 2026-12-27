// A push / pull on one piece of a face a cut divides stays on that piece when the cut is moved, resized or deepened (`dec_split_face_both_pieces`): the piece is told by what bounds it, not by where the face's
// name fell. Where it cannot be told the step says so, or is lost; never another piece with nothing said.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { sidesSaid, sameSide } from "../src/compiler/kernel/splitfaces.mjs";
import { createSession, scene, run, saveText, openSession, type Session } from "../src/interaction/session.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { createState } from "../src/interaction/controller.ts";
import { startRepick } from "../src/interaction/repick.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { worldRef } from "../src/shared/ref.ts";

await kernel.init();

type V = [number, number, number];
type Rect = ReturnType<typeof drawRectangle>;

const step = (s: Session, parts: unknown[], params: Record<string, unknown>): Session => run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts, params } } as never);

/** A box 40 x 30 x 20 with a slot across it at x 10..14, `depth` deep: 20 cuts it in two bodies, 5 only its top face. */
function slotted(depth = 20): { s: Session; slot: Rect; cut: string } {
  let s = createSession(kernel);
  const box = drawRectangle(scene(s), worldRef("XY"), [0, 0, 0], [40, 30, 0], [1, 0, 0], [0, 1, 0]);
  s = step(run(s, box.command), box.lines, { depth: 20 });
  const on = planeForDrawing(scene(s), flats(s).find((f) => f.n[2] > 0.99)!.ref);
  s = { ...s, sketchNow: null };
  if (on.command) s = run(s, on.command);
  const slot = drawRectangle(scene(s), on.plane!, [10, -5, 20], [14, 35, 20], [1, 0, 0], [0, 1, 0]);
  s = run(s, slot.command);
  const cut = nextId(scene(s), "s");
  return { s: step(s, slot.lines, { depth: -depth, mode: "cut" }), slot, cut };
}

/** The flat faces of the model: which way each looks and the box round it. */
function flats(s: Session) {
  return Object.values(scene(s).parts).flatMap((p) => {
    if (p.kind !== "plane" || p.origin !== "body" || !p.mesh || p.curved || p.rounded) return [];
    const m = p.mesh, lo: V = [1e9, 1e9, 1e9], hi: V = [-1e9, -1e9, -1e9];
    for (let i = 0; i < m.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, m[i + k]!); hi[k] = Math.max(hi[k]!, m[i + k]!); }
    const [u, v] = [p.u, p.v];
    const n: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    return [{ ref: p.ref, n, lo: lo.map(Math.round) as V, hi: hi.map(Math.round) as V }];
  });
}
/** the faces looking up, from the left: `x0..x1 z` each */
const tops = (s: Session) => flats(s).filter((f) => f.n[2] > 0.99 && f.hi[2] >= 20).sort((a, b) => a.lo[0] - b.lo[0] || a.lo[1] - b.lo[1]);
const said = (s: Session) => tops(s).map((f) => `${f.lo[0]}..${f.hi[0]} z${f.hi[2]}`);

function push(s: Session, face: unknown, by: number, edit = false): Session {
  const op = startOp(scene(s), [face as never], "pushpull");
  assert.ok(op.ok);
  return runOp(s, { ...op.op, value: by, typed: "", noEdit: !edit })!.session;
}
function fillet(s: Session, edge: unknown): Session {
  const op = startOp(scene(s), [edge as never], "edge");
  assert.ok(op.ok);
  return runOp(s, { ...op.op, value: 2, typed: "2" })!.session;
}
/** the left top piece (`at` 0) or the right one (1) pushed 2 mm */
const pushed = (at: number, depth = 20) => { const g = slotted(depth); return { ...g, s: push(g.s, tops(g.s)[at]!.ref, 2) }; };

/** the corners of a rectangle moved */
const move = (s: Session, rect: Rect, to: (at: V) => V): Session => run(s, { type: "batch", commands: rect.corners.map((ref) => ({ type: "movePart", ref, to: to((scene(s).parts[ref] as unknown as { at: V }).at) })) } as never);
const slotTo = (s: Session, slot: Rect, x0: number, x1: number): Session => move(s, slot, (a) => [a[0] < 12 ? x0 : x1, a[1], a[2]]);

const doubts = (s: Session) => Object.values(s.outcome.doubts ?? {});
const errors = (s: Session) => Object.values(s.outcome.errors ?? {});
const CHANGED = "the cut has changed: check which piece this step is on";
const JOINED = "the cut no longer divides this face, so all of it was moved: check the shape";
const GONE = "the piece of the face this step was on is gone: choose the face again";

test("a slot moved past the middle of the face, or widened, leaves the push on the piece it was made on", () => {
  for (const depth of [20, 5]) for (const at of [0, 1]) for (const [x0, x1] of [[26, 30], [19, 23], [2, 30]] as const) {
    const g = pushed(at, depth), s = slotTo(g.s, g.slot, x0, x1);
    assert.deepEqual(said(s), [`0..${x0} z${at ? 20 : 22}`, `${x1}..40 z${at ? 22 : 20}`], `depth ${depth}, piece ${at}, slot ${x0}..${x1}`);
    assert.deepEqual(doubts(s), []);
  }
});

test("a slot deepened or made shallower moves the push on the top face, never on another face", () => {
  for (const [from, to] of [[5, 20], [20, 5]] as const) for (const at of [0, 1]) {
    const g = pushed(at, from), s = run(g.s, { type: "setStepParams", id: g.cut, params: { depth: -to } });
    assert.deepEqual(said(s), [`0..10 z${at ? 20 : 22}`, `14..40 z${at ? 22 : 20}`]);
    assert.equal(Math.min(...flats(s).map((f) => f.lo[1])) + 0, 0, "the front face did not move");
    assert.deepEqual(errors(s), []);
  }
});

test("a push made before a round is not doubted for the face the round took from its piece", () => {
  const g = slotted();
  const edge = Object.values(scene(g.s).parts).find((p) => {
    if (p.kind !== "line" || p.origin !== "body") return false;
    const [a, b] = [p.a, p.b].map((r) => (scene(g.s).parts[r] as unknown as { at: V }).at);
    return [a!, b!].every((q) => Math.abs(q[1]) < 1e-6 && Math.abs(q[2] - 20) < 1e-6 && q[0] < 11);
  })!;
  const rounded = fillet(g.s, edge.ref);
  for (const at of [0, 1]) {
    const s = push(rounded, tops(rounded)[at]!.ref, 2);
    assert.deepEqual(doubts(s), []);
    const moved = slotTo(s, g.slot, 26, 30);
    assert.deepEqual(said(moved), [`0..26 z${at ? 20 : 22}`, `30..40 z${at ? 22 : 20}`]);
    assert.deepEqual(doubts(moved), []);
  }
});

test("where the piece cannot be told the step says so, and where it is gone the step is lost", () => {
  const g = pushed(0);
  const across = move(g.s, g.slot, (a) => [20 - (a[1] - 15), 15 + (a[0] - 12), a[2]]);
  // (nor can it be told which half keeps which body's name, which the cut step says)
  assert.deepEqual(doubts(across), ["more than one body could be meant here: check which one was changed", CHANGED], "a slot turned to run the other way");
  const turned = move(g.s, g.slot, (a) => [24 - a[0], 30 - a[1], a[2]]);
  assert.deepEqual(said(turned), ["0..10 z22", "14..40 z20"]);
  assert.deepEqual(doubts(turned), [CHANGED]);
  const off = slotTo(g.s, g.slot, 44, 48);
  assert.deepEqual(said(off), ["0..40 z22"]);
  assert.ok(doubts(off).includes(JOINED));
  const gone = slotTo(g.s, g.slot, -5, 8);
  assert.deepEqual(said(gone), ["8..40 z20"]);
  assert.deepEqual(errors(gone), [GONE]);
});

test("a step saved without what bounds its piece says when the face's name has gone to another piece", () => {
  const old = (s: Session): Session => {
    const text = saveText(s), cut = text.replace(/,\s*"fside":\s*"[^"]*"/g, "");
    assert.notEqual(cut, text);
    const got = openSession(kernel, cut);
    assert.ok(got.ok);
    return got.value;
  };
  const g = pushed(0);
  assert.deepEqual(doubts(slotTo(old(g.s), g.slot, 26, 30)), [CHANGED]);
  assert.deepEqual(doubts(slotTo(old(g.s), g.slot, 11, 15)), []);
  // the name of the left top is a front face's once the slot goes through: the top is still the one pushed, and that is said
  const h = pushed(0, 5), deep = run(old(h.s), { type: "setStepParams", id: h.cut, params: { depth: -20 } });
  assert.equal(Math.min(...flats(deep).map((f) => f.lo[1])) + 0, 0);
  assert.deepEqual(said(deep), ["0..10 z22", "14..40 z20"]);
  assert.deepEqual(doubts(deep), [CHANGED]);
});

test("after the slot is moved, pushing a piece again changes that piece's step, not the other's", () => {
  const g = slotted();
  let s = push(g.s, tops(g.s)[0]!.ref, 2);
  s = push(s, tops(s)[1]!.ref, 2);
  s = slotTo(s, g.slot, 26, 30);
  s = push(s, tops(s)[0]!.ref, 1, true);
  assert.deepEqual(said(s), ["0..26 z23", "30..40 z22"]);
});

test("Pick again offers the piece the push was on, not the one that has its name now", () => {
  const g = pushed(0), s = slotTo(g.s, g.slot, 26, 30);
  const id = scene(s).steps.find((x) => x.type === "pushPull")!.id;
  const view = startRepick(createState(s), id).repick!.view;
  const found = view.click.selection.map((r) => flats({ ...s, history: view.history, outcome: view.outcome } as Session).find((f) => f.ref === r));
  assert.deepEqual(found.map((f) => f && [f.lo[0], f.hi[0]]), [[0, 26]]);
});

test("what bounds a piece is told apart from its sibling's", () => {
  const names = [{ name: "a", n: [0, 0, 1], c: [0, 0, 0], split: [["top", "x_c"]] }, { name: "b", n: [0, 0, 1], c: [9, 0, 0], split: [["top", "x_c"]] }] as never;
  const of = sidesSaid(names, [{ name: "a|left" }, { name: "b|right" }, { name: "a|front" }, { name: "b|front" }]);
  assert.equal(of("a"), "@top +left -right");
  assert.equal(sameSide(of("a"), of("a")), "same");
  assert.equal(sameSide(of("a"), of("b")), "other");
  assert.equal(sameSide(of("a"), "@front +left"), "other");
  assert.equal(sameSide(of("a"), undefined), null);
});

/** a cut of `depth` from the top, between two corners */
function cutRect(s: Session, a: V, b: V, depth: number): { s: Session; rect: Rect } {
  const on = planeForDrawing(scene(s), tops(s)[0]!.ref);
  s = { ...s, sketchNow: null };
  if (on.command) s = run(s, on.command);
  const rect = drawRectangle(scene(s), on.plane!, a, b, [1, 0, 0], [0, 1, 0]);
  s = run(s, rect.command);
  return { s: step(s, rect.lines, { depth: -depth, mode: "cut" }), rect };
}
const shift = (s: Session, rect: Rect, dx: number): Session => move(s, rect, (a) => [a[0] + dx, a[1], a[2]]);

test("grooves cut later divide only the piece they are in: every strip of the picked one moves, no strip of the other", () => {
  for (const at of [0, 1]) for (const inPicked of [true, false]) {
    const g = slotted();
    const c = cutRect(g.s, [60, -5, 20], [61, 35, 20], 3), d = cutRect(c.s, [66, -5, 20], [67, 35, 20], 3);
    const moved = slotTo(push(d.s, tops(d.s)[at]!.ref, 2), g.slot, 26, 30);
    const [lo, hi] = (at === 1) === inPicked ? [31, 35] : [8, 17];
    const s = shift(shift(moved, c.rect, lo - 60), d.rect, hi - 66);
    for (const f of tops(s)) assert.equal(f.hi[2], (f.lo[0] >= 30) === (at === 1) ? 22 : 20, `piece ${at}, grooves ${inPicked ? "in it" : "in the other"}: ${said(s).join(" | ")}`);
    assert.deepEqual(doubts(s), []);
  }
});

test("on a face cut both ways a push is not doubted, and stays on its piece when a slot is moved", () => {
  const g = slotted();
  const both = cutRect(g.s, [-5, 14, 20], [45, 18, 20], 20).s;
  for (const piece of tops(both)) {
    const s = push(both, piece.ref, 2);
    assert.deepEqual(doubts(s), []);
    const moved = slotTo(s, g.slot, 26, 30), up = tops(moved).filter((f) => f.hi[2] === 22);
    assert.deepEqual(up.map((f) => [f.lo[0] === 0, f.lo[1]]), [[piece.lo[0] === 0, piece.lo[1]]]);
    assert.deepEqual(doubts(moved), []);
  }
});

test("a hole moved from one piece to the other says nothing of the push", () => {
  for (const at of [0, 1]) {
    const g = slotted();
    const on = planeForDrawing(scene(g.s), tops(g.s)[1]!.ref);
    let s: Session = { ...g.s, sketchNow: null };
    if (on.command) s = run(s, on.command);
    const hole = drawCircle(scene(s), on.plane!, [30, 15, 20], 1.5);
    s = step(run(s, hole.command), [hole.circle], { depth: -4, mode: "cut" });
    const pushedOn = push(s, tops(s)[at]!.ref, 2);
    const moved = run(pushedOn, { type: "movePart", ref: (scene(pushedOn).parts[hole.circle] as unknown as { center: string }).center, to: [5, 15, 20] } as never);
    assert.deepEqual(said(moved), [`0..10 z${at ? 20 : 22}`, `14..40 z${at ? 22 : 20}`]);
    assert.deepEqual(doubts(moved), []);
  }
});
