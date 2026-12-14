// A cross section plane is the app's reference plane (`in_2704`, `dec_sheet_planes`): its cutting is switched on and off by its own button and by nothing else, and with the plane chosen (a click on its border) a
// sketch is opened on it. The sketch is drawn on a plane of its own that names the section plane it was made from (`Plane.from`); when the section plane is moved or turned (`placePlane`) that plane and what is drawn
// on it go with it in the same command; when the section plane is deleted they stay where they were, tied to nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import type { Vec3 } from "../src/math/vec.ts";
import { add, sub, scale, dot, cross } from "../src/math/vec.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { drawRectangle, drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import type { Plane } from "../src/operation/part.ts";
import { homeCamera } from "../src/interaction/camera.ts";
import { sectionNow, doSectionArrow, placeSection, sketchPlaneOnSection, planeOfTool } from "../src/interaction/control/section.ts";
import { frameOf } from "../src/interaction/frame.ts";

await kernel.init();
const env = { w: 800, h: 600, now: 0 } as never;
function box(): AppState {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), worldRef("XY"), [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 20 } } });
  return { ...createState(s), cam: homeCamera() };
}
/** A body with a cross section plane on it, the plane selected (as after a click on its border). */
const withPlane = (): AppState => reduce(box(), { type: "runAction", id: "view:section" }, env);
const act = (st: AppState, id: string): AppState => reduce(st, { type: "runAction", id }, env);
const plane = (s: Session, ref: Ref): Plane => scene(s).parts[ref] as Plane;
const middle = (p: Plane): Vec3 => add(p.at, scale(add(p.u, p.v), (p.extent ?? 0) / 2));
const cornersOn = (s: Session, pl: Ref): Vec3[] => Object.values(scene(s).parts).filter((p) => p.kind === "corner" && p.plane === pl).map((p) => (p as { at: Vec3 }).at);
const near = (a: Vec3, b: Vec3, tol = 1e-9): boolean => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol;
const tiedTo = (s: Session, sec: Ref): Plane[] => Object.values(scene(s).parts).filter((p): p is Plane => p.kind === "plane" && p.from === sec);
/** The section plane of `st` with a 4 by 3 rectangle sketched on it: the session, the section plane and the plane the sketch is on. */
function sketched(): { s: Session; sec: Ref; on: Ref } {
  const st = withPlane();
  const sec = sectionNow(st)!.ref;
  const got = sketchPlaneOnSection(scene(st.session), sec)!;
  let s = run(st.session, got.command!);
  const pl = plane(s, got.plane);
  s = run(s, drawRectangle(scene(s), got.plane, pl.at, add(pl.at, add(scale(pl.u, 4), scale(pl.v, 3))), pl.u, pl.v).command);
  return { s, sec, on: got.plane };
}

test("[in_2704] the plane a sketch on a cross section plane is drawn on lies on it, at its middle, and names it; asked for again, it is the same plane", () => {
  const st = withPlane();
  const sec = sectionNow(st)!.ref;
  const got = sketchPlaneOnSection(scene(st.session), sec)!;
  assert.ok(got.command, "none yet: one is made");
  const s = run(st.session, got.command!);
  const [p, q] = [plane(s, sec), plane(s, got.plane)];
  assert.equal(q.from, sec, "the tie: the name of the section plane it was made from");
  assert.ok(!q.section && q.extent === undefined, "an ordinary plane to draw on, not a second section plane");
  assert.ok(near(q.at, middle(p)), "at the middle of the section plane's square");
  assert.ok(near(q.u, p.u) && near(q.v, p.v), "lying as it lies");
  assert.deepEqual(sketchPlaneOnSection(scene(s), sec), { plane: got.plane, command: null }, "the one that is there is used again");
  assert.equal(sketchPlaneOnSection(scene(s), got.plane), null, "only a cross section plane gives one");
});

