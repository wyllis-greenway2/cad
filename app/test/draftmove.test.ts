// A taper or a move of a round wall never passes on a wrong shape: the kernel's boolean with the wedge or the cylinder can leave the body as it was or empty it, as a solid it calls valid, and the plain
// wedge or cylinder is not the new wall where something that reaches out of the wall meets it. Each answer is checked, and the step fails when the right shape is not surely made. Only for a part square
// to the world axes: a turned part is made as it was before the checks, faults and all (the last tests).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import type { KernelGraph } from "../src/compiler/kernel/adapter.ts";

await kernel.init();
const { makeCylinder, makeBox, makeCompound, draw } = await import("replicad");

type Op = Record<string, unknown>;
type Shape = ReturnType<typeof makeCylinder>;
type P = [number, number, number];
const cyl = (r: number, h: number, z = 0, x = 0, y = 0) => makeCylinder(r, h, [x, y, z], [0, 0, 1]);
const bar = (r: number, len: number, z: number) => makeCylinder(r, len, [-len / 2, 0, z], [1, 0, 0]); // (along X)
const box = (a: P, b: P) => makeBox(a, b) as unknown as Shape;
const frustum = (r0: number, r1: number, z0: number, z1: number) => draw([0, z0]).lineTo([r0, z0]).lineTo([r1, z1]).lineTo([0, z1]).close().sketchOnPlane("XZ").revolve([0, 0, 1]) as unknown as Shape;
const cone = (r: number, h: number, angle: number) => (Math.PI * h * (r * r + r * (r + h * Math.tan((angle * Math.PI) / 180)) + (r + h * Math.tan((angle * Math.PI) / 180)) ** 2)) / 3;

const run = (body: Shape, op: Op, quick = false) =>
  kernel.evaluate({ params: {}, ops: [{ id: "i", type: "import", format: "brep", data: body.serialize() }, { id: "x", target: "i", ...op }] } as unknown as KernelGraph, quick ? { tolerance: 0.05, angular: 0.3, draft: true } : undefined);
const wall = (r: number, h: number, convex: boolean, lo = 0) => ({ axis: 2, center: [0, 0, lo], radius: r, lo, hi: lo + h, convex });
const taper = (body: Shape, r: number, h: number, convex: boolean, angle: number) => run(body, { type: "cylDraft", ref: wall(r, h, convex), angle });
const move = (body: Shape, r: number, h: number, convex: boolean, delta: P, lo = 0) => run(body, { type: "cylMove", ref: wall(r, h, convex, lo), delta });

const right = (r: ReturnType<typeof run>, volume: number) => {
  assert.deepEqual(r.ops.map((o) => o.error ?? null), [null, null]);
  assert.ok(Math.abs(r.volume! - volume) < 1e-5 * volume, `${r.volume} for ${volume}`);
};
/** The step says why it failed, and the body is the one the step before left. */
const failed = (r: ReturnType<typeof run>, was: number, why: RegExp) => {
  assert.match(r.ops[1]!.error ?? "", why);
  assert.ok(Math.abs(r.volume! - was) < 1e-6 * was, `${r.volume} for ${was}`);
};
const TAPER = /^the kernel could not make that size/;
const MOVE = /^this wall cannot be moved by itself/;

const PLATE = 40 * 40 * 2;
const post = () => cyl(5, 8).fuse(box([-20, -20, -2], [20, 20, 0]));
const holed = () => box([-20, -20, 0], [20, 20, 8]).cut(cyl(5, 8));
const BLOCK = 40 * 40 * 8;

test("a taper of a plain post or hole is made", () => {
  for (const angle of [5, -5]) {
    right(taper(post(), 5, 8, true, angle), PLATE + cone(5, 8, angle));
    right(taper(holed(), 5, 8, false, angle), BLOCK - cone(5, 8, angle));
  }
});

