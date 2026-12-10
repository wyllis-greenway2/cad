// The kernel's region of a pull, asked once and looked up by a key (`dec_tool_region`, `in_2510`). Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { useRegions, regionFor, identityOf } from "../src/interaction/regions.ts";
import type { KernelGraph } from "../src/interaction/engine.ts";

const graph: KernelGraph = { params: {}, ops: [] };
const mesh = { vertices: new Float32Array(24), triangles: new Uint32Array(36) };

test("[in_2510] a region is asked for once for a key: pending at first, the mesh when the answer comes, and the page is told to draw again", async () => {
  let asked = 0, drawn = 0;
  useRegions(async () => { asked++; return { ok: true, ...mesh, volume: 1, bbox: { min: [0, 0, 0], max: [1, 1, 1] } }; }, () => { drawn++; });
  assert.equal(regionFor("a", () => graph)?.status, "pending");
  assert.equal(regionFor("a", () => graph)?.status, "pending", "asked again before it came: not asked twice");
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(regionFor("a", () => graph)?.status, "ready");
  assert.equal(asked, 1);
  assert.equal(drawn, 1);
});

test("[in_2510] a refused or stopped request is a failure that is not asked again at once, and is asked again after a while", async () => {
  let asked = 0;
  useRegions(async () => { asked++; return { ok: false, error: "cancelled" }; }, () => {});
  regionFor("b", () => graph, 1000);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(regionFor("b", () => graph, 1500)?.status, "failed");
  assert.equal(asked, 1, "Cancel is not undone by the next frame");
  assert.equal(regionFor("b", () => graph, 5000)?.status, "pending", "later it is asked again");
  assert.equal(asked, 2);
});

test("[in_2510] no way to ask, or no graph to ask with, is no region and no request", () => {
  useRegions(null, () => {});
  assert.equal(regionFor("c", () => graph), null);
  let asked = 0;
  useRegions(async () => { asked++; return { ok: false, error: "x" }; }, () => {});
  assert.equal(regionFor("d", () => null)?.status, "failed");
  assert.equal(asked, 0);
});

test("[in_2510] an object keeps its number", () => {
  const o = {};
  assert.equal(identityOf(o), identityOf(o));
  assert.notEqual(identityOf(o), identityOf({}));
});
