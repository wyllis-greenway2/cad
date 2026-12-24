// The two guides' constraints made by themselves (`dec_auto_constraint_toggles`, `in_2706`: "yes add the two toggles"): "Same height" and "Same position across" have a switch each in Settings, off by default.
// With a switch on, a point a click or a drag put exactly on that dashed guide is kept there by the same step (one command, one undo); off, it stays the offer it was. Written to be run in a testing session.
// After review: the guide sets one coordinate only; the kinds of the other switches are made first; and only a point the pointer put on a guide to a corner that is shown counts.
import test from "node:test";
import assert from "node:assert/strict";
import { settings, AUTO_GUIDE_KINDS } from "../src/shared/settings.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import type { Vec3 } from "../src/math/vec.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { projector, lookStraight, homeCamera } from "../src/interaction/camera.ts";
import { drawChain } from "../src/operation/build.ts";
import { AUTO_KINDS, autoFromText, autoToText } from "../src/interaction/preferences.ts";
import { guidesMade, clickedOntoGuides } from "../src/interaction/control/guides.ts";
import type { Command } from "../src/operation/commands.ts";
import { PRESETS } from "../src/interaction/presets.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 };
const top = (s = createSession(kernel)): AppState => ({ ...createState(s), cam: { ...lookStraight(homeCamera(), [0, 0, 1], [1, 0, 0]), target: [20, 15, 0] } });
const px = (st: AppState, p: Vec3) => projector(st.cam, env.w, env.h).project(p);
const click = (st: AppState, p: Vec3) => reduce(st, { type: "click", x: px(st, p)[0], y: px(st, p)[1], count: 1, shift: false }, env);
const hover = (st: AppState, p: Vec3) => reduce(st, { type: "hover", x: px(st, p)[0], y: px(st, p)[1] }, env);
/** The pointer taken from one place to another with the button down, in four moves; not let go. */
const pull = (st: AppState, from: Vec3, to: Vec3): AppState => {
  const [a, b] = [px(st, from), px(st, to)];
  st = reduce(st, { type: "hover", x: a[0], y: a[1] }, env);
  let [lx, ly] = a;
  for (let k = 1; k <= 4; k++) { const x = a[0] + ((b[0] - a[0]) * k) / 4, y = a[1] + ((b[1] - a[1]) * k) / 4; st = reduce(st, { type: "orbit", dx: x - lx, dy: y - ly, x, y }, env); [lx, ly] = [x, y]; }
  return st;
};
const drag = (st: AppState, from: Vec3, to: Vec3): AppState => reduce(pull(st, from, to), { type: "dragEnd" }, env);
const cornerAt = (st: AppState, x: number, y: number): Ref | undefined => Object.values(scene(st.session).parts).find((p) => p.kind === "corner" && p.origin === "drawn" && Math.abs(p.at[0] - x) < 1e-6 && Math.abs(p.at[1] - y) < 1e-6)?.ref;
/** The drawn corner that a level guide took to the height `y` exactly, near `x`: the guide sets the height only, and across the point stays where the pointer was, rounded (`snapOnPlane`; `tools.test.ts` reads it the same way). */
const levelAt = (st: AppState, x: number, y: number): Ref | undefined => Object.values(scene(st.session).parts).find((p) => p.kind === "corner" && p.origin === "drawn" && Math.abs(p.at[0] - x) < 0.02 && Math.abs(p.at[1] - y) < 1e-6)?.ref;
const lineOf = (s: ReturnType<typeof createSession>, ends: readonly Ref[]): Ref => Object.values(scene(s).parts).find((p) => p.kind === "line" && ends.includes(p.a) && ends.includes(p.b))!.ref;
const guideRels = (st: AppState) => scene(st.session).relations.filter((r) => r.kind === "sameHeight" || r.kind === "sameAcross");
const steps = (st: AppState): number => st.session.history.commands.length;
/** One guide's switch set for a test, and both put back off after it. */
const set = (t: { after: (f: () => void) => void }, on: Partial<Record<"sameHeight" | "sameAcross", boolean>>): void => {
  Object.assign(settings.sketch.autoConstraints, on);
  t.after(() => { settings.sketch.autoConstraints.sameHeight = false; settings.sketch.autoConstraints.sameAcross = false; });
};
/** A line that is there already, from (5, 5) to (25, 15), and a second line drawn from (10, 25) whose far end is clicked a hair off the level of (25, 15): the level guide takes its height to 15 exactly, and across it stays where the pointer was: (40.03, 15). */
const drawnToTheGuide = (): { st: AppState; before: number } => {
  let st = top();
  st = reduce(st, { type: "begin", name: "line" }, env);
  st = click(st, [5, 5, 0]);
  st = click(st, [25, 15, 0]);
  st = reduce(st, { type: "begin", name: "line" }, env);
  st = click(st, [10, 25, 0]);
  const before = steps(st);
  st = hover(st, [40.03, 15.02, 0]);
  st = click(st, [40.03, 15.02, 0]);
  return { st, before };
};
/** Two lines made directly: one from (5, 5) to (25, 15), one from (10, 25) to (30, 22), whose far end is then dragged. */
const twoLines = (): { st: AppState; a: Ref[]; b: Ref[] } => {
  let s = createSession(kernel);
  const a = drawChain(scene(s), XY, [[5, 5, 0], [25, 15, 0]], false, { reuse: true });
  s = run(s, a.command);
  const b = drawChain(scene(s), XY, [[10, 25, 0], [30, 22, 0]], false, { reuse: true });
  s = run(s, b.command);
  return { st: top(s), a: a.corners, b: b.corners };
};

