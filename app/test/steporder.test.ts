// The order the steps are made in when rounds are put last (`floatRounds` in `compiler/graph.ts`, `dec_rounds_belong_to_edges` stage 2), mended after `in_2997` ("Fix the rest first"): what was left open
// by `in_2951` (the four looked at: a move going in front by itself, a hole put in front of a fillet it cuts, rounds of separate parts tried together), by `in_2977` (question 2: another body's turn between
// the rounds and a named pull), by `in_2992` (open item ii: a pull that leaves no body put the fillet and the turn in error) and rows 10 and 26 of `docs/reviews/modelling_session_2026-12-17.md`.
// Written to be run in a testing session; not run when written (`in_1773`). The numbers "seen" were read in scratch replays through the kernel when this was written, with the change and without it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { planPieces } from "../src/compiler/kernel/pieces.ts";
import type { KernelGraph } from "../src/compiler/kernel/adapter.ts";
import { openSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";
import { drawCircle, drawRectangle } from "../src/operation/build.ts";
import { buildGraph, isAside } from "../src/compiler/graph.ts";
import { graphOf, LEAVES_NO_BODY } from "../src/compiler/compile.ts";
import { assembly } from "./pieceshelp.ts";

await kernel.init();

/** mm3 between two ways of building one body (a step made where the list has it, and the same step made first), and between a body and its volume by arithmetic: seen 0 to 2e-11 of 355 596. What is guarded against is 14.6 mm3 (the bulge beside a hole) and more. */
const BUILD_NOISE = 1e-3;
/** mm a side of a body's box may differ by between two builds: seen 0 to 1e-13. What is guarded against is millimetres (a wall that did not grow, a body that was not moved). */
const PLACE_NOISE = 1e-6;
/** mm3 a saved file's volume may differ by from the one read when this was written: the kernel's own answer for one file differs by up to 2e-6 from run to run where a hollow is offset; these files have none and were the same to the last digit. */
const SAME_FILE = 1e-5;

type File = { format: string; version: number; base: unknown; commands: Command[]; cursor: number };
type Params = Record<string, string | number>;
const read = (name: string): File => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as File;
const openIn = (file: File, commands: Command[]): Session => (openSession(kernel, JSON.stringify({ ...file, commands, cursor: commands.length })) as unknown as { value: Session }).value;
const vol = (s: Session): number => s.outcome.kernel!.volume!;
const box = (s: Session): number[] => [...s.outcome.kernel!.bbox!.min, ...s.outcome.kernel!.bbox!.max];
const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
/** the ops of the model's graph as it is first asked (the rounds last), without sketches and without the ops made beside the model, as `<id>:<type>` */
const asked = (s: Session): string[] => buildGraph(scene(s)).graph.ops.filter((o) => o.type !== "sketch" && !isAside(o.id)).map((o) => `${o.id}:${o.type}`);
/** the steps of the answer that is used (the rounds last, or the list's own order when that one had fewer troubles), in the order they were made */
const used = (s: Session): string[] => s.outcome.kernel!.ops.filter((o) => !o.id.startsWith("s_") && !isAside(o.id)).map((o) => o.id);
const opOf = <T>(s: Session, id: string): T => buildGraph(scene(s)).graph.ops.find((o) => o.id === id) as unknown as T;
const sameBody = (a: Session, b: Session, what: string): void => {
  assert.ok(Math.abs(vol(a) - vol(b)) < BUILD_NOISE, `${what}: the same volume, ${vol(a)} against ${vol(b)}`);
  const [p, q] = [box(a), box(b)];
  for (let i = 0; i < p.length; i++) assert.ok(Math.abs(p[i]! - q[i]!) < PLACE_NOISE, `${what}: the same box, ${p} against ${q}`);
  assert.equal(s_faces(a), s_faces(b), `${what}: as many faces`);
};
const s_faces = (s: Session): number => (s.outcome.kernel!.faces ?? []).length;
/** a pull of the flat face of that lasting name as the page records it on the model so far (its plane and a point of it as the body has them now, the name, `extend`, `early`) */
const pullOf = (file: File, commands: Command[], id: string, name: string, depth: number, more: Params = {}): Command => {
  const m = openIn(file, commands).outcome.kernel!.faceNames!.find((x) => x.name === name);
  assert.ok(m, `the body has the face ${name}`);
  return { type: "addStep", step: { id, type: "pushPull", parts: [], params: { depth, nx: m.n[0]!, ny: m.n[1]!, nz: m.n[2]!, fd: dot(m.n, m.c), px: m.c[0]!, py: m.c[1]!, pz: m.c[2]!, fname: name, extend: 1, early: 1, ...more } } } as unknown as Command;
};
/** a move, turn or scale as the page records it: a turn or a scale about the middle of the box of the body it is of, kept relative to it (`rx`) */
const placing = (file: File, commands: Command[], id: string, type: "rotate" | "move" | "scale", params: Params): Command => {
  if (type === "move") return { type: "addStep", step: { id, type, parts: ["b/body/o"], params: { ...params, follow: 1 } } } as unknown as Command;
  const k = openIn(file, commands).outcome.kernel!;
  const own = params.body ? k.bodies!.find((b) => b.id === params.body)! : k.bbox!;
  const at = [0, 1, 2].map((i) => (own.min[i]! + own.max[i]!) / 2);
  return { type: "addStep", step: { id, type, parts: ["b/body/o"], params: { ...params, px: at[0]!, py: at[1]!, pz: at[2]!, follow: 1, rx: 0, ry: 0, rz: 0 } } } as unknown as Command;
};
/** a hole through the block: a circle drawn on the ground plane at `at`, cut upward through the body */
const HOLE_DEEP = 30;
const holed = (s: Session, id: string, at: [number, number], r: number): Session => {
  const c = drawCircle(scene(s), "w/XY" as never, [at[0], at[1], 0], r);
  return run(run(s, c.command), { type: "addStep", step: { id, type: "extrude", parts: [c.circle], params: { depth: HOLE_DEEP, cut: "1" } } } as never);
};

// ---- (A) two bodies: two posts of radius 20 and height 30, the first (`x_s_002`, at 10,20) with its top rim filleted by 3, the second (`x_s_004`, at 100,20) plain ----
const posts = read("two-posts-rounds-in_2977.cad.json");
const MINE = "x_s_002", OTHER = "x_s_004", WALL = "x_s_002:side:d/e_001.k";
const [POST_R, WALL_PULL, OTHER_SCALE] = [20, 4, 2];
/** the pull of the first post's wall by its lasting name, as the page records it (the numbers are the wall's as the file has it: they do not change when the other post is moved) */
const wallPull = (id: string, depth: number): Command => ({ type: "addStep", step: { id, type: "pushPull", parts: [], params: { depth, cax: 2, ccx: 10, ccy: 20, ccz: 0, cr: POST_R, clo: 0, chi: 27, cconvex: 1, fname: WALL, fbody: MINE, extend: 1, early: 1 } } }) as unknown as Command;
const bodyOf = (s: Session, id: string) => s.outcome.kernel!.bodies!.find((b) => b.id === id)!;

test("another body's turn, move or scale between the round and a named wall's pull is stepped over: the pull is made before the round, by the distance it says, and the other body's step stays as it stood (`in_2997`, question 2 of `in_2977`)", () => {
  // (before: the pull stood after the other body's turn or scale, on the rounded body. Seen: 91 702.714156 after a turn or a move, 355 596.497058 after a scale by 2, each the same as the pull made first)
  for (const [type, params, seen] of [["rotate", { axis: 0, value: 20, body: OTHER }, 91702.71415607285], ["move", { axis: 0, value: 15, body: OTHER }, 91702.71415607283], ["scale", { axis: 0, value: OTHER_SCALE, body: OTHER }, 355596.49705761543]] as const) {
    const placed = [...posts.commands, placing(posts, posts.commands, "s_050", type, params)];
    const now = openIn(posts, [...placed, wallPull("s_051", WALL_PULL)]);
    assert.deepEqual(now.outcome.errors, {}, `${type}: made`);
    assert.equal(now.outcome.skipped, undefined, `${type}: the rim's fillet is made on the pulled post`);
    assert.deepEqual(asked(now).slice(-3), ["x_s_051:cylRadius", "x_s_005:edgeMod", "x_s_050:transform"], `${type}: the pull, the round, the other body's ${type}`);
    const op = opOf<{ delta: number; apart?: { body: string; scale: number }[] }>(now, "x_s_051");
    assert.equal(op.delta, WALL_PULL, `${type}: the distance is the step's own`);
    assert.deepEqual(op.apart, type === "scale" ? [{ body: OTHER, scale: OTHER_SCALE }] : undefined, `${type}: only a scale is told to the kernel, which divides the distance if that scale turns out to act on this body`);
    const mine = bodyOf(now, MINE);
    assert.ok(Math.abs(mine.max[0]! - mine.min[0]! - 2 * (POST_R + WALL_PULL)) < PLACE_NOISE, `${type}: the post is ${WALL_PULL} mm wider all round: ${mine.min} to ${mine.max}`);
    sameBody(now, openIn(posts, [...posts.commands, wallPull("s_051", WALL_PULL), placed[placed.length - 1]!]), `${type}: against the pull made before the other body's step`);
    assert.ok(Math.abs(vol(now) - seen) < BUILD_NOISE, `${type}: ${vol(now)} against ${seen}`);
  }
});

// ---- a block 60 x 40 x 20 whose upright edge at (30, 20) is filleted by 5, by its lasting name ----
const post = read("modelling-tilted-top-post-in_2991.cad.json");
const [LONG, WIDE, HIGH, FILLET] = [60, 40, 20, 5];
const TOP = "x_s_015:end", FRONT = "x_s_015:side:d/e_001.s0";
const BLOCK_BARE = 4, BLOCK_ROUNDED = 5; // (how many of the file's commands make the block, and the block with its fillet)
const filletGap = (r: number): number => r * r * (1 - Math.PI / 4);
const block = (): Command[] => post.commands.slice(0, BLOCK_ROUNDED);
const BLOCK_VOLUME = (LONG * WIDE - filletGap(FILLET)) * HIGH;

test("one body, and a scale that names a body: the kernel knows whether it acts on the pulled face's body; it divides the pull's distance when the one body left is the body named, and leaves it when the scale is in error (`in_2997`)", () => {
  // (two names are no proof of two bodies. The scale names the block and the pull says another body for its face, as a file made under the fault of row 4 has it: the kernel scales the one body left, so the
  // distance is divided. Seen: 440 612.831552 both ways. A scale that names a body the model has not is in error since the names went by body, "that body is not there any more", row 5: it scales nothing,
  // so the pull is by the distance it says. Seen before the mend of the targeted tests of `in_3012`: the pull halved, 55 076.603944, for a scale that was not made.)
  const [SCALE, PULL] = [2, 6];
  const scaleOf = (body?: string): Command => ({ type: "addStep", step: { id: "s_040", type: "scale", parts: ["b/body/o"], params: { axis: 0, value: SCALE, px: 0, py: 0, pz: 0, ...(body ? { body } : {}) } } }) as unknown as Command;
  const BLOCK = "x_s_015";
  const made = ([[undefined, BLOCK], [BLOCK, "x_was"]] as const).map(([body, fbody]) => { const scaled = [...block(), scaleOf(body)]; return openIn(post, [...scaled, pullOf(post, scaled, "s_041", TOP, PULL, { fbody })]); });
  const [whole, named] = [made[0]!, made[1]!];
  assert.equal(opOf<{ distance: number }>(whole, "x_s_041").distance, PULL / SCALE, "a scale of the whole model: the graph divides");
  assert.equal(opOf<{ distance: number }>(named, "x_s_041").distance, PULL, "a scale that names another body than the pull says: the graph leaves the distance and tells the kernel of the scale");
  for (const s of made) assert.deepEqual(s.outcome.errors, {}, "made");
  sameBody(named, whole, "the kernel divided: the same body as with a scale of the whole model");
  const want = (LONG * WIDE - filletGap(FILLET)) * (HIGH + PULL / SCALE) * SCALE ** 3;
  assert.ok(Math.abs(vol(named) - want) < BUILD_NOISE, `${vol(named)} against ${want}`);
  // a scale that names a body the model has not
  const lost = [...block(), scaleOf("x_nope")];
  const none = openIn(post, [...lost, pullOf(post, lost, "s_041", TOP, PULL, { fbody: BLOCK })]);
  assert.deepEqual(none.outcome.errors, { s_040: "that body is not there any more" }, "the scale alone is in error");
  assert.equal(opOf<{ distance: number }>(none, "x_s_041").distance, PULL, "the graph leaves the distance");
  const unscaled = (LONG * WIDE - filletGap(FILLET)) * (HIGH + PULL);
  assert.ok(Math.abs(vol(none) - unscaled) < BUILD_NOISE, `the block as drawn, its top ${PULL} mm higher: ${vol(none)} against ${unscaled}`);
});

// ---- (D) a pull put in front of the rounds that leaves no body ----
test("the top pushed in by the body's height or more, on a rounded block and on one turned after: the pull alone is in error and the model stays as it stood (`in_2997`, open item ii of `in_2992`)", () => {
  // (before: the body was gone and the errors stood on the fillet, "an earlier step cut the whole body away", and on the turn, "upstream x_s_016 failed")
  const turned = [...block(), placing(post, block(), "s_030", "rotate", { axis: 0, value: 25 })];
  for (const [what, before] of [["never turned", block()], ["turned", turned]] as const) {
    const was = openIn(post, before);
    for (const depth of [-HIGH, -HIGH - 5]) {
      const now = openIn(post, [...before, pullOf(post, before, "s_031", TOP, depth)]);
      assert.deepEqual(now.outcome.errors, { s_031: LEAVES_NO_BODY }, `${what}, ${depth}: the pull says so, and neither the fillet nor the turn is in error`);
      sameBody(now, was, `${what}, ${depth}: the model without the pull`);
    }
  }
  assert.ok(Math.abs(vol(openIn(post, turned)) - BLOCK_VOLUME) < BUILD_NOISE, "(the block, rounded and turned)");
});

test("a second pull made after the one that left no body is made on the model without it (`in_2997`)", () => {
  const SIDE_PULL = 3;
  const turned = [...block(), placing(post, block(), "s_030", "rotate", { axis: 0, value: 25 })];
  const gone = [...turned, pullOf(post, turned, "s_031", TOP, -HIGH)];
  const now = openIn(post, [...gone, pullOf(post, turned, "s_033", FRONT, SIDE_PULL)]);
  assert.deepEqual(now.outcome.errors, { s_031: LEAVES_NO_BODY }, "only the first pull is in error");
  // (the front face is 60 x 20, the fillet not on it: seen 51 492.699082)
  assert.ok(Math.abs(vol(now) - (BLOCK_VOLUME + LONG * HIGH * SIDE_PULL)) < BUILD_NOISE, `${vol(now)}`);
});

// ---- (E1) a move of the whole body does not go in front of the rounds by itself ----
const MOVE = 7;
const moved = (id: string): Command => placing(post, [], id, "move", { axis: 0, value: MOVE });
/** the block with its fillet found by where its edge was, as a file from before lasting names has it */
const unnamed = (): Command[] => block().map((c) => (c.type === "addStep" && c.step.type === "edgeMod" ? ({ ...c, step: { ...c.step, params: Object.fromEntries(Object.entries(c.step.params).filter(([k]) => k !== "enames")) } } as Command) : c));

test("a whole-body move made after a round stays where it stands: the round is not made again on the moved body (`in_2997`, `in_2951` (1))", () => {
  for (const [what, before] of [["a fillet with a lasting name", block()], ["a fillet found by its place", unnamed()]] as const) {
    const now = openIn(post, [...before, moved("s_040")]);
    assert.deepEqual(asked(now), ["x_s_015:extrude", "x_s_016:edgeMod", "x_s_040:transform"], `${what}: the round, then the move`);
    assert.deepEqual(now.outcome.errors, {}, what);
    assert.equal(now.outcome.skipped, undefined, `${what}: the round is made`);
    assert.ok(Math.abs(vol(now) - BLOCK_VOLUME) < BUILD_NOISE, `${what}: ${vol(now)} against ${BLOCK_VOLUME}`);
    assert.ok(Math.abs(box(now)[0]! - (-LONG / 2 + MOVE)) < PLACE_NOISE && Math.abs(box(now)[3]! - (LONG / 2 + MOVE)) < PLACE_NOISE, `${what}: moved by ${MOVE}: ${box(now)}`);
  }
});

test("the owner's file of a fillet and ten moves keeps its fillet and its volume (`in_2997`, `in_2951` (1): `rotate-weird`)", () => {
  // (before: the fillet with no lasting names was looked for on the moved body, made as a region, then lost: 5 504.728343 with "line not found". Seen now: 5 471.221934, as before the first move)
  const file = read("rotate-weird.cad.json");
  const now = openIn(file, file.commands);
  assert.equal(now.outcome.skipped, undefined, "the fillet is made");
  assert.deepEqual(now.outcome.errors, {});
  assert.ok(Math.abs(vol(now) - 5471.22193441753) < BUILD_NOISE, `${vol(now)}`);
});

test("a figure-made step after a round and a move takes the move in front with it when the round has a lasting name, and stays after a round found by its place (`in_2997`, `in_2845`)", () => {
  const HOLE_R = 3;
  const want = BLOCK_VOLUME - Math.PI * HOLE_R * HOLE_R * HIGH;
  const named = holed(openIn(post, [...block(), moved("s_040")]), "s_041", [0, 0], HOLE_R);
  assert.deepEqual(asked(named), ["x_s_015:extrude", "x_s_040:transform", "x_s_041:extrude", "x_s_016:edgeMod"], "the move, the hole on the moved body, the round");
  const byPlace = holed(openIn(post, [...unnamed(), moved("s_040")]), "s_041", [0, 0], HOLE_R);
  assert.deepEqual(asked(byPlace), ["x_s_015:extrude", "x_s_016:edgeMod", "x_s_040:transform", "x_s_041:extrude"], "as the list has it");
  for (const s of [named, byPlace]) {
    assert.deepEqual(s.outcome.errors, {});
    assert.equal(s.outcome.skipped, undefined, "the round is made");
    assert.ok(Math.abs(vol(s) - want) < BUILD_NOISE, `${vol(s)} against ${want}`);
  }
});

// ---- (E2) a step put in front of a round that makes something within the round's reach ----
test("a hole drilled beside a fillet that reaches it is made after the fillet, as the person made it: no bulge beside the hole (`in_2997`, row 10 of the modelling session, `in_2951` (2))", () => {
  // (before: the hole was put in front, the kernel's fillet bulged beside it: 22 923.823884 with a free-form face. Seen now: 22 909.257083, the list's own order)
  const file = read("modelling-fillet-after-hole-in_2991.cad.json");
  const now = openIn(file, file.commands);
  assert.deepEqual(used(now), ["x_s_015", "x_s_016", "x_s_020"], "the fillet, then the hole");
  assert.deepEqual(now.outcome.errors, {});
  assert.equal((now.outcome.kernel!.faces ?? []).filter((f) => (f as { surface?: string }).surface === "BSPLINE_SURFACE").length, 0, "no free-form face: the round is a cylinder");
  const plain = kernel.evaluate(buildGraph(scene(now), undefined, true).graph);
  assert.ok(Math.abs(vol(now) - plain.volume!) < BUILD_NOISE, `${vol(now)} against the list's own order ${plain.volume}`);
  assert.ok(Math.abs(vol(now) - 22909.257082866086) < SAME_FILE, `${vol(now)}`);
});

test("a hole whose mouth touches the line where a fillet ends: the fillet is the smooth round it was made as, and nothing is said of it (`in_2997`, row 26 of the modelling session)", () => {
  // (before: with the hole put in front the kernel's round could not be made, a region was, and the bar said "could not be made as a smooth round")
  const file = read("modelling-preview-message-in_2991.cad.json");
  const now = openIn(file, file.commands);
  assert.deepEqual(used(now), ["x_s_015", "x_s_016", "x_s_020"], "the fillet, then the hole");
  assert.equal(now.outcome.notes, undefined, "no note");
  assert.deepEqual(now.outcome.errors, {});
  assert.ok(Math.abs(vol(now) - 23530.044257124355) < SAME_FILE, `${vol(now)}`);
});

test("a file made before the rounds were put last, with a hole whose mouth cuts a fillet's edge and whose wall the fillet meets further on, opens as it was made (`in_2997`, `in_2951` (2): model_64)", () => {
  // (before: 7 844.811912, the region round following the hole's mouth. `push-through-in_2071`, of the same family, is not among them any more (after review): there the hole only cuts the edge, its wall
  // touches the edge and nothing the round made meets it elsewhere, so the round is made after the hole as before `in_2997`, 9 494.488985, which `flatpull.test.ts` holds)
  const name = "hole-end-d-in_2292.cad.json", seen = 8017.184759828853;
  const file = read(name), now = openIn(file, file.commands);
  assert.deepEqual(now.outcome.errors, {}, name);
  assert.ok(used(now).indexOf("x_s_010") < used(now).indexOf("x_s_014"), `${name}: the fillet before the hole`);
  assert.ok(Math.abs(vol(now) - seen) < SAME_FILE, `${name}: ${vol(now)} against ${seen}`);
});

test("a hole out of a fillet's reach is still made before it, and one across the round is made after it (`in_2997`)", () => {
  const far = holed(openIn(post, block()), "s_041", [0, 0], 3);
  assert.deepEqual(used(far), ["x_s_015", "x_s_041", "x_s_016"], "the hole, then the round");
  assert.ok(Math.abs(vol(far) - (BLOCK_VOLUME - Math.PI * 9 * HIGH)) < BUILD_NOISE, `${vol(far)}`);
  // (a hole of radius 1.5 at (28, 18), in the corner the fillet takes away: seen 47 781.861300; the block with that hole and no fillet is 47 858.628331)
  const across = holed(openIn(post, block()), "s_041", [28, 18], 1.5);
  assert.deepEqual(used(across), ["x_s_015", "x_s_016", "x_s_041"], "the round, then the hole");
  assert.deepEqual(across.outcome.errors, {});
  const plain = kernel.evaluate(buildGraph(scene(across), undefined, true).graph);
  assert.ok(Math.abs(vol(across) - plain.volume!) < BUILD_NOISE, `${vol(across)} against the list's own order ${plain.volume}`);
  assert.ok(Math.abs(vol(across) - 47781.861299859294) < BUILD_NOISE, `${vol(across)}`);
});

// ---- after review of `in_2997`: only the round and the step it met change places; nearness alone is nothing ----
/** a pull of the flat face of that name on the model as it is, as the page writes it after a hole: by the name, not marked as made before the rounds */
const latePull = (s: Session, id: string, name: string, depth: number): Command => {
  const m = s.outcome.kernel!.faceNames!.find((x) => x.name === name);
  assert.ok(m, `the body has the face ${name}`);
  return { type: "addStep", step: { id, type: "pushPull", parts: [], params: { depth, nx: m.n[0]!, ny: m.n[1]!, nz: m.n[2]!, fd: dot(m.n, m.c), px: m.c[0]!, py: m.c[1]!, pz: m.c[2]!, fname: name, extend: 1 } } } as unknown as Command;
};

test("a hole near a fillet's edge that the round does not meet stays in front of it, and a pull made after it is made before the round (`in_2997`, after review)", () => {
  // (a hole of radius 2 at (26, 16): 3.66 mm from the filleted edge at (30, 20), inside the arc of the fillet of 5. As first built, nearness sent the whole model to the list's own order, where the top's
  // pull was made on the rounded body: 47 839.292007 with a stub standing on the top, no error and no word. Seen now 54 787.577420, the body by arithmetic.)
  const [HOLE_R, TOP_PULL] = [2, 3];
  const drilled = BLOCK_VOLUME - Math.PI * HOLE_R * HOLE_R * HIGH;
  const inArc = holed(openIn(post, block()), "s_041", [26, 16], HOLE_R);
  assert.deepEqual(used(inArc), ["x_s_015", "x_s_041", "x_s_016"], "the hole, then the round");
  assert.ok(Math.abs(vol(inArc) - drilled) < BUILD_NOISE, `${vol(inArc)} against ${drilled}`);
  const pulled = run(inArc, latePull(inArc, "s_042", TOP, TOP_PULL));
  assert.deepEqual(pulled.outcome.errors, {});
  assert.deepEqual(used(pulled), ["x_s_015", "x_s_041", "x_s_042", "x_s_016"], "the hole, the pull, then the round");
  const want = (drilled * (HIGH + TOP_PULL)) / HIGH;
  assert.ok(Math.abs(vol(pulled) - want) < BUILD_NOISE, `${vol(pulled)} against ${want}`);
  assert.equal(s_faces(pulled), s_faces(inArc), "as many faces: nothing stands on the top");
});

test("a round follows its edge when a later step makes the edge longer (`in_2997`, after review; `dec_rounds_belong_to_edges` stage 2)", () => {
  // (the block made 10 mm taller by its own rectangle drawn on the ground and extruded past the top. As first built, the new faces lay within the round's size of its edge, the round was taken as
  // having run into them and was made first: it stopped at the old top, 71 892.699082. Seen now 71 839.048623: the round along the whole height.)
  const TALL = 30;
  const s0 = openIn(post, block());
  const r = drawRectangle(scene(s0), "w/XY" as never, [-LONG / 2, -WIDE / 2, 0], [LONG / 2, WIDE / 2, 0], [1, 0, 0], [0, 1, 0]);
  const tall = run(run(s0, r.command), { type: "addStep", step: { id: "s_043", type: "extrude", parts: r.lines, params: { depth: TALL, mode: "add" } } } as never);
  assert.deepEqual(tall.outcome.errors, {});
  assert.deepEqual(used(tall), ["x_s_015", "x_s_043", "x_s_016"], "the taller block, then the round");
  const want = (LONG * WIDE - filletGap(FILLET)) * TALL;
  assert.ok(Math.abs(vol(tall) - want) < BUILD_NOISE, `${vol(tall)} against ${want}`);
});

test("a round the kernel says met a hole is kept in front of it when a pull of a flat face stands after the hole: the pull goes in front of both (`in_3017`; before, `in_2997` after review, the model was ordered as before)", () => {
  // (row 10's file, then the side beside the fillet pushed in by 2, as the page writes it. Until `in_3017` a pull after the hole sent the round back behind the hole, since the pull would have been made
  // on the rounded body or had to go in front of the hole, the owner's open question then: the hole, the pull, the round, 22 128.380314 with the bulge beside the hole. The owner took the
  // recommendation (`in_3017`): the pull goes in front of the cut, which stays what it was (`test/pullpastcut.test.ts`). Seen now 22 128.381719, the body got by pushing the side before the hole.)
  const file = read("modelling-fillet-after-hole-in_2991.cad.json");
  const drilled = openIn(file, file.commands);
  const now = run(drilled, latePull(drilled, "s_050", "x_s_015:side:d/e_001.s1", -2));
  assert.deepEqual(now.outcome.errors, {});
  assert.deepEqual(used(now), ["x_s_015", "x_s_050", "x_s_016", "x_s_020"], "the pull, the round, then the hole");
  assert.ok(Math.abs(vol(now) - 22128.381719) < BUILD_NOISE, `${vol(now)}`);
});

test("two pulls put in front that together take the whole body: the second is the one left out, and the model stays as the first left it (`in_2997`, after review)", () => {
  // (as first built the first was blamed: of the top pushed in 5 and then 15 on the block 20 high, the pull of 5 was in error and the model became the block 5 high, 11 973.174770, a body that never was)
  const turned = [...block(), placing(post, block(), "s_030", "rotate", { axis: 0, value: 25 })];
  for (const [what, before] of [["never turned", block()], ["turned", turned]] as const) {
    for (const [first, second] of [[-5, -15], [-12, -8], [5, -25]] as const) {
      const one = [...before, pullOf(post, before, "s_031", TOP, first)];
      const was = openIn(post, one);
      const now = openIn(post, [...one, pullOf(post, one, "s_032", TOP, second)]);
      assert.deepEqual(now.outcome.errors, { s_032: LEAVES_NO_BODY }, `${what}, ${first} then ${second}: the second pull says so, and the first is made`);
      sameBody(now, was, `${what}, ${first} then ${second}: the model with the first pull`);
      const want = (BLOCK_VOLUME * (HIGH + first)) / HIGH;
      assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${what}, ${first} then ${second}: ${vol(now)} against ${want}`);
    }
  }
});

// ---- (E3) rounds of separate parts ----
test("the rounds of separate parts of an assembly are not tried together, so the assembly opens part by part (`in_2997`, `in_2951` (3))", () => {
  // (before: a box drawn between two rounds was put in front of them, the two rounds then stood side by side in the list and were tied `together`, and `planPieces` refused the graph)
  const PARTS = 30;
  const g = { ...graphOf(scene(assembly(PARTS))), names: true } as KernelGraph;
  assert.deepEqual(g.ops.filter((o) => (o as { together?: unknown }).together !== undefined).map((o) => o.id), [], "no round is tied to another part's");
  const plan = planPieces(g);
  assert.ok(plan, "the graph is of the kind that is made in pieces");
  assert.equal(plan.pieces.length, PARTS);
});
