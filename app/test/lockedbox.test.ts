// The number box of an open pull whose number is locked takes a typed number as typed keys do (`in_3059`, answer 11 of `in_3017`): before, it refused with "its number is locked".
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState } from "../src/interaction/controller.ts";
import { doEntry } from "../src/interaction/control/modal.ts";
import { homeCamera, viewAxes } from "../src/interaction/camera.ts";
import { startOp, isLocked } from "../src/interaction/operations.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";

await kernel.init();

test("[in_3059] a number typed in the box of a pull on a locked number is taken, not refused", () => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), "w/XY" as never, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const id = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id, type: "extrude", parts: r.lines, params: { depth: 20, linked: 0, locked: 1 } } });
  const flat = Object.values(scene(s).parts).filter((p) => p.kind === "plane" && p.origin === "body" && !p.curved && !p.rounded && !!p.mesh);
  assert.ok(flat.length > 0, "a face to pull");
  const st = createState(s);
  const started = startOp(scene(s), [flat[0]!.ref], "pushpull", viewAxes(homeCamera()));
  assert.ok(started.ok, "a pull is opened");
  const op = { ...started.op, edit: { kind: "depth", step: id } } as never;
  assert.ok(isLocked(scene(s), op), "the number is locked");
  const next = doEntry({ ...st, op }, 0, "30");
  assert.notEqual(next.session.message, "its number is locked: let go of the lock by the number to change it");
});
