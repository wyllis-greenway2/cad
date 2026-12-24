// A boss or a pocket sketched on the face of a turned block takes a new depth at its pencil (`in_3341`). The roadmap had a refusal here ("the shape is not on a plane"); it was not reproduced the way the app
// makes these steps (the sketch on a face is on a drawn plane of its own, `planeForDrawing`), and this keeps that way working.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene, openSession, saveText } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { faceMiddle } from "../src/operation/mates.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { homeCamera } from "../src/interaction/camera.ts";

await kernel.init();
const env = { w: 800, h: 600, now: 0 } as never;
const volume = (s: Session): number => Object.values(scene(s).parts).reduce((t, p) => t + (p.kind === "body" ? p.volume ?? 0 : 0), 0);
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} against ${b}`);

/** a 100 x 60 x 20 block turned about X with the Rotate tool, then a 6 x 6 square on the face that was its top, made 5 out (or in, `sign` -1) */
function made(angle: number, sign: 1 | -1): { s: Session; boss: string } {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), worldRef("XY"), [0, 0, 0], [100, 60, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const ex = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: ex, type: "extrude", parts: r.lines, params: { depth: 20 } } });
  const body = Object.values(scene(s).parts).find((p) => p.kind === "body")!.ref;
  const turn = startOp(scene(s), [body], "rotate");
  assert.ok(turn.ok);
  s = runOp(s, { ...turn.op, axis: 0, value: angle, typed: String(angle) })!.session;
  const top = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.stable === `x_${ex}:end`)!;
  const mid = faceMiddle(scene(s), top.ref)!;
  const on = planeForDrawing(scene(s), top.ref);
  s = run(s, on.command!);
  const pl = scene(s).parts[on.plane]!;
  assert.ok(pl.kind === "plane");
  const at = (u: number, v: number) => [0, 1, 2].map((i) => mid[i]! + u * pl.u[i]! + v * pl.v[i]!) as [number, number, number];
  const f = drawSquaredRectangle(scene(s), on.plane, at(-3, -3), at(3, 3), pl.u, pl.v);
  s = run(s, f.command);
  const boss = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: boss, type: "extrude", parts: f.lines, params: { depth: sign * 5 } } });
  return { s, boss };
}

for (const angle of [90, -90, 180, 30]) {
  for (const sign of [1, -1] as const) {
    test(`[in_3341] the pencil deepens a ${sign > 0 ? "boss" : "pocket"} on a block turned ${angle} degrees, and it opens again`, () => {
      const m = made(angle, sign);
      near(volume(m.s), 120000 + sign * 36 * 5);
      let st = reduce({ ...createState(m.s), cam: homeCamera(), panel: "history" }, { type: "stepEdit", id: m.boss }, env);
      for (const key of ["9", "Enter"]) st = reduce(st, { type: "typed", key, shift: false }, env);
      assert.deepEqual(st.session.outcome.errors, {});
      near(volume(st.session), 120000 + sign * 36 * 9);
      const opened = openSession(kernel, saveText(st.session));
      assert.ok(opened.ok);
      assert.deepEqual(opened.value.outcome.errors, {});
      near(volume(opened.value), 120000 + sign * 36 * 9);
    });
  }
}
