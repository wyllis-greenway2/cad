// A round wall pulled follows the body (`in_2942`, `dec_surfaces_by_geometry` point 4): the faces the wall ends on are carried on as surfaces to the wall's new place. The owner's file: a cylinder turned
// 29.5 degrees with an upright hole cut in it; the hole's wall pulled in by 3.04 mm made a straight pipe from the wall's lowest point to its highest, standing out of the slanted top, where the body should
// be what a cut of the smaller circle leaves. The plain ring between the wall's two ends is exact only between flat ends square to the axis, and stays what is made there.
// Written to be run in a testing session; not run when written (`in_1773`).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import type { KernelGraph } from "../src/compiler/kernel/adapter.ts";
import { openSession } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";

await kernel.init();

/** mm3 between a pulled wall and the same model made with the new radius in the first place: two ways of building one body agree to the kernel's noise, which where a round surface meets a round one is the fit of a curve that is no circle (seen on the owner's file: 0.001 pulled in, 0.021 pulled out, of 22 497 and 14 538; on a tube and a bar: up to 0.05 of 26 000). What is guarded against is 14 to 1 267 mm3. */
const RECUT_NOISE = 0.2;
/** mm3 between the kernel and a volume worked out by hand for the wedge (seen: under 1e-5 of 30 000) */
const HAND_NOISE = 1e-3;
/** mm a box may differ by between two builds of one body */
const BOX_NOISE = 1e-3;

// ---- the owner's file ----
const fixture = JSON.parse(readFileSync(new URL("./fixtures/wall-pull-pipe-in_2942.cad.json", import.meta.url), "utf8")) as { format: string; version: number; base: unknown; commands: Command[]; cursor: number };
const open = (commands: Command[]): Session => (openSession(kernel, JSON.stringify({ ...fixture, commands, cursor: commands.length })) as unknown as { value: Session }).value;
const HOLE = 11.01; // (the cut circle `d/e_007.k`, as the file has it: 11.009999999999998 in the sketch, 11.01 in the figures the unlinked cut keeps)
const before = (): Command[] => fixture.commands.slice(0, -1);
/** the file with its last step, the pull of the hole's wall, at another distance */
const pulled = (depth: number): Command[] => { const last = fixture.commands.at(-1) as Extract<Command, { type: "addStep" }>; return [...before(), { ...last, step: { ...last.step, params: { ...last.step.params, depth } } }]; };
/** the file without the pull and with the cut circle at another radius, in the sketch and in the figures the cut keeps */
const CUT_CIRCLE = "d/e_007.k", CUT_STEP = "s_010";
type Loose = Record<string, unknown>;
const recut = (radius: number): Command[] => {
  // (the two places are found by what they are, the drawn circle by its name and the cut's kept figure by the step and the side it is of, not by the look of the number)
  const commands = JSON.parse(JSON.stringify(before())) as Loose[];
  let drawn = 0, kept = 0;
  const visit = (c: Loose): void => {
    for (const inner of (c.commands as Loose[] | undefined) ?? []) visit(inner);
    const part = c.part as Loose | undefined;
    if (c.type === "addPart" && part?.ref === CUT_CIRCLE && part.kind === "circle") { part.radius = radius; drawn++; }
    const params = c.params as Loose | undefined;
    if (c.type === "setStepParams" && c.id === CUT_STEP && typeof params?.frozen === "string") {
      const frozen = JSON.parse(params.frozen) as { ops: Loose[] };
      for (const op of frozen.ops) if (op.shape === "circle" && (op.sides as string[] | undefined)?.includes(CUT_CIRCLE)) { assert.equal(op.radius, HOLE, "the figure the cut keeps is the circle at the radius this test knows"); op.radius = radius; kept++; }
      params.frozen = JSON.stringify(frozen);
    }
  };
  commands.forEach(visit);
  assert.deepEqual([drawn, kept], [1, 1], "the fixture has the cut circle once in the sketch and once in the figures the cut keeps");
  return commands as unknown as Command[];
};
const vol = (s: Session): number => s.outcome.kernel!.volume!;
const box = (s: Session): number[] => [...s.outcome.kernel!.bbox!.min, ...s.outcome.kernel!.bbox!.max];

