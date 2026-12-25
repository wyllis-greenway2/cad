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
import { onFace } from "./onface.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 };

test("a circle drawn on the open sketch's plane behind a block is picked before the block, in a straight view and in a turned one (`in_2146`, `in_2152`)", () => {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), XY, [5, 0, 0], [25, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: r.lines, params: { depth: 10 } } });
  const face = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && Math.abs(p.at[1]) < 1e-6 && Math.abs(p.u[1]) + Math.abs(p.v[1]) < 1e-6 && Math.abs(p.at[2]) < 1e-6 && Math.abs(p.u[0]) + Math.abs(p.v[0]) > 0.9)!;
  const on = onFace(s, face.ref);
  s = run(on.s, drawCircle(scene(on.s), on.plane, [15, 0, 5], 3).command);
  let st = createState(s);
  st = { ...st, session: { ...st.session, click: { ...st.session.click, selection: [face.ref] as never } } };
  st = reduce(st, { type: "begin", name: "circle" }, env);
  st = advance({ ...st, anim: st.anim ? { ...st.anim, t0: -1e6 } : null }, 1e6);
  assert.ok(st.sketchOn, "a sketch is open");
  for (const [dx, dy] of [[0, 0], [300, 0], [-300, 100], [700, 100]] as const) { // (the view turned: it was only picked in the straight view, `sideOf` being 0 elsewhere)
    const q = dx || dy ? advance({ ...reduce(st, { type: "orbit", x: 400, y: 300, dx, dy }, env), anim: null }, 1e6) : st;
    const pj = projector(q.cam, 800, 600);
    const [x, y] = pj.project([15, 0, 8.1]); // the circle's rim, on the plane
    const top = candidatesAt(scene(q.session), pj.view(x, y) as never, pickOpts(q) as never)[0];
    assert.equal(top?.kind, "circle", `turned by ${dx},${dy}: the circle, not the block`);
    assert.ok(frameOf(q, { w: 800, h: 600 }).sketchPlane, "and it is shown through the body");
  }
});

test("Normal to (the sketch bar's button and the View ring's entry, one action) turns the view square to the sketch plane once, and leaves it free after (`in_2147`, `in_2183`)", () => {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), XY, [5, 0, 0], [25, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  let st = createState(s);
  st = reduce(st, { type: "look", plane: "Z" }, env);
  st = advance({ ...st, anim: st.anim ? { ...st.anim, t0: -1e6 } : null }, 1e6);
  // (a tool armed with nothing selected opens no sketch: the sketch begins at its first click, or, as here, by the pencil on a selected plane. This test armed the tool alone and never passed, `in_2740`)
  st = reduce({ ...st, session: { ...st.session, click: { ...st.session.click, selection: [XY] as never } } }, { type: "runAction", id: "sketch:open" }, env);
  st = advance({ ...st, anim: st.anim ? { ...st.anim, t0: -1e6 } : null }, 1e6);
  st = reduce({ ...st, session: { ...st.session, click: { ...st.session.click, selection: [] } } }, { type: "begin", name: "rect" }, env); // (nothing selected: Normal to is of the plane being sketched on)
  assert.ok(st.sketchOn, "a sketch is open");
  assert.equal(st.sketchOn.ref, XY, "on the plane the pencil took");
  const turned = reduce(st, { type: "orbit", x: 400, y: 300, dx: 120, dy: 60 }, env);
  const free = advance({ ...turned, anim: null }, 1e6);
  assert.equal(free.cam.straight, false, "the view was turned away by hand");
  const back = reduce(free, { type: "runAction", id: "normalTo" }, env);
  assert.ok(back.anim, "the view turns to the plane");
  assert.ok(back.sketchOn, "the sketch stays open");
  const square = advance({ ...back, anim: { ...back.anim!, t0: -1e6 } }, 1e6);
  assert.equal(square.cam.straight, true, "square to the sketch plane");
  // (the lock-to-view option is gone, `in_2183`: after the turn the view is turned by hand as before)
  const again = advance({ ...reduce(square, { type: "orbit", x: 400, y: 300, dx: 120, dy: 60 }, env), anim: null }, 1e6);
  assert.notEqual(JSON.stringify(again.cam), JSON.stringify(square.cam), "and it is free after: a drag turns it away again");
  const fresh = createState(s);
  const none = reduce({ ...fresh, session: { ...fresh.session, click: { ...fresh.session.click, selection: [] } } }, { type: "runAction", id: "normalTo" }, env);
  assert.equal(none.anim, null, "with no sketch open and nothing selected it does not turn");
  assert.match(none.session.message ?? "", /select a plane or a face first/, "it says what to select");
});

test("[in_2151] the bar names a chosen sketch and offers Edit sketch, also while another is open; a new sketch on a plane that has one offers the old one", () => {
  let s = createSession(kernel);
  const a = drawCircle(scene(s), XY, [0, 0, 0], 5);
  s = run(s, a.command);
  let st = createState(s);
  st = reduce(st, { type: "look", plane: "Z" }, env);
  st = advance({ ...st, anim: st.anim ? { ...st.anim, t0: -1e6 } : null }, 1e6);
  // (the pencil on the selected plane begins sketch mode; a tool armed with nothing selected would not. And the circle's sketch is left first, as Exit sketch leaves it: a session built by `run` alone
  // still has it as the sketch being drawn, and the pencil would go on in it, not begin a new one. The test did neither and never passed, `in_2740`)
  const pencil = (t: typeof st) => advance(((u) => ({ ...u, anim: u.anim ? { ...u.anim, t0: -1e6 } : null }))(reduce({ ...t, session: { ...t.session, click: { ...t.session.click, selection: [XY] as never } } }, { type: "runAction", id: "sketch:open" }, env)), 1e6);
  st = pencil(st);
  assert.equal(frameOf(st, { w: 800, h: 600 }).sketchFocus, st.session.sketchNow?.id, "the circle's sketch is the one open");
  assert.ok(st.session.sketchNow?.id);
  st = reduce(st, { type: "exitSketch" }, env);
  st = advance({ ...st, anim: st.anim ? { ...st.anim, t0: -1e6 } : null }, 1e6);
  assert.ok(!st.sketchOn && !st.session.sketchNow, "Exit sketch ends it");
  st = pencil(st);
  st = reduce(st, { type: "begin", name: "rect" }, env); // sketch mode on the plane, a tool armed, nothing drawn
  assert.ok(st.sketchOn);
  assert.ok(st.tool, "the tool is armed");
  const note = frameOf(st, { w: 800, h: 600 }).notices.find((n) => n.action?.label.startsWith("Edit "));
  assert.ok(note, "the old sketch on this plane is offered");
  assert.equal(frameOf(st, { w: 800, h: 600 }).sketchFocus, null, "the new sketch is the focus: the old one is faded");
});
