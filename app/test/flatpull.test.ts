// A pull of a flat face made after the body was turned, moved or scaled takes the rounds with it, as the pull of a named round wall does (`in_2992`; rows 1, 2 and 14 of
// `docs/reviews/modelling_session_2026-12-17.md`; `dec_rounds_belong_to_edges`, `dec_stable_reference_mechanism`). Before, such a pull stood after the rounds and the turn: the round on the face's edge was
// carried on as a surface (a post grew out of a filleted corner and the top stayed, row 1; a chamfer of 4 became 10, row 2) or could not be (the end of a rod with a rounded rim: refused, row 14).
// Now it is made before the rounds, found by its lasting name, the rounds made again on it and the turns after them as they stood: the body is the one got by pulling before the turn.
// Written to be run in a testing session; not run when written (`in_1773`). The numbers "seen" were read in scratch replays through the kernel when this was written, with this change and without it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";
import { buildGraph, isAside } from "../src/compiler/graph.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import { clearKernelCaches } from "../src/compiler/kernel/occt/interpreter.mjs";

await kernel.init();

/** mm3 between two ways of building one body (a face pulled after the turn, and the same face pulled before it), and between a body and its volume by arithmetic: seen 0 to 3e-11 of 62 260. What is guarded against is 300 mm3 (a chamfered block pushed in) to 16 000 mm3 (the post on the corner). */
const BUILD_NOISE = 1e-3;
/** mm a side of a body's box may differ by between two builds: seen 0 to 1e-13. What is guarded against is 2.5 mm and more (the face that did not move), and a body turned about another point. */
const PLACE_NOISE = 1e-6;
/** mm3 a saved file's volume may differ by from the one it had before this change (seen: the same to the last digit) */
const SAME_FILE = 1e-6;
/** how near 1 the cosine between two directions must be for them to be the same direction (the kernel hands a face's normal out rounded to six places: two of one direction then differ by about 1e-12 here) */
const SAME_WAY = 1e-9;
/** mm the offset of a flat face's plane may differ by between two builds (handed out rounded to four places). What is guarded against is a face that moved by millimetres. */
const FACE_NOISE = 2e-4;

type File = { format: string; version: number; base: unknown; commands: Command[]; cursor: number };
type Params = Record<string, string | number>;
type StepCommand = Extract<Command, { type: "addStep" }>;
const read = (name: string): File => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as File;
const openIn = (file: File, commands: Command[]): Session => (openSession(kernel, JSON.stringify({ ...file, commands, cursor: commands.length })) as unknown as { value: Session }).value;
type Face = { surface?: string; radius?: number; n?: number[]; d?: number };
const vol = (s: Session): number => s.outcome.kernel!.volume!;
const box = (s: Session): number[] => [...s.outcome.kernel!.bbox!.min, ...s.outcome.kernel!.bbox!.max];
const faces = (s: Session): Face[] => (s.outcome.kernel!.faces ?? []) as unknown as Face[];
const flats = (s: Session): Face[] => faces(s).filter((f) => !f.surface && !!f.n);
const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
/** whether two directions are the same: the cosine between them, each taken at its own length (a normal rounded to six places is not of length 1: its product with itself is up to 8e-7 off 1) */
const sameWay = (a: readonly number[], b: readonly number[]): boolean => dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b)) > 1 - SAME_WAY;
/** the ops of the model's graph that are not sketches, as `<id>:<type>` */
const order = (s: Session): string[] => buildGraph(scene(s)).graph.ops.filter((o) => o.type !== "sketch").map((o) => `${o.id}:${o.type}`);
/** the same without the ops made beside the model (`heldPivots`) */
const model = (s: Session): string[] => order(s).filter((o) => !isAside(o.split(":")[0]!));
const sameBody = (a: Session, b: Session, what: string): void => {
  assert.ok(Math.abs(vol(a) - vol(b)) < BUILD_NOISE, `${what}: the same volume, ${vol(a)} against ${vol(b)}`);
  const [p, q] = [box(a), box(b)];
  for (let i = 0; i < p.length; i++) assert.ok(Math.abs(p[i]! - q[i]!) < PLACE_NOISE, `${what}: the same box, ${p} against ${q}`);
  assert.equal(faces(a).length, faces(b).length, `${what}: as many faces`);
};
const stepOf = (c: Command): StepCommand["step"] | null => (c.type === "addStep" ? c.step : c.type === "batch" ? c.commands.map(stepOf).find((x) => !!x) ?? null : null);
const isPlacing = (c: Command): boolean => ["rotate", "move", "scale"].includes(stepOf(c)?.type ?? "");
/** a turn or a scale about the point the step gives, not the middle of the body it is made on: so the reference, whose body is another when the turn is made, stands in the same place */
const given = (c: Command): Command => {
  const q = JSON.parse(JSON.stringify(c)) as Command, st = stepOf(q);
  if (st && (st.type === "rotate" || st.type === "scale")) for (const k of ["rx", "ry", "rz", "rr"]) delete (st.params as Params)[k];
  return q;
};
/**
 * A pull of the flat face of that lasting name as the page records it on the model so far: the face's plane and a point of it as the body has them now, the name, and the marks of a pull made after rounds
 * (`extend`, `early`). `change` takes keys away or sets them (a step with no name, or a name the body has not).
 */
