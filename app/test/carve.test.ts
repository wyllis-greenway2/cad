// Carving on an exact face and the clean-up of mesh bodies (`dec_mesh_bodies`, stages 4 and 5).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import type { KernelOp } from "../src/compiler/kernel/adapter.ts";
import { packShells } from "../src/compiler/meshkeep.ts";
import { weld } from "../src/compiler/meshfile.ts";
import { greyPicture } from "../src/interaction/carving.ts";

await kernel.init();

const box: KernelOp[] = [
  { id: "s_s_001", type: "sketch", shape: "rect", w: 60, d: 30, at: [30, 15], plane: "XY", origin: 0 },
  { id: "x_s_001", type: "extrude", profile: "s_s_001", distance: 40 },
];
/** flutes on the front face (y = 0), counted from the left one (x = 0) */
const flutes = { id: "x_s_002", type: "carve", ref: { n: [0, -1, 0], d: 0 }, from: { n: [-1, 0, 0], d: 0 }, pattern: "flutes", pitch: 10, width: 7, depth: 2, follow: "edge" } as unknown as KernelOp;
const run = (ops: KernelOp[]) => kernel.evaluate({ params: {}, ops });
/** six flutes, each half an ellipse 7 wide and 2 deep, 40 long */
const TAKEN = 6 * (Math.PI * 3.5 * 2) / 2 * 40;

test("flutes are cut into the face, the other faces stay exact", () => {
  const r = run([...box, flutes]);
  assert.deepEqual(r.ops.map((o) => o.error), [null, null, null]);
  assert.ok(Math.abs(60 * 30 * 40 - r.volume! - TAKEN) < 0.03 * TAKEN, `took ${60 * 30 * 40 - r.volume!}`);
  assert.equal(r.bodies!.length, 1);
  assert.ok(r.faces!.some((f) => f.n && f.n[0] === -1));
});

test("a face too small for the pattern is said", () => {
  const r = run([...box, { ...flutes, width: 70, pitch: 80 } as unknown as KernelOp]);
  assert.match(r.ops[2]!.error!, /too small/);
  assert.ok(Math.abs(r.volume! - 72000) < 1);
});

test("STEP leaves a carved body out", async () => {
  const step = await kernel.exportStep({ params: {}, ops: [...box, flutes] });
  assert.ok(!step.ok);
});

test("crumbs go only where a size is given", () => {
  const cube = (x: number, e: number): number[] => {
    const p = (i: number) => [x + (i & 1) * e, ((i >> 1) & 1) * e, ((i >> 2) & 1) * e];
    const quad = (a: number, b: number, c: number, d: number) => [...p(a), ...p(b), ...p(c), ...p(a), ...p(c), ...p(d)];
    return [...quad(0, 2, 3, 1), ...quad(4, 5, 7, 6), ...quad(0, 1, 5, 4), ...quad(2, 6, 7, 3), ...quad(0, 4, 6, 2), ...quad(1, 3, 7, 5)];
  };
  const data = packShells([weld(cube(0, 10)).mesh, weld(cube(20, 1)).mesh]);
  const op = (crumbs: number): KernelOp => ({ id: "x_s_001", type: "importMesh", asMesh: true, data, crumbs });
  assert.equal(run([op(0)]).bodies!.length, 2);
  const cleaned = run([op(5)]);
  assert.equal(cleaned.bodies!.length, 1);
  assert.match(cleaned.ops[0]!.note ?? "", /crumbs removed: 1/);
});

test("a picture is kept small, as grey levels", () => {
  const data = new Uint8ClampedArray(320 * 160 * 4).fill(255);
  assert.match(greyPicture(data, 320, 160), /^160,80:/);
});