test("the owner's file: the hole's wall pulled in is the same hole made smaller, not a pipe (`in_2942`)", () => {
  const was = open(before()), now = open(fixture.commands), same = open(recut(HOLE - 3.04));
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(same.outcome.errors, {}, "the model cut at 7.97 is made");
  assert.equal(now.outcome.notes?.["s_013"], undefined, "every face the wall ends on was carried on: nothing is said");
  assert.ok(Math.abs(vol(now) - vol(same)) < RECUT_NOISE, `the body is what a cut of the smaller circle leaves: ${vol(now)} against ${vol(same)} (the pipe was 23764.29)`);
  // (the volume above is what tells the pipe: it stood out of the slanted top but under the body's own highest point, so the box was the same with it. The box is held to the cut's all the same.)
  const [a, b, c] = [box(was), box(now), box(same)];
  for (let i = 0; i < 6; i++) assert.ok(Math.abs(b[i]! - c[i]!) < BOX_NOISE && Math.abs(b[i]! - a[i]!) < BOX_NOISE, `the same box as the cut's, and as before the pull: ${b} against ${c} and ${a}`);
});

test("the owner's file: the wall pulled out is the hole made larger, with no lip left under the slanted top (`in_2942`)", () => {
  const now = open(pulled(-3)), same = open(recut(HOLE + 3));
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(same.outcome.errors, {}, "the model cut at 14.01 is made");
  assert.equal(now.outcome.notes?.["s_013"], undefined, "nothing is said");
  assert.ok(Math.abs(vol(now) - vol(same)) < RECUT_NOISE, `${vol(now)} against ${vol(same)}`);
  const [a, b] = [box(same), box(now)];
  for (let i = 0; i < 6; i++) assert.ok(Math.abs(a[i]! - b[i]!) < BOX_NOISE, `the same box as the cut (a lip left the top at 28.994, the cut has it at 28.906): ${b} against ${a}`);
});

// ---- a wedge: 40 by 40, its top slanting from 10 at x = 0 to 30 at x = 40, so a hole or a post about the upright line through its middle is 20 high on average ----
type Op = Record<string, unknown>;
type Answer = { volume: number; bbox: { min: number[]; max: number[] }; ops: { id: string; error: string | null; note?: string }[]; faces: { type?: string; axis: number; center: number[]; radius: number; lo: number; hi: number; convex: boolean }[] };
const evaluate = (ops: Op[]): Answer => kernel.evaluate({ params: {}, ops } as unknown as KernelGraph) as unknown as Answer;
const failed = (r: Answer): string => r.ops.filter((o) => o.error).map((o) => `${o.id}: ${o.error}`).join("; ");
const noteOf = (r: Answer): string | undefined => r.ops.at(-1)!.note;
const outline = (id: string, points: number[][]): Op => ({ id, type: "sketch", plane: "XZ", origin: 0, shape: "polygon", points, at: [0, 0] });
const circle = (id: string, x: number, y: number, radius: number, origin = 0): Op => ({ id, type: "sketch", plane: "XY", origin, shape: "circle", radius, at: [x, y] });
const WEDGE = 32000, MEAN = 20, DEEP = 40;
const wedge: Op[] = [outline("s_w", [[0, 0], [40, 0], [40, 30], [0, 10]]), { id: "x_w", type: "extrude", profile: "s_w", distance: DEEP, mode: "add" }];
const middleY = (() => { const r = evaluate(wedge); return (r.bbox.min[1]! + r.bbox.max[1]!) / 2; })(); // (the outline is drawn out along Y, one way or the other: the hole is put in the middle of it)
const holed = (radius: number, from = 0): Op[] => [...wedge, circle("s_h", 20, middleY, radius, from), { id: "x_h", type: "extrude", profile: "s_h", distance: 100, mode: "cut", target: "x_w" }];
const posted = (radius: number): Op[] => [...wedge, circle("s_p", 20, middleY, radius), { id: "x_p", type: "extrude", profile: "s_p", distance: 40, mode: "add", target: "x_w" }];
/** the round wall of that radius, as the answer lists it */
const wallOf = (r: Answer, radius: number, axis?: number): Op => { const c = r.faces.find((f) => f.type === "cyl" && Math.abs(f.radius - radius) < 1e-3 && (axis === undefined || f.axis === axis))!; return { axis: c.axis, center: c.center, radius: c.radius, lo: c.lo, hi: c.hi, convex: c.convex }; };
const pull = (ops: Op[], radius: number, delta: number): Answer => evaluate([...ops, { id: "p", type: "cylRadius", target: ops.at(-1)!.id, ref: wallOf(evaluate(ops), radius), delta }]);

