// Repeat aimed at one feature (`dec_feature_feature_repeat`, `in_2703`, `in_2704` F8: "couldn't we reuse our already existing repeat patterns for when a feature is selected?"): with a face of a feature, or its
// row in the History list, selected, the Repeat tools that exist repeat that feature on its body, and the bar offers the whole body beside it. The feature's extrusion is made again at each place, so a cut
// that is kept through stays through; it is a step, with its numbers, undone in one go.
// Written to be run in a testing session; not run when written. Where a number is most likely to need a look first is said beside it.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { buildGraph } from "../src/compiler/graph.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import type { Vec3 } from "../src/math/vec.ts";
import { createSession, run, scene, undoUser } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { homeCamera } from "../src/interaction/camera.ts";
import { drawRectangle, drawCircle, drawChain } from "../src/operation/build.ts";
import type { Step } from "../src/operation/scene.ts";
import { featureOf, whyNotFeature, placesOf, tooManyCopies, placePoint, placeOfPath, motionBetween, madeItsBody, FEATURE_WORDS } from "../src/operation/featurerepeat.ts";
import { featureAsked, featureBox, repeatWhat, featureParam, featureSaid } from "../src/interaction/featurerepeat.ts";
import { startOp } from "../src/interaction/operations.ts";
import { BODY_OBJECT } from "../src/interaction/engine.ts";
import { patternCommand } from "../src/interaction/pattern.ts";
import { mirrorCommand, mirrorPlane } from "../src/interaction/mirror.ts";
import { stepOfPart } from "../src/interaction/facestep.ts";
import { optionsOf } from "../src/interaction/options.ts";
import { stepLabel } from "../src/interaction/panels.ts";
import { pathRepeatTarget, pathRepeatCommand, pathRepeatValuesFor, pathRepeatDialog } from "../src/interaction/pathrepeat.ts";
import { keptThrough, throughWalls, withWalls } from "../src/operation/throughcut.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 } as never;
const volume = (s: Session): number => Object.values(scene(s).parts).reduce((t, p) => t + (p.kind === "body" ? (p.volume ?? 0) : 0), 0);
const bodies = (s: Session): number => Object.values(scene(s).parts).filter((p) => p.kind === "body").length;
const near = (got: number, want: number, what: string): void => assert.ok(Math.abs(got - want) < 0.01 * Math.max(1, Math.abs(want)), `${what}: ${got}, expected about ${want}`);
const stepOf = (s: Session, id: string): Step => scene(s).steps.find((x) => x.id === id)!;
const HOLE = Math.PI * 4; // (the holes are circles of radius 2)
const close = (a: readonly number[], b: readonly number[], what: string): void => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < 1e-6, `${what}: ${a.join(", ")}, expected ${b.join(", ")}`));

/** A plate 60 x 20 on the plane z = 0, `thick` high (`s_plate`), with a hole of radius 2 at (10, 10) cut `depth` from that plane the way the plate goes (`s_hole`). */
function plate(thick = 5, depth = 5): Session {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), XY, [0, 0, 0], [60, 20, 0], [1, 0, 0], [0, 1, 0]); s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: "s_plate", type: "extrude", parts: r.lines, params: { depth: thick } } });
  const c = drawCircle(scene(s), XY, [10, 10, 0], 2); s = run(s, c.command);
  s = run(s, { type: "addStep", step: { id: "s_hole", type: "extrude", parts: [c.circle as never], params: { depth, mode: "cut" } } });
  assert.ok(!s.message, s.message ?? "");
  return s;
}
/** The same plate with a boss of radius 2, 3 high, on its top at (10, 10) (`s_boss`): an extrusion that adds. */
function bossed(): Session {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), XY, [0, 0, 0], [60, 20, 0], [1, 0, 0], [0, 1, 0]); s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: "s_plate", type: "extrude", parts: r.lines, params: { depth: -5 } } }); // (the plate goes the other way from the plane, so the boss stands on its face at z = 0)
  const c = drawCircle(scene(s), XY, [10, 10, 0], 2); s = run(s, c.command);
  s = run(s, { type: "addStep", step: { id: "s_boss", type: "extrude", parts: [c.circle as never], params: { depth: 3, mode: "add" } } });
  assert.ok(!s.message, s.message ?? "");
  return s;
}
const linear = (id: string, feature: string | null, n: number, dx: number): { type: "addStep"; step: Step } => ({ type: "addStep", step: { id, type: "pattern", parts: [BODY_OBJECT], params: { mode: "linear", nx: n, dx, ny: 1, dy: 0, nz: 1, dz: 0, ...(feature ? { feature } : {}) } } });
/** A face of the body that the step `id` made, as the face itself says (`stepOfPart`, by "part"): what a click on the feature selects. */
const faceOf = (s: Session, id: string, /** the round wall of a hole or a boss, not a flat end */ round = false): Ref => {
  const f = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!(p.curved || p.round) === round && ((m) => m?.step === id && m.by === "part")(stepOfPart(scene(s), p.ref)));
  assert.ok(f, `a ${round ? "round" : "flat"} face that finds the step ${id}`);
  return f!.ref;
};
const state = (s: Session, sel: Ref[] = []): AppState => ({ ...createState(s), cam: homeCamera(), session: { ...s, click: { ...s.click, selection: sel as never } } });

