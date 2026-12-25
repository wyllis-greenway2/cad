// A page that stopped while it worked a step out is restored without that step, and with everything else (`dec_frozen_page_recovery`, `in_2491`, `in_2492`): `withoutStep` in `platform/autosave.ts`.
// Written to be run in a testing session; not run when written.
import test from "node:test";
import assert from "node:assert/strict";
import { withoutStep } from "../src/platform/autosave.ts";
import { fromText, toText } from "../src/operation/file.ts";
import { newHistory, exec, goTo, toggleInsert, lastDoneAt } from "../src/operation/history.ts";
import type { History } from "../src/operation/history.ts";
import type { Command } from "../src/operation/commands.ts";
import type { Scene } from "../src/operation/scene.ts";

const same = (s: Scene) => s;
const add = (id: string): Command => ({ type: "addStep", step: { id, type: "move", parts: [], params: { axis: 0, value: 1 } } });
const set = (id: string): Command => ({ type: "setStepParams", id, params: { value: 2 } });
const did = (h: History, c: Command): History => { const r = exec(h, c); assert.ok(r.ok, r.ok ? "" : r.error); return r.ok ? r.value : h; };
const file = (commands: Command[], cursor = commands.length): string => JSON.stringify({ format: "cad-project", version: 1, linkMark: 1, base: {}, commands, cursor });
const commandsOf = (text: string): Command[] => (JSON.parse(text) as { commands: Command[] }).commands;
/** every step the commands add, those inside a batch too */
const added = (cs: readonly Command[]): string[] => cs.flatMap((c) => (c.type === "batch" ? added(c.commands) : c.type === "addStep" ? [c.step.id] : []));

test("[in_2491] the step stopped on goes with every command that names it, the others stay, and the cursor moves back by what went before it", () => {
  const text = file([add("s_001"), add("s_002"), add("s_003"), set("s_002"), { type: "suppressStep", id: "s_002", on: true }, set("s_003")]);
  const r = withoutStep(text, "x_s_002");
  assert.equal(r.step, "s_002");
  assert.deepEqual(commandsOf(r.text), [add("s_001"), add("s_003"), set("s_003")]);
  assert.equal((JSON.parse(r.text) as { cursor: number }).cursor, 3);
  assert.equal(withoutStep(text, "x_s_002.1").step, "s_002", "a further body of the step names the same step");
});

test("[in_2492] a command of the step that stands after the cursor goes too, and only what stood before the cursor moves it", () => {
  const r = withoutStep(file([add("s_001"), add("s_002"), add("s_003"), set("s_002")], 3), "x_s_002");
  assert.deepEqual(commandsOf(r.text), [add("s_001"), add("s_003")]);
  assert.equal((JSON.parse(r.text) as { cursor: number }).cursor, 2);
});

test("[in_2492] a mark that names no step of the file, or a text that is not a project, leaves the text as it was", () => {
  const text = file([add("s_001")]);
  for (const op of ["x_s_009", "s_s_001", "", "clear"]) assert.deepEqual(withoutStep(text, op), { text, step: null }, `"${op}"`);
  assert.deepEqual(withoutStep("{ not json", "x_s_001"), { text: "{ not json", step: null });
});

test("[in_2491] what is restored opens, with everything before the step that was left out", () => {
  const h = did(did(newHistory(), add("s_001")), add("s_002"));
  const r = withoutStep(toText(h), "x_s_002");
  const o = fromText(r.text, same);
  assert.ok(o.ok, o.ok ? "" : o.error);
  if (!o.ok) return;
  assert.deepEqual(o.value.scene.steps.map((x) => x.id), ["s_001"]);
  assert.equal(o.value.cursor, 1);
});

// (a step is often written inside a batch: figures extruded together, faces pushed together, a turn, a move that carries a sketch)
test("[in_2491] a step added inside a batch is left out too, or the page would stop on it again", () => {
  const r = withoutStep(file([add("s_001"), { type: "batch", commands: [add("s_002"), add("s_003")] }]), "x_s_003");
  assert.equal(r.step, "s_003");
  const left = added(commandsOf(r.text));
  assert.ok(left.includes("s_001"));
  assert.ok(!left.includes("s_003"), `still added: ${left.join(", ")}`);
});

