// Kernel and geometry faults of the modelling session (`docs/reviews/modelling_session_2026-12-17.md`), mended after `in_3017` ("1 okay lets fix"): row 3 (a hole on a tilted face kept a skin over its
// mouth), row 13 (the first end pull after a turn slid the far end), row 12 (a Move dragged earlier left the hole and the boss behind), row 27 (a reorder refused for a reason that was not true); and with
// them a hollow with its wall outward made after a round (found behind `hollowrolled`), and a round wall pulled beside a chamfer's cone on a turned body, by a step that keeps its wall by numbers (the
// owner's file of the fallback note).
// Written to be run in a testing session; not run when written (`in_1773`). The numbers "seen" were read in scratch replays through the kernel when this was written, with the change and without it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";
import { buildGraph } from "../src/compiler/graph.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { moveCommand, moveRefusal, needsOf } from "../src/interaction/reorder.ts";

await kernel.init();

/** mm3 between a body and its volume by arithmetic, and between two ways of building one body: seen 0 to 2e-10 of 44 000 to 186 000. What is guarded against is 300 mm3 and more (a hole not open, a boss in the wrong place, a wall that left a lip). */
const BUILD_NOISE = 1e-3;
/** mm a point of a body or a side of its box may differ by between two builds: seen 0 to 1e-13. What is guarded against is 2.6 mm (the end that slid) and 20 mm (the boss left behind). */
const PLACE_NOISE = 1e-6;

type File = { format: string; version: number; base: unknown; commands: Command[]; cursor: number };
type Params = Record<string, string | number>;
type StepCommand = Extract<Command, { type: "addStep" }>;
type Named = { name: string; c: number[] };
const read = (name: string): File => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as File;
const openIn = (file: File, commands: Command[] = file.commands): Session => (openSession(kernel, JSON.stringify({ ...file, commands, cursor: commands.length })) as unknown as { value: Session }).value;
const vol = (s: Session): number => s.outcome.kernel!.volume!;
const box = (s: Session): number[] => [...s.outcome.kernel!.bbox!.min, ...s.outcome.kernel!.bbox!.max];
const faces = (s: Session): unknown[] => s.outcome.kernel!.faces ?? [];
const named = (s: Session, name: string): Named => { const f = (s.outcome.kernel as unknown as { faceNames: Named[] }).faceNames.find((x) => x.name === name); assert.ok(f, `the body has the face ${name}`); return f; };
const far = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((v, i) => v - b[i]!));
const sameBody = (a: Session, b: Session, what: string): void => {
  assert.ok(Math.abs(vol(a) - vol(b)) < BUILD_NOISE, `${what}: the same volume, ${vol(a)} against ${vol(b)}`);
  const [p, q] = [box(a), box(b)];
  for (let i = 0; i < p.length; i++) assert.ok(Math.abs(p[i]! - q[i]!) < PLACE_NOISE, `${what}: the same box, ${p} against ${q}`);
  assert.equal(faces(a).length, faces(b).length, `${what}: as many faces`);
};
/** every command of a file, those inside a batch too, changed in place by `change` */
const each = (file: File, change: (c: Command) => void): File => {
  const copy = JSON.parse(JSON.stringify(file)) as File;
  const walk = (c: Command): void => { if (c.type === "batch") c.commands.forEach(walk); else change(c); };
  copy.commands.forEach(walk);
  return copy;
};
const stepOf = (c: Command): StepCommand["step"] | null => (c.type === "addStep" ? c.step : null);
/** the flat face of the body that has this lasting name, as the page has it to click */
const faceOf = (s: Session, name: string) => { const f = Object.values(scene(s).parts).find((p) => p.origin === "body" && p.kind === "plane" && p.stable === name); assert.ok(f && f.kind === "plane", `the page has the face ${name}`); return f; };

