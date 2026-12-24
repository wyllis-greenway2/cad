// The tool of a pending pull or push (`dec_tool_preview`, `in_2444`): closed, outward facing, a hair bigger where a cut would lie on the body's faces. Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { prismBase, prismTool, tubeTool, revolveTool, regionTool } from "../src/interaction/toolpreview.ts";
import { surfacePoint, type Surface } from "../src/interaction/neighbours.ts";

/** the volume a closed triangle soup holds (positive when the faces face outward) */
function volume(p: Float32Array): number {
  let v = 0;
  for (let i = 0; i + 8 < p.length; i += 9) v += (p[i]! * (p[i + 4]! * p[i + 8]! - p[i + 5]! * p[i + 7]!) - p[i + 1]! * (p[i + 3]! * p[i + 8]! - p[i + 5]! * p[i + 6]!) + p[i + 2]! * (p[i + 3]! * p[i + 7]! - p[i + 4]! * p[i + 6]!)) / 6;
  return v;
}
// a 4 x 3 face in the plane z = 5, facing up, as two triangles (one of them wound the wrong way: the face's own order is not relied on)
const FACE = [0, 0, 5, 4, 0, 5, 4, 3, 5, 0, 0, 5, 0, 3, 5, 4, 3, 5];

test("[in_2444] a push is a closed tool, a hair bigger than the face on every side", () => {
  const b = prismBase(FACE, [0, 0, 1])!;
  assert.ok(b);
  const e = 0.03;
  const t = prismTool(b, -2, e, null);
  assert.equal(t.kind, "cut");
  assert.ok(Math.abs(volume(t.positions) - (4 + 2 * e) * (3 + 2 * e) * (2 + 2 * e)) < 1e-4);
});

test("[in_2444] a pull is material from the face's plane to the new face", () => {
  const b = prismBase(FACE, [0, 0, 1])!;
  const t = prismTool(b, 2, 0.03, null);
  assert.equal(t.kind, "add");
  let [lo, hi] = [Infinity, -Infinity];
  for (let i = 2; i < t.positions.length; i += 3) { lo = Math.min(lo, t.positions[i]!); hi = Math.max(hi, t.positions[i]!); }
  assert.ok(Math.abs(lo - 5) < 1e-6 && Math.abs(hi - 7) < 1e-6);
});

test("[in_2444] a wall that leans goes on leaning in the tool", () => {
  const b = prismBase(FACE, [0, 0, 1])!;
  const t = prismTool(b, 2, 0.03, (p) => (b.pts[3 * p] === 0 ? [-0.5, 0, 1] : null));
  let lo = Infinity;
  for (let i = 0; i < t.positions.length; i += 3) lo = Math.min(lo, t.positions[i]!);
  assert.ok(Math.abs(lo - -1) < 1e-6); // (the far end of the wall at x = 0 stands at x = -0.5 * 2)
});

test("[in_2444] a post that grows adds a ring, a hole that closes in adds one and a hole that grows takes one; both closed and facing out", () => {
  const post = { axis: 2 as const, centre: [0, 0, 0] as [number, number, number], radius: 5, lo: 0, hi: 10, convex: true };
  const grow = tubeTool(post, 2, 0.03)!;
  assert.equal(grow.kind, "add");
  assert.ok(Math.abs(volume(grow.positions) - Math.PI * (49 - 25) * 10) / (Math.PI * 24 * 10) < 0.01);
  assert.equal(tubeTool(post, -2, 0.03)!.kind, "cut");
  // on a hole a positive pull closes it in (adds), a negative one grows it (cuts) (dec_surfaces_by_geometry item 2, dec_hard_bodies, in_481)
  assert.equal(tubeTool({ ...post, convex: false }, 2, 0.03)!.kind, "add");
  assert.equal(tubeTool({ ...post, convex: false }, -2, 0.03)!.kind, "cut");
  for (const axis of [0, 1, 2] as const) assert.ok(volume(tubeTool({ ...post, axis }, 2, 0.03)!.positions) > 0);
});

