// A pull of a flat face made after a cut that stands behind the rounds (`in_3017`, the owner taking the recommendation; open point i of `in_2992`, left item ii of `in_2997`, question 2 of both;
// row 10 of `docs/reviews/modelling_session_2026-12-17.md` with a pull after the hole; `dec_rounds_belong_to_edges`, `dec_stable_reference_mechanism`).
// Before: fillet, turn, a hole in the top, the top pulled: the pull was made after the hole and so on the rounded body, the top stayed and a post grew out of the rounded corner. And a round kept in
// front of a hole it meets (row 10) went back behind the hole as soon as a pull followed, and bulged beside it again.
// Now the pull is put in front of the cut as well as of the rounds and the turns, and the cut stays what it was: the same place, its bottom where it was, its walls up to the moved face. Where that
// cannot be had (the cut's tool meets what the pull added, or the face as it was; the face pushed past the hole's bottom; a face the cut itself made), the pull is made where the list has it, as before.
// Written to be run in a testing session; not run when written (`in_1773`). The numbers "seen" were read in scratch replays through the kernel when this was written, with the change and without it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";
import { graphOf } from "../src/compiler/compile.ts";
import { buildGraph, isAside } from "../src/compiler/graph.ts";

await kernel.init();

/** mm3 between a body and its volume by arithmetic, and between two ways of building one body: seen 0 to 1e-9 of 69 042. What is guarded against is 150 mm3 (a hole's bottom moved by the pull) and more. */
const BUILD_NOISE = 1e-3;
/** mm a side of a body's box may differ by between two builds: seen 0 to 1e-13. What is guarded against is millimetres (the face that did not move). */
const PLACE_NOISE = 1e-6;
/** mm3 a body may differ by from the one read before this change, where the order is the one it had then (seen: the same to the sixth place) */
const SAME_AS_BEFORE = 1e-4;

type File = { format: string; version: number; base: unknown; commands: Command[]; cursor: number };
type Params = Record<string, string | number>;
type Vec = readonly number[];
const read = (name: string): File => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as File;
const openIn = (file: File, commands: Command[]): Session => (openSession(kernel, JSON.stringify({ ...file, commands, cursor: commands.length })) as unknown as { value: Session }).value;
const vol = (s: Session): number => s.outcome.kernel!.volume!;
const box = (s: Session): number[] => [...s.outcome.kernel!.bbox!.min, ...s.outcome.kernel!.bbox!.max];
const dot = (a: Vec, b: Vec): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: Vec, b: Vec): number[] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const unit = (a: Vec): number[] => { const l = Math.hypot(a[0]!, a[1]!, a[2]!); return a.map((x) => x / l); };
/** the steps of the answer that is used, in the order they were made (no sketches, nothing made beside the model) */
const used = (s: Session): string[] => s.outcome.kernel!.ops.filter((o) => !o.id.startsWith("s_") && !isAside(o.id)).map((o) => o.id);
/** the ops of the graph the model is first asked with (the rounds last), without sketches and without what is made beside the model */
const asked = (s: Session): string[] => buildGraph(scene(s)).graph.ops.filter((o) => o.type !== "sketch" && !isAside(o.id)).map((o) => o.id);
const sameBody = (a: Session, b: Session, what: string): void => {
  assert.ok(Math.abs(vol(a) - vol(b)) < BUILD_NOISE, `${what}: the same volume, ${vol(a)} against ${vol(b)}`);
  const [p, q] = [box(a), box(b)];
  for (let i = 0; i < p.length; i++) assert.ok(Math.abs(p[i]! - q[i]!) < PLACE_NOISE, `${what}: the same box, ${p} against ${q}`);
  assert.equal((a.outcome.kernel!.faces ?? []).length, (b.outcome.kernel!.faces ?? []).length, `${what}: as many faces`);
};
const faceOf = (file: File, commands: Command[], name: string): { n: number[]; c: number[] } => {
  const m = openIn(file, commands).outcome.kernel!.faceNames!.find((x) => x.name === name);
  assert.ok(m, `the body has the face ${name}`);
  return { n: [...m.n], c: [...m.c] };
};
/** a pull of the flat face of that lasting name as the page records it on the model so far */
const pullOf = (file: File, commands: Command[], id: string, name: string, depth: number, more: Params = {}): Command => {
  const m = faceOf(file, commands, name);
  return { type: "addStep", step: { id, type: "pushPull", parts: [], params: { depth, nx: m.n[0]!, ny: m.n[1]!, nz: m.n[2]!, fd: dot(m.n, m.c), px: m.c[0]!, py: m.c[1]!, pz: m.c[2]!, fname: name, extend: 1, early: 1, ...more } } } as unknown as Command;
};
/**
 * A round hole drawn on the face of that lasting name and cut `depth` (negative: into the body), as the page records it: the sketch's plane on the face (`onBody`, `face`), a circle on it, an extrusion
 * that says it cuts. `at`: the centre, in the face's own two directions from the face's point (the first is square to the world's X, so it turns with the face). `n`: a number no other id of the file has.
 */