// ---- row 3: a block 60 x 40 x 20 turned 25 degrees about X, a circle of 16 on its tilted top, cut 25 deep (deeper than the block) ----
const lid = read("modelling-tilted-hole-lid-in_2991.cad.json");
const [BLOCK, HOLE_R, BLOCK_TALL, HOLE_STEP] = [60 * 40 * 20, 8, 20, "s_019"];
const drilled = (deep: number): number => BLOCK - Math.PI * HOLE_R * HOLE_R * Math.min(deep, BLOCK_TALL);
/** the block's six faces and the hole's wall: a hole that is open at both ends has no floor and no lid */
const THROUGH_FACES = 7;
/** the same file with the hole's circle at another place on the face (the figure the step kept, in the face's own numbers) */
const holeAt = (at: [number, number]): File => each(lid, (c) => {
  if (c.type !== "setStepParams" || c.id !== HOLE_STEP || typeof c.params.frozen !== "string") return;
  const kept = JSON.parse(c.params.frozen) as { ops: { at?: number[] }[] };
  kept.ops[0]!.at = at;
  (c.params as Params).frozen = JSON.stringify(kept);
});

test("a hole cut deeper than a block turned 25 degrees is open at its mouth, wherever on the face the circle is (`in_3017`, row 3 of the modelling session)", () => {
  // (seen before the mend: 44 293.49 for 43 978.76 and 8 faces with the circle at -8, 0.23; right at the other places. The sketch's plane leaned a few ten-millionths off the face)
  for (const at of [[-8, 0.23], [0, 0], [10, 5], [-20, -5], [20, 14], [8, -4], [-15, 8]] as [number, number][]) {
    const s = openIn(holeAt(at));
    assert.deepEqual(s.outcome.errors, {}, `the circle at ${at}: the model is made`);
    assert.ok(Math.abs(vol(s) - drilled(BLOCK_TALL)) < BUILD_NOISE, `the circle at ${at}: the block less the whole hole, ${vol(s)} against ${drilled(BLOCK_TALL)}`);
    assert.equal(faces(s).length, THROUGH_FACES, `the circle at ${at}: no skin over the mouth and no floor`);
  }
});

test("the same hole typed exactly as deep as the block is made, and a shallower one is a blind hole of that depth (`in_3017`, row 3)", () => {
  // (seen before the mend: the exact thickness refused as "not a solid")
  const s = openIn(lid);
  for (const deep of [BLOCK_TALL, BLOCK_TALL / 2, BLOCK_TALL - 0.001]) {
    const next = run(s, { type: "setStepParams", id: HOLE_STEP, params: { depth: -deep } });
    assert.deepEqual(next.outcome.errors, {}, `${deep} deep: the hole is made`);
    assert.ok(Math.abs(vol(next) - drilled(deep)) < BUILD_NOISE, `${deep} deep: ${vol(next)} against ${drilled(deep)}`);
  }
});

// ---- row 13: a cylinder of diameter 40 and height 40 turned -30 degrees about X, about the middle of its box; its top pulled 10 longer ----
const rod = read("modelling-end-pull-jump-in_2991.cad.json");
const [ROD_R, ROD_TALL, END_PULL, ROD_TOP, ROD_BOTTOM] = [20, 40, 10, "x_s_003:end", "x_s_003:start"];
/** the file as far as the turn: circle, diameter, extrusion, turn */
const TURNED = 4;