test("a hole through a slanted top, its wall pulled in and out: the hole at the new radius, the top carried on to it (`in_2942`)", () => {
  for (const delta of [2, 5, -3, -10]) {
    const r = pull(holed(6), 6, delta);
    assert.equal(failed(r), "", `${delta}: made`);
    assert.equal(noteOf(r), undefined, `${delta}: nothing is said`);
    const want = WEDGE - Math.PI * (6 - delta) ** 2 * MEAN;
    assert.ok(Math.abs(r.volume - want) < HAND_NOISE, `${delta}: ${r.volume} against ${want} (a plain ring from the wall's lowest point to its highest is 17 to 440 mm3 off)`);
    assert.ok(r.bbox.max[2]! <= 30 + BOX_NOISE, `${delta}: nothing stands out of the top`);
  }
});

test("a blind hole under a slanted top: its floor stays, its mouth follows the top (`in_2942`)", () => {
  for (const delta of [2, -3]) {
    const r = pull(holed(6, 5), 6, delta);
    assert.equal(failed(r), "", `${delta}: made`);
    assert.equal(noteOf(r), undefined, `${delta}: nothing is said (the floor and the top were both carried on)`);
    const want = WEDGE - Math.PI * (6 - delta) ** 2 * (MEAN - 5);
    assert.ok(Math.abs(r.volume - want) < HAND_NOISE, `${delta}: ${r.volume} against ${want}`);
  }
});

test("a post on a slanted face, grown and shrunk: it stands on the face all the way round, no gap under it and no shelf left (`in_2942`)", () => {
  for (const delta of [2, 6, -2, -4]) {
    const r = pull(posted(5), 5, delta);
    assert.equal(failed(r), "", `${delta}: made`);
    assert.equal(noteOf(r), undefined, `${delta}: nothing is said`);
    const want = WEDGE + Math.PI * (5 + delta) ** 2 * (40 - MEAN);
    assert.ok(Math.abs(r.volume - want) < HAND_NOISE, `${delta}: ${r.volume} against ${want}`);
    assert.ok(r.bbox.max[2]! <= 40 + BOX_NOISE && r.bbox.min[2]! >= -BOX_NOISE, `${delta}: the post is no taller`);
  }
});

test("a hole across a step: each side of the step is carried on to the wall, the lower side gets no half pipe (`in_2942`)", () => {
  const stepped: Op[] = [outline("s_w", [[0, 0], [40, 0], [40, 10], [20, 10], [20, 20], [0, 20]]), { id: "x_w", type: "extrude", profile: "s_w", distance: DEEP, mode: "add" }, circle("s_h", 20, middleY, 6), { id: "x_h", type: "extrude", profile: "s_h", distance: 100, mode: "cut", target: "x_w" }];
  for (const delta of [2, -3]) {
    const r = pull(stepped, 6, delta);
    assert.equal(failed(r), "", `${delta}: made`);
    assert.equal(noteOf(r), undefined, `${delta}: nothing is said (both sides of the step were carried on)`);
    const want = 24000 - Math.PI * (6 - delta) ** 2 * 15; // (half the hole is 10 deep, half 20)
    assert.ok(Math.abs(r.volume - want) < HAND_NOISE, `${delta}: ${r.volume} against ${want}`);
  }
});

