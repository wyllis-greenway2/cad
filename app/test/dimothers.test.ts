// A drawing's line has no name. A dimension keeps what else stood near when it was made: taking one of those later, in the place of what was measured, is said.
import test from "node:test";
import assert from "node:assert/strict";
import { dimensionItems, withDimension, withKept } from "../src/operation/drawingdim.ts";
import type { Drawing, ViewPieces } from "../src/operation/drawing.ts";

const empty = { id: "w", name: "w", size: "A4", portrait: false, angle: "third", block: {}, views: [{ id: "v", bodies: [], dir: "front", scale: 1, at: [100, 100], hidden: false }] } as unknown as Drawing;
const lines = (ys: number[]) => ({ v: { id: "v", hidden: [], visible: [...ys.map((y) => ({ k: "line" as const, a: [0, y] as [number, number], b: [100, y] as [number, number] })), { k: "line" as const, a: [0, 0] as [number, number], b: [0, 100] as [number, number] }] } }) as unknown as Record<string, ViewPieces>;
const make = (ys: number[]) => withDimension(empty, "v", { k: "line", a: [0, 0], b: [100, 0] }, undefined, [50, -10], lines(ys));
const item = (d: Drawing, ys: number[]) => dimensionItems(d, lines(ys))[0]!;

test("the line that was already there, taken in the place of the measured one, is marked until it is kept", () => {
  const d = make([0, 8, 100]);
  assert.equal(item(d, [0, 8, 100]).unsure, undefined);
  assert.equal(item(d, [8, 100]).unsure, true);
  const kept = withKept(d, "dim1", lines([8, 100]));
  assert.equal(item(kept, [8, 100]).unsure, undefined);
});

test("a line moved by a change of size, or a dimension with no record, is not marked", () => {
  const d = make([0, 8, 100]);
  assert.equal(item(d, [3, 100]).unsure, undefined);
  assert.equal(item(d, [1, 9, 100]).unsure, undefined);
  const old = withDimension(empty, "v", { k: "line", a: [0, 0], b: [100, 0] }, undefined, [50, -10]);
  assert.equal((old.dims![0] as { others?: unknown }).others, undefined);
  assert.equal(item(old, [8, 100]).unsure, undefined);
});
