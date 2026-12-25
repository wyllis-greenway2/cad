// A step keeps the outline of the face it picked (`dec_split_face_both_pieces`, `in_3487`): when a cut put earlier in the history divides that face again, the step is made on every piece inside the
// outline, with a "?", and asks where a piece is only partly inside. Each kernel case is made flat and on a tilted body, with the real kernel.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { outlineText, piecesWithin, sidesOf } from "../src/compiler/kernel/faceoutline.mjs";
import { createSession, openSession, saveText, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { startOp } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { worldRef, type Ref } from "../src/shared/ref.ts";
import { drawRectangle } from "../src/operation/build.ts";

await kernel.init();

type V = [number, number, number];
type Face = { name: string; n: V; c: V; lo: V; hi: V; split?: [string, string][] };
type R = { ops: { id: string; error: string | null; doubt?: string; shift?: number[] }[]; volume: number; faceNames: Face[]; projections?: { id: string; curves: unknown[]; lost?: number; error?: string; guessed?: string }[] };
const ev = (ops: unknown[], more: object = {}): R => kernel.evaluate({ params: {}, names: true, ops, ...more } as never) as unknown as R;
const of = (r: R, id: string) => r.ops.find((o) => o.id === id)!;
const DIVIDED = "a cut added earlier in the history divided this face again: choose the face again";
const near = (a: number, b: number, why = "") => assert.ok(Math.abs(a - b) < 0.05, `${why} ${a} against ${b}`);

/** A body whose top is the plane through the origin leaning by `deg` about x: every figure is drawn in that plane's own numbers. */
function body(deg: number) {
  const a = (deg * Math.PI) / 180, n: V = [0, -Math.sin(a), Math.cos(a)], x: V = [1, 0, 0], y: V = [0, Math.cos(a), Math.sin(a)];
  const at = (u: number, v: number, w = 0): V => [0, 1, 2].map((k) => x[k]! * u + y[k]! * v + n[k]! * w) as V;
  const sketch = (id: string, points: number[][], w = 0, more: object = {}) => ({ id, type: "sketch", shape: "polygon", points, plane: "XY", origin: 0, frame: { origin: at(0, 0, w), xDir: x, normal: n }, ...more });
  const box = (x0: number, x1: number, y0 = 0, y1 = 10) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const block = (x0 = -30, x1 = 30) => [sketch("s_box", box(x0, x1), -20), { id: "x_box", type: "extrude", profile: "s_box", distance: 20 }];
  const cut = (id: string, target: string, points: number[][]) => [sketch(`s_${id}`, points), { id: `x_${id}`, type: "extrude", profile: `s_${id}`, target, distance: -6, mode: "cut" }];
  /** the block, the cuts `before` (put earlier in the history), then the cut the face was picked after */
  const model = (before: number[][][], after: number[][], x1 = 30) => {
    let ops: unknown[] = block(-30, x1), target = "x_box";
    for (const [i, points] of before.entries()) { ops = [...ops, ...cut(`new${i}`, target, points)]; target = `x_new${i}`; }
    return [...ops, ...cut("one", target, after)];
  };
  /** the top piece of `model([], after)` that reaches furthest along x, as a step keeps it */
  const pick = (after: number[][]) => {
    const r = ev(model([], after));
    const tops = r.faceNames.filter((f) => f.n.every((v, k) => Math.abs(v - n[k]!) < 1e-6) && Math.abs(f.c[0] * n[0] + f.c[1] * n[1] + f.c[2] * n[2]) < 1e-6);
    const f = tops.sort((p, q) => q.hi[0] - p.hi[0] || (q.hi[0] - q.lo[0]) - (p.hi[0] - p.lo[0]))[0]!;
    return { f, cuts: [...new Set((f.split ?? []).map((e) => e[1]))] };
  };
  return { n, at, sketch, box, block, cut, model, pick };
}

/** The outline text of a face of these corners (in the plane's numbers). */
function outlineOf(b: ReturnType<typeof body>, corners: number[][]): string {
  const p = corners.map(([u, v]) => b.at(u!, v!));
  // (a fan is enough for the shapes here: each is seen whole from its first corner)
  return outlineText(p.slice(2).flatMap((q, i) => [...p[0]!, ...p[i + 1]!, ...q]), b.n)!;
}

const SLOT = (x0: number, x1: number) => [[x0, 0], [x1, 0], [x1, 10], [x0, 10]];
const RIGHT = SLOT(2, 30);

for (const deg of [0, 30]) {
  const b = body(deg), WHOLE = 12000, ONE = 4 * 10 * 6;
  const pull = (outline: string | undefined, point: V, cuts: string[], name: string) => ({ id: "p", type: "faceExtend", target: "x_one", ref: { name, n: b.n, d: 0, point, cuts, ...(outline ? { outline } : {}) }, distance: 4 });
  const right = () => { const { f, cuts } = b.pick(SLOT(-2, 2)); return (outline: string | undefined, point: V = b.at(16, 5)) => pull(outline, point, cuts, f.name); };

  test(`${deg}: a slot put earlier through the picked face: both pieces inside the outline are pulled, with a "?"`, () => {
    const r = ev([...b.model([SLOT(20, 24)], SLOT(-2, 2)), right()(outlineOf(b, RIGHT))]);
    assert.equal(of(r, "p").error, null);
    assert.ok(of(r, "p").doubt);
    near(r.volume, WHOLE - ONE * 2 + (18 + 6) * 10 * 4);
  });

  test(`${deg}: a step saved without the outline keeps to the piece its point is on`, () => {
    const r = ev([...b.model([SLOT(20, 24)], SLOT(-2, 2)), right()(undefined)]);
    assert.equal(of(r, "p").error, null);
    near(r.volume, WHOLE - ONE * 2 + 18 * 10 * 4);
  });

  test(`${deg}: a hollow: both pieces inside the outline are left open`, () => {
    const { f, cuts } = b.pick(SLOT(-2, 2));
    const ref = { n: b.n, d: 0, point: b.at(16, 5), name: f.name, cuts };
    const model = b.model([SLOT(20, 24)], SLOT(-2, 2));
    const hollow = (more: object) => ev([...model, { id: "h", type: "shell", target: "x_one", thickness: 1, refs: [{ ...ref, ...more }] }]);
    const both = hollow({ outline: outlineOf(b, RIGHT) }), one = hollow({});
    assert.equal(of(both, "h").error, null);
    assert.ok(of(both, "h").doubt);
    assert.ok(both.volume < one.volume - 20, `more is open: ${both.volume} against ${one.volume}`);
  });

  test(`${deg}: divided twice, all three pieces`, () => {
    const r = ev([...b.model([SLOT(10, 12), SLOT(20, 24)], SLOT(-2, 2)), right()(outlineOf(b, RIGHT), b.at(6, 5))]);
    assert.equal(of(r, "p").error, null);
    near(r.volume, WHOLE - ONE - 2 * 10 * 6 - ONE + (8 + 8 + 6) * 10 * 4);
  });

  test(`${deg}: the block made shorter after the pick: what is left of the face is pulled`, () => {
    const r = ev([...b.model([SLOT(20, 24)], SLOT(-2, 2), 27), right()(outlineOf(b, RIGHT))]);
    assert.equal(of(r, "p").error, null);
    near(r.volume, WHOLE - 3 * 10 * 20 - ONE * 2 + (18 + 3) * 10 * 4);
  });

  test(`${deg}: the block made longer after the pick: a piece is only partly inside, so it asks`, () => {
    const r = ev([...b.model([SLOT(20, 24)], SLOT(-2, 2), 40), right()(outlineOf(b, RIGHT))]);
    assert.equal(of(r, "p").error, DIVIDED);
  });

  test(`${deg}: an L-shaped face: the piece in the corner the L leaves out is not pulled, though the L's box holds it`, () => {
    // a groove cuts the corner x 15..30, y 5..10 off the right top, leaving an L
    const groove = [[14, 4], [30, 4], [30, 5], [15, 5], [15, 10], [14, 10]];
    const L = [[2, 0], [30, 0], [30, 4], [14, 4], [14, 10], [2, 10]];
    const r0 = ev(b.model([], groove));
    const f = r0.faceNames.find((m) => m.n.every((v, k) => Math.abs(v - b.n[k]!) < 1e-6) && m.hi[0] > 29 && m.lo[0] < 0)!; // (the face with the groove cut in it: its L and its corner are one face's two pieces)
    const rest = r0.faceNames.filter((m) => m !== f && m.n.every((v, k) => Math.abs(v - b.n[k]!) < 1e-6) && Math.abs(m.c[0] * b.n[0] + m.c[1] * b.n[1] + m.c[2] * b.n[2]) < 1e-6);
    assert.ok(f && rest.length === 1, "the groove leaves two tops");
    const r = ev(b.model([], groove));
    assert.equal(r.faceNames.length, r0.faceNames.length);
    // the same kin judged by the outline of the L alone
    const sides = (m: Face) => sidesOf(outlineOf(b, m.lo[0] > 14.5 ? [[15, 5], [30, 5], [30, 10], [15, 10]] : L));
    const got = piecesWithin(outlineOf(b, L), b.n, b.at(6, 5), [f, ...rest], sides)!;
    assert.equal(got.partial, false);
    assert.equal(got.inside.length, 1);
    assert.ok(got.inside[0]!.lo[0] < 14.5);
  });

  test(`${deg}: a sketch on the divided face goes with the piece under its figure`, () => {
    const { f, cuts } = b.pick(SLOT(-2, 2));
    const figure = [[25, 3], [28, 3], [28, 7], [25, 7]];
    const on = { body: "x_one", name: f.name, plane: "d/p", step: "s", cuts, outline: outlineOf(b, RIGHT), points: figure.map(([u, v]) => b.at(u!, v!)) };
    const ops = [...b.model([SLOT(20, 24)], SLOT(-2, 2)), b.sketch("s_on", figure, 0, { on }), { id: "x_on", type: "extrude", profile: "s_on", target: "x_one", distance: -6, mode: "cut" }];
    const r = ev(ops);
    assert.equal(of(r, "x_on").error, null);
    assert.ok(of(r, "s_on").doubt);
    near(r.volume, WHOLE - ONE * 2 - 3 * 4 * 6);
  });

  test(`${deg}: a repeat's copy of that sketch is told as the figure it copies: over two heights, neither is chosen`, () => {
    const { f, cuts } = b.pick(SLOT(-2, 2));
    // (the piece x 24..30 is pulled alone, so the two pieces of the right top are not level)
    const before = ev(b.model([SLOT(20, 24)], SLOT(-2, 2)));
    const far = before.faceNames.find((m) => m.lo[0] > 23 && m.n.every((v, k) => Math.abs(v - b.n[k]!) < 1e-6) && Math.abs(m.c[0] * b.n[0] + m.c[1] * b.n[1] + m.c[2] * b.n[2]) < 1e-6)!;
    const step = { id: "u", type: "faceExtend", target: "x_one", ref: { name: far.name, n: b.n, d: 0, point: far.c, cuts: [...new Set((far.split ?? []).map((e) => e[1]))] }, distance: 4 };
    const model = ev([...b.model([SLOT(20, 24)], SLOT(-2, 2)), step]);
    assert.equal(of(model, "u").error, null);
    const figure = [[18, 3], [26, 3], [26, 7], [18, 7]]; // (over both pieces)
    const origin = b.at(0, 0);
    const on = { body: "u", name: f.name, plane: "d/p", step: "s", cuts, points: figure.map(([u, v]) => b.at(u!, v!)), via: { origin, normal: b.n, turn: [1, 0, 0, 0, 1, 0, 0, 0, 1] } };
    const r = ev([...b.model([SLOT(20, 24)], SLOT(-2, 2)), step, b.sketch("s_copy", figure, 0, { on })]);
    assert.equal(of(r, "s_copy").shift, undefined);
    assert.ok((of(r, "s_copy") as { adrift?: string }).adrift === "split");
  });

  test(`${deg}: a projected face divided again: the pieces inside its outline are projected and named; without the outline it is lost`, () => {
    const { f, cuts } = b.pick(SLOT(-2, 2));
    const ask = (outline?: string) => ({ id: "j", at: b.at(0, 0, 5), u: b.at(1, 0), v: b.at(0, 1), faces: [{ name: f.name, cuts, point: b.at(16, 5), n: b.n, ...(outline ? { outline } : {}) }] });
    const ops = b.model([SLOT(20, 24)], SLOT(-2, 2));
    const got = ev(ops, { projections: [ask(outlineOf(b, RIGHT))] }).projections![0]!;
    assert.equal(got.error, undefined);
    assert.ok(got.guessed);
    assert.equal(got.curves.length, 8); // (two rectangles)
    assert.ok(ev(ops, { projections: [ask()] }).projections![0]!.error);
  });
}

/** the face of the body on the top (z 0) that lies beyond x `from` */
const topFrom = (s: Session, from: number) => Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => (i % 3 === 0 ? v > from : i % 3 === 2 ? Math.abs(v) < 1e-4 : true)))!;

