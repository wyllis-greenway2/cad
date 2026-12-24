// The Hide button of the bottom line for selected bodies and sketches, and the X Y Z buttons that always turn the view (`in_2879`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { homeCamera } from "../src/interaction/camera.ts";
import { drawCircle } from "../src/operation/build.ts";
import { isBodyHidden } from "../src/operation/commands.ts";

await kernel.init();
const env = { w: 800, h: 600, now: 0 };
function withBody() {
  let s = createSession(kernel);
  const c = drawCircle(scene(s), worldRef("XY"), [0, 0, 0], 5); s = run(s, c.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: [c.circle], params: { depth: 10 } } } as never);
  return { s, circle: c.circle };
}
const status = (st: ReturnType<typeof createState>) => frameOf(st, { w: 800, h: 600 }).notices.find((n) => n.kind === "status");

test("a selected body has a Hide button in the bottom line, beside the Link button", () => {
  const { s } = withBody();
  const body = Object.values(scene(s).parts).find((p) => p.kind === "body")!;
  let st = { ...createState(s), cam: homeCamera() };
  st = reduce(st, { type: "panelRow", id: body.ref, act: "select" }, env);
  const n = status(st)!;
  assert.equal(n.also?.label, "Hide");
  assert.equal(n.action?.label, "Unlink from sketch", "(a body with no flag is linked)");
  st = reduce(st, { type: "runAction", id: n.also!.intent && "id" in n.also!.intent ? (n.also!.intent as { id: string }).id : "" }, env);
  assert.ok(isBodyHidden(scene(st.session), body.ref), "the body is hidden"); // (kept under the body's own name, not the lone body's ref)
});

test("a sketch that is selected has a Hide button beside Edit", () => {
  const { s, circle } = withBody();
  let st = { ...createState(s), cam: homeCamera() };
  st = reduce(st, { type: "panelRow", id: circle, act: "select" }, env);
  const n = status(st);
  assert.ok(n?.also?.label === "Hide" || n?.action?.label === "Hide", JSON.stringify(n));
});

test("the X Y Z buttons turn the view while a Move is open (the keys still choose its axis)", () => {
  const { s } = withBody();
  const body = Object.values(scene(s).parts).find((p) => p.kind === "body")!;
  let st = { ...createState(s), cam: homeCamera() };
  st = reduce(st, { type: "panelRow", id: body.ref, act: "select" }, env);
  st = reduce(st, { type: "begin", name: "move" }, env);
  assert.ok(st.op, "a move is open");
  const keyed = reduce(st, { type: "look", plane: "Z" }, env);
  assert.equal(keyed.op!.axis, 2, "the key chooses the axis");
  const button = reduce(st, { type: "look", plane: "Z", view: true }, env);
  assert.ok(button.op, "the move stays open");
  assert.ok(button.anim, "the view turns");
});

test("[in_2862] after an extrusion made with an operation (the selection is emptied when it ends), the bottom line says linked or not", async () => {
  const { startOp } = await import("../src/interaction/operations.ts");
  let s = createSession(kernel);
  const c = drawCircle(scene(s), worldRef("XY"), [0, 0, 0], 5); s = run(s, c.command);
  const face = Object.values(scene(s).parts).find((p) => p.kind === "face" && p.origin === "drawn")!;
  const r = startOp(scene(s), [face.ref], "extrude") as { ok: true; op: never };
  s = { ...s, click: { ...s.click, selection: [face.ref] } };
  let st = { ...createState(s), cam: homeCamera() };
  st = { ...st, op: { ...(r.op as object), value: 10 } as never };
  st = reduce(st, { type: "typed", key: "Enter", shift: false }, env);
  assert.ok(scene(st.session).steps.some((x) => x.type === "extrude"), "the body is made");
  assert.equal(st.op, null);
  const n = status(st);
  assert.ok(n?.action?.label === "Link to sketch" || n?.action?.label === "Unlink from sketch", JSON.stringify(n));
});

test("[in_2862] an extrusion pulled by its arrow (the step is made, the arrow stays up, the face stays selected) says linked or not at once, and still after Esc", async () => {
  const { startOp } = await import("../src/interaction/operations.ts");
  let s = createSession(kernel);
  const c = drawCircle(scene(s), worldRef("XY"), [0, 0, 0], 5); s = run(s, c.command);
  const face = Object.values(scene(s).parts).find((p) => p.kind === "face" && p.origin === "drawn")!;
  const r = startOp(scene(s), [face.ref], "extrude") as { ok: true; op: never };
  s = { ...s, click: { ...s.click, selection: [face.ref] } };
  let st = { ...createState(s), cam: homeCamera() };
  st = { ...st, op: { ...(r.op as object), value: 10 } as never };
  st = reduce(st, { type: "typed", key: "Enter", shift: false }, env);
  st = { ...st, session: { ...st.session, click: { ...st.session.click, selection: [face.ref] } } };
  st = reduce(st, { type: "typed", key: "Escape", shift: false }, env);
  const n = status(st);
  assert.ok(n?.action?.label === "Link to sketch" || n?.action?.label === "Unlink from sketch", JSON.stringify(n));
});
