// Pick again for a round wall the Mover carried sideways (`interaction/repick.ts`): a step whose wall is lost takes another whole round wall, and keeps its move. Written for the mend of the naming gaps.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { startRepick, offerRepick } from "../src/interaction/repick.ts";
import { panelOf, markUnsure } from "../src/interaction/panels.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { worldRef, type Ref } from "../src/shared/ref.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";

await kernel.init();

const env = { w: 800, h: 600, now: 0 };
type Face = { ref: Ref; kind: string; origin: string; mesh?: number[]; curved?: { radius: number; center: number[] } };
const faces = (s: Session): Face[] => (Object.values(scene(s).parts) as unknown as Face[]).filter((p) => p.kind === "plane" && p.origin === "body");
const wall = (s: Session, r: number): Face => faces(s).find((f) => !!f.curved && Math.abs(f.curved.radius - r) < 1e-3)!;
const vol = (s: Session): number => s.outcome.kernel!.volume!;

/** a plate 80 by 30 by 10 with holes of radius 4 at x 20 and radius 5 at x 55 */
const plate = (): Session => {
  const a = drawRectangle(scene(createSession(kernel)), worldRef("XY"), [0, 0, 0], [80, 30, 0], [1, 0, 0], [0, 1, 0]);
  let s = run(createSession(kernel), a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  for (const [id, x, r] of [["s_101", 20, 4], ["s_102", 55, 5]] as const) {
    const top = faces(s).find((f) => !!f.mesh && f.mesh.every((v, i) => i % 3 !== 2 || Math.abs(v - 10) < 1e-4))!.ref;
    const p = planeForDrawing(scene(s), top);
    if (p.command) s = run(s, p.command);
    const c = drawCircle(scene(s), p.plane, [x, 15, 10], r);
    s = run(s, c.command);
    s = run(s, { type: "addStep", step: { id, type: "extrude", parts: [c.circle], params: { depth: -10, mode: "cut" } } } as never);
  }
  assert.deepEqual(s.outcome.errors, {});
  return s;
};
// (as the Mover records it on a wall with no figure to move: `wallMoveCommand`)
const carried = (): Session => {
  let s = plate();
  const f = wall(s, 4) as unknown as { stable: string; curved: { axis: number; center: number[]; radius: number; lo: number; hi: number; convex: boolean } };
  const c = f.curved;
  s = run(s, { type: "addStep", step: { id: "s_200", type: "pushPull", parts: [], params: { depth: 0, cmove: 1, mx: 6, my: 0, mz: 0, cax: c.axis, ccx: c.center[0], ccy: c.center[1], ccz: c.center[2], cr: c.radius, clo: c.lo, chi: c.hi, cconvex: c.convex ? 1 : 0, extend: 1, fname: f.stable, fcuts: "-" } } } as never);
  assert.deepEqual(s.outcome.errors, {});
  return s;
};
const lose = (s: Session, id: string): Session => run(s, { type: "setStepParams", id, params: { fname: "x_none:side:nothing", cr: 99 } } as never, { watchAll: false });

test("a wall carried sideways whose wall is lost offers Pick again, and takes the wall picked", () => {
  let s = carried();
  const id = scene(s).steps.find((x) => Number(x.params.cmove) === 1)!.id;
  const whole = vol(s);
  s = lose(s, id);
  assert.ok(s.outcome.errors[id], "the step stands broken");
  const row = offerRepick(markUnsure(panelOf("history", scene(s), [], s.outcome.errors, null, s.history), scene(s), s.outcome.doubts), s)!.rows.find((r) => r.id === id);
  assert.ok(row?.repick, "the row offers Pick again");
  let picking = startRepick(createState(s), id);
  assert.ok(picking.repick);
  const view = picking.repick.view;
  // a flat face is refused with a reason
  const flat = faces(view).find((f) => !f.curved)!.ref;
  const no = reduce({ ...picking, repick: { ...picking.repick, view: { ...view, click: { ...view.click, selection: [flat] } } } }, { type: "typed", key: "Enter" } as never, env);
  assert.ok(no.repick, "the pick goes on");
  assert.match(no.repick.view.message ?? "", /whole round wall/);
  picking = { ...picking, repick: { ...picking.repick, view: { ...view, click: { ...view.click, selection: [wall(view, 4).ref] } } } };
  const done = reduce(picking, { type: "typed", key: "Enter" } as never, env);
  assert.equal(done.repick, null, done.repick?.view.message ?? "");
  assert.deepEqual(done.session.outcome.errors, {});
  const st = scene(done.session).steps.find((x) => x.id === id)!;
  assert.equal(Number(st.params.cmove), 1);
  assert.equal(Number(st.params.mx), 6);
  assert.ok(Math.abs(vol(done.session) - whole) < 1e-3);
});

test("a wall the step's move runs along is refused with the reason", () => {
  let s = carried();
  const id = scene(s).steps.find((x) => Number(x.params.cmove) === 1)!.id;
  s = run(s, { type: "setStepParams", id, params: { mx: 0, my: 0, mz: 3, fname: "x_none:side:nothing", cr: 99 } } as never);
  const picking = startRepick(createState(s), id);
  assert.ok(picking.repick);
  const view = picking.repick.view;
  const done = reduce({ ...picking, repick: { ...picking.repick, view: { ...view, click: { ...view.click, selection: [wall(view, 5).ref] } } } }, { type: "typed", key: "Enter" } as never, env);
  assert.ok(done.repick);
  assert.match(done.repick.view.message ?? "", /along that wall/);
});
