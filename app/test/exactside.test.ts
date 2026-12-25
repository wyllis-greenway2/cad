// An exact side (`dec_sketch_exact_curve`, stage 1): a drawn line that is an ellipse arc or a spline with the curve's own numbers, relative to its chord.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import type { Vec3 } from "../src/math/vec.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { drawExact, drawChain } from "../src/operation/build.ts";
import { materializeFigures } from "../src/operation/materialize.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { curvePoints, curveMid, loopPoints } from "../src/operation/part.ts";
import { regionsOf } from "../src/operation/regions.ts";
import type { ExactCurve, Line } from "../src/operation/part.ts";
import { exactSamples, exactStored, mirroredExact, reversedExact } from "../src/operation/exactside.ts";
import { toJSON, fromJSON } from "../src/operation/scene.ts";
import { apply } from "../src/operation/commands.ts";

await kernel.init();
const XY = worldRef("XY");
const N: Vec3 = [0, 0, 1];
const near = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);

// the upper half of an ellipse of radii 20 and 10 about (20, 0), from (40, 0) round to (0, 0) (it runs from b to a: the stored one is turned)
const half: ExactCurve = { kind: "ellipse", centre: [20, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1], major: 20, minor: 10, first: 0, last: Math.PI };
// a quadratic Bezier (a spline of three poles) from (0, 0) to (30, 0) bulging to y = 10
const bez: ExactCurve = { kind: "spline", degree: 2, poles: [[0, 0, 0], [15, 20, 0], [30, 0, 0]], knots: [0, 1], mults: [3, 3], first: 0, last: 1 };

const make = (curve: ExactCurve, a: Vec3, b: Vec3) => {
  let s = createSession(kernel);
  const d = drawExact(scene(s), XY, a, b, curve, N)!;
  assert.ok(d, "made");
  s = run(s, d.command);
  return { s, line: d.line };
};
const get = (s: ReturnType<typeof createSession>) => (r: string) => scene(s).parts[r as never];

test("an ellipse side: the samples are the ellipse, from a to b, in the world", () => {
  const { s, line } = make(half, [0, 0, 0], [40, 0, 0]);
  const p = scene(s).parts[line] as Line;
  assert.ok(p.exact && p.exact.kind === "ellipse");
  const pts = curvePoints(get(s), p)!;
  assert.deepEqual(pts[0], [0, 0, 0]); assert.deepEqual(pts[pts.length - 1], [40, 0, 0]);
  for (const q of pts) near(((q[0] - 20) / 20) ** 2 + (q[1] / 10) ** 2, 1, 1e-9);
  assert.ok(pts.every((q) => q[1] >= -1e-9), "the upper half");
  assert.ok(pts.length >= 40);
  assert.equal(curveMid(get(s), p), null, "no arc's middle: figures still use the chord");
});

test("a spline side: the Bezier's points, and it ends at its ends", () => {
  const { s, line } = make(bez, [0, 0, 0], [30, 0, 0]);
  const pts = curvePoints(get(s), scene(s).parts[line] as Line)!;
  for (const q of pts) near(q[1], 40 * (q[0] / 30) * (1 - q[0] / 30), 1e-9); // (y = 40 t (1 - t) for x = 30 t)
  near(Math.max(...pts.map((q) => q[1])), 10, 1e-9);
  assert.deepEqual(pts[0], [0, 0, 0]); assert.deepEqual(pts[pts.length - 1], [30, 0, 0]);
});

test("it goes with its ends: with an end moved the numbers are not touched and the curve follows the new chord", () => {
  let { s, line } = make(half, [0, 0, 0], [40, 0, 0]);
  const before = (scene(s).parts[line] as Line).exact;
  s = run(s, { type: "movePart", ref: (scene(s).parts[line] as Line).b, to: [0, 40, 0] });
  const p = scene(s).parts[line] as Line;
  assert.equal(p.exact, before, "the numbers are not touched");
  const pts = curvePoints(get(s), p)!;
  assert.deepEqual(pts[pts.length - 1], [0, 40, 0]);
  // the apex of the half ellipse was 10 out to the left of the middle of a chord of 40; the new chord runs up the y axis, so its left is -x
  const apex = pts[Math.floor(pts.length / 2)]!;
  near(apex[0], -10, 1e-9); near(apex[1], 20, 1e-9);
});

