// Subtract and Intersect ask which bodies to keep (`in_2704`, `in_2705`, `dec_boolean_cut`): a plus or minus bubble on each cutter of a Subtract and on every body of an Intersect, the Parts tool's own bubble,
// a minus to begin with (the body is used up, as before) and a plus by a click (it stays as a body of its own). The choice is written in the step (`kept`), shown again when the step is opened, and undone
// in one; a file from before (`keep: 1`, or neither) reads as it did. Add asks nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { homeCamera, lookStraight, projector } from "../src/interaction/camera.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { optionsOf } from "../src/interaction/options.ts";
import { askedBodies, cutParts, cutStep, keptBodies, reopenBooleanStep, resultBody, startBoolean, startCut } from "../src/interaction/cut.ts";
import { panelOf, BOOLEAN_PENCIL } from "../src/interaction/panels.ts";
import type { Vec3 } from "../src/math/vec.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 900, h: 700, now: 0 };
type Body = { ref: Ref; id: string; volume: number };
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body") as unknown as Body[];
const volumes = (s: Session): Record<string, number> => Object.fromEntries(bodies(s).map((b) => [b.id, Math.round(b.volume)]));
/** two blocks 20 x 20 x 10 apart (x 0-20 and 30-50) and a bar 30 x 10 x 6 across the gap (x 10-40), each a body of its own: `x_s_100`, `x_s_101`, `x_s_102` */
function three(): Session {
  let s = createSession(kernel);
  const add = (id: string, x0: number, x1: number, y0: number, y1: number, depth: number) => {
    const r = drawRectangle(scene(s), XY, [x0, y0, 0], [x1, y1, 0], [1, 0, 0], [0, 1, 0]);
    s = run(s, r.command);
    s = run(s, { type: "addStep", step: { id, type: "extrude", parts: r.lines, params: { depth, mode: "new" } } } as never);
  };
  add("s_100", 0, 20, 0, 20, 10); add("s_101", 30, 50, 0, 20, 10); add("s_102", 10, 40, 5, 15, 6);
  return s;
}
const A = "b/x_s_100/o" as Ref, B = "b/x_s_101/o" as Ref, BAR = "b/x_s_102/o" as Ref;
const start = (s: Session, selection: Ref[] = []): AppState => ({ ...createState({ ...s, click: { ...s.click, selection } }), cam: { ...lookStraight(homeCamera(), [0, 0, 1], [1, 0, 0]), target: [25, 10, 0], distance: 140 } });
const click = (st: AppState, p: Vec3) => { const [x, y] = projector(st.cam, env.w, env.h).project(p); return reduce(st, { type: "click", x, y, count: 1, shift: false }, env); };
const enter = (st: AppState) => reduce(st, { type: "typed", key: "Enter", shift: false }, env);
const toggle = (st: AppState, mask: number) => reduce(st, { type: "cut", act: "toggle", mask }, env);
const lastStep = (s: Session) => scene(s).steps.at(-1)!;
/** Subtract with both blocks cut by the bar: the bodies are clicked (the first is the one cut: the bar), then the two sides are swapped. */
function subtracting(): AppState {
  let st = reduce(start(three()), { type: "runAction", id: "combine:subtract" }, env);
  st = click(st, [25, 10, 6]); st = click(st, [5, 10, 10]); st = click(st, [45, 10, 10]);
  return reduce(st, { type: "cut", act: "swap" }, env);
}
/** The controls that keep or remove a body (not the ones that swap the sides). */
const signs = (st: AppState) => frameOf(st, env).cut?.parts.filter((p) => !p.swap);