test("[in_2704] the step's word: a repeat step with `feature` repeats that step, one without repeats the body, and an empty word is the body again", () => {
  const st = (params: Step["params"], type: Step["type"] = "pattern"): Step => ({ id: "s_1", type, parts: [], params });
  assert.equal(featureOf(st({ mode: "linear", feature: "s_hole" })), "s_hole");
  assert.equal(featureOf(st({ mode: "linear" })), null, "every repeat made before this: of the body");
  assert.equal(featureOf(st({ mode: "linear", feature: "" })), null, "a repeat opened again and turned back to the whole body");
  assert.equal(featureOf(st({ feature: "s_hole" }, "extrude")), null, "only a repeat step has one");
});

test("[in_2704] the places of the copies are the places the kernel puts the copies of a body at: along a line, round a point, across a plane", () => {
  const line = placesOf({ mode: "linear", nx: 3, dx: 20, ny: 1, dy: 0, nz: 1, dz: 0 });
  assert.equal(line.length, 2, "the first is the feature itself");
  close(placePoint(line[0]!, [1, 2, 3]), [21, 2, 3], "one step along X");
  close(placePoint(line[1]!, [1, 2, 3]), [41, 2, 3], "two steps along X");
  assert.equal(placesOf({ mode: "linear", nx: 2, dx: 10, ny: 2, dy: 10, nz: 1, dz: 0 }).length, 3, "a grid of 2 by 2 is three copies");
  const round = placesOf({ mode: "circular", count: 4, angle: 360, axis: 2, px: 5, py: 5, pz: 0 });
  assert.equal(round.length, 3);
  close(placePoint(round[0]!, [10, 5, 0]), [5, 10, 0], "a quarter turn about Z through (5, 5): the right hand rule");
  close(placePoint(round[1]!, [10, 5, 0]), [0, 5, 0], "half a turn");
  assert.ok(round.every((p) => !p.flip));
  const mirror = placesOf({ mode: "mirror", px: 30, py: 0, pz: 0, nx: 2, ny: 0, nz: 0 });
  assert.equal(mirror.length, 1);
  close(placePoint(mirror[0]!, [10, 10, 4]), [50, 10, 4], "across the plane x = 30 (its normal need not be of length 1)");
  assert.equal(mirror[0]!.flip, true, "a mirror turns the tool over");
  assert.deepEqual(placesOf({ mode: "mirror", px: 0, py: 0, pz: 0, nx: 0, ny: 0, nz: 0 }), [], "a plane with no direction makes nothing");
  const turned = placesOf({ mode: "linear", nx: 2, dx: 10, ny: 1, dy: 0, nz: 1, dz: 0, f0x: 0, f0y: 1, f0z: 0, f1x: -1, f1y: 0, f1z: 0, f2x: 0, f2y: 0, f2z: 1 });
  close(placePoint(turned[0]!, [0, 0, 0]), [0, 10, 0], "the mover was turned: its first axis is the world's Y (`in_440`)");
  close(placePoint(placeOfPath({ move: [5, 0, 0], turn: { angle: 90, pivot: [0, 0, 0], dir: [0, 0, 1] } }), [1, 0, 0]), [5, 1, 0], "a place along a path: turned about a point first, then moved");
});

test("[in_2704] what can be repeated on its own so far is one extrusion that adds or cuts; everything else is refused in words that say so", () => {
  const s = plate();
  const sc = scene(s);
  assert.equal(whyNotFeature(sc, "s_hole"), null, "an extrusion that cuts");
  assert.equal(whyNotFeature(scene(bossed()), "s_boss"), null, "an extrusion that adds");
  assert.ok(madeItsBody(sc, "s_plate"));
  assert.match(whyNotFeature(sc, "s_plate")!, /made the body itself/);
  assert.match(whyNotFeature(sc, "s_gone")!, /is gone/);
  assert.match(whyNotFeature(sc, "s_hole", 1)!, /comes after the repeat/, "the feature must stand before its repeat in the list");
  const off = scene(run(s, { type: "suppressStep", id: "s_hole", on: true }));
  assert.match(whyNotFeature(off, "s_hole")!, /suppressed/);
  const filleted: typeof sc = { ...sc, steps: [...sc.steps, { id: "s_f", type: "edgeMod", parts: [], params: { mode: "fillet", value: 1 } }, { id: "s_r", type: "revolve", parts: [], params: { mode: "cut" } }] };
  assert.match(whyNotFeature(filleted, "s_f")!, /a fillet or chamfer cannot be repeated on its own yet: only an extrusion that adds to a body or cuts it/);
  assert.match(whyNotFeature(filleted, "s_r")!, /a revolve cannot be repeated on its own yet/);
  const slanted: typeof sc = { ...sc, steps: sc.steps.map((x) => (x.id === "s_hole" ? { ...x, params: { ...x.params, slantx: 0.2 } } : x)) };
  assert.match(whyNotFeature(slanted, "s_hole")!, /slanted/);
  const unsaid: typeof sc = { ...sc, steps: sc.steps.map((x) => (x.id === "s_hole" ? { ...x, params: { depth: 5 } } : x)) };
  assert.match(whyNotFeature(unsaid, "s_hole")!, /does not say yet whether it adds to the body or cuts it/);
});

