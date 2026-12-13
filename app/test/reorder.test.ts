// Moving a step in the History list (`dec_feature_history_rows`, `in_2705`: "ordinary drag for reorder"): a row dragged to another place puts its step there by one command (one undo, saved in the
// file); a move that would put a step before what it needs (its body, the face its sketch is on, the face or edge it works on, any body at all) is refused before it is made, with why; the steps of a gear, a
// cam or a planetary set move together or not at all; a later step that cannot be made in the new order is kept and marked, as after any change.
// Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { settings } from "../src/shared/settings.ts";
import { createSession, openSession, saveText, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { doStepMove, doStepPencil } from "../src/interaction/control/modal.ts";
import { notAPlace } from "../src/interaction/control/history.ts";
import { newHistory, exec, goTo, toggleInsert, cursorOfList, standsAsList, movesSteps, MOVED_LATER } from "../src/operation/history.ts";
import type { History } from "../src/operation/history.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { emptyScene } from "../src/operation/scene.ts";
import type { Scene, Step } from "../src/operation/scene.ts";
import { apply, movedSteps } from "../src/operation/commands.ts";
import { panelOf, MOVE_LOST } from "../src/interaction/panels.ts";
import { movePlan, moveRefusal, moveCommand, moveBlock, moveSaid, needsOf, groupOf, REORDER_WORDS } from "../src/interaction/reorder.ts";
import { changeWords } from "../src/interaction/changewords.ts";
import { ROW_DRAG } from "../src/ui/look.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 } as never;
const order = (s: Session | Scene): string[] => ("history" in s ? scene(s) : s).steps.map((x) => x.id);
const bodies = (s: Session): number => Object.values(scene(s).parts).filter((p) => p.kind === "body").length;
const historyRows = (st: AppState) => panelOf("history", scene(st.session), [], st.session.outcome.errors, null, st.session.history, st.stepEdit)!.rows;
const stepRow = (st: AppState, id: string) => historyRows(st).find((r) => r.id === id && !r.child)!;
const bodyOf = (s: Session, id: string) => Object.values(scene(s).parts).find((p) => p.kind === "body" && (p as { id?: string }).id === `x_${id}`)!;

/** A 10 x 10 x 10 block (`s_100`) with a 4 x 4 pocket 5 deep cut into it from the same plane (`s_101`). */
function pocket(): Session {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  const b = drawRectangle(scene(s), XY, [3, 3, 0], [7, 7, 0], [1, 0, 0], [0, 1, 0]); s = run(s, b.command);
  s = run(s, { type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: 5, mode: "cut" } } } as never);
  return s;
}
/** Two blocks apart (`s_100`, `s_101`), each a body of its own. */
function two(): Session {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  const b = drawRectangle(scene(s), XY, [30, 0, 0], [40, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, b.command);
  s = run(s, { type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: 10, mode: "new" } } } as never);
  return s;
}
/** Two blocks apart and a Move of the second by itself (`s_102`, which names the body `x_s_101`). */
function twoAndMove(): Session {
  const s0 = two();
  return run(s0, { type: "addStep", step: { id: "s_102", type: "move", parts: [bodyOf(s0, "s_101").ref], params: { axis: 0, value: 5, body: "x_s_101" } } } as never);
}
/** Steps written by hand, with the names the kernel would have given what they made: two extrusions, a pull of the second's end face, a fillet of an edge of each. */
const named = (): Scene => ({
  ...emptyScene(),
  steps: [
    { id: "s_1", type: "extrude", parts: [], params: { depth: 10 } },
    { id: "s_2", type: "extrude", parts: [], params: { depth: 5, mode: "add" } },
    { id: "s_3", type: "pushPull", parts: [], params: { depth: -2, fname: "x_s_2:end" } },
    { id: "s_4", type: "edgeMod", parts: [], params: { mode: "fillet", value: 1, enames: "x_s_1:start|x_s_1:side:d/e_1;x_s_2:end|x_s_2:side:d/e_9" } },
  ],
});