test("[in_2704] a sketch on a cross section plane goes with the plane when it is moved, and stays put when only its cutting is switched", () => {
  const { s: s0, sec, on } = sketched();
  const p0 = plane(s0, sec), n = cross(p0.u, p0.v);
  const before = cornersOn(s0, on);
  assert.equal(before.length, 4);
  // only the cut switched: nothing moves
  const off = run(s0, { type: "placePlane", ref: sec, at: p0.at, u: p0.u, v: p0.v, cut: false });
  assert.equal(plane(off, sec).cut, false);
  assert.deepEqual(cornersOn(off, on), before);
  assert.deepEqual(plane(off, on).at, plane(s0, on).at);
  // moved 5 along its normal: the sketch's plane and every corner of the sketch move 5 the same way
  const moved = run(off, { type: "placePlane", ref: sec, at: add(p0.at, scale(n, 5)), u: p0.u, v: p0.v });
  assert.ok(near(plane(moved, on).at, add(plane(s0, on).at, scale(n, 5))));
  cornersOn(moved, on).forEach((c, i) => assert.ok(near(c, add(before[i]!, scale(n, 5))), `corner ${i} went with the plane`));
  assert.equal(plane(moved, sec).cut, false, "and the cutting stays off");
});

test("[in_2704] a sketch on a cross section plane turns with the plane: it stays in the plane, the same distance from its middle", () => {
  const { s: s0, sec, on } = sketched();
  const p0 = plane(s0, sec), n = cross(p0.u, p0.v), mid = middle(p0), e = p0.extent!;
  const before = cornersOn(s0, on);
  // a quarter turn about its own u, through its middle: v goes to the old normal
  const turned = run(s0, { type: "placePlane", ref: sec, at: sub(mid, scale(add(p0.u, n), e / 2)), u: p0.u, v: n });
  const p1 = plane(turned, sec), n1 = cross(p1.u, p1.v), q1 = plane(turned, on);
  assert.ok(near(middle(p1), mid), "the plane turned about its middle");
  assert.ok(Math.abs(Math.abs(dot(cross(q1.u, q1.v), n1)) - 1) < 1e-9, "the sketch's plane is parallel to the section plane");
  assert.ok(Math.abs(dot(sub(q1.at, mid), n1)) < 1e-9, "and lies on it");
  cornersOn(turned, on).forEach((c, i) => {
    assert.ok(Math.abs(dot(sub(c, mid), n1)) < 1e-9, `corner ${i} is in the turned plane`);
    const was = sub(before[i]!, mid);
    assert.ok(near(sub(c, mid), add(scale(p1.u, dot(was, p0.u)), scale(p1.v, dot(was, p0.v)))), `corner ${i} is where it was on the plane`);
  });
});

test("[in_2704] when the cross section plane is deleted the sketch on it stays where it was, a free sketch tied to nothing", () => {
  const { s: s0, sec, on } = sketched();
  const before = cornersOn(s0, on), at = plane(s0, on).at;
  const gone = run(s0, { type: "deletePart", ref: sec });
  assert.ok(!(sec in scene(gone).parts), "the section plane is gone");
  assert.ok(on in scene(gone).parts, "the plane of the sketch stays");
  assert.equal(plane(gone, on).from, undefined, "tied to nothing");
  assert.deepEqual(plane(gone, on).at, at);
  assert.deepEqual(cornersOn(gone, on), before);
});

test("[in_2704] with a cross section plane chosen, Sketch on this plane opens a sketch on it; the plane goes on cutting, or not, as it was set", () => {
  for (const cutting of [true, false]) {
    let st = withPlane();
    const sec = sectionNow(st)!.ref;
    if (!cutting) st = act(st, "section:cut");
    assert.equal(!!plane(st.session, sec).cut, cutting);
    const bar = frameOf(st, { w: 800, h: 600 }).notices.find((x) => x.kind === "status");
    assert.equal(bar?.action?.icon, "sketch", "the plane's one button in the bar is the sketch icon, no cut switch (`in_2816`)");
    assert.equal(bar?.text, "");
    assert.equal(bar?.also, undefined);
    st = act(st, "section:sketch");
    const sel = st.session.click.selection;
    assert.equal(sel.length, 1);
    assert.equal(plane(st.session, sel[0]!).from, sec, "what is selected now is the plane of the sketch, tied to the section plane");
    assert.equal(st.sketchOn?.ref, sel[0], "sketch mode is on, on that plane");
    assert.equal(!!plane(st.session, sec).cut, cutting, "the cutting is as it was");
    assert.equal(tiedTo(st.session, sec).length, 1);
  }
});