test("the numbers are the kernel's: stored, reversed and mirrored they are the same curve", () => {
  const e = exactStored(half, [0, 0, 0], [40, 0, 0], N)!;
  const f = exactStored(half, [40, 0, 0], [0, 0, 0], N)!;
  assert.ok(e && f);
  const ps = exactSamples(e), qs = exactSamples(reversedExact(e));
  near(ps[0]![0], qs[qs.length - 1]![0], 1e-12);
  // seen the other way along the same curve: the stored curve starts at its own side's first end
  near(exactSamples(f)[0]![0], 0, 1e-9);
  const m = exactSamples(mirroredExact(e));
  ps.forEach((q, i) => { near(m[i]![0], q[0], 1e-12); near(m[i]![1], -q[1], 1e-12); });
  assert.equal(exactStored({ ...half, n: [1, 0, 0] }, [0, 0, 0], [40, 0, 0], N), null, "not in the plane");
  assert.equal(exactStored({ ...half, kind: "hyperbola" }, [0, 0, 0], [40, 0, 0], N), null, "a hyperbola is not held yet");
});

test("it is saved and read back as it was, and a bad one is refused when it is added", () => {
  const { s, line } = make(bez, [0, 0, 0], [30, 0, 0]);
  const back = fromJSON(JSON.parse(JSON.stringify(toJSON(scene(s)))));
  assert.deepEqual((back.parts[line] as Line).exact, (scene(s).parts[line] as Line).exact);
  const good = scene(s).parts[line] as Line;
  const bad = (exact: Line["exact"], more: Partial<Line> = {}) => apply(scene(s), { type: "addPart", part: { ...good, ref: "drawn/lx" as never, exact, ...more } });
  assert.ok(!bad({ kind: "ellipse", centre: [0, 0], angle: 0, major: -1, minor: 1, first: 0, last: 1 }).ok, "a radius below zero");
  assert.ok(!bad({ kind: "spline", degree: 2, poles: [[0, 0], [1, 1]], knots: [0, 1], mults: [3, 3], first: 0, last: 1 }).ok, "too few poles");
  assert.ok(!bad(good.exact, { bulge: 0.2 }).ok, "an arc's number as well");
});

test("stage 2 and 6: a curve of the body is one exact side, and its copy into the sketch is one exact side, the same curve", () => {
  const ref = (s: string) => s as never;
  const base = { origin: "body" as const, movable: false, plane: XY };
  const exact = exactStored(half, [0, 0, 0], [40, 0, 0], N)!;
  const cmds = [
    { type: "addPart" as const, part: { ...base, ref: ref("body/c0"), kind: "corner" as const, at: [0, 0, 0] as Vec3 } },
    { type: "addPart" as const, part: { ...base, ref: ref("body/c1"), kind: "corner" as const, at: [40, 0, 0] as Vec3 } },
    { type: "addPart" as const, part: { ...base, ref: ref("body/curve"), kind: "line" as const, a: ref("body/c0"), b: ref("body/c1"), exact, curve: half } },
    { type: "addPart" as const, part: { ...base, ref: ref("body/close"), kind: "line" as const, a: ref("body/c1"), b: ref("body/c0") } },
  ];
  let sc = scene(createSession(kernel)); // (applied straight to the scene: a session derives its body parts from the kernel and would drop these)
  for (const c of cmds) { const r = apply(sc, c as never); assert.ok(r.ok, String(!r.ok && r.error)); if (r.ok) sc = r.value; }
  for (const outer of [["body/curve", "body/close"], ["body/close", "body/curve"]].map((l) => l.map(ref))) {
    const whole = materializeFigures(sc, [{ outer, holes: [] }], planeForDrawing);
    assert.ok(whole, "copied");
    const lines = whole.figs[0]!.outer;
    assert.equal(lines.length, 2, "the curve is one side and the closing line the other");
    let s2 = createSession(kernel); s2 = run(s2, { type: "batch", commands: whole.commands });
    const side = lines.map((l) => scene(s2).parts[l] as Line).filter((l) => l.exact);
    assert.equal(side.length, 1);
    const pts = curvePoints((r) => scene(s2).parts[r as never], side[0]!)!;
    for (const q of pts) near(((q[0] - 20) / 20) ** 2 + (q[1] / 10) ** 2, 1, 1e-9);
  }
});

