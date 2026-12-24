// Equal radius between arcs, and between an arc and a circle (`dec_equal_radius_arcs`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawArc, drawCircle } from "../src/operation/build.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import { lookup } from "../src/operation/scene.ts";
import { pointOf } from "../src/operation/part.ts";

await kernel.init();
const XY = worldRef("XY");
const arc = (s: Session, x: number, r: number): [Session, Ref] => {
  const a = drawArc(scene(s), XY, [x + r, 0, 0], [x, r, 0], [x - r, 0, 0], [0, 0, 1])!;
  return [run(s, a.command), a.line];
};
const radiusOf = (s: Session, ref: Ref): number => {
  const get = lookup(scene(s)), p = scene(s).parts[ref] as { kind: string; radius?: number; a?: Ref; b?: Ref; center?: Ref };
  if (p.kind === "circle") return p.radius!;
  const [c, a, b] = [pointOf(get, p.center!)!, pointOf(get, p.a!)!, pointOf(get, p.b!)!];
  const [ra, rb] = [Math.hypot(a[0] - c[0], a[1] - c[1]), Math.hypot(b[0] - c[0], b[1] - c[1])];
  assert.ok(Math.abs(ra - rb) < 1e-6, "both ends of an arc are the same way from its centre");
  return ra;
};
const relations = (s: Session, parts: Ref[]) => actionsFor(scene(s), parts).filter((a) => a.group === "relation");
const apply = (s: Session, parts: Ref[]): Session => {
  const act = relations(s, parts).find((a) => a.id === "equalRadius");
  assert.ok(act?.enabled, act?.why ?? "Equal radius is not offered");
  const after = run(s, act.run());
  assert.ok(!after.message, after.message ?? "");
  return after;
};

test("two arcs take Equal radius, and it holds", () => {
  let s = createSession(kernel), small: Ref, large: Ref;
  [s, small] = arc(s, 0, 5);
  [s, large] = arc(s, 40, 12);
  const after = apply(s, [small, large]);
  assert.ok(Math.abs(radiusOf(after, small) - radiusOf(after, large)) < 1e-6);
  assert.ok(!relations(s, [small, large]).some((a) => a.id === "equalLength"), "of two arcs, Equal means the radius");
});

test("an arc and a circle take Equal radius, selected in either order", () => {
  for (const circleFirst of [false, true]) {
    let s = createSession(kernel), a: Ref;
    [s, a] = arc(s, 0, 5);
    const c = drawCircle(scene(s), XY, [40, 0, 0], 12);
    s = run(s, c.command);
    const after = apply(s, circleFirst ? [c.circle, a] : [a, c.circle]);
    assert.ok(Math.abs(radiusOf(after, a) - radiusOf(after, c.circle)) < 1e-6);
  }
});
