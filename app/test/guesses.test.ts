// Where a face, an edge or a body is told only by nearness or likeness the app goes on and says so, or leaves the step out; where the evidence is good it says nothing (`in_3487`).
import test from "node:test";
import assert from "node:assert/strict";
import { makeBox, makeCompound } from "replicad";
import { kernel } from "../src/compiler/kernel/index.ts";
import { rebindAnchors } from "../src/operation/anchors.ts";
import { carried } from "../src/operation/projection.ts";
import { mateRelation, mateStatus } from "../src/operation/mates.ts";
import { dimensionItems } from "../src/operation/drawingdim.ts";

// (no declarations for these: the tests reach into the kernel)
const { edgeByName, namedEdgeRefs } = (await import("../src/compiler/kernel/occt/facenames.mjs")) as any;
// @ts-expect-error (no declarations)
const { lumpAt, lumpOf, bodyTie } = (await import("../src/compiler/kernel/occt/bodies.mjs")) as any;
await kernel.init();
type R = { ops: { id: string; error: string | null; doubt?: string }[]; faceNames?: { name: string; n: number[]; c: number[] }[]; projections?: { id: string; curves: { kind: string }[]; lost?: number }[] };
const ev = (ops: unknown[], more: object = {}) => kernel.evaluate({ params: {}, names: true, ops, ...more } as never) as unknown as R;
const last = (r: R) => r.ops[r.ops.length - 1]!;
const quiet = (r: R) => { assert.equal(last(r).error, null); assert.equal(last(r).doubt, undefined); };
const said = (r: R, words: RegExp) => { assert.equal(last(r).error, null); assert.match(last(r).doubt ?? "", words); };
const FACE = /on the face you meant/, EDGE = /the edges are the ones you meant/;

const block = [{ id: "s_a", type: "sketch", shape: "rect", w: 10, d: 10, at: [5, 5], plane: "XY", origin: 0 }, { id: "x_a", type: "extrude", profile: "s_a", distance: 10 }];
const post = [{ id: "s_a", type: "sketch", shape: "circle", radius: 5, at: [0, 0], plane: "XY", origin: 0 }, { id: "x_a", type: "extrude", profile: "s_a", distance: 10 }];

test("a flat face found by moving along its way out, or off the stored point, is said; the face where it was is not", () => {
  const pull = (d: number, point: number[]) => ev([...block, { id: "p", type: "faceExtrude", target: "x_a", ref: { n: [0, 0, 1], d, point }, distance: 1 }]);
  quiet(pull(10, [5, 5, 10]));
  said(pull(8, [5, 5, 8]), FACE);
  said(pull(10, [50, 5, 10]), FACE);
});

test("an edge that is not where it was stored is said; the edge itself, or its line made longer, is not", () => {
  const round = (a: number[], b: number[], mid: number[]) => ev([...block, { id: "f", type: "edgeMod", target: "x_a", ref: { a, b, mid }, value: 1, mode: "fillet" }]);
  quiet(round([10, 0, 10], [10, 10, 10], [10, 5, 10]));
  quiet(round([10, 0, 10], [10, 8, 10], [10, 4, 10]));
  said(round([9, 0, 9], [9, 10, 9], [9, 5, 9]), EDGE);
});

test("a rim of the same size found further along its axis is said", () => {
  const round = (z: number) => ev([...post, { id: "f", type: "edgeMod", target: "x_a", ref: { a: [5, 0, z], b: [-5, 0, z], mid: [0, 5, z] }, value: 1, mode: "fillet" }]); // (half of the rim, as the page has it)
  quiet(round(10));
  said(round(12), EDGE);
});

test("a round wall of another size on the axis is said, and a wall of the other kind is not taken", () => {
  const grow = (radius: number, convex: boolean) => ev([...post, { id: "c", type: "cylRadius", target: "x_a", ref: { axis: 2, center: [0, 0, 0], radius, lo: 0, hi: 10, convex }, delta: 1 }]);
  quiet(grow(5, true));
  said(grow(4, true), FACE);
  assert.match(last(grow(5, false)).error ?? "", /round face not found/);
});

