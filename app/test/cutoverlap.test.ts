// A figure pulled back through two bodies that lie in one another is a cut of both, not a rod in their place (`in_2802`): the trial of "cut or add" is made on each body by a boolean of its own.
// The owner's model: a block pulled into a cylinder (two bodies that overlap), a small circle on the block's end pulled back through both. The trial on the two as one compound found no cut, the figure was
// joined to that compound, and both bodies were gone.
// Written to be run in a testing session; not run when written.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";

await kernel.init();
const XY = worldRef("XY");
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body").map((p) => (p as { volume?: number }).volume ?? 0).sort((a, b) => a - b);
/** two blocks 10 thick under the XY plane, the second a body of its own that lies 10 mm into the first; a circle of radius 3 on the plane, over the part where they overlap */
function overlapping(): Session {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [30, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: -10 } } });
  const b = drawRectangle(scene(s), XY, [20, 0, 0], [60, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, b.command);
  s = run(s, { type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: -10, mode: "new" } } });
  const c = drawCircle(scene(s), XY, [25, 10, 0], 3);
  return run(s, c.command);
}
const circleOf = (s: Session) => Object.values(scene(s).parts).find((p) => p.kind === "circle")!.ref;
const AREA = Math.PI * 9;

test("[in_2802] a circle pulled back through two bodies that overlap cuts both, with no mode said", () => {
  const s = overlapping();
  assert.deepEqual(bodies(s).map((v) => Math.round(v)), [6000, 8000], "two bodies, overlapping");
  for (const depth of [-10, -15, -40]) { // (to the far side exactly, past it, and well past it)
    const t = run(s, { type: "addStep", step: { id: "s_102", type: "extrude", parts: [circleOf(s)], params: { depth } } });
    const got = bodies(t);
    assert.equal(got.length, 2, `depth ${depth}: both bodies still stand (they were gone, a rod in their place)`);
    assert.ok(Math.abs(got[0]! - (6000 - AREA * 10)) < 1 && Math.abs(got[1]! - (8000 - AREA * 10)) < 1, `depth ${depth}: each has the hole through it (${got})`);
    assert.deepEqual(Object.keys(t.outcome.errors), [], "no step fails");
  }
});

test("[in_2802] a shallow pull back into two bodies that overlap cuts each to that depth", () => {
  const s = overlapping();
  const t = run(s, { type: "addStep", step: { id: "s_102", type: "extrude", parts: [circleOf(s)], params: { depth: -4 } } });
  const got = bodies(t);
  assert.equal(got.length, 2);
  assert.ok(Math.abs(got[0]! - (6000 - AREA * 4)) < 1 && Math.abs(got[1]! - (8000 - AREA * 4)) < 1, `each has the pocket (${got})`);
});