test("an upright hole in a block and a post on it: the plain ring, as before (flat ends square to the axis)", () => {
  const block: Op[] = [{ id: "s_b", type: "sketch", plane: "XY", origin: 0, shape: "rect", w: 40, d: 30, at: [0, 0] }, { id: "x_b", type: "extrude", profile: "s_b", distance: 20, mode: "add" }];
  const b = evaluate(block).bbox, at = [(b.min[0]! + b.max[0]!) / 2, (b.min[1]! + b.max[1]!) / 2];
  const hole: Op[] = [...block, circle("s_h", at[0]!, at[1]!, 6), { id: "x_h", type: "extrude", profile: "s_h", distance: 100, mode: "cut", target: "x_b" }];
  const post: Op[] = [...block, circle("s_p", at[0]!, at[1]!, 5, 20), { id: "x_p", type: "extrude", profile: "s_p", distance: 10, mode: "add", target: "x_b" }];
  // (seen before and after the change, to the last digit: 22994.690350851266 and 18910.619901184535 for the hole, 25539.380400259 and 24125.663706143594 for the post)
  for (const [ops, radius, delta, want] of [[hole, 6, 2, 24000 - Math.PI * 16 * 20], [hole, 6, -3, 24000 - Math.PI * 81 * 20], [post, 5, 2, 24000 + Math.PI * 49 * 10], [post, 5, -3, 24000 + Math.PI * 4 * 10]] as [Op[], number, number, number][]) {
    const r = pull(ops, radius, delta);
    assert.equal(failed(r), "", "made");
    assert.equal(noteOf(r), undefined, "nothing is said");
    assert.ok(Math.abs(r.volume - want) < 1e-6, `${r.volume} against ${want}`); // (a plain ring between flat ends is exact: the kernel's own rounding only)
  }
});

test("the same hole with the body turned: a wall about a tilted axis is carried on to the slanted top in the turned frame (`in_2942`, `inAxisFrame`)", () => {
  const angle = 25, rad = (angle * Math.PI) / 180, pivot = [20, middleY, 15];
  const turn = (p: number[]): number[] => [p[0]!, p[1]! * Math.cos(rad) - p[2]! * Math.sin(rad), p[1]! * Math.sin(rad) + p[2]! * Math.cos(rad)];
  const turned: Op[] = [...holed(6), { id: "t", type: "transform", target: "x_h", mode: "rotate", axis: 0, value: angle, pivot }];
  const dir = turn([0, 0, 1]);
  const center = turn([0, 0, -15]).map((v, i) => v + pivot[i]!); // (the foot of the hole's axis, turned with the body about the pivot)
  const along = pivot[0]! * dir[0]! + pivot[1]! * dir[1]! + pivot[2]! * dir[2]! - pivot[2]!; // (the wall's ends are told along the axis from the origin: 0 and 23 before the turn)
  for (const delta of [2, -3]) {
    const r = evaluate([...turned, { id: "p", type: "cylRadius", target: "t", ref: { axis: 2, center, radius: 6, lo: along, hi: 23 + along, dir, convex: false }, delta }]);
    assert.equal(failed(r), "", `${delta}: made`);
    assert.equal(noteOf(r), undefined, `${delta}: nothing is said`);
    const want = WEDGE - Math.PI * (6 - delta) ** 2 * MEAN;
    assert.ok(Math.abs(r.volume - want) < HAND_NOISE, `${delta}: ${r.volume} against ${want}`);
  }
});

test("two bodies: the wall of the one that has it is carried on, the other is left as it is (`in_2942`)", () => {
  const far: Op[] = [{ id: "s_o", type: "sketch", plane: "XY", origin: 0, shape: "rect", w: 10, d: 10, at: [100, 100] }, { id: "x_o", type: "extrude", profile: "s_o", distance: 10, mode: "add", target: "x_h" }];
  const ref = wallOf(evaluate(holed(6)), 6);
  for (const delta of [2, -3]) {
    const r = evaluate([...holed(6), ...far, { id: "p", type: "cylRadius", target: "x_o", ref, delta }]);
    assert.equal(failed(r), "", `${delta}: made`);
    assert.equal(noteOf(r), undefined, `${delta}: nothing is said`);
    const want = 1000 + WEDGE - Math.PI * (6 - delta) ** 2 * MEAN;
    assert.ok(Math.abs(r.volume - want) < HAND_NOISE, `${delta}: ${r.volume} against ${want}`);
  }
});

