// Mesh bodies (`dec_mesh_bodies`): an imported mesh that keeps its triangles, cut and joined with exact shapes.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import type { KernelGraph, KernelOp } from "../src/compiler/kernel/adapter.ts";
import { createSession, scene } from "../src/interaction/session.ts";
import { importAny, IMPORT_DEFAULTS, looksOrganic } from "../src/interaction/importfile.ts";
import { packShells } from "../src/compiler/meshkeep.ts";
import { weld } from "../src/compiler/meshfile.ts";

await kernel.init();

/** the corners of a box's 12 triangles, outward */
const box = (x: number, y: number, z: number, e: number): number[] => {
  const p = (i: number) => [x + (i & 1) * e, y + ((i >> 1) & 1) * e, z + ((i >> 2) & 1) * e];
  const quad = (a: number, b: number, c: number, d: number) => [...p(a), ...p(b), ...p(c), ...p(a), ...p(c), ...p(d)];
  return [...quad(0, 2, 3, 1), ...quad(4, 5, 7, 6), ...quad(0, 1, 5, 4), ...quad(2, 6, 7, 3), ...quad(0, 4, 6, 2), ...quad(1, 3, 7, 5)];
};
const meshOp: KernelOp = { id: "x_s_001", type: "importMesh", asMesh: true, data: packShells([weld(box(0, 0, 0, 10)).mesh]) };
/** a square 4 by 4 in the middle of the box's floor, pushed up through it */
const hole: KernelOp[] = [
  { id: "s_s_002", type: "sketch", shape: "rect", w: 4, d: 4, at: [5, 5], plane: "XY", origin: -1 },
  { id: "x_s_002", type: "extrude", profile: "s_s_002", distance: 12, target: "x_s_001", mode: "cut" },
];
const graph = (ops: KernelOp[]): KernelGraph => ({ params: {}, ops });
const near = (a: number, b: number, slack: number) => assert.ok(Math.abs(a - b) <= slack, `${a} is not near ${b}`);

test("a mesh body keeps its triangles and has a volume and a box", () => {
  const r = kernel.evaluate(graph([meshOp]));
  assert.equal(r.bodies?.length, 1);
  assert.equal(r.mesh!.triangles.length / 3, 12);
  near(r.volume!, 1000, 1e-3);
  assert.deepEqual(r.bbox, { min: [0, 0, 0], max: [10, 10, 10] });
});

test("a cut drawn exactly goes through a mesh body, and the result is a mesh body", () => {
  const r = kernel.evaluate(graph([meshOp, ...hole]));
  assert.deepEqual(r.ops.map((o) => o.error), [null, null, null]);
  near(r.volume!, 1000 - 4 * 4 * 10, 0.5);
  assert.deepEqual(r.ops[2]!.cutInto, ["x_s_001"]);
});

test("a move and a turn of a mesh body", () => {
  const r = kernel.evaluate(graph([meshOp, { id: "x_s_002", type: "transform", target: "x_s_001", mode: "move", axis: 0, value: 5 }, { id: "x_s_003", type: "transform", target: "x_s_002", mode: "rotate", axis: 2, value: 90 }]));
  near(r.bbox!.min[0], 5, 1e-4);
  near(r.bbox!.max[0], 15, 1e-4);
  near(r.volume!, 1000, 1e-3);
});

test("what needs exact faces says so on a mesh body", () => {
  const r = kernel.evaluate(graph([meshOp, { id: "x_s_002", type: "edgeMod", target: "x_s_001", mode: "fillet", value: 1, ref: { a: [0, 0, 0], b: [10, 0, 0], mid: [5, 0, 0] } }]));
  assert.match(r.ops[1]!.error!, /mesh body/);
  near(r.volume!, 1000, 1e-3);
});

test("STEP leaves a mesh body out and says why; a mesh export has it", async () => {
  const step = await kernel.exportStep(graph([meshOp]));
  assert.ok(!step.ok && /mesh body/.test(step.error));
  const stl = await kernel.exportMesh(graph([meshOp]), { tolerance: 0.01, angular: 0.1 });
  assert.ok(stl.ok && stl.triangles.length === 36);
});

test("import: chosen for the file, a simple part is a solid; asked for a mesh, a mesh body", async () => {
  assert.equal(looksOrganic([weld(box(0, 0, 0, 10)).mesh]), false);
  const n = 12, out = new Uint8Array(84 + 50 * n), v = new DataView(out.buffer), c = box(0, 0, 0, 10);
  v.setUint32(80, n, true);
  for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) v.setFloat32(96 + 50 * t + 4 * k, c[t * 9 + k]!, true);
  const r = await importAny(createSession(kernel), "box.stl", out, { ...IMPORT_DEFAULTS, as: "mesh" });
  assert.ok(r.ok && scene(r.session).steps[0]!.params.mesh === 1);
});