test("a hole made wider by a taper goes on through a cross hole; made narrower, where the wedge would plug the cross hole, it fails", () => {
  const body = () => holed().cut(bar(1.5, 50, 4));
  const was = taper(body(), 5, 8, false, 0).volume!;
  const wider = taper(body(), 5, 8, false, 5);
  right(wider, BLOCK - makeVolume(frustum(5, 5 + 8 * Math.tan((5 * Math.PI) / 180), 0, 8).fuse(bar(1.5, 40, 4))));
  failed(taper(body(), 5, 8, false, -5), was, TAPER);
});

test("a post made thinner by a taper fails where a box stands on its side, which the wedge would cut into", () => {
  const body = () => post().fuse(box([0, -1, 0], [9, 1, 8]));
  const was = taper(body(), 5, 8, true, 0).volume!;
  failed(taper(body(), 5, 8, true, -5), was, TAPER);
  assert.equal(taper(body(), 5, 8, true, 5).ops[1]!.error ?? null, null); // (grown, the box stands in front of the wall as before)
});

test("a taper of a chamfered post fails: the chamfer would be left as a ledge", () => {
  const body = () => frustum(5, 4, 7, 8).fuse(cyl(5, 7));
  const was = taper(body(), 5, 7, true, 0).volume!;
  failed(taper(body(), 5, 7, true, 5), was, TAPER);
  failed(taper(body(), 5, 7, true, -5), was, TAPER);
});

test("a taper the kernel does not do, or that empties the body, is never passed on", () => {
  // (the kernel's own cut of these very thin wedges hands the body back as it was, or with nothing in it)
  const cases: [Shape, number, number, boolean, number][] = [
    [cyl(3.516, 5.082).fuse(box([-9, -9, -2], [9, 9, 0])), 3.516, 5.082, true, -0.001],
    [box([-8, -8, 0], [8, 8, 8.294]).cut(cyl(3.381, 8.294)), 3.381, 8.294, false, -0.001],
    [cyl(8.892, 11.117), 8.892, 11.117, true, 0.001],
  ];
  for (const [body, r, h, convex, angle] of cases) {
    const was = taper(body.clone() as Shape, r, h, convex, 0).volume!;
    const out = taper(body, r, h, convex, angle);
    const change = Math.abs(cone(r, h, angle) - Math.PI * r * r * h);
    if (out.ops[1]!.error) failed(out, was, TAPER);
    else assert.ok(Math.abs(Math.abs(out.volume! - was) - change) < 0.05 * change, `${r} at ${angle}: ${out.volume! - was} for ${change}`);
  }
});

test("a post and a hole are moved, with the pocket and the blind floor that are theirs", () => {
  right(move(post(), 5, 8, true, [7, 3, 0]), PLATE + Math.PI * 25 * 8);
  right(move(holed(), 5, 8, false, [7, 3, 0]), BLOCK - Math.PI * 25 * 8);
  right(move(post().cut(cyl(2, 4, 4)), 5, 8, true, [7, 3, 0]), PLATE + Math.PI * (25 * 8 - 4 * 4));
  right(move(box([-20, -20, 0], [20, 20, 8]).cut(cyl(5, 5, 3)), 5, 5, false, [7, 3, 0], 3), BLOCK - Math.PI * 25 * 5);
});

test("a move fails where a face that reaches out of the wall would be left behind", () => {
  const cases: [Shape, number, number, boolean, number][] = [
    [holed().cut(bar(0.5, 50, 4)), 5, 8, false, 0], // a cross hole, which the filled hole would plug
    [box([-20, -20, 0], [20, 20, 8]).cut(cyl(5, 5, 3)).cut(frustum(0.001, 5, 0.1, 3)), 5, 5, false, 3], // a drill point, which would stay as a closed void
    [box([-20, -20, 0], [20, 20, 8]).cut(cyl(5, 8)).cut(frustum(5, 7, 6, 8)), 5, 6, false, 0], // a countersink
  ];
  for (const [body, r, h, convex, lo] of cases) {
    const was = move(body.clone() as Shape, r, h, convex, [0, 0, 0], lo).volume!;
    failed(move(body, r, h, convex, [7, 3, 0], lo), was, MOVE);
  }
  // (a box on the post's side, the post moved away from it: the box would be left bitten)
  const boxed = () => post().fuse(box([0, -0.2, 0], [9, 0.2, 8]));
  failed(move(boxed(), 5, 8, true, [-7, 3, 0]), move(boxed(), 5, 8, true, [0, 0, 0]).volume!, MOVE);
});