test("[in_2704] the graph: each copy is the feature's own sketch carried to its place and the feature's own extrusion made again, one after another; a repeat of the body is asked as it always was", () => {
  const s = run(plate(), linear("s_rep", "s_hole", 3, 20));
  const { graph, errors } = buildGraph(scene(s));
  assert.deepEqual(errors, {});
  const source = graph.ops.find((o) => o.id === "s_s_hole")!, hole = graph.ops.find((o) => o.id === "x_s_hole")!;
  const copies = graph.ops.filter((o) => o.type === "extrude" && (o.id === "x_s_rep" || o.id.startsWith("x_s_rep_r")));
  assert.deepEqual(copies.map((o) => o.id), ["x_s_rep_r1", "x_s_rep"], "the last copy carries the step's own name, so what follows is made onto it");
  assert.deepEqual(copies.map((o) => o.target), ["x_s_hole", "x_s_rep_r1"], "each onto the one before");
  assert.ok(copies.every((o) => o.mode === "cut" && o.distance === hole.distance), "the feature's own depth, and it cuts as the feature does");
  assert.ok(!graph.ops.some((o) => o.type === "pattern"), "no copy of the body is asked for");
  const sketches = copies.map((o) => graph.ops.find((q) => q.id === o.profile)!);
  assert.ok(sketches.every((q) => q.type === "sketch" && q.shape === "circle" && q.radius === source.radius), "the same drawing");
  const origin = (q: (typeof graph.ops)[number]): number[] => (q.frame as { origin: number[] }).origin;
  close(origin(sketches[0]!), [origin(source)[0]! + 20, origin(source)[1]!, origin(source)[2]!], "its plane 20 along X");
  close(origin(sketches[1]!), [origin(source)[0]! + 40, origin(source)[1]!, origin(source)[2]!], "and 40");
  const whole = buildGraph(scene(run(plate(), linear("s_rep", null, 3, 20)))).graph;
  assert.equal(whole.ops.filter((o) => o.type === "pattern" && o.id === "x_s_rep" && o.mode === "linear").length, 1, "a repeat with no feature is the repeat of the body");
  const mirrored = buildGraph(scene(run(plate(), { type: "addStep", step: { id: "s_mir", type: "pattern", parts: [BODY_OBJECT], params: { mode: "mirror", px: 30, py: 0, pz: 0, nx: 1, ny: 0, nz: 0, feature: "s_hole" } } }))).graph;
  const twin = mirrored.ops.find((o) => o.id === "x_s_mir")!, twinSketch = mirrored.ops.find((o) => o.id === twin.profile)!;
  assert.equal(twin.distance, -(hole.distance as number), "a mirror's plane faces the other way, so the depth is the other sign: the tool goes the mirrored way");
  const [n0, n1] = [(source.frame as { normal: number[] }).normal, (twinSketch.frame as { normal: number[] }).normal];
  close(n1, n0.map((v) => -v), "the plane's facing, turned over (the plane x = 30 leaves a Z facing as it is, and the mirror flips it)");
  close(origin(twinSketch), [60 - origin(source)[0]!, origin(source)[1]!, origin(source)[2]!], "its plane across x = 30");
});

test("[in_2704] a hole repeated along a line: three holes in the one body, not three plates; it is one step, undone in one go, and its numbers can be changed", () => {
  const base = plate(5, 3); // (a pocket 3 deep in a plate 5 thick)
  near(60 * 20 * 5 - volume(base), HOLE * 3, "one pocket");
  const s = run(base, linear("s_rep", "s_hole", 3, 20));
  assert.ok(!s.message, s.message ?? "");
  assert.deepEqual(s.outcome.errors, {});
  near(60 * 20 * 5 - volume(s), 3 * HOLE * 3, "three pockets in the one plate");
  assert.equal(bodies(s), 1, "the body is not copied");
  assert.equal(scene(s).steps.length, 3, "one step more");
  assert.equal(stepLabel(stepOf(s, "s_rep")), "Linear repeat of a feature");
  const more = run(s, { type: "setStepParams", id: "s_rep", params: { nx: 2 } });
  near(60 * 20 * 5 - volume(more), 2 * HOLE * 3, "the count changed in the step: two pockets");
  const back = undoUser(undoUser(more));
  assert.equal(scene(back).steps.length, 2, "one undo for the change, one for the repeat");
  near(60 * 20 * 5 - volume(back), HOLE * 3, "one pocket again");
  const whole = run(s, { type: "setStepParams", id: "s_rep", params: { feature: "", nx: 2, dx: 70 } });
  near(volume(whole), 2 * (60 * 20 * 5 - HOLE * 3), "turned to the whole body: the plate with its one pocket is repeated, 70 apart, a body beside it");
});

