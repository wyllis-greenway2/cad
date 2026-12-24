// The Model panel (`dec_model_panel`, `in_546`, `in_556`): one panel with tabs; each sketch is a row of its own in the Steps tab, before the first step made from it (`dec_normal_cad_sketches` stage 7, `in_1972`; the Sketches tab is gone, `in_1973`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run, undoLast } from "../src/interaction/session.ts";
import { worldRef } from "../src/shared/ref.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { panelOf, stepLabel } from "../src/interaction/panels.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 };
function three() {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  s = run(s, { type: "addRelation", relation: { id: "r_900", kind: "horizontal", parts: [a.lines[0]!] } } as never);
  s = run(s, { type: "addRelation", relation: { id: "r_901", kind: "vertical", parts: [a.lines[1]!] } } as never);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  const b = drawRectangle(scene(s), XY, [30, 0, 0], [40, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, b.command);
  s = run(s, { type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: 10, mode: "new" } } } as never);
  s = run(s, { type: "addStep", step: { id: "s_102", type: "move", parts: ["b/x_s_100/o"], params: { axis: 1, value: 5, body: "x_s_100" } } } as never);
  return createState(s);
}
const panel = (st: ReturnType<typeof three>) => panelOf(st.panel, scene(st.session), [], st.session.outcome.errors, st.showSketch, st.session.history, st.stepEdit)!;

test("the History list has three buttons, History, Sketches and Bodies, with Params and Groups under the \"…\", the one shown lit (`in_1986`, `in_1988`, `in_3131`)", () => {
  let st = three();
  st = reduce(st, { type: "panel", name: "history" }, env);
  assert.equal(panel(st).title, "History");
  assert.deepEqual(panel(st).tabs!.map((t) => [t.label, t.on, !!t.more]), [["History", true, false], ["Sketches", false, false], ["Bodies", false, false], ["Params", false, true], ["Groups", false, true], ["Clearances", false, true]]); // (the last two are `more`: not buttons of their own, under the "…", `in_3131`)
  st = reduce(st, { type: "panel", name: "bodies" }, env);
  assert.equal(st.panel, "bodies");
  assert.deepEqual(panel(st).tabs!.map((t) => t.on), [false, false, true, false, false, false]);
});

test("each sketch is a row of its own before the first step made from it, with its eye (`in_1972`)", () => {
  let st = three();
  st = reduce(st, { type: "panel", name: "history" }, env);
  const rows = panel(st).rows.filter((r) => !r.child && !r.id.startsWith("b/")); // (a body is a row of its own after the step that made it, `in_2005`)
  assert.deepEqual(rows.map((r) => r.label), ["Sketch 1", "Body 1 · Extrude 10 mm", "Sketch 2", "Body 2 · Extrude 10 mm", "Move 5 mm Y"]); // (a step that made one body is one row with it, `in_2029`; a move says its size before its axis, `in_2689`, `f360-move-arrows-no-xyz-fields`: the label is "Move 60 mm Y")
  assert.deepEqual(rows.filter((r) => r.id.startsWith("sk:")).map((r) => r.sketch), [false, false], "each has its eye, not shown");
  assert.ok(rows.filter((r) => !r.id.startsWith("sk:")).every((r) => r.sketch === undefined), "the steps have no sketch button of their own");
});

test("the eye of a sketch's row shows the sketch, and again puts it away", () => {
  let st = three();
  st = reduce(st, { type: "panel", name: "history" }, env);
  const row = panel(st).rows.filter((r) => r.id.startsWith("sk:"))[1]!;
  st = reduce(st, { type: "panelRow", id: row.id, act: "sketch" }, env);
  assert.equal(st.showSketch, null, "the eye is the sketch's own, kept in the scene (`in_2074`)");
  assert.equal(panel(st).rows.find((r) => r.id === row.id)!.sketch, true);
  st = reduce(st, { type: "panelRow", id: row.id, act: "sketch" }, env);
  assert.equal(panel(st).rows.find((r) => r.id === row.id)!.sketch, false);
});

