// Faults of the naming field test (`docs/naming_field_test.md`, items 4 and 6): a copy of a drawn repeat keeps its name when the grid changes, and a pull of one piece of a divided face never moves the other.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import * as S from "../src/interaction/session.ts";
import * as B from "../src/operation/build.ts";
import * as L from "../src/operation/loops.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { placements } from "../src/operation/repeat.ts";

await kernel.init();

type V = [number, number, number];
const sc = (s: any) => S.scene(s);
const parts = (s: any): any[] => Object.values(sc(s).parts);
function box(f: any): { lo: number[]; hi: number[] } {
  const points: number[][] = [];
  for (let i = 0; i + 2 < f.mesh.length; i += 3) points.push([f.mesh[i], f.mesh[i + 1], f.mesh[i + 2]]);
  return { lo: [0, 1, 2].map((k) => Math.round(Math.min(...points.map((p) => p[k]!)) * 100) / 100), hi: [0, 1, 2].map((k) => Math.round(Math.max(...points.map((p) => p[k]!)) * 100) / 100) };
}

test("a cell of a drawn repeat keeps its number when the rows, layers or columns are counted anew", () => {
  const cells = (v: number[]) => new Map(placements("linear", v).map((c) => [c.move.join(), c.key]));
  const some = cells([3, 20, 2, 15, 2, 5]);
  for (const other of [cells([3, 20, 3, 15, 2, 5]), cells([5, 20, 2, 15, 3, 5])]) for (const [at, key] of some) assert.equal(other.get(at), key);
  const flat = cells([3, 20, 1, 15, 1, 5]);
  for (const [at, key] of flat) assert.equal(some.get(at), key);
  const all = [...cells([5, 20, 4, 15, 3, 5]).values()];
  assert.equal(new Set(all).size, all.length);
});

const rect = (s: any, a: V, b: V, plane: any = worldRef("XY")) => {
  const r = B.drawChain(sc(s), plane, [a, [b[0], a[1], a[2]], b, [a[0], b[1], a[2]]], true, {});
  return { s: S.run({ ...s, sketchNow: null }, r.command), lines: r.lines };
};
function op(s: any, picked: any[], kind: string, value: number, extra: Record<string, unknown> = {}) {
  const started = startOp(sc(s), picked, kind as never);
  assert.ok(started.ok, "the step starts");
  return runOp(s, { ...(started as any).op, value, typed: "", noEdit: true, ...extra })!.session as any;
}
/** the flat faces of the top, at z 10 or above, as [x from, height] */
const tops = (s: any) => parts(s).filter((p) => p.kind === "plane" && p.origin === "body" && p.mesh).map((p) => ({ ref: p.ref, ...box(p) })).filter((f) => f.lo[2] === f.hi[2] && f.lo[2]! >= 10).sort((a, b) => a.lo[0]! - b.lo[0]!);
/** A block 40 by 20 by 10 with its two long or its two short top edges rounded, and a slot 3 deep across its top from y `y0` to `y1`. */
function slotted(edges: "long" | "short", y0: number, y1: number, slotFirst: boolean) {
  let s: any = S.createSession(kernel);
  const base = rect(s, [0, 0, 0], [40, 20, 0]);
  s = op(base.s, [L.loopFaceRef(base.lines)], "pushpull", 10);
  const round = (x: any) => {
    const at = (r: any) => (sc(x).parts[r] as any).at as V;
    const picked = parts(x).filter((e) => e.kind === "line" && e.origin === "body" && !e.mid && !e.circle && at(e.a)[2] === 10 && at(e.b)[2] === 10
      && (edges === "long" ? at(e.a)[1] === at(e.b)[1] && (at(e.a)[1] === 0 || at(e.a)[1] === 20) : at(e.a)[0] === at(e.b)[0] && (at(e.a)[0] === 0 || at(e.a)[0] === 40))).map((e) => e.ref);
    assert.equal(picked.length, 2);
    return op(x, picked, "edge", 2);
  };
  const cut = (x: any) => {
    const pd = planeForDrawing(sc(x), tops(x)[0]!.ref);
    if (pd.command) x = S.run(x, pd.command);
    const q = rect(x, [18, y0, 10], [22, y1, 10], pd.plane);
    const at = (r: any) => (sc(q.s).parts[r] as any).at as V;
    const xs = (p: any) => (p.corners ?? []).map((c: any) => at(c)[0]).sort((m: number, n: number) => m - n).join();
    const face = parts(q.s).filter((p) => p.kind === "face" && p.origin === "drawn" && xs(p) === "18,18,22,22").at(-1);
    assert.ok(face, "the slot is a figure");
    return op(q.s, [face.ref], "extrude", -3, { mode: "cut" });
  };
  return slotFirst ? round(cut(s)) : cut(round(s));
}

test("half of a top rounded on its side edges and cut across is pulled by itself", () => {
  for (const slotFirst of [false, true]) {
    const s = slotted("short", 0, 20, slotFirst);
    const pulled = op(s, [tops(s)[0]!.ref], "pushpull", 4);
    assert.deepEqual(tops(pulled).map((f) => f.lo[2]), [14, 10]);
  }
});

test("a half that only the round keeps apart from the other is not pulled with it: the pull says so", () => {
  for (const slotFirst of [false, true]) {
    const s = slotted("long", 2, 18, slotFirst);
    assert.deepEqual(tops(s).map((f) => f.lo[2]), [10, 10]);
    const pulled = op(s, [tops(s)[0]!.ref], "pushpull", 4);
    assert.deepEqual(tops(pulled).map((f) => f.lo[2]), [10, 10]);
    assert.match([pulled.message ?? "", ...Object.values(pulled.outcome.errors ?? {})].join(" "), /cannot be moved by itself/);
  }
});