test("[in_2706] Same height and Same position across have a switch each on the page, off by default, kept with the other kinds", (t) => {
  const rows = AUTO_KINDS.filter((k) => AUTO_GUIDE_KINDS.includes(k.id));
  assert.deepEqual(rows.map((k) => k.label), ["Same height", "Same position across"], "named as their bubbles and the constraints table name them");
  assert.equal(AUTO_KINDS.length, 14, "the twelve kinds and the two guides");
  assert.equal(settings.sketch.autoConstraints.sameHeight, false);
  assert.equal(settings.sketch.autoConstraints.sameAcross, false);
  // kept in the one stored list (`cad.autoConstraints`), read back as it was set
  const kept = autoToText({ ...autoFromText(null), sameHeight: true });
  assert.deepEqual(JSON.parse(kept), ["sameHeight"]);
  assert.equal(autoFromText(kept).sameHeight, true);
  assert.equal(autoFromText(kept).sameAcross, false);
  assert.equal(autoFromText(kept).horizontal, false);
  // what was there before them does not turn them on: a stored plain yes, the one switch of `in_1329`, and the presets
  const old = autoFromText("1");
  assert.equal(old.horizontal, true);
  assert.equal(old.sameHeight, false, "a stored plain yes stood for the kinds before these");
  assert.equal(old.sameAcross, false);
  settings.sketch.hintConstraints = true; t.after(() => { settings.sketch.hintConstraints = false; });
  assert.equal(settings.sketch.autoConstraints.sameHeight, false, "the one switch never made the guides' constraints");
  assert.equal(settings.sketch.autoConstraints.sameAcross, false);
  assert.equal(settings.sketch.hintConstraints, true);
  for (const p of PRESETS) for (const k of AUTO_GUIDE_KINDS) assert.ok(!p.autoConstraints.includes(k), `${p.id}: no preset turns ${k} on`);
});

test("[in_2706] with the switches off, a point clicked onto the level guide makes no constraint: it is offered", () => {
  const { st, before } = drawnToTheGuide();
  const [end, other] = [levelAt(st, 40.03, 15), cornerAt(st, 25, 15)];
  assert.ok(end && other, "the guide put the end exactly level with the older corner");
  assert.equal(steps(st), before + 1, "the line is one step");
  assert.deepEqual(guideRels(st), []);
  assert.ok(st.recent?.snaps?.some((sn) => sn.kind === "sameHeight" && sn.parts.includes(end!) && sn.parts.includes(other!)), "Same height is the offer of that snap");
});

test("[in_2706] with Same height on, a point clicked onto the level guide is kept level by the same step, and one undo takes both back", (t) => {
  set(t, { sameHeight: true });
  const { st, before } = drawnToTheGuide();
  const [end, other] = [levelAt(st, 40.03, 15), cornerAt(st, 25, 15)];
  assert.ok(end && other, "the guide put the end exactly level with the older corner");
  const made = guideRels(st);
  assert.equal(made.length, 1);
  assert.equal(made[0]!.kind, "sameHeight");
  assert.deepEqual([...made[0]!.parts].sort(), [end!, other!].sort());
  assert.equal(steps(st), before + 1, "made with the line, in its command: no second step");
  assert.equal(st.session.message, null);
  const back = reduce(st, { type: "undo" }, env);
  assert.deepEqual(guideRels(back), [], "one undo takes the constraint back");
  assert.equal(levelAt(back, 40.03, 15), undefined, "and the line with it");
});

test("[in_2706] each guide has its own switch: Same position across on makes nothing of the level guide", (t) => {
  set(t, { sameAcross: true });
  const { st, before } = drawnToTheGuide();
  assert.ok(levelAt(st, 40.03, 15), "the guide put the end level with the older corner");
  assert.deepEqual(guideRels(st), [], "the level guide is Same height, which is off");
  assert.equal(steps(st), before + 1);
});