test("a post moves over a box on its side, where its new place covers the whole of where they met", () => {
  right(move(post().fuse(box([0, -0.2, 0], [9, 0.2, 8])), 5, 8, true, [7, 3, 0]), PLATE + makeVolume(cyl(5, 8, 0, 7, 3).fuse(box([5, -0.2, 0], [9, 0.2, 8]))));
});

test("a move leaves another body alone", () => {
  const pin = cyl(2, 8);
  const both = makeCompound([holed(), pin]) as unknown as Shape;
  const r = move(both, 5, 8, false, [12, 0, 0]);
  assert.equal(!r.ops[1]!.error ? Math.round(r.volume!) : "failed", !r.ops[1]!.error ? Math.round(BLOCK - Math.PI * 25 * 8 + Math.PI * 4 * 8) : "failed");
});

test("a move fails where something that does not touch the wall would be sheared or left hanging", () => {
  const plate = () => box([-20, -20, -4], [20, 20, 0]);
  const cases: [() => Shape, number, number, boolean, number, P][] = [
    [() => box([-20, -20, 0], [20, 20, 5]).cut(cyl(8, 3, 2)).fuse(cyl(3, 8, 2)), 8, 3, false, 2, [2, 0, 0]], // a pin that stands out of a pocket
    [() => box([-20, -20, 0], [20, 20, 2]).fuse(cyl(8, 6)).cut(cyl(5, 4, 2)).fuse(cyl(2, 8, 2)), 8, 4, true, 2, [8, 0, 0]], // the same in a post
    [() => plate().fuse(cyl(6, 8)).cut(cyl(2, 12, -4)), 6, 8, true, 0, [10, 0, 0]], // a screw hole through a standoff and its plate
    [() => plate().fuse(cyl(6, 8)).fuse(cyl(2, 4, 8)), 6, 8, true, 0, [12, 0, 0]], // a pin on top of a post
    [() => plate().fuse(cyl(3, 8)).fuse(cyl(8, 2, 8)), 3, 8, true, 0, [12, 0, 0]], // a button head wider than its post
  ];
  for (const [body, r, h, convex, lo, d] of cases) {
    const was = move(body(), r, h, convex, [0, 0, 0], lo).volume!;
    failed(move(body(), r, h, convex, d, lo), was, MOVE);
  }
});

test("a counterbore is moved while it still covers the hole under it, and not where it would cap it", () => {
  const through = () => box([-20, -20, 0], [20, 20, 10]).cut(cyl(3, 10));
  const body = () => through().cut(cyl(6, 4, 6));
  right(move(body(), 6, 4, false, [1, 0, 0], 6), makeVolume(through().cut(cyl(6, 4, 6, 1, 0))));
  failed(move(body(), 6, 4, false, [12, 0, 0], 6), makeVolume(body()), MOVE);
});

test("a move fails where what is inside the wall goes on past an end through several faces", () => {
  const pocketed = () => box([-20, -20, 0], [20, 20, 5]).cut(cyl(8, 3, 2));
  const pins = [
    cyl(3, 3, 2).fuse(cyl(2, 3, 5)), // its side split at the pocket's mouth
    cyl(2, 3, 2).fuse(cyl(4, 2, 5)), // a head over the mouth
    cyl(2, 2, 2).fuse(cyl(3, 1, 4)).fuse(cyl(1, 2, 5)), // a collar below the mouth, a tip above it
  ];
  for (const pin of pins) {
    const body = () => pocketed().fuse(pin.clone() as Shape);
    const was = makeVolume(body());
    for (const d of [[2, 0, 0], [7, 0, 0]] as P[]) failed(move(body(), 8, 3, false, d, 2), was, MOVE);
  }
  // (the same kind of pin wholly below the mouth goes with the pocket)
  const low = (x: number) => cyl(3, 1, 2, x).fuse(cyl(2, 2, 3, x));
  right(move(pocketed().fuse(low(0)), 8, 3, false, [7, 0, 0], 2), makeVolume(box([-20, -20, 0], [20, 20, 5]).cut(cyl(8, 3, 2, 7)).fuse(low(7))));
});

