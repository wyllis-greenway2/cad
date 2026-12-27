// Faults of the naming field test (`docs/naming_field_test.md`, items 11 and 12): a face that is there is found when bodies or halves swap size, and a constraint to the seam of a rim is not doubted needlessly.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import * as S from "../src/interaction/session.ts";
import * as B from "../src/operation/build.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import { nextId } from "../src/operation/scene.ts";

await kernel.init();

type V = [number, number, number];
const XY = worldRef("XY");
const sc = (s: any) => S.scene(s);
const parts = (s: any): any[] => Object.values(sc(s).parts);
const said = (s: any): string => [...Object.values(s.outcome.errors ?? {}), ...Object.values(s.outcome.doubts ?? {})].join(" ");
const bodies = (s: any) => parts(s).filter((p) => p.kind === "body" && p.ref !== "b/body/o");
const volumes = (s: any): number[] => (bodies(s).length ? bodies(s) : parts(s).filter((p) => p.kind === "body")).map((p) => Math.round(p.volume)).sort((a, b) => a - b);

/** The flat face of the body that faces `n` with its middle at `c` (a null coordinate is any). */
function face(s: any, n: V, c: (number | null)[]): any {
  const got = parts(s).filter((p) => {
    if (p.kind !== "plane" || p.origin !== "body" || !p.mesh || p.curved || p.round || p.rounded) return false;
    const m = p.mesh, mid = [0, 0, 0], way = [0, 0, 0];
    let area = 0;
    for (let i = 0; i + 8 < m.length; i += 9) {
      const [a, b, d] = [m.slice(i, i + 3), m.slice(i + 3, i + 6), m.slice(i + 6, i + 9)];
      const u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => d[k] - a[k]);
      const x = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      const one = Math.hypot(x[0]!, x[1]!, x[2]!) / 2;
      area += one;
      for (let k = 0; k < 3; k++) { mid[k]! += (one * (a[k] + b[k] + d[k])) / 3; way[k]! += x[k]! / 2; }
    }
    return n.every((v, k) => Math.abs(way[k]! / Math.hypot(way[0]!, way[1]!, way[2]!) - v) < 0.01) && c.every((v, k) => v === null || Math.abs(mid[k]! / area - v) < 0.1);
  });
  assert.equal(got.length, 1, `one face ${n} at ${c}`);
  return got[0];
}
function op(s: any, picked: any[], kind: string, value: number) {
  const started = startOp(sc(s), picked, kind as never);
  assert.ok(started.ok, "the step starts");
  const before = sc(s).steps.map((x: any) => x.id);
  const out = runOp(s, kind === "pushpull" ? { ...(started as any).op, value, typed: "", noEdit: true } : { ...(started as any).op, value, typed: String(value) })!.session;
  return { s: out, id: sc(out).steps.map((x: any) => x.id).find((i: string) => !before.includes(i))! };
}
const addStep = (s: any, type: string, ps: any[], params: any) => { const id = nextId(sc(s), "s"); return { s: S.run(s, { type: "addStep", step: { id, type, parts: ps, params } } as never) as any, id }; };
const setP = (s: any, id: string, params: any) => S.run(s, { type: "setStepParams", id, params } as never) as any;
function box() {
  let s: any = S.createSession(kernel);
  const r = B.drawRectangle(sc(s), XY, [0, 0, 0], [40, 30, 0], [1, 0, 0], [0, 1, 0]);
  s = S.run(s, r.command);
  return addStep(s, "extrude", r.lines, { depth: 20 }).s;
}
/** The plane to draw on the face `ref`. */
function on(s: any, ref: any) {
  s = { ...s, sketchNow: null };
  const pd = planeForDrawing(sc(s), ref) as any;
  if (pd.command) s = S.run(s, pd.command);
  return { s, plane: pd.plane };
}

test("a pushed face of a half is found when the halves of a split swap which is bigger", () => {
  const cut = op(box(), [face(box(), [0, 0, 1], [null, null, 20]).ref], "split", 8);
  const s = op(cut.s, [face(cut.s, [-1, 0, 0], [50, null, 1]).ref], "pushpull", 2).s;
  for (const depth of [9, 10, 12]) assert.equal(said(setP(s, cut.id, { depth })), "", `depth ${depth}`);
});