test("[in_2705] the command puts steps at another place in the list and changes nothing else; several keep the order they had; a step that is not there, or a step put before itself, is refused", () => {
  const steps: Step[] = [1, 2, 3, 4].map((n) => ({ id: `s_${n}`, type: "move", parts: [], params: { axis: 0, value: n } }));
  const base: Scene = { ...emptyScene(), steps };
  const up = apply(base, { type: "moveSteps", ids: ["s_3"], before: "s_1" });
  assert.ok(up.ok);
  if (!up.ok) return;
  assert.deepEqual(order(up.value), ["s_3", "s_1", "s_2", "s_4"]);
  assert.equal(up.value.steps[0], steps[2], "the step itself is untouched: its id, its numbers, its marks");
  assert.equal(up.value.counter, base.counter);
  const end = apply(base, { type: "moveSteps", ids: ["s_1"], before: null });
  assert.ok(end.ok && order(end.value).join() === "s_2,s_3,s_4,s_1", "null: at the end");
  const both = apply(base, { type: "moveSteps", ids: ["s_4", "s_2"], before: "s_1" });
  assert.ok(both.ok && order(both.value).join() === "s_2,s_4,s_1,s_3", "several go together, in the order of the list");
  const same = apply(base, { type: "moveSteps", ids: ["s_1"], before: "s_2" });
  assert.ok(same.ok && same.value === base, "where it stands already: the very scene");
  assert.equal(apply(base, { type: "moveSteps", ids: ["s_9"], before: null }).ok, false);
  assert.equal(apply(base, { type: "moveSteps", ids: ["s_1"], before: "s_9" }).ok, false);
  assert.equal(apply(base, { type: "moveSteps", ids: ["s_1", "s_2"], before: "s_2" }).ok, false);
  assert.equal(apply(base, { type: "moveSteps", ids: [], before: null }).ok, false);
  assert.equal(typeof movedSteps(steps, ["s_9"], null), "string");
  assert.match(changeWords(base, { type: "moveSteps", ids: ["s_1"], before: null }), /move of a step/);
});

test("[in_2705] what a step needs is read from the names the model keeps: the body its numbers name, the face its sketch is on, the faces and edges it works on", () => {
  const sc = named();
  const needs = needsOf(sc);
  assert.deepEqual([...needs.get("s_1")!], []);
  assert.deepEqual([...needs.get("s_3")!], [["s_2", "part"]], "a pull needs the step that made its face");
  assert.deepEqual([...needs.get("s_4")!].sort(), [["s_1", "part"], ["s_2", "part"]], "a fillet needs the steps that made the faces its edges lie between");
  assert.equal(needsOf(sc), needs, "worked out once for a scene");
  // a step made from a sketch on a face needs the step that made the face; a step that names a body needs the step that made it (the further bodies of a step, `x_<step>.1`, too)
  const onFace: Scene = {
    ...sc,
    parts: {
      ...sc.parts,
      "d/pl": { ref: "d/pl", kind: "plane", origin: "drawn", plane: null, movable: false, at: [0, 0, 15], u: [1, 0, 0], v: [0, 1, 0], onBody: true, face: "x_s_2:end" },
      "d/cc": { ref: "d/cc", kind: "corner", origin: "drawn", plane: "d/pl", movable: true, at: [2, 2, 15] },
      "d/c": { ref: "d/c", kind: "circle", origin: "drawn", plane: "d/pl", movable: true, center: "d/cc", radius: 1 },
    } as never,
    steps: [...sc.steps, { id: "s_5", type: "extrude", parts: ["d/c"] as never, params: { depth: 3, mode: "add" } }, { id: "s_6", type: "move", parts: [], params: { axis: 0, value: 5, body: "x_s_1.1" } }, { id: "s_10", type: "move", parts: [], params: { axis: 0, value: 1 } }],
  };
  assert.deepEqual([...needsOf(onFace).get("s_5")!], [["s_2", "sketch"]]);
  assert.deepEqual([...needsOf(onFace).get("s_6")!], [["s_1", "body"]]);
  assert.deepEqual([...needsOf(onFace).get("s_10")!], [], "a step that names nothing needs nothing");
  assert.match(moveRefusal(onFace, "s_5", "s_2") ?? "", /cannot go before .*: its sketch is on a face that step makes/);
  assert.match(moveRefusal(onFace, "s_6", "s_1") ?? "", /cannot go before .*: it works on the body that step makes/);
});