test("stage 3: a line drawn across an exact side cuts the figure in two, with the areas the ellipse gives", () => {
  let s = createSession(kernel);
  s = run(s, drawExact(scene(s), XY, [0, 0, 0], [40, 0, 0], half, N)!.command);
  s = run(s, drawChain(scene(s), XY, [[40, 0, 0], [0, 0, 0]], false, { reuse: true }).command);
  s = run(s, drawChain(scene(s), XY, [[-5, 5, 0], [45, 5, 0]], false, { reuse: true }).command);
  const res = regionsOf(scene(s));
  const parts = new Map(res.parts.map((p) => [p.ref, p]));
  const look = (r: string) => parts.get(r as never) ?? scene(s).parts[r as never];
  const areas = res.faces.map((f) => { const poly = loopPoints(look as never, f.loop, f.corners); return Math.abs(poly.reduce((a, p, k) => a + (p[0] * poly[(k + 1) % poly.length]![1] - poly[(k + 1) % poly.length]![0] * p[1]), 0) / 2); }).sort((x, y) => x - y);
  assert.equal(areas.length, 2, "two faces");
  const above = 200 * (Math.acos(0.5) - 0.5 * Math.sqrt(0.75)); // the ellipse above y = 5
  assert.ok(Math.abs(areas[0]! - above) < 1.5, `${areas[0]} vs ${above}`);
  assert.ok(Math.abs(areas[0]! + areas[1]! - (Math.PI * 200) / 2) < 1.5, "together they are the half ellipse");
  // the pieces of the curve carry the curve's numbers, not chords
  assert.ok(res.parts.some((p) => p.kind === "line" && (p as Line).exact), "a piece of the curve is an exact side of its own");
});

// ---- stage 4: the kernel is given the curve itself
import { loopFaceRef } from "../src/operation/loops.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import type { Op } from "../src/interaction/operations.ts";
const volume = (s: ReturnType<typeof createSession>) => Object.values(scene(s).parts).filter((p) => p.kind === "body").reduce((t, p) => t + ((p as { volume?: number }).volume ?? 0), 0);
const extrudeOf = (curve: ExactCurve, a: Vec3, b: Vec3, depth: number) => {
  let s = createSession(kernel);
  const d = drawExact(scene(s), XY, a, b, curve, N)!;
  s = run(s, d.command);
  const close = drawChain(scene(s), XY, [b, a], false, { reuse: true });
  s = run(s, close.command);
  const face = loopFaceRef([d.line, ...close.lines] as never);
  assert.ok(scene(s).parts[face], "the loop is a face");
  const op = startOp(scene(s), [face as never], "extrude");
  assert.ok(op.ok, JSON.stringify(op));
  const made = runOp(s, { ...(op as { op: Op }).op, value: depth })!.session;
  assert.ok(!made.message, made.message ?? "");
  return volume(made);
};

test("stage 4: a half ellipse side extrudes to the analytic volume (the arcs that stood for it were off by a few parts in a thousand)", () => {
  near(extrudeOf(half, [0, 0, 0], [40, 0, 0], 7), (Math.PI * 20 * 10 / 2) * 7, 1e-6);
  near(extrudeOf(half, [40, 0, 0], [0, 0, 0], 7), (Math.PI * 20 * 10 / 2) * 7, 1e-6); // (the side drawn the other way round)
});

test("stage 4: a Bezier side extrudes to the area under it", () => {
  // y = 40 t (1 - t), x = 30 t: the area under it is 30 * 40 * (1/2 - 1/3) = 200
  near(extrudeOf(bez, [0, 0, 0], [30, 0, 0], 5), 200 * 5, 1e-6);
});