/** A box cut in two by a slot from x 10 to 14; `move` puts the slot elsewhere, so that the other of the two is the big one. */
function slotted() {
  let s = box();
  const d = on(s, face(s, [0, 0, 1], [null, null, 20]).ref);
  const r = B.drawRectangle(sc(d.s), d.plane, [10, -5, 20], [14, 35, 20], [1, 0, 0], [0, 1, 0]);
  s = addStep(S.run(d.s, r.command), "extrude", r.lines, { depth: -20, mode: "cut" }).s;
  const move = (x: any) => S.run(x, { type: "batch", commands: r.corners.map((ref: any) => { const a = (sc(x).parts[ref] as any).at; return { type: "movePart", ref, to: [a[0] < 12 ? 26 : 30, a[1], a[2]] }; }) } as never) as any;
  return { s, move };
}

test("a hollow of one of two bodies opens its face wherever the body with the face has gone", () => {
  const m = slotted();
  const wall = face(m.s, [-1, 0, 0], [14, null, null]);
  const made = op(m.s, [wall.ref], "hollow", 1).s;
  assert.equal(said(made), "");
  const moved = m.move(made);
  assert.equal(said(moved), "");
  assert.deepEqual(volumes(moved), [1464, 15600], "the right body, now the small one, is the hollow one");
  const opened = S.openSession(kernel, S.saveText(moved)) as any;
  assert.ok(opened.ok);
  assert.deepEqual(volumes(opened.value), [1464, 15600]);
  assert.equal(said(opened.value), "");
});

test("a hollow whose face both bodies have a face level with stays on the picked piece (`in_3728`)", () => {
  const m = slotted();
  const made = op(m.s, [face(m.s, [0, -1, 0], [5, null, null]).ref], "hollow", 1).s;
  const moved = m.move(made);
  assert.equal(said(moved), "");
  assert.deepEqual(volumes(moved), [3072, 6000], "the left body, now the big one, is the hollow one");
});

test("a hollow whose picked face has a name that passed to another piece of a split is not opened elsewhere", () => {
  const cut = addStep(box(), "split", ["b/body/o"], { xs: "8", ys: "", zs: "", spread: 0 });
  const made = op(cut.s, [face(cut.s, [-1, 0, 0], [60, 15, 10]).ref], "hollow", 1).s;
  for (const change of [{ ys: "15" }, { zs: "10" }]) assert.match(said(setP(made, cut.id, { xs: "8", ys: "", zs: "", spread: 0, ...change })), /face not found/);
});

const circleAt = (s: any, z: number, x = 20) => parts(s).find((p) => p.kind === "line" && p.origin === "body" && p.circle && Math.abs(p.circle.center[0] - x) < 0.01 && Math.abs(p.circle.center[2] - z) < 0.01);

/** A hollow box with a boss on its floor, the boss's rim chamfered, and a drawn point held to the seam of the chamfer's lower circle. */
function boss() {
  let s = box();
  const hollow = op(s, [face(s, [0, 0, 1], [null, null, 20]).ref], "hollow", 2);
  const d = on(hollow.s, face(hollow.s, [0, 0, 1], [null, null, 2]).ref);
  const c = B.drawCircle(sc(d.s), d.plane, [20, 15, 2], 5);
  s = addStep(S.run(d.s, c.command), "extrude", [c.circle], { depth: 8, mode: "add" }).s;
  s = op(s, [circleAt(s, 10).ref], "edge", -1).s;
  s = { ...s, sketchNow: null };
  const point = B.drawCircle(sc(s), XY, [60, -20, 0], 1);
  s = S.run(s, point.command);
  const seam = circleAt(s, 9).a;
  const hold = actionsFor(sc(s), [point.centre, seam]).find((a: any) => a.id === "coincident") as any;
  return { s: S.run(s, hold.run()) as any, wall: hollow.id, centre: point.centre };
}

test("a point held to the seam of a chamfered rim follows a changed wall with no mark", () => {
  const m = boss();
  assert.match(Object.values(sc(m.s).relations.at(-1)!.anchors!)[0]!.name!, /^@seam:/);
  for (const thickness of [3, 1.5, 5]) {
    const s = setP(m.s, m.wall, { thickness });
    assert.equal(said(s), "", `wall ${thickness}`);
    assert.deepEqual((s.outcome as any).lost ?? [], []);
    const at = (sc(s).parts[m.centre] as any).at;
    assert.ok(Math.hypot(at[0] - 25, at[1] - 15) < 1e-3, `wall ${thickness}: the point is on the seam, ${at}`);
  }
});