test("[in_2706] with Same position across on, a point clicked onto the upright guide is kept in line by the same step", (t) => {
  set(t, { sameAcross: true });
  let st = top();
  st = reduce(st, { type: "begin", name: "line" }, env);
  st = click(st, [5, 5, 0]);
  st = click(st, [25, 15, 0]);
  st = reduce(st, { type: "begin", name: "line" }, env);
  st = click(st, [10, 25, 0]);
  const before = steps(st);
  st = hover(st, [25.03, 28.02, 0]); // a hair off straight above (25, 15)
  st = click(st, [25.03, 28.02, 0]);
  const end = Object.values(scene(st.session).parts).find((p) => p.kind === "corner" && p.origin === "drawn" && Math.abs(p.at[0] - 25) < 1e-6 && p.at[1] > 20)?.ref;
  const other = cornerAt(st, 25, 15);
  assert.ok(end && other, "the guide put the end exactly above the older corner");
  const made = guideRels(st);
  assert.equal(made.length, 1);
  assert.equal(made[0]!.kind, "sameAcross");
  assert.deepEqual([...made[0]!.parts].sort(), [end!, other!].sort());
  assert.equal(steps(st), before + 1);
});

test("[in_2706] a corner dragged onto the level guide: off, nothing is made; on, Same height is made with the move, one step, and marked by the pointer", (t) => {
  const off = twoLines();
  const base = steps(off.st);
  const let0 = drag(off.st, [30, 22, 0], [40.03, 15.02, 0]);
  assert.ok(levelAt(let0, 40.03, 15), "the guide put the dragged corner exactly level with the other line's end");
  assert.deepEqual(guideRels(let0), []);
  assert.equal(steps(let0), base + 1);

  set(t, { sameHeight: true });
  const on = twoLines();
  const held = pull(on.st, [30, 22, 0], [40.03, 15.02, 0]);
  assert.deepEqual(held.dragHint?.made, ["sameHeight"], "what the move made is marked while the drag goes on");
  const done = reduce(held, { type: "dragEnd" }, env);
  const made = guideRels(done);
  assert.equal(made.length, 1);
  assert.equal(made[0]!.kind, "sameHeight");
  assert.deepEqual([...made[0]!.parts].sort(), [on.b[1]!, on.a[1]!].sort());
  assert.equal(steps(done), base + 1, "the move and its constraint are one step");
  const back = reduce(done, { type: "undo" }, env);
  assert.deepEqual(guideRels(back), []);
  assert.ok(cornerAt(back, 30, 22), "one undo puts the corner back where it was");
});

test("[in_2706] a corner dragged across the guide and on leaves no constraint behind", (t) => {
  set(t, { sameHeight: true, sameAcross: true });
  const { st } = twoLines();
  let held = pull(st, [30, 22, 0], [40.03, 15.02, 0]);
  const to = px(held, [43, 19, 0]), from = px(held, [40.03, 15.02, 0]); // (level and upright with nothing)
  held = reduce(held, { type: "orbit", dx: to[0] - from[0], dy: to[1] - from[1], x: to[0], y: to[1] }, env);
  const done = reduce(held, { type: "dragEnd" }, env);
  assert.deepEqual(guideRels(done), [], "each move is made again from where the drag began");
  assert.ok(!done.dragHint?.made?.length);
});

test("[in_2706] a guide's constraint that is there already, or whose switch is off, is not made (never over-constraining)", (t) => {
  let s = createSession(kernel);
  const a = drawChain(scene(s), XY, [[5, 5, 0], [10, 12, 0]], false, { reuse: true });
  s = run(s, a.command);
  const b = drawChain(scene(s), XY, [[20, 5, 0], [30, 20, 0]], false, { reuse: true });
  s = run(s, b.command);
  const corner = a.corners[0]!; // (5, 5): level with (20, 5)
  assert.deepEqual(guidesMade(s, [corner], () => true).commands, [], "both switches off: nothing is looked for");
  set(t, { sameAcross: true });
  assert.deepEqual(guidesMade(s, [corner], () => true).commands, [], "the level guide is not Same position across");
  set(t, { sameHeight: true });
  const first = guidesMade(s, [corner], () => true);
  assert.deepEqual(first.kinds, ["sameHeight"]);
  assert.equal(first.commands.length, 1);
  assert.deepEqual(guidesMade(s, [corner], () => false).commands, [], "only to the corners that count");
  s = run(s, first.commands[0]!);
  assert.equal(s.message, null);
  assert.deepEqual(guidesMade(s, [corner], () => true).commands, [], "made once: not a second time over the first");
});