test("in the app: a pull and a sketch plane keep the face's outline, it is saved, and after reopening a slot put earlier pulls both pieces", () => {
  const env = { w: 800, h: 600, now: 0 };
  const XY = worldRef("XY");
  const add = (s: Session, x0: number, x1: number, id: string, depth: number, mode?: "cut") => {
    const a = drawRectangle(scene(s), XY, [x0, 0, 0], [x1, 10, 0], [1, 0, 0], [0, 1, 0]);
    s = run(s, a.command);
    return run(s, { type: "addStep", step: { id, type: "extrude", parts: a.lines, params: { depth, ...(mode ? { mode } : {}) } } } as never);
  };
  let s = add(createSession(kernel), -30, 30, "s_100", -20);
  s = add(s, -2, 2, "s_101", -6, "cut");
  const top = topFrom(s, 1);
  const plane = planeForDrawing(scene(s), top.ref as Ref);
  assert.ok((plane.command as unknown as { part: { faceOutline?: string } }).part.faceOutline);
  const op = (startOp(scene(s), [top.ref], "pushpull") as { op: Op }).op;
  s = runOp(s, { ...op, value: 4 })!.session;
  const step = scene(s).steps.at(-1)!;
  assert.ok(step.params.foutline, "the step keeps the outline");
  const opened = openSession(kernel, saveText(s));
  assert.ok(opened.ok);
  s = opened.value;
  assert.equal(scene(s).steps.at(-1)!.params.foutline, step.params.foutline);
  let st = createState(s);
  st = reduce(st, { type: "stepGo", id: "s_100" }, env);
  st.session = add(st.session, 14, 18, "s_200", -6, "cut");
  st = reduce(st, { type: "stepGo", id: step.id }, env);
  assert.equal(st.session.outcome.errors[step.id], undefined);
  assert.ok(st.session.outcome.doubts?.[step.id]);
  const raised = Object.values(scene(st.session).parts).filter((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => i % 3 !== 2 || Math.abs(v - 4) < 1e-4));
  assert.equal(raised.length, 2, "both pieces were pulled");
});