const pullOf = (file: File, commands: Command[], id: string, name: string, depth: number, change: Params = {}, drop: string[] = []): Command => {
  const m = openIn(file, commands).outcome.kernel!.faceNames!.find((x) => x.name === name);
  assert.ok(m, `the body has the face ${name}`);
  const params: Params = { depth, nx: m.n[0], ny: m.n[1], nz: m.n[2], fd: dot(m.n, m.c), px: m.c[0], py: m.c[1], pz: m.c[2], fname: name, extend: 1, early: 1, ...change };
  for (const k of drop) delete params[k];
  return { type: "addStep", step: { id, type: "pushPull", parts: [], params } } as unknown as Command;
};
/** A whole-body turn or scale about the middle of the body's box as it stands, which the page also keeps relative (`rx`); `first`: made together with that earlier turn, about its point (`rr`). A move has no point. */
const placing = (file: File, commands: Command[], id: string, type: "rotate" | "move" | "scale", params: Params, first?: StepCommand): Command => {
  if (type === "move") return { type: "addStep", step: { id, type, parts: ["b/body/o"], params: { ...params, follow: 1 } } } as unknown as Command;
  const k = openIn(file, commands).outcome.kernel!;
  const own = params.body ? k.bodies!.find((b) => b.id === params.body)! : k.bbox!;
  const at = first ? [Number(first.step.params.px), Number(first.step.params.py), Number(first.step.params.pz)] : [0, 1, 2].map((i) => (own.min[i]! + own.max[i]!) / 2);
  return { type: "addStep", step: { id, type, parts: ["b/body/o"], params: { ...params, px: at[0]!, py: at[1]!, pz: at[2]!, follow: 1, rx: 0, ry: 0, rz: 0, ...(first ? { rr: first.step.id } : {}) } } } as unknown as Command;
};
/** Steps made one after the other on `base`, each built on the model so far. */
type Make = (commands: Command[]) => Command;
const built = (base: Command[], makes: Make[]): Command[] => makes.reduce((all, make) => [...all, make(all)], base);

// ---- the three models of the modelling session (`in_2991`), as the page saved them ----
// a block 60 by 40 and 20 high, one upright edge filleted by 5, turned 25 degrees about X, a side pulled out by 10 and the top by 6
const post = read("modelling-tilted-top-post-in_2991.cad.json");
// the same block with a top edge chamfered by 4, turned, the same side by 10, the top by 6 and another side by 6
const bevel = read("modelling-tilted-chamfer-grows-in_2991.cad.json");
// a rod of radius 20 and 40 long, its top rim filleted by 5, turned -30 degrees about X, its wall pulled out by 5
const rod = read("modelling-tilted-end-refused-in_2991.cad.json");
const [LONG, WIDE, HIGH, FILLET, CHAMFER] = [60, 40, 20, 5, 4]; // (the block as drawn, and its round or chamfer)
const [SIDE_PULL, TOP_PULL, TOP_SAVED] = [10, 6, 5.999998999999999]; // (the pulls of the two files; the top's as the files have it)
const [ROD_R, ROD_WALL_PULL] = [20, 5]; // (the rod's radius as drawn, and the pull of its wall in the file)
/** what a fillet of radius r takes from a square corner, per mm of the edge */
const filletGap = (r: number): number => r * r * (1 - Math.PI / 4);
/** what a chamfer of size c takes from a square corner, per mm of the edge */
const chamferGap = (c: number): number => (c * c) / 2;
const TOP = "x_s_015:end", SIDE_BY_FILLET = "x_s_015:side:d/e_001.s2", SIDE_BY_CHAMFER = "x_s_015:side:d/e_001.s3"; // (the block's faces by their lasting names: its top, the side the filleted edge is on, the side the chamfered edge is on)
const ROD_END = "x_s_003:end", ROD_START = "x_s_003:start";
/** how many of the file's commands make the body and its round or chamfer, before the turn */
const BLOCK_ROUNDED = 5, ROD_ROUNDED = 4;
const block = (): Command[] => post.commands.slice(0, BLOCK_ROUNDED), bevelled = (): Command[] => bevel.commands.slice(0, BLOCK_ROUNDED), rounded = (): Command[] => rod.commands.slice(0, ROD_ROUNDED);
/** the file's commands with its turns put last and about the points they give: the pulls made before the turn */
const turnsLast = (file: File): Command[] => [...file.commands.filter((c) => !isPlacing(c)), ...file.commands.filter(isPlacing).map(given)];
const TILT = { axis: 0, value: 25 }, SECOND_TILT = { axis: 1, value: 40 }, THIRD_TILT = { axis: 2, value: -13 };

