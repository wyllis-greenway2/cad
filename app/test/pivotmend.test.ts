// A turn's recorded point no longer the one the body turns about (the middle changed): the "?" says the drawing may show off its face, nothing is moved, and Keep it answers it.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState } from "../src/interaction/controller.ts";
import { startRepick } from "../src/interaction/repick.ts";
import { panelOf, markUnsure } from "../src/interaction/panels.ts";
import { offerRepick } from "../src/interaction/repick.ts";
import { keepCommand, offerKeep } from "../src/interaction/keep.ts";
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
  return { s: extrude(r.s, id, r.lines, depth, mode), line: r.lines[0]!, lines: r.lines, plane: p.plane };
};
const volume = (s: Session): number => (s.outcome.kernel as unknown as { volume: number }).volume;

const bodyOf = (s: Session): Ref => (Object.values(scene(s).parts) as unknown as (Face & { id?: string })[]).find((p) => p.kind === "body" && p.id === "x_s_100")!.ref;
const turn = (s: Session) => {
  const got = startOp(scene(s), [bodyOf(s)], "rotate");
  assert.ok(got.ok);
  return run(s, opCommand(scene(s), { ...got.op, value: 90, typed: "", axis: 2 } as never, { raw: true })!);
};
/** A block, a boss on it, and a pocket cut in its top face; nothing turned yet. */
const before = () => {
  const a = rect(createSession(kernel), worldRef("XY"), -30, 0, 30, 20, 0);
  let s = extrude(a.s, "s_100", a.lines, 10);
  const b = rect(s, worldRef("XY"), 200, 0, 220, 20, 0);
  s = extrude(b.s, "s_101", b.lines, 10);
  s = onFace(s, 10, 20, 0, 50, 20, "s_102", 5).s;
  return onFace(s, 10, -20, 5, -16, 9, "s_103", -2, "cut");
};
const setup = () => {
  const pocket = before(), s = turn(pocket.s);
  return { s, k: (scene(s).parts[pocket.line] as { sketch: string }).sketch };
};
const rowOf = (s: Session, id: string) => offerKeep(offerRepick(markUnsure(panelOf("history", scene(s), [], {}, null, s.history), scene(s), s.outcome.doubts), s), s)!.rows.find((r) => r.id === id);

const cases: Record<string, () => Session> = {
  "a boss suppressed": () => setup().s,
  "the drawing is used again after the turn": () => { const p = before(); return extrude(turn(p.s), "s_104", p.lines, 3); },
};
for (const [what, make] of Object.entries(cases)) test(`off its face after the middle changed (${what}): no Pick again, Keep it answers the "?"`, () => {
  const s = run(make(), { type: "suppressStep", id: "s_102", on: true });
  assert.match(s.outcome.doubts?.s_103 ?? "", /off its face.*press Keep it/);
  assert.equal(rowOf(s, "s_103")?.repick, undefined);
  assert.equal(startRepick(createState(s), "s_103").repick, null);
  assert.ok(rowOf(s, "s_103")?.keep);
  const after = run(s, keepCommand(s, "s_103")!);
  assert.equal(after.outcome.doubts?.s_103, undefined);
  assert.ok(Math.abs(volume(after) - volume(s)) < 1e-6);
});
