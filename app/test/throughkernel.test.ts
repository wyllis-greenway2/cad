// A cut that breaks through stays through (`dec_feature_through_cut`, `in_2703`, `in_2704`), with the kernel: a cut that comes out of the far side of what it cuts is marked when it is made, and is then made
// long enough to pass the body as it is at every later change, without cutting a portion of the body further along that it never reached. A file from before reads as it did.
// Written to be run in a testing session; not run when written. The numbers that are most likely to need a look first are said beside each.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, openSession, run, scene, saveText, undoUser, redoUser } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";
import { cutGhosts } from "../src/interaction/cutghost.ts";
import { keptThrough, throughBits, throughWalls, withWalls } from "../src/operation/throughcut.ts";

await kernel.init();
const volume = (s: Session): number => Object.values(scene(s).parts).reduce((t, p) => t + (p.kind === "body" ? (p.volume ?? 0) : 0), 0);
const AREA = Math.PI * 9; // (the holes are circles of radius 3)
const near = (got: number, want: number, what: string): void => assert.ok(Math.abs(got - want) < 0.01 * Math.max(1, Math.abs(want)), `${what}: ${got}, expected about ${want}`);
const stepOf = (s: Session, id: string) => scene(s).steps.find((x) => x.id === id)!;
/** The step's mark: the ways it is kept through (bit 1 the way its depth points, bit 2 the other way), or undefined when the step has no mark. What each way came out of is beside it in the same number: `walls`. */
const through = (s: Session, id = "s_cut"): number | undefined => (stepOf(s, id).params.through === undefined ? undefined : throughBits(stepOf(s, id)));
/** What the way the cut's depth points came out of when it was judged (`in_2801`): how many portions of the body along the cut, and whether nothing of the body lay beyond them. */
const walls = (s: Session, id = "s_cut") => throughWalls(stepOf(s, id))?.fwd;

/** A plate 40 x 40 on the plane z = 0, `thick` high (toward +z), and a hole of radius 3 drawn on that plane in its middle, cut `depth` toward +z. */
function plate(thick: number, depth: number, extra: Record<string, number | string> = {}): { base: Session; cut: Session } {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), worldRef("XY"), [0, 0, 0], [40, 40, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: "s_plate", type: "extrude", parts: r.lines, params: { depth: thick } } });
  const c = drawCircle(scene(s), worldRef("XY"), [20, 20, 0], 3);
  s = run(s, c.command);
  const cut = run(s, { type: "addStep", step: { id: "s_cut", type: "extrude", parts: [c.circle as never], params: { depth, mode: "cut", ...extra } } });
  assert.ok(!cut.message, cut.message ?? "");
  return { base: s, cut };
}
/** The plate made `thick` high after the hole was cut: an earlier step changed. */
const thicken = (s: Session, thick: number): Session => { const n = run(s, { type: "setStepParams", id: "s_plate", params: { depth: thick } }, { watchAll: true }); assert.ok(!n.message, n.message ?? ""); return n; };

test("[in_2703] a hole that comes out of the far side of the plate is marked through when it is made, and still goes through when the plate is made thicker", () => {
  // (first to look at if this fails: which way a positive depth goes from the world's XY plane. The plate and the hole use the same plane and the same sign, so they go the same way.)
  const { base, cut } = plate(10, 10);
  near(volume(base) - volume(cut), AREA * 10, "the hole takes the plate's 10 mm");
  assert.equal(through(cut), 1, "it came out of the far side (its end is on it): the step says so");
  assert.ok(keptThrough(stepOf(cut, "s_cut")).fwd);
  const thick = thicken(cut, 25);
  assert.deepEqual(thick.outcome.errors, {});
  near(40 * 40 * 25 - volume(thick), AREA * 25, "the plate is 25 mm now and the hole still goes through, though its depth is 10");
  assert.equal(stepOf(thick, "s_cut").params.depth, 10, "the depth it was made at is kept");
  assert.equal(through(thick), 1);
  const thin = thicken(thick, 4);
  near(40 * 40 * 4 - volume(thin), AREA * 4, "made thinner than its depth, it goes through as any cut would");
});

