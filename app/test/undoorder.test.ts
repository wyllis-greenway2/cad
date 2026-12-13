// Ctrl+Z takes back the thing last done, one thing at a time, and Ctrl+Y puts it back (`dec_nothing_taken_away_unasked` point 4, `in_2578`, `in_2741`): also when numbers of earlier steps were changed by
// their pencils, which puts a command in the middle of the list (`insertExec`, `History.order` in `operation/history.ts`). Before `in_2741` the history remembered one such place and the next command forgot
// it: Ctrl+Z then took the end of the list and left the change in the middle standing. The first two tests are the two sequences seen in a page (`docs/roadmap.md`, the page checks of `in_2740`).
// Written to be run in a testing session. Everything goes through `reduce`, as the page does: the pencil of a row, the digits typed, Enter.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { createSession, openSession, saveText, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { homeCamera } from "../src/interaction/camera.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";
import type { Step } from "../src/operation/scene.ts";
import { stepOfPart } from "../src/interaction/facestep.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 } as never;
const state = (s: Session, sel: Ref[] = []): AppState => ({ ...createState(s), cam: homeCamera(), session: { ...s, click: { ...s.click, selection: sel as never } } });
const stepOf = (st: AppState, id: string): Step | undefined => scene(st.session).steps.find((x) => x.id === id);
const num = (st: AppState, id: string, key: string): number => Number(stepOf(st, id)?.params[key] ?? 0);
const atEnd = (st: AppState): boolean => st.session.history.cursor === st.session.history.commands.length && !st.session.history.inserting;
const commands = (st: AppState): number => st.session.history.commands.length;
const text = (st: AppState): string => saveText(st.session);
const undo = (st: AppState): AppState => reduce(st, { type: "undo" }, env);
const redo = (st: AppState): AppState => reduce(st, { type: "redo" }, env);
const typed = (st: AppState, what: string): AppState => [...what].reduce((s, key) => reduce(s, { type: "typed", key, shift: false }, env), st);
/** The pencil of the step's row, a number typed, Enter: as in the page. The model is back at the end of the history when the operation closes. */
function pencil(st: AppState, id: string, value: number): AppState {
  const open = reduce(st, { type: "stepEdit", id }, env);
  assert.ok(open.op, `the step ${id} opens as an operation (message: ${open.session.message ?? "none"})`);
  const done = reduce(typed(open, String(value)), { type: "typed", key: "Enter", shift: false }, env);
  assert.equal(done.op, null, `the number is taken (message: ${done.session.message ?? "none"})`);
  assert.ok(atEnd(done), "the model is back at the end of the history");
  return done;
}
/** A number of a step set in its row of the History list with the bar at that step (`stepGo`, `stepSet`), then back to the last step. */
function setAt(st: AppState, id: string, key: string, value: number): AppState {
  const last = scene(st.session).steps.at(-1)!.id;
  const set = reduce(reduce(st, { type: "stepGo", id }, env), { type: "stepSet", id, key, value }, env);
  const back = reduce(set, { type: "stepGo", id: last }, env);
  assert.ok(atEnd(back), "back at the last step");
  return back;
}