test("the first end pull after a turn about the body's middle is a step of its own: the far end stays where it is (`in_3017`, row 13 of the modelling session)", () => {
  // (seen before the mend: the extrusion's depth was changed to 50, the turn was then about the new middle, and the bottom's centre went from 0, -10, 2.679 to 0, -12.5, 3.349)
  const turned = openIn(rod, rod.commands.slice(0, TURNED));
  const [bottom, top] = [named(turned, ROD_BOTTOM).c, named(turned, ROD_TOP).c];
  const begun = startOp(scene(turned), [faceOf(turned, ROD_TOP).ref], "pushpull");
  assert.ok(begun.ok, "a pull of the top can be begun");
  assert.equal(begun.op.edit, undefined, "it is not an edit of the extrusion's depth: the turn is about the middle of the body as that depth made it");
  const made = opCommand(scene(turned), { ...begun.op, value: END_PULL, typed: "" }) as StepCommand;
  assert.equal(made.type, "addStep");
  assert.equal(made.step.type, "pushPull");
  assert.equal(made.step.params.fname, ROD_TOP, "the pull keeps the face's name, so it is made before the turn and the turn stays about its point");
  const pulled = run(turned, made);
  assert.deepEqual(pulled.outcome.errors, {});
  assert.ok(Math.abs(vol(pulled) - Math.PI * ROD_R * ROD_R * (ROD_TALL + END_PULL)) < BUILD_NOISE, `the rod ${ROD_TALL + END_PULL} long: ${vol(pulled)}`);
  assert.ok(far(named(pulled, ROD_BOTTOM).c, bottom) < PLACE_NOISE, `the bottom stays: ${named(pulled, ROD_BOTTOM).c} against ${bottom}`);
  assert.ok(Math.abs(far(named(pulled, ROD_TOP).c, top) - END_PULL) < PLACE_NOISE, `the top went ${END_PULL} along the rod: ${named(pulled, ROD_TOP).c} from ${top}`);
});

test("after a turn about a point the step gives, the end pull still changes the extrusion's depth (`in_3017`, row 13)", () => {
  // (the turn does not read the body's size, so the depth changed and the pull made are the same body: the rule of `in_171` stands)
  const given = each(rod, (c) => { const st = stepOf(c); if (st?.type === "rotate") for (const k of ["rx", "ry", "rz", "rr"]) delete (st.params as Params)[k]; });
  const turned = openIn(given, given.commands.slice(0, TURNED));
  const begun = startOp(scene(turned), [faceOf(turned, ROD_TOP).ref], "pushpull");
  assert.ok(begun.ok);
  assert.deepEqual(begun.op.edit, { kind: "depth", step: "s_003", depth: ROD_TALL, along: 1 });
});

test("a body linked to its sketch keeps its end pull as an edit of the depth, turned about its middle or not (`in_3017`, row 13; `dec_sketch_body_link` rules 3 and 6)", () => {
  // (a linked extrusion's depth is the one number its end has: the mend of row 13 is for a body that is not linked, which is how a body starts)
  const live = each(rod, (c) => { const st = stepOf(c); if (st?.type === "extrude") delete (st.params as Params).linked; });
  const turned = openIn(live, live.commands.slice(0, TURNED));
  const begun = startOp(scene(turned), [faceOf(turned, ROD_TOP).ref], "pushpull");
  assert.ok(begun.ok);
  assert.deepEqual(begun.op.edit, { kind: "depth", step: "s_003", depth: ROD_TALL, along: 1 });
});

test("a turned body that has a mirror copy: the end pull changes the extrusion's depth, so the copy grows with the original as it does without the turn (review of `in_3017`, row 13)", () => {
  // (seen after row 13's mend and before this: the pull was a step of its own at the end of the list, after the mirror, so the original was 50 long and its copy stayed 40, with nothing said)
  const mirror: Command = { type: "addStep", step: { id: "s_900", type: "pattern", parts: ["b/body/o"], params: { mode: "mirror", px: 3 * ROD_R, py: 0, pz: 0, nx: 1, ny: 0, nz: 0 } } } as unknown as Command;
  const rodVolume = (tall: number): number => Math.PI * ROD_R * ROD_R * tall;
  const volumes = (s: Session): number[] => (s.outcome.kernel as unknown as { bodies: { volume: number }[] }).bodies.map((b) => b.volume);
  for (const [what, commands] of [["turned", [...rod.commands.slice(0, TURNED), mirror]], ["not turned", [...rod.commands.slice(0, TURNED - 1), mirror]]] as const) {
    const s = openIn(rod, [...commands]);
    assert.deepEqual(s.outcome.errors, {}, what);
    assert.equal(volumes(s).length, 2, `${what}: the rod and its copy`);
    const top = Object.values(scene(s).parts).find((p) => p.origin === "body" && p.kind === "plane" && p.stable === ROD_TOP);
    assert.ok(top, `${what}: the original's top is there to click`);
    const begun = startOp(scene(s), [top.ref], "pushpull");
    assert.ok(begun.ok, what);
    assert.deepEqual(begun.op.edit, { kind: "depth", step: "s_003", depth: ROD_TALL, along: 1 }, `${what}: the pull is the extrusion's depth`);
    const made = opCommand(scene(s), { ...begun.op, value: END_PULL, typed: "" })!;
    assert.equal(made.type, "setStepParams", `${what}: no step is put after the mirror`);
    const pulled = run(s, made);
    assert.deepEqual(pulled.outcome.errors, {}, what);
    for (const v of volumes(pulled)) assert.ok(Math.abs(v - rodVolume(ROD_TALL + END_PULL)) < BUILD_NOISE, `${what}: both bodies are ${ROD_TALL + END_PULL} long: ${volumes(pulled)}`);
  }
});

