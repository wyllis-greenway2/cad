// What the number at a step's pencil means, and what the pencil leaves in view (`in_3017`; rows 6, 7, 19, 21, 23 and 30 of `docs/reviews/modelling_session_2026-12-17.md`, and the owner's file of `in_2978`).
// The recommendation the owner took: the number typed at a step's pencil is that step's own value, the one its row shows, with the same sign and the same measure. Everything goes through `reduce`, as the
// page does: the pencil of a row, the digits typed, Enter. The saved models are the testers' own (`test/fixtures/modelling-<name>-in_2991.cad.json`); each ends with the faulty change, which is left out here.
// Written to be run in a testing session; not run when written (`in_1773`). The numbers "seen" were read in scratch replays through the kernel when this was written, with the change and without it.
// Not here, because it needs a page: the number box of the History list keeping the keyboard when the list is built again (rows 9 and 16, `ui/panel.ts`).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";
import type { Step } from "../src/operation/scene.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { homeCamera, viewAxes } from "../src/interaction/camera.ts";
import { panelOf } from "../src/interaction/panels.ts";
import { entryOf } from "../src/interaction/entry.ts";
import { startOp, measuredAt, sizeShown } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { SHOWN_AT_STEP } from "../src/interaction/control/modal.ts";
import type { Ref } from "../src/shared/ref.ts";

await kernel.init();

/** mm3 a body may differ by from its volume by arithmetic or from the same body built another way: seen 0 to 3e-10 of 28 406. What is guarded against is hundreds of mm3 (a pocket gone, a block cut to under half). */
const BUILD_NOISE = 1e-3;
/** mm a size read behind a face may differ by from the size the model has: seen 0 to 4e-15. What is guarded against is the millionth the triangles are out by (20.000001 for 20). */
const EXACT = 1e-9;

type File = { format: string; version: number; base: unknown; commands: Command[]; cursor: number };
const env = { w: 800, h: 600, now: 0 } as never;
const read = (name: string): File => JSON.parse(readFileSync(new URL(`./fixtures/modelling-${name}-in_2991.cad.json`, import.meta.url), "utf8")) as File;
/** the saved model without the commands for which `drop` is true (the faulty change the tester's file ends with), opened with the History list up, as in the page */
const open = (name: string, drop: (c: Command) => boolean = () => false): AppState => {
  const file = read(name), commands = file.commands.filter((c) => !drop(c));
  const s = (openSession(kernel, JSON.stringify({ format: file.format, version: file.version, base: file.base, commands, cursor: commands.length })) as unknown as { value: Session }).value;
  return { ...createState(s), cam: homeCamera(), panel: "history" };
};
/** a change of a number of that step (not the note of its sketch that an extrusion keeps) */
const setOf = (id: string) => (c: Command): boolean => c.type === "setStepParams" && c.id === id && !("frozen" in c.params);
const typed = (st: AppState, what: string): AppState => [...what].reduce((s, key) => reduce(s, { type: "typed", key, shift: false }, env), st);
const enter = (st: AppState): AppState => reduce(st, { type: "typed", key: "Enter", shift: false }, env);
const pencil = (st: AppState, id: string): AppState => reduce(st, { type: "stepEdit", id }, env);
const stepOf = (st: AppState, id: string): Step => { const x = scene(st.session).steps.find((q) => q.id === id); assert.ok(x, `the step ${id} is in the model`); return x; };
const vol = (st: AppState): number => st.session.outcome.kernel!.volume!;
const bodies = (st: AppState): number => (st.session.outcome.kernel!.bodies ?? []).length;
const atEnd = (st: AppState): boolean => st.session.history.cursor === st.session.history.commands.length;
/** the word and the number the open operation's bubble shows */
const bubble = (st: AppState): { label: string; value: string } => { const f = entryOf(scene(st.session), st.tool, st.op)!.fields[0]!; return { label: f.label, value: f.value }; };
/** the boxes the History list shows for that step's numbers */
const boxes = (st: AppState, id: string) => panelOf("history", scene(st.session), [], {}, null, st.session.history, st.stepEdit)!.rows.find((r) => r.id === id && !!r.fields)?.fields;
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < BUILD_NOISE, `${what}: ${a} against ${b}`);

