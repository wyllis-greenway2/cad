// The name of a half made by a later cut stays on it when an earlier cut is moved in the History, what does not stay is said, and a round wall pulled on one half of a split post changes that half alone.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run, type Session } from "../src/interaction/session.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { startOp } from "../src/interaction/operations.ts";
import { commitOp } from "../src/interaction/control/modal.ts";
import { linkCommand } from "../src/interaction/linkstate.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { worldRef } from "../src/shared/ref.ts";
import { LOOKS_MOVED, PULL_BOTH, PULL_JOINED } from "../src/interaction/bodylooks.ts";

await kernel.init();

type Body = { ref: string; id: string; volume: number; bbox: { min: number[]; max: number[] } };
type Figure = { command: never; lines?: unknown[]; circle?: unknown };
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body") as unknown as Body[];
const step = (s: Session, parts: unknown[], params: Record<string, unknown>): Session => run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts, params } } as never);
const onTop = (s: Session): { s: Session; plane: never } => {
  const face = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => i % 3 !== 2 || Math.abs(v - 20) < 1e-6))!.ref;
  const on = planeForDrawing(scene(s), face as never), at = { ...s, sketchNow: null };
  return { s: on.command ? run(at, on.command) : at, plane: on.plane as never };
};
function cut(s: Session, x0: number, y0: number, x1: number, y1: number): { s: Session; id: string } {
  const on = onTop(s);
  const f = drawRectangle(scene(on.s), on.plane, [x0, y0, 20], [x1, y1, 20], [1, 0, 0], [0, 1, 0]);
  const drawn = run(on.s, f.command);
  return { s: step(drawn, f.lines, { depth: -20, mode: "cut" }), id: nextId(scene(drawn), "s") };
}
/** A box 60 x 30 x 20 cut across at `a` and then at `b`, each body named. */
function twice(a: number, b: number): { s: Session; first: string; second: string } {
  const e = createSession(kernel);
  const box = drawRectangle(scene(e), worldRef("XY"), [0, 0, 0], [60, 30, 0], [1, 0, 0], [0, 1, 0]);
  const A = cut(step(run(e, box.command), box.lines, { depth: 20 }), a, -5, a + 4, 35), B = cut(A.s, b, -5, b + 4, 35);
  return { s: bodies(B.s).reduce((t, x) => run(t, { type: "rename", id: x.id, name: `N${x.id}` } as never), B.s), first: A.id, second: B.id };
}
const spans = (s: Session) => Object.fromEntries(bodies(s).map((b) => [scene(s).names?.[b.id] ?? b.id, `${Math.round(b.bbox.min[0]!)}-${Math.round(b.bbox.max[0]!)}`]));

test("a cut moved after a later one: each name stays on its piece", () => {
  for (const [a, b] of [[10, 20], [40, 20], [20, 40]] as const) {
    const g = twice(a, b);
    const moved = run(g.s, { type: "moveSteps", ids: [g.first], before: null });
    assert.deepEqual(spans(moved), spans(g.s), `${a} ${b}`);
    assert.doesNotMatch(moved.message ?? "", new RegExp(LOOKS_MOVED), `${a} ${b}`);
    assert.deepEqual(spans(run(moved, { type: "moveSteps", ids: [g.first], before: g.second })), spans(g.s), `${a} ${b} back`);
  }
});

test("an earlier cut removed or suppressed says nothing where the names stay, and says so where one cannot", () => {
  const kept = twice(40, 20);
  for (const c of [{ type: "removeStep", id: kept.first }, { type: "suppressStep", id: kept.first, on: true }] as const) assert.doesNotMatch(run(kept.s, c as never).message ?? "", new RegExp(LOOKS_MOVED));
  const lost = twice(20, 8); // (the second cut divides the piece the first made)
  for (const c of [{ type: "removeStep", id: lost.first }, { type: "suppressStep", id: lost.first, on: true }, { type: "moveSteps", ids: [lost.first], before: null }] as const) assert.match(run(lost.s, c as never).message ?? "", new RegExp(LOOKS_MOVED), c.type);
});

/** A post of radius 15 cut across into two halves. */
function post(): Session {
  const e = createSession(kernel);
  const c = drawCircle(scene(e), worldRef("XY"), [0, 0, 0], 15) as unknown as Figure;
  return cut(step(run(e, c.command), [c.circle], { depth: 20 }), -2, -18, 2, 18).s;
}
const pulled = (s: Session, diameter: number, left = 0): Session => {
  const wall = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.round && !!p.mesh && p.mesh.every((v, i) => i % 3 !== 0 || v <= left))!;
  const st = startOp(scene(s), [wall.ref], "pushpull") as { ok: true; op: object };
  return commitOp({ session: s, op: { ...st.op, typed: String(diameter), value: diameter }, cam: {}, aligned: [] } as never).session;
};

