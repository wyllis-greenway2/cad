// Scale about a chosen point, to a typed size (`dec_scale_axes`, `in_2705` point 8): the orb marks the point that stays still, a click puts it on a corner, an edge's middle or a face's middle, and a length typed
// for the body gives the factor (the two boxes stay in step). The point is kept on the step, so a scale opened again has it, and a step made before this reads as it did.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import type { Vec3 } from "../src/math/vec.ts";
import { add, scale, sub } from "../src/math/vec.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { projector, homeCamera } from "../src/interaction/camera.ts";
import { gizmoOf } from "../src/interaction/control/handles.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { BODY_OBJECT } from "../src/compiler/body.ts";
import { entryOf } from "../src/interaction/entry.ts";
import { opCommand, valueOf } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { reopenMotion } from "../src/interaction/roundedit.ts";
import { faceMiddle } from "../src/operation/mates.ts";
import { normalOfPlane } from "../src/operation/part.ts";
import { SCALE_POINT_WORDS, SCALE_ONE_SIZE_FIELD, SCALE_SIZE_FIELD, sizeAxis, factorForSize, sizeAtFactor, withSizeTyped, withAxisSize, sizeTypedNow, scaleAboutMiddle, aboutMiddle, bodySizes, sizesAfterStep } from "../src/interaction/scalepoint.ts";
import { ORB_FIELD } from "../src/interaction/entry.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 };
const near = (a: number, b: number, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const nearV = (a: readonly number[], b: readonly number[], tol = 1e-3) => a.forEach((x, i) => near(x, b[i]!, tol));

/** A 40 x 20 x 20 box standing on the XY plane from (0,0,0), the body selected and Scale begun. */
function scaling(): AppState {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 20 } } });
  const st: AppState = { ...createState(s), cam: homeCamera() };
  return reduce({ ...st, session: { ...st.session, click: { ...st.session.click, selection: [BODY_OBJECT] as never } } }, { type: "begin", name: "scale" }, env);
}
const px = (st: AppState, p: Vec3) => projector(st.cam, env.w, env.h).project(p);
const clickAt = (st: AppState, p: Vec3): AppState => { const [x, y] = px(st, p); return reduce(st, { type: "click", x, y, count: 1, shift: false }, env); };
const key = (st: AppState, k: string) => reduce(st, { type: "typed", key: k, shift: false }, env);
const typeText = (st: AppState, text: string) => [...text].reduce((s, c) => key(s, c), st);
const bbox = (st: AppState) => st.session.outcome.kernel!.bbox!;
const ids = (st: AppState) => gizmoOf(st)!.handles.filter((h) => h.kind !== "pane").map((h) => h.id);
const lastStep = (st: AppState) => scene(st.session).steps.at(-1)!;
const options = (st: AppState) => frameOf(st, { w: 800, h: 600 }).options.filter((o) => o.group === SCALE_POINT_WORDS.group);

test("[in_2705] a scale of a body knows the body's lengths as it begins, and the one size box is for its longest side", () => {
  const st = scaling();
  const op = st.op!;
  nearV(op.size0!, [40, 20, 20]);
  nearV(bodySizes(scene(st.session), [BODY_OBJECT as never])!, [40, 20, 20]);
  assert.equal(sizeAxis(op), 0, "X is the longest side of a 40 x 20 x 20 box");
  near(factorForSize(op, 0, 80)!, 2);
  near(sizeAtFactor(op, 1, 1.5)!, 30);
  assert.equal(factorForSize(op, 0, 0), null, "a length of nothing is no size");
  assert.equal(factorForSize(op, 0, null), null);
});

test("[in_2705] a length typed for the body gives the factor, and the factor box follows; a factor typed takes over again and the size box follows it", () => {
  let st = scaling();
  st = reduce(st, { type: "entry", field: SCALE_ONE_SIZE_FIELD, text: "80" }, env);
  near(valueOf(st.op!)!, 2);
  assert.equal(sizeTypedNow(st.op!), true);
  let e = entryOf(scene(st.session), null, st.op)!;
  assert.deepEqual(e.fields.map((f) => f.index), [0, SCALE_ONE_SIZE_FIELD]);
  assert.equal(e.fields[0]!.value, "2", "the factor that makes it 80 long");
  assert.equal(e.fields[1]!.value, "80");
  assert.equal(e.fields[1]!.typed, true);
  assert.equal(e.fields[1]!.active, true, "the keys go on typing the size");
  assert.equal(e.fields[1]!.unit, "mm");
  // the factor's own box typed in: the size is what that factor gives
  st = reduce(st, { type: "entry", field: 0, text: "1.5" }, env);
  near(valueOf(st.op!)!, 1.5);
  assert.equal(sizeTypedNow(st.op!), false, "what was typed for the size is no longer what the factor comes from");
  e = entryOf(scene(st.session), null, st.op)!;
  assert.equal(e.fields[0]!.value, "1.5");
  assert.equal(e.fields[0]!.active, true);
  near(Number(e.fields[1]!.value), 60);
  assert.equal(e.fields[1]!.typed, false);
});

