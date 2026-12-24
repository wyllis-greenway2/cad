// model_36 (`in_2063`): a body made of two arcs and two tangent lines (a region extrude), its top edges rounded 1.6 said "there is no body yet" though the body is there:
// the extrude step was made before there was a body, and with the body's edges in the drawing its pieces were named by the body's vertices, so the step found no figure.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";

await kernel.init();
const open = () => (openSession(kernel, readFileSync(new URL("./fixtures/fillet-no-body-in_2063.cad.json", import.meta.url), "utf8")) as unknown as { value: Session }).value;
const TOP = [
  "b/body/e@25.1905,13.2883,15~14.0113,27.8503,15~10.305,13.4328,15",
  "b/body/e@14.0113,27.8503,15~35.5497,37.7036,15~24.7805,32.7769,15",
  "b/body/e@40.0712,31.912,15~25.1905,13.2883,15~32.6309,22.6002,15",
  "b/body/e@35.5497,37.7036,15~40.0712,31.912,15~40.0976,36.5934,15",
];

test("the body is there, and the top edges round: each alone and all four", () => {
  const s = open();
  assert.deepEqual(s.outcome.errors, {}, "the body is made");
  for (const edges of [[TOP[3]!], [TOP[0]!], TOP]) {
    const op = startOp(scene(s), edges as never, "edge");
    assert.ok(op.ok, "the edges can be pulled");
    const made = runOp(s, { ...op.op, value: 1.6 }) as { session: Session } | null;
    assert.ok(made, "the round is made");
    assert.deepEqual(made.session.outcome.errors, {});
    assert.deepEqual(scene(made.session).steps.map((x) => x.type), ["extrude", "edgeMod"]);
  }
});
