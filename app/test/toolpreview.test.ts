// The tool of a pending pull or push (`dec_tool_preview`, `in_2444`): closed, outward facing, a hair bigger where a cut would lie on the body's faces. Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { prismBase, prismTool, tubeTool, revolveTool } from "../src/interaction/toolpreview.ts";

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

test("[in_2444] a post that grows adds a ring, a hole that grows takes one; both closed and facing out", () => {
  const post = { axis: 2 as const, centre: [0, 0, 0] as [number, number, number], radius: 5, lo: 0, hi: 10, convex: true };
  const grow = tubeTool(post, 2, 0.03)!;
  assert.equal(grow.kind, "add");
  assert.ok(Math.abs(volume(grow.positions) - Math.PI * (49 - 25) * 10) / (Math.PI * 24 * 10) < 0.01);
  assert.equal(tubeTool(post, -2, 0.03)!.kind, "cut");
  assert.equal(tubeTool({ ...post, convex: false }, 2, 0.03)!.kind, "cut");
  assert.equal(tubeTool({ ...post, convex: false }, -2, 0.03)!.kind, "add");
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
