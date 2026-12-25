// A move, turn or scale whose body is not there is left out and the model is built on without it (`dec_skip_broken_step`, `in_3511`): marked, said, said again of a file made from the model; every other
// failure takes the steps after it with it, as before. Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { graphOf } from "../src/compiler/compile.ts";
import { buildGraph } from "../src/compiler/graph.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { createSession, run, scene, bodyVolume } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { apply } from "../src/operation/commands.ts";
import { exportFile } from "../src/interaction/exportfile.ts";
import type { KernelGraph } from "../src/compiler/kernel/adapter.ts";

await kernel.init();
const XY = worldRef("XY");
const bodies = (s: Session): number => Object.values(scene(s).parts).filter((p) => p.kind === "body").length;
const block = (s: Session, id: string, from: number, mode?: string): Session => {
  const a = drawRectangle(scene(s), XY, [from, 0, 0], [from + 10, 10, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, a.command);
  return run(s, { type: "addStep", step: { id, type: "extrude", parts: a.lines, params: { depth: 10, ...(mode ? { mode } : {}) } } } as never);
};
/** A block (`s_100`), a second one over half of it as its own body (`s_101`), the second moved 30 away (`s_102`), and a third far off (`s_103`). */
function moved(): Session {
  let s = createSession(kernel);
  s = block(s, "s_100", 0);
  s = block(s, "s_101", 5, "new");
  s = run(s, { type: "addStep", step: { id: "s_102", type: "move", parts: [], params: { axis: 0, value: 30, body: "x_s_101" } } } as never);
  return block(s, "s_103", 60, "new");
}

test("[dec_skip_broken_step] a move of a body that was joined into another is left out and said, and the step after it is made", () => {
  const before = moved();
  assert.equal(bodies(before), 3);
  const s = run(before, { type: "setStepParams", id: "s_101", params: { mode: "add" } }, { watchAll: true });
  assert.deepEqual(s.outcome.passed, ["s_102"]);
  assert.ok(s.outcome.errors["s_102"]);
  assert.equal(s.outcome.errors["s_103"], undefined);
  assert.equal(bodies(s), 2);
  assert.equal(Math.round(bodyVolume(s)), 2500);
  assert.match(s.message ?? "", /^skipped, the model is built without /);
});

test("[dec_skip_broken_step] a file made from such a model says which step is not in it", async () => {
  const s = run(moved(), { type: "setStepParams", id: "s_101", params: { mode: "add" } }, { watchAll: true });
  const made = await exportFile(s, kernel, "stl");
  assert.ok(made.ok);
  assert.match(made.ok ? made.message : "", /^this file is made without the steps that could not be built: [^.]+\. Also: exported /); // (first: a phone shows the first sentence of a long message)
  const whole = await exportFile(moved(), kernel, "stl");
  assert.ok(whole.ok && !whole.message.includes("made without"));
});

test("[dec_skip_broken_step] a move that fails for another reason still takes the steps after it", () => {
  const graph = graphOf(scene(moved()));
  const broken: KernelGraph = { ...graph, ops: graph.ops.map((o) => (o.id === "x_s_102" ? { ...o, mode: "scale", value: 0 } : o)) };
  const ops = kernel.evaluate(broken).ops;
  assert.equal(ops.find((o) => o.id === "x_s_102")?.passed, undefined);
  assert.match(ops.find((o) => o.id === "x_s_103")?.error ?? "", /^upstream x_s_102 failed$/);
});

test("[dec_skip_broken_step] a move is not to be left out when a later step draws on a face of the body it moves", () => {
  const s = moved();
  const plane = "d/pl_test" as Ref;
  const onFace = { ...scene(s), parts: { ...scene(s).parts, [plane]: { ref: plane, kind: "plane" as const, origin: "drawn" as const, plane: null, movable: false, at: [0, 0, 10] as const, u: [1, 0, 0] as const, v: [0, 1, 0] as const, onBody: true as const, body: "x_s_101" } } };
  const a = drawRectangle(onFace, plane, [36, 1, 10], [39, 4, 10], [1, 0, 0], [0, 1, 0]);
  const drawn = apply(onFace, a.command);
  assert.ok(drawn.ok);
  if (!drawn.ok) return;
  const later = { ...drawn.value, steps: [...drawn.value.steps, { id: "s_104", type: "extrude" as const, parts: a.lines, params: { depth: -2, mode: "cut" } }] };
  const moveOp = (g: KernelGraph) => g.ops.find((o) => o.id === "x_s_102") as { holds?: true };
  assert.equal(moveOp(buildGraph(later).graph).holds, true);
  assert.equal(moveOp(buildGraph(drawn.value).graph).holds, undefined);
});

test("[dec_skip_broken_step] a move is not to be left out when a later push / pull is on the body it moves, or a feature made before it is repeated after it", () => {
  const s = scene(moved());
  const moveOp = (g: KernelGraph) => g.ops.find((o) => o.id === "x_s_102") as { holds?: true };
  const withStep = (step: unknown) => moveOp(buildGraph({ ...s, steps: [...s.steps, step as (typeof s.steps)[number]] }).graph).holds;
  assert.equal(moveOp(buildGraph(s).graph).holds, undefined);
  const pull = (fbody: string) => ({ id: "s_104", type: "pushPull", parts: [], params: { depth: -2, nx: 0, ny: 0, nz: 1, fd: 10, px: 40, py: 5, pz: 10, extend: 1, fbody } });
  assert.equal(withStep(pull("x_s_101")), true);
  assert.equal(withStep(pull("x_s_100")), undefined);
  assert.equal(withStep({ id: "s_104", type: "pattern", parts: [], params: { feature: "s_101", mode: "linear", nx: 2, ny: 1, nz: 1, dx: 20, dy: 0, dz: 0 } }), true);
});
