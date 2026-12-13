// The planes (sheets) of `in_459`: any number cutting at once. Since `in_2179` a plane is only a frame (found by the pointer at its four edges alone), it has no icons of its own (the four modes, the eye, the move icon and
// the delete icon are gone: cutting or not is the action `section:cut`, deleting is the ordinary Delete) and it is moved by the regular orb, the ordinary move operation.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import type { Vec3 } from "../src/math/vec.ts";
import { add, scale } from "../src/math/vec.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { projector, homeCamera } from "../src/interaction/camera.ts";
import { gizmoOf } from "../src/interaction/control/handles.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { candidatesAt } from "../src/interaction/picking.ts";
import { sectionNow } from "../src/interaction/control/section.ts";
import { pickOpts } from "../src/interaction/control/state.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 } as never;
const frame = (st: AppState) => frameOf(st, { w: 800, h: 600 });
const near = (a: number, b: number, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

function box(): AppState {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 20 } } });
  return { ...createState(s), cam: homeCamera() };
}
const planes = (st: AppState) => Object.values(scene(st.session).parts).filter((p) => p.kind === "plane" && !!p.section);
const drag = (st: AppState, from: Vec3, to: Vec3, steps = 5): AppState => {
  const pr = projector(st.cam, 800, 600);
  const [x0, y0] = pr.project(from);
  const [x1, y1] = pr.project(to);
  let [lx, ly] = [x0, y0];
  for (let k = 1; k <= steps; k++) {
    const x = x0 + ((x1 - x0) * k) / steps;
    const y = y0 + ((y1 - y0) * k) / steps;
    st = reduce(st, { type: "orbit", dx: k === 1 ? x - x0 : x - lx, dy: k === 1 ? y - y0 : y - ly, x, y }, env);
    [lx, ly] = [x, y];
  }
  return reduce(st, { type: "dragEnd" }, env);
};

const select = (st: AppState, refs: string[]): AppState => ({ ...st, session: { ...st.session, click: { ...st.session.click, selection: refs as never } } });

test("the one menu row (Plane / cross section) makes a plane that cuts; another can be made and cut as well, so two cut at once and each is in the picture; each is switched between cutting and not (`in_459`, `in_2179`, `in_2689`)", () => {
  let st = reduce(box(), { type: "runAction", id: "view:section" }, env);
  assert.equal(planes(st).length, 1);
  assert.equal(frame(st).sections.length, 1, "it cuts");
  assert.equal(frame(st).sectionPlanes[0]!.cutting, true);
  const first = sectionNow(st)!.ref;
  st = reduce(st, { type: "escape" }, env);
  assert.equal(sectionNow(st), null, "let go");
  assert.equal(frame(st).sections.length, 1, "and still cutting");
  st = reduce(st, { type: "runAction", id: "view:section" }, env);
  assert.equal(planes(st).length, 2, "a new one, the first stays");
  assert.equal(frame(st).sections.length, 2, "two planes cut together");
  const second = sectionNow(st)!.ref;
  assert.notEqual(second, first, "the new one is the one selected");
  // nothing selected and two planes cutting: the button has no one plane to switch
  const both = reduce(st, { type: "escape" }, env);
  assert.equal(frame(reduce(both, { type: "runAction", id: "section:cut" }, env)).sections.length, 2);
  // the plane that is selected no longer cuts; the other still does, and both are still in the picture
  st = reduce(st, { type: "runAction", id: "section:cut" }, env);
  assert.equal(frame(st).sections.length, 1);
  assert.equal(frame(st).sectionPlanes.length, 2);
  assert.equal(frame(st).sectionPlanes.find((p) => p.ref === second)!.cutting, false);
  assert.equal(frame(st).sectionPlanes.find((p) => p.ref === first)!.cutting, true);
  // and cuts again
  assert.equal(frame(reduce(st, { type: "runAction", id: "section:cut" }, env)).sections.length, 2);
  // nothing selected and one plane cutting: the button is that plane's
  st = reduce(st, { type: "escape" }, env);
  st = reduce(st, { type: "runAction", id: "section:cut" }, env);
  assert.equal(frame(st).sections.length, 0, "the only plane that was cutting stops");
  assert.equal(frame(st).sectionPlanes.filter((p) => p.cutting).length, 0);
  assert.equal(planes(st).length, 2, "both planes are still in the part");
});