test("the two distances of a chamfer: with the face's direction turned it is said, and two faces alike are refused", () => {
  const cut = (n: number[]) => {
    const l = Math.hypot(...n);
    return ev([...block, { id: "f", type: "edgeMod", target: "x_a", mode: "chamfer", value: 1, dist2: 2, face: { n: n.map((v) => v / l), d: 10, point: [5, 5, 10] }, ref: { a: [10, 0, 10], b: [10, 10, 10], mid: [10, 5, 10] } }]);
  };
  quiet(cut([0, 0, 1]));
  said(cut([0.4, 0, 1]), /chamfer distance/);
  const alike = last(cut([1, 0, 1])) as { error: string | null; skipped?: string };
  assert.match(alike.skipped ?? alike.error ?? "", /not beside this edge/);
});

test("a hollow's curved face taken from points off its surface is said", () => {
  const holed = [{ id: "s_a", type: "sketch", shape: "rect", w: 20, d: 20, at: [0, 0], plane: "XY", origin: 0 }, { id: "x_a", type: "extrude", profile: "s_a", distance: 10 }, { id: "s_h", type: "sketch", shape: "circle", radius: 4, at: [0, 0], plane: "XY", origin: -1 }, { id: "x_h", type: "extrude", profile: "s_h", distance: 12, mode: "cut", target: "x_a" }];
  const hollow = (x: number) => ev([...holed, { id: "h", type: "shell", target: "x_h", thickness: 1, refs: [{ curved: true, points: [[x, 0, 5]] }] }]);
  quiet(hollow(4));
  said(hollow(4.15), FACE);
});

test("of two bodies whose boxes hold the point the choice is marked a tie unless what the step names singles one out", () => {
  const shape = makeCompound([makeBox([0, 0, 0], [10, 10, 10]), makeBox([8, 8, 8], [14, 14, 14])]) as never;
  assert.equal(lumpAt(shape, [9, 9, 9])!.tie, true);
  assert.equal(lumpAt(shape, [2, 2, 2])?.tie, undefined);
  const large = (s: unknown) => ((s as { boundingBox: { bounds: number[][] } }).boundingBox.bounds[0]![0]! < 1 ? 0 : null);
  assert.equal(lumpAt(shape, [9, 9, 9], large)!.tie, undefined);
});

test("an edge name that stands in for the one picked is marked; its own edge is not", () => {
  const line = (name: string, x: number, l = x ? 5 : 4) => ({ name, pairs: ["A|B"], a: [x, 0, 0], b: [x + l, 0, 0], mid: [x + l / 2, 0, 0] });
  const names = [line("A|B#1", 0), line("A|B#2", 6)];
  const ask = (name: string, x: number) => { const s: { guess?: boolean } = {}; edgeByName(names, line(name, x), s); return !!s.guess; };
  assert.equal(ask("A|B#1", 0), false);
  assert.equal(ask("A|B#1", 6), true);
  const gone: { guess?: boolean } = {};
  namedEdgeRefs(names, [line("A|B#3", 6)], undefined, undefined, gone);
  assert.equal(gone.guess, true);
});

test("a constraint taken to another corner by likeness is marked, to its own place not, and another body's corner is not taken", () => {
  const corner = (ref: string, x: number, of: string, stable?: string) => ({ ref, origin: "body", kind: "corner", at: [x, 0, 0], of, ...(stable ? { stable } : {}) });
  const scene = (at: number, body: string, extra: object = {}) => ({
    parts: { "b/a": { ref: "b/a", kind: "body", origin: "body", id: "one" }, "b/b": { ref: "b/b", kind: "body", origin: "body", id: "two" }, "b/c": corner("b/c", at, body), ...extra },
    steps: [], relations: [{ id: "r", kind: "coincident", parts: ["d/p", "b/gone"], anchors: { "b/gone": { kind: "point", center: [0, 0, 0], radius: 0, normal: [0, 0, 1], axis: [0, 0, 1], t: 0.5, body: "one" } } }],
  }) as never;
  const anchor = (s: ReturnType<typeof rebindAnchors>) => Object.values(s.scene.relations[0]!.anchors!)[0]!;
  assert.equal(anchor(rebindAnchors(scene(0, "b/a"))).guessed, undefined);
  assert.equal(anchor(rebindAnchors(scene(1, "b/a"))).guessed, undefined); // (the one corner there is, moved by a change of size)
  assert.equal(anchor(rebindAnchors(scene(1, "b/a", { "b/d": corner("b/d", -1.8, "b/a") }))).guessed, 1);
  assert.deepEqual(rebindAnchors(scene(1, "b/b")).lost, ["r"]);
  const stands = (name: string) => rebindAnchors({ parts: { "b/c": corner("b/c", 0, "b/a", "n2") }, steps: [], relations: [{ id: "r", kind: "coincident", parts: ["b/c"], anchors: { "b/c": { kind: "point", name, center: [0, 0, 0], radius: 0, normal: [0, 0, 1], t: 0.5 } } }] } as never);
  assert.equal(anchor(stands("n1")).guessed, 1);
  assert.equal(anchor(stands("n2")).guessed, undefined);
});