test("[in_2491] a step whose name goes on after its number (one of several faces, one of several turns) is found by the mark", () => {
  const r = withoutStep(file([add("s_001"), add("s_002f0")]), "x_s_002f0");
  assert.equal(r.step, "s_002f0");
  assert.deepEqual(added(commandsOf(r.text)), ["s_001"]);
});

test("[in_2801] a restore keeps when each thing was done: Ctrl+Z still takes back the thing last done, not the end of the list", () => {
  let h = did(did(newHistory(), add("s_001")), add("s_002"));
  h = did(toggleInsert(goTo(h, 1)), add("s_003")); // (made in the middle, after s_002 was)
  h = did(goTo(h, h.commands.length), add("s_004"));
  const before = fromText(toText(goTo(h, h.commands.length)), same);
  assert.ok(before.ok && lastDoneAt(before.value) === 3, "the file as saved says s_004 was done last");
  const o = fromText(withoutStep(toText(h), "x_s_004").text, same);
  assert.ok(o.ok, o.ok ? "" : o.error);
  if (!o.ok) return;
  assert.deepEqual(added(o.value.commands), ["s_001", "s_003", "s_002"]);
  assert.equal(lastDoneAt(o.value), 1, "s_003, made after s_002, is the thing last done");
});

test("[in_2491] a batch with nothing left in it goes, and the cursor, the order and the failed places go with the commands", () => {
  const text = JSON.stringify({ format: "cad-project", version: 1, linkMark: 1, base: {}, commands: [add("s_001"), { type: "batch", commands: [add("s_002f0"), set("s_002f0")] }, add("s_003"), add("s_004")], cursor: 3, order: [0, 3, 1, 2], failed: [1, 3] });
  const r = JSON.parse(withoutStep(text, "x_s_002f0.1").text) as { commands: Command[]; cursor: number; order: number[]; failed: number[] };
  assert.deepEqual(r.commands, [add("s_001"), add("s_003"), add("s_004")]);
  assert.equal(r.cursor, 2);
  assert.deepEqual(r.order, [0, 1, 2]);
  assert.deepEqual(r.failed, [2]);
});

// (one thing done is one command: half of it left in would be a state the person never made)
test("[in_2491] the batch that put the step in goes whole: what was done with it does not stay behind", () => {
  const record: Command = { type: "addStep", step: { id: "s_003", type: "move", parts: [], params: { axis: 1, value: 4 } } };
  const carried = { type: "transformFigure", parts: [], plane: "d/p", newPlane: "d/p.k0", turns: [], pivot: [0, 0, 0], translate: [30, 0, 0] } as unknown as Command;
  const r = withoutStep(file([add("s_001"), { type: "batch", commands: [add("s_002"), carried] }, record]), "x_s_002");
  assert.deepEqual(commandsOf(r.text), [add("s_001"), record]);
  assert.equal((JSON.parse(r.text) as { cursor: number }).cursor, 2);
});

test("[in_2491] a move of steps in History that names the step left out does not stop the restore from opening", () => {
  let h = did(did(did(newHistory(), add("s_001")), add("s_002")), add("s_003"));
  h = did(h, { type: "moveSteps", ids: ["s_003"], before: "s_001" });
  for (const op of ["x_s_003", "x_s_001"]) {
    const o = fromText(withoutStep(toText(h), op).text, same);
    assert.ok(o.ok, o.ok ? "" : o.error);
  }
  h = did(h, { type: "moveSteps", ids: ["s_002", "s_003"], before: null });
  const o = fromText(withoutStep(toText(h), "x_s_003").text, same);
  assert.ok(o.ok, o.ok ? "" : o.error);
  if (o.ok) assert.deepEqual(o.value.scene.steps.map((x) => x.id), ["s_001", "s_002"]);
});