test("row 1: a filleted block turned, its side and its top pulled: the top moves and no post grows; the body of the pulls made before the turn (`in_2992`)", () => {
  const now = openIn(post, post.commands), first = openIn(post, turnsLast(post));
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(now.outcome.skipped ?? {}, {}, "no round left out");
  assert.deepEqual(model(now), ["x_s_015:extrude", "x_s_017:faceExtend", "x_s_018:faceExtend", "x_s_016:edgeMod", "x_s_017x0:transform"], "both pulls before the round, the turn after it");
  sameBody(now, first, "against the pulls made before the turn");
  const want = ((LONG + SIDE_PULL) * WIDE - filletGap(FILLET)) * (HIGH + TOP_SAVED);
  assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${vol(now)} against ${want} (with the post on the corner and the top where it was: 56363.94)`);
  // one face looks the way the top does (there were two: the top where it was, and the post's end 6 mm above it)
  const top = now.outcome.kernel!.faceNames!.find((x) => x.name === TOP)!;
  const up = flats(now).filter((f) => sameWay(f.n!, top.n));
  assert.equal(up.length, 1, `one top face: ${JSON.stringify(up)}`);
  assert.equal(faces(now).filter((f) => f.surface === "CYLINDRE").length, 1, "one round face, the fillet's");
});

test("row 2: a chamfered block turned and pulled: the chamfer stays 4 mm (`in_2992`)", () => {
  const now = openIn(bevel, bevel.commands), first = openIn(bevel, turnsLast(bevel));
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(now.outcome.skipped ?? {}, {}, "the chamfer is not left out");
  assert.deepEqual(model(now), ["x_s_015:extrude", "x_s_017:faceExtend", "x_s_018:faceExtend", "x_s_019:faceExtend", "x_s_016:edgeMod", "x_s_017x0:transform"], "the three pulls before the chamfer, the turn after it");
  sameBody(now, first, "against the pulls made before the turn");
  // (the chamfered edge runs across the block's width, which the third pull made 6 longer)
  const wide = WIDE + TOP_PULL;
  const want = (LONG + SIDE_PULL) * wide * (HIGH + TOP_SAVED) - chamferGap(CHAMFER) * wide;
  assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${vol(now)} against ${want} (with the chamfer grown to 10: 81420.00)`);
});

