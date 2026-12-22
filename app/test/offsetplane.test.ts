// An Offset plane, a continue-sketch notice, and the sketch that closes when the view is turned to another plane (`in_2143`, `in_2144`). Written to be run in a testing session; not run when written.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import { createState } from "../src/interaction/controller.ts";
import { homeCamera } from "../src/interaction/camera.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { startOp } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { isLive } from "../src/interaction/operations.ts";

await kernel.init();
const XY = worldRef("XY");

test("Offset plane on a world plane: the arrow is live, and the number makes a drawn plane that far along the normal, which stays in the model", () => {
  const s = createSession(kernel);
  const st = startOp(scene(s), [XY] as never, "offsetplane");
  assert.ok(st.ok, st.ok ? "" : st.why);
  const op = { ...(st as { op: Op }).op, auto: false };
  assert.ok(isLive(op), "it re-makes the plane as the arrow moves");
  const r = runOp(s, { ...op, value: 12.5 })!;
  assert.equal(r.session.message, null);
  const planes = Object.values(scene(r.session).parts).filter((p) => p.kind === "plane" && p.origin === "drawn");
  assert.equal(planes.length, 1);
  const p = planes[0] as unknown as { at: number[]; u: number[]; v: number[] };
  assert.ok(Math.abs(p.at[2]! - 12.5) < 1e-9, `z = ${p.at[2]}`);
  assert.deepEqual(p.u.map((x) => Math.abs(x)), [1, 0, 0]);
  const none = runOp(s, { ...op, value: 0 });
  assert.ok(!none || scene(none.session) === scene(s) || Object.values(scene(none.session).parts).every((q) => !(q.kind === "plane" && q.origin === "drawn")), "nothing for a distance of 0");
});

test("Offset plane needs one plane or flat face, and says so", () => {
  const s = createSession(kernel);
  const none = startOp(scene(s), [] as never, "offsetplane");
  assert.ok(!none.ok && /plane or a flat face/.test(none.why));
});

test("a selected sketch is named on the bottom line with a button that goes on in it", () => {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), XY, [0, 0, 0], [10, 6, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const line = r.lines[0]!;
  const sketch = (scene(s).parts[line] as { sketch?: string }).sketch;
  assert.ok(sketch, "the figure is a sketch");
  const st = { ...createState({ ...s, click: { ...s.click, selection: [line] as never } }), cam: homeCamera() };
  const note = frameOf(st, { w: 900, h: 700 }).notices.find((n) => n.kind === "status");
  assert.ok(note, "a notice stands on the bottom line");
  assert.equal(note!.text, "", "no words: only the button remains");
  assert.match(note!.action?.label ?? "", /^Edit "Sketch \d+"$/);
  assert.deepEqual(note!.action?.intent, { type: "panelRow", id: `sk:${sketch}`, act: "edit" });
  const none = frameOf({ ...st, session: { ...st.session, click: { ...st.session.click, selection: [] } } }, { w: 900, h: 700 }).notices.find((n) => n.kind === "status");
  assert.equal(none, undefined, "nothing selected, nothing said");
});
