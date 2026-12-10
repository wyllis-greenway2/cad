// The body's own picture moves while a pull is pending (`dec_arrow_ghost` rule 7, `in_2385`, `in_2409`). The meshes here are made by hand the way the kernel's are: each face has its own points and its own normals.
import test from "node:test";
import assert from "node:assert/strict";
import { flatStretch } from "../src/interaction/stretch.ts";

type P = [number, number, number];
type Face = { a: [number, number]; b: [number, number]; nr: number; nz: number };
/** A turned body: each face is a ring from `a` to `b` ([radius, height]) with the normal's radial and axial parts. `top` is the last face's triangles, flat xyz. */
function lathe(faces: Face[], sides = 24): { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; top: number[] } {
  const v: number[] = [], nm: number[] = [], t: number[] = [];
  const top: number[] = [];
  faces.forEach((f, fi) => {
    const at = (r: number, h: number, k: number): P => [r * Math.cos((k / sides) * 2 * Math.PI), r * Math.sin((k / sides) * 2 * Math.PI), h];
    const nOf = (k: number): P => [f.nr * Math.cos((k / sides) * 2 * Math.PI), f.nr * Math.sin((k / sides) * 2 * Math.PI), f.nz];
    const base = v.length / 3;
    for (let k = 0; k <= sides; k++) for (const e of [f.a, f.b]) { v.push(...at(e[0], e[1], k)); nm.push(...nOf(k)); }
    for (let k = 0; k < sides; k++) {
      const i = base + 2 * k;
      const tri = [i, i + 2, i + 1, i + 1, i + 2, i + 3];
      t.push(...tri);
      if (fi === faces.length - 1) top.push(...tri.flatMap((j) => [v[3 * j]!, v[3 * j + 1]!, v[3 * j + 2]!]));
    }
  });
  return { vertices: Float32Array.from(v), normals: Float32Array.from(nm), triangles: Uint32Array.from(t), top };
}
const R = 20, H = 40, C = 4; // (radius, height, chamfer)
const plain = (h = H) => lathe([
  { a: [0, 0], b: [R, 0], nr: 0, nz: -1 },
  { a: [R, 0], b: [R, h], nr: 1, nz: 0 },
  { a: [R, h], b: [0, h], nr: 0, nz: 1 },
]);
const chamfered = (h = H) => lathe([
  { a: [0, 0], b: [R, 0], nr: 0, nz: -1 },
  { a: [R, 0], b: [R, h - C], nr: 1, nz: 0 },
  { a: [R, h - C], b: [R - C, h], nr: Math.SQRT1_2, nz: Math.SQRT1_2 },
  { a: [R - C, h], b: [0, h], nr: 0, nz: 1 },
]);
const heights = (m: { vertices: Float32Array }, ids: Int32Array): number[] => [...new Set([...ids].map((i) => Math.round(m.vertices[3 * i + 2]! * 100) / 100))].sort((a, b) => a - b);

test("[in_2385] the top of a plain cylinder is found, with the wall's top ring, and not the bottom", () => {
  const m = plain();
  const f = flatStretch(m, plain().top, [0, 0, 1]);
  assert.ok(f, "the face is found");
  assert.deepEqual(heights(m, f.indices), [H], "only the points at the top move");
  assert.equal(f.shown, 0);
});

test("[in_2385] the picture of an earlier size of the pull is found, and says where it stands", () => {
  const m = plain(H + 7);
  const f = flatStretch(m, plain().top, [0, 0, 1]);
  assert.ok(f);
  assert.ok(Math.abs(f.shown - 7) < 1e-6, `stands ${f.shown} above the face before the step`);
});

test("[in_2409] a chamfer on the top rim goes with the face when the pull changes the step that made it, and the wall stretches", () => {
  const m = chamfered();
  const f = flatStretch(m, chamfered().top, [0, 0, 1], true);
  assert.ok(f, "the face of a chamfered cylinder is found");
  assert.deepEqual(heights(m, f.indices), [H - C, H], "the cap, the chamfer and the wall's top ring move; nothing below");
});

test("[in_2409] a chamfer beside a face that is only extended is not refused: the picture is made, with the slope's edge points moved and the rest of it left", () => {
  const m = chamfered();
  const f = flatStretch(m, chamfered().top, [0, 0, 1], false);
  assert.ok(f, "no ghost for a slope beside the face");
  const carried = flatStretch(m, chamfered().top, [0, 0, 1], true)!;
  assert.ok(f.indices.length < carried.indices.length, "not the whole slope");
});

