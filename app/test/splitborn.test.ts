// The flat faces a step's own figure makes (`dec_stable_reference_mechanism`, `dec_split_face_both_pieces`): a cut put earlier in the history makes such a face in pieces, and each is told so; a face left on the
// same plane beside the figure, of an earlier cut flush with it, never takes its name. Found by `tools/naming_stress.ts` (seeds 221, 2098, 2158).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { piecesOf } from "../src/compiler/kernel/splitfaces.mjs";
// @ts-ignore (the kernel files are plain JavaScript)
import { figureRoles } from "../src/compiler/kernel/occt/facenames.mjs";

await kernel.init();

type V = [number, number, number];
type Face = { name: string; n: V; c: V; lo: V; hi: V; split?: [string, string][] };
type Edge = { name: string; a: V; b: V; mid: V };
type R = { ops: { id: string; error: string | null }[]; volume: number; faceNames: Face[]; edgeNames: Edge[] };
const ev = (ops: unknown[]): R => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as R;

const rect = (id: string, x0: number, x1: number, y0: number, y1: number, origin = 0) => ({ id, type: "sketch", shape: "polygon", points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], sides: [`${id}.a`, `${id}.b`, `${id}.c`, `${id}.d`], plane: "XY", origin });
// a block x 0..40, y 0..30, z -10..0
const block = [rect("s_box", 0, 40, 0, 30, -10), { id: "x_box", type: "extrude", profile: "s_box", distance: 10 }];
const cut = (n: string, target: string, x0: number, x1: number, y0: number, y1: number, depth: number) => [rect(`s_${n}`, x0, x1, y0, y1), { id: `x_${n}`, type: "extrude", profile: `s_${n}`, target, distance: -depth, mode: "cut" }];
const pocket = (target: string) => cut("p", target, 15, 25, 12, 20, 6);
/** the front wall of the pocket (y = 12): the side of the sketch's first edge */
const WALL = "x_p:side:s_p.a";
const named = (r: R, name: string) => r.faceNames.find((f) => f.name === name);
const onWall = (r: R) => r.faceNames.filter((f) => Math.abs(f.c[1] - 12) < 1e-6 && Math.abs(Math.abs(f.n[1]) - 1) < 1e-6);

test("a wall left beside a pocket by an earlier flush cut does not take the pocket wall's name", () => {
  // a shallow slot across the block, its far wall on the plane of the pocket's front wall
  const r = ev([...block, ...cut("n", "x_box", -3, 15, 8, 12, 4), ...pocket("x_n")]);
  const wall = named(r, WALL)!;
  assert.ok(wall, "the pocket's own wall has its name");
  assert.ok(wall.lo[0] > 15 - 1e-6 && wall.hi[0] < 25 + 1e-6, `it is the pocket's wall: x ${wall.lo[0]}..${wall.hi[0]}`);
  assert.equal(wall.split, undefined, "the leftover is no piece of it");
});

test("a pocket wall an earlier flush cut took away whole has no face, never the leftover beside it", () => {
  // the slot runs up to the pocket and is deeper than it: nothing of the pocket's front wall is left
  const r = ev([...block, ...cut("n", "x_box", -3, 25, 8, 12, 8), ...pocket("x_n")]);
  assert.ok(onWall(r).length > 0, "the slot's wall is on the same plane");
  assert.equal(named(r, WALL), undefined);
});

/** the pocket's front wall in two: a narrow slot across it, cut first */
const across = () => ev([...block, ...cut("n", "x_box", 18, 20, -3, 33, 8), ...pocket("x_n")]);

test("a face made in pieces: each piece is told so, and a step made while it was whole takes them all", () => {
  const r = across();
  const pieces = r.faceNames.filter((f) => f.name === WALL || f.name === `${WALL}^1`);
  assert.equal(pieces.length, 2);
  for (const p of pieces) assert.deepEqual(p.split, [[WALL, "x_p/2"]]);
  const order = new Map(["s_box", "x_box", "s_n", "x_n", "s_p", "x_p"].map((id, i) => [id, i]));
  const whole = piecesOf(r.faceNames, WALL, [], order);
  assert.equal(whole.unsure, false);
  assert.equal(whole.faces.length, 2);
  // one picked as a piece keeps to it
  assert.deepEqual(piecesOf(r.faceNames, `${WALL}^1`, ["x_p/2"], order).faces.map((f) => f.name), [`${WALL}^1`]);
  assert.deepEqual(piecesOf(r.faceNames, WALL, ["x_p/2"], order).faces.map((f) => f.name), [WALL]);
  // picked when the face was in another number of pieces: not said which
  assert.equal(piecesOf(r.faceNames, WALL, ["x_p/3"], order).unsure, true);
});

test("a fillet of an edge picked whole rounds both pieces of it", () => {
  const whole = ev([...block, ...pocket("x_box")]);
  const e = whole.edgeNames.find((x) => Math.abs(x.mid[1] - 12) < 1e-6 && Math.abs(x.mid[2]) < 1e-6 && Math.abs(x.mid[0] - 20) < 1e-6)!;
  const ref = { name: e.name, a: e.a, b: e.b, mid: e.mid };
  const fillet = { id: "f", type: "edgeMod", target: "x_p", ref: [{ ...ref, cuts: [] }], mode: "fillet", value: 1 };
  const before = across().volume;
  const r = ev([...block, ...cut("n", "x_box", 18, 20, -3, 33, 8), ...pocket("x_n"), fillet]);
  assert.equal(r.ops.find((o) => o.id === "f")!.error, null);
  const want = (1 - Math.PI / 4) * 8; // (3 mm and 5 mm of the edge)
  assert.ok(Math.abs(before - r.volume - want) < 0.05, `${before - r.volume} against ${want}`);
});

test("a side's box is its own rectangle, and as far as the tool goes for a cut kept through", () => {
  const line = (a: V, b: V) => ({ line: true, a, b, mid: a.map((v, k) => (v + b[k]!) / 2) as V });
  const ends = { dir: [0, 0, 1], edges: [line([0, 0, 0], [10, 0, 0]), line([10, 0, 0], [10, 5, 0]), line([10, 5, 0], [0, 5, 0]), line([0, 5, 0], [0, 0, 0])] };
  const side = (past?: number) => figureRoles(ends, -4, ["a", "b", "c", "d"], false, past).find((r: { role: string }) => r.role === "side:a").span;
  assert.deepEqual(side(), { lo: [0, 0, -4], hi: [10, 0, 0] });
  assert.deepEqual(side(100), { lo: [0, 0, -104], hi: [10, 0, 100] });
});

test("a cut going both ways keeps its walls' names where only the second way meets the body", () => {
  // drawn on the top face (z = 0): 6 mm up into the air and 6 mm down into the block
  const s = rect("s_p", 15, 25, 12, 20, 0);
  const r = ev([...block, s, { id: "x_p", type: "extrude", profile: "s_p", also: [{ profile: "s_p", holes: [], distance: -6 }], target: "x_box", distance: 6, mode: "cut" }]);
  assert.equal(r.ops.find((o) => o.id === "x_p")!.error, null);
  for (const side of ["a", "b", "c", "d"]) assert.ok(named(r, `x_p:side:s_p.${side}`), `the wall of the sketch's edge ${side}`);
});