test("what is under a pocket's floor stays: a pin on an island in a groove goes with the pocket, a pin with a relief groove at its foot is not cut off it", () => {
  const part = (island: number, x = 0) => box([-20, -20, 0], [20, 20, 8]).cut(cyl(8, 4, 4, x)).cut(cyl(5, 2, 2).cut(cyl(island, 2, 2))).fuse(cyl(2, 2, 4, x));
  right(move(part(3), 8, 4, false, [1, 0, 0], 4), makeVolume(box([-20, -20, 0], [20, 20, 8]).cut(cyl(8, 4, 4, 1)).cut(cyl(5, 2, 2).cut(cyl(3, 2, 2))).fuse(cyl(2, 2, 4, 1))));
  failed(move(part(1.2), 8, 4, false, [1, 0, 0], 4), makeVolume(part(1.2)), MOVE);
});

test("a counterbore whose floor has an opening that touches its wall is not moved where it would cap it", () => {
  const s = 6 / Math.SQRT2;
  const square = () => box([-20, -20, 0], [20, 20, 10]).cut(box([-s, -s, -1], [s, s, 11]));
  const aside = () => box([-20, -20, 0], [20, 20, 10]).cut(cyl(3, 10, 0, 3, 0));
  const cases: [() => Shape, P[]][] = [[square, [[12, 0, 0], [1, 0, 0]]], [aside, [[12, 0, 0], [-1, 0, 0]]]];
  for (const [through, moves] of cases) {
    const body = () => through().cut(cyl(6, 4, 6));
    const was = makeVolume(body());
    for (const d of moves) failed(move(body(), 6, 4, false, d, 6), was, MOVE);
  }
  // (towards the side where the hole under touches, it stays covered)
  right(move(aside().cut(cyl(6, 4, 6)), 6, 4, false, [1, 0, 0], 6), makeVolume(aside().cut(cyl(6, 4, 6, 1, 0))));
});

test("a taper of an arc wall that would cut another part of the body fails", () => {
  const body = () => draw([-35, -10]).lineTo([0, -10]).threePointsArcTo([0, 10], [3, 0]).lineTo([-35, 10]).close().sketchOnPlane("XY").extrude(10) as unknown as Shape;
  const r = 109 / 6;
  const ref = { axis: 2, center: [3 - r, 0, 0], radius: r, lo: 0, hi: 10, convex: true };
  failed(run(body(), { type: "cylDraft", ref, angle: -10 }), makeVolume(body()), TAPER);
});

test("pairs of like faces that the part already had do not stop a move", () => {
  const ring = (ro: number, ri: number) => cyl(ro, 2, 6, 25, 0).cut(cyl(ri, 2, 6, 25, 0));
  // (the disc inside the small ring and the flat ring between the two are of one area and one centre)
  const rings = () => box([-20, -20, 0], [40, 20, 8]).cut(ring(4, 3)).cut(ring(8, 5));
  right(move(rings().cut(cyl(3, 8)), 3, 8, false, [5, 2, 0]), makeVolume(rings().cut(cyl(3, 8, 0, 5, 2))));
});

test("a post beside a spline side is moved, although the kernel calls some points in the air there inside", () => {
  const blob = () => draw([-10, -6]).smoothSplineTo([10, -5]).smoothSplineTo([8, 7]).smoothSplineTo([-3, 9]).smoothSplineTo([-10, -6]).close().sketchOnPlane("XY").extrude(10).translate([-16, 0, 0]) as unknown as Shape;
  const part = () => box([-30, -30, -4], [30, 30, 0]).fuse(blob());
  const ref = { axis: 2, center: [-15, 15, 0], radius: 3, lo: 0, hi: 10, convex: true };
  const want = makeVolume(part().fuse(cyl(3, 10, 0, -11, 13)));
  for (const quick of [false, true]) right(run(part().fuse(cyl(3, 10, 0, -15, 15)), { type: "cylMove", ref, delta: [4, -2, 0] }, quick), want);
});

