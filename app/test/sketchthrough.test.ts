// A sketch that is open is seen through the bodies and picked before them (`in_2146`): the bodies stay solid whether a tool is armed or not, and what is drawn on the sketch plane behind a body can be pointed at.
// Written to be run in a testing session; not run when written.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce, advance } from "../src/interaction/controller.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { projector } from "../src/interaction/camera.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";
import { candidatesAt } from "../src/interaction/picking.ts";
import { pickOpts } from "../src/interaction/control/state.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 };

test("a circle drawn on the sketch plane behind a block is picked before the block, with or without a tool, and the block stays solid (`in_2146`)", () => {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), XY, [5, 0, 0], [25, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: r.lines, params: { depth: 10 } } });
  const c = drawCircle(scene(s), worldRef("YZ"), [0, 10, 5], 3);
  s = run(s, c.command);
  let st = createState(s);
  st = reduce(st, { type: "look", plane: "X" }, env); // the YZ plane looked at straight, from +X: the block is between the camera and it
  st = advance({ ...st, anim: st.anim ? { ...st.anim, t0: -1e6 } : null }, 1e6);
  st = reduce(st, { type: "begin", name: "rect" }, env); // sketch mode begins on the plane
  assert.ok(st.sketchOn, "a sketch is open");
  const [x, y] = projector(st.cam, 800, 600).project([0, 10, 8]); // the circle's rim, behind the block
  const asked = (t: typeof st) => candidatesAt(scene(t.session), { ...projector(t.cam, 800, 600), x, y } as never, pickOpts(t) as never).map((q) => q.kind);
  assert.ok(asked(st).length > 0);
  assert.notEqual(asked(st)[0], "plane", "not the block's face");
  const noTool = reduce(st, { type: "escape" }, env); // the tool put away; the sketch stays
  assert.ok(noTool.sketchOn && !noTool.tool);
  assert.notEqual(asked(noTool)[0], "plane", "with no tool the same");
  assert.equal(frameOf(noTool, { w: 800, h: 600 }).fadeBody, false, "the block is solid");
  assert.equal(frameOf(noTool, { w: 800, h: 600 }).sketching, true);
});