test("[in_2704] the ring's pencil with a cross section plane chosen draws on it, and on the same plane each time; a drawing tool begun in that sketch is on that plane", () => {
  let st = withPlane();
  const sec = sectionNow(st)!.ref;
  const pencil = act(st, "sketch:open");
  const on = pencil.session.click.selection[0]!;
  assert.equal(plane(pencil.session, on).from, sec);
  assert.equal(pencil.sketchOn?.ref, on);
  // the section plane chosen again (a click on its border), then the pencil again: the same plane of the sketch, no second one
  st = { ...pencil, sketchOn: null, session: { ...pencil.session, click: { ...pencil.session.click, selection: [sec] } } };
  st = act(st, "sketch:open");
  assert.equal(st.sketchOn?.ref, on);
  assert.equal(tiedTo(st.session, sec).length, 1, "one plane for the sketches of this section plane");
  st = act(st, "tool:line");
  assert.equal(st.tool?.kind, "line");
  assert.equal(planeOfTool(st), on, "the tool is on the plane of the sketch");
});

test("[in_2704] a drawing tool begun with a cross section plane only selected is not taken onto it: nothing is made, and it waits for a click as it did (after review)", () => {
  // the plane is selected the moment it is made: Cross section, a drawing tool, a click on the cut face is a sketch of the cut face, not a sketch that moves with the plane
  const st0 = withPlane();
  const sec = sectionNow(st0)!.ref;
  const cursor = st0.session.history.cursor;
  const st = act(st0, "tool:rect");
  assert.equal(st.tool?.kind, "rect");
  assert.equal(tiedTo(st.session, sec).length, 0, "no plane was made on the section plane");
  assert.equal(st.session.history.cursor, cursor, "and no step in the undo list");
  assert.equal(planeOfTool(st), null, "the tool has no plane yet: the surface clicked gives it one");
});

test("[in_2704] one shape of two on a cross section plane, moved by itself, keeps the tie: it still goes with the plane (after review)", () => {
  const { s: s0, sec, on } = sketched();
  // a second rectangle on the same plane, then the first one moved 2 along the plane's u by the Move tool's command
  const pl = plane(s0, on);
  const first = Object.values(scene(s0).parts).filter((p) => p.origin === "drawn" && p.plane === on && p.kind !== "face").map((p) => p.ref);
  const s1 = run(s0, drawRectangle(scene(s0), on, add(pl.at, scale(pl.u, 10)), add(pl.at, add(scale(pl.u, 14), scale(pl.v, 3))), pl.u, pl.v).command);
  const split = `d/${nextId(scene(s1), "p")}.c0` as Ref;
  const s2 = run(s1, { type: "transformFigure", parts: first, plane: on, newPlane: split, turns: [], pivot: pl.at, translate: scale(pl.u, 2) });
  assert.ok(split in scene(s2).parts, "the moved shape is on a plane of its own (the other shape stays on the first)");
  assert.equal(plane(s2, split).from, sec, "which names the section plane, as the plane it came off does");
  assert.equal(plane(s2, on).from, sec);
  // the section plane moved 5 along its normal: both shapes go with it
  const p0 = plane(s2, sec), n = cross(p0.u, p0.v);
  const [a0, b0] = [cornersOn(s2, split), cornersOn(s2, on)];
  assert.equal(a0.length, 4);
  assert.equal(b0.length, 4);
  const moved = run(s2, { type: "placePlane", ref: sec, at: add(p0.at, scale(n, 5)), u: p0.u, v: p0.v });
  cornersOn(moved, split).forEach((c, i) => assert.ok(near(c, add(a0[i]!, scale(n, 5))), `the moved shape's corner ${i} went with the plane`));
  cornersOn(moved, on).forEach((c, i) => assert.ok(near(c, add(b0[i]!, scale(n, 5))), `the other shape's corner ${i} went with the plane`));
});