test("[in_2704] a through hole that is repeated stays through at every place when the plate is made thicker (`dec_feature_through_cut`)", () => {
  // (first to look at if this fails: `throughkernel.test.ts`, which is the same plate and hole without the repeat)
  let s = plate(5, 5);
  assert.ok(keptThrough(stepOf(s, "s_hole")).fwd, "the hole came out of the far side when it was made: it is kept through");
  s = run(s, linear("s_rep", "s_hole", 3, 20));
  near(60 * 20 * 5 - volume(s), 3 * HOLE * 5, "three through holes");
  const thick = run(s, { type: "setStepParams", id: "s_plate", params: { depth: 12 } }, { watchAll: true });
  assert.ok(!thick.message, thick.message ?? "");
  assert.deepEqual(thick.outcome.errors, {});
  near(60 * 20 * 12 - volume(thick), 3 * HOLE * 12, "the plate is 12 thick and all three still go through, though the depth is 5");
  const pocket = run(plate(5, 3), linear("s_rep", "s_hole", 3, 20));
  const thicker = run(pocket, { type: "setStepParams", id: "s_plate", params: { depth: 12 } }, { watchAll: true });
  near(60 * 20 * 12 - volume(thicker), 3 * HOLE * 3, "blind pockets stay pockets of their depth at every place");
});

test("[in_2704] a boss repeated round a point, and a hole mirrored across the middle of the plate", () => {
  const b = bossed();
  const one = volume(b) - 60 * 20 * 5;
  near(one, HOLE * 3, "one boss 3 high");
  const round = run(b, { type: "addStep", step: { id: "s_rep", type: "pattern", parts: [BODY_OBJECT], params: { mode: "circular", count: 4, angle: 360, axis: 2, px: 15, py: 10, pz: 0, feature: "s_boss" } } });
  assert.deepEqual(round.outcome.errors, {});
  near(volume(round) - 60 * 20 * 5, 4 * HOLE * 3, "four bosses round (15, 10), 5 from it: they stand apart on the plate");
  assert.equal(bodies(round), 1);
  assert.equal(stepLabel(stepOf(round, "s_rep")), "Circular repeat of a feature");
  const m = run(plate(5, 3), { type: "addStep", step: { id: "s_mir", type: "pattern", parts: [BODY_OBJECT], params: { mode: "mirror", px: 30, py: 0, pz: 0, nx: 1, ny: 0, nz: 0, feature: "s_hole" } } });
  assert.deepEqual(m.outcome.errors, {});
  near(60 * 20 * 5 - volume(m), 2 * HOLE * 3, "the pocket and its twin across x = 30, both cut into the plate (not out into the air on the other side)");
  assert.equal(bodies(m), 1);
  assert.equal(stepLabel(stepOf(m, "s_mir")), "Mirror copy of a feature");
});

test("[in_2704] a repeat whose feature cannot be made again says why, stays in the list, and comes back: suppressed, gone, or carried by a scale", () => {
  const s = run(plate(5, 3), linear("s_rep", "s_hole", 3, 20));
  const off = run(s, { type: "suppressStep", id: "s_hole", on: true });
  assert.match(off.outcome.errors["s_rep"] ?? "", /suppressed/, "its feature is suppressed");
  near(volume(off), 60 * 20 * 5, "no pocket at all");
  const on = run(off, { type: "suppressStep", id: "s_hole", on: false });
  assert.deepEqual(on.outcome.errors, {});
  near(60 * 20 * 5 - volume(on), 3 * HOLE * 3, "unsuppressed: all three again");
  const lost: ReturnType<typeof scene> = { ...scene(s), steps: scene(s).steps.filter((x) => x.id !== "s_hole") };
  assert.match(buildGraph(lost).errors["s_rep"] ?? "", /is gone/);
  // the steps between the feature and its repeat: a move of the whole model carries the feature's tool, a scale is refused in words
  const steps = (mid: Step): Step[] => [stepOf(s, "s_plate"), stepOf(s, "s_hole"), mid, stepOf(s, "s_rep")];
  const moved = motionBetween(steps({ id: "s_m", type: "move", parts: [BODY_OBJECT], params: { axis: 0, value: 7 } }), 1, 3, null);
  assert.ok(typeof moved !== "string");
  close((moved as { shift: Vec3 }).shift, [7, 0, 0], "a move of the whole model in between is carried");
  assert.match(motionBetween(steps({ id: "s_s", type: "scale", parts: [BODY_OBJECT], params: { value: 2, px: 0, py: 0, pz: 0 } }), 1, 3, null) as string, /scaled after the feature was made/);
  assert.match(motionBetween(steps({ id: "s_m", type: "move", parts: ["b/x_other/o" as Ref], params: { axis: 0, value: 7, body: "x_other" } }), 1, 3, null) as string, /does not say which body it is on/);
  assert.ok(typeof motionBetween(steps({ id: "s_m", type: "move", parts: ["b/x_other/o" as Ref], params: { axis: 0, value: 7, body: "x_other" } }), 1, 3, "x_plate") !== "string", "a move of another body than the one the feature was drawn on is none of its business");
});

