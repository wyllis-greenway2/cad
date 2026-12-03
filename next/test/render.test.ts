import { createCeiling } from "../src/render/ceiling.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { govern, budgetFor, type Candidate } from "../src/render/governor.ts";
import { createActivity } from "../src/render/activity.ts";
import { importanceOf } from "../src/render/importance.ts";
import { cluster, coarsen } from "../src/render/simplify.ts";
import { itemsOf, levelsFor } from "../src/app/ladderwire.ts";
import { levelsNeeding, levelsOf, bodyKey } from "../src/render/levels.ts";
import { rankOf } from "../src/render/importance.ts";
import { makingText } from "../src/app/pagenotices.ts";
import { settings } from "../src/settings.ts";
import { cam, W, H } from "./helpers.ts";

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

const part = (tris: number, segs: number) => ({ tris, segs });

test("[R5] a body has the levels it is worth: a proxy unless it is hardly dearer than a box, a simplified surface only when it is big enough, and the whole (its triangles plus its outline's segments at the dearer cost)", () => {
  const s = settings.ladder;
  const tiny = levelsFor(part(6, 2), false);
  assert.deepEqual(tiny.map((l) => l.form), ["full"], "a box-sized body has one level");
  const small = levelsFor(part(s.minTriangles - 1, 100), false);
  assert.deepEqual(small.map((l) => l.form), ["proxy", "full"], "a small body has a proxy and the whole, no simplified surface");
  assert.equal(small[0]!.cost, s.proxyTriangles);
  const big = levelsFor(part(10000, 500), false);
  assert.deepEqual(big.map((l) => l.form), ["proxy", "coarse", "full"]);
  assert.equal(big[1]!.cost, Math.ceil(10000 * s.coarseShare));
  assert.equal(big[2]!.cost, 10000 + s.segmentCost * 500);
  assert.ok(big[0]!.cost < big[1]!.cost && big[1]!.cost < big[2]!.cost, "dearer each level up");
});

test("[R9] an operation's need and a selection come before the size on the screen; a need is lines or the whole, never a proxy or a simplified surface", () => {
  const ranks = settings.ladder;
  const seen = 1500;
  assert.ok(rankOf(0, { need: true }, ranks) > rankOf(seen, { selected: true }, ranks), "need over selected");
  assert.ok(rankOf(0, { selected: true }, ranks) > rankOf(seen, {}, ranks), "selected over any size seen");
  assert.ok(rankOf(0, { selected: true }, ranks) > 0, "a selected body out of the view is still worth something");
  const lv = levelsNeeding(part(6396, 4800), settings.ladder);
  assert.deepEqual(lv.map((l) => l.form), ["lines", "full"]);
  assert.equal(lv[0]!.cost, 4800 * settings.ladder.lineCost, "plain lines cost a triangle each");
  assert.ok(lv[0]!.cost < lv[1]!.cost);
  assert.deepEqual(levelsFor(part(6396, 4800), true).map((l) => l.form), ["lines", "full"]);
  // governed: a body that is needed is kept at lines when the budget cannot give it more, ahead of a bigger body that is not
  const t = govern([cand("a", rankOf(5, { need: true }, ranks), 4800, 44796), cand("b", rankOf(3000, {}, ranks), 12, 640, 44796)], 5500);
  assert.equal(t.get("a"), 0, "the needed one is at lines (the cheapest it may be)");
  assert.equal(t.get("b"), 1, "the other takes what is left");
});

