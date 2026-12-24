// A face's lasting name stays on its own face or is reported lost (`dec_stable_references`, `dec_stable_reference_mechanism`, `in_3229`, audit `in_3170` items 1, 2 and 14). Small blocks, straight through the kernel.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";

await kernel.init();
type Face = { name: string; also?: string[]; n: number[]; c: number[]; lo?: number[]; hi?: number[] };
type R = { ops: { id: string; error: string | null }[]; volume: number; faceNames?: Face[] };
const ev = (ops: unknown[]) => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as R;
const rect = (id: string, x: number, y: number, w: number, d: number, origin = 0) => ({ id, type: "sketch", shape: "rect", w, d, at: [x, y], plane: "XY", origin });
const poly = (id: string, points: number[][], origin = 0, sides?: string[]) => ({ id, type: "sketch", shape: "polygon", points, plane: "XY", origin, ...(sides ? { sides } : {}) });
const ext = (id: string, profile: string, distance: number, target?: string) => ({ id, type: "extrude", profile, distance, ...(target ? { mode: "cut", target } : {}) });
const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]!) < 1e-6);
const answering = (r: R, name: string) => r.faceNames!.filter((f) => f.name === name || f.also?.includes(name));
const faceAt = (r: R, n: number[], c: number[]): Face => {
  const f = r.faceNames!.find((x) => near(x.n, n) && near(x.c, c));
  assert.ok(f, `a face at ${c} facing ${n}`);
  return f;
};

test("[in_3229] the top of a prong that is cut off is lost, not handed to the other prong's top on the same plane (audit 1)", () => {
  const U = [[0, 0], [30, 0], [30, 20], [20, 20], [20, 10], [10, 10], [10, 20], [0, 20]];
  const ids = U.map((_, i) => `d/u${i}`);
  const whole = [poly("s_a", U, 0, ids), ext("x_a", "s_a", 10)];
  const cut = [...whole, rect("s_c", 25, 20, 14, 10, -1), ext("x_c", "s_c", 12, "x_a")];
  const right = faceAt(ev(whole), [0, 1, 0], [25, 20, 5]).name, left = faceAt(ev(whole), [0, 1, 0], [5, 20, 5]).name;
  assert.equal(right, "x_a:side:d/u2");
  const after = ev(cut);
  assert.deepEqual(answering(after, right), [], "no face answers to the name of the top that is gone");
  assert.equal(faceAt(after, [0, 1, 0], [5, 20, 5]).name, left, "the other top keeps its own");
  const pushed = ev([...cut, { id: "p", type: "faceExtrude", target: "x_c", ref: { name: right, n: [0, 1, 0], d: 20, point: [25, 20, 5] }, distance: 3 }]);
  assert.match(pushed.ops.find((o) => o.id === "p")!.error ?? "", /not a face of the body/);
});

test("[in_3229] one of two level pocket floors pushed deeper takes its name with it, and the other floor keeps its own (audit 14)", () => {
  const base = [rect("s_a", 20, 10, 40, 20), ext("x_a", "s_a", 10), rect("s_1", 10, 10, 6, 6, 7), ext("x_1", "s_1", 4, "x_a"), rect("s_2", 30, 10, 6, 6, 7), ext("x_2", "s_2", 4, "x_1")];
  const before = ev(base);
  const up = [0, 0, 1];
  const floors = [[10, faceAt(before, up, [10, 10, 7]).name], [30, faceAt(before, up, [30, 10, 7]).name]] as const;
  for (const [x, name] of floors) {
    const other = floors.find((f) => f[0] !== x)!;
    const after = ev([...base, { id: "p", type: "faceExtrude", target: "x_2", ref: { name, n: up, d: 7, point: [x, 10, 7] }, distance: -2 }]);
    assert.equal(after.ops.find((o) => o.id === "p")!.error, null, `floor at ${x}`);
    assert.ok(Math.abs(after.volume - 7712) < 1e-3, `floor at ${x}: ${after.volume}`);
    assert.equal(faceAt(after, up, [x, 10, 5]).name, name, "the pushed floor keeps its name where it went");
    assert.equal(faceAt(after, up, [other[0], 10, 7]).name, other[1], "the other floor keeps its own");
  }
});

test("[in_3229] a turn of 45 degrees does not swap the names of two level faces, one inside the other's box (audit 2)", () => {
  // (a groove 2 deep and 0.5 wide leaves the top as an L and a square of 8.5 in its notch; the middle of the L's box is inside the square)
  const groove = [[8.5, 0], [9, 0], [9, 9], [0, 9], [0, 8.5], [8.5, 8.5]];
  const base = [rect("s_a", 5, 5, 10, 10), ext("x_a", "s_a", 10), poly("s_g", groove, 8), ext("x_g", "s_g", 3, "x_a")];
  const tops = (r: R) => r.faceNames!.filter((f) => near(f.n, [0, 0, 1]) && Math.abs(f.c[2]! - 10) < 1e-6);
  const wide = (r: R, w: number) => tops(r).find((f) => Math.abs(f.hi![0]! - f.lo![0]! - w) < 0.01);
  const before = ev(base);
  assert.equal(tops(before).length, 2);
  const L = wide(before, 10)!.name, square = wide(before, 8.5)!.name;
  assert.notEqual(L, square);
  const after = ev([...base, { id: "r", type: "transform", target: "x_g", mode: "rotate", axis: 2, value: 45 }]);
  assert.equal(wide(after, 10 * Math.SQRT2)!.name, L, "the L keeps its name");
  assert.equal(wide(after, 8.5 * Math.SQRT2)!.name, square, "the square keeps its own");
});
