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

/** mm3 between a pulled wall and the same model cut at the new radius: two ways of building one body agree to the kernel's noise (seen: 0.001 pulled in, 0.004 pulled out, of 22 497 and 14 538), far under the 1 267 mm3 of the pipe */
const RECUT_NOISE = 0.05;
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
const recut = (radius: number): Command[] => {
  const text = JSON.stringify(before());
  assert.ok(text.includes("11.009999999999998") && text.includes(`\\"radius\\":${HOLE}`), "the fixture has the cut circle where this test changes it");
  return JSON.parse(text.replaceAll("11.009999999999998", String(radius)).replaceAll(`\\"radius\\":${HOLE}`, `\\"radius\\":${radius}`)) as Command[];
};
const vol = (s: Session): number => s.outcome.kernel!.volume!;
const box = (s: Session): number[] => [...s.outcome.kernel!.bbox!.min, ...s.outcome.kernel!.bbox!.max];

test("the owner's file: the hole's wall pulled in is the same hole made smaller, not a pipe (`in_2942`)", () => {
  const was = open(before()), now = open(fixture.commands), same = open(recut(HOLE - 3.04));
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(same.outcome.errors, {}, "the model cut at 7.97 is made");
  assert.equal(now.outcome.notes?.["s_013"], undefined, "every face the wall ends on was carried on: nothing is said");
  assert.ok(Math.abs(vol(now) - vol(same)) < RECUT_NOISE, `the body is what a cut of the smaller circle leaves: ${vol(now)} against ${vol(same)} (the pipe was 23764.29)`);
  const [a, b] = [box(was), box(now)];
  for (let i = 0; i < 3; i++) assert.ok(b[i]! >= a[i]! - BOX_NOISE && b[i + 3]! <= a[i + 3]! + BOX_NOISE, `the body's box does not grow: ${b} against ${a}`);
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
const wallOf = (r: Answer, radius: number): Op => { const c = r.faces.find((f) => f.type === "cyl" && Math.abs(f.radius - radius) < 1e-3)!; return { axis: c.axis, center: c.center, radius: c.radius, lo: c.lo, hi: c.hi, convex: c.convex }; };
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
