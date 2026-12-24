// A figure cut through the rim of a round body is put on the rim the same way whatever was compiled before (`in_2870`, `dec_exact_rim_numbers`): its corners off the seam reach the kernel exact, with or without a cut already made in the body.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawCircle, drawChain, drawRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { loopFaceRef } from "../src/operation/loops.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { startOp } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { buildGraph } from "../src/compiler/graph.ts";

await kernel.init();
const H = 25;
type Made = { s: Session; R: number };
/** a cylinder pulled from a circle */
function extruded(R: number): Made {
  let s = createSession(kernel);
  const c = drawCircle(scene(s), worldRef("XY"), [0, 0, 0], R);
  s = run(s, c.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: [c.circle], params: { depth: H } } } as never);
  return { s, R };
}
/** a body turned about the Z axis from a rectangle `r0` to `R` from it, `H` high */
function revolved(r0: number, R: number): Made {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), worldRef("XZ"), [r0, 0, 0], [R, 0, H], [1, 0, 0], [0, 0, 1]);
  s = run(s, r.command);
  const st = startOp(scene(s), [loopFaceRef(r.lines) as never], "revolve");
  assert.ok(st.ok);
  const op = (st as { op: Op }).op;
  const u: [number, number, number] = [1, 0, 0], v: [number, number, number] = [0, 1, 0];
  const res = runOp(s, { ...op, pivot: [0, 0, 0], frame: [[0, 0, 1], u, v], axis: 0, value: 360 } as Op)!;
  assert.deepEqual(res.session.outcome.errors, {});
  return { s: res.session, R };
}
/** a triangle with a corner on the rim at angle 0 and two at +-`a` on it, cut `depth` deep from the top face */
function notch(m: Made, a: number): Session {
  let s = m.s;
  const top = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.ref.startsWith("b/body/f@0,0,1"));
  assert.ok(top, "the top face");
  const { plane, command } = planeForDrawing(scene(s), top.ref);
  if (command) s = run(s, command);
  const R = m.R;
  const pts: [number, number, number][] = [[R, 0, H], [R * Math.cos(a), R * Math.sin(a), H], [R * Math.cos(a), -R * Math.sin(a), H]];
  const ch = drawChain(scene(s), plane, [...pts, pts[0]!], true);
  s = run(s, ch.command);
  return run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: ch.lines, params: { depth: -8, mode: "cut" } } } as never);
}
/** the corners of the sketches of the model as the kernel is sent them, off the seam and not at the centre */
function corners(s: Session, R: number): [number, number][] {
  const out: [number, number][] = [];
  for (const o of buildGraph(scene(s)).graph.ops as { type: string; points?: [number, number][] }[]) {
    if (o.type !== "sketch") continue;
    for (const p of o.points ?? []) if (Math.abs(Math.hypot(p[0], p[1]) - R) < 1e-3 && Math.abs(p[1]) > 1e-3) out.push(p);
  }
  return out;
}
function check(m: Made, label: string) {
  const first = notch(m, 0.9);
  assert.deepEqual(first.outcome.errors, {}, label);
  // the same figure compiled with its own cut in the body, and with another cut made before it
  const second = notch({ ...m, s: first }, 2.4);
  assert.deepEqual(second.outcome.errors, {}, label);
  for (const [name, s] of [["alone, after its own cut", first], ["after another cut", second]] as const) {
    const cs = corners(s, m.R);
    assert.ok(cs.length >= 2, `${label} ${name}: corners found`);
    for (const p of cs) assert.ok(Math.abs(Math.hypot(p[0], p[1]) - m.R) < 1e-9, `${label} ${name}: corner ${p} is ${Math.hypot(p[0], p[1]) - m.R} off the rim`);
  }
}
test("a notch on a pulled cylinder's rim is put exactly on it, with or without a cut before", () => check(extruded(12.5), "pulled"));
test("the same on a cylinder turned about an axis", () => check(revolved(0, 12.5), "turned"));
test("the same on the outer rim of a turned ring", () => check(revolved(6, 12.5), "ring"));