test("row 14: the end of a turned rod with a rounded rim, pulled after its wall: made, out and in, the fillet on the rim (`in_2992`)", () => {
  const was = openIn(rod, rod.commands);
  const [body, turn, wall] = [rounded(), rod.commands[ROD_ROUNDED]!, rod.commands[ROD_ROUNDED + 1]!];
  for (const depth of [8, -8]) {
    const now = openIn(rod, [...rod.commands, pullOf(rod, rod.commands, "s_006", ROD_END, depth)]);
    assert.deepEqual(now.outcome.errors, {}, `made (${depth}): it was refused, "a face next to it is slanted round or curved"`);
    assert.deepEqual(now.outcome.skipped ?? {}, {}, "the fillet is not left out");
    assert.deepEqual(model(now), ["x_s_003:extrude", "x_s_005:cylRadius", "x_s_006:faceExtend", "x_s_004:edgeMod", "x_s_005x0:transform"], "the wall's pull, the end's pull, the fillet, the turn");
    assert.equal(order(now).filter((o) => isAside(o.split(":")[0]!)).length, 2, "the fillet and the turn as they stood are made beside the model once, for the wall's pull: the turn goes on taking its point from those");
    const upright = [...body, wall];
    sameBody(now, openIn(rod, [...upright, pullOf(rod, upright, "s_006", ROD_END, depth), given(turn)]), `against both pulls made before the turn (${depth})`);
    const want = vol(was) + Math.PI * (ROD_R + ROD_WALL_PULL) ** 2 * depth;
    assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${vol(now)} against ${want}: a slice of the rod at its new radius`);
    assert.equal(faces(now).filter((f) => f.surface === "TORUS").length, 1, "the fillet is on the rim still");
  }
});

test("the page gives the face of a turned body its lasting name, and a pull of it keeps the name and is marked as made before the rounds (`in_2992`)", () => {
  // (the side the filleted edge is on: the top of a body nothing was pulled on yet is changed by the extrusion's own depth, not by a pull)
  const turned = built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT)]);
  const sc = scene(openIn(post, turned));
  const face = Object.values(sc.parts).find((p) => p.origin === "body" && p.kind === "plane" && p.stable === SIDE_BY_FILLET);
  assert.ok(face && face.kind === "plane", "the turned block's side is a part with the name the upright side had");
  const begun = startOp(sc, [face.ref], "pushpull");
  assert.ok(begun.ok, "a pull of it can be begun");
  const made = opCommand(sc, { ...begun.op, value: TOP_PULL, typed: "" }) as StepCommand;
  assert.equal(made.step.type, "pushPull");
  assert.equal(made.step.params.fname, SIDE_BY_FILLET, "the step keeps the name");
  for (const k of ["nx", "ny", "nz", "fd", "px", "py", "pz"]) assert.notEqual(made.step.params[k], undefined, `and the face's place as before (${k}): what a step with no name is found by`);
  assert.equal(made.step.params.early, 1, "marked as made before the rounds");
});

test("a filleted block turned, its top pulled out and pushed in: the block that tall, the fillet along the whole edge (`in_2992`)", () => {
  for (const depth of [TOP_PULL, -TOP_PULL]) {
    const now = openIn(post, built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT), (all) => pullOf(post, all, "s_101", TOP, depth)]));
    assert.deepEqual(now.outcome.errors, {}, "made");
    assert.deepEqual(now.outcome.skipped ?? {}, {}, "no round left out");
    const want = (LONG * WIDE - filletGap(FILLET)) * (HIGH + depth);
    assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${depth}: ${vol(now)} against ${want} (pulled after the round: 48363.94 out, 47421.46 in)`);
  }
});

test("a chamfered block turned: its top pushed in, and the side its chamfered edge is on pulled out; the chamfer keeps its size (`in_2992`)", () => {
  const turned = built(bevelled(), [(all) => placing(bevel, all, "s_100", "rotate", TILT)]);
  const PUSH = 3, OUT = 5;
  const lower = openIn(bevel, [...turned, pullOf(bevel, turned, "s_101", TOP, -PUSH)]);
  assert.deepEqual(lower.outcome.errors, {}, "made");
  const lowerWant = LONG * WIDE * (HIGH - PUSH) - chamferGap(CHAMFER) * WIDE;
  assert.ok(Math.abs(vol(lower) - lowerWant) < BUILD_NOISE, `${vol(lower)} against ${lowerWant} (pushed in after the chamfer, which shrank to 1: 40780.00)`);
  const longer = openIn(bevel, [...turned, pullOf(bevel, turned, "s_101", SIDE_BY_CHAMFER, OUT)]);
  assert.deepEqual(longer.outcome.errors, {}, "made");
  const longerWant = (LONG + OUT) * WIDE * HIGH - chamferGap(CHAMFER) * WIDE;
  assert.ok(Math.abs(vol(longer) - longerWant) < BUILD_NOISE, `${vol(longer)} against ${longerWant} (after the chamfer, which grew: 50380.00)`);
});

test("the end of a turned rod with a rounded rim, no wall pull before: either end, out and in (`in_2992`)", () => {
  const turned = built(rounded(), [(all) => placing(rod, all, "s_100", "rotate", { axis: 0, value: -30 })]);
  const was = openIn(rod, turned);
  for (const [name, depth] of [[ROD_END, 8], [ROD_END, -8], [ROD_START, 8]] as const) {
    const now = openIn(rod, [...turned, pullOf(rod, turned, "s_101", name, depth)]);
    assert.deepEqual(now.outcome.errors, {}, `${name} by ${depth}: made (the rounded end was refused)`);
    assert.deepEqual(now.outcome.skipped ?? {}, {}, "the fillet is not left out");
    const want = vol(was) + Math.PI * ROD_R ** 2 * depth;
    assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${name} by ${depth}: ${vol(now)} against ${want}`);
    assert.equal(faces(now).filter((f) => f.surface === "TORUS").length, 1, "one fillet, on the rim");
  }
});

test("two turns, and three turns made together about one kept point: the pull goes in front of all of them and the body stands where it stood (`in_2992`)", () => {
  const second: Make = (all) => placing(post, all, "s_101", "rotate", SECOND_TILT);
  const together: Make[] = [(all) => placing(post, all, "s_101", "rotate", SECOND_TILT, all.at(-1) as StepCommand), (all) => placing(post, all, "s_102", "rotate", THIRD_TILT, all.at(-2) as StepCommand)];
  for (const turns of [[second], together]) {
    const turned = built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT), ...turns]);
    const now = openIn(post, [...turned, pullOf(post, turned, "s_110", TOP, TOP_PULL)]);
    assert.deepEqual(now.outcome.errors, {}, "made");
    const placed = turned.slice(BLOCK_ROUNDED).map((c) => `x_${stepOf(c)!.id}:transform`);
    assert.deepEqual(model(now), ["x_s_015:extrude", "x_s_110:faceExtend", "x_s_016:edgeMod", ...placed], "the pull, the round, the turns as they stood");
    assert.equal(order(now).filter((o) => isAside(o.split(":")[0]!)).length, 1 + placed.length, "the round and the turns as they stood without the pull, beside the model: the turns keep the point they were about");
    // the same model with the pull made first on the upright block, then the turns about the points they had
    const upright = block();
    sameBody(now, openIn(post, [...upright, pullOf(post, upright, "s_110", TOP, TOP_PULL), ...turned.slice(BLOCK_ROUNDED).map(given)]), "against the pull made before the turns");
    // and with the turns about given points nothing is made twice
    const fixed = turned.map(given), plain = openIn(post, [...fixed, pullOf(post, fixed, "s_110", TOP, TOP_PULL)]);
    assert.deepEqual(order(plain).filter((o) => isAside(o.split(":")[0]!)), [], "no op beside the model");
    sameBody(now, plain, "against turns about given points");
  }
});