test("[in_2704] what is selected says what is repeated: a face of the feature or its row is the feature, the body or a face of its own extrusion is the body, and a Repeat nobody began by hand is as it was", () => {
  const s = plate(5, 3);
  const sc = scene(s);
  const wall = faceOf(s, "s_hole", true);
  const found = featureAsked(sc, [sc.parts[wall]!], { row: null });
  assert.equal(found?.kind, "feature");
  assert.equal(found?.kind === "feature" ? found.step : "", "s_hole");
  const box = featureBox(sc, stepOf(s, "s_hole"))!;
  close([...box.lo, ...box.hi], [8, 8, 0, 12, 12, 3], "the room the hole takes: its circle, as deep as it goes (the sign of z is the way a positive depth goes from the XY plane)");
  const begun = startOp(sc, [wall], "linear", null, { row: null });
  assert.ok(begun.ok);
  if (!begun.ok) return;
  assert.deepEqual(begun.op.feat && { step: begun.op.feat.step, on: begun.op.feat.on }, { step: "s_hole", on: true }, "the feature, and the choice is on it");
  assert.equal(begun.op.target, "body");
  assert.equal(begun.op.patStart![1], 5, "the first spacing is sized by the feature (4 wide, a quarter more), not by the plate");
  const cmd = patternCommand(sc, begun.op) as { type: "addStep"; step: Step };
  assert.equal(cmd.step.params.feature, "s_hole", "the step it makes says which feature");
  assert.equal(cmd.step.params.mode, "linear");
  const asBody = repeatWhat(sc, begun.op, false);
  assert.equal((patternCommand(sc, asBody) as { step: Step }).step.params.feature, undefined, "switched to the whole body: the step is the repeat of the body it always was");
  assert.deepEqual(featureParam({ ...asBody, editStep: "s_rep" }, true), { feature: "" }, "a step that is being changed is told to let its feature go");
  assert.match(featureSaid(sc, begun.op)!, /Repeating the feature .* on its body\. "The whole body" on the bar repeats the body instead/);
  assert.match(featureSaid(sc, asBody)!, /Repeating the whole body\. "This feature" on the bar/);
  // the row chosen in the History list, with nothing selected
  const byRow = startOp(sc, [], "circular", null, { row: "s_hole" });
  assert.ok(byRow.ok && byRow.op.feat?.step === "s_hole" && byRow.op.feat.on);
  const bodyRow = startOp(sc, [], "linear", null, { row: "s_plate" });
  assert.ok(!bodyRow.ok && /made the body itself: select the body to repeat it/.test(bodyRow.why));
  // the body, and a face the plate's own extrusion made: the body, with no choice to show
  const top = faceOf(s, "s_plate");
  for (const sel of [[BODY_OBJECT], [top]]) { const r = startOp(sc, sel, "linear", null, { row: null }); assert.ok(r.ok && !r.op.feat && !r.op.featNote, "the whole body, as before"); }
  // not begun by hand as a Repeat (a quick copy, a paste, a step opened again): nothing changes
  const quiet = startOp(sc, [wall], "linear");
  assert.ok(!quiet.ok && /a hole is not one/.test(quiet.why), "the answer every other caller always got");
});

test("[in_2704] a face whose step cannot be repeated on its own: a round face is refused with what does work, a flat one repeats the body and says so", () => {
  const s = plate(5, 3);
  const sc = scene(s);
  const wall = faceOf(s, "s_hole", true);
  const unsaid: typeof sc = { ...sc, steps: sc.steps.map((x) => (x.id === "s_hole" ? { ...x, params: { depth: 3 } } : x)) }; // (the cut does not say it cuts: not repeatable)
  const refused = startOp(unsaid, [wall], "linear", null, { row: null });
  assert.ok(!refused.ok && /this hole was not made by an extrusion that cuts.*Fastener tool.*repeating the circle in the sketch/.test(refused.why), "names the ways that work");
  const note = featureAsked(unsaid, [unsaid.parts[wall]!], { row: null });
  assert.equal(note?.kind, "body");
  assert.match(note?.kind === "body" ? note.note : "", /This face was made by .*The whole body is being repeated/);
  const row = featureAsked(unsaid, [], { row: "s_hole" });
  assert.equal(row?.kind, "refused", "its row, with nothing else to repeat: refused in words");
});