test("[in_2705] a move that puts a step before what it needs, or what needs it before it, is refused with why, before anything is made; a move that keeps them in order is allowed", () => {
  const sc = named();
  assert.match(moveRefusal(sc, "s_3", "s_2") ?? "", /cannot go before .*: it works on a face or an edge that step makes/, "the pull before the extrusion whose face it pulls");
  assert.match(moveRefusal(sc, "s_3", "s_1") ?? "", /cannot go before/, "further up is no better");
  assert.match(moveRefusal(sc, "s_4", "s_2") ?? "", /cannot go before/);
  assert.match(moveRefusal(sc, "s_2", null) ?? "", /cannot go after .*: that step works on a face or an edge this one makes/, "the extrusion after the pull of its face");
  assert.match(moveRefusal(sc, "s_2", "s_4") ?? "", /cannot go after/);
  assert.deepEqual(movePlan(sc, "s_4", "s_3"), { ok: true, ids: ["s_4"], before: "s_3", same: false }, "the fillet before the pull: both still come after what they need");
  assert.deepEqual(moveCommand(sc, "s_4", "s_3"), { ok: true, ids: ["s_4"], command: { type: "moveSteps", ids: ["s_4"], before: "s_3" } });
  assert.equal(moveRefusal(sc, "s_3", null), null, "what neither the model's names nor a join say is not refused: the pull after the fillet");
  assert.equal(moveCommand(sc, "s_3", "s_2").ok, false);
  // let go where it stands: nothing to do, and no command
  for (const before of ["s_3", "s_4"]) assert.deepEqual(movePlan(sc, "s_3", before), { ok: true, ids: ["s_3"], before, same: true });
  assert.deepEqual(movePlan(sc, "s_4", null), { ok: true, ids: ["s_4"], before: null, same: true });
  assert.deepEqual(moveCommand(sc, "s_4", null), { ok: true, ids: ["s_4"], command: null });
  assert.deepEqual(movePlan(sc, "s_9", null), { ok: false, why: REORDER_WORDS.nothing });
  assert.deepEqual(movePlan(sc, "s_3", "s_9"), { ok: false, why: REORDER_WORDS.nothing });
});

test("[in_2705] a step that only works on what is there (a cut, a fillet, a move) is not left with no body before it", () => {
  const s = pocket();
  assert.match(moveRefusal(scene(s), "s_101", "s_100") ?? "", /needs a body before it/, "the cut before the block it cuts");
  assert.match(moveRefusal(scene(s), "s_100", null) ?? "", /needs a body before it/, "and the block after its cut");
  // two bodies, each made by its own step: either may come first
  assert.equal(moveRefusal(scene(two()), "s_101", "s_100"), null);
  // a model that had such a step already (a cut whose block was deleted) is not held to it by another move
  const bare: Scene = { ...emptyScene(), steps: [{ id: "s_1", type: "extrude", parts: [], params: { depth: 5, mode: "cut" } }, { id: "s_2", type: "extrude", parts: [], params: { depth: 5 } }, { id: "s_3", type: "extrude", parts: [], params: { depth: 5, mode: "new" } }] };
  assert.equal(moveRefusal(bare, "s_3", "s_2"), null);
  // a suppressed step makes no body
  const off: Scene = { ...emptyScene(), steps: [{ id: "s_1", type: "extrude", parts: [], params: { depth: 5 } }, { id: "s_2", type: "extrude", parts: [], params: { depth: 5 }, suppressed: true }, { id: "s_3", type: "move", parts: [], params: { axis: 0, value: 1 } }] };
  assert.match(moveRefusal(off, "s_1", null) ?? "", /needs a body before it/);
});

