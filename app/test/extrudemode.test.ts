// An extrusion onto bodies says when it is made whether it adds a piece of its own, joins a body it touches, or cuts, and the step keeps it (`in_295`); the axis button nearest the view lights as the view comes round to it.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { loopFaceRef } from "../src/operation/loops.ts";
import { consumed } from "../src/operation/ownership.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { facingOf } from "../src/interaction/frame.ts";
import { homeCamera, lookStraight } from "../src/interaction/camera.ts";

await kernel.init();
const XY = worldRef("XY");
const sketch = (s: Session, x: number, y: number) => { const r = drawSquaredRectangle(scene(s), XY, [x, y, 0], [x + 10, y + 10, 0], [1, 0, 0], [0, 1, 0]); return { s: run(s, r.command), face: loopFaceRef(r.lines), lines: r.lines }; };
function pull(s: Session, face: string): Session {
  const st = startOp(scene(s), [face as never], "extrude");
  if (!st.ok) throw new Error("no extrude");
  const r = runOp(s, { ...st.op, value: 10 });
  assert.ok(r && !r.session.message, r ? String(r.session.message) : "no run");
  return r!.session;
}
const consumedSet = (s: Session) => consumed(scene(s));
/** whether a piece of the plane's drawing lies on the first box (0 to 10 each way) */
const inside = (f: { corners: string[] }, s: Session): boolean => f.corners.length > 0 && f.corners.every((c) => { const at = (scene(s).parts[c as never] as { at?: number[] } | undefined)?.at; return !!at && at[0]! <= 10 + 1e-6 && at[1]! <= 10 + 1e-6; });
const modes = (s: Session) => scene(s).steps.filter((x) => x.type === "extrude").map((x) => x.params.mode);

test("an extrusion that stands apart from the body is stored as a piece of its own, one that touches it as joined (`in_295`)", () => {
  let s = createSession(kernel);
  const a = sketch(s, 0, 0); s = pull(a.s, a.face);
  const b = sketch(s, 40, 0); s = pull(b.s, b.face);
  const c = sketch(s, 10, 0); s = pull(c.s, c.face); // (against the first one's side)
  assert.deepEqual(modes(s), [undefined, "new", "add"]); // (the first has nothing to be added to: its mode is not stored)
});

test("the frame says which axis the view is nearest to, and how squarely, as the view comes round to it (`in_295`; its button shows it by a ring in its edge, `in_2153`)", () => {
  const home = facingOf(homeCamera());
  assert.ok(home.strength < 0.6, "at the home view no axis is near");
  const top = facingOf(lookStraight(homeCamera(), [0, 0, 1], [1, 0, 0]));
  assert.deepEqual([top.axis, top.sign], ["Z", 1]);
  assert.ok(top.strength > 0.99);
  const under = facingOf(lookStraight(homeCamera(), [0, 0, 1], [1, 0, 0], -1));
  assert.deepEqual([under.axis, under.sign], ["Z", -1]);
});

test("an extrusion that goes into the body is stored as a cut, and the body is smaller for it (`in_298`)", () => {
  let s = createSession(kernel);
  const a = sketch(s, 0, 0); s = pull(a.s, a.face); // (a box 10 by 10 by 10)
  const volume = (x: Session) => Object.values(scene(x).parts).reduce((t, p) => t + (p.kind === "body" ? (p.volume ?? 0) : 0), 0);
  const before = volume(s);
  // a second figure on the same plane, half on the body: the body's edges cut it into the piece that is on the body and the piece beside it (`in_1360`); the piece on the body is pulled into it
  const b = sketch(s, 5, 5);
  const piece = Object.values(scene(b.s).parts).find((p) => p.kind === "face" && p.origin === "drawn" && !!p.pieces && !consumedSet(b.s).has(p.ref) && inside(p as never, b.s));
  assert.ok(piece, "a piece of the second figure lies on the body");
  s = pull(b.s, piece!.ref);
  assert.deepEqual(modes(s), [undefined, "cut"]);
  assert.ok(volume(s) < before - 1);
});