test("[in_2704] the bar of a repeat begun on a feature offers This feature and The whole body, shows which is on, and the switch changes what Apply makes", () => {
  const s = plate(5, 3);
  let st = reduce(state(s, [faceOf(s, "s_hole", true)]), { type: "runAction", id: "op:linear" }, env);
  assert.ok(st.repeat?.op.feat?.on, "begun on the feature");
  assert.match(st.session.message ?? "", /Repeating the feature/, "said as it begins: never chosen without a word");
  const what = () => optionsOf(st).filter((o) => o.group === FEATURE_WORDS.group);
  assert.deepEqual(what().map((o) => [o.label, o.on, o.radio]), [["This feature", true, true], ["The whole body", false, true]]);
  assert.ok(!optionsOf(st).some((o) => o.group === "Copies"), "Linked or Independent is asked of a repeat of the whole body only");
  st = reduce(st, { type: "repeatWhat", feature: false }, env);
  assert.deepEqual(what().map((o) => o.on), [false, true]);
  assert.ok(optionsOf(st).some((o) => o.group === "Copies"));
  assert.match(st.session.message ?? "", /Repeating the whole body/);
  st = reduce(st, { type: "repeatWhat", feature: true }, env);
  st = reduce(st, { type: "entry", field: 0, text: "3" }, env);
  st = reduce(st, { type: "entry", field: 1, text: "20" }, env);
  const done = reduce(st, { type: "repeatApply" }, env);
  assert.equal(done.repeat, null);
  const made = scene(done.session).steps.at(-1)!;
  assert.equal(made.type, "pattern");
  assert.equal(made.params.feature, "s_hole");
  near(60 * 20 * 5 - volume(done.session), 3 * HOLE * 3, "three pockets in the plate"); // (if the entry fields are not the count and the distance along X, the numbers typed above are the first thing to look at)
  // the body selected: no choice on the bar
  const plain = reduce(state(s, [BODY_OBJECT]), { type: "runAction", id: "op:linear" }, env);
  assert.ok(plain.repeat && !plain.repeat.op.feat);
  assert.ok(!optionsOf(plain).some((o) => o.group === FEATURE_WORDS.group));
  // its row chosen in the History list and nothing selected
  const byRow = reduce({ ...state(s), stepSel: "s_hole" }, { type: "runAction", id: "op:circular" }, env);
  assert.ok(byRow.repeat?.op.feat?.on && byRow.repeat.op.kind === "circular");
});

test("[in_2704] a mirror begun on a feature: the plane begins through the middle of the body, the bar has the same choice, and the step says which feature", () => {
  const s = plate(5, 3);
  const sc = scene(s);
  const r = startOp(sc, [faceOf(s, "s_hole", true)], "mirror", { normal: 2, right: 0 }, { row: null });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.ok(r.op.feat?.on);
  const pl = mirrorPlane(r.op)!;
  assert.ok(Math.abs(pl.p[0] - 30) < 1e-6 && Math.abs(pl.n[0]) === 1, "across X, through the middle of the plate (x = 30)");
  const cmd = mirrorCommand(sc, r.op) as { type: "addStep"; step: Step };
  assert.equal(cmd.step.params.feature, "s_hole");
  const whole = repeatWhat(sc, r.op, false);
  assert.ok(Math.abs(mirrorPlane(whole)!.p[0] - 60) < 1e-6, "of the whole body the plane begins at the body's side, as a mirror always did");
  assert.equal((mirrorCommand(sc, whole) as { step: Step }).step.params.feature, undefined);
  const st = reduce(state(s, [faceOf(s, "s_hole", true)]), { type: "begin", name: "mirror" } as never, env);
  assert.deepEqual(optionsOf(st).filter((o) => o.group === FEATURE_WORDS.group).map((o) => [o.id, o.on]), [["repeat:feature", true], ["repeat:body", false]]);
  assert.equal(reduce(st, { type: "repeatWhat", feature: false }, env).op?.feat?.on, false);
});

test("[in_2704] along a path: a face of the feature with the lines of the path repeats the feature, and the dialog asks which of the two", () => {
  let s = plate(5, 3);
  const line = drawChain(scene(s), XY, [[10, 16, 0], [50, 16, 0]]); s = run(s, line.command); // (beside the hole, so it cuts no figure)
  const path = Object.values(scene(s).parts).filter((p) => p.kind === "line" && p.origin === "drawn" && !p.derived && !stepOf(s, "s_plate").parts.includes(p.ref)).map((p) => p.ref);
  assert.equal(path.length, 1, "the one line of the path");
  const picked: Session = { ...s, click: { ...s.click, selection: [faceOf(s, "s_hole", true), ...path] as never } };
  const t = pathRepeatTarget(picked);
  assert.ok(t.ok, t.ok ? "" : t.error);
  if (!t.ok) return;
  assert.equal(t.value.body?.feature, "s_hole");
  const v = { ...pathRepeatValuesFor(t.value), by: "count", value: "3" };
  assert.equal(v.what, "feature", "the feature until the other is chosen");
  const dialog = pathRepeatDialog(picked, t.value, v);
  assert.equal(dialog.title, "Path repeat of a feature");
  assert.deepEqual(dialog.fields.find((f) => f.id === "what")?.choices?.map((c) => c.label), ["This feature", "The whole body"]);
  const c = pathRepeatCommand(picked, t.value, v);
  assert.ok(c.ok, c.ok ? "" : c.error);
  if (!c.ok) return;
  assert.equal((c.value as { step: Step }).step.params.feature, "s_hole");
  const done = run(picked, c.value);
  assert.deepEqual(done.outcome.errors, {});
  near(60 * 20 * 5 - volume(done), 3 * HOLE * 3, "three pockets along the line, in the one plate");
  assert.equal(stepLabel(scene(done).steps.at(-1)!), "Path repeat of a feature");
  const asBody = pathRepeatCommand(picked, t.value, { ...v, what: "body" });
  assert.ok(asBody.ok && (asBody.value as { step: Step }).step.params.feature === undefined, "the whole body chosen: the path repeat of a body it always was");
});

// After review (`in_2705`): four defects a reviewer read out of the first build. Written to be run later; not run when written.

