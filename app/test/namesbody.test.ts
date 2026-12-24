// A face's lasting name stays with its own body, and a step that names a body that is gone says so (`in_2997`; rows 4, 5, 15 and 17 of `docs/reviews/modelling_session_2026-12-17.md`;
// `dec_stable_reference_mechanism`, `dec_independent_bodies`).
// Before: the kernel gave a name to the nearest face on the name's plane, of any body (`nameFaces`). Of two blocks of one height, the top of the first pulled up left its name's plane to the second
// block's top alone, which took the name: a later pull of the second top was written with the first block's name, and after an edit of the first block both pulls were made on it (row 4); a round on the
// pulled block's edge was not found and left out (row 15). A Move that named a copy of a repeat lifted the one body left when the copies ran into one (row 5). Unlink looked for the round wall by the exact
// name of its first half and gave the body no diameter lock when a hole in the top had left the wall the name of the second half (row 17).
// Written to be run in a testing session; not run when written (`in_1773`, `in_2997`). The numbers "seen" were read in scratch replays through the kernel when this was written, with this change and without it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";
import { linkCommand } from "../src/interaction/linkstate.ts";
import { drawCircle } from "../src/operation/build.ts";

await kernel.init();

/** mm3 a body's volume may differ by from its volume by arithmetic: seen 0 to 1e-9 of 13 800. What is guarded against is 3 000 mm3 and more (a pull made on the other block) and 8.58 mm3 (a round of 2 mm left out of a 10 mm edge). */
const BUILD_NOISE = 1e-3;
/** mm a side of a body's box may differ by: seen 0 to 4e-15. What is guarded against is 15 mm (a body lifted that should have stayed). */
const PLACE_NOISE = 1e-6;

type File = { format: string; version: number; base: unknown; commands: Command[]; cursor: number };
type Params = Record<string, string | number>;
type StepCommand = Extract<Command, { type: "addStep" }>;
const read = (name: string): File => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as File;
const openIn = (file: File, commands: Command[]): Session => (openSession(kernel, JSON.stringify({ ...file, commands, cursor: commands.length })) as unknown as { value: Session }).value;
const bodyOf = (s: Session, id: string): { id: string; min: number[]; max: number[]; volume: number } => {
  const b = s.outcome.kernel!.bodies!.find((x) => x.id === id);
  assert.ok(b, `the model has the body ${id}`);
  return b as unknown as { id: string; min: number[]; max: number[]; volume: number };
};
const volOf = (s: Session, id: string): number => bodyOf(s, id).volume;
const near = (got: number, want: number, what: string, slack = BUILD_NOISE): void => assert.ok(Math.abs(got - want) < slack, `${what}: ${got} against ${want}`);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const step = (id: string, type: string, parts: string[], params: Params): Command => ({ type: "addStep", step: { id, type, parts, params } }) as unknown as Command;
const setDepth = (id: string, depth: number): Command => ({ type: "setStepParams", id, params: { depth } }) as unknown as Command;
/** the place of the face of that lasting name, as the model has it */
const placeOf = (s: Session, name: string): number[] => {
  const m = s.outcome.kernel!.faceNames!.find((x) => x.name === name);
  assert.ok(m, `the model has the face ${name}`);
  return [...m.c];
};
/** what a fillet of radius r takes from a square corner, per mm of the edge */
const filletGap = (r: number): number => r * r * (1 - Math.PI / 4);

// ---- row 4: two blocks 30 by 20 and 8 high (`x_s_015` at the origin, `x_s_030` centred on 0,45), the first top pulled up by 3, the second by 5 ----
const tops = read("modelling-level-tops-swap-in_2991.cad.json");
const [LONG, WIDE, HIGH] = [30, 20, 8];
const [FIRST_PULL, SECOND_PULL] = [3, 5];
const [FIRST, SECOND] = ["x_s_015", "x_s_030"];
/** the height the first block is given in History (the row's edit) */
const FIRST_EDITED = 20;
/** how many of the file's commands make the two blocks and the first pull */
const AFTER_FIRST_PULL = 9;
/** where the file has the second pull */
const SECOND_PULL_AT = 9;
/** the file with its second pull written as the page writes it now: by the second block's own name for its top */
const topsNow = (): Command[] => {
  const all = clone(tops.commands);
  ((all[SECOND_PULL_AT] as StepCommand).step.params as Params).fname = `${SECOND}:end`;
  return all;
};