test("[in_2703] a hole that ends inside the plate is an ordinary cut: no mark, and it stays a pocket of its depth when the plate is made thicker", () => {
  const { base, cut } = plate(10, 6);
  near(volume(base) - volume(cut), AREA * 6, "a pocket 6 deep");
  assert.equal(through(cut), undefined, "no mark at all on a cut that is not through");
  const thick = thicken(cut, 25);
  near(40 * 40 * 25 - volume(thick), AREA * 6, "still 6 deep");
});

test("[in_2704] changing the depth of a cut that is kept through: shorter than the body it is a pocket of that depth again, longer it is through again; the same depth keeps it", () => {
  const thick = thicken(plate(10, 10).cut, 25);
  const same = run(thick, { type: "setStepParams", id: "s_cut", params: { depth: 10 } });
  assert.equal(through(same), 1, "the depth given again as it was: it stays through");
  near(40 * 40 * 25 - volume(same), AREA * 25, "and goes through");
  const shorter = run(thick, { type: "setStepParams", id: "s_cut", params: { depth: 15 } });
  assert.ok(!shorter.message, shorter.message ?? "");
  assert.equal(through(shorter), 0, "15 mm into a 25 mm plate does not come out: the mark is cleared");
  near(40 * 40 * 25 - volume(shorter), AREA * 15, "a pocket 15 deep");
  const longer = run(shorter, { type: "setStepParams", id: "s_cut", params: { depth: 30 } });
  assert.equal(through(longer), 1, "30 mm comes out: through again");
  near(40 * 40 * 25 - volume(longer), AREA * 25, "through the 25 mm");
});

test("[in_2704] the mark is not a step of its own: one undo takes the cut back, redo puts it back with its mark, and the saved file replays to the same body", () => {
  const { base, cut } = plate(10, 10);
  assert.equal(cut.history.commands.length, base.history.commands.length + 1, "one command for the cut");
  const back = undoUser(cut);
  assert.equal(scene(back).steps.some((x) => x.id === "s_cut"), false, "one undo: the cut is gone");
  const again = redoUser(back);
  assert.equal(through(again), 1);
  const thick = thicken(cut, 25);
  const opened = openSession(kernel, saveText(thick));
  assert.ok(opened.ok);
  if (!opened.ok) return;
  assert.equal(through(opened.value), 1, "the file says the cut is through");
  near(volume(opened.value), volume(thick), "and replays to the same body");
});

test("[in_2704] a file from before reads as before: the same steps with no mark give the pocket they always gave", () => {
  const thick = thicken(plate(10, 10).cut, 25);
  const file = JSON.parse(saveText(thick)) as { commands: unknown[] };
  const strip = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(strip);
    if (!x || typeof x !== "object") return x;
    const o = { ...(x as Record<string, unknown>) };
    if (o.type === "addStep" && o.step && typeof o.step === "object") { const st = o.step as { params: Record<string, unknown> }; const { through: _t, ...rest } = st.params; o.step = { ...st, params: rest }; }
    if (o.type === "setStepParams" && o.params && typeof o.params === "object") { const { through: _t, ...rest } = o.params as Record<string, unknown>; o.params = rest; }
    if (Array.isArray(o.commands)) o.commands = o.commands.map(strip);
    return o;
  };
  file.commands = file.commands.map(strip);
  const opened = openSession(kernel, JSON.stringify(file));
  assert.ok(opened.ok);
  if (!opened.ok) return;
  assert.equal(through(opened.value), undefined, "opening a file asks nothing and marks nothing");
  near(40 * 40 * 25 - volume(opened.value), AREA * 10, "the 10 mm pocket, as this file gave before");
});

