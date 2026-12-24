// Clearances (`dec_clearance_tool`): the groups and modifiers, the adjusted surface of a mesh, what a picked face measures, and the file. No page and no kernel: meshes are built here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addGroup, addModifier, addSet, assign, groupOf, lostFaces, noClearances, setValue, useSet, valueOf } from "../src/interaction/clearance.ts";
import { adjusted, ghostOf, type Surface } from "../src/interaction/offsetmesh.ts";
import { readout, shapeOf } from "../src/interaction/clearmeasure.ts";
import { fromFile, toFile } from "../src/interaction/files.ts";
import { mint, piece } from "../src/engine/kernel/id.ts";
import type { V3 } from "../src/geometry/vec.ts";

/** a mesh from faces, each a list of triangles of [point, outward normal] */
function mesh(faces: [V3, V3][][]): Surface {
  const positions: number[] = [],
    normals: number[] = [],
    ranges: { start: number; count: number }[] = [];
  for (const f of faces) {
    ranges.push({ start: positions.length / 3, count: f.length });
    for (const [p, n] of f) positions.push(...p), normals.push(...n);
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: Uint32Array.from({ length: positions.length / 3 }, (_, i) => i), faces: ranges };
}
const quad = (a: V3, b: V3, c: V3, d: V3, n: V3): [V3, V3][] => [a, b, c, a, c, d].map((p) => [p, n]);
/** a block from the origin; faces: bottom, top, front, back, left, right */
const block = (x: number, y: number, z: number): Surface =>
  mesh([
    quad([0, 0, 0], [0, y, 0], [x, y, 0], [x, 0, 0], [0, 0, -1]),
    quad([0, 0, z], [x, 0, z], [x, y, z], [0, y, z], [0, 0, 1]),
    quad([0, 0, 0], [x, 0, 0], [x, 0, z], [0, 0, z], [0, -1, 0]),
    quad([0, y, 0], [0, y, z], [x, y, z], [x, y, 0], [0, 1, 0]),
    quad([0, 0, 0], [0, 0, z], [0, y, z], [0, y, 0], [-1, 0, 0]),
    quad([x, 0, 0], [x, y, 0], [x, y, z], [x, 0, z], [1, 0, 0]),
  ]);
/** a round wall of radius r about Z from 0 to h; `hole`: its normals point at the axis */
function tube(r: number, h: number, hole: boolean, n = 48): Surface {
  const tris: [V3, V3][] = [],
    s = hole ? -1 : 1;
  const at = (i: number, z: number): [V3, V3] => {
    const a = (i / n) * 2 * Math.PI;
    return [[r * Math.cos(a), r * Math.sin(a), z], [s * Math.cos(a), s * Math.sin(a), 0]];
  };
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [at(i, 0), at(i + 1, 0), at(i + 1, h), at(i, h)];
    tris.push(...(hole ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
  }
  return mesh([tris]);
}
const face = (n: number) => mint("e1", "side", n);

test("[CL2] a face is in one group at most, and a group has one modifier", () => {
  let c = addModifier(noClearances(), "slip", -0.2);
  c = addGroup(addGroup(c, "a"), "b");
  c = assign(c, [face(1)], "a");
  c = assign(c, [face(1)], "b");
  assert.equal(groupOf(c, face(1))?.name, "b");
  assert.equal(c.groups[0]!.faces.length, 0);
  assert.equal(c.groups[1]!.modifier, "slip");
  assert.equal(groupOf(c, piece(face(1), 0))?.name, "b", "a piece of a face in a group is in it");
  assert.equal(groupOf(assign(c, [face(1)], null), face(1)), undefined);
});

test("[CL3 CL1] positive adds material on a flat face, a rod and a hole, and the true points are not changed", () => {
  const m = block(10, 10, 10),
    before = [...m.positions],
    up = adjusted(m, [0, 0.2]);
  assert.deepEqual([...m.positions], before);
  assert.ok(Math.abs(Math.max(...up.filter((_, i) => i % 3 === 2)) - 10.2) < 1e-4);
  for (const [hole, want] of [[false, 5.2], [true, 4.8]] as const) {
    const t = tube(5, 10, hole),
      p = adjusted(t, [0.2]);
    for (let i = 0; i < p.length; i += 3) assert.ok(Math.abs(Math.hypot(p[i]!, p[i + 1]!) - want) < 1e-3, `${want}`);
  }
});

test("[CL4] where faces meet, the moved surfaces meet: a block with its top and one side moved", () => {
  const m = block(10, 10, 10),
    p = adjusted(m, [0, 0.2, 0, 0, 0, 0.3]);
  const has = (q: V3) => {
    for (let i = 0; i < p.length; i += 3) if (Math.hypot(p[i]! - q[0], p[i + 1]! - q[1], p[i + 2]! - q[2]) < 1e-4) return true;
    return false;
  };
  assert.ok(has([10.3, 0, 10.2]) && has([10.3, 10, 0]) && has([0, 0, 10.2]) && has([0, 0, 0]));
  const g = ghostOf(m, p, m.faces[1]!);
  assert.equal(g.lines.length, 4 * 6, "the moved top's rim is its four edges");
});

test("[CL5] each set has its own value of a modifier, and changing set changes what a group adds", () => {
  let c = assign(addGroup(addModifier(noClearances(), "slip", -0.2), "a"), [face(1)], "a");
  c = setValue(addSet(c, "CNC"), "slip", -0.03);
  assert.equal(valueOf(c, c.groups[0]), -0.03);
  assert.equal(valueOf(useSet(c, "Set 1"), c.groups[0]), -0.2);
  assert.deepEqual(Object.keys(noClearances().sets["Set 1"]!), [], "no number comes with the app");
});

test("[CL8] a hole says its true diameter, the clearance and the diameter after; two faces their gap or thickness", () => {
  const t = tube(5, 10, true),
    s = shapeOf(t, t.faces[0]!);
  assert.ok(s.kind === "round" && s.hole && Math.abs(s.diameter - 10) < 1e-3);
  assert.deepEqual(readout([{ shape: s, amount: -0.2 }]).map((l) => l.value), ["Ø10.00", "removes 0.20 per side", "Ø10.40"]);
  const m = block(10, 10, 4),
    bottom = shapeOf(m, m.faces[0]!),
    top = shapeOf(m, m.faces[1]!);
  assert.deepEqual(readout([{ shape: bottom, amount: 0 }, { shape: top, amount: 0.2 }]).map((l) => [l.label, l.value])[2], ["After", "4.20"]);
});

test("[CL9] the file keeps the groups and modifiers; a file without them opens with none", () => {
  const c = assign(addGroup(addModifier(noClearances(), "slip", -0.2), "a"), [face(1)], "a");
  const back = fromFile(toFile({ steps: [], drawings: {}, faces: {}, clearances: c })).model;
  assert.deepEqual(back.clearances, c);
  assert.equal(fromFile(toFile({ steps: [], drawings: {}, faces: {}, clearances: noClearances() })).model.clearances, undefined);
});

test("[CL10] faces that are on no body are counted as not found", () => {
  const c = assign(addGroup(noClearances(), "a"), [face(1), face(2)], "a");
  assert.equal(lostFaces(c.groups[0]!, [piece(face(1), 0)]), 1);
});