test("[in_2705] the size typed and Enter makes one scale step with the factor that gives that size", () => {
  let st = scaling();
  const before = scene(st.session).steps.length;
  st = reduce(st, { type: "entry", field: SCALE_ONE_SIZE_FIELD, text: "100" }, env);
  st = key(st, "Enter");
  assert.equal(scene(st.session).steps.length, before + 1);
  assert.equal(lastStep(st).type, "scale");
  near(Number(lastStep(st).params.value), 2.5, 1e-9);
  const b = bbox(st);
  near(b.max[0] - b.min[0], 100, 1e-3);
  near(b.max[1] - b.min[1], 50, 1e-3);
  near(b.max[2] - b.min[2], 50, 1e-3);
});

test("[in_2705] the right arrow goes from the factor to the size box and the keys type the size there; back again they type the factor", () => {
  let st = scaling();
  st = key(st, "ArrowRight");
  assert.equal(st.op!.sizeField, true);
  st = typeText(st, "60");
  assert.equal(st.op!.sizeTyped, "60");
  near(valueOf(st.op!)!, 1.5);
  st = key(st, "Backspace");
  assert.equal(st.op!.sizeTyped, "6");
  near(valueOf(st.op!)!, 0.15);
  st = key(st, "ArrowRight");
  assert.equal(st.op!.sizeField, false);
  st = typeText(st, "3");
  assert.equal(st.op!.typed, "3");
  near(valueOf(st.op!)!, 3);
});

test("[in_2705] a text in the size box that is no length yet leaves the factor as it is", () => {
  const st = scaling();
  const a = withSizeTyped({ ...st.op!, value: 2 }, "");
  near(a.value!, 2);
  const b = withSizeTyped(st.op!, "80");
  near(b.value!, 2);
  assert.equal(b.typed, "");
  assert.equal(b.axes, undefined);
});

test("[in_2705] a scale along axes has the size beside each factor: a length typed for one axis sets that axis's factor alone", () => {
  let st = scaling();
  st = { ...st, op: { ...st.op!, axes: [1, 1, 1], axis: 0 } };
  const sized = withAxisSize(st.op!, 1, "50")!;
  assert.deepEqual(sized.axes, [1, 2.5, 1]);
  assert.equal(withAxisSize(st.op!, 1, ""), null, "no length, nothing changes");
  st = reduce(st, { type: "entry", field: SCALE_SIZE_FIELD + 2, text: "30" }, env);
  assert.deepEqual(st.op!.axes, [1, 1, 1.5]);
  st = reduce(st, { type: "entry", field: 0, text: "2" }, env);
  assert.deepEqual(st.op!.axes, [2, 1, 1.5], "the factor's own box still sets the factor (`in_390`)");
  const entries = frameOf(st, { w: 800, h: 600 }).entries;
  assert.equal(entries.length, 3, "a bubble at each axis arrow");
  for (const [k, want] of [[0, 80], [1, 20], [2, 30]] as const) {
    const f = entries[k]!.fields;
    assert.deepEqual(f.map((q) => q.index), [k, SCALE_SIZE_FIELD + k]);
    near(Number(f[1]!.value), want);
    assert.equal(f[1]!.unit, "mm");
  }
});

