// The helpful bar (`in_1160`): the icons of what is selected stand in one row with the suggested constraints, icons to the left. A body and a face have no icon of their own in it (`in_2005`, `in_2016`), and neither has a cross section plane (`in_2179`).
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { projector, homeCamera } from "../src/interaction/camera.ts";
import { frameOf } from "../src/interaction/frame.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 } as never;
const frame = (st: AppState) => frameOf(st, { w: 800, h: 600 });
function box(): AppState {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 20 } } });
  return { ...createState(s), cam: homeCamera() };
}
const bodyOf = (st: AppState) => Object.values(scene(st.session).parts).find((p) => p.kind === "body")!.ref;
const select = (st: AppState, refs: string[]): AppState => ({ ...st, session: { ...st.session, click: { ...st.session.click, selection: refs as never } } });
const ids = (st: AppState) => frame(st).bar?.icons.map((i) => i.id) ?? [];

test("nothing selected, no bar; a body selected has no icon of its own either: no eye (`in_2005`), no pencil and no lock (`in_2016`)", () => {
  const st = box();
  assert.equal(frame(st).bar, null);
  const sel = select(st, [bodyOf(st)]);
  assert.deepEqual(ids(sel), [], "its eye and its sketch are on its row in the History list");
});

test("a double click on a body, and a face that is selected, put no lock in the bar (`in_2016`)", () => {
  let st = box();
  const b = bodyOf(st);
  const pr = projector(st.cam, 800, 600);
  const c: [number, number, number] = [32, 5, 20]; // (on the top face, away from the mover that comes up at its middle)
  const [x, y] = pr.project(c);
  st = reduce(st, { type: "click", x, y, count: 1, shift: false }, env);
  st = reduce(st, { type: "click", x, y, count: 2, shift: false }, env);
  assert.deepEqual([...st.session.click.selection], [b], "the double click took the body");
  assert.ok(!ids(st).includes(`body:constraints:${b}`), "no lock in the bar");
  const top = "b/body/f@0,0,1,20";
  assert.ok(scene(st.session).parts[top], "the top face is there");
  st = select(st, [top]);
  assert.ok(!ids(st).some((i) => i.startsWith("body:constraints:")), ids(st).join());
});

test("a plane that is selected has no icons of its own in the bar: its mode, eye, move and delete icons are gone (`in_2179`), and it has none of a body's either", () => {
  const st = reduce(box(), { type: "runAction", id: "view:section" }, env);
  const ref = Object.values(scene(st.session).parts).find((p) => p.kind === "plane" && !!p.section)!.ref;
  assert.deepEqual(st.session.click.selection, [ref], "the plane the menu made is what is selected");
  assert.deepEqual(ids(st), [], "it is moved by the ordinary orb, deleted as any part is, and switched between cutting and not by the bottom bar's button (`section:cut`)");
  assert.ok(!(frame(st).bar?.icons ?? []).some((i) => i.id.startsWith("sheet:")));
});
