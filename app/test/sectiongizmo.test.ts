// The cross section plane's mover. Since `in_2179` it is the regular orb of a body's move (arrows along x, y, z and the sphere): the three panes, the rings and the move icon of `in_1129` are gone. A click on an arrow lays
// the plane across that arrow and a second click turns the cut round; the sphere, with a click, puts the plane where a corner, an edge or a face is (`in_1129`, `in_2368`).
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import type { Vec3 } from "../src/math/vec.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { projector, homeCamera, position, basis } from "../src/interaction/camera.ts";
import { gizmoOf } from "../src/interaction/control/handles.ts";
import { sectionNow, doSectionArrow } from "../src/interaction/control/section.ts";
import { frameOf } from "../src/interaction/frame.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 } as never;
function box(): AppState {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 20 } } });
  return { ...createState(s), cam: homeCamera() };
}
const ids = (st: AppState) => gizmoOf(st)!.handles.map((h) => h.id);
const middle = (st: AppState, id: string): [number, number] => {
  const h = gizmoOf(st)!.handles.find((q) => q.id === id)!;
  const pr = projector(st.cam, 800, 600);
  const pts = h.points.map(pr.project);
  return [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length];
};
const click = (st: AppState, [x, y]: [number, number]) => reduce(st, { type: "click", x, y, count: 1, shift: false }, env);

const frame = (st: AppState) => frameOf(st, { w: 800, h: 600 });
const planePart = (st: AppState, ref: string) => scene(st.session).parts[ref] as unknown as { cut?: boolean; flip?: boolean };

test("a selected plane has the regular orb, the three arrows and the sphere: no panes, no rings and no icon that goes between them (`in_2179`)", () => {
  const st = reduce(box(), { type: "runAction", id: "view:section" }, env);
  assert.ok(sectionNow(st), "the plane the menu made is selected");
  assert.deepEqual(ids(st), ["move:x", "move:y", "move:z", "pivot"]);
  assert.ok(!ids(st).some((id) => id.startsWith("pane:") || id.startsWith("rot:")), "the special mover of `in_1129` is gone");
});

test("an arrow of the plane's orb lays the plane across it, where its middle is, the half the arrow points to cut away; the same arrow again turns the cut round (`in_2179`)", () => {
  let st = reduce(box(), { type: "runAction", id: "view:section" }, env);
  const ref = sectionNow(st)!.ref;
  const centre = sectionNow(st)!.centre;
  const k0 = sectionNow(st)!.n.findIndex((v) => Math.abs(v) > 0.5) as 0 | 1 | 2;
  for (const k of [((k0 + 1) % 3) as 0 | 1 | 2, ((k0 + 2) % 3) as 0 | 1 | 2, k0]) {
    st = doSectionArrow(st, k);
    const sec = sectionNow(st);
    assert.ok(sec, "the plane is still selected");
    assert.ok(Math.abs(sec!.n[k]! - 1) < 1e-9, `across ${"xyz"[k]}, its normal the arrow's: ${sec!.n}`);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(sec!.centre[i]! - centre[i]!) < 1e-6, "its middle stays");
    assert.equal(frame(st).sections.length, 1, "it cuts");
    assert.ok(Math.abs(frame(st).sections[0]!.n[k]! - 1) < 1e-9, "the half the arrow points to is cut away");
    assert.ok(!planePart(st, ref).flip);
    st = doSectionArrow(st, k); // (the same arrow again)
    assert.ok(Math.abs(sectionNow(st)!.n[k]! - 1) < 1e-9, "the plane stays across it");
    assert.equal(planePart(st, ref).flip, true);
    assert.ok(Math.abs(frame(st).sections[0]!.n[k]! + 1) < 1e-9, "the other half is cut away");
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(sectionNow(st)!.centre[i]! - centre[i]!) < 1e-6, "its middle stays");
  }
  // a plane whose cutting is switched off stays off: an arrow only lays it across (`in_2704`; it cut again from the first click before)
  let off = reduce(st, { type: "runAction", id: "section:cut" }, env);
  assert.equal(frame(off).sections.length, 0, "not cutting");
  const k1 = ((k0 + 1) % 3) as 0 | 1 | 2;
  off = doSectionArrow(off, k1);
  assert.equal(frame(off).sections.length, 0, "still not cutting");
  assert.equal(planePart(off, ref).cut, false);
  assert.ok(Math.abs(Math.abs(sectionNow(off)!.n[k1]!) - 1) < 1e-9, "and it lies across the arrow clicked");
});