test("[in_2705] which bodies a Boolean asks about: Subtract's cutters, every body of an Intersect; the bubbles are the Parts tool's, one on each such body, a minus to begin with", () => {
  assert.deepEqual(askedBodies("subtract", 3, 2), [2]);
  assert.deepEqual(askedBodies("subtract", 3), [1, 2]);
  assert.deepEqual(askedBodies("intersect", 3), [0, 1, 2]);
  const sc = scene(three());
  const cut = startBoolean("intersect", [A, BAR]);
  const parts = cutParts(sc, cut);
  assert.deepEqual(parts.map((p) => [p.mask, p.kept, p.label]), [[1, false, ""], [2, false, ""]], "a bubble on each body, none for where they overlap, a sign and no letter");
  assert.ok(parts.every((p) => /Removed by Intersect/.test(p.title ?? "")), "the minus says the body is removed, in the tool's name");
  assert.match(cutParts(sc, { ...cut, keep: [2] })[1]!.title ?? "", /Kept as a body of its own after Intersect/);
  // each stands where the Parts tool puts "only this body": the same place for the same bodies
  const asParts = cutParts(sc, startCut([A, BAR]));
  assert.deepEqual(parts.map((p) => p.at), [asParts.find((p) => p.mask === 1)!.at, asParts.find((p) => p.mask === 2)!.at]);
  // Subtract: only the cutter has one
  assert.deepEqual(cutParts(sc, startBoolean("subtract", [A, B, BAR], 2)).map((p) => [p.mask, !!p.swap]), [[1, true], [2, true], [4, false]]);
});

test("[in_2705] the step says which bodies are kept by their names; with none kept it is the step the tool always made", () => {
  const sc = scene(three());
  const plain = cutStep(sc, startBoolean("intersect", [A, BAR]));
  assert.ok(plain?.type === "addStep");
  assert.deepEqual(plain.step.params, { mode: "intersect" }, "nothing kept: nothing more is written than before");
  const kept = cutStep(sc, startBoolean("subtract", [A, B, BAR], 2, [BAR]));
  assert.ok(kept?.type === "addStep");
  assert.deepEqual(kept.step.params, { mode: "subtract", targets: 2, kept: "x_s_102" });
  assert.deepEqual(kept.step.parts, [A, B, BAR]);
  // a body to cut is not a body that can be "kept": it stays anyway, and is not written
  const target = cutStep(sc, { ...startBoolean("subtract", [A, B, BAR], 2), keep: [1, 4] });
  assert.ok(target?.type === "addStep");
  assert.equal(target.step.params.kept, "x_s_102");
});

test("[in_2705] an older file reads as before: `keep: 1` keeps every cutter, no word of it keeps none; a body deleted since is not kept", () => {
  const step = (params: Record<string, number | string>, parts: Ref[] = [A, B, BAR]) => ({ parts, params });
  assert.deepEqual(keptBodies(step({ mode: "subtract" })), []);
  assert.deepEqual(keptBodies(step({ mode: "subtract", keep: 1 })), ["x_s_101", "x_s_102"]);
  assert.deepEqual(keptBodies(step({ mode: "subtract", keep: 1, targets: 2 })), ["x_s_102"]);
  assert.deepEqual(keptBodies(step({ mode: "intersect", keep: 1 })), ["x_s_101", "x_s_102"], "the first of an intersection was never kept by `keep`");
  assert.deepEqual(keptBodies(step({ mode: "intersect", kept: "x_s_100,x_s_102" })), ["x_s_100", "x_s_102"]);
  assert.deepEqual(keptBodies(step({ mode: "subtract", kept: "x_s_100,x_s_102" })), ["x_s_102"], "the body that is cut is not one of the kept");
  assert.deepEqual(keptBodies(step({ mode: "subtract", keep: 1, drop: "x_s_102" })), ["x_s_101"]);
  assert.deepEqual(keptBodies(step({ mode: "add", keep: 1 })), []);
  assert.deepEqual(keptBodies(step({ mode: "regions", regions: "1" })), []);
});

test("[in_2705] the kernel keeps the bodies named, each whole and under its own name: a cutter of a subtraction, either body of an intersection, or both", () => {
  let s = three();
  s = run(s, { type: "addStep", step: { id: "s_200", type: "combine", parts: [A, BAR], params: { mode: "subtract", kept: "x_s_102" } } } as never);
  assert.deepEqual(s.outcome.errors, {});
  assert.deepEqual(volumes(s), { x_s_100: 4000 - 600, x_s_101: 4000, x_s_102: 1800 }, "the block is cut and the bar is still a body, whole");

  const first = run(three(), { type: "addStep", step: { id: "s_200", type: "combine", parts: [A, BAR], params: { mode: "intersect", kept: "x_s_100" } } } as never);
  assert.deepEqual(first.outcome.errors, {});
  assert.deepEqual(volumes(first), { x_s_100: 4000, x_s_101: 4000, x_s_102: 600 }, "the first body kept whole; what the two share takes the name of the body that was used up");

  const both = run(three(), { type: "addStep", step: { id: "s_200", type: "combine", parts: [A, BAR], params: { mode: "intersect", kept: "x_s_100,x_s_102" } } } as never);
  assert.deepEqual(both.outcome.errors, {});
  assert.deepEqual(volumes(both), { x_s_100: 4000, x_s_101: 4000, x_s_102: 1800, x_s_200: 600 }, "both kept: what they share is a new body, named by the step");

  const none = run(three(), { type: "addStep", step: { id: "s_200", type: "combine", parts: [A, BAR], params: { mode: "intersect" } } } as never);
  assert.deepEqual(volumes(none), { x_s_100: 600, x_s_101: 4000 }, "none kept: as it always was, the first body's name stays");
});