/** A channel: a block 40 x 40 x 30 with a slot (z 10 to `top`, open at x = 40) cut through it along y, so a bottom wall and a top wall joined by a web at x 0 to 10; and a hole drawn on z = 0, cut `depth` toward +z. */
function channel(top: number, slotFrom: number, depth: number): { walls: Session; cut: Session } {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), worldRef("XY"), [0, 0, 0], [40, 40, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: "s_block", type: "extrude", parts: r.lines, params: { depth: 30 } } });
  const slot = drawRectangle(scene(s), worldRef("XZ"), [10, 0, slotFrom], [45, 0, top], [1, 0, 0], [0, 0, 1]);
  s = run(s, slot.command);
  s = run(s, { type: "addStep", step: { id: "s_slot", type: "extrude", parts: slot.lines, params: { depth: 45, both: 1, mode: "cut" } } });
  assert.ok(!s.message, s.message ?? "");
  const c = drawCircle(scene(s), worldRef("XY"), [30, 20, 0], 3);
  s = run(s, c.command);
  const cut = run(s, { type: "addStep", step: { id: "s_cut", type: "extrude", parts: [c.circle as never], params: { depth, mode: "cut" } } });
  assert.ok(!cut.message, cut.message ?? "");
  return { walls: s, cut };
}

test("[in_2703] a hole through the bottom wall of a channel that ends in the gap is through, and does not go on into the top wall", () => {
  const { walls, cut } = channel(20, 10, 12); // (bottom wall z 0 to 10, gap to 20, top wall to 30; the hole ends at 12, in the gap)
  near(volume(walls) - volume(cut), AREA * 10, "the bottom wall's 10 mm, nothing of the top wall");
  assert.equal(through(cut), 1, "it came out of the wall it cuts");
});

test("[in_2703] kept through a wall that is thicker now than the cut is deep, the cut takes that wall and leaves the wall beyond the gap", () => {
  // the bottom wall is 15 thick here and the hole is 12 deep: made by hand it is a pocket. The same file with the mark in it (as if the wall had been 10 when the hole was cut) is opened: the cut is kept through.
  const { walls, cut } = channel(20, 15, 12);
  assert.equal(through(cut), undefined, "made in the 15 mm wall, 12 deep: not through");
  near(volume(walls) - volume(cut), AREA * 12, "a pocket 12 deep");
  const file = JSON.parse(saveText(cut)) as { commands: { type: string; step?: { id: string; params: Record<string, unknown> } }[] };
  const made = file.commands.find((c) => c.type === "addStep" && c.step?.id === "s_cut");
  assert.ok(made?.step, "the cut's command is in the file");
  made!.step!.params.through = 1;
  const opened = openSession(kernel, JSON.stringify(file));
  assert.ok(opened.ok);
  if (!opened.ok) return;
  assert.deepEqual(opened.value.outcome.errors, {});
  near(volume(walls) - volume(opened.value), AREA * 15, "through the 15 mm wall, and the top wall (5 mm of it over the hole) is not cut");
  // the ghost of the cut is drawn as far as the cut goes now (the wall's 15 mm and a little), not at its depth of 12 and not on through the top wall
  const g = cutGhosts(scene(opened.value)).find((x) => x.step === "s_cut");
  assert.ok(g, "the cut has its ghost");
  const zs: number[] = [];
  for (let i = 2; i < g!.tris.length; i += 3) zs.push(g!.tris[i]!);
  assert.ok(Math.max(...zs) > 15 - 1e-6 && Math.max(...zs) < 20, `the ghost ends in the gap: ${Math.max(...zs)}`);
  assert.deepEqual(g!.through, { fwd: true, back: false });
});

test("[in_2704] both ways: each way is judged on its own", () => {
  // the plate stands on z = 0 and goes up; a hole on that plane cut 10 both ways comes out of the top (through that way) and meets nothing below (not through that way)
  const { base, cut } = plate(10, 10, { both: 1 });
  near(volume(base) - volume(cut), AREA * 10, "the plate's 10 mm");
  assert.equal(through(cut), 1, "through the way its depth points; the other way cut nothing, so it is not through that way");
  const thick = thicken(cut, 25);
  near(40 * 40 * 25 - volume(thick), AREA * 25, "still through the way it was");
  const blind = plate(10, 6, { both: 1 }).cut;
  assert.equal(through(blind), undefined, "6 deep each way: through neither way");
});

