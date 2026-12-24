// The cross section plane follows its drag live (`in_680`): the picture of the plane is where the drag has taken it, not where it was at the press.
// Since `in_2179` the plane is moved by the ordinary move operation (target "sheet"): while its arrow is dragged, or a number is typed for it, the open operation says how far (`in_2186`), and the plane's part is not changed until the step is made.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { frameOf } from "../src/interaction/frame.ts";
import type { AppState } from "../src/interaction/controller.ts";
import type { Vec3 } from "../src/math/vec.ts";
import { homeCamera, projector } from "../src/interaction/camera.ts";
import { gizmoOf } from "../src/interaction/control/handles.ts";
import { sectionNow } from "../src/interaction/control/section.ts";

await kernel.init();
const env = { w: 800, h: 600, now: 0 } as never;

const frame = (st: AppState) => frameOf(st, { w: 800, h: 600 });
function cut(): AppState {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), worldRef("XY"), [0, 0, 0], [20, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 20 } } } as never);
  return reduce({ ...createState(s), cam: homeCamera() }, { type: "runAction", id: "view:section" }, env);
}
const quad = (st: AppState, ref: string): Vec3[] => frame(st).sectionPlanes.find((q) => q.ref === ref)!.corners;
const placeOf = (st: AppState, ref: string) => JSON.stringify(scene(st.session).parts[ref]);

test("while the plane is dragged by its arrow its quad and the clip are at the dragged place, before the drag ends (`in_680`, `in_2179`)", () => {
  const st = cut();
  const sec = sectionNow(st)!;
  const k = sec.n.findIndex((v) => Math.abs(v) > 0.5);
  const [, tip] = gizmoOf(st)!.handles.find((h) => h.id === `move:${"xyz"[k]}`)!.points; // (the arrow along the plane's normal)
  const to = tip!.map((v, i) => (i === k ? v + 8 : v)) as unknown as Vec3;
  const pr = projector(st.cam, 800, 600);
  const [x0, y0] = pr.project(tip!);
  const [x1, y1] = pr.project(to);
  let live = st;
  let [lx, ly] = [x0, y0];
  for (let n = 1; n <= 6; n++) { // (the arrow taken and pulled, and not let go: no `dragEnd`)
    const x = x0 + ((x1 - x0) * n) / 6;
    const y = y0 + ((y1 - y0) * n) / 6;
    live = reduce(live, { type: "orbit", dx: x - lx, dy: y - ly, x, y }, env);
    [lx, ly] = [x, y];
  }
  assert.ok(live.drag, "the arrow is still held");
  const by = sectionNow(live)!.centre[k]! - sec.centre[k]!;
  assert.ok(Math.abs(by) > 3, `the drag has taken the plane along its normal: ${by}`);
  const [was, now] = [quad(st, sec.ref), quad(live, sec.ref)];
  for (let c = 0; c < 4; c++) assert.ok(Math.abs(now[c]![k]! - was[c]![k]! - by) < 1e-6, "the picture of the plane moved with the drag");
  assert.ok(Math.abs(frame(live).sections[0]!.at[k]! - frame(st).sections[0]!.at[k]! - by) < 1e-6, "and the clip with it");
});

test("a number typed for the plane's arrow is shown the same way while the operation is open: the quad and the clip are at the typed place, the plane's part not yet changed (`in_680`, `in_2186`)", () => {
  const st = cut(); // (a 20 mm cube: the plane goes through its middle, 10 along each axis)
  const sec = sectionNow(st)!;
  const k = sec.n.findIndex((v) => Math.abs(v) > 0.5);
  const live = reduce({ ...st, handleSel: `move:${"xyz"[k]}` }, { type: "entry", field: k, text: "17" }, env); // (where it stands along that axis)
  assert.ok(live.op && live.op.kind === "move" && live.op.target === "sheet", "the move of the plane is open");
  assert.equal(placeOf(live, sec.ref), placeOf(st, sec.ref), "no step was made yet: the place is the open operation's");
  assert.ok(Math.abs(sectionNow(live)!.centre[k]! - 17) < 1e-6);
  const [was, now] = [quad(st, sec.ref), quad(live, sec.ref)];
  for (let c = 0; c < 4; c++) assert.ok(Math.abs(now[c]![k]! - was[c]![k]! - 7) < 1e-6, "the picture of the plane is at the typed place");
  assert.ok(Math.abs(frame(live).sections[0]!.at[k]! - frame(st).sections[0]!.at[k]! - 7) < 1e-6, "and the clip with it");
});
