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
import { cutStep, keptBodies, reopenBooleanStep, resultBody, startBoolean } from "../src/interaction/cut.ts";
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
/** Subtract with both blocks cut by the bar: the bodies are clicked (a block first, so it adds; then the other block and the bar, marked −), then the other block's mark is turned over to +. */
function subtracting(): AppState {
  let st = reduce(start(three()), { type: "runAction", id: "combine:subtract" }, env);
  st = click(st, [5, 10, 10]); st = click(st, [45, 10, 10]); st = click(st, [25, 10, 6]);
  return toggle(st, 2);
}
const flip = (st: AppState, act: "fuse" | "discard" | "split") => reduce(st, { type: "cut", act }, env);

test("[in_2705] each menu item only sets how the one tool starts: the marks and the three switches", () => {
  assert.deepEqual(startBoolean("subtract", [A, B, BAR]), { preset: "subtract", bodies: [A, B, BAR], minus: [B, BAR], fuse: false, discard: true, split: false });
  assert.deepEqual(startBoolean("intersect", [A, BAR]), { preset: "intersect", bodies: [A, BAR], minus: [A, BAR], fuse: false, discard: true, split: false });
  assert.deepEqual(startBoolean("parts", [A, BAR]), { preset: "parts", bodies: [A, BAR], minus: [A, BAR], fuse: false, discard: false, split: true });
});