test("[in_2409] a surface that turns away as it goes is not carried whole, even when the history would carry a chamfer", () => {
  // a dome-like ring beside the top: its normals lean from 0.2 to 0.9 along the pull, far more than a chamfer's one slope
  const dome = lathe([
    { a: [0, 0], b: [R, 0], nr: 0, nz: -1 },
    { a: [R, 0], b: [R, H - 6], nr: 1, nz: 0 },
    { a: [R, H - 6], b: [R - 3, H - 3], nr: 0.9, nz: 0.2 },
    { a: [R - 3, H - 3], b: [R - 6, H], nr: 0.3, nz: 0.9 },
    { a: [R - 6, H], b: [0, H], nr: 0, nz: 1 },
  ]);
  const f = flatStretch(dome, dome.top, [0, 0, 1], true);
  assert.ok(f);
  assert.deepEqual(heights(dome, f.indices), [H], "only the face's own points and the ones at its edge");
});

test("[in_2409] the face is found when it is not the shape it was at the start of the drag (a part of a plane that has become the whole)", () => {
  const whole = lathe([{ a: [0, 7], b: [R, 7], nr: 0, nz: 1 }]); // (a disc at 7: the face as the picture now has it)
  const piece = plain().top.slice(0, 9 * 6); // (a part of the face as it was at the start)
  const f = flatStretch(whole, piece, [0, 0, 1]);
  assert.ok(f, "the disc over the middle of the old part is the face");
});

test("[in_2409] a face that is not in the picture is not found", () => {
  assert.equal(flatStretch(plain(), lathe([{ a: [0, 0], b: [R * 3, 0], nr: 0, nz: 1 }]).top.map((x, i) => (i % 3 === 0 ? x + 500 : x)), [0, 0, 1]), null);
});

test("[in_2424] a face with the body's far side under it knows how far it can go, and a face that covers the whole body says so", () => {
  const m = plain();
  const f = flatStretch(m, plain().top, [0, 0, 1]);
  assert.ok(f);
  assert.equal(f.floor, 0, "the bottom of the cylinder is the far side");
  assert.equal(f.covers, true, "the top is as wide as the body: going through it takes the whole body");
  assert.deepEqual(heights(m, f.face), [H], "the face's own points are the top ring and cap only");
});

test("[in_2424] a face that is not backed by a far side below it does not go through", () => {
  // a top over a body with no bottom in the picture (a sheet): nothing is below it
  const m = lathe([{ a: [R, 0], b: [R, H], nr: 1, nz: 0 }, { a: [R, H], b: [0, H], nr: 0, nz: 1 }]);
  const f = flatStretch(m, m.top, [0, 0, 1]);
  assert.ok(f);
  assert.equal(f.floor, null);
});

test("[in_2424] a face that is not in the picture is not taken from the body's own face when it is only the sketch of an extrude", () => {
  const cap = lathe([{ a: [0, H], b: [5, H], nr: 0, nz: 1 }]).top; // (a small circle on the top: no hole in the picture yet)
  assert.equal(flatStretch(plain(), cap, [0, 0, 1], false, false), null, "no face of that size: not found");
  assert.ok(flatStretch(plain(), cap, [0, 0, 1], false, true), "a pushed face: the face over its middle");
});

test("[in_2430] a point on a wall that leans goes along the wall's own edge, so the wall is not sheared; a point on no wall goes along the pull", () => {
  const H = 10;
  // the top (a square, normal +z) and one wall leaning outward going up: its top edge from (0,0,H) to (10,0,H), its bottom edge from (-5,0,0) to (5,0,0)
  const v = [0, 0, H, 10, 0, H, 10, 10, H, 0, 10, H, /* wall */ 0, 0, H, 10, 0, H, -5, 0, 0, 5, 0, 0];
  const nm = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0];
  const m = { vertices: Float32Array.from(v), normals: Float32Array.from(nm), triangles: Uint32Array.from([0, 1, 2, 0, 2, 3, 4, 6, 5, 5, 6, 7]) };
  const top = [0, 0, H, 10, 0, H, 10, 10, H, 0, 0, H, 10, 10, H, 0, 10, H];
  const f = flatStretch(m, top, [0, 0, 1]);
  assert.ok(f && f.slide, "the wall leans: the points do not all go along the pull");
  const at = (x: number, y: number): number[] => { const i = [...f.indices].find((j) => m.vertices[3 * j] === x && m.vertices[3 * j + 1] === y && m.vertices[3 * j + 2] === H)!; const q = [...f.indices].indexOf(i); return [...f.slide!.slice(3 * q, 3 * q + 3)]; };
  const d = at(0, 0);
  assert.ok(Math.abs(d[0]! - 5 / H) < 1e-5 && Math.abs(d[1]!) < 1e-6 && Math.abs(d[2]! - 1) < 1e-5, `goes up the wall's edge: ${d}`);
  assert.deepEqual(at(0, 10).map((x) => Math.round(x * 1e6) / 1e6), [0, 0, 1], "a point with no wall under it goes along the pull");
});