const holeOn = (file: File, commands: Command[], n: number, name: string, body: string, at: readonly [number, number], r: number, depth: number, more: Params = {}): Command[] => {
  const m = faceOf(file, commands, name), nrm = unit(m.n);
  const u = unit(Math.abs(nrm[0]!) < ALONG_X ? cross([1, 0, 0], nrm) : [0, 1, 0]), v = cross(nrm, u);
  const c = [0, 1, 2].map((i) => m.c[i]! + u[i]! * at[0] + v[i]! * at[1]);
  const [pl, e] = [`d/p_${n}`, `d/e_${n + 1}`];
  return [
    { type: "addPart", part: { ref: pl, kind: "plane", origin: "drawn", plane: null, movable: false, at: m.c, u, v, onBody: true, body, face: name } },
    { type: "batch", commands: [{ type: "addPart", part: { origin: "drawn", plane: pl, movable: true, ref: `${e}.c`, kind: "corner", at: c, sketch: `k_${n}` } }, { type: "addPart", part: { origin: "drawn", plane: pl, movable: true, ref: `${e}.k`, kind: "circle", center: `${e}.c`, radius: r, sketch: `k_${n}` } }] },
    { type: "addStep", step: { id: `s_${n + 2}`, type: "extrude", parts: [`${e}.k`], params: { depth, linked: 0, mode: "cut", ...more } } },
  ] as unknown as Command[];
};
/** how far a face's direction may lie along the world's X and still take its first direction square to X */
const ALONG_X = 0.9;
/** a turn about the point the step gives, not the middle of the body it is made on: so the reference, whose body is another when the turn is made, stands in the same place */
const given = (c: Command): Command => {
  const q = JSON.parse(JSON.stringify(c)) as Command;
  const strip = (x: Command): void => { if (x.type === "batch") x.commands.forEach(strip); else if (x.type === "addStep" && (x.step.type === "rotate" || x.step.type === "scale")) for (const k of ["rx", "ry", "rz", "rr"]) delete (x.step.params as Params)[k]; };
  strip(q);
  return q;
};

// ---- the block 60 x 40 x 20 with a fillet of 5 on one upright edge (`x_s_016`), then turned 25 degrees about X (`x_s_017x0`) ----
const post = read("modelling-tilted-top-post-in_2991.cad.json");
const [LONG, WIDE, HIGH, FILLET] = [60, 40, 20, 5];
const BODY = "x_s_015", TOP = "x_s_015:end", FRONT = "x_s_015:side:d/e_001.s0";
const [ROUNDED, TURN_AT] = [5, 5]; // (the commands up to and with the fillet; the turn's place in the file)
const rounded = (): Command[] => post.commands.slice(0, ROUNDED);
const turn = (): Command => post.commands[TURN_AT]!;
/** the block's section: the rectangle less what the fillet takes of its corner */
const SECTION = LONG * WIDE - FILLET * FILLET * (1 - Math.PI / 4);
const [FIRST_PULL, HOLE_R, HOLE_DEEP, HOLE_AT] = [6, 4, 5, [-8, 4] as const];
/** as a person makes it: fillet, turn, the top pulled, a hole in the top, the top pulled again by `again` */
const made = (again: number, depth: number, more: Params = {}): { before: Session; after: Session } => {
  const c: Command[] = [...rounded(), turn()];
  c.push(pullOf(post, c, "s_100", TOP, FIRST_PULL));
  c.push(...holeOn(post, c, 110, TOP, BODY, HOLE_AT, HOLE_R, depth, more));
  const before = openIn(post, c);
  c.push(pullOf(post, c, "s_120", TOP, again));
  return { before, after: openIn(post, c) };
};

