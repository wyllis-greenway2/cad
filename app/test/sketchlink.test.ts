// Sketches are not linked through the solver (`in_2816`): a relation of a figure of one sketch to a figure of another sketch of the same plane reads the other as a fixed reference.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { solveScene } from "../src/compiler/solve.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { drawChain, drawCircle } from "../src/operation/build.ts";
import type { Scene } from "../src/operation/scene.ts";
import type { Ref } from "../src/shared/ref.ts";

await kernel.init();
const XY = worldRef("XY");

/** sketch A: a circle (centre (40, 20), radius 6); sketch B: a line from (5, 5) to (25, 5), tangent to A's circle */
function twoSketches() {
  let s = createSession(kernel);
  const c = drawCircle(scene(s), XY, [40, 20, 0], 6);
  s = run(s, c.command);
  const d = drawChain(scene(s), XY, [[5, 5, 0], [25, 5, 0]], false, { reuse: true });
  s = run(s, d.command);
  s = run(s, { type: "addRelation", relation: { id: "r_t", kind: "tangent", parts: [d.lines[0]!, c.circle] } } as never);
  const sc = scene(s);
  const tag = (r: Ref, sketch: string) => ({ ...sc.parts[r]!, sketch });
  const parts = { ...sc.parts, [c.circle]: tag(c.circle, "k_001"), [(sc.parts[c.circle] as { center: Ref }).center]: tag((sc.parts[c.circle] as { center: Ref }).center, "k_001") } as Scene["parts"];
  for (const r of [d.lines[0]!, ...d.corners]) (parts as Record<string, unknown>)[r] = tag(r, "k_002");
  return { sc: { ...sc, parts } as Scene, c, d };
}
const circleOf = (sc: Scene, ref: Ref) => sc.parts[ref] as unknown as { radius: number; center: Ref };
const atOf = (sc: Scene, ref: Ref) => (sc.parts[ref] as unknown as { at: number[] }).at;

test("a tangent from a line of sketch B to a circle of sketch A moves B's line only: A's centre and radius stay", () => {
  const { sc, c, d } = twoSketches();
  const before = { at: [...atOf(sc, circleOf(sc, c.circle).center)], r: circleOf(sc, c.circle).radius };
  const out = solveScene(sc);
  assert.equal(out.planes[0]!.status, "ok");
  const after = out.scene;
  assert.deepEqual(atOf(after, circleOf(after, c.circle).center), before.at, "A's centre has not moved");
  assert.equal(circleOf(after, c.circle).radius, before.r, "A's radius is unchanged");
  const [p, q] = [atOf(after, d.corners[0]!), atOf(after, d.corners[1]!)];
  const dist = Math.abs((q[0]! - p[0]!) * (p[1]! - 20) - (p[0]! - 40) * (q[1]! - p[1]!)) / Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!);
  assert.ok(Math.abs(dist - 6) < 1e-4, `B's line now touches A's circle: ${dist}`);
});

test("B being dragged (a corner of it pinned elsewhere) does not move A either", () => {
  const { sc, c, d } = twoSketches();
  const centre = circleOf(sc, c.circle).center;
  const before = [...atOf(sc, centre)];
  const pinned = { ...sc, relations: [...sc.relations, { id: "drag_pin_0", kind: "fixed", parts: [d.corners[0]!] }] } as Scene;
  const moved = { ...pinned, parts: { ...pinned.parts, [d.corners[0]!]: { ...pinned.parts[d.corners[0]!]!, at: [10, 30, 0] } } } as Scene;
  const out = solveScene(moved);
  assert.deepEqual(atOf(out.scene, centre), before, "A's centre has not moved");
  assert.equal(circleOf(out.scene, c.circle).radius, 6);
});

test("A dragged: B follows through its own relation, with A as the reference", () => {
  const { sc, c, d } = twoSketches();
  const centre = circleOf(sc, c.circle).center;
  const pinned = { ...sc, relations: [...sc.relations, { id: "drag_pin_0", kind: "fixed", parts: [centre] }] } as Scene;
  const moved = { ...pinned, parts: { ...pinned.parts, [centre]: { ...pinned.parts[centre]!, at: [40, 40, 0] } } } as Scene;
  const out = solveScene(moved);
  assert.deepEqual(atOf(out.scene, centre), [40, 40, 0], "the dragged circle stays where it was taken");
  const [p, q] = [atOf(out.scene, d.corners[0]!), atOf(out.scene, d.corners[1]!)];
  const dist = Math.abs((q[0]! - p[0]!) * (p[1]! - 40) - (p[0]! - 40) * (q[1]! - p[1]!)) / Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!);
  assert.ok(Math.abs(dist - 6) < 1e-4, `B's line is tangent to A's circle where it now is: ${dist}`);
});
