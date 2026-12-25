// A body of several turned about a point kept from its middle (`rx`): when the middle changes the kernel turns about another point than the one the drawing on a face was carried by. The drawing is then off its
// face, and its row says so (`compiler/compile.ts`). Written to be run in a testing session (`in_1773`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { worldRef, type Ref } from "../src/shared/ref.ts";
import { drawRectangle } from "../src/operation/build.ts";

await kernel.init();

type Face = { ref: Ref; kind: string; origin: string; mesh?: number[] };
const level = (s: Session, z: number): Ref => (Object.values(scene(s).parts) as unknown as Face[]).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => (i % 3 === 0 ? v < 100 : i % 3 === 2 ? Math.abs(v - z) < 1e-4 : true)))!.ref;
const rect = (s: Session, plane: Ref, x0: number, y0: number, x1: number, y1: number, z: number) => {
  const a = drawRectangle(scene(s), plane, [x0, y0, z], [x1, y1, z], [1, 0, 0], [0, 1, 0]);
  return { s: run(s, a.command), lines: a.lines };
};
const extrude = (s: Session, id: string, lines: Ref[], depth: number, mode?: "cut") => run(s, { type: "addStep", step: { id, type: "extrude", parts: lines, params: { depth, ...(mode ? { mode } : {}) } } } as never);
const onFace = (s: Session, z: number, x0: number, y0: number, x1: number, y1: number, id: string, depth: number, mode?: "cut") => {
  const p = planeForDrawing(scene(s), level(s, z));
  if (p.command) s = run(s, p.command);
  const r = rect(s, p.plane, x0, y0, x1, y1, z);
  return { s: extrude(r.s, id, r.lines, depth, mode), line: r.lines[0]! };
};

test("a sketch carried by a turn about the body's middle says it may be off its face when the middle changes", () => {
  const a = rect(createSession(kernel), worldRef("XY"), -30, 0, 30, 20, 0);
  let s = extrude(a.s, "s_100", a.lines, 10);
  const b = rect(s, worldRef("XY"), 200, 0, 220, 20, 0); // (a second body, so the turn names its body)
  s = extrude(b.s, "s_101", b.lines, 10);
  s = onFace(s, 10, 30 - 10, 0, 50, 20, "s_102", 5).s; // (a boss over the end: it moves the middle of the first body)
  const pocket = onFace(s, 10, -20, 5, -16, 9, "s_103", -2, "cut");
  s = pocket.s;
  assert.deepEqual(s.outcome.errors, {});
  const body = (Object.values(scene(s).parts) as unknown as (Face & { id?: string })[]).find((p) => p.kind === "body" && p.id === "x_s_100")!.ref;
  const got = startOp(scene(s), [body], "rotate");
  assert.ok(got.ok);
  s = run(s, opCommand(scene(s), { ...got.op, value: 90, typed: "", axis: 2 } as never, { raw: true })!);
  const turn = scene(s).steps.find((x) => x.type === "rotate")!;
  assert.notEqual(turn.params.rx, undefined, "the point is kept from the middle");
  const k = (scene(s).parts[pocket.line] as { sketch: string }).sketch;
  assert.equal(s.outcome.doubts?.[`sk:${k}`], undefined, "nothing is said while the drawing is on its face");
  s = run(s, { type: "suppressStep", id: "s_102", on: true });
  assert.match(s.outcome.doubts?.[`sk:${k}`] ?? "", /off its face/);
  assert.match(s.outcome.doubts?.s_103 ?? "", /off its face/);
  assert.equal(s.outcome.doubts?.s_102, undefined, "a suppressed step is not counted unsure");
});