test("a blind hole in the top of a turned filleted block, then the top pulled: the top moves, the fillet comes with it, the hole keeps its bottom and its walls reach the moved top (`in_3017`; open point i of `in_2992`)", () => {
  // (seen before: 62 244.800843 for +3, the top not moved and a post on the rounded corner; now 69 042.289809 and 57 320.442451, the bodies by arithmetic)
  for (const again of [3, -2]) {
    const { after } = made(again, -HOLE_DEEP);
    assert.deepEqual(after.outcome.errors, {}, `top ${again}`);
    assert.deepEqual(used(after), ["x_s_015", "x_s_100", "x_s_120", "x_s_016", "x_s_017x0", "x_s_112"], `top ${again}: both pulls, then the round and the turn, then the hole`);
    const high = HIGH + FIRST_PULL + again;
    const want = SECTION * high - Math.PI * HOLE_R * HOLE_R * (HOLE_DEEP + again); // (the hole's bottom is where it was: the hole is deeper or shallower by the pull)
    assert.ok(Math.abs(vol(after) - want) < BUILD_NOISE, `top ${again}: ${vol(after)} against ${want}`);
    // the same body as the pulls made first on the upright block, the turn about the same point, and the hole drilled last to the same bottom
    const r: Command[] = [...rounded()];
    r.push(pullOf(post, r, "s_100", TOP, FIRST_PULL)); r.push(pullOf(post, r, "s_120", TOP, again)); r.push(given(turn()));
    r.push(...holeOn(post, r, 110, TOP, BODY, HOLE_AT, HOLE_R, -HOLE_DEEP - again));
    sameBody(after, openIn(post, r), `top ${again}`);
  }
});

test("a hole that stays through, then the top pulled: it is through the taller block too (`in_3017`)", () => {
  // (the page's mark of a cut that is kept through the way its depth points, and judged for what it came out of: `through` 49 as row 10's file has it; seen 67 986.714677 and 56 264.867319)
  const [DEEP, KEPT_THROUGH] = [40, 49];
  for (const again of [3, -2]) {
    const { after } = made(again, -DEEP, { through: KEPT_THROUGH });
    assert.deepEqual(after.outcome.errors, {}, `top ${again}`);
    const high = HIGH + FIRST_PULL + again;
    const want = (SECTION - Math.PI * HOLE_R * HOLE_R) * high;
    assert.ok(Math.abs(vol(after) - want) < BUILD_NOISE, `top ${again}: ${vol(after)} against ${want}`);
  }
});

test("the cut is asked from the moved face by a depth that ends where it ended, and is not made a second time beside the model (`in_3017`)", () => {
  const { after } = made(3, -HOLE_DEEP);
  const g = graphOf(scene(after));
  const cut = g.ops.find((o) => o.id === "x_s_112") as unknown as { distance: number; over?: unknown };
  assert.ok(Math.abs(cut.distance - (-HOLE_DEEP - 3)) < PLACE_NOISE, `the depth from the moved face: ${cut.distance}`);
  assert.equal(cut.over, undefined, "a cut on the pulled face itself is carried, not looked at by the kernel");
  assert.ok(!g.ops.some((o) => isAside(o.id) && o.id.startsWith("x_s_112")), "no copy of the cut beside the model: it stands after the turn that takes its point from there");
});