test("the Parameters tab: make, change, tie a step's number by typing a formula, take away", () => {
  let st = three();
  st = reduce(st, { type: "panel", name: "parameters" }, env);
  assert.equal(panel(st).title, "History"); // (Parameters is a tab of the History list, `in_3024`)
  assert.deepEqual(panel(st).tabs!.filter((t) => t.on).map((t) => t.label), ["Params"]);
  assert.deepEqual(panel(st).rows, []);
  st = reduce(st, { type: "paramSet", name: "wall", expr: "4" }, env);
  st = reduce(st, { type: "paramSet", name: "twice", expr: "wall * 2" }, env);
  assert.deepEqual(panel(st).rows.map((r) => [r.label, r.param!.expr, r.param!.value]), [["twice", "wall * 2", 8], ["wall", "4", 4]]);
  st = reduce(st, { type: "stepLink", id: "s_100", key: "depth", expr: "twice + 1" }, env);
  assert.equal(scene(st.session).steps[0]!.params.depth, 9);
  assert.match(panel(st).rows.find((r) => r.label === "twice")!.detail!, /1 number tied/);
  // the pencil's field shows the formula
  st = reduce(st, { type: "panel", name: "history" }, env);
  st = reduce(st, { type: "stepEdit", id: "s_100" }, env);
  assert.deepEqual(panel(st).rows.find((r) => r.id === "s_100" && !r.child)!.fields, [{ key: "depth", label: "Depth (mm)", value: 9, expr: "twice + 1" }]);
  // the parameter changes, the step follows
  st = reduce(st, { type: "paramSet", name: "wall", expr: "5" }, env);
  assert.equal(scene(st.session).steps[0]!.params.depth, 11);
  // a refusal shows as a message and changes nothing
  st = reduce(st, { type: "paramRemove", name: "wall" }, env);
  assert.match(st.session.message ?? "", /twice uses wall/);
  // a parameter of a refused number is not taken from an earlier step
  st = reduce(st, { type: "panel", name: "parameters" }, env);
  st = reduce(st, { type: "panelRow", id: "twice", act: "remove" }, env);
  assert.match(st.session.message ?? "", /^step Body 1 · Extrude 11 mm uses twice$/, "the step is named as its History row names it, never by its id");
});

test("the History list: a step's sketch is the row before it, and the one body it made is in the step's own row, with the body's eye; choosing the row selects the body (`in_2005`, `in_2029`: the body was a row of its own after it)", () => {
  let st = three();
  st = reduce(st, { type: "panel", name: "history" }, env);
  const rows = panel(st).rows;
  const at = rows.findIndex((r) => r.id === "s_100" && !r.child);
  assert.ok(at >= 0);
  assert.equal(rows[at - 1]!.label, "Sketch 1");
  const row = rows[at]!;
  assert.equal(row.label, "Body 1 · Extrude 10 mm");
  assert.ok(row.body && row.hidden === false, "the body's eye is on the step's row");
  assert.ok(!rows.some((r) => r.id === row.body), "the body has no row of its own");
  // the row selects the body
  st = reduce(st, { type: "panelRow", id: row.id, act: "select" }, env);
  assert.deepEqual(st.session.click.selection, [row.body]);
  // and its eye hides the body
  st = reduce(st, { type: "panelRow", id: row.body!, act: "hide" }, env);
  assert.equal(panel(st).rows.find((r) => r.id === row.id)!.hidden, true);
});

test("the Constraints tab lists every constraint with the step whose sketch it is on; choosing one selects its parts, the cross takes it away", () => {
  let st = three();
  const total = scene(st.session).relations.length;
  assert.ok(total > 0);
  st = reduce(st, { type: "panel", name: "constraints" }, env);
  const rows = panel(st).rows;
  assert.equal(rows.length, total);
  assert.ok(rows.every((r) => /on the sketch of Extrude 10 mm|on the sketch of Extrude 10 mm|on a sketch/.test(r.detail!)), rows.map((r) => r.detail).join(" / "));
  assert.ok(rows.some((r) => /on the sketch of Extrude 10 mm/.test(r.detail!)));
  st = reduce(st, { type: "panelRow", id: rows[0]!.id, act: "select" }, env);
  const rel = scene(st.session).relations.find((r) => r.id === rows[0]!.id)!;
  assert.deepEqual([...st.session.click.selection].sort(), [...new Set(rel.parts)].sort());
  st = reduce(st, { type: "panelRow", id: rows[0]!.id, act: "remove" }, env);
  assert.equal(scene(st.session).relations.length, total - 1);
});