test("[in_2704] a cut drawn on a face of the body that points out into the air cuts nothing and is not through (the hair its tool begins behind the face is not counted)", () => {
  // (the plate goes from z = 0 toward +z; a depth of -6 on the same plane points away from it. First to look at if this fails: whether a cut with a negative depth is taken at all.)
  // (made here and not with `plate`: a cut that takes nothing may say so in a message, which is not what this test is about)
  const base = plate(10, 6).base;
  const c = drawCircle(scene(base), worldRef("XY"), [10, 10, 0], 3);
  const cut = run(run(base, c.command), { type: "addStep", step: { id: "s_cut", type: "extrude", parts: [c.circle as never], params: { depth: -6, mode: "cut" } } });
  assert.ok(scene(cut).steps.some((x) => x.id === "s_cut"), cut.message ?? "the cut was not taken");
  near(volume(cut), volume(base), "nothing of the plate is taken");
  assert.ok(!through(cut), `not through: ${String(through(cut))}`);
  const thick = run(cut, { type: "setStepParams", id: "s_plate", params: { depth: 25 } }, { watchAll: true });
  near(volume(thick), 40 * 40 * 25, "and nothing when the plate is made thicker");
  // the slot of a channel is a cut both ways from a plane on the block's face (y = 0): the way into the block comes out of it, the way out of it meets nothing
  const slot = through(channel(20, 10, 12).walls, "s_slot");
  assert.ok(slot === 1 || slot === 2, `the slot is through one way only, the way that goes into the block: ${String(slot)}`);
});

test("[in_2703] kept through the wall it was made through, a cut whose depth pokes into the wall beyond is cut there to its depth and not through it", () => {
  // bottom wall z 0 to 10, a gap of 1.5, top wall z 11.5 to 30; the hole is 12 deep: through the bottom wall and 0.5 into the top wall. Made by hand that is an ordinary cut (it ends inside a wall it reaches).
  const { walls, cut } = channel(11.5, 10, 12);
  assert.equal(through(cut), undefined, "it ends inside the top wall: not through");
  near(volume(walls) - volume(cut), AREA * 10.5, "the bottom wall's 10 mm and 0.5 mm of the top wall");
  // the same file with the mark in it, as if the top wall had been further off when the hole was cut and an earlier step then brought it to 11.5: the hole stays through the bottom wall, and the top wall,
  // which it never cut through, gets what the depth takes of it and no more (not its whole 18.5 mm)
  const file = JSON.parse(saveText(cut)) as { commands: { type: string; step?: { id: string; params: Record<string, unknown> } }[] };
  const made = file.commands.find((c) => c.type === "addStep" && c.step?.id === "s_cut");
  assert.ok(made?.step, "the cut's command is in the file");
  made!.step!.params.through = 1;
  const opened = openSession(kernel, JSON.stringify(file));
  assert.ok(opened.ok);
  if (!opened.ok) return;
  assert.deepEqual(opened.value.outcome.errors, {});
  near(volume(walls) - volume(opened.value), AREA * 10.5, "the top wall is cut 0.5 mm deep, not through");
  assert.equal(through(opened.value), 1, "the mark stays");
  assert.match(opened.value.outcome.notes?.s_cut ?? "", /own depth/, "and the step says that it ends inside a part further along");
});

test("[in_2704] a face pushed in as far as the far side is marked through and stays through at a depth that would no longer reach (the fixture of `in_2071`)", () => {
  const o = openSession(kernel, readFileSync(new URL("./fixtures/push-through-in_2071.cad.json", import.meta.url), "utf8"));
  assert.ok(o.ok);
  if (!o.ok) return;
  const step = scene(o.value).steps.find((x) => x.type === "pushPull")!;
  assert.equal(step.params.through, undefined, "the file from before has no mark");
  const pushed = run(o.value, { type: "setStepParams", id: step.id, params: { depth: -200 } });
  assert.deepEqual(pushed.outcome.errors, {});
  assert.equal(through(pushed, step.id), 1, "a push deeper than the body is deep goes through: the step says so");
});

/**
 * A tube: a block 60 x 40 on the plane z = 0, `high` toward +z, with a hollow (y 4 to 36, z `from` to `to`) cut through it along its length, so a bottom wall and a top wall joined by two side walls; and a hole
 * of radius 3 drawn on z = 0 in the middle of the bottom wall, cut `depth` toward +z. `walls` is the tube before the hole.
 */
