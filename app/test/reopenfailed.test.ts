// A change at an earlier step that later commands cannot follow is kept, with those commands marked as failed (`in_2006`); the project saved then must open again, those commands still failed (`in_997`: work is not
// lost). A file that names something that was never made is damaged and is still refused. `operation/history.ts` (`keptByWords`, `replayEachSteps`) and `operation/file.ts` (`fromText`, `fromSettled`). No kernel.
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

/** The text without its record of what failed: what a file saved before the record was written looks like (`ProjectFile.failed`). */
const unrecorded = (text: string): string => { const { failed: _f, ...rest } = JSON.parse(text) as { failed?: number[] }; return JSON.stringify(rest); };
/** A change put in after the first `at` commands. */
const insertAt = (h: History, at: number, ...make: ((s: Scene) => Command)[]): History => {
  const h1 = make.reduce((acc, m) => did(acc, m(acc.scene)), toggleInsert(goTo(h, at)));
  return goTo(h1, h1.commands.length);
};
const rectangle = () => drawRectangle(emptyScene(), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]);
const circle = () => drawCircle(emptyScene(), XY, [0, 0, 0], 5);

/** One history for each way a command is left failed by a change put in before it, with what it is refused with. */
const KINDS: [string, () => History, RegExp[]][] = [
  ["a repeat with nothing left to repeat", () => {
    const c = circle();
    const h = did(did(newHistory(), c.command), { type: "pattern", id: "pa_002", kind: "linear", parts: [c.centre, c.circle], plane: XY, params: [2, 20, 0] });
    return insertAt(h, 1, () => ({ type: "deleteParts", refs: [c.circle, c.centre] }));
  }, [/^there is nothing to repeat$/]],
  ["a repeat of what is repeated already", () => {
    const c = circle();
    const h = did(did(newHistory(), c.command), { type: "pattern", id: "pa_002", kind: "linear", parts: [c.centre, c.circle], plane: XY, params: [2, 20, 0] });
    return insertAt(h, 1, () => ({ type: "pattern", id: "pa_003", kind: "linear", parts: [c.centre, c.circle], plane: XY, params: [2, 0, 20] }));
  }, [/already repeated/]],
  ["a group of what is in a group already", () => {
    const r = rectangle();
    const h = did(did(newHistory(), r.command), { type: "group", id: "g_002", items: [r.lines[0]!, r.lines[1]!] });
    return insertAt(h, 1, () => ({ type: "group", id: "g_003", items: [r.lines[0]!, r.lines[2]!] }));
  }, [/is already in a group$/]],
  ["a parameter taken away that a step now uses", () => {
    let h = did(newHistory(), rectangle().command);
    h = did(did(h, { type: "setParameter", name: "w", expr: "5" }), { type: "removeParameter", name: "w" });
    return insertAt(h, 2, () => ({ type: "addStep", step: { id: "s_002", type: "move", parts: [], params: { axis: 0, value: 1 } } }), () => ({ type: "linkParam", id: "s_002", key: "value", expr: "w" }));
  }, [/^step s_002 uses w$/]],
  ["a stretch along one axis with a circle now in the way", () => {
    const h = did(did(newHistory(), rectangle().command), { type: "stretch", factors: [2, 1, 1], pivot: [0, 0, 0] });
    return insertAt(h, 1, (s) => drawCircle(s, XY, [30, 30, 0], 3).command);
  }, [/would become an ellipse/]],
  ["a line on a corner that is gone, and a relation on that line", () => {
    const r = rectangle();
    let h = did(newHistory(), r.command);
    const side = (i: number) => h.scene.parts[r.lines[i]!] as { a: Ref; b: Ref };
    const [from, to] = [side(0).a, side(2).a];
    const across = "d/e_002.d" as Ref;
    h = did(h, { type: "addPart", part: { ref: across, kind: "line", origin: "drawn", plane: XY, movable: true, a: from, b: to } });
    h = did(h, { type: "addRelation", relation: { id: "r_003", kind: "horizontal", parts: [across] } });
    return insertAt(h, 1, () => ({ type: "deletePart", ref: from }));
  }, [/uses .*, which does not exist$/, /^relation uses d\/e_002\.d, which does not exist$/]],
];

