// A sketch drawn while History is gone back gets an id no later sketch has (`inSketch`, `interaction/session.ts`). Written to be run in a testing session (`in_1773`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { worldRef } from "../src/shared/ref.ts";
import { drawRectangle } from "../src/operation/build.ts";

await kernel.init();

const draw = (s: Session, x: number): { s: Session; id: string } => {
  const a = drawRectangle(scene(s), worldRef("XY"), [x, 0, 0], [x + 10, 10, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, a.command);
  return { s, id: (scene(s).parts[a.lines[0]!] as { sketch: string }).sketch };
};

test("a sketch drawn at an earlier step does not take a later sketch's id", () => {
  const env = { w: 800, h: 600, now: 0 };
  const extrude = (s: Session, x: number, id: string) => {
    const a = drawRectangle(scene(s), worldRef("XY"), [x, 0, 0], [x + 10, 10, 0], [1, 0, 0], [0, 1, 0]);
    s = run(s, a.command);
    return { s: run(s, { type: "addStep", step: { id, type: "extrude", parts: a.lines, params: { depth: 5 } } } as never), sketch: (scene(s).parts[a.lines[0]!] as { sketch: string }).sketch };
  };
  const first = extrude(createSession(kernel), 0, "s_100");
  const second = extrude(first.s, 20, "s_101");
  const third = extrude(second.s, 30, "s_102");
  let st = reduce(createState(third.s), { type: "stepGo", id: "s_100" }, env);
  const early = draw({ ...st.session, sketchNow: null }, 40);
  assert.notEqual(early.id, first.sketch);
  assert.notEqual(early.id, second.sketch);
  assert.notEqual(early.id, third.sketch);
});