test("a click on an arrow of the plane's orb is that: the plane lies across the arrow clicked, and a second click on it turns the cut round (`in_2179`)", () => {
  let st = reduce(box(), { type: "runAction", id: "view:section" }, env);
  const ref = sectionNow(st)!.ref;
  const k0 = sectionNow(st)!.n.findIndex((v) => Math.abs(v) > 0.5);
  const steps = scene(st.session).steps.length;
  // (one of the two arrows that lie in the plane, the one seen longest on the screen; clicked well out along it, away from the sphere)
  const pr0 = projector(st.cam, 800, 600);
  const seen = (j: number) => { const [a, b] = gizmoOf(st)!.handles.find((h) => h.id === `move:${"xyz"[j]}`)!.points.map(pr0.project); return Math.hypot(b![0] - a![0], b![1] - a![1]); };
  const j = [0, 1, 2].filter((i) => i !== k0).sort((a, b) => seen(b) - seen(a))[0]!;
  const out = (s: AppState): [number, number] => {
    const pr = projector(s.cam, 800, 600);
    const [a, b] = gizmoOf(s)!.handles.find((h) => h.id === `move:${"xyz"[j]}`)!.points.map(pr.project);
    return [a![0] + (b![0] - a![0]) * 0.7, a![1] + (b![1] - a![1]) * 0.7];
  };
  st = click(st, out(st));
  assert.ok(sectionNow(st), "the plane is still selected");
  assert.ok(Math.abs(sectionNow(st)!.n[j]! - 1) < 1e-9, `across ${"xyz"[j]}: ${sectionNow(st)!.n}`);
  assert.equal(st.handleSel, `move:${"xyz"[j]}`, "and the arrow is the one chosen");
  assert.ok(Math.abs(frame(st).sections[0]!.n[j]! - 1) < 1e-9);
  st = click(st, out(st));
  assert.ok(Math.abs(frame(st).sections[0]!.n[j]! + 1) < 1e-9, "the second click turns the cut round");
  assert.equal(planePart(st, ref).flip, true);
  assert.equal(scene(st.session).steps.length, steps, "a view: no step of the body was made");
});

test("the sphere selected, a click on a face of the body lays the plane on it, where it was clicked, and that ends the sphere's mode (`in_1129`, `in_2368`, `in_3499`)", () => {
  let st = reduce(box(), { type: "runAction", id: "view:section" }, env); // (the box is 40 x 20 x 20 from the origin)
  const before = sectionNow(st)!;
  const k = before.n.findIndex((v) => Math.abs(v) > 0.5);
  st = click(st, middle(st, "pivot"));
  assert.equal(st.moverSphere, true, "the sphere is selected");
  // a face of the body that looks at the camera and is not the one the plane is across, clicked on the half of it that is kept (the half the plane's normal points to is cut away), away from its edges and from the orb
  const lo: Vec3 = [0, 0, 0], hi: Vec3 = [40, 20, 20];
  const eye = position(st.cam), f = basis(st.cam).forward;
  const j = [0, 1, 2].filter((i) => i !== k).sort((a, b) => Math.abs(f[b]!) - Math.abs(f[a]!))[0]!;
  const m = [0, 1, 2].find((i) => i !== k && i !== j)!;
  const at = [0, 0, 0];
  at[j] = eye[j]! > before.centre[j]! ? hi[j]! : lo[j]!;
  at[k] = before.centre[k]! - (Math.sign(before.n[k]!) * (hi[k]! - lo[k]!)) / 4;
  at[m] = before.centre[m]! + (hi[m]! - lo[m]!) / 4;
  const c = at as unknown as Vec3;
  st = click(st, projector(st.cam, 800, 600).project(c));
  const sec = sectionNow(st);
  assert.ok(sec, "still selected");
  assert.equal(st.moverSphere, false, "a click that places it ends the mode (`in_3499`)");
  assert.ok(Math.abs(Math.abs(sec!.n[j]!) - 1) < 1e-6, `lying on the face clicked, across ${"xyz"[j]} now (it was across ${"xyz"[k]}): ${sec!.n}`);
  assert.ok(Math.abs(sec!.centre[j]! - c[j]!) < 1e-3, `on that face: ${sec!.centre}`);
  assert.ok(Math.abs(sec!.centre[k]! - c[k]!) < 1 && Math.abs(sec!.centre[m]! - c[m]!) < 1, `its middle where the face was clicked: ${sec!.centre} for ${c}`);
  st = click(st, middle(st, "pivot"));
  assert.equal(st.moverSphere, true, "a click on the sphere selects it again, to put it somewhere else");
  st = click(st, middle(st, "pivot"));
  assert.equal(st.moverSphere, false, "the sphere again lets it go");
});