test("a turn, a move and a scale between the round and the pull: the distance is taken on the scaled body (`in_2992`)", () => {
  const SCALE = 1.5, PULL = 9;
  const placed = built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT), (all) => placing(post, all, "s_101", "move", { axis: 1, value: 17 }), (all) => placing(post, all, "s_102", "scale", { axis: 0, value: SCALE })]);
  const now = openIn(post, [...placed, pullOf(post, placed, "s_103", TOP, PULL)]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(model(now), ["x_s_015:extrude", "x_s_103:faceExtend", "x_s_016:edgeMod", "x_s_100:transform", "x_s_101:transform", "x_s_102:transform"], "the pull before the round, the turn, the move and the scale");
  const op = buildGraph(scene(now)).graph.ops.find((o) => o.id === "x_s_103") as unknown as { distance: number; ref: { name?: string; moved?: boolean } };
  assert.equal(op.distance, PULL / SCALE, "the distance on the body before the scale");
  assert.equal(op.ref.moved, true, "and the step says that its numbers are of another place: only the name finds the face");
  const want = (LONG * WIDE - filletGap(FILLET)) * (HIGH + PULL / SCALE) * SCALE ** 3;
  assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${vol(now)} against ${want}`);
  const upright = block();
  sameBody(now, openIn(post, [...upright, pullOf(post, upright, "s_103", TOP, PULL / SCALE), ...placed.slice(BLOCK_ROUNDED).map(given)]), "against the pull made first");
  // a scale before the turn, the face pushed in
  const PUSH = 8, BIG = 2;
  const grown = built(block(), [(all) => placing(post, all, "s_100", "scale", { axis: 0, value: BIG }), (all) => placing(post, all, "s_101", "rotate", TILT)]);
  const pushed = openIn(post, [...grown, pullOf(post, grown, "s_102", TOP, -PUSH)]);
  assert.deepEqual(pushed.outcome.errors, {}, "made");
  const pushedWant = (LONG * WIDE - filletGap(FILLET)) * (HIGH - PUSH / BIG) * BIG ** 3;
  assert.ok(Math.abs(vol(pushed) - pushedWant) < BUILD_NOISE, `${vol(pushed)} against ${pushedWant}`);
});

test("what is made beside the model is taken from what was built of the model before the pull, and is the same to the last bit as when it is built anew", () => {
  const steps = built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT)]);
  const before = buildGraph(scene(openIn(post, steps))).graph, after = buildGraph(scene(openIn(post, [...steps, pullOf(post, steps, "s_101", TOP, TOP_PULL)]))).graph;
  const aside = (r: ReturnType<typeof kernel.evaluate>): boolean[] => r.ops.filter((o) => isAside(o.id)).map((o) => !!o.cached);
  clearKernelCaches();
  const anew = kernel.evaluate(after);
  clearKernelCaches();
  kernel.evaluate(before);
  const kept = kernel.evaluate(after);
  assert.deepEqual(aside(anew), [false, false], "nothing to take them from");
  assert.deepEqual(aside(kept), [true, true], "the round and the turn as they stood were built before the pull");
  for (const k of ["volume", "bbox", "faces", "edges", "faceNames", "edgeNames"] as const) assert.deepStrictEqual(kept[k], anew[k], k);
});

test("a further turn between two pulls: each pull has its own rounds and turns beside the model, and the body stays where it stood (`in_2992`)", () => {
  const SIDE_OUT = 4;
  const steps = built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT), (all) => pullOf(post, all, "s_101", TOP, TOP_PULL), (all) => placing(post, all, "s_102", "rotate", SECOND_TILT)]);
  const was = openIn(post, steps), now = openIn(post, [...steps, pullOf(post, steps, "s_103", SIDE_BY_FILLET, SIDE_OUT)]);
  assert.deepEqual(now.outcome.errors, {}, "made (after the round and the turns it could not be made at all)");
  const ids = buildGraph(scene(now)).graph.ops.map((o) => o.id);
  assert.equal(new Set(ids).size, ids.length, "no two ops of the graph have one id");
  assert.deepEqual(model(now), ["x_s_015:extrude", "x_s_101:faceExtend", "x_s_103:faceExtend", "x_s_016:edgeMod", "x_s_100:transform", "x_s_102:transform"], "both pulls before the round and the two turns");
  assert.deepEqual(order(now).filter((o) => isAside(o.split(":")[0]!)), ["x_s_016~was~s_101:edgeMod", "x_s_100~was~s_101:transform", "x_s_016~was~s_103:edgeMod", "x_s_100~was~s_103:transform", "x_s_102~was~s_103:transform"], "a set for each pull that needs one");
  // (the fillet is on the edge of the side that was pulled, and goes with it)
  const want = (LONG * (WIDE + SIDE_OUT) - filletGap(FILLET)) * (HIGH + TOP_PULL);
  assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${vol(now)} against ${want}`);
  // the faces that were not pulled are where they were: every flat face of the body before the second pull but one (the side) is a face of the body after it
  const kept = flats(was).filter((f) => flats(now).some((g) => sameWay(f.n!, g.n!) && Math.abs(f.d! - g.d!) < FACE_NOISE));
  assert.equal(kept.length, flats(was).length - 1, "only the pulled side moved");
});