test("[in_2705] a step that names a body is refused before the step that made the body, in the model: nothing changes and why is said; a legal move is one command, undone and redone as one", () => {
  let st: AppState = { ...createState(twoAndMove()), panel: "history" };
  const was = order(st.session);
  assert.deepEqual(was, ["s_100", "s_101", "s_102"]);
  const refused = reduce(st, { type: "stepMove", id: "s_102", before: "s_101" }, env);
  assert.deepEqual(order(refused.session), was);
  assert.equal(refused.session.history.commands.length, st.session.history.commands.length, "no command was made");
  assert.match(refused.session.message ?? "", /cannot go before .*: it works on the body that step makes/);
  assert.match(reduce(st, { type: "stepMove", id: "s_101", before: null }, env).session.message ?? "", /cannot go after .*: that step works on the body this one makes/);
  // the first block to the end: nothing needs it
  const n = st.session.history.commands.length;
  st = reduce(st, { type: "stepMove", id: "s_100", before: null }, env);
  assert.deepEqual(order(st.session), ["s_101", "s_102", "s_100"]);
  assert.equal(st.session.history.commands.length, n + 1, "one command");
  // (the first block said nothing of its own and is no longer first: the same command makes it say that it stands apart, as it did, so the kernel does not judge it again at its new place)
  assert.deepEqual(st.session.history.commands[n], { type: "batch", commands: [{ type: "moveSteps", ids: ["s_100"], before: null }, { type: "setStepParams", id: "s_100", params: { mode: "new" } }] });
  assert.equal(scene(st.session).steps.find((x) => x.id === "s_100")!.params.mode, "new");
  assert.deepEqual(st.session.outcome.errors, {}, "every step is still made");
  assert.equal(bodies(st.session), 2);
  assert.equal(st.stepSel, "s_100", "the step moved stays chosen in the list");
  assert.match(st.session.message ?? "", /moved to the end of the list/);
  const back = reduce(st, { type: "undo" }, env);
  assert.deepEqual(order(back.session), was, "one undo");
  assert.deepEqual(order(reduce(back, { type: "redo" }, env).session), ["s_101", "s_102", "s_100"], "and redo moves it again");
  // let go where it stood: nothing is made and nothing is said
  const still = reduce(st, { type: "stepMove", id: "s_100", before: null }, env);
  assert.equal(still.session.history.commands.length, n + 1);
});

test("[in_2705] it is saved in the file: opened again the steps stand in the order they were moved to; a model in which nothing was moved is written as before", () => {
  const s = run(two(), { type: "moveSteps", ids: ["s_101"], before: "s_100" });
  assert.deepEqual(order(s), ["s_101", "s_100"]);
  const text = saveText(s);
  assert.ok(text.includes('"moveSteps"'));
  const opened = openSession(kernel, text);
  assert.ok(opened.ok);
  if (!opened.ok) return;
  assert.deepEqual(order(opened.value), ["s_101", "s_100"]);
  assert.deepEqual(opened.value.outcome.errors, {});
  assert.ok(!saveText(two()).includes("moveSteps"));
});

test("[in_2705] a later step that cannot be made in the new order is kept in the list and marked with why, as after any change; undo puts the order back", () => {
  // (the History list refuses this very move before it is made; the command is given here as a file could hold it, to see what the model does with an order a step cannot be made in)
  const s = pocket();
  assert.deepEqual(s.outcome.errors, {});
  let st: AppState = { ...createState(run(s, { type: "moveSteps", ids: ["s_101"], before: "s_100" })), panel: "history" };
  assert.deepEqual(order(st.session), ["s_101", "s_100"], "the move stays");
  assert.match(st.session.outcome.errors["s_101"] ?? "", /nothing to cut from/);
  assert.ok(stepRow(st, "s_101").error, "its row is marked, with why");
  assert.equal(stepRow(st, "s_100").error, undefined);
  assert.equal(bodies(st.session), 1, "the block is made");
  st = reduce(st, { type: "undo" }, env);
  assert.deepEqual(order(st.session), ["s_100", "s_101"]);
  assert.deepEqual(st.session.outcome.errors, {});
});

