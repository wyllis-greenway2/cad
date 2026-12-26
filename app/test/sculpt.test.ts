// Sculpting (`dec_sculpt`): the brushes keep the surface closed, refine only where they work, and a stroke can be taken back.
import test from "node:test";
import assert from "node:assert/strict";
import { beginStroke, buffers, dab, endStroke, evenOut, sculptMesh, undoStroke, type SculptMesh } from "../src/math/sculptmesh.ts";
import { offCarving } from "../src/compiler/kernel/mesh/carve.ts";
import { moveClay } from "../src/math/claymove.ts";
import { MARGIN, sheath } from "../src/math/claysheath.ts";
import { rounded, sharpEdged } from "../src/math/rounded.ts";
import type { KernelOp, KernelResult } from "../src/compiler/kernel/adapter.ts";

/** a box 40 mm on a side, two triangles a face */
const box = (): SculptMesh => {
  const p = (i: number) => [(i & 1) * 40, ((i >> 1) & 1) * 40, ((i >> 2) & 1) * 40];
  const quad = (a: number, b: number, c: number, d: number) => [...p(a), ...p(b), ...p(c), ...p(a), ...p(c), ...p(d)];
  const v = [...quad(0, 2, 3, 1), ...quad(4, 5, 7, 6), ...quad(0, 1, 5, 4), ...quad(2, 6, 7, 3), ...quad(0, 4, 6, 2), ...quad(1, 3, 7, 5)];
  return sculptMesh(v, v.map((_, i) => i).slice(0, v.length / 3));
};
/** every edge has one triangle each way */
const closed = (m: SculptMesh): boolean => {
  const b = buffers(m), edges = new Map<string, number>();
  for (let t = 0; t < b.triangles.length; t += 3) for (let k = 0; k < 3; k++) { const key = `${b.triangles[t + k]}>${b.triangles[t + ((k + 1) % 3)]}`; edges.set(key, (edges.get(key) ?? 0) + 1); }
  return [...edges].every(([key, n]) => n === 1 && edges.get(key.split(">").reverse().join(">")) === 1);
};
const top = (m: SculptMesh): number => Math.max(...buffers(m).vertices.filter((_, i) => i % 3 === 2));
const stroke = (m: SculptMesh, brush: "add" | "sub" | "smooth" | "flat") => { for (let i = 0; i < 10; i++) dab(m, brush, [15 + i, 20, 40], 8, 0.5, "medium"); };

test("a brush on a flat face of two triangles refines it and raises it", () => {
  const m = box();
  assert.equal(m.live, 12);
  stroke(m, "add");
  assert.ok(m.live > 100);
  assert.ok(top(m) > 40.5);
  assert.ok(closed(m));
});

test("every brush keeps the surface closed", () => {
  const m = box();
  for (const brush of ["add", "sub", "smooth", "flat"] as const) { stroke(m, brush); assert.ok(closed(m), brush); }
});

test("a stroke taken back leaves the mesh as it was", () => {
  const m = box();
  const was = buffers(m);
  beginStroke(m);
  stroke(m, "add");
  undoStroke(m, endStroke(m)!);
  assert.equal(m.live, 12);
  assert.deepEqual([...buffers(m).vertices], [...was.vertices]);
});

test("the triangle cap holds", () => {
  const m = box();
  dab(m, "add", [20, 20, 40], 8, 0.5, "fine", 40);
  assert.ok(m.live <= 44);
  assert.ok(m.capped);
});

test("a face's sheet keeps its rim, and its corners move only off the face", () => {
  const m = sculptMesh([0, 0, 0, 40, 0, 0, 40, 40, 0, 0, 40, 0], [0, 1, 2, 0, 2, 3]);
  m.up = [0, 0, 1];
  for (let i = 0; i < 10; i++) dab(m, "add", [5 + i, 20, 0], 8, 0.5, "medium");
  const v = buffers(m).vertices;
  let area = 0;
  for (let i = 0; i < v.length; i += 3) if (v[i]! < 1e-6 || v[i]! > 40 - 1e-6 || v[i + 1]! < 1e-6 || v[i + 1]! > 40 - 1e-6) assert.equal(v[i + 2], 0);
  const t = buffers(m).triangles;
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [3 * t[i]!, 3 * t[i + 1]!, 3 * t[i + 2]!];
    const flat = ((v[b]! - v[a]!) * (v[c + 1]! - v[a + 1]!) - (v[b + 1]! - v[a + 1]!) * (v[c]! - v[a]!)) / 2;
    assert.ok(flat > 0, "no triangle folds over");
    area += flat;
  }
  assert.ok(Math.abs(area - 1600) < 0.1);
  assert.ok(Math.max(...v.filter((_, i) => i % 3 === 2)) > 0.5);
});

test("a sculpted face keeps its exact edges and corners; a carved one loses them", () => {
  const ref = { n: [0, 0, 1], d: 10 };
  const r = { bodies: [{ id: "a" }], faces: [{ start: 0, count: 0, n: [0, 0, 1], d: 10 }], edges: [{ a: [0, 0, 10], b: [10, 0, 10], mid: [5, 0, 10] }], vertices: [[0, 0, 10]] } as unknown as KernelResult;
  const kept = (type: string) => offCarving(r, 0, [{ id: "x", type, ref } as unknown as KernelOp]);
  assert.equal(kept("sculpt").edges.length, 1);
  assert.equal(kept("sculpt").vertices.length, 1);
  assert.equal(kept("carve").edges.length, 0);
});