test("a pull of the face's own prism (a step with no `extend`) is stepped over the turn too (`in_2992`)", () => {
  const turned = built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT)]);
  const now = openIn(post, [...turned, pullOf(post, turned, "s_101", TOP, TOP_PULL, {}, ["extend"])]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(model(now), ["x_s_015:extrude", "x_s_101:faceExtrude", "x_s_016:edgeMod", "x_s_100:transform"]);
  const want = (LONG * WIDE - filletGap(FILLET)) * (HIGH + TOP_PULL);
  assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${vol(now)} against ${want}`);
});

test("a pull of a flat face recorded with no name (an older step) is made where it stands, as it was (`in_2992`)", () => {
  const turned = built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT)]);
  const s = openIn(post, [...turned, pullOf(post, turned, "s_101", TOP, TOP_PULL, {}, ["fname"])]);
  assert.deepEqual(s.outcome.errors, {}, "made");
  assert.deepEqual(model(s), ["x_s_015:extrude", "x_s_016:edgeMod", "x_s_100:transform", "x_s_101:faceExtend"], "after the round and the turn");
  assert.deepEqual(order(s).filter((o) => isAside(o.split(":")[0]!)), [], "nothing beside the model");
  assert.ok(Math.abs(vol(s) - 48363.93797973719) < SAME_FILE, `the volume it had before this change, the post on the corner: ${vol(s)}`);
});

test("a body never turned: the pull goes in front of the rounds as it did, and saved files are made as they were (`in_2992`)", () => {
  const upright = block();
  const s = openIn(post, [...upright, pullOf(post, upright, "s_100", TOP, TOP_PULL)]);
  assert.deepEqual(order(s), ["x_s_015:extrude", "x_s_100:faceExtend", "x_s_016:edgeMod"], "the pull, then the round: no op beside the model, nothing stepped over");
  const op = buildGraph(scene(s)).graph.ops.find((o) => o.id === "x_s_100") as unknown as { distance: number; ref: { moved?: boolean } };
  assert.equal(op.ref.moved, undefined, "the step is as it was written");
  assert.equal(op.distance, TOP_PULL);
  const want = (LONG * WIDE - filletGap(FILLET)) * (HIGH + TOP_PULL);
  assert.ok(Math.abs(vol(s) - want) < BUILD_NOISE, `${vol(s)} against ${want}`);
  // (files with flat pulls by name beside rounds, moves and turns; each volume read with this change and without it, the same to the last digit. `push-through-in_2071` is among them again, at the number
  // this test had before `in_2997`: for a while a fillet near a hole sent the whole model to the list's own order, 9 548.699821, which was taken back after review, `steporder.test.ts`)
  for (const [name, seen] of [["wall-pull-pipe-in_2942.cad.json", 22496.922910777746], ["tilted-wall-rounds-in_2977.cad.json", 464928.010555062], ["push-through-in_2071.cad.json", 9494.4889854336], ["sketch-on-face.cad.json", 3840.823874775139]] as const) {
    const file = read(name), made = openIn(file, file.commands);
    assert.ok(Math.abs(vol(made) - seen) < SAME_FILE, `${name}: ${vol(made)} against ${seen}`);
  }
});

test("a pull by a name the body has not, made before the turn: that step alone is in error and the body is the model without it, rounded and turned; never another face (`in_2992`)", () => {
  for (const turns of [(c: Command) => c, given]) { // (turns about the middle of the body, and about given points)
    const turned = built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT)]).map(turns);
    const was = openIn(post, turned);
    const lost = (id: string): Command => pullOf(post, turned, id, TOP, TOP_PULL, { fname: "x_s_099:end" });
    for (const pulls of [[lost("s_101")], [lost("s_101"), lost("s_102")]]) {
      const now = openIn(post, [...turned, ...pulls]);
      assert.deepEqual(Object.keys(now.outcome.errors).sort(), pulls.map((c) => stepOf(c)!.id), "only the pulls are in error");
      assert.match(now.outcome.errors["s_101"] ?? "", /flat face not found \(x_s_099:end is not a face of the body any more\)/);
      sameBody(now, was, "the model without the pull");
    }
  }
});

// ---- two bodies: two posts of radius 20 and height 30, the first (`x_s_002`, at 10,20) with its top rim filleted by 3, the second (`x_s_004`, at 100,20) plain ----
const posts = read("two-posts-rounds-in_2977.cad.json");
const POST_END = "x_s_002:end", MINE = "x_s_002", OTHER = "x_s_004";
const [POST_HIGH, END_PULL] = [30, 5];
/** the highest point of a body of the model, by its name */
const topOf = (s: Session, id: string): number => s.outcome.kernel!.bodies!.find((b) => b.id === id)!.max[2]!;

test("a turn or a scale of ANOTHER body between the round and the pull does not change the pull: it is made by the distance it says (`in_2992`)", () => {
  // (brought up to date, `in_2997`: the pull is now put in front of the round and of the other body's turn or scale, which stays as it stood; until then it stood where it was made, after them, on the
  // rounded body, where the kernel refused it ("this face cannot be moved by itself": the rim's torus beside it), question 2 of `in_2977`. The distance is still the step's own.)
  for (const [type, params] of [["rotate", { axis: 0, value: 20, body: OTHER }], ["scale", { axis: 0, value: 2, body: OTHER }]] as const) {
    const placed = built(posts.commands, [(all) => placing(posts, all, "s_050", type, params)]);
    const now = openIn(posts, [...placed, pullOf(posts, placed, "s_051", POST_END, END_PULL, { fbody: MINE })]);
    assert.deepEqual(now.outcome.errors, {}, `${type}: made`);
    assert.deepEqual(model(now).slice(-3), ["x_s_051:faceExtend", "x_s_005:edgeMod", "x_s_050:transform"], `${type}: the pull before the round and the other body's ${type}`);
    const op = buildGraph(scene(now)).graph.ops.find((o) => o.id === "x_s_051") as unknown as { distance: number; ref: { moved?: boolean } };
    assert.equal(op.distance, END_PULL, "the distance is not divided by the other body's scale");
    assert.equal(op.ref.moved, true, "the step is found by its name only, as every pull put in front of a move or a turn is");
    assert.ok(Math.abs(topOf(now, MINE) - (POST_HIGH + END_PULL)) < PLACE_NOISE, `${type}: the filleted post is ${END_PULL} mm taller: ${topOf(now, MINE)}`);
    // the same model with the pull made first, then the other body's step
    sameBody(now, openIn(posts, [...posts.commands, pullOf(posts, posts.commands, "s_051", POST_END, END_PULL, { fbody: MINE }), placed[placed.length - 1]!]), `${type}: against the pull made first`);
  }
});