// ---- rows 12 and 27: a block with a hole and a boss sketched on its top, a fillet, a side pulled, a fillet on the boss, then "Move 20 mm X" ----
const dragged = read("modelling-move-dragged-earlier-in_2991.cad.json");
const [HOLE, BOSS, FILLET, MOVE, MOVED_BY] = ["s_019", "s_022", "s_023", "s_026", 20];
/** the file before the Move's row was dragged (its last command is the drag as it was written then: the change of places alone) */
const beforeDrag = dragged.commands.slice(0, -1);
const frameOf = (s: Session, step: string): number[] => { const st = scene(s).steps.find((x) => x.id === step)!; return (JSON.parse(String(st.params.frozen)) as { ops: { frame: { origin: number[] } }[] }).ops[0]!.frame.origin; };
const onBody = (s: Session, sketch: string): string | undefined => (buildGraph(scene(s)).graph.ops.find((o) => o.id === sketch) as unknown as { on?: { body?: string } } | undefined)?.on?.body;

test("a Move dragged to just after the block takes the hole and the boss sketched on the block with it: the same body as before the drag (`in_3017`, row 12 of the modelling session)", () => {
  // (seen before the mend: 26 877.68 for 26 406.44, the hole lost and the boss 20 mm off; the figures an unlinked step keeps stayed where they were drawn)
  const s = openIn(dragged, beforeDrag);
  const drag = moveCommand(scene(s), MOVE, HOLE);
  assert.ok(drag.ok && drag.command, "the Move may go before the hole");
  assert.equal(drag.command.type, "batch", "the change of places and the kept figures, one command, one undo");
  const after = run(s, drag.command);
  assert.deepEqual(after.outcome.errors, {});
  sameBody(after, s, "the Move before the hole");
  for (const step of [HOLE, BOSS]) assert.ok(far(frameOf(after, step), frameOf(s, step).map((v, k) => v + (k === 0 ? MOVED_BY : 0))) < PLACE_NOISE, `${step}: its kept figure went ${MOVED_BY} mm along X with the body`);
  assert.equal(onBody(after, `s_${HOLE}`), `x_${MOVE}`, "the hole's sketch is looked for on the body before the hole as the list has it now: the moved block");
  // dragged back to the end: the figures are taken back, and the body is the same again
  const back = moveCommand(scene(after), MOVE, null);
  assert.ok(back.ok && back.command);
  const again = run(after, back.command);
  sameBody(again, s, "the Move back at the end");
  for (const step of [HOLE, BOSS]) assert.ok(far(frameOf(again, step), frameOf(s, step)) < PLACE_NOISE, `${step}: its kept figure is where it was`);
});

test("a Move along the way the face looks, dragged before the steps sketched on that face, is carried too (`in_3017`, row 12)", () => {
  // (the kernel brings a sketch back onto its face along the face's normal; it must find the face on the moved body, not on the body the figure was kept on)
  const up = each({ ...dragged, commands: beforeDrag }, (c) => { const st = stepOf(c); if (st?.id === MOVE) (st.params as Params).axis = 2; });
  const s = openIn(up);
  const drag = moveCommand(scene(s), MOVE, HOLE);
  assert.ok(drag.ok && drag.command);
  sameBody(run(s, drag.command), s, "the Move up before the hole");
});