test("[in_2705] the usual settings are written as the plain steps; only the rest needs the marks mode", () => {
  const sc = scene(three());
  const of = (c: Parameters<typeof cutStep>[1]) => (cutStep(sc, c) as { step: { parts: Ref[]; params: unknown } } | null)?.step;
  assert.deepEqual(of(startBoolean("subtract", [A, BAR]))?.params, { mode: "subtract" });
  assert.deepEqual(of({ ...startBoolean("subtract", [A, BAR]), discard: false })?.params, { mode: "subtract", kept: "x_s_102" });
  assert.deepEqual(of(startBoolean("intersect", [A, BAR]))?.params, { mode: "intersect" });
  assert.deepEqual(of({ ...startBoolean("intersect", [A, BAR]), minus: [], fuse: true })?.params, { mode: "add" });
  assert.equal(of({ ...startBoolean("intersect", [A, BAR]), minus: [] }), undefined, "all adding and not fused: nothing to do");
  assert.deepEqual(of(startBoolean("parts", [A, BAR]))?.params, { mode: "marks", minus: "x_s_100,x_s_102", fuse: 0, discard: 0, split: 1 });
  assert.equal(of(startBoolean("parts", [A])), undefined, "one body is not enough");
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

test("[in_2705] Intersect asks before it is made: a minus on each body; Delete negative off keeps them; one undo takes it back", () => {
  const asked = reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:intersect" }, env);
  assert.equal(scene(asked.session).steps.length, 3, "nothing is made yet");
  assert.deepEqual(asked.cut?.minus, [A, BAR]);
  assert.deepEqual(frameOf(asked, env).cut?.parts.map((p) => [p.mask, p.kept]), [[1, false], [2, false]]);
  const plain = enter(asked);
  assert.deepEqual(lastStep(plain.session).params, { mode: "intersect" });
  assert.deepEqual(volumes(plain.session), { x_s_100: 600, x_s_101: 4000 });
  const kept = enter(flip(asked, "discard"));
  assert.deepEqual(lastStep(kept.session).params, { mode: "intersect", kept: "x_s_100,x_s_102" });
  assert.equal(scene(reduce(kept, { type: "undo" }, env).session).steps.length, 3);
});

test("[in_2705] the bar has the three switches alone: the marks are turned in the view", () => {
  const bar = optionsOf(reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:subtract" }, env))!;
  assert.deepEqual(bar.map((o) => [o.group, o.label, o.on]), [["Subtract", "Fuse positive", false], ["Subtract", "Delete negative", true], ["Subtract", "Cut at intersections", false]]);
});

test("[in_2705] Parts keeps every piece as a body of its own; with Delete negative only what all share is left", () => {
  const asked = reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:parts" }, env);
  const all = enter(asked);
  assert.deepEqual(all.session.outcome.errors, {});
  assert.equal(bodies(all.session).length, 4, "the block without the overlap, the bar without it, the overlap, and the block that was not taken");
  assert.equal(bodies(enter(flip(asked, "discard")).session).length, 2);
});

test("[in_2705] Fuse positive joins the bodies that add, after the others have cut them", () => {
  let st = reduce(start(three(), [A, B, BAR]), { type: "runAction", id: "combine:subtract" }, env);
  st = toggle(st, 2); // (the second block adds too; the bar cuts both)
  assert.equal(bodies(enter(st).session).length, 2, "not fused: two bodies, each cut");
  assert.deepEqual(lastStep(enter(st).session).params, { mode: "subtract", targets: 2 });
  assert.equal((cutStep(scene(st.session), flip(st, "fuse").cut!) as unknown as { step: { params: { mode: string } } }).step.params.mode, "marks");
});

test("[in_2705] Add asks too: what is selected is taken, each marked to add, and Enter joins them", () => {
  const asked = reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:add" }, env);
  assert.deepEqual([asked.cut?.minus, asked.cut?.fuse, scene(asked.session).steps.length], [[], true, 3]);
  const made = enter(asked);
  assert.deepEqual(lastStep(made.session).params, { mode: "add" });
  assert.equal(bodies(made.session).length, 2);
});

test("[in_2705] the tool chooses nothing for the person: it opens with what is selected and a click takes a body in or out", () => {
  let st = reduce(start(three()), { type: "runAction", id: "combine:subtract" }, env);
  assert.deepEqual(st.cut?.bodies, []);
  st = click(st, [5, 10, 10]);
  assert.deepEqual([st.cut?.bodies, st.cut?.minus], [[A], []], "the first adds");
  assert.equal(enter(st).cut?.bodies.length, 1, "one body is not enough: Enter says so and the tool stays");
  st = click(st, [25, 10, 6]);
  assert.deepEqual([st.cut?.bodies, st.cut?.minus], [[A, BAR], [BAR]]);
  assert.deepEqual(click(st, [25, 10, 6]).cut?.bodies, [A], "a second click takes it out");
});

test("[in_2705] a step opened again by its pencil has its marks as they were; undo there leaves it as it was", () => {
  const made = enter(subtracting());
  const id = lastStep(made.session).id;
  const open = reduce(made, { type: "stepEdit", id }, env);
  assert.equal(open.cut?.edit, id);
  assert.deepEqual(open.cut?.minus, [BAR]);
  const back = reduce(flip(open, "discard"), { type: "undo" }, env);
  assert.equal(back.cut, null);
  assert.equal(back.session.history.commands.length, made.session.history.commands.length);
});

test("[in_2705] the History row of a Subtract or an Intersect has a pencil, though the step has no number; so has an Add of two bodies or more (seen missing in a page, `in_2740`)", () => {
  const rowOf = (st: AppState) => { const id = lastStep(st.session).id; return panelOf("history", scene(st.session), [], {}, null, st.session.history)!.rows.find((r) => r.id === id)!; };
  const sub = rowOf(enter(subtracting()));
  assert.equal(sub.reopen, BOOLEAN_PENCIL, "the pencil that opens the tool again");
  assert.equal(sub.fields, undefined, "no row of numbers");
  const both = rowOf(enter(reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:intersect" }, env)));
  assert.equal(both.reopen, BOOLEAN_PENCIL);
  const add = rowOf(enter(reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:add" }, env)));
  assert.equal(add.reopen, BOOLEAN_PENCIL, "an Add opens again too, every body at plus");
});

test("[in_2705] a step of an older file opens with what it kept: `keep: 1` shows a Delete negative off, and a change writes it the new way", () => {
  let s = three();
  s = run(s, { type: "addStep", step: { id: "s_200", type: "combine", parts: [A, BAR], params: { mode: "subtract", keep: 1 } } } as never);
  assert.deepEqual(volumes(s), { x_s_100: 3400, x_s_101: 4000, x_s_102: 1800 }, "read as before: the cutter kept");
  const st = scene(s).steps.find((x) => x.id === "s_200")!;
  const again = reopenBooleanStep(scene(three()), st)!;
  assert.equal(again.discard, false, "the cutter was kept: Delete negative is off");
  assert.equal(again.boxes?.every((b) => !!b), true, "each body's place is taken from the model before the step");
  const cmd = cutStep(scene(s), { ...again, discard: true });
  assert.deepEqual(cmd, { type: "setStepParams", id: "s_200", parts: [A, BAR], params: { mode: "subtract" }, replace: true });
  const after = run(s, cmd!);
  assert.deepEqual(volumes(after), { x_s_100: 3400, x_s_101: 4000 });
});

test("[in_2705] a body the tool takes away is drawn as a faint outline while the pointer is on it", () => {
  const asked = reduce(start(three(), [A, BAR]), { type: "runAction", id: "combine:subtract" }, env);
  const [x, y] = projector(asked.cam, env.w, env.h).project([25, 10, 6]); // (over the gap, where the bar is seen: further along it is inside the second block)
  const over = reduce(asked, { type: "hover", x, y }, env);
  assert.ok((frameOf(over, env).preview?.faint?.length ?? 0) > 0);
  assert.equal(frameOf(asked, env).preview?.faint, undefined);
  assert.equal(frameOf(flip(over, "discard"), env).preview?.faint, undefined, "a kept cutter is seen already");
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