test("a hole in another face stays where it is when the top is pulled, and the kernel is asked whether it stands clear (`in_3017`)", () => {
  // (a hole of radius 3, 8 deep, in the middle of the front side; seen 54 850.409273, the body by arithmetic, for the top pulled 3)
  const [SIDE_R, SIDE_DEEP, UP] = [3, 8, 3];
  const c: Command[] = [...rounded(), turn()];
  c.push(...holeOn(post, c, 110, FRONT, BODY, [0, 0], SIDE_R, -SIDE_DEEP));
  c.push(pullOf(post, c, "s_120", TOP, UP));
  const now = openIn(post, c);
  assert.deepEqual(now.outcome.errors, {});
  assert.deepEqual(used(now), ["x_s_015", "x_s_120", "x_s_016", "x_s_017x0", "x_s_112"], "the pull, the round and the turn, then the hole");
  const cut = graphOf(scene(now)).ops.find((o) => o.id === "x_s_112") as unknown as { distance: number; over?: { pull: string; name: string; distance: number }[] };
  assert.equal(cut.distance, -SIDE_DEEP, "its depth is as the step has it");
  assert.deepEqual(cut.over, [{ pull: "x_s_120", name: TOP, distance: UP }], "told of the pull put in front of it");
  assert.ok(!now.outcome.kernel!.ops.some((o) => o.crossed?.length), "the kernel says it stands clear");
  const want = SECTION * (HIGH + UP) - Math.PI * SIDE_R * SIDE_R * SIDE_DEEP;
  assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${vol(now)} against ${want}`);
});

test("a hole in the side whose mouth reaches the top edge: on a rounded body the pull stays in front of the cut, the cut is made after it, and the pull says so (`in_3059`, piece 6; before, the pull was made after the cut on the rounded body: 47 327.35 for 54 850.41)", () => {
  // (the hole of radius 3 drawn 9 above the middle of the side 20 high (`at` is [up, along X] on this face, `-9` is up): it comes out of the top. The kernel says the cut meets what the pull adds; with the rounds made last
  // the pull still goes in front, and the hole goes through the 3 mm it added too: 54 850.409273, the pull then the hole 54 859.41 (the hole 9 mm3 deeper), not the 47 327.35 of the rounded body. Read in a scratch replay.)
  const c: Command[] = [...rounded(), turn()];
  c.push(...holeOn(post, c, 110, FRONT, BODY, [-9, 0], 3, -8));
  c.push(pullOf(post, c, "s_120", TOP, 3));
  const now = openIn(post, c);
  assert.deepEqual(now.outcome.errors, {});
  const front = ["x_s_015", "x_s_120", "x_s_016", "x_s_017x0", "x_s_112"];
  assert.deepEqual(asked(now), front, "asked with the pull in front");
  assert.deepEqual(used(now), front, "and used so");
  assert.ok(Math.abs(vol(now) - 54850.409273) < SAME_AS_BEFORE, `${vol(now)}`);
  assert.ok(now.outcome.doubts?.s_120, "the pull says the cut goes through what it added");
});

test("the top pushed in past the bottom of a hole in it: the cut has nothing left, so it is not made and the pull is in front (`in_3059`, piece 6; before, the pull stayed behind the cut on the rounded body: 47 170.13 for 33 524.89)", () => {
  // (a hole 5 deep, the top pushed in 6: the block less 6 sections, 33 524.889357)
  const c: Command[] = [...rounded(), turn()];
  c.push(...holeOn(post, c, 110, TOP, BODY, HOLE_AT, HOLE_R, -HOLE_DEEP));
  c.push(pullOf(post, c, "s_120", TOP, -(HOLE_DEEP + 1)));
  const now = openIn(post, c);
  assert.deepEqual(asked(now), ["x_s_015", "x_s_120", "x_s_016", "x_s_017x0"], "asked with the pull in front and no cut");
  assert.ok(Math.abs(vol(now) - (LONG * WIDE * HIGH - FILLET * FILLET * (1 - Math.PI / 4) * HIGH - 6 * SECTION)) < BUILD_NOISE, `${vol(now)}`);
  assert.deepEqual(now.outcome.errors, {});
});

test("a body with no round, and a round with the hole made before it, are ordered as they were (`in_3017`)", () => {
  // (nothing to put the pull in front of: the cut is not passed for its own sake)
  const bare: Command[] = [...post.commands.slice(0, ROUNDED - 1), turn()];
  bare.push(...holeOn(post, bare, 110, TOP, BODY, HOLE_AT, HOLE_R, -HOLE_DEEP));
  bare.push(pullOf(post, bare, "s_120", TOP, 3));
  assert.deepEqual(asked(openIn(post, bare)), ["x_s_015", "x_s_017x0", "x_s_112", "x_s_120"], "no round: the list's own order");
  const upright: Command[] = [...rounded()];
  upright.push(...holeOn(post, upright, 110, TOP, BODY, HOLE_AT, HOLE_R, -HOLE_DEEP));
  upright.push(pullOf(post, upright, "s_120", TOP, 3));
  const now = openIn(post, upright);
  assert.deepEqual(asked(now), ["x_s_015", "x_s_112", "x_s_120", "x_s_016"], "never turned: the hole, the pull, then the round, as before");
  const want = SECTION * (HIGH + 3) - Math.PI * HOLE_R * HOLE_R * (HOLE_DEEP + 3);
  assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${vol(now)} against ${want}`);
});