test("a linked step reads its sketch, which the Move carried when it was made: the drag is the change of places alone, and the body is the same (`in_3017`, row 12)", () => {
  const linked: File = { ...dragged, commands: beforeDrag.map((c) => (c.type === "batch" ? { ...c, commands: c.commands.filter((x) => !(x.type === "setStepParams" && typeof x.params.frozen === "string")) } : c)) };
  const live = each(linked, (c) => { const st = stepOf(c); if (st) delete (st.params as Params).linked; });
  const s = openIn(live);
  const drag = moveCommand(scene(s), MOVE, HOLE);
  assert.ok(drag.ok && drag.command);
  assert.equal(drag.command.type, "moveSteps");
  sameBody(run(s, drag.command), s, "the Move before the hole, linked steps");
});

test("a turn does not change places with a step whose kept figure is on a face of the body it turns, and why is said (`in_3017`, row 12)", () => {
  // (a turn is about a point the kernel takes from the body's box at the turn's place in the list, which is not known when the row is dragged: the figure cannot be carried, so the drag is refused)
  const turn = each({ ...dragged, commands: beforeDrag }, (c) => { const st = stepOf(c); if (st?.id === MOVE) { (c as StepCommand).step = { ...st, type: "rotate", params: { axis: 2, value: 30 } }; } });
  const s = openIn(turn);
  const why = moveRefusal(scene(s), MOVE, HOLE);
  assert.ok(why !== null && why.includes("would be left where it was drawn"), `refused with the reason: ${why}`);
  assert.equal(moveRefusal(scene(s), MOVE, null), null, "left where it is: nothing to refuse");
});

test("the hole dragged below the boss is not refused for a face the boss does not work on (`in_3017`, row 27 of the modelling session)", () => {
  // (seen before the mend: "Extrude 8 mm ... works on a face or an edge this one makes": the boss's kept figure names the body that stood before it when it was kept, which was the hole's)
  const s = openIn(read("modelling-reorder-refusal-in_2991.cad.json"));
  const sc = scene(s);
  assert.equal(needsOf(sc).get(BOSS)?.get(HOLE), undefined, "the boss does not need the hole");
  assert.equal(needsOf(sc).get(BOSS)?.get("s_015"), "sketch", "it needs the block, whose face its sketch is on");
  const why = moveRefusal(sc, HOLE, FILLET);
  assert.ok(why !== null, "a cut and a step that adds material still do not change places");
  assert.ok(!why.includes("a face or an edge"), `and the reason is that one, not a face of the hole's: ${why}`);
  assert.ok(why.includes("adds material"), why);
  assert.equal(onBody(s, `s_${BOSS}`), `x_${HOLE}`, "the boss's sketch is looked for on the body before the boss");
});

// ---- a hollow with its wall outward, made after a round ----
const filleted = read("modelling-tilted-top-post-in_2991.cad.json");
/** the file as far as the fillet of 5 on one upright edge of the block 60 x 40 x 20 */
const withFillet = (): Session => { for (let n = 1; n <= filleted.commands.length; n++) { const s = openIn(filleted, filleted.commands.slice(0, n)); if (scene(s).steps.some((x) => x.type === "edgeMod")) return s; } throw new Error("the file has no fillet"); };
const [WALL, FILLET_R, BOX] = [2, 5, [60, 40, 20]];
const hollowed = (s: Session, wall: number): Session => {
  const body = Object.values(scene(s).parts).find((p) => p.kind === "body")!;
  const begun = startOp(scene(s), [body.ref], "hollow");
  assert.ok(begun.ok, "a hollow of the whole body can be begun");
  return (runOp(s, { ...begun.op, value: wall }) as unknown as { session: Session }).session;
};