function tube(high: number, from: number, to: number, depth: number): { walls: Session; cut: Session } {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), worldRef("XY"), [0, 0, 0], [60, 40, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: "s_block", type: "extrude", parts: r.lines, params: { depth: high } } });
  const hollow = drawRectangle(scene(s), worldRef("YZ"), [0, 4, from], [0, 36, to], [0, 1, 0], [0, 0, 1]);
  s = run(s, hollow.command);
  s = run(s, { type: "addStep", step: { id: "s_hollow", type: "extrude", parts: hollow.lines, params: { depth: 65, both: 1, mode: "cut" } } });
  assert.ok(!s.message, s.message ?? "");
  const c = drawCircle(scene(s), worldRef("XY"), [30, 20, 0], 3);
  s = run(s, c.command);
  const cut = run(s, { type: "addStep", step: { id: "s_cut", type: "extrude", parts: [c.circle as never], params: { depth, mode: "cut" } } });
  assert.ok(!cut.message, cut.message ?? "");
  return { walls: s, cut };
}
/** The tube's block made `high` after the hole was cut (the top wall grows). */
const raise = (s: Session, high: number): Session => { const n = run(s, { type: "setStepParams", id: "s_block", params: { depth: high } }, { watchAll: true }); assert.ok(!n.message, n.message ?? ""); return n; };
/** The same file with this mark on its cut, as if the cut had been judged on another body than the one the file now makes. */
function marked(s: Session, mark: number): Session {
  const file = JSON.parse(saveText(s)) as { commands: { type: string; step?: { id: string; params: Record<string, unknown> } }[] };
  const made = file.commands.find((c) => c.type === "addStep" && c.step?.id === "s_cut");
  assert.ok(made?.step, "the cut's command is in the file");
  made!.step!.params.through = mark;
  const opened = openSession(kernel, JSON.stringify(file));
  assert.ok(opened.ok, "the file opens");
  if (!opened.ok) throw new Error("the file does not open");
  assert.deepEqual(opened.value.outcome.errors, {});
  return opened.value;
}

test("[in_2801] a hole cut through both walls of a tube keeps both walls when the tube is made taller, and says nothing", () => {
  const { walls: before, cut } = tube(20, 4, 16, 20); // (bottom wall z 0 to 4, hollow to 16, top wall to 20; the hole is 20 deep: out of the far side of the tube)
  near(volume(before) - volume(cut), AREA * 8, "both walls, 4 mm each");
  assert.equal(through(cut), 1);
  assert.deepEqual(walls(cut), { n: 2, far: true }, "the step says what the cut came out of: two walls, and nothing of the body beyond them");
  const tall = raise(cut, 30); // (the top wall is z 16 to 30 now: the hole's 20 mm end inside it)
  assert.deepEqual(tall.outcome.errors, {});
  near(volume(raise(before, 30)) - volume(tall), AREA * 18, "the bottom wall's 4 mm and all 14 mm of the top wall: still through both");
  assert.equal(tall.outcome.notes?.s_cut, undefined, "nothing to say: the cut is as it was meant");
  assert.deepEqual(walls(tall), { n: 2, far: true }, "the mark is as it was");
  const opened = openSession(kernel, saveText(tall));
  assert.ok(opened.ok);
  if (!opened.ok) return;
  assert.deepEqual(walls(opened.value), { n: 2, far: true }, "the file says it");
  near(volume(opened.value), volume(tall), "and replays to the same body");
});

