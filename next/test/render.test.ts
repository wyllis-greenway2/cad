import { test } from "node:test";
import assert from "node:assert/strict";
import { govern, budgetFor, type Candidate } from "../src/render/governor.ts";
import { createActivity } from "../src/render/activity.ts";
import { importanceOf } from "../src/render/importance.ts";
import { cluster, coarsen } from "../src/render/simplify.ts";
import { costsOf } from "../src/app/ladderwire.ts";
import { settings } from "../src/settings.ts";
import { cam, W, H } from "./helpers.ts";
import type { BodyMesh } from "../src/app/studio.ts";

const cand = (id: string, importance: number, ...costs: number[]): Candidate => ({ id, importance, costs });
const total = (t: Map<string, number>, cs: Candidate[]) => cs.reduce((s, c) => s + c.costs[t.get(c.id)!]!, 0);

test("[R1] the more important are upgraded first, each to the highest level that fits, the total stays in the budget, no body is left out, and the same inputs give the same table", () => {
  const cs = [cand("a", 1, 10, 100), cand("b", 9, 10, 100), cand("c", 5, 10, 50, 100)];
  const t = govern(cs, 160); // the cheapest levels cost 30, so 130 is spare
  assert.equal(t.get("b"), 1, "the most important is whole");
  assert.equal(t.get("c"), 1, "the next is the highest level that fits what is left (40 of the spare)");
  assert.equal(t.get("a"), 0, "the least is at its cheapest");
  assert.ok(total(t, cs) <= 160);
  assert.deepEqual([...govern(cs, 160)], [...t], "the same inputs, the same table");
  assert.deepEqual([...govern([...cs].reverse(), 160)].sort(), [...t].sort(), "whatever the order the bodies come in");
  const tight = govern(cs, 5);
  assert.deepEqual([...tight.values()], [0, 0, 0], "a budget below the cheapest levels leaves every body at its cheapest (none is left out)");
  const roomy = govern(cs, 1e9);
  assert.deepEqual([roomy.get("a"), roomy.get("b"), roomy.get("c")], [1, 1, 2], "with room, everything is whole");
  assert.equal(govern([cand("x", 0, 10, 100)], 1e9).get("x"), 0, "a body worth nothing stays at its cheapest");
});

test("[R2] working the view lowers the budget at once to a share and it comes back a settle time after the last release or wheel; two presses held are one working", () => {
  const a = createActivity(150);
  assert.equal(a.active(0), false);
  a.press(0);
  assert.equal(a.active(1000), true, "held for as long as the press");
  a.press(10);
  a.release(1000);
  assert.equal(a.active(5000), true, "one still held");
  a.release(5000);
  assert.equal(a.active(5100), true, "within the settle");
  assert.equal(a.active(5200), false, "after it");
  a.wheel(6000);
  assert.equal(a.active(6100), true);
  assert.equal(a.active(6200), false);
  assert.equal(budgetFor(1000, true, 0.4), 400);
  assert.equal(budgetFor(1000, false, 0.4), 1000);
});

test("[R3] importance is how big a body looks, more near the middle; outside the view or behind the eye it is worth nothing", () => {
  const c = cam.home();
  const px = (p: [number, number, number]) => cam.project(c, p, W, H);
  const at = (x: number, y: number, z: number, r: number) => importanceOf({ lo: [x - r, y - r, z - r], hi: [x + r, y + r, z + r] }, px, W, H);
  const f = cam.forward(c), eye = c.eye;
  const ahead = (d: number): [number, number, number] => [eye[0] + f[0] * d, eye[1] + f[1] * d, eye[2] + f[2] * d];
  const p = ahead(100);
  const big = at(p[0], p[1], p[2], 10), small = at(p[0], p[1], p[2], 2);
  assert.ok(big > small && small > 0, "a bigger body matters more");
  const far = ahead(400);
  assert.ok(at(far[0], far[1], far[2], 10) < big, "the same body further away looks smaller");
  const behind = ahead(-100);
  assert.equal(at(behind[0], behind[1], behind[2], 5), 0, "behind the eye");
  assert.equal(at(p[0] + 100000, p[1], p[2], 5), 0, "far out of the view");
});

/** a closed grid surface: an n by n square of 2 n n triangles, flat (a body with flat faces) */
function grid(n: number, bump = 0) {
  const pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(i, j, bump * Math.sin(i / 3) * Math.cos(j / 3));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
}

test("[R4] a lower surface has about the triangles asked for, an error bound that holds, makes a flat body lighter, and leaves a small one alone", () => {
  const { pos, idx } = grid(60, 0); // 7200 triangles, all in one plane (the meshing tolerance cannot lighten this)
  const s = coarsen(pos, idx, 720)!;
  const n = s.indices.length / 3;
  assert.ok(n <= 720 * 1.5 && n >= 100, `about the target: ${n}`);
  for (let i = 0; i < s.positions.length; i += 3) {
    let best = Infinity;
    for (let j = 0; j < pos.length; j += 3) best = Math.min(best, Math.hypot(pos[j]! - s.positions[i]!, pos[j + 1]! - s.positions[i + 1]!, pos[j + 2]! - s.positions[i + 2]!));
    assert.ok(best <= s.error, `every point is within the error of one of the original's: ${best} > ${s.error}`);
  }
  for (let i = 2; i < s.normals.length; i += 3) assert.ok(Math.abs(s.normals[i]!) > 0.99, "a flat surface keeps its normal");
  assert.equal(coarsen(pos, idx, 1e9), null, "no bigger than the target: not changed");
  const c = cluster(pos, idx, 4);
  assert.ok(c.indices.length < idx.length && c.error > 0);
  for (const v of c.indices) assert.ok(v < c.positions.length / 3, "indices stay inside the points");
});

const mesh = (tris: number, segs: number): BodyMesh => ({ id: "m", positions: new Float32Array(9), normals: new Float32Array(9), indices: new Uint32Array(tris * 3), edges: new Float32Array(segs * 6) } as unknown as BodyMesh);

test("[R5] a small body has one level and a big one two: its share of triangles with no outline, and its triangles plus its outline's segments at the dearer cost", () => {
  const s = settings.ladder;
  assert.deepEqual(costsOf(mesh(s.minTriangles - 1, 100)), [s.minTriangles - 1 + s.segmentCost * 100]);
  const big = costsOf(mesh(10000, 500));
  assert.equal(big.length, 2);
  assert.equal(big[0], Math.ceil(10000 * s.coarseShare));
  assert.equal(big[1], 10000 + s.segmentCost * 500);
  assert.ok(big[0]! < big[1]!);
});

test("[R7] a table for 20 000 bodies takes well under a second", () => {
  const cs = Array.from({ length: 20000 }, (_, i) => cand(`b${i}`, (i * 7919) % 1000, 50, 500));
  const t0 = performance.now();
  const t = govern(cs, 3_000_000);
  const ms = performance.now() - t0;
  assert.ok(ms < 1000, `${ms} ms`);
  assert.ok(total(t, cs) <= 3_000_000);
});