test("the pencil of a pocket shown as \"Extrude 5 mm\": the bubble has 5, and 9 typed makes it 9 deep, a cut still (`in_3017`, row 6: it was made 9 the other way, into the air, and the pocket was gone)", () => {
  // (block 60 x 40 x 30, a circle of 10 on its top cut 5 down: 72000 less 25 pi times the depth)
  let st = pencil(open("pocket-pencil-sign", setOf("s_019")), "s_019");
  assert.equal(st.op?.kind, "extrude", "the pocket opens again as its extrusion");
  assert.deepEqual(bubble(st), { label: "Depth", value: "5" }, "the number is the one the row shows, named as its box in the list names it");
  st = enter(typed(st, "9"));
  assert.equal(st.op, null, st.session.message ?? "the number is taken");
  assert.equal(stepOf(st, "s_019").params.depth, -9, "9 deep the way the pocket goes");
  near(vol(st), 72000 - 25 * Math.PI * 9, "the pocket is 9 deep (seen 71293.1417; before the change 72000, the pocket gone)");
});

test("a minus typed at such a pencil is the other way, and the bubble shows it (`in_3017`, row 6: no sign was shown anywhere)", () => {
  let st = typed(pencil(open("pocket-pencil-sign", setOf("s_019")), "s_019"), "-9");
  assert.equal(bubble(st).value, "-9", "the minus that was typed stays in the box");
  st = enter(st);
  assert.equal(stepOf(st, "s_019").params.depth, 9, "9 the other way: out of the block, where a cut takes nothing");
  near(vol(st), 72000, "nothing is cut");
});

test("a parameter's name typed at a pocket's pencil ties the depth the way the pocket goes, and it stays a pocket when the parameter changes (`in_3017`, row 6)", () => {
  const first = open("pocket-pencil-sign", setOf("s_019"));
  let st: AppState = { ...first, session: run(first.session, { type: "setParameter", name: "wall", expr: "9" }) };
  st = enter(typed(pencil(st, "s_019"), "wall"));
  assert.equal(stepOf(st, "s_019").params.depth, -9, st.session.message ?? "");
  assert.equal(stepOf(st, "s_019").links?.depth, "-(wall)", "the formula is kept with the way the step goes");
  st = reduce(st, { type: "paramSet", name: "wall", expr: "12" }, env);
  assert.equal(stepOf(st, "s_019").params.depth, -12, "the pocket follows the parameter, still a pocket");
  near(vol(st), 72000 - 25 * Math.PI * 12, "12 deep (seen 71057.5222)");
});

test("the pencil of \"Push / pull 5 mm\": the bubble has the pull's own 5 and 10 typed is a pull of 10, not a thickness to the hole behind the face (`in_3017`, row 7: the block was cut to under half, the boss left loose)", () => {
  const whole = open("pull-pencil-size", setOf("s_024"));
  near(vol(whole), 26406.43650781679, "the model before the pencil, as the tester had it");
  let st = pencil(whole, "s_024");
  assert.equal(st.op?.kind, "pushpull", "the pull opens by its end face");
  assert.deepEqual(bubble(st), { label: "Distance", value: "5" }, "the step's own number, not the 45.236729 mm of body behind the face's middle");
  assert.equal(st.op?.measured, undefined, "no line through the body says what the number is measured to: it is not a thickness");
  st = enter(typed(st, "10"));
  assert.equal(st.op, null, st.session.message ?? "the number is taken");
  assert.equal(stepOf(st, "s_024").params.depth, 10);
  assert.ok(atEnd(st), "the model is back at the end of the history");
  assert.equal(bodies(st), 1, "one body (before the change two: 11414.76 and 896.99)");
  near(vol(st), 26406.43650781679 + 5 * 40 * 10, "5 mm more of a face 40 x 10 (seen 28406.4365)");
});