test("a hollow with its wall outward, made after a fillet, keeps the fillet: an even wall round the rounded block (`in_3017`; found behind `hollowrolled`)", () => {
  // (seen before the mend: the hollow was made in front of the fillet, the fillet was then "line not found" and left out, and the body was the square shell, 19 584 mm3; now 19 438.93)
  const s = withFillet();
  const out = hollowed(s, -WALL);
  assert.equal(out.message, null, "nothing is said");
  assert.deepEqual(out.outcome.errors, {});
  assert.equal(out.outcome.skipped, undefined, "no round is left out");
  // the wall is what lies between the rounded block and the same block made larger by the wall all round: its upright edge rounded by the fillet and the wall, the seven other edges of its end faces and the rest sharp
  const quarter = (r: number): number => (1 - Math.PI / 4) * r * r;
  const outer = (BOX[0]! + 2 * WALL) * (BOX[1]! + 2 * WALL) * (BOX[2]! + 2 * WALL) - quarter(FILLET_R + WALL) * (BOX[2]! + 2 * WALL);
  assert.ok(Math.abs(vol(out) - (outer - vol(s))) < BUILD_NOISE, `the wall's volume: ${vol(out)} against ${outer - vol(s)}`);
  assert.deepEqual(out.outcome.kernel!.ops.filter((o) => !o.id.startsWith("s_")).map((o) => o.id).slice(-2), ["x_s_016", `x_${scene(out).steps.at(-1)!.id}`], "the hollow is made after the fillet, where the list has it");
});

test("a hollow with its wall inward, made after a fillet, still goes in front of it and rounds the inside too (`in_3017`; `dec_hollow_remakes_rounds`)", () => {
  const out = hollowed(withFillet(), WALL);
  assert.deepEqual(out.outcome.errors, {});
  assert.equal(out.outcome.skipped, undefined);
  const hollow = `x_${scene(out).steps.at(-1)!.id}`;
  assert.deepEqual(out.outcome.kernel!.ops.filter((o) => !o.id.startsWith("s_")).map((o) => o.id).slice(-3), [hollow, `${hollow}_in0`, "x_s_016"], "the hollow, the round's twin inside, then the round");
});

/** the same file with its fillet as a file from before the lasting names keeps one: where its edge was and its rank, no name (`enames`) */
const withFilletByRank = (): Session => {
  const file = each(filleted, (c) => { const st = stepOf(c); if (st?.type === "edgeMod") { delete st.params.enames; delete st.params.eothers; } });
  for (let n = 1; n <= file.commands.length; n++) { const s = openIn(file, file.commands.slice(0, n)); if (scene(s).steps.some((x) => x.type === "edgeMod")) return s; }
  throw new Error("the file has no fillet");
};

test("a hollow with its wall inward, made after a fillet that is kept without the name of its edge, is made where the list has it: the fillet stays and the wall is even (review of `in_3017`; the cause behind `hollowrolled` on the owner's file of `in_425`)", () => {
  // (seen before the mend on the owner's rolled cylinder, which keeps its fillet by rank: the hollow went in front, the fillet was "line not found" and left out, 2976.0 mm3 for 2475.6)
  const s = withFilletByRank();
  const out = hollowed(s, WALL);
  assert.equal(out.message, null, "nothing is said");
  assert.deepEqual(out.outcome.errors, {});
  assert.equal(out.outcome.skipped, undefined, "the round is not left out");
  const hollow = scene(out).steps.at(-1)!;
  assert.equal(hollow.params.early, undefined, "the hollow is not marked to go in front of a round it could not find again");
  // the wall is what lies between the rounded block and the same block made smaller by the wall all round, its upright edge rounded by the fillet less the wall
  const quarter = (r: number): number => (1 - Math.PI / 4) * r * r;
  const inner = (BOX[0]! - 2 * WALL) * (BOX[1]! - 2 * WALL) * (BOX[2]! - 2 * WALL) - quarter(FILLET_R - WALL) * (BOX[2]! - 2 * WALL);
  assert.ok(Math.abs(vol(out) - (vol(s) - inner)) < BUILD_NOISE, `the wall's volume: ${vol(out)} against ${vol(s) - inner}`);
  // a file that already has the mark on such a hollow is made the same way
  const marked = run(out, { type: "setStepParams", id: hollow.id, params: { early: 1 } });
  assert.deepEqual(marked.outcome.errors, {});
  assert.equal(marked.outcome.skipped, undefined);
  assert.deepEqual(marked.outcome.kernel!.ops.filter((o) => !o.id.startsWith("s_")).map((o) => o.id).slice(-2), ["x_s_016", `x_${hollow.id}`], "the hollow is made after the fillet");
  assert.ok(Math.abs(vol(marked) - vol(out)) < BUILD_NOISE, `${vol(marked)} against ${vol(out)}`);
});