test("a turn or a scale of the face's OWN body alone is stepped over; the distance is taken on the scaled body (`in_2992`)", () => {
  const SCALE = 2;
  for (const [type, params, k] of [["rotate", { axis: 0, value: 20, body: MINE }, 1], ["scale", { axis: 0, value: SCALE, body: MINE }, SCALE]] as const) {
    const placed = built(posts.commands, [(all) => placing(posts, all, "s_050", type, params)]);
    const now = openIn(posts, [...placed, pullOf(posts, placed, "s_051", POST_END, END_PULL, { fbody: MINE })]);
    assert.deepEqual(now.outcome.errors, {}, `${type}: made`);
    assert.deepEqual(model(now).slice(-3), ["x_s_051:faceExtend", "x_s_005:edgeMod", "x_s_050:transform"], `${type}: the pull before the round and the ${type}`);
    const op = buildGraph(scene(now)).graph.ops.find((o) => o.id === "x_s_051") as unknown as { distance: number };
    assert.equal(op.distance, END_PULL / k);
    // the same model with the pull made first (by the distance on the body before the scale)
    sameBody(now, openIn(posts, [...posts.commands, pullOf(posts, posts.commands, "s_051", POST_END, END_PULL / k, { fbody: MINE }), ...placed.slice(posts.commands.length).map(given)]), `${type}: against the pull made first`);
  }
});