test("[in_2705] the steps of a gear, a cam or a planetary set move together, or not at all; nothing is put between them", () => {
  const g = (id: string, gear: string, type: Step["type"] = "extrude"): Step => ({ id, type, parts: [], params: { ...(type === "extrude" ? { depth: 4, mode: "new" } : {}), gear } });
  const sc: Scene = { ...emptyScene(), steps: [g("a", "g_1"), g("b", "g_1", "toothChamfer"), { id: "s_9", type: "extrude", parts: [], params: { depth: 3, mode: "new" } }, g("c", "g_2"), g("d", "g_2", "toothChamfer")] };
  assert.equal(groupOf(sc, sc.steps[0]!), "g:g_1");
  assert.equal(groupOf(sc, sc.steps[2]!), null);
  assert.deepEqual(moveBlock(sc, "b"), { ok: true, ids: ["a", "b"] }, "either row takes the gear's steps with it");
  assert.deepEqual(moveBlock(sc, "s_9"), { ok: true, ids: ["s_9"] });
  const plan = movePlan(sc, "b", null);
  assert.deepEqual(plan, { ok: true, ids: ["a", "b"], before: null, same: false });
  const done = apply(sc, { type: "moveSteps", ids: ["a", "b"], before: null });
  assert.ok(done.ok && order(done.value).join() === "s_9,c,d,a,b");
  assert.deepEqual(movePlan(sc, "a", "s_9"), { ok: true, ids: ["a", "b"], before: "s_9", same: true }, "let go right after itself: it stands there");
  assert.equal(moveRefusal(sc, "s_9", "d"), REORDER_WORDS.inside, "not into the middle of another gear's steps");
  assert.equal(moveRefusal(sc, "s_9", "b"), REORDER_WORDS.inside);
  assert.equal(moveRefusal(sc, "a", "d"), REORDER_WORDS.inside, "nor one gear into another");
  assert.equal(moveRefusal(sc, "s_9", "a"), null, "before a gear's first step, or after its last, is between gears");
  assert.equal(moveRefusal(sc, "s_9", null), null);
  // a gear whose steps do not stand together (something was put between them) is not moved
  const apart: Scene = { ...emptyScene(), steps: [g("a", "g_1"), { id: "s_9", type: "extrude", parts: [], params: { depth: 3, mode: "new" } }, g("b", "g_1", "toothChamfer")] };
  assert.deepEqual(moveBlock(apart, "a"), { ok: false, why: REORDER_WORDS.apart });
  assert.equal(moveRefusal(apart, "b", null), REORDER_WORDS.apart);
  assert.equal(moveRefusal(apart, "s_9", null), null, "the step between them can be taken out");
  // a planetary set: its gears' steps and the steps of its carrier and housing are one
  const set: Scene = { ...emptyScene(), planetaries: [{ id: "q_1", sunId: "q_1s", ringId: "q_1r", planetIds: ["q_1p1"] }] as never, steps: [g("x", "q_1s"), g("y", "q_1r"), g("z", "q_1p1"), { id: "w", type: "extrude", parts: [], params: { depth: 2, mode: "new", planetary: "q_1" } }, { id: "s_9", type: "extrude", parts: [], params: { depth: 3, mode: "new" } }] };
  assert.equal(groupOf(set, set.steps[0]!), "q:q_1");
  assert.deepEqual(moveBlock(set, "w"), { ok: true, ids: ["x", "y", "z", "w"] });
  assert.deepEqual(movePlan(set, "y", null), { ok: true, ids: ["x", "y", "z", "w"], before: null, same: false });
  assert.equal(moveRefusal(set, "s_9", "z"), REORDER_WORDS.inside);
});

test("[in_2705] the History rows: a step's row can be dragged at the last step of the history, not at an earlier step gone to; sketches and steps to come cannot", () => {
  const st: AppState = { ...createState(pocket()), panel: "history" };
  assert.deepEqual(historyRows(st).filter((r) => !r.child && !r.id.startsWith("sk:")).map((r) => [r.id, !!r.move]), [["s_100", true], ["s_101", true]]);
  assert.ok(historyRows(st).filter((r) => r.id.startsWith("sk:")).every((r) => !r.move), "a sketch is not a step: its row goes where its step goes");
  const gone = reduce(st, { type: "stepGo", id: "s_100" }, env);
  assert.ok(historyRows(gone).every((r) => !r.move), "at an earlier step nothing is dragged");
  const tried = doStepMove(gone, "s_100", null);
  assert.equal(tried.session.message, REORDER_WORDS.notAtEnd);
  assert.equal(tried.session.history, gone.session.history);
});

test("[in_2705] a step is not moved while a step's numbers, a tool or a repeat is open: it says to close it first; a step that is not there does nothing", () => {
  const open: AppState = { ...createState(two()), panel: "history", stepEdit: "s_100" };
  const tried = doStepMove(open, "s_101", "s_100");
  assert.deepEqual(order(tried.session), ["s_100", "s_101"]);
  assert.equal(tried.session.message, REORDER_WORDS.busy);
  assert.equal(doStepMove(open, "s_999", null), open);
});

test("[in_2705] the words and the numbers of the drag: what is said of a move, and the look and the distances come from the one place for each", () => {
  const sc = named();
  assert.match(moveSaid(sc, "s_4", ["s_4"], "s_3"), / moved before .*: the steps after it are made again$/);
  assert.match(moveSaid(sc, "s_4", ["s_4"], null), / moved to the end of the list: /);
  assert.match(moveSaid(sc, "s_1", ["s_1", "s_2"], null), /^2 steps that are made together moved to the end of the list: the steps after them are made again$/);
  assert.ok(settings.input.rowDragPx > 0 && settings.input.rowDragPx <= settings.input.touchSlopPx, "a mouse drags a row after a few px: less is a click");
  assert.ok(settings.input.rowDragEdgePx > 0 && settings.input.rowDragScrollPx > 0 && settings.input.rowDragScrollMs > 0);
  assert.ok(ROW_DRAG.line > 0 && Number(ROW_DRAG.opacity) < 1);
});