test("a hole is moved where a rib, a boss or a step hangs over part of its mouth: their flat undersides are no floor", () => {
  const plate = () => box([-20, -20, -8], [20, 20, 0]);
  const rib = () => plate().fuse(box([-6, 3, 0], [6, 6, 5]));
  const cases: [() => Shape, number, P[]][] = [
    [rib, -4, [[0, -10, 0], [0, -1, 0], [1, 0, 0]]], // a blind hole
    [rib, -8, [[0, 1, 0], [0, -10, 0]]], // a through hole
    [() => plate().fuse(cyl(4, 5, 0, 7, 0)), -4, [[1, 0, 0], [-10, 0, 0]]], // a round boss
    [() => plate().fuse(box([4, -20, 0], [20, 20, 6])), -4, [[0, 3, 0], [-2, 0, 0]]], // the foot of a step
  ];
  for (const [body, lo, moves] of cases) {
    const holed = (x: number, y: number) => body().cut(cyl(5, -lo, lo, x, y));
    for (const d of moves) right(move(holed(0, 0), 5, -lo, false, d, lo), makeVolume(holed(d[0], d[1])));
  }
});

test("a hole with a pin is moved from under a rib or a boss that rests on the plate and on the pin", () => {
  for (const cover of [() => box([-20, -1, 0], [20, 1, 4]), () => cyl(3, 5, 0, 2, 2)]) {
    const part = (x: number, y: number) => box([-25, -25, -8], [25, 25, 0]).fuse(cover()).cut(cyl(5, 4, -4, x, y)).fuse(cyl(2, 4, -4, x, y));
    for (const d of [[0, -10, 0], [1, 0, 0]] as P[]) right(move(part(0, 0), 5, 4, false, d, -4), makeVolume(part(d[0], d[1])));
  }
});

test("a standoff is moved off the hole of its plate, where its bore is wider or narrower than that hole: the plate keeps the hole", () => {
  for (const [bore, hole] of [[3, 1.7], [1.7, 3]] as const) {
    const part = (x: number, y: number) => box([-20, -20, -4], [20, 20, 0]).cut(cyl(hole, 4, -4)).fuse(cyl(6, 8, 0, x, y).cut(cyl(bore, 8, 0, x, y)));
    for (const d of [[10, 0, 0], [1, 0, 0]] as P[]) right(move(part(0, 0), 6, 8, true, d), makeVolume(part(d[0], d[1])));
  }
});

/** A pocket with a pin in it, and a through hole beside it. */
const pinned = (x = 0, y = 0) => box([-30, -20, 0], [30, 20, 10]).cut(cyl(3, 10, 0, 18, 0)).cut(cyl(8, 4, 6, x, y)).fuse(cyl(2, 4, 6, x, y));

test("a pocket with a pin is not moved where a hole under it would cut the pin away", () => {
  right(move(pinned(), 8, 4, false, [-15, 0, 0], 6), makeVolume(pinned(-15, 0)));
  for (const d of [[18, 0, 0], [18, 3, 0], [14, 0, 0]] as P[]) failed(move(pinned(), 8, 4, false, d, 6), makeVolume(pinned()), MOVE);
});

test("a whole answer asked for after a rough one is made again and checked, and so is what was made from the rough one", () => {
  const graph = {
    params: {},
    ops: [
      { id: "i", type: "import", format: "brep", data: pinned().serialize() },
      { id: "x", target: "i", type: "cylMove", ref: wall(8, 4, false, 6), delta: [18, 0, 0] },
      { id: "y", target: "x", type: "transform", mode: "move", axis: 2, value: 5 }, // (a body moved whole is not checked itself)
    ],
  } as unknown as KernelGraph;
  const rough = kernel.evaluate(graph, { tolerance: 0.05, angular: 0.3, draft: true });
  assert.deepEqual(rough.ops.map((o) => o.error ?? null), [null, null, null]);
  const whole = kernel.evaluate(graph);
  assert.match(whole.ops[1]!.error ?? "", MOVE);
  assert.match(whole.ops[2]!.error ?? "", /upstream/);
});