test("two bodies turned so that each stands where the other stood: the pull by name is made on the body that has the face (`in_2992`)", () => {
  // (the pull is made before the turn, where the point it carries is in the other body's place; a step that does not say its body)
  const turned = built(posts.commands, [(all) => placing(posts, all, "s_050", "rotate", { axis: 2, value: 180 })]);
  const now = openIn(posts, [...turned, pullOf(posts, turned, "s_051", POST_END, END_PULL)]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.ok(Math.abs(topOf(now, MINE) - (POST_HIGH + END_PULL)) < PLACE_NOISE, `the filleted post is ${END_PULL} mm taller: ${topOf(now, MINE)}`);
  assert.ok(Math.abs(topOf(now, OTHER) - POST_HIGH) < PLACE_NOISE, `the other post is as it was: ${topOf(now, OTHER)}`);
  sameBody(now, openIn(posts, [...posts.commands, pullOf(posts, posts.commands, "s_051", POST_END, END_PULL), ...turned.slice(posts.commands.length).map(given)]), "against the pull made first");
});

// ---- after review (`in_2992`): a round made after the turn, and a pull put in front of the rounds that the kernel refuses ----
/** A fillet or a chamfer of the edge of that lasting name as the page records it on the model so far: the edge's two ends and its middle as the body has them now, and the name. */
const roundOf = (file: File, commands: Command[], id: string, name: string, mode: "fillet" | "chamfer", value: number): Command => {
  const e = (openIn(file, commands).outcome.kernel!.edgeNames ?? []).find((x) => x.name === name) as unknown as { a: number[]; b: number[]; mid: number[] } | undefined;
  assert.ok(e, `the body has the edge ${name}`);
  const at = (v: number[]): string => v.map((x) => Math.round(x * PART_PLACES) / PART_PLACES).join(",");
  return { type: "addStep", step: { id, type: "edgeMod", parts: [`b/body/e@${at(e.a)}~${at(e.b)}~${at(e.mid)}`], params: { mode, value, enames: name } } } as unknown as Command;
};
/** a place in the name of a part of the body is written to six places of a mm, as the page writes it */
const PART_PLACES = 1e6;
/** the block's other upright edge on the side the filleted one is on (between the sides `s2` and `s3`), and the rod's bottom rim */
const SECOND_EDGE = "x_s_015:side:d/e_001.s2|x_s_015:side:d/e_001.s3", ROD_BOTTOM_RIM = "x_s_003:side:d/e_001.k#1|x_s_003:start";
const [BOTTOM_PULL, BOTTOM_ROUND, END_OUT] = [3, 3, 8]; // (the rod's bottom pulled out, its new rim rounded, and the pull of its top end that the kernel refuses)

test("a second round made after the turn (round, turn, round, and with a further turn after it), then the top pulled: the pull goes in front of both rounds and the turns, no post grows (`in_2992`, after review)", () => {
  const twice = built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT), (all) => roundOf(post, all, "s_200", SECOND_EDGE, "fillet", FILLET)]);
  for (const turned of [twice, built(twice, [(all) => placing(post, all, "s_103", "rotate", SECOND_TILT)])]) {
    const now = openIn(post, [...turned, pullOf(post, turned, "s_110", TOP, TOP_PULL)]);
    assert.deepEqual(now.outcome.errors, {}, "made");
    assert.deepEqual(now.outcome.skipped ?? {}, {}, "no round left out");
    const stood = turned.slice(BLOCK_ROUNDED).map((c) => `x_${stepOf(c)!.id}:${stepOf(c)!.type === "edgeMod" ? "edgeMod" : "transform"}`);
    assert.deepEqual(model(now), ["x_s_015:extrude", "x_s_110:faceExtend", "x_s_016:edgeMod", ...stood], "the pull, then the rounds and the turns in the order they stood (the pull stood after the turn and the first round)");
    // the same model with both rounds and the pull made on the upright block, then the turns about the points they had
    const upright = built(block(), [(all) => roundOf(post, all, "s_200", SECOND_EDGE, "fillet", FILLET)]);
    sameBody(now, openIn(post, [...upright, pullOf(post, upright, "s_110", TOP, TOP_PULL), ...turned.filter(isPlacing).map(given)]), "against the rounds and the pull made before the turns");
    const want = (LONG * WIDE - 2 * filletGap(FILLET)) * (HIGH + TOP_PULL);
    assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `the block that tall with two filleted edges: ${vol(now)} against ${want} (was 48 256.637: two posts on the corners)`);
    assert.equal(flats(now).length, 6, "six flat faces: no end of a post beside the top");
  }
});

test("a pull put in front of the rounds and the turn that the kernel refuses: that step alone is in error, and the body stays rounded and turned (`in_2992`, after review)", () => {
  // a rod with its top rim rounded, its bottom pulled out by a step with no name (which no pull is put in front of), the new bottom rim rounded: a pull of the top end is put in front of the bottom round
  // only, on a body that has the top round, and is refused (the round is a ring, which cannot be carried on). The round and the turn after the pull were in error with it, and with a turn about a given point
  // the body shown was the upright one without the bottom round.
  const twoRounds = built(rounded(), [(all) => pullOf(rod, all, "s_100", ROD_START, BOTTOM_PULL, {}, ["fname", "early"]), (all) => roundOf(rod, all, "s_101", ROD_BOTTOM_RIM, "fillet", BOTTOM_ROUND)]);
  const turn: Make = (all) => placing(rod, all, "s_102", "rotate", { axis: 0, value: -30 });
  for (const [what, base] of [["turned about the middle of the body", built(twoRounds, [turn])], ["turned about a given point", built(twoRounds, [turn]).map(given)], ["never turned", twoRounds]] as const) {
    const was = openIn(rod, base);
    assert.deepEqual(was.outcome.errors, {}, `${what}: the model before the pull is made`);
    const now = openIn(rod, [...base, pullOf(rod, base, "s_103", ROD_END, END_OUT)]);
    assert.deepEqual(Object.keys(now.outcome.errors), ["s_103"], `${what}: only the pull is in error (the round and the turn after it were too)`);
    assert.match(now.outcome.errors["s_103"] ?? "", /cannot be moved by itself/, "in the kernel's own words");
    sameBody(now, was, `${what}: the model without the pull`);
    assert.equal(faces(now).filter((f) => f.surface === "TORUS").length, 2, `${what}: both rounds are on it`);
  }
});