test("[in_2706] a level line of the corner's own that is not yet held level is the line's Horizontal, not Same height with a third point", (t) => {
  let s = createSession(kernel);
  const a = drawChain(scene(s), XY, [[5, 5, 0], [20, 5, 0]], false, { reuse: true }); // (a level line, with nothing holding it level)
  s = run(s, a.command);
  const b = drawChain(scene(s), XY, [[30, 5, 0], [35, 12, 0]], false, { reuse: true }); // ((30, 5) is level with both its ends)
  s = run(s, b.command);
  set(t, { sameHeight: true });
  const end = a.corners[1]!;
  assert.deepEqual(guidesMade(s, [end], () => true).kinds, [], "the level is the line's own: Horizontal has its own switch and its own offer");
  s = run(s, { type: "addRelation", relation: { id: "r_level", kind: "horizontal", parts: [lineOf(s, a.corners)] } });
  assert.equal(s.message, null);
  const held = guidesMade(s, [end], () => true);
  assert.deepEqual(held.kinds, ["sameHeight"], "once the line is held level, its end level with a third point is Same height");
  assert.deepEqual([...(held.commands[0] as Extract<Command, { type: "addRelation" }>).relation.parts].sort(), [end, b.corners[0]!].sort());
});

test("[in_2706] Same height and Horizontal both on: a level line drawn from the end of a level edge is made Horizontal, with no refusal and no Same height to the edge's other end", (t) => {
  let s = createSession(kernel);
  const edge = drawChain(scene(s), XY, [[20, 15, 0], [35, 15, 0]], false, { reuse: true });
  s = run(s, edge.command);
  s = run(s, { type: "addRelation", relation: { id: "r_edge", kind: "horizontal", parts: [lineOf(s, edge.corners)] } }); // (a level edge that is held level, as a rectangle's is)
  assert.equal(s.message, null);
  set(t, { sameHeight: true });
  settings.sketch.autoConstraints.horizontal = true; t.after(() => { settings.sketch.autoConstraints.horizontal = false; });
  let st = top(s);
  st = reduce(st, { type: "begin", name: "line" }, env);
  st = click(st, [20, 15, 0]); // (from the edge's end)
  const before = steps(st);
  st = hover(st, [8.03, 15.02, 0]);
  st = click(st, [8.03, 15.02, 0]); // (a hair off level: the line is taken level, and its end is level with the edge's other end too)
  assert.equal(st.session.message, null, "nothing is refused as already true");
  assert.ok(levelAt(st, 8.03, 15), "the line was taken level");
  assert.equal(scene(st.session).relations.filter((r) => r.kind === "horizontal").length, 2, "the new line has its own Horizontal");
  assert.deepEqual(guideRels(st), [], "Same height to the edge's other end would only say again what the two Horizontals say");
  assert.ok(steps(st) > before);
});

test("[in_2706] only a corner the pointer put on the guide counts: not one a typed size put there, and not against a corner that is not shown", (t) => {
  set(t, { sameHeight: true });
  let before = createSession(kernel);
  before = run(before, drawChain(scene(before), XY, [[5, 5, 0], [25, 15, 0]], false, { reuse: true }).command);
  const b = drawChain(scene(before), XY, [[10, 25, 0], [40, 15, 0]], false, { reuse: true }); // (its far end is exactly level with (25, 15))
  const figure = b.command.type === "batch" ? b.command.commands : [b.command];
  const plain = { session: run(before, b.command) };
  let asked = 0;
  const again = (guides: Command[]) => { asked++; return { session: run(before, { type: "batch", commands: [...figure, ...guides] }) }; };
  assert.equal(clickedOntoGuides(before, plain, [], again), plain, "no click put the corner there (its size was typed): nothing is made");
  assert.equal(clickedOntoGuides(before, plain, [[10, 25, 0]], again), plain, "the click put the other end, which is on no guide");
  assert.equal(asked, 0);
  const both = clickedOntoGuides(before, plain, [[10, 25, 0], [40, 15, 0]], again);
  assert.equal(asked, 1);
  const made = scene(both.session).relations.filter((r) => r.kind === "sameHeight");
  assert.equal(made.length, 1, "the click put this end on the level guide");
  assert.equal(both.session.history.commands.length, plain.session.history.commands.length, "in the figure's own command");
  // the corners that count are the ones there before the click: a corner of the same click is no guide to another
  assert.equal(clickedOntoGuides(plain.session, plain, [[40, 15, 0]], again), plain, "nothing new was made: nothing is looked for");
  assert.equal(asked, 1);
});
