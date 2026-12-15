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
  assert.equal(n.action?.label, "Unlink", "(a body with no flag is linked)");
  st = reduce(st, { type: "runAction", id: n.also!.intent && "id" in n.also!.intent ? (n.also!.intent as { id: string }).id : "" }, env);
  assert.ok(scene(st.session).hiddenBodies?.includes(body.ref), "the body is hidden");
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