test("a projected curve that takes a name from far away is marked, one unchanged or moved a little is not", () => {
  const line = (x: number) => ({ kind: "line" as const, a: [x, 0, 0] as [number, number, number], b: [x, 4, 0] as [number, number, number] });
  assert.equal(carried([line(0), line(10)], [line(0), line(10)]).unsure.size, 0);
  assert.equal(carried([line(0)], [line(0.5)]).unsure.size, 0);
  assert.equal(carried([line(0)], [line(30)]).unsure.size, 0); // (the one line, moved: nothing to take it for)
  assert.equal(carried([line(0)], [{ ...line(30), b: [30, 9, 0] }]).unsure.size, 1);
});

test("equal holes shifted by their spacing are not sure; one hole moved, alone or beside another, is", () => {
  const hole = (x: number) => ({ kind: "circle" as const, centre: [x, 0, 0] as [number, number, number], n: [0, 0, 1] as [number, number, number], radius: 2 });
  const unsure = (a: number[], b: number[]) => [...carried(a.map(hole), b.map(hole)).unsure].sort();
  assert.deepEqual(unsure([0, 10], [10, 20]), [0, 1]);
  assert.deepEqual(unsure([0], [15]), []);
  assert.deepEqual(unsure([0, 10], [0, 25]), []);
  assert.deepEqual(unsure([0], [1.5, -2]), [0]);
});

test("a mate with two faces alike is lost, with one clear face it is not", () => {
  const face = (ref: string, of: string, z: number, up: 1 | -1) => ({ ref, of, kind: "plane", origin: "body", at: [0, 0, z], u: [1, 0, 0], v: [0, up, 0] });
  const parts = (zs: number[]) => Object.fromEntries([
    { ref: "b/one/o", kind: "body", origin: "body", id: "one" }, { ref: "b/two/o", kind: "body", origin: "body", id: "two" }, face("f/o", "b/two/o", 0, 1),
    ...zs.map((z, i) => face(`f/${i}`, "b/one/o", z, -1)),
  ].map((p) => [p.ref, p]));
  const mate = mateRelation("m", "flush", 0, { ref: "f/0" as never, body: "b/one/o" as never, bodyId: "one", point: [0, 0, 0], dir: [0, 0, -1], radius: 0 }, { ref: "f/o" as never, body: "b/two/o" as never, bodyId: "two", point: [0, 0, 0], dir: [0, 0, 1], radius: 0 }, { mover: { point: [0, 0, 0], dir: [0, 0, -1] }, other: { point: [0, 0, 0], dir: [0, 0, 1] } });
  const state = (zs: number[]) => mateStatus({ parts: parts(zs), steps: [], relations: [mate] } as never)[0]!.state;
  assert.equal(state([0, 6]), "ok");
  assert.equal(state([-2, 2]), "lost");
});

test("a drawing dimension moved by a change of size has no ?, one with another line nearly as close has, and one between two alike is lost", () => {
  const d = { id: "w", name: "w", size: "A4", portrait: false, angle: "third", block: {}, views: [{ id: "v", bodies: [], dir: "front", scale: 1, at: [100, 100], hidden: false }], dims: [{ id: "m", view: "v", a: { k: "line", a: [0, 0], b: [100, 0] }, at: [50, -10] }] } as never;
  const lines = (ys: number[]) => ({ v: { id: "v", hidden: [], visible: [...ys.map((y) => ({ k: "line" as const, a: [0, y] as [number, number], b: [100, y] as [number, number] })), { k: "line" as const, a: [0, 0] as [number, number], b: [0, 100] as [number, number] }] } });
  const item = (ys: number[]) => dimensionItems(d, lines(ys))[0]!;
  assert.equal(item([0, 100]).unsure, undefined);
  assert.equal(item([8, 100]).unsure, undefined);
  for (const ys of [[5, -4, 100], [2.6, -2, 100]]) assert.ok(item(ys).unsure && item(ys).text.endsWith(" ?"), `${ys}`);
  assert.equal(item([-5, 5, 100]).lost, true);
});