// ---- after review (`dec_feature_history_rows`, "After review: reorder"): a move is a command made again as written, and the order of the list is then not the order of the commands ----

/** A history of plain commands (no kernel): the steps `ids` made one after another. */
function made(...ids: string[]): History {
  let h = newHistory();
  for (const id of ids) { const r = exec(h, { type: "addStep", step: { id, type: "extrude", parts: [], params: { depth: 5, mode: "new" } } }); assert.ok(r.ok); if (r.ok) h = r.value; }
  return h;
}
const did = (h: History, c: Parameters<typeof exec>[1]): History => { const r = exec(h, c); assert.ok(r.ok, r.ok ? "" : r.error); return r.ok ? r.value : h; };
const ids = (h: History): string[] => h.scene.steps.map((x) => x.id);
const fillet = (id: string) => ({ type: "addStep" as const, step: { id, type: "edgeMod" as const, parts: [], params: { mode: "fillet", value: 1 } } });

test("[in_2705] a step made joined to the body and a step that adds material do not change places: the boss is not put before the block it stands on, nor the block after it; steps that stand apart still do", () => {
  const sc = named(); // (s_1 the block, s_2 a boss joined to it: a sketch on a world plane names no step)
  assert.match(moveRefusal(sc, "s_2", "s_1") ?? "", /cannot go before .*: .* was made joined to the body as it stood at its place in the list, and .* adds material/);
  assert.match(moveRefusal(sc, "s_1", "s_3") ?? "", /cannot go after .*: .* was made joined to the body/);
  assert.equal(moveCommand(sc, "s_2", "s_1").ok, false, "no command is made");
  // two steps that stand apart, and a step that is no extrusion past a joined one: allowed
  const apart: Scene = { ...emptyScene(), steps: [{ id: "s_1", type: "extrude", parts: [], params: { depth: 5, mode: "new" } }, { id: "s_2", type: "extrude", parts: [], params: { depth: 5, mode: "new" } }, { id: "s_3", type: "extrude", parts: [], params: { depth: 5, mode: "add" } }, { id: "s_4", type: "move", parts: [], params: { axis: 0, value: 1 } }] };
  assert.equal(moveRefusal(apart, "s_2", "s_1"), null);
  assert.equal(moveRefusal(apart, "s_4", "s_3"), null, "a Move goes before a joined boss");
  assert.match(moveRefusal(apart, "s_3", "s_2") ?? "", /made joined to the body/, "a joined step does not go before a step that stands apart either: it could have joined it");
  assert.match(moveRefusal(apart, "s_1", null) ?? "", /made joined to the body/);
  // a cut made from a sketch cuts the body as it stood at its place: a step that adds material does not cross it either way; two cuts, and a cut and a Move, change places
  const cuts: Scene = { ...emptyScene(), steps: [{ id: "s_1", type: "extrude", parts: [], params: { depth: 5 } }, { id: "s_2", type: "extrude", parts: [], params: { depth: 2, mode: "cut" } }, { id: "s_3", type: "extrude", parts: [], params: { depth: 2, mode: "cut" } }, { id: "s_4", type: "extrude", parts: [], params: { depth: 5, mode: "new" } }, { id: "s_5", type: "move", parts: [], params: { axis: 0, value: 1 } }] };
  assert.match(moveRefusal(cuts, "s_4", "s_3") ?? "", /cannot go before .*: .* cuts the body as it stood at its place in the list, and .* adds material/);
  assert.match(moveRefusal(cuts, "s_3", null) ?? "", /cannot go after .*: .* cuts the body as it stood/);
  assert.equal(moveRefusal(cuts, "s_3", "s_2"), null);
  assert.equal(moveRefusal(cuts, "s_5", "s_3"), null);
  // the first step of the list says nothing of its own; put after a step that stands apart it is made to say that it stands apart, in the same command; a first step that says so already is only moved
  const pair: Scene = { ...emptyScene(), steps: [{ id: "s_1", type: "extrude", parts: [], params: { depth: 5 } }, { id: "s_2", type: "extrude", parts: [], params: { depth: 5, mode: "new" } }] };
  assert.deepEqual(movePlan(pair, "s_2", "s_1"), { ok: true, ids: ["s_2"], before: "s_1", same: false, apart: "s_1" });
  const both = moveCommand(pair, "s_1", null);
  assert.deepEqual(both, { ok: true, ids: ["s_1"], command: { type: "batch", commands: [{ type: "moveSteps", ids: ["s_1"], before: null }, { type: "setStepParams", id: "s_1", params: { mode: "new" } }] } });
  const swapped = both.ok && both.command ? apply(pair, both.command) : null;
  assert.ok(swapped?.ok && order(swapped.value).join() === "s_2,s_1" && swapped.value.steps[1]!.params.mode === "new");
  assert.deepEqual(moveCommand(apart, "s_2", "s_1"), { ok: true, ids: ["s_2"], command: { type: "moveSteps", ids: ["s_2"], before: "s_1" } });
  assert.match(changeWords(pair, both.ok && both.command ? both.command : { type: "batch", commands: [] }), /move of a step/);
  // a revolve that says it was joined is held the same way
  const rev: Scene = { ...emptyScene(), steps: [{ id: "s_1", type: "extrude", parts: [], params: { depth: 5, mode: "new" } }, { id: "s_2", type: "revolve", parts: [], params: { angle: 360, mode: "add" } }] };
  assert.match(moveRefusal(rev, "s_2", "s_1") ?? "", /made joined to the body/);
  // in the model: the boss dragged above its block is refused, no command is made, and there is still one body
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10, mode: "new" } } } as never);
  const b = drawRectangle(scene(s), XY, [3, 3, 0], [7, 7, 0], [1, 0, 0], [0, 1, 0]); s = run(s, b.command);
  s = run(s, { type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: 15, mode: "add" } } } as never);
  const st: AppState = { ...createState(s), panel: "history" };
  const n = st.session.history.commands.length, was = bodies(st.session);
  const tried = reduce(st, { type: "stepMove", id: "s_101", before: "s_100" }, env);
  assert.deepEqual(order(tried.session), ["s_100", "s_101"]);
  assert.equal(tried.session.history.commands.length, n);
  assert.match(tried.session.message ?? "", /made joined to the body/);
  assert.equal(bodies(tried.session), was);
});