test("row 4: the top of one of two level blocks pulled up: each top keeps its own name (`in_2997`)", () => {
  const s = openIn(tops, tops.commands.slice(0, AFTER_FIRST_PULL));
  assert.deepEqual(s.outcome.errors, {}, "made");
  const [mine, other] = [placeOf(s, `${FIRST}:end`), placeOf(s, `${SECOND}:end`)];
  near(mine[2]!, HIGH + FIRST_PULL, "the first block's top keeps its name where the pull put it", PLACE_NOISE);
  near(mine[1]!, 0, "on the first block", PLACE_NOISE);
  near(other[2]!, HIGH, "the second block's top keeps its name where it was", PLACE_NOISE);
  near(other[1]!, 45, "on the second block", PLACE_NOISE);
});

test("row 4: both tops pulled, then the first block made taller in History: each block keeps its own pull (`in_2997`)", () => {
  const now = openIn(tops, [...topsNow(), setDepth("s_015", FIRST_EDITED)]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  near(volOf(now, FIRST), LONG * WIDE * (FIRST_EDITED + FIRST_PULL), "the first block, taller, with its own pull (was 16 800: both pulls)");
  near(volOf(now, SECOND), LONG * WIDE * (HIGH + SECOND_PULL), "the second block with its own pull (was 4 800: none)");
});

test("row 4: the file as it was saved, its second pull written with the first block's name: made on the body it says, as saved and after the edit (`in_2997`)", () => {
  // (the step says its body, `fbody`, and the plane and point of the face; the name it has is of a face on another body, so the face is the one its own body has at that plane and point)
  const saved = openIn(tops, tops.commands);
  assert.deepEqual(saved.outcome.errors, {}, "made");
  near(volOf(saved, FIRST), LONG * WIDE * (HIGH + FIRST_PULL), "as saved, the first block (the same before this change)");
  near(volOf(saved, SECOND), LONG * WIDE * (HIGH + SECOND_PULL), "as saved, the second block (the same before this change)");
  const edited = openIn(tops, [...tops.commands, setDepth("s_015", FIRST_EDITED)]);
  assert.deepEqual(edited.outcome.errors, {}, "made");
  near(volOf(edited, FIRST), LONG * WIDE * (FIRST_EDITED + FIRST_PULL), "edited, the first block (was 16 800)");
  near(volOf(edited, SECOND), LONG * WIDE * (HIGH + SECOND_PULL), "edited, the second block (was 4 800)");
});

test("row 4: the second block made lower in History: its own pull goes with its top (`in_2997`)", () => {
  const SECOND_EDITED = 5;
  const now = openIn(tops, [...topsNow(), setDepth("s_030", SECOND_EDITED)]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  near(volOf(now, FIRST), LONG * WIDE * (HIGH + FIRST_PULL), "the first block as it was");
  near(volOf(now, SECOND), LONG * WIDE * (SECOND_EDITED + SECOND_PULL), "the second block, lower, with its pull");
});

// ---- row 15: two blocks 10 by 10 and 6 high, the front top edge of each rounded by 2 ----
const rounds = read("modelling-round-lost-in_2991.cad.json");
const [SIDE, LOW, ROUND] = [10, 6, 2];
/** a pull of a rounded block's top as the page records it (read from the tester's saved file): by the top's name, on its body, marked as made before the rounds */
const topPull = (id: string, body: string, x: number, depth: number): Command =>
  step(id, "pushPull", [`b/body/f@0,0,1,${LOW}~${x},41,${LOW}`], { depth, nx: 0, ny: 0, nz: 1, fd: LOW, px: x, py: 41, pz: LOW, fname: `${body}:end`, fbody: body, extend: 1, early: 1, locked: 1 });
/** the middle of each block along X */
const [FIRST_X, SECOND_X] = [-30, -15];
const roundedBlock = (high: number): number => SIDE * SIDE * high - filletGap(ROUND) * SIDE;

test("row 15: the top of one of two rounded equal blocks pulled: its round is kept, on either block (`in_2997`)", () => {
  const PULL = 3;
  for (const [body, x, other] of [[FIRST, FIRST_X, SECOND], [SECOND, SECOND_X, FIRST]] as const) {
    const now = openIn(rounds, [...rounds.commands, topPull("s_033", body, x, PULL)]);
    assert.deepEqual(now.outcome.errors, {}, `${body}: made`);
    assert.deepEqual(now.outcome.skipped ?? {}, {}, `${body}: no round left out (the first block's was, "line not found": its top's name had gone to the other block)`);
    near(volOf(now, body), roundedBlock(LOW + PULL), `${body}: the pulled block with its round (the first block was 900: no round)`);
    near(volOf(now, other), roundedBlock(LOW), `${other}: the other block as it was`);
  }
});

test("row 15: both rounded blocks' tops pulled: each by its own distance, both rounds kept (`in_2997`)", () => {
  const [A, B] = [3, 5];
  const now = openIn(rounds, [...rounds.commands, topPull("s_033", FIRST, FIRST_X, A), topPull("s_034", SECOND, SECOND_X, B)]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(now.outcome.skipped ?? {}, {}, "no round left out");
  near(volOf(now, FIRST), roundedBlock(LOW + A), "the first block (was 1 400: both pulls and no round)");
  near(volOf(now, SECOND), roundedBlock(LOW + B), "the second block (was 591.416: none)");
});

// ---- two posts of radius 20 and height 30, the first (`x_s_002`) with its top rim filleted by 3 (the note of `in_2992`: its end pulled, the rim's fillet was left out) ----
const posts = read("two-posts-rounds-in_2977.cad.json");
test("two posts: the end of the one with a rounded rim pulled: the rim's round is kept (`in_2997`)", () => {
  const [POST, PLAIN, RADIUS, PULL] = ["x_s_002", "x_s_004", 20, 5];
  const before = openIn(posts, posts.commands);
  const end = placeOf(before, `${POST}:end`);
  const now = openIn(posts, [...posts.commands, step("s_051", "pushPull", [], { depth: PULL, nx: 0, ny: 0, nz: 1, fd: end[2]!, px: end[0]!, py: end[1]!, pz: end[2]!, fname: `${POST}:end`, fbody: POST, extend: 1, early: 1 })]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(now.outcome.skipped ?? {}, {}, "the rim's round is not left out (was: line not found, x_s_002:end|x_s_002:side:d/e_001.k#1)");
  near(volOf(now, POST), volOf(before, POST) + Math.PI * RADIUS * RADIUS * PULL, "the post that much longer, its round as it was (seen 43 747.720201; was 43 982.297 with no round)");
  near(volOf(now, PLAIN), volOf(before, PLAIN), "the other post as it was");
});

// ---- row 5: a block 10 by 10 by 10, a line repeat of 6 copies 20 apart, the third lifted by 15 with a Move that names it (`x_s_016.1`); then the repeat set to 4 apart, so the copies are one body ----
const gone = read("modelling-gone-copy-move-in_2991.cad.json");
const [CUBE, LIFT] = [10, 15];
/** how many of the file's commands make the block; the block, the repeat and the Move; the last is the change of the repeat */
const [BLOCK_MADE, MOVE_MADE] = [4, 6];
const BODY_GONE = "that body is not there any more";

test("row 5: a Move of a repeat's copy, the copies then run into one body: the Move is in error and the body stays (`in_2997`)", () => {
  const apart = openIn(gone, gone.commands.slice(0, MOVE_MADE));
  assert.deepEqual(apart.outcome.errors, {}, "with the copies apart the Move is made");
  near(bodyOf(apart, "x_s_016.1").min[2]!, LIFT, "the third copy is lifted", PLACE_NOISE);
  near(bodyOf(apart, "x_s_015").min[2]!, 0, "the block is not", PLACE_NOISE);
  const one = openIn(gone, gone.commands);
  assert.deepEqual(one.outcome.errors, { s_017: BODY_GONE }, "the Move says that its body is gone");
  assert.equal(one.outcome.kernel!.bodies!.length, 1, "one body");
  const b = one.outcome.kernel!.bodies![0]!;
  near(b.min[2]!, 0, "the body stands on the ground (was lifted to 15, with no word)", PLACE_NOISE);
  near(b.max[2]!, CUBE, "and is as high as the block", PLACE_NOISE);
});

test("row 5: a Move that names the one body there is, or names none, is made as before (`in_2997`)", () => {
  const block = gone.commands.slice(0, BLOCK_MADE);
  const move = (body?: string): Command => step("s_090", "move", ["b/body/o"], { axis: 2, value: LIFT, follow: 1, ...(body ? { body } : {}) });
  for (const [what, body] of [["names the block", "x_s_015"], ["names no body", undefined]] as const) {
    const s = openIn(gone, [...block, move(body)]);
    assert.deepEqual(s.outcome.errors, {}, `${what}: made`);
    near(s.outcome.kernel!.bbox!.min[2]!, LIFT, `${what}: the block is lifted`, PLACE_NOISE);
  }
  // the copies run into one body, which keeps the block's name: a Move that names the block moves it
  const merged = openIn(gone, [...gone.commands.slice(0, BLOCK_MADE + 1), gone.commands[MOVE_MADE]!, move("x_s_015")]);
  assert.deepEqual(merged.outcome.errors, {}, "the merged body by the block's name: made");
  near(merged.outcome.kernel!.bbox!.min[2]!, LIFT, "the merged body is lifted", PLACE_NOISE);
  // a name no body of the model has
  const none = openIn(gone, [...block, move("x_s_077")]);
  assert.deepEqual(none.outcome.errors, { s_090: BODY_GONE }, "a Move that names a body there is not: in error");
  near(none.outcome.kernel!.bbox!.min[2]!, 0, "and the block stays", PLACE_NOISE);
});

// ---- after review of `in_2997` ----
/** how many of the file's commands make the two blocks, before any pull */
const TWO_BLOCKS = 8;

test("a Move that names the second block, the first then cut away whole: the Move is made, the one body left being the block it names (`in_2997`, after review)", () => {
  // (the one body left carries the first body's name, as it always has; the kernel says beside it which body it is. As first built the Move was refused, "that body is not there any more", and the block
  // stayed on the ground.)
  const [CUT_R, HALF] = [20, 4]; // (a circle about the first block's middle that holds the whole of it and none of the second; a cut half the block's height)
  const s0 = openIn(tops, tops.commands.slice(0, TWO_BLOCKS));
  const c = drawCircle(scene(s0), "w/XY" as never, [0, 0, 0], CUT_R);
  const cut = (depth: number): Command => step("s_060", "extrude", [c.circle], { depth, cut: "1" });
  const move = step("s_061", "move", ["b/body/o"], { axis: 2, value: LIFT, follow: 1, body: SECOND });
  const half = run(run(run(s0, c.command), cut(HALF)), move);
  assert.deepEqual(half.outcome.errors, {}, "with both blocks there the Move is made");
  near(bodyOf(half, SECOND).min[2]!, LIFT, "the second block is lifted", PLACE_NOISE);
  near(bodyOf(half, FIRST).max[2]!, HIGH, "the first is not", PLACE_NOISE);
  for (const [what, s] of [["the cut made deeper in History", run(half, setDepth("s_060", HIGH))], ["the cut whole from the start", run(run(run(s0, c.command), cut(HIGH)), move)]] as const) {
    assert.deepEqual(s.outcome.errors, {}, `${what}: the Move is made`);
    assert.equal(s.outcome.kernel!.bodies!.length, 1, `${what}: one body`);
    const b = s.outcome.kernel!.bodies![0]!;
    near(b.min[2]!, LIFT, `${what}: the block left is lifted (was on the ground, the Move in error)`, PLACE_NOISE);
    near(b.volume, LONG * WIDE * HIGH, `${what}: and is the second block`);
  }
});

test("a file from before a step said its body, its second pull written with the first block's name: made on the block it was written for (`in_2997`, after review)", () => {
  // (a name was written from 2026-12-07 and the body from 2026-12-14. The name is on its own body's face now, which is not the face the step wrote; the body the name is on has no face at the plane and
  // point the step wrote and another body has one exactly there, so the step is read by what it wrote. As first built: "face not found", the second block left at 4 800.)
  const old = clone(tops.commands);
  for (const at of [AFTER_FIRST_PULL - 1, SECOND_PULL_AT]) delete ((old[at] as StepCommand).step.params as Params).fbody;
  const saved = openIn(tops, old);
  assert.deepEqual(saved.outcome.errors, {}, "made");
  near(volOf(saved, FIRST), LONG * WIDE * (HIGH + FIRST_PULL), "the first block with its pull");
  near(volOf(saved, SECOND), LONG * WIDE * (HIGH + SECOND_PULL), "the second block with its pull");
});

test("two bodies combined with both names kept: the part of one that lies on the other's wall keeps that wall's name (`in_2997`, after review)", () => {
  // (two cylinders that overlap, combined into their regions. A name stays with its body only through a step made on one body alone; here the faces rightly change hands. As first built these two walls
  // were named by rank, `x_s_006:2` and `x_s_006:3`, and five of the ten rounds a file could have on their edges were left out, "line not found".)
  const file = read("combine-move-in_298.cad.json");
  const COMBINED = 6; // (how many of the file's commands make the two cylinders and combine them)
  const s = openIn(file, file.commands.slice(0, COMBINED));
  assert.deepEqual(s.outcome.errors, {}, "made");
  const names = s.outcome.kernel!.faceNames!.map((x) => x.name);
  for (const wall of ["x_s_003:side:d/e_001.k#1", "x_s_004:side:d/e_002.k", "x_s_003:side:d/e_001.k", "x_s_004:side:d/e_002.k#1"]) assert.ok(names.includes(wall), `the model has the wall ${wall} among ${names.join(", ")}`);
  // (the two faces the combine made are named by the face each came from, not by rank: `back:` turned over, `of:` a further piece, `in_3229`)
  assert.deepEqual(names.filter((n) => n.startsWith("x_s_006:")).sort(), ["x_s_006:back:x_s_003:end", "x_s_006:of:x_s_004:start"], "only the two faces the combine made are named by it");
});

// ---- row 17: a rod of diameter 30 (locked on its circle) and 20 high, its rim rounded, a hole cut 5 into its top, then Link; the hole leaves the wall one face with the name of its second half (`...k#1`) ----
const rod = read("modelling-unlink-no-lock-in_2991.cad.json");
/** how many of the file's commands make the rod, the hole and the Link (the next is the Unlink) */
const LINKED = 9;
const ROD_DIAMETER = 30;

test("row 17: Unlink of a rod with a hole in its top gives the body the circle's locked diameter (`in_2997`)", () => {
  const s = openIn(rod, rod.commands.slice(0, LINKED));
  const sc = scene(s);
  const walls = Object.values(sc.parts).filter((p) => p.origin === "body" && p.kind === "plane" && (p as { stable?: string }).stable?.startsWith("x_s_003:side:"));
  assert.equal(walls.length, 1, "the rod's wall is one part");
  const r = linkCommand(sc, "s_003", false);
  assert.ok("cmd" in r, "Unlink can be done");
  const flat = (c: Command): Command[] => (c.type === "batch" ? c.commands.flatMap(flat) : [c]);
  const locks = flat((r as { cmd: Command }).cmd).filter((c) => c.type === "addRelation");
  assert.equal(locks.length, 1, "one lock is made (was none: the wall's name ends in #1, and the exact name was looked for)");
  const rel = (locks[0] as Extract<Command, { type: "addRelation" }>).relation;
  assert.equal(rel.kind, "diameter");
  assert.equal(rel.locked, true);
  assert.deepEqual(rel.parts, [walls[0]!.ref], "on the rod's wall");
  near(rel.value!, ROD_DIAMETER, "at the circle's size", PLACE_NOISE);
});