test("[in_2704] a selected cross section plane is drawn where it is stored: its border does not jump when it is selected, on a slant too (after review)", () => {
  let st = withPlane();
  const sec = sectionNow(st)!.ref;
  const border = (t: AppState): Vec3[] => frameOf(t, { w: 800, h: 600 }).sectionPlanes.find((q) => q.ref === sec)!.corners;
  const stored = (t: AppState): Vec3[] => { const p = plane(t.session, sec), e = p.extent!; return [p.at, add(p.at, scale(p.u, e)), add(add(p.at, scale(p.u, e)), scale(p.v, e)), add(p.at, scale(p.v, e))]; };
  // put on a slant (as the sphere puts it on a slanted face): the square is turned the short way, which is not the square made afresh from the new normal
  const k = Math.SQRT1_2;
  for (const n of [[k, k, 0], [0.6, 0, 0.8], [0, -k, k]] as Vec3[]) {
    st = placeSection(st, sectionNow(st)!.centre, n);
    const live = sectionNow(st)!;
    assert.ok(Math.abs(dot(live.n, n) - 1) < 1e-9, "the plane lies as it was put");
    const sel = border(st);
    stored(st).forEach((c, i) => assert.ok(near(sel[i]!, c, 1e-6), `selected: corner ${i} is the stored one`));
    const off = border({ ...st, session: { ...st.session, click: { ...st.session.click, selection: [] } } });
    off.forEach((c, i) => assert.ok(near(c, sel[i]!, 1e-6), `corner ${i} is in the same place selected or not`));
    assert.ok(near(live.u, plane(st.session, sec).u) && near(live.v, plane(st.session, sec).v), "and the live plane has the stored u and v");
  }
});

test("[in_2704] an arrow of the orb laying the plane across it takes the sketch on the plane along", () => {
  let st = withPlane();
  const sec = sectionNow(st)!.ref;
  const got = sketchPlaneOnSection(scene(st.session), sec)!;
  let s = run(st.session, got.command!);
  const pl = plane(s, got.plane);
  s = run(s, drawRectangle(scene(s), got.plane, pl.at, add(pl.at, add(scale(pl.u, 4), scale(pl.v, 3))), pl.u, pl.v).command);
  st = { ...st, session: { ...s, click: { ...s.click, selection: [sec] } } };
  const k0 = sectionNow(st)!.n.findIndex((x) => Math.abs(x) > 0.5), k = ((k0 + 1) % 3) as 0 | 1 | 2;
  const mid = sectionNow(st)!.centre;
  st = doSectionArrow(st, k);
  const n1 = sectionNow(st)!.n;
  assert.ok(Math.abs(Math.abs(n1[k]!) - 1) < 1e-9, "the plane lies across the arrow");
  const corners = cornersOn(st.session, got.plane);
  assert.equal(corners.length, 4);
  for (const c of corners) assert.ok(Math.abs(dot(sub(c, mid), n1)) < 1e-9, "the sketch is in the plane as it now lies");
});

// A cross section that names the bodies it cuts (`Plane.bodies`, `in_2816`): the sheet carries the names, a body that is not named is not cut by it, and a sheet with no list (a file made before) cuts every body.
// (written by reading, to be run in a testing session)
import { cuttingSheets, sheetCuts } from "../src/operation/cutface.ts";
test("a cross section plane that names bodies cuts only those; one with no list cuts all (`in_2816`)", () => {
  const s = box();
  const sc = scene(s.session);
  const some = { ref: "p/x" as Ref, kind: "plane", origin: "drawn", plane: null, movable: true, section: true, cut: true, extent: 10, at: [0, 0, 0] as Vec3, u: [1, 0, 0] as Vec3, v: [0, 1, 0] as Vec3 } as Plane;
  const named = cuttingSheets({ ...sc, parts: { ...sc.parts, [some.ref]: { ...some, bodies: ["x_a"] } } });
  assert.deepEqual(named.map((h) => h.bodies), [["x_a"]]);
  assert.ok(sheetCuts(named[0]!, "x_a") && !sheetCuts(named[0]!, "x_b"), "the named body is cut, another is not");
  const old = cuttingSheets({ ...sc, parts: { ...sc.parts, [some.ref]: some } });
  assert.equal(old[0]!.bodies, undefined);
  assert.ok(sheetCuts(old[0]!, "x_b"), "a plane with no list cuts every body");
});