test("[in_2705] the orb marks the point that stays still: it starts at the middle, a click selects it and a corner clicked puts it there; the scale then leaves that corner where it is, and the step keeps the point", () => {
  let st = scaling();
  assert.deepEqual(ids(st), ["scale:x", "scale:y", "scale:z", "scale", "pivot"]);
  nearV(gizmoOf(st)!.centre, [20, 10, 10]);
  assert.equal(scaleAboutMiddle(scene(st.session), st.op!), true);
  st = clickAt(st, gizmoOf(st)!.centre);
  assert.equal(st.moverSphere, true, "the orb is selected");
  assert.equal(st.session.message, SCALE_POINT_WORDS.picking, "it is said what the next click does");
  assert.deepEqual(ids(st), ["piv:x", "piv:y", "piv:z", "pivot"], "the orb's own arrows move it; a scale has no rings (it works along the world's axes)");
  const corner: Vec3 = [40, 20, 20];
  st = clickAt(st, corner);
  nearV(gizmoOf(st)!.centre, corner, 1e-6);
  assert.equal(st.op!.frame, undefined, "the orb of a scale is placed, never turned");
  assert.equal(scaleAboutMiddle(scene(st.session), st.op!), false);
  assert.equal(st.moverSphere, false, "the click that places the orb ends the picking (`in_3499`)");
  st = clickAt(st, gizmoOf(st)!.centre); // the orb clicked picks again
  assert.equal(st.moverSphere, true);
  st = clickAt(st, gizmoOf(st)!.centre); // and once more: the point stays as placed
  assert.equal(st.moverSphere, false);
  nearV(gizmoOf(st)!.centre, corner, 1e-6);
  assert.deepEqual(ids(st), ["scale:x", "scale:y", "scale:z", "scale", "pivot"]);
  for (const h of gizmoOf(st)!.handles.filter((q) => q.kind !== "pane")) nearV(h.points[0]!, corner, 1e-6); // (the arrows stand at the point that stays still)
  st = typeText(st, "2");
  st = key(st, "Enter");
  const p = lastStep(st).params;
  assert.equal(lastStep(st).type, "scale");
  nearV([Number(p.px), Number(p.py), Number(p.pz)], corner, 1e-6);
  const b = bbox(st);
  nearV(b.max, corner, 1e-3); // the corner picked has not moved
  nearV(b.min, [-40, -20, -20], 1e-3);
});

test("[in_2705] the bar offers Middle and Picked point: the second begins the picking, the first lets a picked point go", () => {
  let st = scaling();
  assert.deepEqual(options(st).map((o) => [o.id, o.on]), [["scale:middle", true], ["scale:point", false]]);
  assert.ok(options(st).every((o) => !o.radio), "Tab only lands on them: neither is chosen by landing on it");
  st = reduce(st, options(st)[1]!.intent, env);
  assert.equal(st.moverSphere, true);
  assert.equal(st.session.message, SCALE_POINT_WORDS.picking);
  assert.deepEqual(options(st).map((o) => o.on), [false, true]);
  st = clickAt(st, [40, 20, 20]);
  assert.equal(st.moverSphere, false, "the click that places the point ends the picking (`in_3499`)");
  st = reduce(st, options(st)[1]!.intent, env); // pressed: picking again
  assert.equal(st.moverSphere, true);
  st = reduce(st, options(st)[1]!.intent, env); // pressed again: the point stays as placed
  assert.equal(st.moverSphere, false);
  nearV(st.op!.pivot!, [40, 20, 20], 1e-6);
  assert.deepEqual(options(st).map((o) => o.on), [false, true]);
  st = reduce(st, options(st)[0]!.intent, env);
  assert.equal(st.op!.pivot, null, "one body: the step takes the middle of its box again");
  assert.equal(st.session.message, SCALE_POINT_WORDS.toMiddle);
  nearV(gizmoOf(st)!.centre, [20, 10, 10]);
  assert.deepEqual(options(st).map((o) => o.on), [true, false]);
});

test("[in_2705] Esc while a point is being picked puts the point back where it was", () => {
  let st = scaling();
  st = clickAt(st, gizmoOf(st)!.centre);
  // (a click that places the point ends the picking, `in_3499`: while picking, the point is moved by its number)
  st = reduce(st, { type: "entry", field: ORB_FIELD, text: "40" }, env);
  near(st.op!.pivot![0], 40, 1e-6);
  assert.equal(st.moverSphere, true, "still picking");
  st = reduce(st, { type: "escape" }, env);
  assert.equal(st.moverSphere, false);
  assert.equal(st.op?.kind, "scale", "the scale is still open");
  assert.equal(st.op!.pivot, null);
});

