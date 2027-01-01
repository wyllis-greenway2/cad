// The original of a mesh reduced on import is kept and exported while the body is still its simplified copy (`dec_import_mesh`, `in_3488`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { packShells, unpackShells, placings, samePlace, placedMesh } from "../src/compiler/meshkeep.ts";
import type { Mesh } from "../src/compiler/meshfile.ts";
import { originalFor } from "../src/interaction/originalmesh.ts";
import type { Original } from "../src/interaction/originalmesh.ts";

// an uneven tetrahedron (no symmetry) and a cube
const mesh = (v: number[], t: number[]): Mesh => ({ vertices: Float32Array.from(v), triangles: Uint32Array.from(t) });
const tet = mesh([0, 0, 0, 10, 0, 0, 0, 7, 0, 1, 2, 5], [0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3]);
const cube = mesh([0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0, 0, 0, 2, 2, 0, 2, 2, 2, 2, 0, 2, 2], [0, 3, 2, 0, 2, 1, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
const mapped = (m: Mesh, f: (x: number, y: number, z: number) => number[], flip = false): Mesh => {
  const v: number[] = [];
  for (let i = 0; i < m.vertices.length; i += 3) v.push(...f(m.vertices[i]!, m.vertices[i + 1]!, m.vertices[i + 2]!));
  const t = Array.from(m.triangles);
  if (flip) for (let i = 0; i < t.length; i += 3) [t[i + 1], t[i + 2]] = [t[i + 2]!, t[i + 1]!];
  return mesh(v, t);
};

test("the kept original comes back as it was", () => {
  const back = unpackShells(packShells([tet, cube]))!;
  assert.deepEqual(back, [tet, cube]);
  assert.equal(unpackShells("nonsense"), null);
});

test("a copy moved, turned, scaled or mirrored is found and the original follows it", () => {
  for (const [f, flip] of [[(x, y, z) => [x + 5, y - 3, z + 1], false], [(x, y, z) => [-y * 2, x * 2 + 4, z * 2], false], [(x, y, z) => [-x, y, z], true]] as [(x: number, y: number, z: number) => number[], boolean][]) {
    const body = mapped(tet, f, flip);
    const ways = placings(tet, body);
    assert.equal(ways.length, 1);
    assert.equal(ways[0]!.mirrored, flip);
    const out = placedMesh(tet, ways[0]!);
    out.vertices.forEach((x, i) => assert.ok(Math.abs(x - body.vertices[i]!) < 1e-4));
    assert.deepEqual(out.triangles, body.triangles);
  }
});

test("[in_4148] a copy that stands as it came, or only moved and evenly scaled, is found first, before the search (a ball runs the search out of tries)", () => {
  for (const body of [cube, mapped(cube, (x, y, z) => [x * 3 + 7, y * 3, z * 3 - 2])]) {
    const first = placings(cube, body)[0]!;
    assert.equal(first.mirrored, false);
    first.R.forEach((row, i) => row.forEach((x, j) => assert.equal(x, i === j ? 1 : 0)));
  }
});

test("a changed body is not the copy", () => {
  assert.equal(placings(tet, mapped(tet, (x, y, z) => [x, y, z === 5 ? 5.01 : z])).length, 0);
  assert.equal(placings(tet, mapped(tet, (x, y, z) => [x * 2, y, z])).length, 0);
  assert.equal(placings(cube, tet).length, 0);
});

test("a symmetrical copy lies several ways; they count as one only where the original is as symmetrical", () => {
  const ways = placings(cube, cube);
  assert.ok(ways.length > 1);
  assert.ok(ways.every((w) => samePlace(cube, ways[0]!, w)));
  // an original with a bump on one face, which the copy (the plain cube) lost
  const bumped = mesh([...cube.vertices, 1.5, 0.5, 2.3], [...Array.from(cube.triangles).filter((_, i) => Math.floor(i / 3) !== 2 && Math.floor(i / 3) !== 3), 4, 5, 8, 5, 6, 8, 6, 7, 8, 7, 4, 8]);
  assert.ok(!ways.every((w) => samePlace(bumped, ways[0]!, w)));
});

test("two copies that are the same each get their own original, so none is said to be changed", () => {
  const far = mapped(tet, (x, y, z) => [x + 100, y, z]);
  const originals: Original[] = [tet, far].map((m) => ({ name: "a.stl", original: m, copy: m, turnable: false }));
  assert.equal(originalFor(originals, far)!.of, originals[1], "the nearest goes first");
  const taken = new Set<Original>();
  for (const body of [tet, tet]) taken.add(originalFor(originals, body, taken)!.of); // (the same file brought in twice, to the same place)
  assert.equal(taken.size, 2);
});