test("a plane is nothing but its frame: the pointer finds it at the four edges of its square and not inside it, cutting or not (`in_2179`)", () => {
  let st = reduce(box(), { type: "runAction", id: "view:section" }, env);
  const ref = planes(st)[0]!.ref;
  const off = reduce(reduce(st, { type: "runAction", id: "section:cut" }, env), { type: "escape" }, env); // (the plane alone, not cutting)
  st = reduce(st, { type: "escape" }, env);
  const sec = planes(st)[0] as unknown as { at: Vec3; u: Vec3; v: Vec3; extent: number };
  const on = (a: number, b: number): Vec3 => add(add(sec.at, scale(sec.u, sec.extent * a)), scale(sec.v, sec.extent * b)) as Vec3;
  const inside: Vec3[] = [];
  for (let i = 3; i <= 7; i++) for (let j = 3; j <= 7; j++) inside.push(on(i / 10, j / 10)); // (points over the middle of the square, well away from its edges)
  const edges: Vec3[] = [on(0.5, 0), on(1, 0.5), on(0.5, 1), on(0, 0.5), on(0.2, 0), on(1, 0.8)]; // (points on its four edges)
  const found = (s: AppState, q: Vec3): boolean => { const pr = projector(s.cam, 800, 600); const [x, y] = pr.project(q); return candidatesAt(scene(s.session), pr.view(x, y), pickOpts(s)).some((c) => c.ref === ref); };
  for (const s of [st, off]) {
    assert.equal(frame(s).sectionPlanes.length, 1, "its frame is in the picture");
    assert.equal(edges.filter((q) => found(s, q)).length, edges.length, "on an edge of its square the plane is under the pointer");
    assert.equal(inside.filter((q) => found(s, q)).length, 0, "inside the frame it is not: what is there is whatever is behind");
  }
});

test("the plane has the regular orb; the arrow along its normal moves it (no step of the body is made), and a number typed for an arrow sets where it stands along that axis (`in_2179`, `in_2186`)", () => {
  const st = reduce(box(), { type: "runAction", id: "view:section" }, env);
  const sec = sectionNow(st)!;
  const steps = scene(st.session).steps.length;
  const k = sec.n.findIndex((v) => Math.abs(v) > 0.5);
  const g = gizmoOf(st)!;
  assert.deepEqual(g.handles.map((h) => h.id), ["move:x", "move:y", "move:z", "pivot"], "the mover a body has: no panes, no rings, no arrow of its own");
  const [, tip] = g.handles.find((h) => h.id === `move:${"xyz"[k]}`)!.points; // (the arrow along the axis the plane is across: it moves it along its normal)
  const dir = [0, 0, 0].map((_, i) => (i === k ? 8 : 0)) as unknown as Vec3;
  const before = sec.centre[k]!;
  const moved = drag(st, tip!, add(tip!, dir), 6);
  assert.ok(Math.abs(sectionNow(moved)!.centre[k]! - before) > 3, `${sectionNow(moved)!.centre[k]} from ${before}`);
  assert.equal(scene(moved.session).steps.length, steps, "nothing was made");
  assert.equal(planes(moved).length, 1, "the same plane, moved");
  // a number on the bubble of the arrow along its normal: how far along that axis the plane stands
  const typed = reduce({ ...st, handleSel: `move:${"xyz"[k]}` }, { type: "entry", field: k, text: "5" }, env);
  near(sectionNow(typed)!.centre[k]!, 5);
  // and on another arrow, which slides the plane in itself
  const m = (k + 1) % 3;
  const slid = reduce({ ...st, handleSel: `move:${"xyz"[m]}` }, { type: "entry", field: m, text: "17" }, env);
  near(sectionNow(slid)!.centre[m]!, 17);
  near(sectionNow(slid)!.centre[k]!, before);
  assert.equal(scene(slid.session).steps.length, steps, "nothing was made");
});

test("a sketch can be started on a sheet like on any face, and a sheet is saved with the part, whether it cuts and all (`in_459`, `in_2179`)", () => {
  let st = reduce(box(), { type: "runAction", id: "view:section" }, env);
  const ref = sectionNow(st)!.ref;
  const saved = JSON.parse(JSON.stringify(scene(st.session).parts[ref]));
  assert.equal(saved.section, true, "the plane is in the part, so in the file");
  assert.equal(saved.cut, true, "and that it cuts");
  assert.ok(!("hidden" in saved) && !("mode" in saved), "it has no mode and is never invisible (`in_2179`)");
  const off = reduce(st, { type: "runAction", id: "section:cut" }, env);
  assert.ok(!JSON.parse(JSON.stringify(scene(off.session).parts[ref])).cut, "a plane that no longer cuts is saved so");
  st = reduce(st, { type: "begin", name: "rect" }, env);
  assert.ok(st.tool, "the rectangle tool is on with the sheet selected");
});

test("a plane is deleted as any part is, by the Delete action (one step, undo brings it back), and one the pointer is on is hovered (`in_470`, `in_2179`)", () => {
  let st = reduce(box(), { type: "runAction", id: "view:section" }, env);
  const ref = sectionNow(st)!.ref;
  st = reduce(st, { type: "escape" }, env);
  const hov = { ...st, session: { ...st.session, hover: ref } };
  assert.equal(frame(hov).highlight.hover, ref, "a plane the pointer is over is hovered like any part");
  assert.equal(frame(hov).sectionPlanes[0]!.hover, true, "and its frame is told so");
  assert.ok(!frame(st).sectionPlanes[0]!.hover);
  const gone = reduce(select(st, [ref]), { type: "runAction", id: "delete" }, env);
  assert.equal(planes(gone).length, 0);
  assert.equal(frame(gone).sectionPlanes.length, 0);
  assert.equal(frame(gone).sections.length, 0, "and it cuts nothing");
  assert.equal(planes(reduce(gone, { type: "undo" }, env)).length, 1, "undo brings it back");
});
