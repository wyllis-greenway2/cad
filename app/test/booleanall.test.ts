// The booleans take any number of bodies (`in_1337`): every one of them opens the tool, where the bodies are chosen.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { homeCamera, lookStraight, projector } from "../src/interaction/camera.ts";
import type { Vec3 } from "../src/math/vec.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 900, h: 700, now: 0 };
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body") as unknown as { ref: string; volume: number }[];
/** two blocks 20 x 20 x 10 apart (x 0-20 and 30-50) and a bar 30 x 10 x 6 across the gap (x 10-40), each a body of its own */
function three(): Session {
  let s = createSession(kernel);
  const add = (id: string, x0: number, x1: number, y0: number, y1: number, depth: number) => {
    const r = drawRectangle(scene(s), XY, [x0, y0, 0], [x1, y1, 0], [1, 0, 0], [0, 1, 0]);
    s = run(s, r.command);
    s = run(s, { type: "addStep", step: { id, type: "extrude", parts: r.lines, params: { depth, mode: "new" } } } as never);
  };
  add("s_100", 0, 20, 0, 20, 10); add("s_101", 30, 50, 0, 20, 10); add("s_102", 10, 40, 5, 15, 6);
  return s;
}
const start = (s: Session): AppState => ({ ...createState(s), cam: { ...lookStraight(homeCamera(), [0, 0, 1], [1, 0, 0]), target: [25, 10, 0], distance: 140 } });
const click = (st: AppState, p: Vec3) => { const [x, y] = projector(st.cam, env.w, env.h).project(p); return reduce(st, { type: "click", x, y, count: 1, shift: false }, env); };

test("Add asks: it opens with nothing taken, the bodies clicked are joined by Enter and the rest are left alone", () => {
  let st = reduce(start(three()), { type: "runAction", id: "combine:add" }, env);
  assert.deepEqual([st.cut?.preset, st.cut?.bodies.length, bodies(st.session).length], ["add", 0, 3], "nothing is made yet");
  st = click(click(st, [5, 10, 10]), [25, 10, 6]);
  st = reduce(st, { type: "typed", key: "Enter", shift: false }, env);
  assert.equal(st.cut, null);
  assert.equal(bodies(st.session).length, 2, "the block and the bar are one body; the other block is still its own");
  assert.deepEqual(st.session.outcome.errors, {});
});

test("Subtract takes the bodies clicked; with the bar marked − and both blocks +, it cuts both at once", () => {
  const s = three();
  let st = reduce(start(s), { type: "runAction", id: "combine:subtract" }, env);
  assert.equal(st.cut?.preset, "subtract");
  st = click(st, [5, 10, 10]);
  st = click(st, [45, 10, 10]);
  st = click(st, [25, 10, 6]);
  st = reduce(st, { type: "cut", act: "toggle", mask: 2 }, env); // (the first block adds already, the second and the bar were taken marked −: the second is turned to +)
  assert.deepEqual(st.cut?.minus, ["b/x_s_102/o"], "the second block adds now, the bar cuts");
  st = reduce(st, { type: "cut", act: "toggle", mask: 4 }, env);
  st = reduce(st, { type: "cut", act: "toggle", mask: 4 }, env);
  assert.deepEqual(st.cut?.minus, ["b/x_s_102/o"], "turned twice, the bar cuts still");
  st = reduce(st, { type: "typed", key: "Enter", shift: false }, env);
  assert.equal(st.cut, null);
  assert.deepEqual(st.session.outcome.errors, {});
  const inOneBlock = 10 * 10 * 6; // (the bar's part inside each block)
  const after = bodies(st.session);
  assert.equal(after.length, 2, "the two blocks, each cut; the bar is used up");
  assert.ok(after.every((b) => Math.abs(b.volume - (4000 - inOneBlock)) < 1), `${after.map((b) => b.volume)}`);
});