test("a mouth that cannot be carried on (rounded: the round runs on from the wall with no corner) is not passed over in silence: the plain ring, and the step says so (`in_2942`)", () => {
  const plain = evaluate(holed(6)) as Answer & { edges: { a: number[]; b: number[]; mid: number[] }[] };
  const mouth = plain.edges.filter((e) => e.mid[2]! > 12 && Math.abs(Math.hypot(e.mid[0]! - 20, e.mid[1]! - middleY) - 6) < 1e-3 && Math.hypot(e.a[0]! - e.b[0]!, e.a[1]! - e.b[1]!, e.a[2]! - e.b[2]!) < 30);
  assert.equal(mouth.length, 2, "the two halves of the hole's mouth in the slanted top");
  const rounded: Op[] = [...holed(6), { id: "f", type: "edgeMod", target: "x_h", ref: mouth.map((e) => ({ a: e.a, b: e.b, mid: e.mid })), mode: "fillet", value: 1 }];
  const r = pull(rounded, 6, 2);
  assert.equal(failed(r), "", "made");
  assert.match(noteOf(r) ?? "", /could not be carried on/, "the step says the wall was moved between its own ends only");
});

// ---- round and coned faces next to the wall, and faces along it (after review of the first mend, `in_2942`) ----
// Each is held to the same model made with the new radius in the first place (a hole cut, or a post added, of that size): the pulled wall is to be that body.
const across = (id: string, y: number, z: number, radius: number, from: number): Op => ({ id, type: "sketch", plane: "YZ", origin: from, shape: "circle", radius, at: [y, z] });
const rect = (id: string, x: number, y: number, w: number, d: number, from = 0): Op => ({ id, type: "sketch", plane: "XY", origin: from, shape: "rect", w, d, at: [x, y] });
type Wall = { axis: number; center: number[]; radius: number; lo: number; hi: number; convex: boolean };
/** the wall of `make(radius)` pulled by each of `deltas`, against `make` at the radius that pull comes to (`grows`: 1 for a post, -1 for a hole) */
const againstRemade = (make: (radius: number) => Op[], radius: number, deltas: number[], grows: 1 | -1, noise: number, ref?: Wall): void => {
  const ops = make(radius);
  for (const delta of deltas) {
    const r = evaluate([...ops, { id: "p", type: "cylRadius", target: ops.at(-1)!.id, ref: ref ?? wallOf(evaluate(ops), radius, 2), delta }]); // (the upright wall of that radius: a crossing hole may be of the same size)
    const same = evaluate(make(radius + grows * delta));
    assert.equal(failed(r), "", `${delta}: made`);
    assert.equal(failed(same), "", `${delta}: the same model at the new radius is made`);
    assert.equal(noteOf(r), undefined, `${delta}: nothing is said`);
    assert.ok(Math.abs(r.volume - same.volume) < noise, `${delta}: ${r.volume} against ${same.volume}`);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(r.bbox.min[i]! - same.bbox.min[i]!) < BOX_NOISE && Math.abs(r.bbox.max[i]! - same.bbox.max[i]!) < BOX_NOISE, `${delta}: the same box`);
  }
};
const bar: Op[] = [across("s_bar", 0, 0, 15, -30), { id: "x_bar", type: "extrude", profile: "s_bar", distance: 60, mode: "add" }];
const tube: Op[] = [...bar, across("s_bore", 0, 0, 9, -50), { id: "x_bore", type: "extrude", profile: "s_bore", distance: 100, mode: "cut", target: "x_bar" }];
const block: Op[] = [rect("s_b", 0, 0, 40, 30), { id: "x_b", type: "extrude", profile: "s_b", distance: 20, mode: "add" }];
const crossed = (cross: number) => (radius: number): Op[] => [...block, across("s_x", 0, 10, cross, -50), { id: "x_x", type: "extrude", profile: "s_x", distance: 100, mode: "cut", target: "x_b" }, circle("s_h", 0, 0, radius, -50), { id: "x_h", type: "extrude", profile: "s_h", distance: 100, mode: "cut", target: "x_x" }];

test("a hole through one wall of a tube: only that wall's hole changes, the wall opposite is not cut through (`in_2942`, review)", () => {
  // (the outside of the bore, carried on without end, also leaves a piece of the ring in the wall opposite: kept, it cut a loose disc out of that wall, 312 and 803 mm3 too much)
  againstRemade((radius) => [...tube, circle("s_h", 0, 0, radius), { id: "x_h", type: "extrude", profile: "s_h", distance: 100, mode: "cut", target: "x_bore" }], 3, [-2, -4, 1], -1, RECUT_NOISE);
});

