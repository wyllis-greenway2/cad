// Pick again shows the model the step finds (`interaction/repick.ts`, `in_3487`): after a later move or turn of the body, a figure drawn on a face stands on its face in that model, not where the move put it.
// Written to be run in a testing session (`in_1773`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { startRepick } from "../src/interaction/repick.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { worldRef, type Ref } from "../src/shared/ref.ts";
import { drawRectangle } from "../src/operation/build.ts";

await kernel.init();

const env = { w: 800, h: 600, now: 0 };
type Face = { ref: Ref; kind: string; origin: string; mesh?: number[] };
const flat = (s: Session): Face[] => (Object.values(scene(s).parts) as unknown as Face[]).filter((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh);
/** the flat face level at z whose middle is at x */
const level = (s: Session, z: number, x?: number): Face | undefined => flat(s).find((f) => {
  const xs = f.mesh!.filter((_, i) => i % 3 === 0);
  return f.mesh!.every((v, i) => i % 3 !== 2 || Math.abs(v - z) < 1e-4) && (x === undefined || Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - x) < 1e-3);
});
const rect = (s: Session, plane: Ref, x0: number, y0: number, x1: number, y1: number, z: number) => {
  const a = drawRectangle(scene(s), plane, [x0, y0, z], [x1, y1, z], [1, 0, 0], [0, 1, 0]);
  return { s: run(s, a.command), lines: a.lines };
};
const extrude = (s: Session, id: string, lines: Ref[], depth: number) => run(s, { type: "addStep", step: { id, type: "extrude", parts: lines, params: { depth } } } as never);
const volume = (s: Session): number => (s.outcome.kernel as unknown as { volume: number }).volume;
/** a block 60 by 20 by 10 with a boss 20 by 20 by 5 drawn on its top at x 5 to 25 */
const withBoss = (): Session => {
  const r = rect(createSession(kernel), worldRef("XY"), -30, 0, 30, 20, 0);
  let s = extrude(r.s, "s_100", r.lines, 10);
  const p = planeForDrawing(scene(s), level(s, 10)!.ref);
  if (p.command) s = run(s, p.command);
  const b = rect(s, p.plane, 5, 0, 25, 20, 10);
  s = extrude(b.s, "s_101", b.lines, 5);
  assert.deepEqual(s.outcome.errors, {});
  return s;
};
const make = (s: Session, refs: Ref[], kind: "pushpull" | "hollow" | "move" | "scale", value: number, axis?: number): Session => {
  const got = startOp(scene(s), refs, kind);
  assert.ok(got.ok);
  return run(s, opCommand(scene(s), { ...got.op, noEdit: true, value, typed: "", ...(axis === undefined ? {} : { axis }) } as never, { raw: true })!);
};
const moved = (s: Session): Session => make(s, [(Object.values(scene(s).parts) as unknown as Face[]).find((p) => p.kind === "body")!.ref], "move", 100, 0);

for (const [kind, value] of [["pushpull", 3], ["hollow", 2]] as const) {
  test(`Pick again of a ${kind} after a later move: the boss stands on the block, and the same face gives the same model`, () => {
    let s = make(withBoss(), [level(withBoss(), 15)!.ref], kind, value);
    assert.deepEqual(s.outcome.errors, {});
    s = moved(s);
    assert.deepEqual(s.outcome.errors, {});
    const id = scene(s).steps.find((x) => x.type === (kind === "hollow" ? "hollow" : "pushPull"))!.id;
    const picking = startRepick(createState(s), id);
    assert.ok(picking.repick);
    const view = picking.repick.view;
    near(volume(view), 60 * 20 * 10 + 20 * 20 * 5);
    const top = level(view, 15, 15);
    assert.ok(top, "the top of the boss is where the step finds it");
    assert.deepEqual(view.click.selection, [top.ref], "and it is shown picked");
    const done = reduce(picking, { type: "typed", key: "Enter" } as never, env);
    assert.equal(done.repick, null, done.repick?.view.message ?? "");
    assert.deepEqual(done.session.outcome.errors, {});
    near(volume(done.session), volume(s));
  });
}
function near(a: number, b: number): void { assert.ok(Math.abs(a - b) < 1e-3, `${a} against ${b}`); }

test("Pick again after a scale: a dimensioned figure on a face is shown at the size the step finds, and Enter leaves the step's numbers", () => {
  const r = rect(createSession(kernel), worldRef("XY"), -30, 0, 30, 20, 0);
  let s = extrude(r.s, "s_100", r.lines, 10);
  const p = planeForDrawing(scene(s), level(s, 10)!.ref);
  if (p.command) s = run(s, p.command);
  const b = rect(s, p.plane, 5, 0, 25, 20, 10);
  const line = scene(b.s).parts[b.lines[0]!] as unknown as { a: Ref; b: Ref };
  s = run(b.s, { type: "addRelation", relation: { id: "r_900", kind: "distance", parts: [line.a, line.b], value: 20 } } as never);
  s = extrude(s, "s_101", b.lines, 5);
  s = make(s, [level(s, 15)!.ref], "pushpull", 3);
  s = make(s, [(Object.values(scene(s).parts) as unknown as Face[]).find((q) => q.kind === "body")!.ref], "scale", 2);
  assert.deepEqual(s.outcome.errors, {});
  const step = scene(s).steps.find((x) => x.type === "pushPull")!;
  const picking = startRepick(createState(s), step.id);
  assert.ok(picking.repick);
  near(volume(picking.repick.view), 60 * 20 * 10 + 20 * 20 * 5);
  const done = reduce(picking, { type: "typed", key: "Enter" } as never, env);
  assert.equal(done.repick, null, done.repick?.view.message ?? "");
  const after = scene(done.session).steps.find((x) => x.id === step.id)!;
  for (const key of ["px", "py", "pz"]) near(Number(after.params[key]), Number(step.params[key]));
  near(volume(done.session), volume(s));
});
