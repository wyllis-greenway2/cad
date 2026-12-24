// A push right through a whole body: the body goes and the bar says so, typed or dragged, for a plain body and for a turned one (`in_3059`, answer 1 of `in_3017`; before, a typed number was refused and a turned body refused the push).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState } from "../src/interaction/controller.ts";
import { doEntry, commitOp } from "../src/interaction/control/modal.ts";
import { startOp, WHOLE_BODY_CUT } from "../src/interaction/operations.ts";
import { homeCamera, viewAxes } from "../src/interaction/camera.ts";
import { drawCircle, drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import type { Op } from "../src/interaction/operations.ts";
import type { AppState } from "../src/interaction/controller.ts";
import type { Command } from "../src/operation/commands.ts";

await kernel.init();
const HIGH = 20;

function block(turn: boolean): AppState {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), "w/XY" as never, [0, 0, 0], [40, 30, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: HIGH, linked: 0 } } });
  if (turn) s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "rotate", parts: [], params: { axis: 0, value: 25 } } } as Command);
  return { ...createState(s), cam: homeCamera() };
}
const bodies = (s: AppState) => Object.values(scene(s.session).parts).filter((p) => p.kind === "body").length;
/** the flat face of the body that looks most up, opened as a pull with `typed` typed */
function pushed(s: AppState, typed: string): AppState {
  const faces = Object.values(scene(s.session).parts).filter((p) => p.kind === "plane" && p.origin === "body" && !p.curved && !p.rounded && !!p.mesh);
  const opened = faces.map((f) => startOp(scene(s.session), [f.ref], "pushpull", viewAxes(s.cam))).filter((r) => r.ok && r.op.normal) as { ok: true; op: Op }[];
  assert.ok(opened.length > 0, "a face to push");
  const top = [...opened].sort((a, b) => b.op.normal![2]! - a.op.normal![2]!)[0]!;
  return commitOp(doEntry({ ...s, op: top.op }, 0, typed));
}

for (const turn of [false, true]) {
  test(`[in_3059] ${turn ? "a turned" : "a plain"} body pushed right through by a typed number goes, and the bar says so`, () => {
    const was = block(turn);
    assert.equal(bodies(was), 1);
    const now = pushed(was, String(-HIGH));
    assert.equal(now.session.message, WHOLE_BODY_CUT);
    assert.equal(bodies(now), 0, "no body is left");
  });
}

test("[in_3356] a round wall pulled in by its arrow past its axis takes the body away, and is not refused", () => {
  let ses = createSession(kernel);
  const c = drawCircle(scene(ses), "w/XY" as never, [0, 0, 0], 10);
  ses = run(ses, c.command);
  ses = run(ses, { type: "addStep", step: { id: nextId(scene(ses), "s"), type: "extrude", parts: [c.circle], params: { depth: HIGH, linked: 0 } } });
  const s = { ...createState(ses), cam: homeCamera() };
  const wall = Object.values(scene(ses).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.curved)!;
  const opened = startOp(scene(ses), [wall.ref], "pushpull", viewAxes(s.cam)) as { ok: true; op: Op };
  const now = commitOp({ ...s, op: { ...opened.op, value: -25, typed: "" } });
  assert.equal(now.session.message, WHOLE_BODY_CUT);
  assert.equal(bodies(now), 0);
});