test("[in_2705] a kept body that shares its middle with the result keeps its name: a pin through the middle of a block, intersected with the block kept", () => {
  let s = createSession(kernel);
  const add = (id: string, lo: number, hi: number, depth: number) => {
    const r = drawRectangle(scene(s), XY, [lo, lo, 0], [hi, hi, 0], [1, 0, 0], [0, 1, 0]);
    s = run(s, r.command);
    s = run(s, { type: "addStep", step: { id, type: "extrude", parts: r.lines, params: { depth, mode: "new" } } } as never);
  };
  add("s_100", 0, 20, 10); add("s_101", 8, 12, 12); // the pin 4 x 4 x 12 stands through the middle of the block: what the two share (4 x 4 x 10) has the block's own middle
  s = run(s, { type: "addStep", step: { id: "s_200", type: "combine", parts: ["b/x_s_100/o", "b/x_s_101/o"], params: { mode: "intersect", kept: "x_s_100" } } } as never);
  assert.deepEqual(s.outcome.errors, {});
  assert.deepEqual(volumes(s), { x_s_100: 4000, x_s_101: 160 }, "the block is the block still, not the piece the two share");
});

test("[in_2705] Intersect asks before it is made: a minus on each body, Enter makes what it always made; a bubble turned to plus keeps that body; one undo takes it back", () => {
  const s = three();
  const asked = reduce(start(s, [A, BAR]), { type: "runAction", id: "combine:intersect" }, env);
  assert.equal(scene(asked.session).steps.length, 3, "nothing is made yet");
  assert.deepEqual(asked.cut?.whole, { mode: "intersect" });
  assert.deepEqual(asked.cut?.bodies, [A, BAR]);
  assert.deepEqual(asked.cut?.keep, [], "each body starts at minus");
  assert.deepEqual(frameOf(asked, env).cut?.parts.map((p) => [p.mask, p.kept]), [[1, false], [2, false]], "the frame gives the page the same bubbles as the Parts tool's");
  assert.match(asked.session.message ?? "", /^Intersect: /);

  const plain = enter(asked);
  assert.equal(plain.cut, null);
  assert.deepEqual(lastStep(plain.session).params, { mode: "intersect" });
  assert.deepEqual(volumes(plain.session), { x_s_100: 600, x_s_101: 4000 });

  const kept = enter(toggle(asked, 2));
  assert.deepEqual(lastStep(kept.session).params, { mode: "intersect", kept: "x_s_102" });
  assert.deepEqual(volumes(kept.session), { x_s_100: 600, x_s_101: 4000, x_s_102: 1800 }, "the bar is kept beside what it shares with the block");
  const undone = reduce(kept, { type: "undo" }, env);
  assert.equal(scene(undone.session).steps.length, 3, "one undo: the step is gone");
  assert.deepEqual(volumes(undone.session), { x_s_100: 4000, x_s_101: 4000, x_s_102: 1800 });

  // a click on the bubble again puts it back to minus; Esc gives the whole thing up
  assert.deepEqual(toggle(toggle(asked, 2), 2).cut?.keep, []);
  const left = reduce(toggle(asked, 1), { type: "escape" }, env);
  assert.equal(left.cut, null);
  assert.equal(scene(left.session).steps.length, 3);
});

