// Faults of the naming field test (`docs/naming_field_test.md`, items 1, 2, 3 and 5): a step stays on the face that was picked, or says that it is not sure.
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
import { nextId } from "../src/operation/scene.ts";

await kernel.init();

type V = [number, number, number];
const [XY, XZ] = [worldRef("XY"), worldRef("XZ")];
const sc = (s: any) => S.scene(s);
const parts = (s: any): any[] => Object.values(sc(s).parts);
const faces = (s: any) => parts(s).filter((p) => p.kind === "plane" && p.origin === "body" && p.mesh);
const volume = (s: any) => parts(s).reduce((t, p) => t + (p.kind === "body" ? p.volume ?? 0 : 0), 0);
function bounds(f: any): { lo: number[]; hi: number[] } {
  const points: number[][] = [];
  for (let i = 0; i + 2 < f.mesh.length; i += 3) points.push([f.mesh[i], f.mesh[i + 1], f.mesh[i + 2]]);
  return { lo: [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k]!))), hi: [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k]!))) };
}
const said = (s: any): string => [...Object.values(s.outcome.errors ?? {}), ...Object.values(s.outcome.doubts ?? {})].join(" ");
function chain(s: any, plane: any, points: V[], closed = true) {
  s = { ...s, sketchNow: null };
  const c = B.drawChain(sc(s), plane, points, closed, {});
  return { s: S.run(s, c.command), lines: c.lines, corners: c.corners, face: closed ? L.loopFaceRef(c.lines) : undefined };
}
function op(s: any, picked: any[], kind: string, extra: Record<string, unknown> = {}) {
  const started = startOp(sc(s), picked, kind as never);
  assert.ok(started.ok, "the step starts");
  const before = sc(s).steps.map((x: any) => x.id);
  const out = runOp(s, { ...(started as any).op, ...extra })!.session;
  return { s: out, id: sc(out).steps.map((x: any) => x.id).find((i: string) => !before.includes(i))! };
}
const push = (s: any, ref: any, value: number) => op(s, [ref], "pushpull", { value, typed: "", noEdit: true });
const move = (s: any, refs: any[], to: V[]) => S.run(s, { type: "batch", commands: refs.map((ref, i) => ({ type: "movePart", ref, to: to[i]! })) } as never);

test("the end of a bent sweep stays the end when the path is changed", () => {
  let s: any = S.createSession(kernel);
  const profile = chain(s, XY, [[-4, -4, 0], [4, -4, 0], [4, 4, 0], [-4, 4, 0]]);
  const path = chain(profile.s, XZ, [[0, 0, 0], [0, 0, 20], [30, 0, 20]], false);
  s = op(path.s, [profile.face, ...path.lines], "sweep").s;
  const end = faces(s).find((f) => f.stable?.endsWith(":end"));
  assert.ok(end);
  assert.deepEqual([bounds(end).lo[0], bounds(end).hi[0]], [30, 30]);
  s = push(s, end.ref, 3).s;
  const plain = volume(s);
  const line = sc(s).parts[path.lines[1]!] as any;
  s = move(s, [line.b], [[40, 0, 20]]);
  assert.equal(said(s), "");
  assert.ok(Math.abs(volume(s) - plain - 640) < 0.5, "the run is 10 longer and the pushed end went with it");
});

/** A shaft of radius 10 and 40 long with a groove at z 18..22; the wall below or above it pushed out by 1. */
function shaft(which: "lower" | "upper") {
  let s: any = S.createSession(kernel);
  const c = chain(s, XZ, [[0, 0, 0], [10, 0, 0], [10, 0, 40], [0, 0, 40]]);
  const turn = { pivot: [0, 0, 0], frame: [[0, 0, 1], [1, 0, 0], [0, 1, 0]], axis: 0, value: 360 };
  s = op(c.s, [c.face], "revolve", turn).s;
  const g = chain(s, XZ, [[7, 0, 18], [14, 0, 18], [14, 0, 22], [7, 0, 22]]);
  s = op(g.s, [g.face], "revolve", { ...turn, mode: "cut" }).s;
  const walls = (x: any) => parts(x).filter((p) => p.kind === "plane" && p.origin === "body" && p.mesh && (p.round || p.curved))
    .map(bounds).filter((b) => b.hi[2]! - b.lo[2]! > 1 && b.hi[0]! > 9).sort((p, q) => p.lo[2]! - q.lo[2]!).map((b) => [Math.round(b.lo[2]!), Math.round(b.hi[0]!)]);
  const wall = faces(s).find((f) => { const b = bounds(f); return (f.round || f.curved) && Math.abs(b.hi[0]! - 10) < 0.01 && (which === "upper" ? b.lo[2]! > 20 : b.hi[2]! < 20); });
  s = push(s, wall.ref, 1).s;
  const groove = (x: any, z: number) => move(x, g.corners, [[7, 0, z], [14, 0, z], [14, 0, z + 4], [7, 0, z + 4]]);
  return { s, walls, groove };
}

