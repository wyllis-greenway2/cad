// A change at an earlier step that later commands cannot follow is kept, with those commands marked as failed (`in_2006`); the project saved then must open again, those commands still failed (`in_997`: work is not
// lost). A file that names something that was never made is damaged and is still refused. `operation/history.ts` (`namesGone`, `replayEachSteps`) and `operation/file.ts` (`fromText`, `fromSettled`). No kernel.
// Written to be run in a testing session; not run when written.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { fromText, fromSettled, toText } from "../src/operation/file.ts";
import { newHistory, exec, goTo, toggleInsert, lastDoneAt } from "../src/operation/history.ts";
import type { History } from "../src/operation/history.ts";
import type { Command } from "../src/operation/commands.ts";
import type { Scene } from "../src/operation/scene.ts";
import { emptyScene } from "../src/operation/scene.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";

const XY = worldRef("XY");
const same = (s: Scene) => s;
const did = (h: History, c: Command): History => { const r = exec(h, c); assert.ok(r.ok, r.ok ? "" : r.error); return r.ok ? r.value : h; };
const opened = (text: string): History => { const r = fromText(text, same); assert.ok(r.ok, r.ok ? "" : r.error); return (r as { value: History }).value; };
/** where the failed commands stand in the list, with why */
const failures = (h: History): [number, string][] => h.commands.flatMap((c, i): [number, string][] => { const why = h.failed?.get(c); return why === undefined ? [] : [[i, why]]; });

/** A rectangle, then a relation on its first side and one on its second; then, back after the rectangle, its first side deleted: the first relation cannot be made again. */
function lineGone(): { h: History; side: Ref } {
  const r = drawRectangle(emptyScene(), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]);
  let h = did(newHistory(), r.command);
  h = did(h, { type: "addRelation", relation: { id: "r_002", kind: "horizontal", parts: [r.lines[0]!] } });
  h = did(h, { type: "addRelation", relation: { id: "r_003", kind: "vertical", parts: [r.lines[1]!] } });
  h = did(toggleInsert(goTo(h, 1)), { type: "deletePart", ref: r.lines[0]! });
  assert.equal(failures(h).length, 1, "the relation on the deleted side is kept as failed");
  assert.equal(failures(h)[0]![0], 2);
  return { h: goTo(h, h.commands.length), side: r.lines[0]! };
}

test("[in_2006] a project saved with a failed command opens again with that command still failed, and the ones after it made", () => {
  const { h } = lineGone();
  const o = opened(toText(h));
  assert.equal(o.commands.length, 4);
  assert.equal(o.cursor, 4);
  assert.deepEqual(failures(o), failures(h));
  assert.deepEqual(o.scene.relations.map((x) => x.id), ["r_003"]);
  assert.equal(lastDoneAt(o), 1, "the deletion, made last, is still the thing Ctrl+Z takes back");
  assert.equal(toText(o), toText(opened(toText(o))), "and it stays the same when saved and opened again");
});

test("[in_2006] saved with the cursor at the change, it opens there, inserting, with the failure kept for the command after it", () => {
  const { h } = lineGone();
  const o = opened(toText(goTo(h, 2)));
  assert.equal(o.cursor, 2);
  assert.equal(o.inserting, true);
  assert.deepEqual(failures(o), failures(h));
});

test("[in_2006] a step taken out before the command that changes its number: the file opens, the change still marked", () => {
  let h = did(newHistory(), { type: "addStep", step: { id: "s_001", type: "move", parts: [], params: { axis: 0, value: 1 } } });
  h = did(h, { type: "setStepParams", id: "s_001", params: { value: 4 } });
  h = did(toggleInsert(goTo(h, 1)), { type: "removeStep", id: "s_001" });
  assert.equal(failures(h).length, 1);
  assert.deepEqual(failures(opened(toText(h))), failures(h));
});

test("[in_997] the failures sent back by the kernel's thread are put on the same commands (`fromSettled`); scenes that do not match the file are refused", () => {
  const { h } = lineGone();
  const r = fromSettled(toText(h), h.snapshots, same, failures(h));
  assert.ok(r.ok, r.ok ? "" : r.error);
  if (r.ok) assert.deepEqual(failures(r.value), failures(h));
  const short = fromSettled(toText(h), h.snapshots.slice(1), same, failures(h));
  assert.ok(!short.ok && /does not replay/.test(short.error));
});

test("[in_997] a file that names something never made, makes a thing twice or holds a command of no known kind is refused", () => {
  const { h } = lineGone();
  const good = JSON.parse(toText(h)) as { commands: Command[]; cursor: number };
  const refused = (bad: Command): string => {
    const commands = [...good.commands, bad];
    const r = fromText(JSON.stringify({ ...good, order: undefined, commands, cursor: commands.length }), same);
    assert.ok(!r.ok, `opened with ${JSON.stringify(bad)}`);
    return r.ok ? "" : r.error;
  };
  assert.match(refused({ type: "addRelation", relation: { id: "r_005", kind: "horizontal", parts: ["d/e_099.s0" as Ref] } }), /does not replay/);
  assert.match(refused({ type: "removeStep", id: "s_099" }), /does not replay/);
  assert.match(refused(good.commands[0]!), /does not replay/);
  assert.match(refused({ type: "noSuchCommand" } as never), /damaged/);
});

// (a repeat whose figure was deleted before it was made fails with words that name nothing: "there is nothing to repeat")
test("[in_2006] a repeat whose figure was deleted at an earlier step: the project saved then opens again, the repeat still failed", () => {
  const c = drawCircle(emptyScene(), XY, [0, 0, 0], 5);
  let h = did(newHistory(), c.command);
  h = did(h, { type: "pattern", id: "pa_002", kind: "linear", parts: [c.centre, c.circle], plane: XY, params: [2, 20, 0] } as never);
  h = did(toggleInsert(goTo(h, 1)), { type: "deleteParts", refs: [c.circle, c.centre] });
  assert.equal(failures(h).length, 1, "the repeat is kept as failed in the session");
  assert.deepEqual(failures(opened(toText(h))), failures(h));
});
