// A body cut in two is named by which piece holds the middle of the old box, which changes when the cut is moved. A step on one body keeps where that body was: the piece there is taken, and it is said.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";

await kernel.init();
type R = { ops: { error: string | null; doubt?: string }[]; faceNames?: { n: number[]; c: number[] }[] };
const ev = (ops: unknown[]) => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as R;
const bar = (x: number) => [
  { id: "s", type: "sketch", shape: "rect", w: 40, d: 10, at: [20, 5], plane: "XY", origin: 0 }, { id: "x", type: "extrude", profile: "s", distance: 5 },
  { id: "k", type: "sketch", shape: "rect", w: 2, d: 20, at: [x, 5], plane: "XY", origin: -1 }, { id: "c", type: "extrude", profile: "k", distance: 8, mode: "cut", target: "x" },
];
/** The right half as it was when the cut stood at 19. */
const RIGHT = { min: [20, 0, 0], max: [40, 10, 5], whole: { min: [0, 0, 0], max: [40, 10, 5] } };
const move = (prev: string, more: object) => ({ id: "m", type: "transform", target: prev, mode: "move", axis: 2, value: 30, ...more });
/** The x of the middle of the top face that was lifted, and what is said. */
function lifted(cut: number, more: object, then: object[] = []) {
  const r = ev([...bar(cut), move("c", more), ...then]);
  const last = r.ops[r.ops.length - 1]!;
  assert.equal(last.error, null);
  const up = r.faceNames!.filter((f) => f.n[2]! > 0.9 && f.c[2]! > 20);
  return { x: up.map((f) => Math.round(f.c[0]!)), doubt: r.ops.find((_, i) => i === bar(cut).length)!.doubt };
}

test("a move of the right half stays on the right half when the cut moves past the middle", () => {
  const first = lifted(19, { body: "x", picked: RIGHT });
  assert.deepEqual(first, { x: [30], doubt: undefined });
  const moved = lifted(21, { body: "x", picked: RIGHT });
  assert.deepEqual(moved.x, [31]);
  assert.match(moved.doubt ?? "", /body/);
});

test("the next move of the same body goes with it", () => {
  const r = ev([...bar(21), move("c", { body: "x", picked: RIGHT }), { ...move("m", { body: "x" }), id: "m2" }]);
  assert.deepEqual(r.faceNames!.filter((f) => f.n[2]! > 0.9 && f.c[2]! > 50).map((f) => Math.round(f.c[0]!)), [31]);
});

test("a step with no record of the place, or whose body still holds it, is as before", () => {
  assert.equal(lifted(21, { body: "x" }).doubt, undefined);
  assert.equal(lifted(15, { body: "x", picked: RIGHT }).doubt, undefined);
  assert.equal(lifted(19, { body: "x", picked: { min: [290, 0, 0], max: [310, 10, 5] } }).doubt, undefined);
});

test("a bar moved so that the other half comes to where a side of the picked one was is followed by name", () => {
  // the picked right half was [17, 40] (cut at 16); the bar is now 17 and then 25 further along, so that the left half has the old left or right side
  const was = { min: [17, 0, 0], max: [40, 10, 5], whole: RIGHT.whole };
  for (const x0 of [17, 25]) {
    const ops: Record<string, unknown>[] = bar(x0 + 16);
    ops[0] = { ...ops[0]!, at: [x0 + 20, 5] };
    const r = ev([...ops, move("c", { body: "x", picked: was })]);
    assert.equal(r.ops[r.ops.length - 1]!.doubt, undefined, `${x0}`);
    const up = r.faceNames!.filter((f) => f.n[2]! > 0.9 && f.c[2]! > 20).map((f) => Math.round(f.c[0]!));
    const plain = ev([...ops, move("c", { body: "x" })]).faceNames!.filter((f) => f.n[2]! > 0.9 && f.c[2]! > 20).map((f) => Math.round(f.c[0]!));
    assert.deepEqual(up, plain, `${x0}`);
  }
});

test("the whole bar moved or lengthened by its sketch keeps the step on its own half, with nothing said", () => {
  for (const [x0, len, cut, want] of [[21, 40, 40, 51], [0, 80, 38, 60], [-20, 40, -1, 10], [22, 40, 41, 52]]) {
    const ops: Record<string, unknown>[] = bar(cut!);
    ops[0] = { ...ops[0]!, w: len!, at: [x0! + len! / 2, 5] };
    const r = ev([...ops, move("c", { body: "x", picked: RIGHT })]);
    assert.deepEqual(r.faceNames!.filter((f) => f.n[2]! > 0.9 && f.c[2]! > 20).map((f) => Math.round(f.c[0]!)), [want], `${x0} ${len} ${cut}`);
    assert.equal(r.ops[r.ops.length - 1]!.doubt, undefined);
  }
});