test("[in_2705] the switches of the bar say the same as the bubbles, by the bodies' names, and nothing is joined", () => {
  const asked = reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:intersect" }, env);
  const bar = optionsOf(toggle(asked, 2))!;
  assert.deepEqual(bar.map((o) => [o.group, o.label, o.on]), [["Intersect", "Body 1 removed", false], ["Intersect", "Body 3 kept", true]]);
  assert.deepEqual(reduce(asked, { type: "cut", act: "join" }, env).cut, asked.cut, "Joined / Separate is the Parts tool's alone");
});

test("[in_2705] Add asks nothing: it is made at once", () => {
  const st = reduce(start(three()), { type: "runAction", id: "combine:add" }, env);
  assert.equal(st.cut, null);
  assert.equal(bodies(st.session).length, 1);
});

test("[in_2705] Subtract opens with a minus on each cutter and a swap on each body cut: Enter makes it; turned to plus, the cutter stays", () => {
  const st = subtracting();
  assert.equal(st.awaiting, null);
  assert.equal(st.cut?.whole?.mode, "subtract");
  assert.deepEqual(signs(st)?.map((p) => [p.mask, p.kept, p.label]), [[4, false, ""]], "one sign, on the bar; none on the bodies to cut");

  const plain = enter(st);
  assert.deepEqual(lastStep(plain.session).params, { mode: "subtract", targets: 2 });
  assert.deepEqual(volumes(plain.session), { x_s_100: 3400, x_s_101: 3400 });

  const plus = toggle(st, 4);
  assert.deepEqual(plus.cut?.keep, [4]);
  assert.deepEqual(signs(plus)?.map((p) => p.kept), [true]);
  assert.deepEqual(toggle(plus, 4).cut?.keep, [], "a second click: minus again");
  assert.deepEqual(toggle(st, 1).cut?.keep, [], "a body to cut has no sign and is not switched");
  const kept = enter(plus);
  assert.equal(kept.awaiting, null);
  assert.deepEqual(kept.session.outcome.errors, {});
  assert.deepEqual(lastStep(kept.session).params, { mode: "subtract", targets: 2, kept: "x_s_102" });
  assert.deepEqual(volumes(kept.session), { x_s_100: 3400, x_s_101: 3400, x_s_102: 1800 }, "both blocks are cut and the bar is still there, whole");
  const undone = reduce(kept, { type: "undo" }, env);
  assert.deepEqual(volumes(undone.session), { x_s_100: 4000, x_s_101: 4000, x_s_102: 1800 });
});

test("[in_2705] the step opened again by its pencil shows its bubbles as they were left, on the bodies as they stood before it; a change is made in the step and undone in one", () => {
  const made = enter(toggle(subtracting(), 4));
  const id = lastStep(made.session).id;
  const open = reduce(made, { type: "stepEdit", id }, env);
  assert.deepEqual(open.cut?.whole?.mode, "subtract");
  assert.equal(open.cut?.whole?.edit, id);
  assert.deepEqual(open.cut?.bodies, [A, B, BAR]);
  assert.deepEqual(open.cut?.keep, [4], "the bar is at plus, as it was made");
  assert.equal(open.stepEdit, null, "the bubbles, not a row of numbers");
  assert.deepEqual(signs(open)?.map((p) => [p.mask, p.kept]), [[4, true]]);

  const same = enter(open);
  assert.equal(same.cut, null);
  assert.equal(same.session.history.commands.length, made.session.history.commands.length, "nothing changed: nothing is recorded");

  const changed = enter(toggle(open, 4));
  assert.equal(changed.cut, null);
  assert.equal(scene(changed.session).steps.find((x) => x.id === id)!.params.kept, "");
  assert.deepEqual(volumes(changed.session), { x_s_100: 3400, x_s_101: 3400 }, "the bar is used up now");
  const undone = reduce(changed, { type: "undo" }, env);
  assert.equal(scene(undone.session).steps.find((x) => x.id === id)!.params.kept, "x_s_102");
  assert.deepEqual(volumes(undone.session), { x_s_100: 3400, x_s_101: 3400, x_s_102: 1800 });

  const left = reduce(toggle(open, 4), { type: "escape" }, env);
  assert.equal(left.cut, null);
  assert.equal(scene(left.session).steps.find((x) => x.id === id)!.params.kept, "x_s_102", "Esc leaves the step as it was");
});

