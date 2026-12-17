// A move, turn, scale, mirror or repeat of the whole model belongs to the bodies that were there when it was made (`in_3017`, the owner taking the recommendation; row 11 of
// `docs/reviews/modelling_session_2026-12-17.md`, position items 10 and 20; question 5 of `in_2997`).
// Before: such a step names no body. With History rolled back to above it, a body drawn there stands before the step in the list; made again, the step took the new body too (a turn about the middle of
// both, so the first body landed elsewhere; a mirror made four bodies of two).
// Now a step that names no body leaves alone each body that a step with a later number than its own added before it in the list (`addedLater` in `operation/frames.ts`; the kernel's `withoutLater`).
// Nothing new is written on the step: its id says when it was made, so a file saved before means the same.
// Written to be run in a testing session; not run when written (`in_1773`). The numbers "seen" were read in scratch replays through the kernel when this was written, with the change and without it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";
import type { Step } from "../src/operation/scene.ts";
import { graphOf } from "../src/compiler/compile.ts";
import { NONE, addedLater, laterMotion, leftAlone, madeAt } from "../src/operation/frames.ts";

await kernel.init();

/** mm a side of a body's box may differ by from the one worked out by hand: seen 0 to 1e-13. What is guarded against is 2.5 mm and more (a body turned about another point, or turned at all). */
const PLACE_NOISE = 1e-6;
/** mm3 a volume may differ by from the one worked out by hand: seen 1e-12. What is guarded against is 400 mm3 (a fourth body). */
const VOLUME_NOISE = 1e-6;

type File = { format: string; version: number; base: unknown; commands: Command[]; cursor: number };
const read = (name: string): File => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as File;
const openIn = (file: File, commands: Command[]): Session => (openSession(kernel, JSON.stringify({ ...file, commands, cursor: commands.length })) as unknown as { value: Session }).value;
const bodies = (s: Session): { id: string; min: number[]; max: number[] }[] => (s.outcome.kernel!.bodies ?? []) as unknown as { id: string; min: number[]; max: number[] }[];
const boxOf = (s: Session, id: string): number[] => { const b = bodies(s).find((x) => x.id === id); assert.ok(b, `the model has the body ${id}`); return [...b.min, ...b.max]; };
const near = (got: readonly number[], want: readonly number[], what: string): void => { for (let i = 0; i < want.length; i++) assert.ok(Math.abs(got[i]! - want[i]!) < PLACE_NOISE, `${what}: ${got} against ${want}`); };
const opOf = <T>(s: Session, id: string): T => graphOf(scene(s)).ops.find((o) => o.id === id) as unknown as T;
const step = (id: string, type: string, params: Record<string, string | number> = {}): Step => ({ id, type, parts: [], params }) as unknown as Step;

test("when a step was made is the number in its id, and a whole-model step leaves alone the bodies added before it in the list by steps made later (`in_3017`, row 11)", () => {
  assert.equal(madeAt("s_017"), 17);
  assert.equal(madeAt("s_017z0"), 17, "the turns of one typed turn carry a letter and a count after the number");
  assert.equal(madeAt("gear"), null, "an id of another form says nothing");
  // a block (15), a move (16), a turn (17); then, History rolled back to under the move, a second block (46) and a hole in the first (47); then a third block (50) after the turn
  const steps = [step("s_015", "extrude"), step("s_016", "move"), step("s_046", "extrude", { mode: "new" }), step("s_047", "extrude", { mode: "cut" }), step("s_017z0", "rotate"), step("s_050", "extrude", { mode: "new" })];
  const turn = steps[4]!;
  assert.deepEqual(addedLater(steps, turn).map((x) => x.id), ["s_046"], "the block drawn above it later; not the cut (what a cut splits off is part of the body it cut), not what stands after it");
  assert.deepEqual(addedLater(steps, steps[1]!), [], "the move: nothing made later stands before it");
  assert.deepEqual(addedLater(steps, { ...turn, params: { body: "x_s_015" } } as unknown as Step), [], "a step that names its body is of that body, as before");
  assert.ok(leftAlone(steps, turn, "x_s_046") && leftAlone(steps, turn, "x_s_046.1"), "the body of that step, and a further one it made");
  assert.ok(!leftAlone(steps, turn, "x_s_015") && !leftAlone(steps, turn, "x_s_047"), "the first body, and a piece the later cut split off it");
  // a sketch on a face of the later body is not carried by the turn; one on a face of the first body is
  const turning = [steps[0]!, steps[2]!, step("s_017", "rotate", { axis: 2, value: 90, px: 0, py: 0, pz: 0, follow: 1 })];
  assert.deepEqual(laterMotion(turning, 1, (b) => b === "x_s_046", false, "x_s_046"), NONE, "on the later body: the turn does nothing to it");
  assert.notDeepEqual(laterMotion(turning, 0, (b) => b === "x_s_015", false, "x_s_015"), NONE, "on the first body: carried by the turn");
});