test("a post on a round bar, grown and shrunk: it stands on the bar all the way round, and nothing is said (`in_2942`, review)", () => {
  // (the bar's inside taken off the ring leaves a second piece under the bar, running to the ring's far end: that was read as an end no face closes, and the plain ring hung over the bar with a gap under it, 20 and 165 mm3 short)
  againstRemade((radius) => [...bar, circle("s_p", 0, 0, radius), { id: "x_p", type: "extrude", profile: "s_p", distance: 25, mode: "add", target: "x_bar" }], 4, [3, 6, -2], 1, RECUT_NOISE);
});

test("a smaller hole crossing the wall is carried on through the wall at its new place (`in_2942`, review)", () => {
  againstRemade(crossed(2), 5, [1, 2.5, -2], -1, RECUT_NOISE);
});

test("a crossing hole of the wall's own size leaves it as two faces that meet at two points: both are the wall, top and bottom close it, nothing is said (`in_2942`, review)", () => {
  againstRemade(crossed(5), 5, [1, -1], -1, RECUT_NOISE);
});

test("the upper of those two faces alone: no face ends it below all the way round, so it stops where it did, cut off square, and the step says so (`in_2942`, review)", () => {
  const ops = crossed(5)(5), was = evaluate(ops);
  for (const delta of [1, -1]) {
    const r = evaluate([...ops, { id: "p", type: "cylRadius", target: "x_h", ref: { axis: 2, center: [0, 0, 0], radius: 5, lo: 10, hi: 20, convex: false }, delta }]);
    assert.equal(failed(r), "", `${delta}: made`);
    assert.match(noteOf(r) ?? "", /no face that ends it all the way round/, `${delta}: the step says the end was cut off square`);
    assert.doesNotMatch(noteOf(r) ?? "", /could not be carried on/, `${delta}: the other end was carried on`);
    const both = evaluate(crossed(5)(5 - delta)); // (the block is the same above and below the crossing hole: the upper half alone changes the body by half of what both halves do)
    assert.ok(Math.abs(r.volume - (was.volume + both.volume) / 2) < RECUT_NOISE, `${delta}: ${r.volume} against half-way between ${was.volume} and ${both.volume}`);
  }
});

test("a slot let into the wall part of the way, under a slanted top: the slot is carried on to the new wall on its own side only, not across the bore (`in_2942`, review)", () => {
  // (the slot's sides and end, carried on without end, also pass the far side of the bore: taken off there too, a slot was let into the wall opposite, 38 to 123 mm3 off)
  againstRemade((radius) => [...wedge, circle("s_h", 20, middleY, radius, -50), { id: "x_h", type: "extrude", profile: "s_h", distance: 200, mode: "cut", target: "x_w" }, rect("s_k", 24.5, middleY, 9, 4, 8), { id: "x_k", type: "extrude", profile: "s_k", distance: 200, mode: "cut", target: "x_h" }], 6, [-1.5, 1, 3], -1, RECUT_NOISE);
});

test("a keyway through the whole of a bore under a slanted top: its two sides, which meet nowhere, are the two sides of one slot (`in_2942`, review)", () => {
  // (each side alone keeps only its own side of the ring and both together nothing: the plain ring was made, with a note. The wall is an arc here, which the page pulls another way: the wall is told to the kernel by hand.)
  const make = (radius: number): Op[] => [...wedge, circle("s_h", 20, middleY, radius, -50), { id: "x_h", type: "extrude", profile: "s_h", distance: 200, mode: "cut", target: "x_w" }, rect("s_k", 24.5, middleY, 9, 4, -50), { id: "x_k", type: "extrude", profile: "s_k", distance: 200, mode: "cut", target: "x_h" }];
  againstRemade(make, 6, [-1.5, 1, 3], -1, HAND_NOISE, { axis: 2, center: [20, middleY, 0], radius: 6, lo: 0, hi: 23, convex: false });
});

