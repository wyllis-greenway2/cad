// The pointer on a sketch's name in the view (or the name's icons) lights all the sketch's lines and circles (`in_3322`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { drawSquaredRectangle, drawCircle } from "../src/operation/build.ts";

// (drawn figures alone: nothing is asked of the kernel, so it is not started)
/** What the view is told to light as "what a row is about". */
const listed = (st: AppState): Ref[] => [...((frameOf(st, { w: 800, h: 600 }).highlight as { listed?: readonly Ref[] }).listed ?? [])].sort();

test("in_3322: a hovered sketch name lights every line and circle of that sketch and nothing of another, with no list open", () => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), worldRef("XY"), [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const inside = drawCircle(scene(s), worldRef("XY"), [5, 5, 0], 2);
  s = run(s, inside.command);
  const other = drawCircle(scene(s), worldRef("XZ"), [40, 0, 40], 5);
  s = run(s, other.command);
  const k = (ref: Ref) => scene(s).parts[ref]!.sketch!;
  assert.equal(k(inside.circle), k(r.lines[0]!), "one sketch: the rectangle and the circle on its plane");
  assert.notEqual(k(other.circle), k(r.lines[0]!), "and another");

  const st = createState(s);
  assert.equal(st.panel, null);
  assert.deepEqual(listed(st), [], "nothing hovered, nothing lit");
  assert.deepEqual(listed({ ...st, nameHover: k(r.lines[0]!) }), [...r.lines, inside.circle].sort());
  assert.deepEqual(listed({ ...st, nameHover: k(other.circle) }), [other.circle]);
});