/** A block 60 x 40 standing 10 up from the plane (`s_block`), a boss of radius 6 through it that stands 8 above it (`s_boss`, an extrusion of 18 that adds), and a pocket of radius 3 cut 5 up into the block under the boss (`s_cut`). */
function bossAndCut(): Session {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), XY, [-30, -20, 0], [30, 20, 0], [1, 0, 0], [0, 1, 0]); s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: "s_block", type: "extrude", parts: r.lines, params: { depth: 10 } } });
  const c = drawCircle(scene(s), XY, [15, 0, 0], 6); s = run(s, c.command);
  s = run(s, { type: "addStep", step: { id: "s_boss", type: "extrude", parts: [c.circle as never], params: { depth: 18, mode: "add" } } });
  const d = drawCircle(scene(s), XY, [15, 0, 0], 3); s = run(s, d.command);
  s = run(s, { type: "addStep", step: { id: "s_cut", type: "extrude", parts: [d.circle as never], params: { depth: 5, mode: "cut" } } });
  assert.ok(!s.message, s.message ?? "");
  return s;
}
/** A plate 60 x 40 going 10 down from the plane (`s_block`) with a boss of radius 4 at (15, 0) standing 5 on it (`s_boss`). */
function bossed(): Session {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), XY, [-30, -20, 0], [30, 20, 0], [1, 0, 0], [0, 1, 0]); s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: "s_block", type: "extrude", parts: r.lines, params: { depth: -10 } } });
  const c = drawCircle(scene(s), XY, [15, 0, 0], 4); s = run(s, c.command);
  s = run(s, { type: "addStep", step: { id: "s_boss", type: "extrude", parts: [c.circle as never], params: { depth: 5, mode: "add" } } });
  assert.ok(!s.message, s.message ?? "");
  return s;
}
/** Two blocks 10 x 10 apart, each a body (`s_100` 10 high, `s_101` 10 high), and a move of the first by 5 (`s_102`). */
function twoAndMove(): Session {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  const b = drawRectangle(scene(s), XY, [30, 0, 0], [40, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, b.command);
  s = run(s, { type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: 10, mode: "new" } } } as never);
  s = run(s, { type: "addStep", step: { id: "s_102", type: "move", parts: ["b/x_s_100/o"], params: { axis: 1, value: 5, body: "x_s_100" } } } as never);
  assert.ok(!s.message, s.message ?? "");
  return s;
}
/** A third block beside the two (`s_103`), made where the history stands. */
function third(st: AppState): AppState {
  const c = drawRectangle(scene(st.session), XY, [60, 0, 0], [70, 10, 0], [1, 0, 0], [0, 1, 0]);
  const s = run(run(st.session, c.command), { type: "addStep", step: { id: "s_103", type: "extrude", parts: c.lines, params: { depth: 4, mode: "new" } } } as never);
  assert.ok(!s.message, s.message ?? "");
  return { ...st, session: s };
}

test("[in_2741] seen in a page: a cut switched to both ways, then the boss's depth and then the block's changed by their pencils; Ctrl+Z three times takes them back in the order done, Ctrl+Y puts them back", () => {
  let st = state(bossAndCut());
  const read = (x: AppState) => [num(x, "s_block", "depth"), num(x, "s_boss", "depth"), num(x, "s_cut", "both")];
  const t0 = text(st);
  st = { ...st, session: run(st.session, { type: "setStepParams", id: "s_cut", params: { both: 1 } }) }; // (the bar's switch of the cut: `cut:both:` in `control/modal.ts`)
  const t1 = text(st);
  st = pencil(st, "s_boss", 15);
  const t2 = text(st);
  st = pencil(st, "s_block", 20);
  const t3 = text(st);
  assert.deepEqual(read(st), [20, 15, 1]);
  assert.deepEqual(st.session.outcome.errors, {});
  st = undo(st);
  assert.deepEqual(read(st), [10, 15, 1], "the first Ctrl+Z: the block's change, which was done last");
  assert.equal(text(st), t2);
  st = undo(st);
  assert.deepEqual(read(st), [10, 18, 1], "the second: the boss's change (it took the both-ways switch and left the boss's change standing)");
  assert.equal(text(st), t1);
  st = undo(st);
  assert.deepEqual(read(st), [10, 18, 0], "the third: the both-ways switch (it took the cut itself)");
  assert.ok(stepOf(st, "s_cut"), "the cut is still there");
  assert.equal(text(st), t0, "the model and its file are as before the three changes");
  st = redo(st);
  assert.deepEqual(read(st), [10, 18, 1]);
  assert.equal(text(st), t1);
  st = redo(st);
  assert.deepEqual(read(st), [10, 15, 1]);
  assert.equal(text(st), t2, "the change is put back where it was in the list, not at its end");
  st = redo(st);
  assert.deepEqual(read(st), [20, 15, 1]);
  assert.equal(text(st), t3);
  assert.deepEqual(st.session.outcome.errors, {});
});