test("stage 3 and 4: the piece of a half ellipse a line cuts off extrudes to the exact segment's volume", () => {
  let s = createSession(kernel);
  s = run(s, drawExact(scene(s), XY, [0, 0, 0], [40, 0, 0], half, N)!.command);
  s = run(s, drawChain(scene(s), XY, [[40, 0, 0], [0, 0, 0]], false, { reuse: true }).command);
  s = run(s, drawChain(scene(s), XY, [[-5, 5, 0], [45, 5, 0]], false, { reuse: true }).command);
  const faces = Object.values(scene(s).parts).filter((p) => p.kind === "face" && (p as { pieces?: boolean }).pieces) as unknown as { ref: string; loop: string[]; corners: string[] }[];
  assert.equal(faces.length, 2);
  const area = (f: { loop: string[]; corners: string[] }) => { const poly = loopPoints((r) => scene(s).parts[r], f.loop as never, f.corners as never); return Math.abs(poly.reduce((a, p, k) => a + (p[0] * poly[(k + 1) % poly.length]![1] - poly[(k + 1) % poly.length]![0] * p[1]), 0) / 2); };
  const top = faces.sort((x, y) => area(x) - area(y))[0]!;
  const op = startOp(scene(s), [top.ref as never], "extrude");
  assert.ok(op.ok, JSON.stringify(op));
  const made = runOp(s, { ...(op as { op: Op }).op, value: 4 })!.session;
  assert.ok(!made.message, made.message ?? "");
  near(volume(made), 200 * (Math.acos(0.5) - 0.5 * Math.sqrt(0.75)) * 4, 1e-4); // (the cut points are rounded to a millionth of a mm in the sketch: 9e-9 of the volume)
});

// ---- stage 5: tangent to an exact curve
import { solve } from "../src/compiler/solver/solver.mjs";
import { lineHint } from "../src/interaction/hints.ts";
/** how far a line through `a` and `b` is from being tangent to the ellipse of radii 20 and 10 about (20, 0): its distance from the centre less the support of the ellipse in that direction */
const tangentGap = (a: [number, number], b: [number, number]) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
  return Math.abs(n[0]! * (20 - a[0]) + n[1]! * (0 - a[1])) - Math.sqrt(400 * n[0]! ** 2 + 100 * n[1]! ** 2);
};

test("stage 5: the solver keeps a line tangent to an exact curve while an end of it is held", () => {
  const side = exactStored(half, [0, 0, 0], [40, 0, 0], N)!;
  const r = solve({ points: { p: [0, 0], q: [40, 0], a: [-5, 12], b: [45, 14] } }, [
    { id: "f1", type: "fixed", p: "p", at: [0, 0] }, { id: "f2", type: "fixed", p: "q", at: [40, 0] }, { id: "f3", type: "fixed", p: "a", at: [-5, 12] },
    { id: "t", type: "tangentCurve", a: "a", b: "b", p: "p", q: "q", side },
  ]);
  assert.equal(r.status, "ok");
  assert.ok(Math.abs(tangentGap(r.points.a!, r.points.b!)) < 1e-6, `gap ${tangentGap(r.points.a!, r.points.b!)}`);
  // and again with the other end of the line held and the curve's end moved: the curve goes with its chord
  const r2 = solve({ points: { p: [0, 0], q: [40, 0], a: [-5, 12], b: [45, 14] } }, [
    { id: "f1", type: "fixed", p: "p", at: [0, 0] }, { id: "f2", type: "fixed", p: "q", at: [40, 0] }, { id: "f3", type: "fixed", p: "b", at: [45, 14] },
    { id: "t", type: "tangentCurve", a: "a", b: "b", p: "p", q: "q", side },
  ]);
  assert.equal(r2.status, "ok");
  assert.ok(Math.abs(tangentGap(r2.points.a!, r2.points.b!)) < 1e-6, `gap ${tangentGap(r2.points.a!, r2.points.b!)}`);
});

test("stage 5: a line begun above a half ellipse and aimed near its tangent takes it, and says tangent to the curve", () => {
  let s = createSession(kernel);
  const d = drawExact(scene(s), XY, [0, 0, 0], [40, 0, 0], half, N)!;
  s = run(s, d.command);
  const plane = scene(s).parts[XY] as never;
  const pv = { x: 0, y: 0, project: (p: Vec3): [number, number] => [p[0], p[1]] };
  const S: Vec3 = [0, 20, 0]; // (one of the two tangents from here touches the ellipse at (32, 8), the other at its end (0, 0))
  const aim = Math.atan2(8 - 20, 32 - 0) + 0.01; // (a little off the tangent)
  const base: Vec3 = [S[0] + 30 * Math.cos(aim), S[1] + 30 * Math.sin(aim), 0];
  const h = lineHint(scene(s), plane, S, pv as never, base);
  assert.ok(h.hints.some((x) => x.kind === "tangent" && x.ref === d.line), JSON.stringify(h.hints));
  assert.ok(Math.abs(tangentGap([S[0], S[1]], [h.at[0], h.at[1]])) < 1e-6, `the end is where the line is tangent: ${tangentGap([S[0], S[1]], [h.at[0], h.at[1]])}`);
});