test("[in_2448] a wall with a chamfer on its rim is a closed ring of the profile moved outward", () => {
  // wall at radius 5 from 0 to 8, then a chamfer in to (4, 10): moved out by 2 it adds the region between the two profiles
  const t = revolveTool([[5, 0], [5, 8], [4, 10]], { axis: 2, centre: [0, 0, 0] }, 2, "add", 0.03)!;
  assert.equal(t.kind, "add");
  const exact = Math.PI * (7 * 7 - 5 * 5) * 8 + (Math.PI * (6 * 6 - 4 * 4) * 2 + Math.PI * (7 * 7 - 5 * 5) * 2) / 2 - Math.PI * 0; // (the wall's ring, and the chamfer's between two cones)
  assert.ok(volume(t.positions) > 0 && Math.abs(volume(t.positions) - exact) / exact < 0.2);
  assert.ok(volume(revolveTool([[5, 0], [5, 8], [4, 10]], { axis: 0, centre: [0, 0, 0] }, 2, "add", 0.03)!.positions) > 0);
});

test("[in_2484] a point of the outline moves onto the surface beside it: a cylinder's wall is met at its intersection, not on a straight slide", () => {
  // the notch wall x = 37.54 pulled in along -x; its side edge sits on a cylinder of radius 12.5 about the z axis through (29.54, 27.89)
  const cyl: Surface = { kind: "cyl", axis: 2, c: [29.54, 27.89, 0], r: 12.5 };
  const y0 = 27.89 - Math.sqrt(12.5 * 12.5 - 8 * 8);
  const p: [number, number, number] = [37.54, y0, 20];
  const q = surfacePoint(p, -13, [1, 0, 0], [0, -1, 0], [cyl]);
  assert.ok(Math.abs(q[0] - 24.54) < 1e-9, "it moved the full height along the pull");
  assert.ok(Math.abs(Math.hypot(q[0] - 29.54, q[1] - 27.89) - 12.5) < 1e-6, "and it is on the cylinder");
  assert.equal(q[2], 20);
  // a plane at 45 degrees beside it: the outline goes along it
  const plane: Surface = { kind: "plane", n: [Math.SQRT1_2, -Math.SQRT1_2, 0], d: 0 };
  const r = surfacePoint([10, 10, 0], 5, [1, 0, 0], [0, -1, 0], [plane]);
  assert.ok(Math.abs(r[0] - r[1]) < 1e-9 && Math.abs(r[0] - 15) < 1e-9, "on the plane, the full height along the pull");
  // two surfaces: the corner is where the moved plane meets both
  const wall: Surface = { kind: "plane", n: [0, 0, 1], d: 20 };
  const c = surfacePoint([37.54, y0, 20], -13, [1, 0, 0], [0, -1, 0], [cyl, wall]);
  assert.ok(Math.abs(c[2] - 20) < 1e-6 && Math.abs(Math.hypot(c[0] - 29.54, c[1] - 27.89) - 12.5) < 1e-6);
});

test("[in_2510] the tool of a pull from the kernel's region is the whole region, cut at the value: outward facing whichever way the mesh winds, the cut's outline found, the plane kept", () => {
  // a unit cube (0..1) as an indexed mesh, wound inward on purpose
  const vertices = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
  const outward = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  const triangles = new Uint32Array(outward.map((_, i) => outward[i - (i % 3) + ((3 - (i % 3)) % 3)]!)); // (each triangle's order reversed: inward)
  const r = regionTool({ vertices, triangles }, [0, 0, 1], [0, 0, 0], 0.5);
  assert.equal(r.kind, "add");
  assert.equal(r.positions.length, 12 * 9);
  assert.ok(Math.abs(volume(r.positions) - 1) < 1e-6, "outward facing: its volume is 1");
  assert.deepEqual(r.clip, { n: [0, 0, 1], d: 0.5 });
  assert.equal(r.movingLines.length / 6, 8, "the side walls are cut by the plane: two triangles of each of four sides");
  for (let i = 2; i < r.movingLines.length; i += 3) assert.ok(Math.abs(r.movingLines[i]! - 0.5) < 1e-6, "every end of the outline lies on the plane");
  assert.equal(r.moving.length, 0, "the cap is the view's: nothing to draw as the moving face on the CPU");
});
