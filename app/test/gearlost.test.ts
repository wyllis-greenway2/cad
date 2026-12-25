// A gear placed on a face that has no History step of its own (no width) still has its lost face said (`compiler/compile.ts`). Written to be run in a testing session (`in_1773`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { panelOf, markUnsure, rowsBroken } from "../src/interaction/panels.ts";
import { offerRepick, startRepick } from "../src/interaction/repick.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { worldRef, type Ref } from "../src/shared/ref.ts";
import { drawRectangle } from "../src/operation/build.ts";

await kernel.init();

type Face = { ref: Ref; kind: string; origin: string; mesh?: number[] };
const level = (s: Session, z: number): Ref => (Object.values(scene(s).parts) as unknown as Face[]).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => i % 3 !== 2 || Math.abs(v - z) < 1e-4))!.ref;
const rect = (s: Session, plane: Ref, x0: number, y0: number, x1: number, y1: number, z: number) => {
  const a = drawRectangle(scene(s), plane, [x0, y0, z], [x1, y1, z], [1, 0, 0], [0, 1, 0]);
  return { s: run(s, a.command), lines: a.lines };
};
const extrude = (s: Session, id: string, lines: Ref[], depth: number) => run(s, { type: "addStep", step: { id, type: "extrude", parts: lines, params: { depth } } } as never);

test("a gear with no step whose face is gone is told", () => {
  const r = rect(createSession(kernel), worldRef("XY"), -30, -30, 30, 30, 0);
  let s = extrude(r.s, "s_100", r.lines, 10);
  const p = planeForDrawing(scene(s), level(s, 10));
  if (p.command) s = run(s, p.command);
  const b = rect(s, p.plane, -15, -15, 15, 15, 10);
  s = extrude(b.s, "s_101", b.lines, 5);
  const top = planeForDrawing(scene(s), level(s, 15));
  if (top.command) s = run(s, top.command);
  s = run(s, { type: "gear", id: "g_200", plane: top.plane, at: [0, 0, 15], spec: { teeth: 12, module: 1 } } as never);
  assert.equal(scene(s).steps.filter((x) => x.params.gear === "g_200").length, 0);
  s = run(s, { type: "suppressStep", id: "s_101", on: true });
  assert.equal(s.outcome.adrift?.g_200, "gone");
  assert.match(s.message ?? "", /a gear was placed on a face/);
  assert.equal(rowsBroken(s.history, s.outcome), 1, "the badge counts the gear's row");
  const row = offerRepick(panelOf("history", scene(s), [], {}, null, s.history), s)!.rows.find((x) => x.id === "gear:g_200");
  assert.ok(row?.error && row.repick, "the History has a row for it, with Pick again");
  const picking = startRepick(createState(s), "gear:g_200");
  assert.ok(picking.repick);
  const view = picking.repick.view;
  const face = level(view, 10); // (the block's top: what is under the gear now that the boss is left out)
  const done = reduce({ ...picking, repick: { ...picking.repick, view: { ...view, click: { ...view.click, selection: [face] } } } }, { type: "typed", key: "Enter" } as never, { w: 800, h: 600, now: 0 });
  assert.equal(done.repick, null, done.repick?.view.message ?? "");
  assert.equal(done.session.outcome.adrift?.g_200, undefined);
  assert.equal(rowsBroken(done.session.history, done.session.outcome), 0);
  assert.equal(scene(done.session).gears![0]!.at[2], 10);
});

test("the Figure row under a gear step has no '?' of its own: the step's row has it, with Pick again", () => {
  const r = rect(createSession(kernel), worldRef("XY"), -30, -30, 30, 30, 0);
  let s = extrude(r.s, "s_100", r.lines, 10);
  const p = planeForDrawing(scene(s), level(s, 10));
  if (p.command) s = run(s, p.command);
  const b = rect(s, p.plane, -15, -15, 15, 15, 10);
  s = extrude(b.s, "s_101", b.lines, 5);
  const top = planeForDrawing(scene(s), level(s, 15));
  if (top.command) s = run(s, top.command);
  s = run(s, { type: "gear", id: "g_200", plane: top.plane, at: [0, 0, 15], spec: { teeth: 12, module: 1, width: 4 } } as never);
  s = run(s, { type: "suppressStep", id: "s_101", on: true });
  const step = scene(s).steps.find((x) => x.params.gear === "g_200")!.id;
  const rows = offerRepick(markUnsure(panelOf("history", scene(s), [], {}, null, s.history), scene(s), s.outcome.doubts), s)!.rows.filter((x) => x.id === step);
  assert.ok(rows.length > 1, "the step's row and its figure");
  assert.ok(rows[0]!.unsure && rows[0]!.repick);
  for (const child of rows.slice(1)) assert.equal(child.unsure, undefined);
});