test("[in_2705] a face clicked for the point gives the middle of the face, not the spot of the click", () => {
  let st = scaling();
  const sc = scene(st.session);
  const top = Object.values(sc.parts).find((p) => p.kind === "plane" && p.origin === "body" && Math.abs(normalOfPlane(p)[2]! - 1) < 1e-6)!;
  const mid = faceMiddle(sc, top.ref)!;
  st = clickAt(st, gizmoOf(st)!.centre);
  // a spot on the top face, away from its middle and its edges, and the one furthest on the screen from the orb's own arrows (a click on one of those is the arrow's)
  const marks = gizmoOf(st)!.handles.flatMap((h) => (h.points.length === 2 ? [0, 0.25, 0.5, 0.75, 1].map((t) => add(h.points[0]!, scale(sub(h.points[1]!, h.points[0]!), t))) : h.points)).map((q) => px(st, q));
  const clear = (q: Vec3): number => Math.min(...marks.map((m) => Math.hypot(m[0] - px(st, q)[0], m[1] - px(st, q)[1])));
  const spots: Vec3[] = [];
  for (let x = 6; x <= 34; x += 4) for (let y = 5; y <= 15; y += 2) if (Math.hypot(x - mid[0], y - mid[1]) > 4) spots.push([x, y, 20]);
  const spot = spots.reduce((b, q) => (clear(q) > clear(b) ? q : b));
  st = clickAt(st, spot);
  assert.equal(st.moverSphere, false, "the click placed the point, and the picking ended (`in_3499`)");
  nearV(st.op!.pivot!, mid, 1e-6);
});

test("[in_2705] a scale about a point, made as a step: the point is on the step, a scale opened again has it, and a step with no point is about the middle as before", () => {
  const st = scaling();
  const s0 = st.session;
  const op: Op = { ...st.op!, pivot: [0, 0, 0], value: 2 };
  const made = run(s0, opCommand(scene(s0), op)!);
  assert.deepEqual(made.outcome.errors, {});
  const step = scene(made).steps.at(-1)!;
  nearV([Number(step.params.px), Number(step.params.py), Number(step.params.pz)], [0, 0, 0]);
  nearV(made.outcome.kernel!.bbox!.min, [0, 0, 0], 1e-3);
  nearV(made.outcome.kernel!.bbox!.max, [80, 40, 40], 1e-3);
  const again = reopenMotion(made, step.id, homeCamera())!;
  nearV(again.pivot!, [0, 0, 0]);
  near(again.value!, 2);
  nearV(again.size0!, [40, 20, 20]); // (the lengths before the step: the size box of the scale opened again reads 80)
  near(sizeAtFactor(again, 0, again.value)!, 80);
  // a step as an older file has it: no point, so the kernel takes the middle of the body's box
  const old = run(s0, { type: "addStep", step: { id: nextId(scene(s0), "s"), type: "scale", parts: [BODY_OBJECT as never], params: { axis: 0, value: 2 } } });
  assert.deepEqual(old.outcome.errors, {});
  nearV(old.outcome.kernel!.bbox!.min, [-20, -10, -10], 1e-3);
  nearV(old.outcome.kernel!.bbox!.max, [60, 30, 30], 1e-3);
  // and the operation as it begins, with nothing picked, is the same scale about the middle
  const mid = run(s0, opCommand(scene(s0), { ...st.op!, value: 2 })!);
  nearV(mid.outcome.kernel!.bbox!.min, [-20, -10, -10], 1e-3);
  assert.equal(aboutMiddle(scene(s0), op).pivot, null);
});

test("[in_2705] a stretch along one axis is about the picked point too", () => {
  const st = scaling();
  const s0 = st.session;
  const cmd = opCommand(scene(s0), { ...st.op!, pivot: [0, 0, 0], axes: [2, 1, 1], axis: 0, value: 2 })!;
  assert.equal(cmd.type, "stretch");
  nearV((cmd as { pivot: Vec3 }).pivot, [0, 0, 0]);
  const made = run(s0, cmd);
  assert.equal(made.message, null);
  nearV(made.outcome.kernel!.bbox!.min, [0, 0, 0], 1e-3);
  nearV(made.outcome.kernel!.bbox!.max, [80, 20, 20], 1e-3);
});

test("[in_2705] the all-together arrow pulled from a picked corner scales about that corner", () => {
  let st = scaling();
  st = { ...st, op: { ...st.op!, pivot: [0, 0, 0] } };
  const [c, tip] = gizmoOf(st)!.handles.find((h) => h.id === "scale")!.points;
  nearV(c!, [0, 0, 0]);
  const [x0, y0] = px(st, tip!), [x1, y1] = px(st, add(c!, scale(sub(tip!, c!), 2)));
  for (let k = 1; k <= 6; k++) { const x = x0 + ((x1 - x0) * k) / 6, y = y0 + ((y1 - y0) * k) / 6; st = reduce(st, { type: "orbit", dx: k === 1 ? x - x0 : (x1 - x0) / 6, dy: k === 1 ? y - y0 : (y1 - y0) / 6, x, y }, env); }
  st = reduce(st, { type: "dragEnd" }, env);
  near(Number(lastStep(st).params.value), 2, 0.05);
  nearV(bbox(st).min, [0, 0, 0], 1e-3);
});