test("[in_2705] a step made at an earlier step, with a move of steps after that point, is refused when the move would carry a step past it; where it comes out after what was there, it is made", () => {
  // A, B made, then A dragged to the end: the list is B, A
  const h = did(made("A", "B"), { type: "moveSteps", ids: ["A"], before: null });
  assert.deepEqual(ids(h), ["B", "A"]);
  // at the point where only A was made, a fillet would be put after A and the move would then carry A past it: F, B, A
  const atA = toggleInsert(goTo(h, 1));
  assert.deepEqual(ids(atA), ["A"]);
  const tried = exec(atA, fillet("F"));
  assert.ok(!tried.ok);
  if (!tried.ok) assert.equal(tried.error, MOVED_LATER.before);
  // a change there that makes no step is no trouble
  assert.deepEqual(ids(goTo(did(atA, { type: "setStepParams", id: "A", params: { depth: 7 } }), 4)), ["B", "A"]);
  // at the very beginning the new step comes first in the list, where the bar stood: made
  const first = did(toggleInsert(goTo(h, 0)), { type: "addStep", step: { id: "F", type: "extrude", parts: [], params: { depth: 5, mode: "new" } } });
  assert.deepEqual(first.snapshots[first.commands.length]!.steps.map((x) => x.id), ["F", "B", "A"]);
  // a move that does not carry what was there past the new step: A, B, C with C dragged before B; a step made at A stands after A
  const h3 = did(made("A", "B", "C"), { type: "moveSteps", ids: ["C"], before: "B" });
  const mid = did(toggleInsert(goTo(h3, 1)), fillet("F"));
  assert.deepEqual(mid.snapshots[mid.commands.length]!.steps.map((x) => x.id), ["A", "F", "C", "B"]);
  // a history with no move in it is as it always was
  const plain = did(toggleInsert(goTo(made("A", "B"), 1)), fillet("F"));
  assert.deepEqual(plain.snapshots[plain.commands.length]!.steps.map((x) => x.id), ["A", "F", "B"]);
});