test("[in_2801] the wall the hole begins in grown so that the depth ends in the hollow: a hole that came out of both walls is cut through both, one made through that wall only stays in that wall", () => {
  // bottom wall z 0 to 14, hollow to 26, top wall to 30; the hole is 20 deep and ends in the hollow at z 20. Made by hand on this tube it goes through the bottom wall only, and says so in its mark.
  const { walls: before, cut } = tube(30, 14, 26, 20);
  near(volume(before) - volume(cut), AREA * 14, "the bottom wall's 14 mm, nothing of the top wall");
  assert.equal(through(cut), 1, "it came out of the wall it cuts");
  assert.deepEqual(walls(cut), { n: 1, far: false }, "one wall, with more of the body beyond it");
  // the same file with the mark of a hole that came out of both walls (as it is when the hole was cut 20 deep in the tube 20 high, bottom wall 4, and the tube then grew under it)
  const both = marked(cut, withWalls(1, { fwd: { n: 2, far: true } }));
  near(volume(before) - volume(both), AREA * 18, "the 14 mm wall and the 4 mm wall beyond the hollow: through both, though the depth ends in the hollow");
  assert.equal(both.outcome.notes?.s_cut, undefined, "nothing to say");
  // a file from before `in_2801` has the mark with no word of the walls: it reads as it did (the wall the depth ends in or passes, and nothing beyond the hollow)
  const old = marked(cut, 1);
  assert.equal(walls(old), undefined, "the old mark says nothing of the walls");
  near(volume(before) - volume(old), AREA * 14, "the 14 mm wall only, as that file gave before");
});

test("[in_2801] a hole made through one wall of a tube stays in that wall when the tube is made taller", () => {
  const { walls: before, cut } = tube(20, 4, 16, 10); // (through the bottom wall, ending in the hollow)
  near(volume(before) - volume(cut), AREA * 4, "the bottom wall");
  assert.deepEqual(walls(cut), { n: 1, far: false });
  const tall = raise(cut, 30);
  near(volume(raise(before, 30)) - volume(tall), AREA * 4, "still the bottom wall only");
  assert.equal(tall.outcome.notes?.s_cut, undefined);
});

test("[in_2801] where the body cannot be told from the one the cut was judged on, the step says so", () => {
  // a hole that left the far side of the body when it was made (one portion, nothing beyond) on a body that has a wall further along now: the wall is not cut (`in_2703`: it does not go on into another
  // portion of the body), and the step says that there is one
  const { walls: before, cut } = tube(30, 14, 26, 20);
  const further = marked(cut, withWalls(1, { fwd: { n: 1, far: true } }));
  near(volume(before) - volume(further), AREA * 14, "the wall it was made through; the wall beyond the hollow is left");
  assert.match(further.outcome.doubts?.s_cut ?? "", /further along/, "the step says there is a part of the body further along that it does not cut");
  // a hole that ended in a gap before another wall when it was made, on a body with no gap now: it goes through what is there, and the step says so
  const solid = plate(25, 12).cut;
  assert.equal(through(solid), undefined, "made by hand in the 25 mm plate, 12 deep, it is a pocket");
  const closed = marked(solid, withWalls(1, { fwd: { n: 1, far: false } }));
  near(40 * 40 * 25 - volume(closed), AREA * 25, "through the plate");
  assert.match(closed.outcome.doubts?.s_cut ?? "", /no gap/, "and the step says that the gap it ended in is not there");
});

test("[in_2801] a face pushed through both walls of a tube keeps both walls when the tube is made taller", () => {
  const { cut: pocket } = tube(20, 4, 16, 1); // (a pocket 1 mm into the bottom wall: its floor is the face that is pushed)
  assert.equal(through(pocket), undefined, "the pocket is not through");
  const planes = Object.values(scene(pocket).parts).filter((p) => p.kind === "plane" && p.origin === "body");
  const floor = planes.find((p) => /0,0,-1,-1$/.test(p.ref));
  assert.ok(floor, `the floor of the pocket (z = 1, facing down) among: ${planes.map((p) => p.ref).join(" | ")}`);
  const pushed = run(pocket, { type: "addStep", step: { id: "s_push", type: "pushPull", parts: [floor!.ref], params: { depth: -25, nx: 0, ny: 0, nz: -1, fd: -1, px: 30, py: 20, pz: 1 } } }); // (the face as the step keeps it when it is made in the page: its plane and a point on it)
  assert.deepEqual(pushed.outcome.errors, {}, pushed.message ?? "");
  near(volume(pocket) - volume(pushed), AREA * 7, "the rest of the bottom wall (3 mm) and the top wall (4 mm)");
  assert.equal(through(pushed, "s_push"), 1);
  assert.deepEqual(walls(pushed, "s_push"), { n: 2, far: true });
  const tall = raise(pushed, 30);
  assert.deepEqual(tall.outcome.errors, {});
  near(volume(raise(pocket, 30)) - volume(tall), AREA * 17, "3 mm of the bottom wall and all 14 mm of the top wall");
});