test("the wall of a linked post in two halves is its circle's: both change, or join, and it is said", () => {
  const s = post();
  assert.equal(pulled(s, 34).message, PULL_BOTH);
  assert.equal(pulled(s, 40).message, PULL_JOINED);
});

test("unlinked, the pull changes the picked half alone and the two stay two", () => {
  const linked = post();
  const s = run(linked, (linkCommand(scene(linked), scene(linked).steps[0]!.id, false) as { cmd: never }).cmd);
  const was = bodies(s);
  for (const d of [40, 24]) {
    const t = pulled(s, d), now = bodies(t);
    assert.equal(now.length, 2, `${d}`);
    assert.deepEqual(t.outcome.errors, {});
    const [a, b] = was.map((x) => now.find((y) => y.id === x.id)!.volume - x.volume);
    assert.equal([a, b].filter((v) => Math.abs(v!) > 1).length, 1, `${d}: ${a} ${b}`);
    assert.ok(now.every((x) => x.bbox.max[0]! <= -2 + 1e-6 || x.bbox.min[0]! >= 2 - 1e-6), `${d}: the slot stays`);
  }
});

test("the wall of a hole through two parts is all the way round on each: both change and nothing is said", () => {
  const e = createSession(kernel);
  const low = drawRectangle(scene(e), worldRef("XY"), [0, 0, 0], [60, 30, 0], [1, 0, 0], [0, 1, 0]);
  let s = step(run(e, low.command), low.lines, { depth: 10 });
  const face = (t: Session, z: number) => Object.values(scene(t).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => i % 3 !== 2 || Math.abs(v - z) < 1e-6))!.ref;
  const onto = (t: Session, z: number) => { const on = planeForDrawing(scene(t), face(t, z) as never), at = { ...t, sketchNow: null }; return { s: on.command ? run(at, on.command) : at, plane: on.plane as never }; };
  const a = onto(s, 10), high = drawRectangle(scene(a.s), a.plane, [0, 0, 10], [60, 30, 10], [1, 0, 0], [0, 1, 0]);
  s = step(run(a.s, high.command), high.lines, { depth: 10, mode: "new" });
  const b = onto(s, 20), c = drawCircle(scene(b.s), b.plane, [30, 15, 20], 8) as unknown as Figure;
  s = step(run(b.s, c.command), [c.circle], { depth: -30, mode: "cut" });
  const wall = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.curved)!;
  const st = startOp(scene(s), [wall.ref], "pushpull") as { ok: true; op: object };
  const t = commitOp({ session: s, op: { ...st.op, typed: "20", value: 20 }, cam: {}, aligned: [] } as never).session;
  assert.ok(bodies(t).every((x) => x.volume < bodies(s).find((y) => y.id === x.id)!.volume), "both holes grew");
  assert.equal(t.message ?? "", "");
});

test("an L-shaped half: the piece of the hole on it can still be made smaller", () => {
  const e = createSession(kernel);
  const box = drawRectangle(scene(e), worldRef("XY"), [0, 0, 0], [100, 60, 0], [1, 0, 0], [0, 1, 0]);
  let s = step(run(e, box.command), box.lines, { depth: 20 });
  const a = onTop(s), c = drawCircle(scene(a.s), a.plane, [30, 30, 20], 8) as unknown as Figure;
  s = step(run(a.s, c.command), [c.circle], { depth: -20, mode: "cut" });
  const hole = scene(s).steps.at(-1)!.id;
  s = cut(cut(s, 29, -5, 31, 45).s, 31, 43, 105, 45).s;
  s = run(s, (linkCommand(scene(s), hole, false) as { cmd: never }).cmd);
  assert.equal(bodies(s).length, 2);
  const was = bodies(s), t = pulled(s, 12, 29.1);
  assert.deepEqual(t.outcome.errors, {});
  const changed = bodies(t).filter((x) => Math.abs(x.volume - was.find((y) => y.id === x.id)!.volume) > 1);
  assert.equal(changed.length, 1, t.message ?? "");
});

test("a repeat's copy that changes with the pulled wall, and a cut's wall through two bodies, say nothing", () => {
  const e = createSession(kernel);
  const c = drawCircle(scene(e), worldRef("XY"), [0, 0, 0], 10) as unknown as Figure;
  let s = cut(step(run(e, c.command), [c.circle], { depth: 20 }), -15, -15, 15, 0).s;
  const body = bodies(s)[0]!;
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "pattern", parts: [body.ref], params: { mode: "linear", nx: 2, dx: 40, ny: 1, dy: 0, nz: 1, dz: 0 } } } as never);
  const wall = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.round)!;
  const st = startOp(scene(s), [wall.ref], "pushpull") as { ok: true; op: object };
  const t = commitOp({ session: s, op: { ...st.op, typed: "24", value: 24 }, cam: {}, aligned: [] } as never).session;
  assert.equal(t.message ?? null, null);
});