test("rounding a bent sheet adds triangles on a curve and leaves its rim", () => {
  const v = [0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 5, 5, 3], t = [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4];
  const r = rounded(v, t);
  assert.ok(r.triangles.length >= t.length * 4);
  for (let i = 0; i < 4; i++) assert.deepEqual([...r.vertices.slice(3 * i, 3 * i + 3)], v.slice(3 * i, 3 * i + 3));
  assert.ok(r.vertices[14]! < 3 && r.vertices[14]! > 1);
  assert.equal(rounded([0, 0, 0, 10, 0, 0, 10, 10, 0], [0, 1, 2]).triangles.length, 3);
});

test("on a whole body each corner is pushed its own way out, round an edge too", () => {
  const v = [0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10];
  const t = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  const m = sculptMesh(v, t);
  for (let i = 0; i < 4; i++) dab(m, "add", [10, 5, 10], 4, 1, "medium");
  const out = buffers(m).vertices;
  let x = 0, z = 0;
  for (let i = 0; i < out.length; i += 3) { x = Math.max(x, out[i]!); z = Math.max(z, out[i + 2]!); }
  assert.ok(x > 10.3 && z > 10.3);
});

test("long thin triangles are cut before sculpting, and the shape stays", () => {
  const m = sculptMesh([0, 0, 0, 2, 0, 0, 2, 0, 50, 0, 0, 50], [0, 1, 2, 0, 2, 3]);
  m.up = [0, -1, 0];
  evenOut(m, 4);
  const b = buffers(m);
  for (let t = 0; t < b.triangles.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = 3 * b.triangles[t + k]!, c = 3 * b.triangles[t + ((k + 1) % 3)]!;
    assert.ok(Math.hypot(b.vertices[a]! - b.vertices[c]!, b.vertices[a + 2]! - b.vertices[c + 2]!) <= 4 + 1e-6);
  }
  for (let i = 1; i < b.vertices.length; i += 3) assert.equal(b.vertices[i], 0);
});

test("a sharp edge is drawn with each side's own light", () => {
  const b = sharpEdged([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, -1], [0, 1, 2, 0, 3, 1]);
  assert.equal(b.vertices.length / 3, 6);
});

test("sculpted material goes with a face that moves, and fades out inside the body", () => {
  const flat = moveClay([0, 0, 12, 0, 0, -20], [{ flat: { n: [0, 0, 1], d: 10, by: -4 } }]);
  assert.deepEqual([...flat], [0, 0, 8, 0, 0, -20]);
  const round = moveClay([22, 0, 5, 1, 0, 5], [{ round: { axis: 2, center: [0, 0, 0], radius: 20, to: 15, lo: 0, hi: 10, out: true } }]);
  assert.deepEqual([...round], [17, 0, 5, 1, 0, 5]);
});

test("a stroke builds to one height however often it passes; the next stroke adds a layer", () => {
  const m = sculptMesh([0, 0, 0, 20, 0, 0, 20, 20, 0, 0, 20, 0], [0, 1, 2, 0, 2, 3]);
  m.up = [0, 0, 1];
  const top = (): number => buffers(m).vertices.reduce((a, x, i) => (i % 3 === 2 ? Math.max(a, x) : a), 0);
  const stroke = (times: number): void => { beginStroke(m); for (let i = 0; i < times; i++) dab(m, "add", [10, 10, top()], 5, 0.5, "medium"); endStroke(m); };
  stroke(1);
  const one = top();
  stroke(12);
  assert.ok(top() < 2.6 * one);
});

test("an unchanged place is taken twice the margin, so nothing of it is left in a difference", () => {
  const before = { vertices: Float32Array.from([0, 0, 0, 10, 0, 0, 0, 10, 0]), triangles: [0, 1, 2] };
  const after = { vertices: Float32Array.from([0, 0, 0, 10, 0, 0, 0, 10, 0, 3, 3, 0.004, 3, 3, 2]), triangles: [0, 1, 3, 1, 2, 4] };
  const t = sheath(before, after);
  assert.ok(Math.abs(t.scrape.to.vertices[11]! - 2 * MARGIN) < 1e-5);
  assert.equal(t.scrape.to.vertices[14], 2);
});

test("one touch of the smooth brush takes most of a ripple out", () => {
  const n = 20, v: number[] = [], t: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v.push(i, j, i > 0 && i < n && j > 0 && j < n ? ((i + j) % 4 < 2 ? 0.3 : -0.3) : 0);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; t.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  const m = sculptMesh(v, t);
  m.up = [0, 0, 1];
  beginStroke(m);
  dab(m, "smooth", [10, 10, 0], 6, 0.5, "medium");
  endStroke(m);
  const out = buffers(m).vertices;
  let worst = 0;
  for (let i = 0; i < out.length; i += 3) if (Math.hypot(out[i]! - 10, out[i + 1]! - 10) < 2) worst = Math.max(worst, Math.abs(out[i + 2]!));
  assert.ok(worst < 0.1);
});

test("the smooth brush takes out a bump as wide as half the brush and makes no flat place of a gentle bend", () => {
  const n = 40, v: number[] = [], t: number[] = [];
  const bend = (i: number): number => -0.004 * (i - 20) * (i - 20);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v.push(i, j, bend(i) + Math.max(0, 1 - Math.hypot(i - 20, j - 20) / 4));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; t.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  const m = sculptMesh(v, t);
  m.up = [0, 0, 1];
  beginStroke(m);
  for (let i = 0; i < 3; i++) dab(m, "smooth", [20, 20, 0], 10, 0.7, "medium");
  endStroke(m);
  const out = buffers(m).vertices;
  for (let i = 0; i < out.length; i += 3) if (Math.hypot(out[i]! - 20, out[i + 1]! - 20) < 3) assert.ok(Math.abs(out[i + 2]! - bend(out[i]!)) < 0.3);
});
