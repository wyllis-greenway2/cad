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

test("a number typed at the pencil of a Push / pull that would push its face right through the body is refused in words, the body stays; a smaller one is made (review of `in_3017`; `in_2692`, `dec_edits_saturate`)", () => {
  // (block 60 x 40 x 30 with its +X side pulled 5: 65 mm of body behind the face. A typed number is the step's new depth, so with the step at -5 the first number that goes through is 60 (the block's own length: moved 55, as much as is behind), and 55 leaves 5 mm. Seen before the mend: -60 typed made the step 60 the other way, the body was gone and nothing was said)
  const SIDE = 40 * 30, PULLED: Command = { type: "addStep", step: { id: "s_024", type: "pushPull", parts: ["b/body/f@1,0,0,30"], params: { depth: 5, nx: 1, ny: 0, nz: 0, fd: 30, px: 30, py: 0, pz: 15, fname: "x_s_015:side:d/e_001.s1", extend: 1 } } } as unknown as Command;
  const file = read("pocket-pencil-sign");
  const block = (depth: number): AppState => {
    const commands = [...file.commands.slice(0, 4), { ...PULLED, step: { ...(PULLED as Extract<Command, { type: "addStep" }>).step, params: { ...(PULLED as Extract<Command, { type: "addStep" }>).step.params, depth } } } as Command];
    const s = (openSession(kernel, JSON.stringify({ format: file.format, version: file.version, base: file.base, commands, cursor: commands.length })) as unknown as { value: Session }).value;
    return { ...createState(s), cam: homeCamera(), panel: "history" };
  };
  for (const [depth, through, least] of [[5, ["-60", "-65", "-70"], "-55"], [-5, ["60", "70"], "54"]] as const) {
    const was = block(depth);
    near(vol(was), (60 + depth) * SIDE, `${depth}: the block as pulled`);
    for (const number of through) {
      const st = enter(typed(pencil(was, "s_024"), number));
      assert.ok(st.session.message?.startsWith("that cut would go right through"), `${depth}, ${number} typed: said (${st.session.message})`);
      assert.equal(stepOf(st, "s_024").params.depth, depth, `${depth}, ${number} typed: the step is as it was`);
      assert.equal(bodies(st), 1, `${depth}, ${number} typed: the body stays`);
      near(vol(st), (60 + depth) * SIDE, `${depth}, ${number} typed: the body is as it was`);
    }
    const st = enter(typed(pencil(was, "s_024"), least));
    assert.equal(st.op, null, st.session.message ?? "a cut that leaves some of the body is taken");
    near(vol(st), (60 - Math.abs(Number(least))) * SIDE, `${depth}, ${least} typed: what is left of the block`);
  }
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

test("a second parameter's name typed in the box of a pocket's depth keeps the pocket a pocket, as the first did: the box shows the formula without the way, as it shows the number (review of `in_3017`, row 6)", () => {
  // (seen before the mend: `wall` gave -(wall), then `deep` typed in the same box was tied with no sign, the depth was 7 the other way and the pocket was gone, 72000)
  const first = open("pocket-pencil-sign", setOf("s_019"));
  let st: AppState = { ...first, stepEdit: "s_019", session: run(run(first.session, { type: "setParameter", name: "wall", expr: "9" }), { type: "setParameter", name: "deep", expr: "7" }) };
  st = reduce(st, { type: "stepLink", id: "s_019", key: "depth", expr: "wall" }, env);
  assert.equal(stepOf(st, "s_019").links?.depth, "-(wall)");
  assert.deepEqual(boxes(st, "s_019")?.map((f) => [f.value, f.expr]), [[9, "wall"]], "the box shows the name, beside a row that says 9");
  st = reduce(st, { type: "stepLink", id: "s_019", key: "depth", expr: "deep" }, env);
  assert.equal(stepOf(st, "s_019").links?.depth, "-(deep)", "the second name is tied the way the pocket goes");
  assert.equal(stepOf(st, "s_019").params.depth, -7);
  near(vol(st), 72000 - 25 * Math.PI * 7, "the pocket is 7 deep");
  // a minus typed there is the other way, as a minus typed at the pencil is
  const other = reduce(st, { type: "stepLink", id: "s_019", key: "depth", expr: "-deep" }, env);
  assert.equal(stepOf(other, "s_019").params.depth, 7);
  // a formula a file from before keeps with its own sign is shown and taken as it is
  const old = { ...first, stepEdit: "s_019", session: run(run(first.session, { type: "setParameter", name: "wall", expr: "9" }), { type: "linkParam", id: "s_019", key: "depth", expr: "wall*-1" }) };
  assert.deepEqual(boxes(old, "s_019")?.map((f) => [f.value, f.expr]), [[9, "wall*-1"]]);
  const changed = reduce(old, { type: "stepLink", id: "s_019", key: "depth", expr: "wall*-2" }, env);
  assert.equal(stepOf(changed, "s_019").links?.depth, "wall*-2");
  assert.equal(stepOf(changed, "s_019").params.depth, -18);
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

test("the box of a Move at an earlier step left without Enter: the bar says Enter or Esc brings the later steps back, and Enter on the page does (review of `in_3017`, row 21: only Esc did)", () => {
  let st = pencil(open("rolled-back"), "s_016");
  st = reduce(st, { type: "stepSet", id: "s_016", key: "value", value: 70 }, env); // (the box left: a click elsewhere, the keypad put away)
  assert.equal(st.stepEdit, "s_016", "the numbers stay open: another number may be next");
  assert.equal(st.session.message, SHOWN_AT_STEP);
  assert.equal(bodies(st), 1);
  st = enter(st);
  assert.equal(st.stepEdit, null, "Enter closes the numbers");
  assert.ok(atEnd(st), "the model is back at the end");
  assert.equal(bodies(st), 2, "the later body is in view again");
  assert.equal(stepOf(st, "s_016").params.value, 70, "the number given is kept");
  assert.equal(st.session.message, null, "nothing is said of a step shown any more");
});

test("Enter on the number a Move has already, written another way, closes its numbers and brings the later body back (review of `in_3017`, row 21: `40.0` for 40 left the model at that step)", () => {
  const whole = open("rolled-back");
  const has = Number(stepOf(whole, "s_016").params.value);
  let st = pencil(whole, "s_016");
  assert.equal(bodies(st), 1);
  st = reduce(st, { type: "stepSet", id: "s_016", key: "value", value: has, entered: true }, env); // (the box sends the number read from the text: the same number)
  assert.equal(st.stepEdit, null, "the numbers are closed");
  assert.ok(atEnd(st) && bodies(st) === 2, "the model is back at the end, the later body in view");
  assert.equal(st.session.history.commands.length, whole.session.history.commands.length, "nothing was changed");
  assert.equal(st.session.message, null);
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
