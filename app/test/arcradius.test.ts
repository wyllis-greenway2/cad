// The number the arc tool asks for is the radius (`in_3182`, `dec_arc_angle`): the pointer's side of the chord says which way the arc bows, further from the chord than half of it is the longer way round, and a radius
// under half the chord makes nothing and says the least one.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Vec3 } from "../src/math/vec.ts";
import { createSession, scene } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { armTool, arcOf, arcRadiusShort } from "../src/interaction/tools.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { projector, lookStraight, homeCamera } from "../src/interaction/camera.ts";
import { emptyScene } from "../src/operation/scene.ts";
import type { Part, Plane } from "../src/operation/part.ts";

// (drawn figures alone: nothing is asked of the kernel, so it is not started)
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 };
const near = (a: number, b: number, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

/** An arc from (0,0) to (10,0) with the pointer at height `y` and `typed` in its number box. */
const tool = (y: number, typed: string) => ({ ...armTool("arc"), points: [[0, 0, 0], [10, 0, 0]] as Vec3[], cursor: [5, y, 0] as Vec3, typed: [typed, ""] as [string, string] });
const pl = emptyScene().parts[XY] as Plane;
/** How high the arc's middle stands over the chord's. */
const rise = (y: number, typed: string): number => arcOf(pl, tool(y, typed))!.mid[1];

test("in_3182: the typed number is the radius, on the pointer's side, short way or long way round", () => {
  near(rise(2, "13"), 1); // (13 - 12: the centre is 12 from the chord)
  near(rise(-2, "13"), -1);
  near(rise(8, "13"), 25); // (the pointer further out than half the chord: the longer way round)
  near(rise(-8, "13"), -25);
  near(rise(2, "5"), 5); // (half the chord: a half circle)
});

test("in_3182: a radius under half the chord makes no arc and the least one is known", () => {
  assert.equal(arcRadiusShort(tool(2, "4")), 5);
  assert.equal(arcOf(pl, tool(2, "4")), null);
  assert.equal(arcRadiusShort(tool(2, "5")), null);
});

const px = (st: AppState, p: Vec3) => projector(st.cam, env.w, env.h).project(p);
const click = (st: AppState, p: Vec3) => reduce(st, { type: "click", x: px(st, p)[0], y: px(st, p)[1], count: 1, shift: false }, env);
const type = (st: AppState, text: string) => [...text].reduce((t, key) => reduce(t, { type: "typed", key, shift: false }, env), st);
const enter = (st: AppState) => reduce(st, { type: "typed", key: "Enter", shift: false }, env);
const arcs = (st: AppState) => Object.values(scene(st.session).parts).filter((p): p is Extract<Part, { kind: "line" }> => p.kind === "line" && p.origin === "drawn" && !!p.center);
const at = (st: AppState, ref: string) => (scene(st.session).parts[ref as never] as { at: Vec3 }).at;
/** The arc tool with its two ends placed 40 apart and the pointer 8 above the chord. */
function twoEnds(): AppState {
  let st: AppState = { ...createState(createSession(kernel)), cam: { ...lookStraight(homeCamera(), [0, 0, 1], [1, 0, 0]), target: [30, 15, 0] } };
  st = reduce(st, { type: "begin", name: "arc" }, env);
  st = click(click(st, [10, 10, 0]), [50, 10, 0]);
  const [x, y] = px(st, [30, 18, 0]);
  return reduce(st, { type: "hover", x, y }, env);
}

test("in_3182: the box shows the radius, and a typed radius makes that arc and keeps it", () => {
  let st = twoEnds();
  const field = frameOf(st, env).entry!.fields[0]!;
  assert.equal(field.label, "Radius");
  near(Number(field.value), 29, 0.1); // (ends 40 apart, 8 out: (8 x 8 + 20 x 20) / 16)
  st = enter(type(st, "25"));
  assert.equal(arcs(st).length, 1, st.session.message ?? "no arc");
  const arc = arcs(st)[0]!;
  const [c, a] = [at(st, arc.center!), at(st, arc.a)];
  near(Math.hypot(a[0] - c[0], a[1] - c[1]), 25, 0.02);
  near(c[1], -5, 0.02); // (the short way round, bowing to the pointer's side: the centre is 15 the other side of the chord)
  const kept = scene(st.session).relations.filter((r) => r.kind === "radius");
  assert.equal(kept.length, 1, "the typed radius is kept as a dimension");
  near(kept[0]!.value!, 25, 0.02);
  assert.equal(kept[0]!.locked, true);
  st = reduce(st, { type: "undo" }, env);
  assert.equal(arcs(st).length, 0, "one undo takes the arc and its radius back");
  assert.equal(scene(st.session).relations.filter((r) => r.kind === "radius").length, 0);
});

test("in_3182: a radius too small turns the box red, Enter makes nothing and says the least", () => {
  let st = type(twoEnds(), "15");
  assert.equal((frameOf(st, env).entry!.fields[0] as { bad?: boolean }).bad, true);
  st = enter(st);
  assert.equal(arcs(st).length, 0);
  assert.match(st.session.message ?? "", /radius must be 20(\.0+)? mm or more/);
  assert.equal(st.tool?.points.length, 2, "the ends stay, so another radius can be typed");
});
