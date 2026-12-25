// A split-body step whose face is lost offers Pick again, and the body is cut from the face picked (`interaction/repick.ts`). Written to be run in a testing session (`in_1773`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { startRepick, offerRepick } from "../src/interaction/repick.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { panelOf, markUnsure } from "../src/interaction/panels.ts";
import { brokenError } from "../src/interaction/stepwords.ts";
import { worldRef, type Ref } from "../src/shared/ref.ts";
import { drawRectangle } from "../src/operation/build.ts";

await kernel.init();

const env = { w: 800, h: 600, now: 0 };
type Face = { ref: Ref; kind: string; origin: string; mesh?: number[] };
const level = (s: Session, z: number): Ref => (Object.values(scene(s).parts) as unknown as Face[]).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => i % 3 !== 2 || Math.abs(v - z) < 1e-4))!.ref;
const rect = (s: Session, plane: Ref, x0: number, y0: number, x1: number, y1: number, z: number) => {
  const a = drawRectangle(scene(s), plane, [x0, y0, z], [x1, y1, z], [1, 0, 0], [0, 1, 0]);
  return { s: run(s, a.command), lines: a.lines };
};
const extrude = (s: Session, id: string, lines: Ref[], depth: number) => run(s, { type: "addStep", step: { id, type: "extrude", parts: lines, params: { depth } } } as never);
const volume = (s: Session): number => (s.outcome.kernel as unknown as { volume: number }).volume;
const rows = (s: Session) => offerRepick(markUnsure(panelOf("history", scene(s), [], s.outcome.errors, null, s.history), scene(s), s.outcome.doubts), s)!.rows;

test("a split whose face is lost: its row offers Pick again, and the face picked cuts the body", () => {
  const r = rect(createSession(kernel), worldRef("XY"), -30, 0, 30, 20, 0);
  let s = extrude(r.s, "s_100", r.lines, 10);
  const p = planeForDrawing(scene(s), level(s, 10));
  if (p.command) s = run(s, p.command);
  const b = rect(s, p.plane, 5, 5, 25, 15, 10);
  s = extrude(b.s, "s_101", b.lines, 5);
  const got = startOp(scene(s), [level(s, 15)], "split");
  assert.ok(got.ok);
  s = run(s, opCommand(scene(s), { ...got.op, value: 8, typed: "" } as never, { raw: true })!);
  const id = scene(s).steps.at(-1)!.id;
  assert.deepEqual(s.outcome.errors, {});
  s = run(s, { type: "suppressStep", id: "s_101", on: true });
  assert.ok(s.outcome.errors[id]);
  assert.match(brokenError(s.outcome.errors[id], true)!, /press Pick again/);
  assert.equal(rows(s).find((x) => x.id === id)!.repick, "Choose its face again");
  const picking = startRepick(createState(s), id);
  assert.ok(picking.repick);
  const top = level(picking.repick.view, 10);
  const picked = { ...picking, repick: { ...picking.repick, view: { ...picking.repick.view, click: { ...picking.repick.view.click, selection: [top] } } } };
  const done = reduce(picked, { type: "typed", key: "Enter" } as never, env);
  assert.equal(done.repick, null, done.repick?.view.message ?? "");
  assert.deepEqual(done.session.outcome.errors, {});
  assert.ok(volume(done.session) > volume(s) + 100, "the piece is there");
});
