// A body cut in two is named by which piece holds the middle of the old box, which changes when the cut is moved. The cut step keeps what tells its pieces apart (`pieces`), and each keeps its name.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";

await kernel.init();
type R = { ops: { id: string; error: string | null; doubt?: string; pieces?: string }[]; faceNames?: { n: number[]; c: number[] }[] };
const ev = (ops: unknown[]) => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as R;
const bar = (x: number, pieces?: string, len = 40, x0 = 0) => [
  { id: "s", type: "sketch", shape: "rect", w: len, d: 10, at: [x0 + len / 2, 5], plane: "XY", origin: 0 }, { id: "x", type: "extrude", profile: "s", distance: 5 },
  { id: "k", type: "sketch", shape: "rect", w: 2, d: 20, at: [x, 5], plane: "XY", origin: -1 }, { id: "c", type: "extrude", profile: "k", distance: 8, mode: "cut", target: "x", ...(pieces ? { pieces } : {}) },
];
const move = (prev: string, body: string) => ({ id: "m", type: "transform", target: prev, mode: "move", axis: 2, value: 30, body });
const lifted = (r: R) => r.faceNames!.filter((f) => f.n[2]! > 0.9 && f.c[2]! > 20).map((f) => Math.round(f.c[0]!));

test("the pieces a cut makes are recorded, and a move stays on its piece however the cut or the bar is changed", () => {
  const first = ev([...bar(19), move("c", "x")]);
  const pieces = first.ops.find((o) => o.id === "c")!.pieces!;
  assert.ok(pieces);
  assert.deepEqual(lifted(first), [30]); // the right piece
  for (const [x, len, x0, want] of [[21, 40, 0, 31], [5, 40, 0, 23], [35, 40, 0, 38], [40, 40, 21, 51], [38, 80, 0, 60], [41, 40, 22, 52]]) {
    const r = ev([...bar(x!, pieces, len, x0), move("c", "x")]);
    assert.deepEqual(lifted(r), [want], `${x} ${len} ${x0}`);
    assert.deepEqual(r.ops.map((o) => o.doubt ?? o.error).filter(Boolean), [], `${x} ${len} ${x0}`);
    assert.equal(r.ops.find((o) => o.id === "c")!.pieces, undefined); // (nothing more to write)
  }
});

test("a piece cut away leaves the other its own name", () => {
  const pieces = ev(bar(19)).ops[3]!.pieces!;
  const left = ev([...bar(0.5, pieces), move("c", "x")]); // the left piece goes: the right one is still "x"
  assert.deepEqual(lifted(left), [21]);
  const right = ev([...bar(39.5, pieces), move("c", "x")]); // the right one goes: the left is not taken for it
  assert.match(right.ops[right.ops.length - 1]!.error ?? "", /not there/);
  assert.deepEqual(lifted(right), []);
});