test("[in_2741] seen in a page: a boss repeated round a point, the boss's depth changed by its pencil, the repeat opened again and its count changed; each Ctrl+Z takes one of them back, the last done first", () => {
  const s = bossed();
  const wall = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!(p.curved || p.round) && ((m) => m?.step === "s_boss" && m.by === "part")(stepOfPart(scene(s), p.ref)));
  assert.ok(wall, "the round wall of the boss");
  let st = reduce(state(s, [wall!.ref]), { type: "runAction", id: "op:circular" }, env);
  assert.ok(st.repeat?.op.feat?.on, `a repeat of the boss begins (message: ${st.session.message ?? "none"})`);
  st = reduce(reduce(st, { type: "entry", field: 0, text: "6" }, env), { type: "repeatApply" }, env);
  assert.equal(st.repeat, null, st.session.message ?? "");
  const rep = scene(st.session).steps.at(-1)!;
  assert.equal(rep.type, "pattern");
  const read = (x: AppState) => [num(x, "s_boss", "depth"), stepOf(x, rep.id) ? num(x, rep.id, "count") : null];
  const stray = (x: AppState) => Object.keys(scene(x.session).parts).filter((r) => /\.rp$/.test(r));
  assert.deepEqual(read(st), [5, 6]);
  const t1 = text(st);
  st = pencil(st, "s_boss", 8);
  const t2 = text(st);
  st = reduce(st, { type: "stepEdit", id: rep.id }, env);
  assert.ok(st.repeat, `the repeat opens again (message: ${st.session.message ?? "none"})`);
  st = reduce(reduce(st, { type: "entry", field: 0, text: "3" }, env), { type: "repeatApply" }, env);
  assert.equal(st.repeat, null, st.session.message ?? "");
  assert.deepEqual(read(st), [8, 3]);
  const t3 = text(st);
  st = undo(st);
  assert.deepEqual(read(st), [8, 6], "the first Ctrl+Z: the count");
  st = undo(st);
  assert.deepEqual(read(st), [5, 6], "the second: the boss's change, and only that (the repeat went, and the change stayed or went with it)");
  assert.deepEqual(stray(st), []);
  assert.equal(text(st), t1);
  st = undo(st);
  assert.deepEqual(read(st), [5, null], "the third: the repeat");
  assert.deepEqual(stray(st), [], "with the parts it was set up by");
  st = redo(st);
  assert.deepEqual(read(st), [5, 6]);
  assert.equal(text(st), t1);
  st = redo(st);
  assert.deepEqual(read(st), [8, 6]);
  assert.equal(text(st), t2);
  st = redo(st);
  assert.deepEqual(read(st), [8, 3]);
  assert.equal(text(st), t3);
});

test("[in_2741] changes at earlier steps between a step made at the bar, a new step, a row moved in the list and a suppress: every Ctrl+Z takes one command back, the last done first, and every Ctrl+Y puts it back where it was", () => {
  let st: AppState = { ...state(twoAndMove()), panel: "history" };
  const texts = [text(st)];
  const did = (next: AppState): void => { assert.equal(commands(next), commands(st) + 1, `one command for each thing done (message: ${next.session.message ?? "none"})`); st = next; texts.push(text(st)); };
  did(setAt(st, "s_100", "depth", 12)); // a number of the first step, at the bar
  { // a step made with the bar at the second step: it goes in there, with its sketch (two commands)
    const at = reduce(st, { type: "stepGo", id: "s_101" }, env);
    const c = drawRectangle(scene(at.session), XY, [60, 0, 0], [70, 10, 0], [1, 0, 0], [0, 1, 0]);
    const drawn = { ...at, session: run(at.session, c.command) };
    assert.ok(!drawn.session.message, drawn.session.message ?? "");
    const made = { ...drawn, session: run(drawn.session, { type: "addStep", step: { id: "s_103", type: "extrude", parts: c.lines, params: { depth: 4, mode: "new" } } } as never) };
    assert.ok(!made.session.message, made.session.message ?? "");
    const end = (x: AppState) => reduce(x, { type: "stepGo", id: "s_102" }, env);
    did(end(drawn)); did(end(made));
  }
  did({ ...st, session: run(st.session, { type: "setStepParams", id: "s_102", params: { value: 7 } }) }); // at the end
  did(setAt(st, "s_101", "depth", 7)); // an earlier step again
  did(reduce(st, { type: "stepMove", id: "s_103", before: null }, env)); // a row moved to the end of the list
  assert.equal(scene(st.session).steps.at(-1)!.id, "s_103", st.session.message ?? "");
  did({ ...st, session: run(st.session, { type: "suppressStep", id: "s_101", on: true }) });
  did({ ...st, session: run(st.session, { type: "setStepParams", id: "s_103", params: { depth: 6 } }) });
  const n = texts.length - 1;
  assert.equal(new Set(texts).size, texts.length, "each thing done changed the file");
  for (let k = n - 1; k >= 0; k--) {
    const before = commands(st);
    st = undo(st);
    assert.equal(commands(st), before - 1, `Ctrl+Z ${n - k}: one command`);
    assert.equal(text(st), texts[k], `Ctrl+Z ${n - k}: the model is as it was before the thing done ${k + 1}th`);
  }
  for (let k = 1; k <= n; k++) {
    st = redo(st);
    assert.equal(text(st), texts[k], `Ctrl+Y ${k}: the thing done ${k}th is back`);
  }
  // and part of the way back, something else done: what was undone is forgotten, and the order of the rest stays
  st = undo(undo(undo(st)));
  assert.equal(text(st), texts[n - 3]);
  st = { ...st, session: run(st.session, { type: "setStepParams", id: "s_102", params: { value: 9 } }) };
  assert.equal(redo(st).session.message, "nothing to redo");
  st = undo(st);
  assert.equal(text(st), texts[n - 3]);
  st = undo(st);
  assert.equal(text(st), texts[n - 4]);
});