test("[in_2705] the History row of a Subtract or an Intersect has a pencil, though the step has no number; an Add, which asks nothing, has none (seen missing in a page, `in_2740`)", () => {
  const rowOf = (st: AppState) => { const id = lastStep(st.session).id; return panelOf("history", scene(st.session), [], {}, null, st.session.history)!.rows.find((r) => r.id === id)!; };
  const sub = rowOf(enter(toggle(subtracting(), 4)));
  assert.equal(sub.reopen, BOOLEAN_PENCIL, "the pencil that opens the bubbles again");
  assert.equal(sub.fields, undefined, "no row of numbers");
  const both = rowOf(enter(reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:intersect" }, env)));
  assert.equal(both.reopen, BOOLEAN_PENCIL);
  const add = rowOf(reduce(start(three()), { type: "runAction", id: "combine:add" }, env));
  assert.equal(add.reopen, undefined, "nothing to open again");
});

test("[in_2705] a step of an older file opens with what it kept: `keep: 1` shows a plus on each cutter, and a change writes it the new way", () => {
  let s = three();
  s = run(s, { type: "addStep", step: { id: "s_200", type: "combine", parts: [A, BAR], params: { mode: "subtract", keep: 1 } } } as never);
  assert.deepEqual(volumes(s), { x_s_100: 3400, x_s_101: 4000, x_s_102: 1800 }, "read as before: the cutter kept");
  const st = scene(s).steps.find((x) => x.id === "s_200")!;
  const again = reopenBooleanStep(scene(three()), st)!;
  assert.deepEqual(again.keep, [2]);
  assert.equal(again.whole?.boxes?.every((b) => !!b), true, "each body's place is taken from the model before the step");
  const cmd = cutStep(scene(s), { ...again, keep: [] });
  assert.deepEqual(cmd, { type: "setStepParams", id: "s_200", params: { kept: "", keep: 0 } });
  const after = run(s, cmd!);
  assert.deepEqual(volumes(after), { x_s_100: 3400, x_s_101: 4000 });
});

test("[in_2705] deleting a body that was kept leaves what the step made of it, for the first body of an intersection too", () => {
  const made = run(three(), { type: "addStep", step: { id: "s_200", type: "combine", parts: [A, BAR], params: { mode: "intersect", kept: "x_s_100" } } } as never);
  const after = reduce(start(made, [A]), { type: "runAction", id: "delete" }, env).session;
  assert.deepEqual(after.outcome.errors, {});
  assert.equal(scene(after).steps.find((x) => x.id === "s_200")!.params.drop, "x_s_100");
  assert.deepEqual(volumes(after), { x_s_101: 4000, x_s_102: 600 }, "the block is gone; what it shared with the bar stays, under the name it had");
});

// ---- after review of `in_2705` ----

test("[in_2705] the body a step's result is named after: the first, but of an Intersect that keeps bodies by name the first that is not kept; none when all are kept", () => {
  const step = (params: Record<string, number | string>, parts: Ref[] = [A, B, BAR]) => ({ parts, params });
  assert.equal(resultBody(step({ mode: "subtract", kept: "x_s_102" })), "x_s_100");
  assert.equal(resultBody(step({ mode: "intersect" })), "x_s_100");
  assert.equal(resultBody(step({ mode: "intersect", keep: 1 })), "x_s_100", "an older file: the first always");
  assert.equal(resultBody(step({ mode: "intersect", kept: "x_s_100" })), "x_s_101");
  assert.equal(resultBody(step({ mode: "intersect", kept: "x_s_100", drop: "x_s_100" })), "x_s_101", "a kept body deleted since does not rename what is left");
  assert.equal(resultBody(step({ mode: "intersect", kept: "x_s_100,x_s_101,x_s_102" })), null);
});

test("[in_2705] deleting what an Intersect made, when its first body was kept: the step goes with it and the kept body stays whole (the overlap has the second body's name)", () => {
  const made = run(three(), { type: "addStep", step: { id: "s_200", type: "combine", parts: [A, BAR], params: { mode: "intersect", kept: "x_s_100" } } } as never);
  assert.deepEqual(volumes(made), { x_s_100: 4000, x_s_101: 4000, x_s_102: 600 });
  const after = reduce(start(made, [BAR]), { type: "runAction", id: "delete" }, env).session;
  assert.deepEqual(after.outcome.errors, {}, "no step is left naming a body that is gone");
  assert.equal(scene(after).steps.some((x) => x.id === "s_200"), false, "the Intersect has nothing to work on: it goes");
  assert.equal(scene(after).steps.some((x) => x.id === "s_102"), false, "and so does the step that made the bar");
  assert.deepEqual(volumes(after), { x_s_100: 4000, x_s_101: 4000 });
});

test("[in_2705] undo while the bubbles are up puts them away and undoes nothing; on a step opened again it is Esc and the model is back at the end; Redo there is asked to wait", () => {
  const asked = reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:intersect" }, env);
  const put = reduce(asked, { type: "undo" }, env);
  assert.equal(put.cut, null);
  assert.equal(scene(put.session).steps.length, 3, "the step before is not undone");
  assert.equal(put.session.history.cursor, asked.session.history.cursor);

  const made = enter(toggle(subtracting(), 4));
  const id = lastStep(made.session).id;
  const open = reduce(made, { type: "stepEdit", id }, env);
  assert.equal(open.cut?.whole?.edit, id);
  const redo = reduce(open, { type: "redo" }, env);
  assert.equal(redo.cut, open.cut, "Redo does not move the model on under the bubbles");
  assert.match(redo.session.message ?? "", /^Subtract: apply it \(Enter\) or leave it \(Esc\) before Redo/);
  const back = reduce(toggle(open, 4), { type: "undo" }, env);
  assert.equal(back.cut, null);
  assert.equal(back.stepBack, false);
  assert.equal(back.session.history.commands.length, made.session.history.commands.length, "nothing is undone");
  assert.equal(back.session.history.cursor, back.session.history.commands.length, "the model is at the end of the history again");
  assert.equal(scene(back.session).steps.find((x) => x.id === id)!.params.kept, "x_s_102", "the step is as it was");
  assert.deepEqual(volumes(back.session), { x_s_100: 3400, x_s_101: 3400, x_s_102: 1800 });
});

test("[in_2705] Intersect begun on every body (nothing selected) is given up when a step is gone to in History: Enter then makes nothing there", () => {
  const asked = reduce(start(three()), { type: "runAction", id: "combine:intersect" }, env);
  assert.deepEqual(asked.cut?.bodies, [A, B, BAR]);
  const gone = reduce(asked, { type: "stepGo", id: "s_100" }, env);
  assert.ok(gone.session.history.cursor < asked.session.history.cursor, "the model is shown as it was after the first block");
  assert.equal(gone.cut, null, "the bubbles were about the model as it stood");
  assert.equal(frameOf(gone, env).cut, null);
  const after = enter(gone);
  assert.equal(after.session.history.commands.length, asked.session.history.commands.length, "nothing is added");
  // the Parts tool's bubbles go the same way
  const parts = reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:parts" }, env);
  assert.ok(parts.cut && !parts.cut.whole);
  assert.equal(reduce(parts, { type: "stepGo", id: "s_100" }, env).cut, null);
});

test("[in_2705] the check and cross chip carries the tool's own icon and name while its bubbles are up, not the Parts tool's", () => {
  const asked = reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:intersect" }, env);
  assert.deepEqual(frameOf(asked, env).confirm, { kind: "intersect", label: "Intersect" });
  const made = enter(toggle(subtracting(), 4));
  const open = reduce(made, { type: "stepEdit", id: lastStep(made.session).id }, env);
  assert.deepEqual(frameOf(open, env).confirm, { kind: "subtract", label: "Subtract" });
});

test("[in_2705] Subtract chooses nothing for the person: it opens with what is selected, a click takes a body in or out, and no result is shown before Enter", () => {
  let st = reduce(start(three()), { type: "runAction", id: "combine:subtract" }, env);
  assert.deepEqual(st.cut?.bodies, []);
  st = click(st, [5, 10, 10]);
  assert.deepEqual(st.cut?.bodies, [A]);
  assert.equal(enter(st).cut?.bodies.length, 1, "one body is not enough: Enter says so and the tool stays");
  st = click(st, [25, 10, 6]);
  assert.deepEqual(st.cut?.bodies, [A, BAR]);
  assert.equal(Object.keys(st.session.outcome.errors).length, 0);
  assert.deepEqual(click(st, [25, 10, 6]).cut?.bodies, [A], "a second click takes it out");
});