test("row 11, a turn: the block that was the only body is turned about its own middle, and the block drawn above the turn later stays (`in_3017`)", () => {
  // (a block 30 x 20 x 8 moved 40 along X and turned 90 degrees about Z; then, with History rolled back to under the move, a block 10 x 10 x 20 drawn at (0, 40). Seen before: both turned about the middle
  // of both, the first at 32.5 to 52.5 by 17.5 to 47.5 and the second at -2.5 to 7.5 by -12.5 to -2.5.)
  const file = read("modelling-one-body-turn-in_2991.cad.json");
  const now = openIn(file, file.commands);
  assert.deepEqual(now.outcome.errors, {});
  near(boxOf(now, "x_s_015"), [30, -15, 0, 50, 15, 8], "the first block: 20 by 30 about (40, 0)");
  near(boxOf(now, "x_s_046"), [-5, 35, 0, 5, 45, 20], "the block drawn later: where it was drawn");
  assert.deepEqual(opOf<{ except?: string[] }>(now, "x_s_017z0").except, ["x_s_046"], "the turn is told the body it leaves alone");
  assert.equal(opOf<{ except?: string[] }>(now, "x_s_016").except, undefined, "the move, with nothing later before it, is asked as it always was");
});

test("row 11, a mirror: the copy is of the block that was there, not of the block drawn above the mirror later (`in_3017`)", () => {
  // (a block 20 x 10 x 6 at x 20 to 40 mirrored in the plane x = 0; then, History rolled back, a block 10 x 10 x 4 at (30, 40). Seen before: four bodies, 3 200 mm3; now three, 2 800.)
  const file = read("modelling-one-body-mirror-in_2991.cad.json");
  const now = openIn(file, file.commands.slice(0, file.cursor));
  assert.deepEqual(now.outcome.errors, {});
  assert.deepEqual(bodies(now).map((b) => b.id).sort(), ["x_s_015", "x_s_016", "x_s_032"], "the block, its mirror copy, and the later block");
  near(boxOf(now, "x_s_016"), [-40, -5, 0, -20, 5, 6], "the copy of the first block");
  const [FIRST, LATER] = [20 * 10 * 6, 10 * 10 * 4];
  assert.ok(Math.abs(now.outcome.kernel!.volume! - (2 * FIRST + LATER)) < VOLUME_NOISE, `${now.outcome.kernel!.volume}`);
});

test("a model made without rolling History back asks the kernel as it always did (`in_3017`)", () => {
  // (the block with a fillet, turned, its side and its top pulled: `in_2992`'s file, 72 660.506012. No step of it was made later than a whole-model step that stands after it.)
  const file = read("modelling-tilted-top-post-in_2991.cad.json");
  const now = openIn(file, file.commands);
  assert.ok(!graphOf(scene(now)).ops.some((o) => (o as { except?: unknown }).except !== undefined), "no op is told of a body to leave alone");
  assert.ok(Math.abs(now.outcome.kernel!.volume! - 72660.50601157344) < VOLUME_NOISE, `${now.outcome.kernel!.volume}`);
});