test("the pencil of a step cut 5 deep that has a Hollow after it: the bubble says Depth 5, and 10 typed is 10 deep (`in_3017`, row 19: it said Size, the height left under the step, and the cut became 20 deep)", () => {
  const whole = open("step-cut-size", setOf("s_030"));
  near(vol(whole), 17112, "the model before the pencil, as the tester had it");
  let st = pencil(whole, "s_030");
  assert.deepEqual(bubble(st), { label: "Depth", value: "5" });
  st = enter(typed(st, "10"));
  assert.equal(st.op, null, st.session.message ?? "the number is taken");
  assert.equal(stepOf(st, "s_030").params.depth, -10, "10 deep, a cut still");
  near(vol(st), 16512, "the review's own arithmetic (before the change 15312)");
});

test("the number the step has already, typed at its pencil, is said to be that and nothing is made (`in_3017`)", () => {
  const st = enter(typed(pencil(open("pull-pencil-size", setOf("s_024")), "s_024"), "5"));
  assert.ok(st.op, "the operation stays open");
  assert.match(st.session.message ?? "", /the step is 5 mm already/);
  const none = enter(typed(pencil(open("pull-pencil-size", setOf("s_024")), "s_024"), "0"));
  assert.ok(none.op, "a distance of nothing does not take the step out: the operation stays open");
  assert.match(none.session.message ?? "", /a distance of 0 makes nothing/);
  assert.equal(stepOf(none, "s_024").params.depth, 5);
});

test("the box of a pocket's depth in the History list has the number the row shows, and a number given there keeps the pocket a pocket (`in_3017`, rows 6 and 16)", () => {
  const st = open("pocket-pencil-sign", setOf("s_019"));
  assert.deepEqual(boxes(st, "s_019"), [{ key: "depth", label: "Depth (mm)", value: 5 }], "5, as the row says, for a depth kept as -5");
  const set = reduce(st, { type: "stepSet", id: "s_019", key: "depth", value: 7 }, env);
  assert.equal(stepOf(set, "s_019").params.depth, -7);
  near(vol(set), 72000 - 25 * Math.PI * 7, "7 deep (seen 71450.2213)");
  const same = reduce(st, { type: "stepSet", id: "s_019", key: "depth", value: 5 }, env);
  assert.equal(same.session.history, st.session.history, "the number it has is no change");
  const tied = reduce({ ...st, session: run(st.session, { type: "setParameter", name: "wall", expr: "9" }) }, { type: "stepLink", id: "s_019", key: "depth", expr: "wall" }, env);
  assert.equal(stepOf(tied, "s_019").links?.depth, "-(wall)", "a name typed in that box is that number the same way");
  assert.equal(stepOf(tied, "s_019").params.depth, -9);
});

test("a Move changed by its pencil with a body made after it: what is shown is said, and Enter in its box brings the later body back (`in_3017`, row 21: the model stayed as it was at that step until Esc, with no words)", () => {
  const whole = open("rolled-back");
  assert.equal(bodies(whole), 2);
  let st = pencil(whole, "s_016");
  assert.equal(st.stepEdit, "s_016", "its number is opened in the list");
  assert.equal(bodies(st), 1, "the model is shown as it was at the Move (`dec_history_navigation`)");
  assert.equal(st.session.message, SHOWN_AT_STEP, "and that is said, with the way back");
  // the box left without Enter (another number of the step may be next): the change is made, the numbers stay open, and what is shown is still said
  const left = reduce(st, { type: "stepSet", id: "s_016", key: "value", value: 55 }, env);
  assert.equal(left.stepEdit, "s_016");
  assert.equal(left.session.message, SHOWN_AT_STEP);
  // Enter: applied and closed, the model back at the end
  st = reduce(st, { type: "stepSet", id: "s_016", key: "value", value: 70, entered: true }, env);
  assert.equal(st.stepEdit, null, "the numbers are closed");
  assert.ok(atEnd(st), "the model is back at the end of the history");
  assert.equal(bodies(st), 2, "the second body is in view again");
  assert.equal(stepOf(st, "s_016").params.value, 70);
  assert.notEqual(st.session.message, SHOWN_AT_STEP);
});

test("a pencil that opens an operation at an earlier step says what is shown too, and at the last step nothing is said (`in_3017`, row 21)", () => {
  assert.equal(pencil(open("pull-pencil-size", setOf("s_024")), "s_024").session.message, SHOWN_AT_STEP, "the pull has two steps after it");
  assert.equal(pencil(open("pocket-pencil-sign", setOf("s_019")), "s_019").session.message, null, "the pocket is the last step: all of the model is in view");
});