test("a post with two flats, back to back, on a slanted face: each flat is carried on, and they are not taken for a slot (`in_2942`, review)", () => {
  againstRemade((radius) => [...wedge, circle("s_p", 20, middleY, radius), { id: "x_p", type: "extrude", profile: "s_p", distance: 40, mode: "add", target: "x_w" }, rect("s_f1", 20, middleY + 9, 30, 10, 31), { id: "x_f1", type: "extrude", profile: "s_f1", distance: 100, mode: "cut", target: "x_p" }, rect("s_f2", 20, middleY - 9, 30, 10, 31), { id: "x_f2", type: "extrude", profile: "s_f2", distance: 100, mode: "cut", target: "x_f1" }], 5, [2, -0.5], 1, HAND_NOISE);
});

test("an upright hole with a chamfered mouth: the chamfer's cone is carried on, down to a smaller hole and away when the hole is wider than it (`in_2942`, review)", () => {
  const hole: Op[] = [...block, circle("s_h", 0, 0, 6), { id: "x_h", type: "extrude", profile: "s_h", distance: 100, mode: "cut", target: "x_b" }];
  const plain = evaluate(hole) as Answer & { edges: { a: number[]; b: number[]; mid: number[] }[] };
  const mouth = plain.edges.filter((e) => Math.abs(e.mid[2]! - 20) < 1e-6 && Math.abs(Math.hypot(e.mid[0]!, e.mid[1]!) - 6) < 1e-3);
  assert.ok(mouth.length >= 1, "the hole's mouth in the top");
  const sunk: Op[] = [...hole, { id: "f", type: "edgeMod", target: "x_h", ref: mouth.map((e) => ({ a: e.a, b: e.b, mid: e.mid })), mode: "chamfer", value: 1 }];
  // what the hole and its countersink take out of the block: the hole, and where it is narrower than the cone's mouth (7), the cone's frustum from 7 down to the hole less the hole's own part of that height
  const taken = (r: number): number => (r < 7 ? Math.PI * (r * r * 20 + ((7 - r) / 3) * (49 + 7 * r + r * r) - r * r * (7 - r)) : Math.PI * r * r * 20);
  for (const delta of [2, 5.5, -0.5, -3]) {
    const r = pull(sunk, 6, delta);
    assert.equal(failed(r), "", `${delta}: made`);
    assert.equal(noteOf(r), undefined, `${delta}: nothing is said`);
    assert.ok(Math.abs(r.volume - (24000 - taken(6 - delta))) < HAND_NOISE, `${delta}: ${r.volume} against ${24000 - taken(6 - delta)}`);
  }
});

test("a wall with a rounded end and a slanted one: the slanted end is not carried on (the wall moves with its round), and the step says so; an upright one says nothing (`in_2942`, review)", () => {
  const rimOf = (ops: Op[], x: number, y: number, z: number): { a: number[]; b: number[]; mid: number[] }[] => (evaluate(ops) as Answer & { edges: { a: number[]; b: number[]; mid: number[] }[] }).edges.filter((e) => Math.abs(e.mid[2]! - z) < 1e-6 && Math.abs(Math.hypot(e.mid[0]! - x, e.mid[1]! - y) - 5) < 1e-3).map((e) => ({ a: e.a, b: e.b, mid: e.mid }));
  const slanted: Op[] = [...posted(5), { id: "f", type: "edgeMod", target: "x_p", ref: rimOf(posted(5), 20, middleY, 40), mode: "fillet", value: 1 }];
  for (const delta of [2, -1, -4.5]) { // (at -4.5 the round no longer fits: the step says that too)
    const r = pull(slanted, 5, delta);
    assert.equal(failed(r), "", `${delta}: made`);
    assert.match(noteOf(r) ?? "", /an end of this wall is rounded the other faces it ends on were not carried on/, `${delta}: the step says the slanted end was not carried on`);
  }
  const post: Op[] = [...block, circle("s_p", 0, 0, 5, 20), { id: "x_p", type: "extrude", profile: "s_p", distance: 10, mode: "add", target: "x_b" }];
  const upright: Op[] = [...post, { id: "f", type: "edgeMod", target: "x_p", ref: rimOf(post, 0, 0, 30), mode: "fillet", value: 1 }];
  for (const delta of [2, -1]) assert.equal(noteOf(pull(upright, 5, delta)), undefined, `${delta}: a rounded post on a flat block: nothing is said`);
});

