// A diameter change that did not do its work is never passed on: the kernel's cut or fuse of the ring can hand back the body unchanged, in pieces with the ring's part kept, or gone, as a solid it calls
// valid and with no word. The answer is checked (`ringDone`), made again another way when it is wrong, and the step fails when no way makes it.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import type { KernelGraph } from "../src/compiler/kernel/adapter.ts";

await kernel.init();
const { makeCylinder, makeBox } = await import("replicad");

type Op = Record<string, unknown>;
type Shape = ReturnType<typeof makeCylinder>;
const cyl = (r: number, h: number, x = 0, y = 0, z = 0) => makeCylinder(r, h, [x, y, z], [0, 0, 1]);
const box = (a: [number, number, number], b: [number, number, number]) => makeBox(a, b) as unknown as Shape;
const run = (ops: Op[]) => kernel.evaluate({ params: {}, ops } as unknown as KernelGraph);
/** A round wall of radius 10 about Z, from 0 to `h`, on the body given, made `radius`. */
const resized = (body: Shape, h: number, radius: number) =>
  run([{ id: "i", type: "import", format: "brep", data: body.serialize() }, { id: "r", type: "cylRadius", target: "i", ref: { axis: 2, center: [0, 0, 0], radius: 10, lo: 0, hi: h, convex: true }, radius }]);
const radii = (r: ReturnType<typeof run>) => (r.faces as unknown as { type: string; radius?: number }[]).filter((f) => f.type === "cyl").map((f) => Math.round(f.radius! * 1e3) / 1e3);
const right = (r: ReturnType<typeof run>, volume: number) => {
  assert.deepEqual(r.ops.map((o) => o.error ?? null), [null, null]);
  assert.ok(Math.abs(r.volume! - volume) < 1e-5, `${r.volume} for ${volume}`);
  assert.ok(!radii(r).includes(10), "the old wall is gone");
};

const FAILED = /^the kernel could not make that size/;

// a thin disc with a flat beside it, a hole, and a half-height hole on its rim: the cut handed the body back uncut, in two pieces
const flat = () => cyl(10, 0.01).cut(box([12.999, -30, -1], [72.999, 30, 1.01])).cut(cyl(1, 0.01, -9, 0)).cut(cyl(1, 0.005, 10.999, 0));
// a disc with a notch in its rim, a blind hole and a box standing on it: the volume stayed as it was, shrunk or grown
const notched = (x0: number, y0: number) => () => cyl(10, 5).cut(cyl(3, 5, 9.999, 0)).cut(cyl(1, 2.5, -9, 0, 2.5)).fuse(box([x0, y0, 0], [x0 + 2, y0 + 2, 5]));

test("a diameter made a little smaller takes the ring off, where the kernel's first cut did nothing", () => {
  right(resized(notched(-1, 8)(), 5, 9.999), 1496.61102);
});

test("a diameter made larger grows the wall, where the kernel's first fuse did nothing", () => {
  right(resized(notched(0, 9)(), 5, 10.001), 1507.742152);
  right(resized(notched(0, 9)(), 5, 10.5), 1663.412365);
  right(resized(notched(0, 9)(), 5, 9.999), 1507.113833);
});

test("a body the kernel cannot resize says so and is left as it was, never emptied", () => {
  const body = cyl(10, 5).cut(cyl(2, 2.5, 8.485281, 8.485281)).cut(cyl(2, 2.5, 8.485281, 8.485281)).cut(box([11.999, -40, -1], [71.999, 40, 6]));
  const r = resized(body, 5, 12);
  assert.match(r.ops[1]!.error ?? "", FAILED);
  assert.ok(r.volume! > 1500, String(r.volume));
  const thin = resized(flat(), 0.01, 9.999); // (the first cut hands this one back uncut)
  assert.match(thin.ops[1]!.error ?? "", FAILED);
});

test("a wall the faces at its ends would move only a part of fails, never moved in part or put back where it was cut away", () => {
  const sk = (id: string, o: Op): Op => ({ id, type: "sketch", plane: "XY", origin: 0, at: [0, 0], ...o });
  const cut = (n: number, o: Op, from: number, distance: number): Op[] => [sk(`s${n}`, { ...o, origin: from }), { id: `x${n}`, type: "extrude", profile: `s${n}`, distance, mode: "cut", target: `x${n - 1}` }];
  const r = run([
    sk("s0", { shape: "circle", radius: 10 }), { id: "x0", type: "extrude", profile: "s0", distance: 5, mode: "add" },
    ...cut(1, { shape: "rect", w: 6, d: 6, at: [-11, 0] }, 2.5, 2.5),
    ...cut(2, { shape: "rect", w: 6, d: 6, at: [-11.15557, -6.67482] }, 0, 5),
    ...cut(3, { shape: "circle", radius: 2, at: [5.65685, 5.65685] }, 2.5, 2.5),
    { id: "r", type: "cylRadius", target: "x3", ref: { axis: 2, center: [0, 0, 0], radius: 10, lo: 0, hi: 5, convex: true }, radius: 9.5 },
  ]);
  assert.match(r.ops.at(-1)!.error ?? "", FAILED);
});
