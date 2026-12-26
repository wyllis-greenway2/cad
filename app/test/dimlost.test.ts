// A dimension that lost what it measured says so in place of its old number, on the sheet and in the files, and can be picked again.
import test from "node:test";
import assert from "node:assert/strict";
import { dimensionItems, dimensionLost, dimensionOps, withDimension, withRepicked, withTolerance } from "../src/operation/drawingdim.ts";
import { dxfOf } from "../src/operation/sheetdxf.ts";
import { drawingRing, ringChoice } from "../src/interaction/drawingtools.ts";
import { applyAction } from "../src/interaction/drawings.ts";
import type { Drawing, ViewPieces } from "../src/operation/drawing.ts";

const empty = { id: "w", name: "w", size: "A4", portrait: false, angle: "third", block: {}, views: [{ id: "v", bodies: [], dir: "front", scale: 1, at: [100, 100], hidden: false }] } as unknown as Drawing;
const box = (w: number, pending = false) => ({ v: { id: "v", hidden: [], ...(pending ? { pending: true } : {}), visible: [
  { k: "line", a: [0, 0], b: [w, 0] }, { k: "line", a: [0, 20], b: [w, 20] }, { k: "line", a: [0, 0], b: [0, 20] }, { k: "line", a: [w, 0], b: [w, 20] },
  { k: "circle", c: [10, 10], r: 4 },
] } }) as unknown as Record<string, ViewPieces>;
const made = () => withTolerance(withDimension(empty, "v", { k: "line", a: [0, 0], b: [40, 0] }, undefined, [20, -8], box(40)), "dim1", { plus: 0.1, minus: 0.1 });
const texts = (d: Drawing, l: Record<string, ViewPieces>) => dimensionOps(d, l).flatMap((o) => (o.k === "text" ? [o.text] : []));

test("a lost dimension says lost, never its old number, on the sheet and in a DXF", () => {
  const d = made();
  assert.deepEqual(texts(d, box(40)), ["40 mm ±0.1"]);
  assert.equal(dimensionLost(d, "dim1"), false);
  assert.deepEqual(texts(d, box(80)), ["lost"]);
  assert.equal(dimensionLost(d, "dim1"), true);
  const dxf = dxfOf(dimensionOps(d, box(80)));
  assert.match(dxf, /\nlost\n/);
  assert.doesNotMatch(dxf, /40 mm/);
  // (a radius or diameter loses its mark with its number; the file that must be in English says the word as it is told)
  const hole = withDimension(empty, "v", { k: "curve", c: [10, 10], r: 4, full: true }, undefined, [30, 30], box(40));
  assert.deepEqual(dimensionOps(hole, { v: { id: "v", visible: [{ k: "line", a: [0, 0], b: [40, 0] }], hidden: [] } as unknown as ViewPieces }, () => "gone").flatMap((o) => (o.k === "text" ? [o.text] : [])), ["gone"]);
});

test("while a view is still being made no number is said, and nothing is called lost", () => {
  const d = made(), it = dimensionItems(d, box(46, true))[0]!;
  assert.equal(it.lost, false);
  assert.deepEqual(it.ops.flatMap((o) => (o.k === "text" ? [o.text] : [])), ["…"]);
  assert.equal(dimensionLost(d, "dim1"), false);
});

test("picked again it is the same dimension on the new thing; the tolerance stays only for the same kind", () => {
  const d = made(), same = withRepicked(d, "dim1", "v", { k: "line", a: [0, 0], b: [80, 0] }, undefined, [40, -8], box(80));
  assert.equal(same.dims!.length, 1);
  assert.equal(same.dims![0]!.id, "dim1");
  assert.deepEqual(texts(same, box(80)), ["80 mm ±0.1"]);
  const other = applyAction({} as never, d, { kind: "repickDim", id: "dim1", view: "v", a: { k: "curve", c: [10, 10], r: 4, full: true }, at: [30, 30] }, box(80));
  assert.ok(other.ok);
  assert.equal(other.value.drawing.dims![0]!.tol, undefined);
  assert.equal(dimensionItems(other.value.drawing, box(80))[0]!.lost, false);
});

test("the ring offers Pick again only on a lost dimension", () => {
  const d = made(), has = () => drawingRing(d, null, "dimension", "dim1").some((x) => x.id === "drawing:repick");
  dimensionItems(d, box(40));
  assert.equal(has(), false);
  dimensionItems(d, box(80));
  assert.equal(has(), true);
  assert.deepEqual(ringChoice("drawing:repick", d, null, "dim1"), { kind: "repick", id: "dim1" });
});
