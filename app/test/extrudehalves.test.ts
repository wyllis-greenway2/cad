// An extrusion's arrow is two halves (`in_3240`): pulling one extrudes its way; with Shift both are chosen and the figure goes the same distance each way; Shift on one of the two lets it go (`chooseHalf`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Vec3 } from "../src/math/vec.ts";
import { add } from "../src/math/vec.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { gizmoOf } from "../src/interaction/control/handles.ts";
import { projector, homeCamera } from "../src/interaction/camera.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { loopFaceRef } from "../src/operation/loops.ts";

await kernel.init();
const env = { w: 800, h: 600, now: 0 };
type Half = "pull" | "pull:in";

/** A 20 x 20 figure on XY, selected, so its arrow shows. The world's axes and panes are put away so no pane lies under the arrow. */
function figure(): AppState {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), worldRef("XY"), [0, 0, 0], [20, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  return { ...createState({ ...s, click: { ...s.click, selection: [loopFaceRef(r.lines)] as never } }), cam: homeCamera(), worldHidden: true };
}
const px = (st: AppState, p: Vec3) => projector(st.cam, env.w, env.h).project(p);
const tip = (st: AppState, id: Half): Vec3 => gizmoOf(st)!.handles.find((h) => h.id === id)!.points[1]!;
function click(st: AppState, id: Half, shift = false): AppState {
  const [x, y] = px(st, tip(st, id));
  return reduce(st, { type: "click", x, y, count: 1, shift }, env);
}
/** The tip of a half taken and moved `dz` up (below nothing: down), then let go. */
function pull(st: AppState, id: Half, dz: number): AppState {
  const from = tip(st, id);
  const [x0, y0] = px(st, from);
  const [x1, y1] = px(st, add(from, [0, 0, dz]));
  let [lx, ly] = [x0, y0];
  for (let k = 1; k <= 4; k++) {
    const x = x0 + ((x1 - x0) * k) / 4, y = y0 + ((y1 - y0) * k) / 4;
    st = reduce(st, { type: "orbit", dx: x - lx, dy: y - ly, x, y }, env);
    [lx, ly] = [x, y];
  }
  return reduce(st, { type: "dragEnd" }, env);
}
const chosen = (st: AppState) => ({ half: st.handleSel, both: !!st.op?.twoWay });
/** The one extrude step and the height the body reaches from and to. */
function made(st: AppState, depth: number, both: boolean, z: [number, number]) {
  const steps = scene(st.session).steps;
  assert.equal(steps.length, 1, st.session.message ?? "one step");
  assert.equal(steps[0]!.type, "extrude");
  assert.ok(Math.abs(Number(steps[0]!.params.depth) - depth) < 0.11, `depth ${steps[0]!.params.depth}, wanted ${depth}`);
  assert.equal(Number(steps[0]!.params.both ?? 0), both ? 1 : 0);
  const b = st.session.outcome.kernel!.bbox!;
  assert.ok(Math.abs(b.min[2]! - z[0]) < 0.11 && Math.abs(b.max[2]! - z[1]) < 0.11, `from ${b.min[2]} to ${b.max[2]}`);
}

test("in_3240: a click chooses one half, Shift on the other chooses both, Shift on one of them lets it go", () => {
  let st = figure();
  assert.deepEqual(gizmoOf(st)!.handles.map((h) => h.id).sort(), ["pull", "pull:in"]);
  st = click(st, "pull");
  assert.deepEqual(chosen(st), { half: "pull", both: false });
  st = click(st, "pull:in", true);
  assert.deepEqual(chosen(st), { half: null, both: true });
  st = click(st, "pull:in", true); // (let go: the other stays)
  assert.deepEqual(chosen(st), { half: "pull", both: false });
  st = click(st, "pull", true); // (Shift on the only one chosen lets it go too)
  assert.deepEqual(chosen(st), { half: null, both: false });
  st = click(st, "pull:in");
  assert.deepEqual(chosen(st), { half: "pull:in", both: false });
  st = click(st, "pull"); // (without Shift: that half alone)
  assert.deepEqual(chosen(st), { half: "pull", both: false });
  st = click(click(st, "pull:in", true), "pull:in"); // (and so from both)
  assert.deepEqual(chosen(st), { half: "pull:in", both: false });
  assert.equal(scene(st.session).steps.length, 0, "choosing makes nothing");
});

test("in_3240: a number typed with both chosen goes that far each way", () => {
  let st = click(click(figure(), "pull"), "pull:in", true);
  st = reduce(st, { type: "typed", key: "7", shift: false }, env);
  st = reduce(st, { type: "typed", key: "Enter", shift: false }, env);
  made(st, 7, true, [-7, 7]);
});

test("in_3240: with both chosen, pulling either half outwards sets the depth each way", () => {
  const st = pull(click(click(figure(), "pull"), "pull:in", true), "pull:in", -6);
  made(st, 6, true, [-6, 6]);
});

test("in_3240: the inward half extrudes into the plane; Shift on the other makes the made step go both ways, and letting it go takes it back", () => {
  let st = pull(figure(), "pull:in", -6);
  made(st, -6, false, [-6, 0]);
  st = click(st, "pull", true);
  made(st, 6, true, [-6, 6]);
  st = click(st, "pull", true);
  assert.deepEqual(chosen(st), { half: "pull:in", both: false });
  made(st, -6, false, [-6, 0]);
});