// ---- a round wall pulled beside a chamfer's cone on a turned body, by a step that keeps the wall by numbers ----
const coned = read("tilted-chamfer-wall-in_3017.cad.json");
const [CONE_R, CONE_TALL, CHAMFER] = [24.399381, 56, 15.5];
/** the cylinder with its wall at `r` and the chamfer's cone carried on to it: the cone keeps its small end and its slope of one in one, so it meets the wall lower down */
const conedVolume = (r: number): number => { const top = CONE_R - CHAMFER, h = r - top; return Math.PI * (r * r * (CONE_TALL - h) + (h / 3) * (r * r + r * top + top * top)); };
/** the pull of the wall as the page wrote it before round walls had lasting names: the axis rounded to six places, no name */
const wallByNumbers = (depth: number): Command => ({ type: "addStep", step: { id: "s_005", type: "pushPull", parts: ["b/body/s@CYLINDRE,19.831,18.852,-8.994,68.629,82.137,52.454"], params: { depth, cax: 2, cdx: 0, cdy: -0.587785, cdz: -0.809017, ccx: 44.23, ccy: 38.592, ccz: 5.3475, cr: 24.3994, clo: -67.51004498940658, chi: -27.01003832132149, cconvex: 1, extend: 1, early: 1 } } }) as unknown as Command;

test("a round wall of a turned, chamfered cylinder pulled by a step that keeps it by numbers carries the chamfer's cone on, as on the upright cylinder (`in_3017`; the owner's file of the fallback note, `in_2977`)", () => {
  // (seen before the mend: "the faces this wall ends on could not be carried on to its new place", and 159 825.64 for 151 313.01 at 9.4, 209 581.84 for 186 147.71 at 14.76: the body was turned by the
  // rounded axis, a millionth of a turn off the wall's own. A wall pushed in was right before as well.)
  for (const depth of [9.4, 14.76, -5]) {
    const s = openIn(coned, [...coned.commands, wallByNumbers(depth)]);
    assert.deepEqual(s.outcome.errors, {}, `${depth}: the pull is made`);
    assert.equal(s.outcome.notes?.s_005, undefined, `${depth}: nothing is said of it`);
    assert.ok(Math.abs(vol(s) - conedVolume(CONE_R + depth)) < BUILD_NOISE, `${depth}: ${vol(s)} against ${conedVolume(CONE_R + depth)}`);
  }
});

test("a tilted wall that was made with its recorded axis is made as it was: the wall's own axis is taken only when the faces it ends on could not be joined with the recorded one (review of `in_3017`; the owner's files of `in_2977` and `in_2905`)", () => {
  // (seen after the mend of the cone above and before this: the wall's own axis was taken for every tilted wall, and the owner's saved bodies changed with nothing said, 464 927.930562 for
  // 464 928.010555 and 3601.909154 for 3601.909900; `tiltedwall.test.ts` and `flatpull.test.ts` pin the first)
  /** mm3 the same file made twice may differ by: seen 0. What is guarded against is the 7e-4 and 0.08 the other axis gave. */
  const SAME_FILE = 1e-6;
  for (const [name, seen] of [["tilted-wall-rounds-in_2977.cad.json", 464928.010555062], ["tilted-wall-rounded-in_2905.cad.json", 3601.909900130709]] as const) {
    const file = read(name), s = openIn(file);
    assert.deepEqual(s.outcome.errors, {}, name);
    assert.ok(Math.abs(vol(s) - seen) < SAME_FILE, `${name}: ${vol(s)} against ${seen}`);
  }
});
