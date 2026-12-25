// A step saved without the record of cuts: a cut numbered after it and run before it was put into the history behind the person's back of the step.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";

await kernel.init();
type R = { ops: { error: string | null; doubt?: string }[]; faceNames?: { name: string; n: number[] }[] };
const ev = (ops: unknown[]) => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as R;
const block = [{ id: "x_s_1", type: "sketch", shape: "rect", w: 10, d: 10, at: [5, 5], plane: "XY", origin: 0 }, { id: "x_s_2", type: "extrude", profile: "x_s_1", distance: 10 }];
const slot = (n: number) => [{ id: `x_k_${n}`, type: "sketch", shape: "rect", w: 2, d: 20, at: [4, 5], plane: "XY", origin: 7 }, { id: `x_s_${n}`, type: "extrude", profile: `x_k_${n}`, distance: 5, mode: "cut", target: "x_s_2" }];

test("a point well inside the kept piece is quiet for a cut made before the step, and said for one made after it", () => {
  const top = ev(block).faceNames!.find((f) => f.n[2]! > 0.99)!;
  const pull = (cut: number) => {
    const r = ev([...block, ...slot(cut), { id: "x_s_5", type: "faceExtrude", target: `x_s_${cut}`, ref: { n: [0, 0, 1], d: 10, point: [7, 5, 10], name: top.name }, distance: 1 }]);
    const last = r.ops[r.ops.length - 1]!;
    assert.equal(last.error, null);
    return last.doubt;
  };
  assert.equal(pull(4), undefined);
  assert.match(pull(9) ?? "", /only one piece/);
});

test("a wall about a tilted axis that a groove divided is said as one on a world axis is", () => {
  const post = [{ id: "s", type: "sketch", shape: "circle", radius: 5, at: [0, 0], plane: "XY", origin: 0 }, { id: "x", type: "extrude", profile: "s", distance: 10 }];
  const groove = [{ id: "g", type: "sketch", shape: "circle", radius: 8, at: [0, 0], plane: "XY", origin: 6 }, { id: "g2", type: "sketch", shape: "circle", radius: 3, at: [0, 0], plane: "XY", origin: 6 }, { id: "c", type: "extrude", profile: "g", holes: ["g2"], distance: 1, mode: "cut", target: "x" }];
  const a = Math.PI / 6, dir = [0, -Math.sin(a), Math.cos(a)];
  const grow = (pre: object[], target: string) => {
    const r = ev([...pre, { id: "r", type: "transform", target, mode: "rotate", axis: 0, value: 30, pivot: [0, 0, 0] }, { id: "w", type: "cylRadius", target: "r", ref: { axis: 2, dir, center: [0, 0, 0], radius: 5, lo: 0, hi: 10, convex: true }, delta: 1 }]);
    const last = r.ops[r.ops.length - 1]!;
    assert.equal(last.error, null);
    return last.doubt;
  };
  assert.equal(grow(post, "x"), undefined);
  assert.match(grow([...post, ...groove], "c") ?? "", /only one piece/);
});