test("[in_2705] the row of a hole that goes through, chosen in the History list as the page chooses it, is the feature whatever the row lit", () => {
  const s = plate(5, 5); // (through: no floor, and its wall does not name its step to the row, so the row lights the circle it was drawn as or the body)
  const chosen = reduce({ ...state(s), panel: "history" }, { type: "panelRow", id: "s_hole", act: "select" }, env);
  assert.equal(chosen.stepSel, "s_hole", "the row is the chosen one");
  const lit = chosen.session.click.selection as readonly Ref[];
  for (const id of ["op:linear", "op:circular"] as const) {
    const st = reduce(chosen, { type: "runAction", id }, env);
    assert.deepEqual(st.repeat?.op.feat && { step: st.repeat.op.feat.step, on: st.repeat.op.feat.on }, { step: "s_hole", on: true }, `${id}: the feature, not what its row lit (${lit.join(", ") || "nothing"})`);
    assert.equal(st.repeat?.op.target, "body");
    assert.match(st.session.message ?? "", /Repeating the feature/, "and it is said");
    assert.deepEqual(optionsOf(st).filter((o) => o.group === FEATURE_WORDS.group).map((o) => o.on), [true, false], "with the whole body beside it on the bar");
  }
  const mir = reduce(chosen, { type: "begin", name: "mirror" } as never, env);
  assert.ok(mir.op?.kind === "mirror" && mir.op.feat?.on && mir.op.feat.step === "s_hole", "Mirror the same");
  // whatever the row lit: the circle it was drawn as, or the body
  const sc = scene(s);
  for (const sel of [stepOf(s, "s_hole").parts as Ref[], [BODY_OBJECT]]) {
    const r = startOp(sc, sel, "linear", null, { row: "s_hole" });
    assert.ok(r.ok && r.op.feat?.on && r.op.feat.step === "s_hole" && r.op.target === "body", "the row says it");
    const found = featureAsked(sc, sel.map((q) => sc.parts[q]!), { row: "s_hole" });
    assert.ok(found?.kind === "feature" && found.byRow === true);
  }
  // a row that is no feature leaves what it lit to be read as any selection is: the plate's row lights the body, and the body is repeated
  const plateRow = startOp(sc, [BODY_OBJECT], "linear", null, { row: "s_plate" });
  assert.ok(plateRow.ok && !plateRow.op.feat, "the body, as before");
  // something else selected afterwards: the row is no longer the chosen one, and the circle is a drawn figure again
  const drawn = startOp(sc, stepOf(s, "s_hole").parts as Ref[], "linear", null, { row: null });
  assert.ok(drawn.ok && !drawn.op.feat && drawn.op.target === "plane", "the circle selected by hand is repeated in its sketch, as it was");
});

test("[in_2705] Mirror with one flat face of a feature selected keeps its meaning: the whole body mirrored in that face, with the feature offered beside it, and the plane comes back to the face", () => {
  const s = plate(5, 3);
  const sc = scene(s);
  const floor = faceOf(s, "s_hole"); // (the floor of the pocket, at z = 3)
  const r = startOp(sc, [floor], "mirror", { normal: 2, right: 0 }, { row: null });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.op.feat && { step: r.op.feat.step, on: r.op.feat.on }, { step: "s_hole", on: false }, "the whole body first, the feature offered");
  const before = startOp(sc, [floor], "mirror", { normal: 2, right: 0 }); // (as every mirror with a flat face selected began before a feature could be mirrored)
  assert.ok(before.ok);
  if (!before.ok) return;
  const pl = mirrorPlane(r.op)!, was = mirrorPlane(before.op)!;
  close([...pl.p, ...pl.n], [...was.p, ...was.n], "the plane is where it always was: on the face selected");
  assert.equal(r.op.mirrorAxis, 2, "across the face (its normal is Z)");
  assert.ok(Math.abs(Math.abs(pl.p[2]) - 3) < 1e-6, "at the pocket's floor"); // (the sign of z is the way a positive depth goes from the XY plane)
  assert.equal((mirrorCommand(sc, r.op) as { step: Step }).step.params.feature, undefined, "applied as it begins: the mirror of the body it always was");
  assert.match(featureSaid(sc, r.op)!, /Mirroring the whole body in the face selected\. "This feature" on the bar mirrors only/);
  const feat = repeatWhat(sc, r.op, true);
  assert.ok(feat.feat?.on);
  assert.equal((mirrorCommand(sc, feat) as { step: Step }).step.params.feature, "s_hole");
  const back = repeatWhat(sc, feat, false), again = mirrorPlane(back)!;
  close([...again.p, ...again.n], [...was.p, ...was.n], "The whole body pressed again: the plane is back on the face");
  // the round wall, and the row, say which feature and not where the plane is: the feature first, as before
  const wall = startOp(sc, [faceOf(s, "s_hole", true)], "mirror", { normal: 2, right: 0 }, { row: null });
  assert.ok(wall.ok && wall.op.feat?.on && !wall.op.feat.plane);
  const row = startOp(sc, [floor], "mirror", { normal: 2, right: 0 }, { row: "s_hole" });
  assert.ok(row.ok && row.op.feat?.on && !row.op.feat.plane, "its row chosen (which lit the floor): the feature");
});