test("a line repeat opened again by its pencil stands as when it was made: the arrow its copies go along is in use, so its number bubbles are up (`in_3017`, row 23: no arrow was in use and there were no bubbles)", () => {
  const st = pencil(open("repeat-pencil"), "s_016");
  assert.ok(st.repeat, st.session.message ?? "the repeat opens again");
  assert.equal(st.repeat.chosen, "cnt:x", "the arrow that counts the copies along X, as a new line repeat begins");
  assert.deepEqual(st.repeat.op.patStart?.slice(0, 2), [6, 20], "with the numbers the step has: 6 copies 20 apart");
});

test("a size typed on a flat face of a turned body is kept as typed: 26 is 6 more than the 20 the block has, not 5.999999 (`in_3017`, row 30: the size behind the face was read off the triangles, 20.000001)", () => {
  const st = open("millionth", setOf("s_015"));
  const sc = scene(st.session);
  const flat = Object.values(sc.parts).filter((p) => p.kind === "plane" && p.origin === "body" && !p.curved && !p.rounded && !!p.mesh);
  assert.equal(flat.length, 6, "the six flat faces of the turned, filleted block");
  const sizes: number[] = [];
  for (const p of flat) {
    const r = startOp(sc, [p.ref as Ref], "pushpull", viewAxes(st.cam));
    assert.ok(r.ok, r.ok ? "" : r.why);
    const op = measuredAt(sc, r.op, null) as Op;
    const size = sizeShown(op)!;
    sizes.push(size);
    assert.ok([20, 40, 60].some((x) => Math.abs(size - x) < EXACT), `the size behind a face is the block's own, 20, 40 or 60 (it is ${size}; the triangles gave 20.000001)`);
    const made = runOp(st.session, { ...op, auto: false, typed: String(size + 6) });
    const cmd = made?.cmd;
    assert.ok(cmd?.type === "addStep", "the pull is a step of its own (the block was turned since)");
    assert.equal(cmd.step.params.depth, 6, "6 more, to the last digit");
  }
  assert.deepEqual(sizes.map((x) => Math.round(x)).sort((a, b) => a - b), [20, 20, 40, 40, 60, 60]);
});

test("a wall's pull changed to a size at which a fillet beside it is made as a region: the change is made and only the note is said, not \"that size cannot be made\" (`in_3017`; the owner's file of `in_2978`)", () => {
  // (the tester's cylinder of 30 with a fillet of 3 on its rim, turned twice, its wall pulled 2: the pull is changed as a later pull of the same wall changes it, the step's own depth)
  const st = open("radius-diameter");
  const s = st.session, sc = scene(s);
  const pull = sc.steps.at(-1)!;
  assert.equal(pull.type, "pushPull");
  const wall = Object.values(sc.parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.round && p.rounded === "CYLINDRE");
  assert.ok(wall, "the round wall of the turned cylinder");
  const r = startOp(sc, [wall.ref as Ref], "pushpull", viewAxes(st.cam));
  assert.ok(r.ok, r.ok ? "" : r.why);
  const depth = Number(pull.params.depth), to = -12.5; // (a wall of radius 2.5 under a fillet of 3: the fillet cannot be a smooth round there)
  const made = runOp(s, { ...r.op, auto: false, edit: { kind: "stepDepth", step: pull.id, depth }, value: to - depth, typed: "" });
  assert.ok(made, "the change is run");
  assert.notEqual(made.session.history, s.history, "the change is made");
  assert.equal(scene(made.session).steps.find((x) => x.id === pull.id)!.params.depth, to);
  assert.deepEqual(Object.keys(made.session.outcome.errors).filter((id) => !(id in s.outcome.errors)), [], "no step is left in error");
  assert.match(made.session.message ?? "", /^the fillet could not be made as a smooth round/, "the note of the fillet is passed on as it is");
  assert.doesNotMatch(made.session.message ?? "", /cannot be made/, "and nothing says the size could not be made: it was");
});