test("[in_2801] two holes of one cut with depths of their own, one through both walls of a tube and one ending in the hollow: the shallow one stays out of the far wall once the answer is in the step", () => {
  // bottom wall z 0 to 4, hollow to 16, top wall to 20. One cut of two circles; the first is 25 deep (out of both walls), the second is given 5 of its own (through the bottom wall, ending in the hollow).
  const { walls: before } = tube(20, 4, 16, 1);
  const a = drawCircle(scene(before), worldRef("XY"), [15, 20, 0], 3);
  let s = run(before, a.command);
  const b = drawCircle(scene(s), worldRef("XY"), [45, 20, 0], 3);
  s = run(s, b.command);
  s = run(s, { type: "addStep", step: { id: "s_two", type: "extrude", parts: [a.circle as never], params: { depth: 25, mode: "cut", also: String(b.circle) } } }); // (the second circle is a figure of the same step)
  assert.ok(!s.message, s.message ?? "");
  near(volume(before) - volume(s), 2 * AREA * 8, "both holes through both walls");
  assert.deepEqual(walls(s, "s_two"), { n: 2, far: true }, "the two figures came out of the same: two walls, nothing beyond");
  s = run(s, { type: "setStepParams", id: "s_two", params: { depth: 25, alsoDepth: "5" } }, { watchAll: true }); // (as pulling the second hole on its own writes it: the depths are judged again)
  assert.ok(!s.message, s.message ?? "");
  assert.equal(through(s, "s_two"), 1, "every figure comes out of what it cuts: kept through");
  assert.equal(walls(s, "s_two"), undefined, "one count cannot say both figures (two walls, and one with the other beyond it): the mark says nothing of the walls, and the cut is kept by its depths");
  near(volume(before) - volume(s), AREA * 8 + AREA * 4, "the first hole through both walls, the second through the bottom wall only");
  assert.equal(s.outcome.notes?.s_two, undefined);
  const opened = openSession(kernel, saveText(s));
  assert.ok(opened.ok);
  if (!opened.ok) return;
  near(volume(opened.value), volume(s), "the file replays to the same body: the far wall over the second hole is whole");
  // the tube made taller (the top wall is z 16 to 30): kept by its depths, as a mark from before `in_2801` is, the first hole ends inside the top wall at its 25 mm and the step says so; the second is as it was
  const tall = run(s, { type: "setStepParams", id: "s_block", params: { depth: 30 } }, { watchAll: true });
  assert.deepEqual(tall.outcome.errors, {});
  near(volume(raise(before, 30)) - volume(tall), AREA * (4 + 9) + AREA * 4, "the first hole through the bottom wall and 9 mm into the top wall, the second in the bottom wall only");
  assert.match(tall.outcome.notes?.s_two ?? "", /only to its own depth/, "the step says that it ends inside the wall beyond");
});

test("[in_2801] a cut that went through two parts of the body and ended in a gap before a third: with one of the two gone from under it, the next part along is not cut in its place, and the step says so", () => {
  // bottom wall z 0 to 4, a gap to 20, top wall to 30; the hole is 16 deep and ends in the gap. The mark is that of a hole that came out of two portions before a gap (as when a flange stood at z 10 to 14
  // between the two and was taken away since): the top wall was never the cut's, and the cut's depth does not reach it.
  const { walls: before, cut } = channel(20, 4, 16);
  assert.deepEqual(walls(cut), { n: 1, far: false }, "made by hand here: one wall, with more of the body beyond");
  const two = marked(cut, withWalls(1, { fwd: { n: 2, far: false } }));
  near(volume(before) - volume(two), AREA * 4, "the bottom wall; the top wall is left whole");
  assert.match(two.outcome.doubts?.s_cut ?? "", /fewer/, "the step says that its depth goes through fewer parts than it did");
  assert.doesNotMatch(two.outcome.doubts?.s_cut ?? "", /no gap/, "and not that the gap is gone: it is there");
  assert.deepEqual(walls(two), { n: 2, far: false }, "the mark stays as it was");
});