/** The all-together arrow pulled until the body is about `times` as big, and let go: the step is made and Scale stays open. */
function pulled(st0: AppState, times: number): AppState {
  let st = st0;
  const [c, tip] = gizmoOf(st)!.handles.find((h) => h.id === "scale")!.points;
  const [x0, y0] = px(st, tip!), [x1, y1] = px(st, add(c!, scale(sub(tip!, c!), times)));
  for (let k = 1; k <= 6; k++) { const x = x0 + ((x1 - x0) * k) / 6, y = y0 + ((y1 - y0) * k) / 6; st = reduce(st, { type: "orbit", dx: k === 1 ? x - x0 : (x1 - x0) / 6, dy: k === 1 ? y - y0 : (y1 - y0) / 6, x, y }, env); }
  return reduce(st, { type: "dragEnd" }, env);
}

test("[in_2705] after the arrow was pulled and Scale stays open, the size box reads the length the body has now, and a length typed next is the length it gets (not that length times the pull)", () => {
  let st = pulled({ ...scaling(), op: { ...scaling().op!, pivot: [0, 0, 0] } }, 2);
  assert.ok(st.op, "Scale is still open");
  const long = bbox(st).max[0]! - bbox(st).min[0]!; // (about 80: the pull is by hand, so the length is read, not assumed)
  near(long, 80, 2.5);
  near(st.op!.size0![0]!, long); // the lengths were measured again when the pull made its step
  assert.equal(st.op!.value, null);
  let e = entryOf(scene(st.session), null, st.op)!;
  near(Number(e.fields[1]!.value), long, 0.01); // the size box: what the body is now, not the 40 it began with
  assert.equal(e.fields[0]!.value, "1", "the factor starts again at 1 for the next step");
  // the same length typed: nothing more than a factor of 1 (it gave 2 again before, and a 160 mm body)
  st = reduce(st, { type: "entry", field: SCALE_ONE_SIZE_FIELD, text: "80" }, env);
  near(valueOf(st.op!)!, 80 / long, 1e-6);
  st = key(st, "Enter");
  near(bbox(st).max[0]! - bbox(st).min[0]!, 80, 1e-3);
  nearV(bbox(st).min, [0, 0, 0], 1e-3); // (the picked corner is still the point that stays still)
});

test("[in_2705] the lengths measured again after a step: a size typed before the pull is let go, a stretch along axes and a scale with no lengths are left as they are", () => {
  const st = scaling();
  const made = run(st.session, opCommand(scene(st.session), { ...st.op!, value: 2 })!);
  const after = sizesAfterStep(scene(made), { ...withSizeTyped(st.op!, "80"), value: null });
  nearV(after.size0!, [80, 40, 40]);
  assert.equal(after.sizeTyped, undefined);
  assert.equal(after.sizeField, undefined, "the keys type the factor again");
  assert.equal(sizeTypedNow(after), false);
  near(sizeAtFactor(after, 0, 1)!, 80);
  near(factorForSize(after, 0, 80)!, 1);
  const axes: Op = { ...st.op!, axes: [2, 1, 1], axis: 0, value: 2 };
  assert.equal(sizesAfterStep(scene(made), axes), axes, "factors along axes are totals from the lengths as begun");
  const { size0: _s, ...bare } = st.op!;
  assert.equal(sizesAfterStep(scene(made), bare as Op), bare);
});

test("[in_2705] while a scale's point is picked the bar speaks of the scale, not of orienting a mover", () => {
  let st = scaling();
  st = clickAt(st, gizmoOf(st)!.centre);
  assert.equal(st.moverSphere, true);
  const bar = frameOf(st, { w: 800, h: 600 }).confirm!;
  assert.deepEqual(bar, { kind: "scale", label: SCALE_POINT_WORDS.pickingLabel, text: SCALE_POINT_WORDS.pickingText });
  assert.ok(!/mover|orient/i.test(`${bar.label} ${bar.text}`));
});