// (cases found in review)
for (const deg of [0, 30]) {
  const b = body(deg);
  const pull = (ref: object) => ({ id: "p", type: "faceExtend", target: "x_one", ref: { n: b.n, d: 0, ...ref }, distance: 4 });

  test(`${deg}: the body moved after the pick, so only an unpicked piece is inside the old outline: it asks`, () => {
    const { f, cuts } = b.pick(SLOT(-24, -20));
    const cut = (id: string, target: string, points: number[][]) => b.cut(id, target, points);
    const ops = [...b.block(20, 80), ...cut("new0", "x_box", SLOT(70, 72)), ...cut("one", "x_new0", SLOT(26, 30))];
    const r = ev([...ops, pull({ name: f.name, cuts, point: b.at(5, 5), outline: outlineOf(b, SLOT(-20, 30)) })]);
    assert.equal(of(r, "p").error, DIVIDED);
  });

  test(`${deg}: a sketch keeps to the piece its figure is on, though the outline it kept does not reach there`, () => {
    const { f, cuts } = b.pick(SLOT(-2, 2));
    const figure = [[45, 3], [50, 3], [50, 7], [45, 7]];
    const model = b.model([SLOT(30, 34)], SLOT(-2, 2), 60);
    const near = ev(model).faceNames.find((m) => m.lo[0] > 1 && m.hi[0] < 31 && m.n.every((v, k) => Math.abs(v - b.n[k]!) < 1e-6) && Math.abs(m.c[0] * b.n[0] + m.c[1] * b.n[1] + m.c[2] * b.n[2]) < 1e-6)!;
    const step = { id: "u", type: "faceExtend", target: "x_one", ref: { name: near.name, n: b.n, d: 0, point: near.c, cuts: [...new Set((near.split ?? []).map((e) => e[1]))] }, distance: 4 };
    const on = { body: "u", name: f.name, plane: "d/p", step: "s", cuts, outline: outlineOf(b, RIGHT), points: figure.map(([u, v]) => b.at(u!, v!)) };
    const r = ev([...model, step, b.sketch("s_on", figure, 0, { on })]);
    assert.equal(of(r, "s_on").shift, undefined);
    assert.ok(of(r, "s_on").doubt);
  });
}

