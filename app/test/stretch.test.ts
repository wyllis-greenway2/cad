// The body's own picture moves while a pull is pending (`dec_arrow_ghost` rule 7, `in_2385`, `in_2407`). The meshes here are made by hand the way the kernel's are: each face has its own points and its own normals.
import test from "node:test";
import assert from "node:assert/strict";
import { flatStretch } from "../src/interaction/stretch.ts";

type P = [number, number, number];
/** A turned body: `profile` runs from the axis at the bottom up the wall to the axis at the top, as [radius, height, normal radius, normal height] per face (a start and an end point each). */
function lathe(faces: { a: [number, number]; b: [number, number]; nr: number; nz: number }[], sides = 24): { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; top: number[] } {
  const v: number[] = [], nm: number[] = [], t: number[] = [];
  let top: number[] = [];
  faces.forEach((f, fi) => {
    const at = (r: number, h: number, k: number): P => [r * Math.cos((k / sides) * 2 * Math.PI), r * Math.sin((k / sides) * 2 * Math.PI), h];
    const nOf = (k: number): P => [f.nr * Math.cos((k / sides) * 2 * Math.PI), f.nr * Math.sin((k / sides) * 2 * Math.PI), f.nz];
    const base = v.length / 3;
    for (let k = 0; k <= sides; k++) for (const e of [f.a, f.b]) { v.push(...at(e[0], e[1], k)); nm.push(...nOf(k)); }
    for (let k = 0; k < sides; k++) {
      const i = base + 2 * k;
      t.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
      if (fi === faces.length - 1) top.push(...[i, i + 2, i + 1, i + 1, i + 2, i + 3].flatMap((j) => [v[3 * j]!, v[3 * j + 1]!, v[3 * j + 2]!]));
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

test("[in_2407] a chamfer on the top rim goes with the face when the pull changes the step that made it, and the wall stretches", () => {
  const m = chamfered();
  const f = flatStretch(m, chamfered().top, [0, 0, 1], true);
  assert.ok(f, "the face of a chamfered cylinder is found");
  assert.deepEqual(heights(m, f.indices), [H - C, H], "the cap, the chamfer and the wall's top ring move; nothing below");
});

test("[in_2407] a chamfer beside a face that is only extended (a prism added) is not carried: no picture", () => {
  assert.equal(flatStretch(chamfered(), chamfered().top, [0, 0, 1], false), null);
});

test("[in_2407] a face that is not in the picture is not found", () => {
  assert.equal(flatStretch(plain(), lathe([{ a: [0, 0], b: [R * 3, 0], nr: 0, nz: 1 }]).top, [0, 0, 1]), null);
});