// A part turned at any angle is not checked and not made in other ways: it gets the plain booleans and the answer they give, right or wrong.
const Z: P = [0, 0, 1];
const turned = (p: P, deg: number, u: P): P => {
  const a = (deg * Math.PI) / 180, dot = u[0] * p[0] + u[1] * p[1] + u[2] * p[2];
  const cr = [u[1] * p[2] - u[2] * p[1], u[2] * p[0] - u[0] * p[2], u[0] * p[1] - u[1] * p[0]];
  return p.map((x, i) => x * Math.cos(a) + cr[i]! * Math.sin(a) + u[i]! * dot * (1 - Math.cos(a))) as P;
};

test("a part turned about the picked wall's axis is moved and tapered as before the checks", () => {
  const turn = (s: Shape) => s.rotate(30, [0, 0, 0], Z) as Shape;
  const d = turned([7, 3, 0], 30, Z);
  // (square, this cross hole refuses the move; turned, the filled hole plugs it as it always did)
  const body = () => turn(holed().cut(bar(0.5, 50, 4)) as Shape);
  const plain = () => {
    const tool = () => cyl(5, 8);
    return body().fuse(tool()).cut(tool().cut(body()).translate(d));
  };
  for (const quick of [false, true]) right(run(body(), { type: "cylMove", ref: wall(5, 8, false), delta: d }, quick), makeVolume(plain()));
  // (square, the box on the post's side refuses the taper; turned, the wedge cuts into it)
  const boxed = () => turn(post().fuse(box([0, -1, 0], [9, 1, 8])) as Shape);
  const wedge = () => frustum(5, 5 - 8 * Math.tan((5 * Math.PI) / 180), 0, 8);
  right(taper(boxed(), 5, 8, true, -5), makeVolume(boxed().cut(cyl(5, 8).cut(wedge()))));
});

test("a tilted part is moved as before the checks", () => {
  const u: P = [2 / 7, 3 / 7, 6 / 7];
  const tilt = (s: Shape) => s.rotate(25, [0, 0, 0], u) as Shape;
  const dir = turned(Z, 25, u), d = turned([7, 3, 0], 25, u);
  const ref = { axis: 2, dir, center: [0, 0, 0], radius: 5, lo: 0, hi: 8, convex: false };
  const body = () => tilt(holed().cut(bar(0.5, 50, 4)) as Shape);
  const tool = () => tilt(cyl(5, 8));
  right(run(body(), { type: "cylMove", ref, delta: d }), makeVolume(body().fuse(tool()).cut(tool().cut(body()).translate(d))));
});

test("a tilted part that the old kernel refused stays refused: the other ways of building made a cracked body of it", () => {
  // (four bosses on a plate, the whole of it tilted; the move of one boss)
  const bosses: [number, number, number][] = [[7, -7.5, -6.5], [7, 16.5, -8.5], [5, -23.5, 2.5], [4.5, -2, 11.5]];
  const u: P = [0.2722341585420308, 0.8597748747670858, -0.43205986580814726];
  const body = bosses.reduce((s, [r, x, y]) => s.fuse(cyl(r, 8, 0, x, y)) as Shape, box([-29.25, -30, -7.5], [29.25, 30, 0])).rotate(80.2, [0, 0, 0], u) as Shape;
  const ref = { axis: 0, dir: [0.749628, -0.576507, 0.325111], center: [-1.4466, -10.4809, -15.2498], radius: 7, lo: 0, hi: 8, convex: true };
  failed(run(body.clone() as Shape, { type: "cylMove", ref, delta: [-6.199760433288155, -7.836012879798917, 0.3998408651703049] }), makeVolume(body), /^kernel returned an invalid solid/);
});

function makeVolume(s: Shape): number {
  return kernel.evaluate({ params: {}, ops: [{ id: "i", type: "import", format: "brep", data: s.serialize() }] } as unknown as KernelGraph).volume!;
}