test("a face with very many small holes: the holes are left out of its outline, which still reads", () => {
  const mesh: number[] = [];
  const loop = (pts: number[][]) => pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!; mesh.push(p[0]!, p[1]!, 0, q[0]!, q[1]!, 0, 500, 500, 0); });
  loop([[0, 0], [200, 0], [200, 200], [0, 200]]);
  for (let h = 0; h < 400; h++) loop(Array.from({ length: 24 }, (_, i) => [10 + (h % 20) * 9 + 0.5 * Math.cos((Math.PI * i) / 12), 10 + Math.floor(h / 20) * 9 + 0.5 * Math.sin((Math.PI * i) / 12)]));
  const text = outlineText(mesh, [0, 0, 1])!;
  assert.ok(text.length <= 4000);
  assert.ok(sidesOf(text));
});

test("a figure drawn inside a hole of a piece goes with that piece, as without an outline", () => {
  const b = body(0);
  const { f, cuts } = b.pick(SLOT(-2, 2));
  const drill = [{ id: "s_h", type: "sketch", shape: "circle", radius: 3, at: [15, 5], plane: "XY", origin: 0, frame: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] } }, { id: "x_h", type: "extrude", profile: "s_h", target: "x_box", distance: -20, mode: "cut" }];
  const figure = [[14, 4], [16, 4], [16, 6], [14, 6]];
  const on = { body: "x_one", name: f.name, plane: "d/p", step: "s", cuts, outline: outlineOf(b, RIGHT), points: figure.map(([u, v]) => b.at(u!, v!)) };
  const r = ev([...b.block(), ...drill, ...b.cut("new0", "x_h", SLOT(22, 24)), ...b.cut("one", "x_new0", SLOT(-2, 2)), b.sketch("s_on", figure, 0, { on })]);
  assert.equal((of(r, "s_on") as { adrift?: string }).adrift, undefined);
  assert.ok(of(r, "s_on").doubt);
});