for (const [name, make, why] of KINDS) {
  test(`[in_2006] ${name}: the project saved then opens again, the same commands still failed`, () => {
    const h = make();
    assert.equal(failures(h).length, why.length);
    failures(h).forEach(([, said], i) => assert.match(said, why[i]!));
    for (const text of [toText(h), unrecorded(toText(h))]) { // (saved now, and saved before the file said which failed)
      const o = opened(text);
      assert.deepEqual(failures(o), failures(h));
      assert.equal(o.commands.length, h.commands.length);
      assert.deepEqual({ ...o.scene, counter: 0 }, { ...h.scene, counter: 0 }); // (the model; the session's counter may be further on, past names a failed command once made)
    }
  });
}

test("[in_997] the file says which commands failed, and only when some did; what it says is kept whatever the words", () => {
  const { h } = lineGone();
  const j = JSON.parse(toText(h)) as { commands: Command[]; cursor: number; failed: number[] };
  assert.deepEqual(j.failed, failures(h).map(([i]) => i));
  assert.equal("failed" in (JSON.parse(toText(did(newHistory(), rectangle().command))) as object), false);
  // (a second rectangle of the same names, which without the record is a damaged file)
  const twice = { ...j, order: undefined, commands: [...j.commands, j.commands[0]!], cursor: j.commands.length + 1 };
  assert.ok(!fromText(JSON.stringify(twice), same).ok);
  assert.deepEqual(failures(opened(JSON.stringify({ ...twice, failed: [...j.failed, j.commands.length] }))).map(([i]) => i), [2, 4]);
});

test("[in_997] without the record, or with one that names no such command, a damaged file is still refused; a command of no known kind is refused even when listed", () => {
  const c = circle();
  const good = JSON.parse(toText(did(newHistory(), c.command))) as { commands: Command[] };
  const refused = (bad: Command, failed?: unknown[]): string => {
    const r = fromText(JSON.stringify({ ...good, commands: [...good.commands, bad], cursor: 2, ...(failed ? { failed } : {}) }), same);
    assert.ok(!r.ok, `opened with ${JSON.stringify(bad)}`);
    return r.ok ? "" : r.error;
  };
  const neverMade: Command = { type: "pattern", id: "pa_002", kind: "linear", parts: ["d/e_099.p0" as Ref], plane: XY, params: [2, 20, 0] };
  assert.match(refused(neverMade), /does not replay/);
  assert.match(refused(neverMade, ["1", 7, -1, null]), /does not replay/);
  assert.match(refused({ type: "noSuchCommand" } as never, [1]), /damaged/);
  assert.match(refused({ type: "setRadius", ref: c.circle, radius: -1 }), /does not replay/);
});

test("[in_997] without the record, a formula that is wrong in itself is a damaged file, not a command left failed", () => {
  const base = JSON.parse(toText(did(did(newHistory(), rectangle().command), { type: "addStep", step: { id: "s_002", type: "move", parts: [], params: { axis: 0, value: 1 } } }))) as { commands: Command[] };
  const bad: Command[] = [
    { type: "setParameter", name: "w", expr: "1+*" },
    { type: "setParameter", name: "w", expr: "1/0" },
    { type: "setParameter", name: "w", expr: "w+1" },
    { type: "linkParam", id: "s_002", key: "value", expr: "(2" },
    { type: "batch", commands: [{ type: "linkParam", id: "s_002", key: "value", expr: "nope(1)" }] },
  ];
  for (const c of bad) {
    const r = fromText(JSON.stringify({ ...base, commands: [...base.commands, c], cursor: 3 }), same);
    assert.ok(!r.ok && /does not replay/.test(r.error), `opened with ${JSON.stringify(c)}`);
  }
});

test("[in_997] a command listed as failed whose step is not a whole one is refused: the History could not name its row", () => {
  const first: Command = { type: "addStep", step: { id: "s_001", type: "move", parts: [], params: { axis: 0, value: 1 } } };
  const good = JSON.parse(toText(did(newHistory(), first))) as { commands: Command[] };
  const half = { type: "addStep", step: { id: "s_001" } } as unknown as Command;
  for (const c of [half, { type: "batch", commands: [half] } as Command, { type: "addStep" } as unknown as Command]) {
    const r = fromText(JSON.stringify({ ...good, commands: [first, c], cursor: 2, failed: [1] }), same);
    assert.ok(!r.ok, `opened with ${JSON.stringify(c)}`);
  }
});