test("[in_2705] a step taken out at an earlier step, which a later move of steps names, is refused with why: the move is not dropped without a word", () => {
  const h = did(made("A", "B", "C"), { type: "moveSteps", ids: ["A"], before: "C" }); // B, A, C
  const at = toggleInsert(goTo(h, 2));
  for (const id of ["A", "B"]) { // (A is the step moved; B is not named by the move and goes)
    const r = exec(at, { type: "removeStep", id });
    if (id === "A") { assert.ok(!r.ok); if (!r.ok) assert.equal(r.error, MOVED_LATER.lost); }
    else assert.ok(r.ok);
  }
  const named2 = did(made("A", "B", "C"), { type: "moveSteps", ids: ["C"], before: "B" }); // the step it is put before is taken out
  const r = exec(toggleInsert(goTo(named2, 2)), { type: "removeStep", id: "B" });
  assert.ok(!r.ok);
  assert.equal(at.failed, undefined);
  assert.ok(movesSteps({ type: "batch", commands: [{ type: "moveSteps", ids: ["A"], before: null }] }) && !movesSteps({ type: "removeStep", id: "A" }));
  // a history that holds a move that could not be made again all the same: it is a row of the list, with why
  const lost = { type: "moveSteps" as const, ids: ["A"], before: "C" };
  const rows = panelOf("history", h.scene, [], {}, null, { ...h, failed: new Map([[lost, "step A does not exist"]]) }, null)!.rows;
  const row = rows.find((x) => x.id.startsWith("failed:move:"));
  assert.ok(row);
  assert.equal(row!.label, MOVE_LOST.label);
  assert.match(row!.error ?? "", /could not be made again after an earlier change.*step A does not exist/);
});

test("[in_2705] the bar of the History list is put where the list says, once steps were moved: only at a point at which the model was the rows down to there; elsewhere it is said, and the pencil opens the step at the end", () => {
  const h = did(made("A", "B"), { type: "moveSteps", ids: ["A"], before: null }); // B, A
  assert.equal(cursorOfList(h, 2), 3, "the whole list: the end");
  assert.equal(cursorOfList(h, 1), -1, "the model never was B alone");
  assert.equal(cursorOfList(h, 0), 0);
  assert.ok(standsAsList(h, 0) && !standsAsList(h, 1) && !standsAsList(h, 2) && standsAsList(h, 3));
  const h3 = did(made("A", "B", "C"), { type: "moveSteps", ids: ["C"], before: "B" }); // A, C, B
  assert.equal(cursorOfList(h3, 1), 1, "A alone was the model, and A is still the first row");
  assert.equal(cursorOfList(h3, 2), -1);
  // in the model: two blocks, the first dragged to the end (s_101, s_100)
  let st: AppState = { ...createState(two()), panel: "history" };
  st = reduce(st, { type: "stepMove", id: "s_100", before: null }, env);
  assert.deepEqual(order(st.session), ["s_101", "s_100"]);
  const end = st.session.history.commands.length;
  const tried = reduce(st, { type: "stepGo", id: "s_101" }, env);
  assert.equal(tried.session.history.cursor, end, "the bar is not put under s_101: the model never was s_101 alone");
  assert.equal(tried.session.message, notAPlace(stepRow(st, "s_101").label));
  assert.equal(reduce(st, { type: "stepGo", id: "s_100" }, env).session.history.cursor, end, "the last row is the end");
  const top = reduce(st, { type: "stepGo", id: "s_101", before: true }, env);
  assert.deepEqual(order(top.session), [], "the bar above the first row: nothing is made yet, not the other block");
  assert.ok(top.session.history.cursor < end);
  assert.deepEqual(order(reduce(st, { type: "stepGo", id: "s_101", start: true }, env).session), []);
  // the pencil of a step the bar cannot be put at opens it at the end, on the model as it is now
  const open = doStepPencil(st, "s_101");
  assert.equal(open.session.history.cursor, end);
  assert.notEqual(open.session.message, notAPlace(stepRow(st, "s_101").label));
  assert.equal(open.stepSel, "s_101", "it is opened, with the message of the move still on screen when its pencil was pressed");
  assert.deepEqual(order(open.session), ["s_101", "s_100"]);
  // a model in which nothing was moved is gone through as before
  const plain = reduce({ ...createState(two()), panel: "history" }, { type: "stepGo", id: "s_100" }, env);
  assert.deepEqual(order(plain.session), ["s_100"]);
});