test("[R10] the bodies of one answer are governed one by one: each with its own triangles, outline segments and place, under a key of the step and the body's name", () => {
  const faces = [
    { id: "f1", ref: {}, start: 0, count: 6, body: "A" },
    { id: "f2", ref: {}, start: 6, count: 3, body: "B" },
  ];
  const m = {
    id: "e1",
    positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 10, 10, 10, 11, 10, 10, 10, 11, 10]),
    normals: new Float32Array(18),
    indices: Uint32Array.from([0, 1, 2, 0, 2, 1, 3, 4, 5]),
    edges: new Float32Array(24),
    faces,
    edgeParts: [{ body: "A", from: 0, to: 3 }, { body: "B", from: 3, to: 4 }],
  } as never;
  const it = itemsOf(m);
  assert.deepEqual(it.map((i) => i.key), [bodyKey("e1", "A"), bodyKey("e1", "B")]);
  assert.deepEqual(it.map((i) => [i.tris, i.segs]), [[2, 3], [1, 1]]);
  assert.deepEqual(it[1]!.bounds, { lo: [10, 10, 10], hi: [11, 11, 10] }, "the place of its own points only");
  assert.equal(itemsOf(m), it, "made once for an answer");
  const one = itemsOf({ ...(m as object), id: "e2", faces: faces.map((f) => ({ ...f, body: null })) } as never);
  assert.deepEqual(one.map((i) => i.key), [bodyKey("e2", null)], "an answer with one body or none is one thing");
});

test("[R11] while a step is making, \"Making…\" says only that, until the step has taken a few seconds, then which step of how many and for how long", () => {
  const after = settings.ladder.progressAfterMs;
  assert.equal(makingText(null, 5000, 3), "Making…");
  assert.equal(makingText({ index: 1, of: 3, since: 1000 }, 1000 + after - 1, 3), "Making…", "quick steps never say it");
  assert.equal(makingText({ index: 1, of: 3, since: 1000 }, 1000 + 4400, 3), "Making… step 2 of 3 · 4 s");
  assert.equal(makingText({ index: -1, of: 0, since: 0 }, 9000, 3), "Making… 9 s", "a step the page does not know keeps only the time");
});

test("[R7] a table for 20 000 bodies takes well under a second", () => {
  const cs = Array.from({ length: 20000 }, (_, i) => cand(`b${i}`, (i * 7919) % 1000, 50, 500));
  const t0 = performance.now();
  const t = govern(cs, 3_000_000);
  const ms = performance.now() - t0;
  assert.ok(ms < 1000, `${ms} ms`);
  assert.ok(total(t, cs) <= 3_000_000);
});

const CEIL = { min: 1000, max: 100000, window: 10, slowMs: 24, fastMs: 18, cut: 0.5, creep: 1.1, stallMs: 250 };
test("[R19] The ceiling is cut when the pictures of the worked view are slow, creeps up only when they are quick and something is drawn lower for it, and is kept inside its limits", () => {
  const c = createCeiling(20000, CEIL);
  for (let i = 0; i < 9; i++) c.frame(40, true);
  assert.equal(c.value(), 20000, "nothing is decided before the window is full");
  c.frame(40, true);
  assert.equal(c.value(), 10000, "slow: cut");
  for (let i = 0; i < 10; i++) c.frame(10, false);
  assert.equal(c.value(), 10000, "quick but nothing is drawn lower for the ceiling: no reason to raise it");
  for (let i = 0; i < 10; i++) c.frame(10, true);
  assert.equal(c.value(), 11000, "quick and limited: creeps up");
  for (let i = 0; i < 10; i++) c.frame(20, true);
  assert.equal(c.value(), 11000, "between fast and slow: left as it is");
  for (let k = 0; k < 20; k++) for (let i = 0; i < 10; i++) c.frame(50, true);
  assert.equal(c.value(), 1000, "never under its least");
  const d = createCeiling(90000, CEIL);
  for (let k = 0; k < 20; k++) for (let i = 0; i < 10; i++) d.frame(5, true);
  assert.equal(d.value(), 100000, "never over its most");
});

test("[R19] A stop (a gap longer than the stall time, or no time) is not a slow picture, and set() begins the count again", () => {
  const c = createCeiling(20000, CEIL);
  for (let i = 0; i < 30; i++) c.frame(2000, true);
  for (let i = 0; i < 30; i++) c.frame(0, true);
  assert.equal(c.value(), 20000);
  for (let i = 0; i < 9; i++) c.frame(40, true);
  c.set(5000);
  c.frame(40, true);
  assert.equal(c.value(), 5000, "the nine before were dropped");
});