// ---- widened until it reaches a taller part (`in_3488`, 5): a slope from 10 at x = 0 to 20 at x = 30, then a block 40 high ----
const stepped: Op[] = [outline("s_w", [[0, 0], [50, 0], [50, 40], [30, 40], [30, 20], [0, 10]]), { id: "x_w", type: "extrude", profile: "s_w", distance: DEEP, mode: "add" }];
const drilled = (ops: Op[], radius: number, from: number, deep: number): Op[] => [...ops, circle("s_h", 20, middleY, radius, from), { id: "x_h", type: "extrude", profile: "s_h", distance: deep, mode: "cut", target: "x_w" }];
const widen = (ops: Op[], radius: number, delta: number, past: boolean): Answer => evaluate([...ops, { id: "p", type: "cylRadius", ...(past ? { past: true } : {}), target: ops.at(-1)!.id, ref: wallOf(evaluate(ops), radius), delta }]);

test("a hole on a slope widened into a taller block beside it cuts through the block, as a hole drawn that size does (`in_3488`)", () => {
  for (const from of [0, 5]) {
    const same = evaluate(drilled(stepped, 12, from, 100)), now = widen(drilled(stepped, 6, from, 100), 6, -6, true);
    assert.equal(failed(now), "", `from ${from}: made`);
    assert.equal(noteOf(now), undefined, `from ${from}: nothing is said`);
    assert.ok(Math.abs(now.volume - same.volume) < RECUT_NOISE, `from ${from}: ${now.volume} against ${same.volume}`);
    const before = widen(drilled(stepped, 6, from, 100), 6, -6, false); // (a step saved without the mark is made as it was: the block is left over the hole)
    assert.ok(before.volume - same.volume > 1, `from ${from}: ${before.volume} against ${same.volume}`);
  }
});

test("a widened hole that does not reach the taller block is the same with and without the mark, and a part across air is not drilled (`in_3488`)", () => {
  const ops = drilled(stepped, 6, 0, 100);
  assert.equal(widen(ops, 6, -2, true).volume, widen(ops, 6, -2, false).volume);
  // a second arm above the slope, joined to the block at the side; the hole stops short of it
  const arms: Op[] = [outline("s_w", [[0, 0], [50, 0], [50, 50], [0, 50], [0, 40], [30, 40], [30, 20], [0, 10]]), { id: "x_w", type: "extrude", profile: "s_w", distance: DEEP, mode: "add" }];
  const short = drilled(arms, 6, 0, 25);
  const now = widen(short, 6, -3, true);
  assert.equal(failed(now), "", "made");
  assert.ok(Math.abs(now.volume - evaluate(drilled(arms, 9, 0, 25)).volume) < RECUT_NOISE, "the upper arm is whole");
});

test("a hole that stops short of a part above it is not run on into that part when it is widened to the side (`in_3488`)", () => {
  // the two arms again, the hole just through the lower one (no floor), widened until it clips the web that joins them
  const arms: Op[] = [outline("s_w", [[0, 0], [50, 0], [50, 50], [0, 50], [0, 40], [30, 40], [30, 20], [0, 10]]), { id: "x_w", type: "extrude", profile: "s_w", distance: DEEP, mode: "add" }];
  const low = drilled(arms, 6, 0, 22);
  const now = widen(low, 6, -6, true);
  assert.equal(failed(now), "", "made");
  assert.equal(now.volume, widen(low, 6, -6, false).volume, "the upper arm is not drilled (it was, 3700 mm3 of it)");
});

test("the owner's file with the mark: a saved step that carries it is built from the graph, and where no taller part is reached the body is the same (`in_3488`)", () => {
  const last = fixture.commands.at(-1) as Extract<Command, { type: "addStep" }>;
  for (const depth of [3.04, -3]) {
    const marked = open([...before(), { ...last, step: { ...last.step, params: { ...last.step.params, depth, past: 1 } } }]);
    assert.deepEqual(marked.outcome.errors, {}, `${depth}: made`);
    assert.ok(Math.abs(vol(marked) - vol(open(pulled(depth)))) < RECUT_NOISE, `${depth}: ${vol(marked)}`);
  }
});
