// A push or pull kept as a step of its own (`faceExtend`) does what was asked or says it was not made: a large face beside the pushed one was read the wrong way round, and a notched outline cut its own new
// material away, so the step changed nothing or only a part, with nothing said. Found by `tools/naming_stress.ts` (seeds 130, 23, 38, 778, 848, 722).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";

await kernel.init();

type V = [number, number, number];
type R = { ops: { id: string; error: string | null }[]; volume: number; faceNames: { name: string; n: V; c: V }[] };
const ev = (ops: unknown[]): R => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as R;
/** mm3: the noise of the kernel's volumes (the pushes guarded against are off by 1 mm3 and more) */
const NOISE = 1e-3;

const poly = (id: string, points: [number, number][], origin = 0) => ({ id, type: "sketch", shape: "polygon", points, sides: points.map((_, i) => `${id}.${i}`), plane: "XY", origin });
const rect = (id: string, x0: number, x1: number, y0: number, y1: number, origin = 0) => poly(id, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], origin);
/** an outline 10 high standing on z = -10 */
const body = (points: [number, number][]) => [poly("s_box", points, -10), { id: "x_box", type: "extrude", profile: "s_box", distance: 10 }];
const cut = (n: string, target: string, x0: number, x1: number, y0: number, y1: number, depth: number) => [rect(`s_${n}`, x0, x1, y0, y1), { id: `x_${n}`, type: "extrude", profile: `s_${n}`, target, distance: -depth, mode: "cut" }];

/** the body before and after the flat face facing `n` through `at` (one coordinate of it) is pushed by `distance` */
function push(ops: unknown[], n: V, at: number, distance: number): { had: number; now: number; error: string | null } {
  const before = ev(ops);
  const axis = n.findIndex((v) => Math.abs(v) > 0.5);
  const face = before.faceNames.find((f) => f.n.every((v, i) => Math.abs(v - n[i]!) < 1e-3) && (at === Infinity || Math.abs(f.c[axis]! - at) < 1e-3))!;
  assert.ok(face, "the face is there");
  const target = (ops[ops.length - 1] as { id: string }).id;
  const d = face.n[0] * face.c[0] + face.n[1] * face.c[1] + face.n[2] * face.c[2];
  const after = ev([...ops, { id: "p", type: "faceExtend", target, ref: { name: face.name, n: face.n, d, point: face.c }, distance }]);
  return { had: before.volume, now: after.volume, error: after.ops.find((o) => o.id === "p")!.error };
}

test("a pocket's wall is pushed the same way whatever the size of the large face under it", () => {
  for (const [w, h] of [[51, 34], [59, 39]] as const) {
    const r = push([...body([[0, 0], [w, 0], [w, h], [0, h]]), ...cut("p", "x_box", 4, 11, 17, 28, 4)], [0, 1, 0], 17, -2);
    assert.equal(r.error, null);
    assert.ok(Math.abs(r.now - (r.had - 7 * 2 * 4)) < NOISE, `${w} x ${h}: ${r.had} to ${r.now}`);
  }
});

test("a side with a notch in its outline is pushed whole", () => {
  const r = push([...body([[0, 0], [40, 0], [40, 30], [0, 30]]), ...cut("n", "x_box", 15, 25, 25, 33, 4)], [0, 1, 0], 30, 3);
  assert.equal(r.error, null);
  assert.ok(Math.abs(r.now - r.had - (40 * 10 - 10 * 4) * 3) < NOISE, `${r.had} to ${r.now}`);
});

test("a face round a notched window is pulled without filling any of the window", () => {
  const window = [[10, 5], [30, 5], [30, 12], [18, 12], [18, 25], [10, 25]] as [number, number][];
  const ops = [...body([[0, 0], [40, 0], [40, 30], [0, 30]]), poly("s_w", window), { id: "x_w", type: "extrude", profile: "s_w", target: "x_box", distance: -10, mode: "cut" }];
  const r = push(ops, [0, 0, 1], 0, 2);
  assert.equal(r.error, null);
  assert.ok(Math.abs(r.now - r.had * 1.2) < NOISE, `${r.had} to ${r.now}`);
});

test("a round hole in the face does not let a notched window beside it be filled", () => {
  const window = [[10, 5], [30, 5], [30, 12], [18, 12], [18, 25], [10, 25]] as [number, number][];
  const ops = [
    ...body([[0, 0], [40, 0], [40, 30], [0, 30]]),
    poly("s_w", window), { id: "x_w", type: "extrude", profile: "s_w", target: "x_box", distance: -10, mode: "cut" },
    { id: "s_h", type: "sketch", shape: "circle", radius: 2, at: [35, 25], plane: "XY", origin: 0 }, { id: "x_h", type: "extrude", profile: "s_h", target: "x_w", distance: -10, mode: "cut" },
  ];
  const r = push(ops, [0, 0, 1], 0, 2);
  assert.equal(r.error, null);
  assert.ok(Math.abs(r.now - r.had * 1.2) < NOISE, `${r.had} to ${r.now}`);
});

test("a notched side between slanted sides is not pushed in part: the step says so", () => {
  const r = push([...body([[0, 0], [40, 0], [35, 30], [5, 30]]), ...cut("n", "x_box", 15, 25, -3, 5, 4)], [0, -1, 0], 0, 3);
  assert.match(String(r.error), /do not bound the whole of it/);
});

test("a narrow slanted face is still moved", () => {
  // the corner of the outline cut off by 0.2: its two neighbours run together as it is pulled out
  const r = push(body([[0, 0], [40, 0], [40, 29.8], [39.8, 30], [0, 30]]), [Math.SQRT1_2, Math.SQRT1_2, 0], Infinity, 0.05);
  assert.equal(r.error, null);
  assert.ok(r.now > r.had, `${r.had} to ${r.now}`);
});