test("a sketch no step is made from yet is listed after the steps, with its eye on (`in_2074`); choosing its row selects what is drawn in it", () => {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  const rowsOf = (sess: typeof s) => panelOf("history", scene(sess), [], {}, null, sess.history, null)!.rows;
  let rows = rowsOf(s);
  assert.deepEqual(rows.map((r) => [r.label, r.detail, r.sketch]), [["Sketch 1", undefined, true]]);
  let st = createState(s);
  st = reduce(st, { type: "panel", name: "history" }, env);
  st = reduce(st, { type: "panelRow", id: rows[0]!.pickId!, act: "pick" }, env);
  assert.deepEqual([...st.session.click.selection].sort(), [...a.lines].sort());
  // a step takes it: the row comes before the step, with its eye
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  rows = rowsOf(s).filter((r) => !r.child && !r.id.startsWith("b/"));
  assert.deepEqual(rows.map((r) => [r.label, r.sketch]), [["Sketch 1", false], ["Body 1 · Extrude 10 mm", undefined]]);
});

import { saveText, openSession } from "../src/interaction/session.ts";
test("a sketch two steps are made from is listed once; what is drawn after a step is a new sketch; the same after a save and open", () => {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  const b = drawRectangle(scene(s), XY, [30, 0, 0], [40, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, b.command); // (drawn in one go on one plane: one sketch)
  const rowsOf = (sess: typeof s) => panelOf("history", scene(sess), [], {}, null, sess.history, null)!.rows.filter((r) => !r.child && !r.id.startsWith("b/"));
  assert.deepEqual(rowsOf(s).map((r) => r.label), ["Sketch 1"]);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: b.lines, params: { depth: 10 } } } as never);
  s = run(s, { type: "addStep", step: { id: "s_101", type: "extrude", parts: a.lines, params: { depth: 10, mode: "new" } } } as never);
  assert.deepEqual(rowsOf(s).map((r) => r.label), ["Sketch 1", "Body 1 · Extrude 10 mm", "Body 2 · Extrude 10 mm"], "once, before the first step made from it");
  const c = drawRectangle(scene(s), XY, [60, 0, 0], [70, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, c.command);
  const rows = rowsOf(s);
  assert.deepEqual(rows.map((r) => r.label), ["Sketch 1", "Body 1 · Extrude 10 mm", "Body 2 · Extrude 10 mm", "Sketch 2"]);
  const back = openSession(kernel, saveText(s));
  assert.ok(back.ok);
  assert.deepEqual(rowsOf(back.value).map((r) => r.label), rows.map((r) => r.label));
  s = undoLast(s);
  assert.deepEqual(rowsOf(s).map((r) => r.label), ["Sketch 1", "Body 1 · Extrude 10 mm", "Body 2 · Extrude 10 mm"]);
});

test("choosing a sketch's row selects what is drawn in the sketch and shows it while it is chosen", () => {
  let st = three();
  st = reduce(st, { type: "panel", name: "history" }, env);
  const row = panel(st).rows.filter((r) => r.id.startsWith("sk:"))[1]!;
  st = reduce(st, { type: "panelRow", id: row.pickId!, act: "pick" }, env);
  const lines = scene(st.session).steps.find((x) => x.id === "s_101")!.parts;
  assert.deepEqual([...st.session.click.selection].sort(), [...lines].sort(), "the lines of the second sketch are selected");
  assert.equal(st.peekSketch, "s_101", "and it is shown for as long as its row is chosen, without its eye being set (`in_2007`)");
  assert.equal(st.showSketch, null);
  // a figure with a hole drawn in the same sketch: the hole is selected with it
  let s = createSession(kernel);
  const outer = drawRectangle(scene(s), XY, [0, 0, 0], [20, 20, 0], [1, 0, 0], [0, 1, 0]); s = run(s, outer.command);
  const hole = drawRectangle(scene(s), XY, [5, 5, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, hole.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: outer.lines, params: { depth: 5, holes: hole.lines.join(",") } } } as never);
  let st2 = createState(s);
  st2 = reduce(st2, { type: "panelRow", id: "sk:k_001", act: "pick" }, env);
  assert.deepEqual([...st2.session.click.selection].sort(), [...outer.lines, ...hole.lines].sort());
});

test("the History row of a move shows its sign: -90 mm along X reads \"Move -90 mm X\", not the same as +90 (a move the other way was told apart from this one by nothing)", () => {
  const mv = (vx: number) => ({ id: "s_1", type: "move", parts: ["b/1"], params: { vx, vy: 0, vz: 0 } }) as never;
  assert.equal(stepLabel(mv(90)), "Move 90 mm X");
  assert.equal(stepLabel(mv(-90)), "Move -90 mm X");
});
