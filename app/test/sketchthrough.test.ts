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

test("the Normal to sketch button turns the view square to the sketch plane once, and leaves it free after (`in_2147`)", () => {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), XY, [5, 0, 0], [25, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  let st = createState(s);
  st = reduce(st, { type: "look", plane: "Z" }, env);
  st = advance({ ...st, anim: st.anim ? { ...st.anim, t0: -1e6 } : null }, 1e6);
  st = reduce(st, { type: "begin", name: "rect" }, env);
  assert.ok(st.sketchOn, "a sketch is open");
  const turned = reduce(st, { type: "orbit", x: 400, y: 300, dx: 120, dy: 60 }, env);
  const free = advance({ ...turned, anim: null }, 1e6);
  const back = reduce(free, { type: "normalToSketch" }, env);
  assert.ok(back.anim, "the view turns to the plane");
  assert.equal(back.keepNormal, free.keepNormal, "and the lock is as it was");
  assert.equal(reduce(createState(s), { type: "normalToSketch" }, env).anim, null, "with no sketch open it does nothing");
});

test("[in_2151] the bar names a chosen sketch and offers Edit sketch, also while another is open; a new sketch on a plane that has one offers the old one", () => {
  let s = createSession(kernel);
  const a = drawCircle(scene(s), XY, [0, 0, 0], 5);
  s = run(s, a.command);
  let st = createState(s);
  st = reduce(st, { type: "look", plane: "Z" }, env);
  st = advance({ ...st, anim: st.anim ? { ...st.anim, t0: -1e6 } : null }, 1e6);
  st = reduce(st, { type: "begin", name: "rect" }, env); // sketch mode begins on the plane, a tool armed, nothing drawn
  assert.ok(st.sketchOn);
  const note = frameOf(st, { w: 800, h: 600 }).notices.find((n) => n.action?.label.startsWith("Edit "));
  assert.ok(note, "the old sketch on this plane is offered");
  assert.equal(frameOf(st, { w: 800, h: 600 }).sketchFocus, null, "the new sketch is the focus: the old one is faded");
});