test("[in_2741] a move opened again and changed after a number of an earlier step was changed: Ctrl+Z puts the old move back, the next takes the earlier change, the next the move", () => {
  let st: AppState = { ...state(twoAndMove()), panel: "history" };
  const read = (x: AppState) => [num(x, "s_100", "depth"), stepOf(x, "s_102") ? num(x, "s_102", "value") : null];
  st = setAt(st, "s_100", "depth", 12);
  st = pencil(st, "s_102", 9);
  assert.deepEqual(read(st), [12, 9]);
  assert.equal(scene(st.session).steps.length, 3, "the move is changed, not made twice");
  st = undo(st);
  assert.deepEqual(read(st), [12, 5], "the move as it was");
  st = undo(st);
  assert.deepEqual(read(st), [10, 5], "the change of the earlier step: it was done before the move was opened again, and after the move was made");
  st = undo(st);
  assert.deepEqual(read(st), [10, null], "the move");
  st = redo(redo(redo(st)));
  assert.deepEqual(read(st), [12, 9]);
});

test("[in_2741] it is saved in the file: opened again, Ctrl+Z still takes back the thing last done; a file with no change in the middle is written as before, and a file saved before this opens to the same model", () => {
  const plain = state(twoAndMove());
  assert.ok(!("order" in JSON.parse(text(plain))), "nothing was done in the middle: nothing about the order is written");
  let st: AppState = { ...plain, panel: "history" };
  const t0 = text(st);
  st = setAt(st, "s_100", "depth", 12);
  const t1 = text(st);
  st = third(st);
  const t2 = text(st);
  st = setAt(st, "s_101", "depth", 7);
  const t3 = text(st);
  const file = JSON.parse(t3) as { commands: unknown[]; order?: number[] };
  assert.equal(file.order?.length, file.commands.length, "when each command was done is in the file");
  const opened = openSession(kernel, t3);
  assert.ok(opened.ok);
  if (!opened.ok) return;
  let again = state(opened.value);
  assert.equal(text(again), t3, "saved again it is the same file");
  again = undo(again);
  assert.equal(text(again), t2, "the change of the second block, done last");
  again = undo(undo(again)); // (the third block: its step and its sketch)
  assert.equal(text(again), t1);
  again = undo(again);
  assert.equal(text(again), t0, "the change of the first block, done first");
  assert.ok(!("order" in JSON.parse(text(again))));
  // a file saved before this (no `order`), and one whose `order` is not a number for each command: read as done in the order of the list, the same model
  const { order: _o, ...old } = file;
  for (const f of [old, { ...old, order: [0, 1] }, { ...old, order: file.commands.map(() => 1) }, { ...old, order: "x" }]) {
    const was = openSession(kernel, JSON.stringify(f));
    assert.ok(was.ok, "it opens");
    if (!was.ok) return;
    assert.deepEqual(scene(was.value).steps, scene(st.session).steps, "the same steps");
    assert.deepEqual(was.value.outcome.errors, {});
    const back = undo(state(was.value));
    assert.deepEqual((JSON.parse(text(back)) as { commands: unknown[] }).commands, file.commands.slice(0, -1), "Ctrl+Z takes the last of the list, as it did");
  }
});