test("a body with no round, the top pushed in past the bottom of a hole in it: nothing of the hole is left, and nothing stands where it was (`in_4151`; before, what was under the hole's floor stood on the moved face as a peg)", () => {
  // (a hole 5 deep, the top pushed in 6: the plain block 14 high. Not run when written, `in_1773`; in the page, a block 40 x 20 x 20 with a hole of 8 by 8 and the top pushed in 15: 4351.86 before, 4000 now)
  const bare: Command[] = [...post.commands.slice(0, ROUNDED - 1), turn()];
  bare.push(...holeOn(post, bare, 110, TOP, BODY, HOLE_AT, HOLE_R, -HOLE_DEEP));
  bare.push(pullOf(post, bare, "s_120", TOP, -(HOLE_DEEP + 1)));
  const now = openIn(post, bare);
  assert.deepEqual(now.outcome.errors, {});
  const want = LONG * WIDE * (HIGH - HOLE_DEEP - 1);
  assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${vol(now)} against ${want}`);
});

// ---- row 10: a block 60 x 40 x 10, a fillet of 6 on the top edge at x = 30 (`x_s_016`), a hole of 10 through at (22, 0) (`x_s_020`) which the fillet meets ----
const drilled = read("modelling-fillet-after-hole-in_2991.cad.json");
const SIDE = "x_s_015:side:d/e_001.s1";
const [FILLET_SET, HOLE_FROM, HOLE_TO, HOLE_STEP] = [8, 5, 8, 9]; // (the command that makes the fillet 6; the hole's sketch; the hole)

test("row 10 with the side beside the fillet pushed in after the hole: the fillet stays in front of the hole and the pull goes in front of both, no bulge beside the hole (`in_3017`; left item ii of `in_2997`)", () => {
  // (seen before: 22 538.203780 for -1 with the bulge; now 22 515.752980, and 22 128.381719 for -2, each the body got by pushing the side before the hole is drilled)
  for (const [push, seen] of [[-1, 22515.75298], [-2, 22128.381719]] as const) {
    const c: Command[] = [...drilled.commands];
    c.push(pullOf(drilled, c, "s_050", SIDE, push));
    const now = openIn(drilled, c);
    assert.deepEqual(now.outcome.errors, {}, `side ${push}`);
    assert.equal(now.outcome.skipped, undefined, `side ${push}: no round left out`);
    assert.deepEqual(used(now), ["x_s_015", "x_s_050", "x_s_016", "x_s_020"], `side ${push}: the pull, the round, then the hole`);
    assert.ok(Math.abs(vol(now) - seen) < BUILD_NOISE, `side ${push}: ${vol(now)}`);
    const r: Command[] = [...drilled.commands.slice(0, HOLE_FROM), drilled.commands[FILLET_SET]!];
    r.push(pullOf(drilled, r, "s_050", SIDE, push));
    r.push(...drilled.commands.slice(HOLE_FROM, HOLE_TO), drilled.commands[HOLE_STEP]!);
    sameBody(now, openIn(drilled, r), `side ${push}`);
  }
});

test("a pull of a face the cut itself made stays behind that cut (`in_3017`)", () => {
  // (`relation-to-body-edge-in_2091`: `s_029` pulls the floor `x_s_024:start` of the pocket `s_024`, which is not there before the pocket is cut; as first built it was put in front and lost its face)
  const file = read("relation-to-body-edge-in_2091.cad.json");
  const ids = asked(openIn(file, file.commands.slice(0, file.cursor)));
  assert.ok(ids.indexOf("x_s_029") > ids.indexOf("x_s_024"), `the pull after the pocket: ${ids.join(" ")}`);
});