test("a pushed wall of a grooved shaft is the same wall wherever the groove is slid", () => {
  for (const which of ["lower", "upper"] as const) {
    const m = shaft(which);
    for (const z of [8, 30]) {
      const s = m.groove(m.s, z);
      assert.deepEqual(m.walls(s), [[0, which === "lower" ? 11 : 10], [z + 4, which === "upper" ? 11 : 10]]);
      assert.equal(said(s), "");
    }
  }
});

test("a groove slid off the end leaves one wall: the push says it is not sure", () => {
  const m = shaft("lower");
  assert.match(said(m.groove(m.s, -2)), /does not divide it any more/);
});


test("a face pushed level with another and made one with it: a later push of the whole says it is not sure", () => {
  let s: any = S.createSession(kernel);
  // a ledge at z 10 beside a tower up to z 22
  const c = chain(s, XZ, [[0, 0, 0], [40, 0, 0], [40, 0, 10], [15, 0, 10], [15, 0, 22], [0, 0, 22]]);
  s = op(c.s, [c.face], "pushpull", { value: 30, typed: "30", noEdit: true }).s;
  const top = (x: any, z: number) => faces(x).find((f) => bounds(f).lo[2] === z && bounds(f).hi[2] === z);
  const ledge = push(s, top(s, 10).ref, 3);
  s = push(ledge.s, top(ledge.s, 22).ref, 6).s;
  assert.equal(said(s), "");
  const flush = S.run(s, { type: "setStepParams", id: ledge.id, params: { depth: 12 } } as never);
  assert.match(said(flush), /has joined this face with another/);
  assert.equal(said(S.run(flush, { type: "setStepParams", id: ledge.id, params: { depth: 3 } } as never)), "");
});

/** A block 40 by 30 by 20 with `slots` along x, split 8 below its top; the cut face of one piece of the upper half pushed 2. `before` puts another slot into History ahead of the split. */
function halves(slots: [number, number][], piece: number) {
  let s: any = S.createSession(kernel);
  const c = chain(s, XY, [[0, 0, 0], [40, 0, 0], [40, 30, 0], [0, 30, 0]]);
  s = op(c.s, [c.face], "pushpull", { value: 20, typed: "20", noEdit: true }).s;
  const slot = (x: any, [y0, y1]: [number, number]) => {
    const top = faces(x).find((f) => bounds(f).lo[2] === 20);
    const plane = planeForDrawing(sc(x), top.ref);
    x = { ...(plane.command ? S.run(x, plane.command) : x), sketchNow: null };
    const r = B.drawRectangle(sc(x), plane.plane, [-5, y0, 20], [45, y1, 20], [1, 0, 0], [0, 1, 0]);
    x = S.run(x, r.command);
    return S.run(x, { type: "addStep", step: { id: nextId(sc(x), "s"), type: "extrude", parts: r.lines, params: { depth: -15, mode: "cut" } } } as never);
  };
  for (const q of slots) s = slot(s, q);
  const cursor = s.history.cursor;
  s = op(s, [faces(s).find((f) => bounds(f).lo[2] === 20).ref], "split", { value: 8, typed: "8" }).s;
  const cut = faces(s).filter((f) => { const b = bounds(f); return b.lo[0]! > 45 && b.lo[2] === 17 && b.hi[2] === 17; }).sort((p, q) => bounds(p).lo[1]! - bounds(q).lo[1]!)[piece];
  s = push(s, cut.ref, 2).s;
  /** The y ranges of the pieces of the upper half that now reach down to z 15. */
  const lowered = (x: any) => faces(x).map(bounds).filter((b) => b.lo[0]! > 45 && b.lo[2] === 15 && b.hi[2] === 15).map((b) => [b.lo[1], b.hi[1]]).sort((p, q) => p[0]! - q[0]!);
  const before = (q: [number, number]) => {
    let x = S.toggleInserting(S.goToCursor(s, cursor));
    if (!x.history.inserting) x = S.toggleInserting(x);
    x = slot(x, q);
    x = S.goToCursor(x, x.history.commands.length);
    return x.history.inserting ? S.toggleInserting(x) : x;
  };
  return { s, lowered, before };
}

test("a face of a half of a split body is the same face after a cut is put in before the split", () => {
  const m = halves([], 0);
  const x = m.before([20, 35]);
  assert.equal(said(x), "");
  assert.deepEqual(m.lowered(x), [[0, 20]]);
});

test("a piece of a half that a later cut divides again, or leaves alone, is told", () => {
  const divided = halves([[10, 14]], 1);
  assert.match(said(divided.before([20, 24])), /divided this face again/);
  const one = halves([[10, 14]], 0);
  assert.match(said(one.before([14, 35])), /only one is left/);
});
