// Cancel throws the change away: nothing is left to Redo (`in_3174`, the finding `narrow-8`; `in_3176`, question 19), and what the person had before is not lost by it: `dropAhead` (`operation/history.ts`),
// `dropTakenBack` (`interaction/session.ts`, from Esc on an open operation).
// Written to be run in a testing session; not run when written.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene, bodyVolume } from "../src/interaction/session.ts";
import { opCommand } from "../src/interaction/operations.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { homeCamera } from "../src/interaction/camera.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { faceName } from "../src/compiler/body.ts";
import { newHistory, exec, undo, undoOff, redo, redoOn, canRedo, canRedoOn, goTo, toggleInsert, takeBack, dropAhead, lastDoneAt } from "../src/operation/history.ts";
import type { History } from "../src/operation/history.ts";
import type { Command } from "../src/operation/commands.ts";

await kernel.init();
const env = { w: 800, h: 600, now: 0 };
const add = (id: string): Command => ({ type: "addStep", step: { id, type: "move", parts: [], params: { axis: 0, value: 1 } } });
const did = (h: History, c: Command): History => { const r = exec(h, c); assert.ok(r.ok, r.ok ? "" : r.error); return r.ok ? r.value : h; };
const steps = (h: History): string[] => h.commands.map((c) => (c.type === "addStep" ? c.step.id : c.type));

test("[in_3174] what was taken back and then dropped cannot be done again, by either Redo", () => {
  const h = did(did(newHistory(), add("s_001")), add("s_002"));
  const d = dropAhead(undo(h));
  assert.deepEqual(steps(d), ["s_001"]);
  assert.equal(d.cursor, 1);
  assert.equal(d.snapshots.length, 2);
  assert.equal(canRedo(d), false);
  assert.equal(canRedoOn(d), false);
  assert.equal(redo(d), d);
  assert.equal(redoOn(d), d);
  assert.equal(goTo(d, 2).cursor, 1);
});

test("[in_3174] at the end nothing is dropped: what Ctrl+Z took off before can still be put back", () => {
  const h = undoOff(did(did(newHistory(), add("s_001")), add("s_002")));
  assert.equal(dropAhead(h), h);
  assert.deepEqual(steps(redoOn(dropAhead(h))), ["s_001", "s_002"]);
});

test("[in_3176] Cancel at an earlier step (inserting) takes out what was put in and keeps the steps after it", () => {
  const h = did(did(newHistory(), add("s_001")), add("s_002"));
  const made = did(toggleInsert(goTo(h, 1)), add("s_003"));
  const cancelled = dropAhead(takeBack(made)); // (what Esc on an operation does)
  assert.deepEqual(steps(cancelled), ["s_001", "s_002"]);
  assert.equal(cancelled.cursor, 1);
  assert.equal(canRedo(cancelled), true, "the step after it is still to come");
});

test("[in_3174] dropping the end keeps when each remaining thing was done", () => {
  let h = did(did(newHistory(), add("s_001")), add("s_002"));
  h = did(toggleInsert(goTo(h, 1)), add("s_003")); // (made in the middle, after s_002 was)
  h = did(goTo(h, h.commands.length), add("s_004"));
  const d = dropAhead(undo(h));
  assert.deepEqual(steps(d), ["s_001", "s_003", "s_002"]);
  assert.equal(lastDoneAt(d), 1);
  assert.deepEqual(steps(undoOff(d)), ["s_001", "s_002"], "Ctrl+Z takes back s_003, the thing last done that is left");
});

test("[in_3174] a face pushed and then cancelled: the body and the history are as before, and Redo has nothing", () => {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), worldRef("XY"), [-20, -10, 0], [20, 10, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 20 } } });
  let st: AppState = { ...createState(s), cam: homeCamera() };
  const commands = st.session.history.commands, volume = bodyVolume(st.session);
  st = { ...st, session: { ...st.session, click: { ...st.session.click, selection: [faceName([0, 0, 1], 20)] } } };
  st = reduce(st, { type: "runAction", id: "op:pushpull" }, env);
  assert.ok(st.op, `the push opens as an operation (message: ${st.session.message ?? "none"})`);
  // what a drag let go does: the step is made and the operation stays open
  const made = run(st.session, opCommand(scene(st.session), { ...st.op!, value: 8 })!);
  st = { ...st, session: made, op: { ...st.op!, value: 8, made: true } };
  assert.ok(Math.abs(bodyVolume(st.session) - volume) > 1, "the face was pushed");
  st = reduce(st, { type: "escape" }, env);
  assert.equal(st.op, null);
  assert.ok(Math.abs(bodyVolume(st.session) - volume) < 1e-6);
  assert.deepEqual(st.session.history.commands, commands);
  assert.equal(st.session.history.cursor, commands.length, "no step waits after the cursor");
  st = reduce(st, { type: "redo" }, env);
  assert.equal(st.session.message, "nothing to redo");
  assert.ok(Math.abs(bodyVolume(st.session) - volume) < 1e-6);
});