test("a round put behind a pull says nothing of an edge the pull moved, and of one moved another way or farther it does", () => {
  const round = (x: number, shifts?: number[][]) => ev([...block, { id: "f", type: "edgeMod", target: "x_a", ref: { a: [x, 0, 0], b: [x, 0, 10], mid: [x, 0, 5] }, value: 1, mode: "fillet", lenient: true, ...(shifts ? { shifts } : {}) }]);
  quiet(round(8, [[2, 0, 0]]));
  quiet(round(7, [[2, 0, 0], [1, 0, 0]]));
  said(round(8, [[1, 0, 0]]), EDGE);
  said(round(8, [[0, 0, 2]]), EDGE);
  said(round(8), EDGE);
});

test("a step saved without the record of cuts, on a face or a wall a later cut divided, is said where only a piece is changed", () => {
  const top = ev(block).faceNames!.find((f) => f.n[2]! > 0.99)!;
  const slot = [{ id: "s_s", type: "sketch", shape: "rect", w: 2, d: 20, at: [4, 5], plane: "XY", origin: 7 }, { id: "x_s", type: "extrude", profile: "s_s", distance: 5, mode: "cut", target: "x_a" }];
  const pull = (x: number) => ev([...block, ...slot, { id: "p", type: "faceExtrude", target: "x_s", ref: { n: [0, 0, 1], d: 10, point: [x, 5, 10], name: top.name }, distance: 1 }]);
  assert.match(last(pull(4)).doubt ?? "", /only one piece/);
  assert.match(last(pull(1)).doubt ?? "", /only one piece/);
  assert.match(last(pull(5)).doubt ?? "", /only one piece/); // (on the piece's rim)
  quiet(pull(7));
  const wall = ev(post).faceNames!.find((f) => (f as { kind?: string }).kind === "cyl")!;
  const groove = [...post, { id: "g", type: "sketch", shape: "rect", w: 20, d: 20, at: [0, 0], plane: "XY", origin: 6 }, { id: "x_g", type: "extrude", profile: "g", distance: 1, mode: "cut", target: "x_a" }];
  const grow = (hi: number) => ev([...groove, { id: "c", type: "cylRadius", target: "x_g", ref: { axis: 2, center: [0, 0, 0], radius: 5, lo: 0, hi, convex: true, name: wall.name }, delta: 1 }]);
  assert.match(last(grow(10)).doubt ?? "", /only one piece/);
  quiet(grow(6));
  const bare = (hi: number) => ev([...groove, { id: "c", type: "cylRadius", target: "x_g", ref: { axis: 2, center: [0, 0, 0], radius: 5, lo: 0, hi, convex: true }, delta: 1 }]);
  assert.match(last(bare(10)).doubt ?? "", /only one piece/);
  quiet(bare(6));
});

test("of bodies one inside another, the one with the box the body had is taken", () => {
  const shape = makeCompound([makeBox([3, 3, 3], [7, 7, 7]), makeBox([0, 0, 0], [10, 10, 10])]) as never;
  bodyTie.hit = false;
  const got = lumpOf(shape, [{ id: "big", at: [5, 5, 5], box: { min: [0, 0, 0], max: [10, 10, 10] } }], "big")!;
  assert.equal(got.index, 1);
  assert.equal(bodyTie.hit, false);
});

test("the named face is projected, not the island that stands in the middle of its ring", () => {
  const ops = [
    { id: "s_a", type: "sketch", shape: "rect", w: 20, d: 20, at: [0, 0], plane: "XY", origin: 0 }, { id: "x_a", type: "extrude", profile: "s_a", distance: 5 },
    { id: "s_g", type: "sketch", shape: "circle", radius: 8, at: [0, 0], plane: "XY", origin: 3 }, { id: "x_g", type: "extrude", profile: "s_g", distance: 3, mode: "cut", target: "x_a" },
    { id: "s_i", type: "sketch", shape: "circle", radius: 4, at: [0, 0], plane: "XY", origin: 3 }, { id: "x_i", type: "extrude", profile: "s_i", distance: 2, mode: "add", target: "x_g" },
  ];
  const tops = ev(ops).faceNames!.filter((f) => f.n[2]! > 0.99 && Math.abs(f.c[2]! - 5) < 1e-6);
  assert.equal(tops.length, 2);
  const plate = tops.find((f) => f.name.startsWith("x_a"))!;
  const got = ev(ops, { projections: [{ id: "j", at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], faces: [{ name: plate.name, point: plate.c, n: plate.n }] }] }).projections![0]!;
  assert.equal(got.curves.filter((c) => c.kind === "line").length, 4, JSON.stringify(got));
});