test("[in_2705] switching an open repeat between Line and Round keeps what is repeated, also when the other kind was set aside before the choice was changed", () => {
  const s = plate(5, 3);
  let st = reduce(state(s, [faceOf(s, "s_hole", true)]), { type: "runAction", id: "op:linear" }, env);
  assert.ok(st.repeat?.op.feat?.on && st.repeat.op.kind === "linear");
  st = reduce(st, { type: "runAction", id: "op:circular" }, env);
  assert.ok(st.repeat?.op.kind === "circular" && st.repeat.op.feat?.on, "Round, of the feature still");
  st = reduce(st, { type: "repeatWhat", feature: false }, env);
  assert.equal(st.repeat?.op.feat?.on, false);
  st = reduce(st, { type: "runAction", id: "op:linear" }, env); // (Line was set aside while it was of the feature)
  assert.ok(st.repeat?.op.kind === "linear");
  assert.equal(st.repeat?.op.feat?.on, false, "back in Line: still the whole body");
  assert.match(st.session.message ?? "", /Repeating the whole body/, "and it is said");
  st = reduce(st, { type: "repeatWhat", feature: true }, env);
  st = reduce(st, { type: "runAction", id: "op:circular" }, env);
  assert.equal(st.repeat?.op.feat?.on, true, "and the other way");
  assert.match(st.session.message ?? "", /Repeating the feature/);
});

test("[in_2705] a repeat of a feature that asks for more than 200 copies says so, as a repeat of a body does, and makes nothing without a word no more", () => {
  assert.ok(tooManyCopies({ mode: "linear", nx: 201, dx: 1, ny: 1, dy: 0, nz: 1, dz: 0 }));
  assert.ok(tooManyCopies({ mode: "linear", nx: 15, dx: 1, ny: 14, dy: 1, nz: 1, dz: 0 }), "210 in a grid");
  assert.ok(!tooManyCopies({ mode: "linear", nx: 200, dx: 1, ny: 1, dy: 0, nz: 1, dz: 0 }));
  assert.ok(tooManyCopies({ mode: "circular", count: 201, angle: 360, axis: 2, px: 0, py: 0, pz: 0 }));
  assert.ok(!tooManyCopies({ mode: "circular", count: 200, angle: 360, axis: 2, px: 0, py: 0, pz: 0 }));
  assert.ok(!tooManyCopies({ mode: "mirror", nx: 1, ny: 0, nz: 0, px: 30, py: 0, pz: 0 }), "a mirror's nx is its normal, not a count");
  const base = plate(5, 3);
  for (const params of [{ mode: "linear", feature: "s_hole", nx: 201, dx: 0.1, ny: 1, dy: 0, nz: 1, dz: 0 }, { mode: "circular", feature: "s_hole", count: 201, angle: 360, axis: 2, px: 30, py: 10, pz: 0 }] as Step["params"][]) {
    const sc = scene(base);
    const g = buildGraph({ ...sc, steps: [...sc.steps, { id: "s_rep", type: "pattern", parts: [BODY_OBJECT], params }] });
    assert.match(g.errors.s_rep ?? "", /more than 200 copies/, `${String(params.mode)}: said on the step, so its row is red`);
  }
  const one = scene(base);
  const g1 = buildGraph({ ...one, steps: [...one.steps, { id: "s_rep", type: "pattern", parts: [BODY_OBJECT], params: { mode: "linear", feature: "s_hole", nx: 1, dx: 10, ny: 1, dy: 0, nz: 1, dz: 0 } }] });
  assert.equal(g1.errors.s_rep, undefined, "one of it is no error: the feature itself and no copy");
});

test("[in_2741] a copy of a kept-through cut is told what the feature came out of only where that was all of the body along it", () => {
  // (the count of portions before a gap was judged on the body under the feature; under a copy the body can be another, so such a copy is made by its depth)
  const s = run(plate(5, 5), linear("s_rep", "s_hole", 3, 15));
  const sc = scene(s);
  assert.deepEqual(throughWalls(stepOf(s, "s_hole")), { fwd: { n: 1, far: true } }, "the hole came out of the far side of the plate");
  const copies = (mark: number) => buildGraph({ ...sc, steps: sc.steps.map((x) => (x.id === "s_hole" ? { ...x, params: { ...x.params, through: mark } } : x)) }).graph.ops.filter((o) => o.type === "extrude" && o.id.startsWith("x_s_rep")) as unknown as { through?: unknown; walls?: unknown }[];
  const far = copies(withWalls(1, { fwd: { n: 2, far: true } }));
  assert.equal(far.length, 2);
  for (const o of far) { assert.deepEqual(o.through, { fwd: 1 }); assert.deepEqual(o.walls, { fwd: { n: 2, far: true } }, "out of the far side of the body: the copy is told"); }
  for (const o of copies(withWalls(1, { fwd: { n: 2, far: false } }))) { assert.deepEqual(o.through, { fwd: 1 }, "the copy is kept through"); assert.equal(o.walls, undefined, "ended in a gap before another part: the copy is not told the count"); }
});
