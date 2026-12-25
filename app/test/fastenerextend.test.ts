// The Fastener tool extended (`dec_feature_fastener_tool`, `in_2704`): the standard's numbers as defaults and each typed over, one fastener placed by a click with its two typed distances and its snaps, a face whose outline is a whole circle.
// Written to be run later (no test is run in the session that writes it).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { typedLength, units } from "../src/shared/units.ts";
import { settings } from "../src/shared/settings.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawCircle, drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId, figureParams } from "../src/operation/scene.ts";
import { pathOf, circlePath } from "../src/operation/pathrepeat.ts";
import { holeNumbers, holeStandard, receiverProfile, receiverProblem, receiverLabel, sinkDepth, seatDepth, washerTop, SINK_ANGLE_RANGE } from "../src/operation/fasteners.ts";
import { cutReceiver, receiverPlan, receiverStart, receiverContext, ownOf, ownNote, hasOwn, standardHole, standardHoleText, fitChoices, oneMoveTo, oneSnapAt, receiverSurface } from "../src/interaction/addpart.ts";
import type { ReceiverValues } from "../src/interaction/addpart.ts";
import { edgeLines, distanceFrom, moveToDistance, holeSnap, insideMesh, pressTravel, MIDDLE_ACROSS, MIDDLE_UP } from "../src/interaction/holeone.ts";
import { holeLines } from "../src/interaction/holepreview.ts";

await kernel.init();
const XY = worldRef("XY");
const select = (s: Session, refs: string[]): Session => ({ ...s, click: { ...s.click, selection: refs as never } });
const vals = (o: Partial<ReceiverValues> = {}): ReceiverValues => ({ ...receiverStart(), kind: "clearance", size: "M4", fit: "medium", ...o });
const volumes = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body").map((p) => (p as { volume?: number }).volume ?? 0);
const near = (a: number, b: number, tol = 0.002) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} against ${b}`);
const close = (a: readonly number[], b: readonly number[], tol = 1e-6) => assert.ok(a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= tol), `${JSON.stringify(a)} against ${JSON.stringify(b)}`);
const cyl = (d: number, h: number) => Math.PI * (d / 2) ** 2 * h;
/** a 100 x 60 x 8 block with its top face selected */
const block = (): Session => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [100, 60, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 8 } } });
  return select(s, [Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.ref.endsWith("0,0,1,8"))!.ref]);
};
const V = 100 * 60 * 8;
/** a round post, radius 10 and 40 high, standing on the ground plane */
const post = (): { s: Session; wall: string; top: string } => {
  let s = createSession(kernel);
  const c = drawCircle(scene(s), XY, [0, 0, 0], 10);
  s = run(s, c.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: [c.circle], params: { depth: 40, ...figureParams([{ outer: [c.circle], holes: [] }]) } } });
  const faces = Object.values(scene(s).parts).filter((p) => p.kind === "plane" && p.origin === "body");
  return { s, wall: faces.find((p) => p.kind === "plane" && !!(p.curved || p.round))!.ref, top: faces.find((p) => p.ref.endsWith("0,0,1,40"))!.ref };
};
const plan = (s: Session, v: ReceiverValues) => { const p = receiverPlan(s, v); assert.ok(p.ok, p.ok ? "" : p.error); return p.value; };

// ---- the standard's numbers are the defaults, and each can be typed over ----
test("in_2704: the defaults of a hole are the standard's numbers for the size and the fit", () => {
  assert.deepEqual(holeStandard("M4", "medium"), { hole: 4.5, tap: 3.3, thread: 4, pitch: 0.7, boreDiameter: 7.72, boreDepth: 4, sinkDiameter: 8.96, sinkAngle: 90 });
  assert.equal(holeStandard("M4", "fine").hole, 4.3);
  assert.equal(holeStandard("M8", "coarse").hole, 10);
  assert.deepEqual(holeNumbers("M4", "medium"), holeStandard("M4", "medium"), "with nothing typed the hole is the standard's");
});
test("in_2704: a typed number stands in place of the standard's one, and the others stay the standard's", () => {
  const n = holeNumbers("M4", "medium", undefined, false, { hole: 5.2 });
  assert.equal(n.hole, 5.2);
  assert.deepEqual({ ...n, hole: 4.5 }, holeStandard("M4", "medium"));
});
test("in_2704: a typed thread diameter or pitch moves the tap drill with it (the diameter less the pitch), and a typed tap drill is taken as it is", () => {
  assert.equal(holeNumbers("M8", "medium", undefined, false, { pitch: 1 }).tap, 7, "M8 x 1, a fine thread");
  assert.equal(holeNumbers("M8", "medium", undefined, false, { thread: 10, pitch: 1.5 }).tap, 8.5, "a thread the table has no size for");
  assert.equal(holeNumbers("M8", "medium", undefined, false, { pitch: 1, tap: 7.1 }).tap, 7.1);
  assert.equal(holeNumbers("M8", "medium").tap, 6.75, "nothing typed: the chart's drill");
});
test("in_2704: a number typed for another type of hole is kept out of this one: a hole diameter does nothing to a hole to tap", () => {
  assert.deepEqual(receiverProfile("tapped", "M4", "medium", 6, undefined, undefined, false, { hole: 9 }), receiverProfile("tapped", "M4", "medium", 6));
  assert.equal(receiverLabel("tapped", "M4", { hole: 9 }), "Tapped hole M4");
  assert.equal(receiverLabel("clearance", "M4", { hole: 9 }), "Clearance hole M4 (typed sizes)");
  assert.equal(receiverLabel("clearance", "M4"), "Clearance hole M4");
});
test("in_2704: the side view follows the typed numbers: the hole, the counterbore, and a countersink at its typed angle", () => {
  assert.equal(Math.max(...receiverProfile("clearance", "M4", "medium", 6, undefined, undefined, false, { hole: 6 }).map((p) => p[0])), 3);
  const bore = receiverProfile("counterbore", "M4", "medium", 10, undefined, undefined, false, { boreDiameter: 9, boreDepth: 2.5 });
  assert.deepEqual(bore[2], [4.5, -2.5]);
  assert.deepEqual(bore[3], [2.25, -2.5]);
  const sink = receiverProfile("countersunk", "M4", "medium", 10, undefined, undefined, false, { sinkDiameter: 10, sinkAngle: 120 });
  near(-sink[3]![1], (5 - 2.25) / Math.tan(Math.PI / 3), 1e-9); // (a wider cone is shallower)
  const usual = receiverProfile("countersunk", "M4", "medium", 10);
  assert.equal(-usual[3]![1], 8.96 / 2 - 2.25, "at 90 degrees the cone goes as deep as it is wide, exactly");
  assert.equal(sinkDepth({ sinkDiameter: 10, sinkAngle: 90 }, 2), 3);
});
test("in_2704: typed numbers that make no hole are refused with a reason", () => {
  const bad = (kind: Parameters<typeof receiverProblem>[0], own: Parameters<typeof receiverProblem>[7], depth = 8) => receiverProblem(kind, "M4", "medium", depth, undefined, kind === "drillTap" ? 3 : undefined, false, own);
  assert.equal(bad("clearance", { hole: 6 }), null);
  assert.ok(bad("clearance", { hole: 0 })?.includes("above zero"));
  assert.ok(bad("clearance", { hole: -1 })?.includes("above zero"));
  assert.ok(bad("countersunk", { sinkDiameter: 4 })?.includes("wider than the hole"));
  assert.ok(bad("countersunk", { sinkAngle: SINK_ANGLE_RANGE[1] + 1 })?.includes("countersink angle"));
  assert.ok(bad("countersunk", { sinkAngle: SINK_ANGLE_RANGE[0] - 1 })?.includes("countersink angle"));
  assert.equal(bad("countersunk", { sinkAngle: 82 }), null);
  assert.ok(bad("counterbore", { boreDiameter: 4 })?.includes("wider than the hole"));
  assert.ok(bad("counterbore", { boreDepth: 9 })?.includes("deeper"));
  assert.ok(bad("tapped", { tap: 4 })?.includes("smaller than the thread"));
  assert.ok(bad("tapped", { pitch: 5 })?.includes("pitch"));
  assert.ok(bad("drillTap", { hole: 3 })?.includes("wider than the tap drill"));
  assert.equal(bad("tapped", { hole: -5 }), null, "a number of another type of hole is not looked at");
});
test("in_2704: a screw sits on the floor of a counterbore whose depth is typed, and on the washer there", () => {
  assert.equal(seatDepth("counterbore", "M4"), 4);
  assert.equal(seatDepth("counterbore", "M4", false, 6), 6);
  assert.equal(seatDepth("counterbore", "M4", true, 6), 6 - 0.8);
  assert.equal(washerTop("counterbore", "M4"), -4);
  assert.equal(washerTop("counterbore", "M4", 6), -(6 - 0.8));
});

// ---- the boxes ----
test("in_2704: a box that is empty is the standard's number, and one that does not hold a number is said by its name", () => {
  const empty = ownOf(vals());
  assert.ok(empty.ok && Object.keys(empty.value).length === 0);
  const typed = ownOf(vals({ holeDia: "5.2", sinkAngle: "82°", pitch: " 0.5 " }));
  assert.ok(typed.ok);
  if (typed.ok) assert.deepEqual(typed.value, { hole: 5.2, sinkAngle: 82, pitch: 0.5 });
  const bad = ownOf(vals({ boreDia: "wide" }));
  assert.ok(!bad.ok && bad.error === "type the counterbore diameter as a number");
  const p = receiverPlan(block(), vals({ boreDia: "wide", kind: "counterbore" }));
  assert.ok(!p.ok && p.error.includes("counterbore diameter"));
});
test("in_2704: each empty box shows the standard's number for the type and the size, and the tap drill's follows a typed pitch", () => {
  const std = standardHoleText(vals());
  assert.deepEqual([std.holeDia, std.tapDia, std.threadDia, std.pitch, std.boreDia, std.boreDepth, std.sinkDia, std.sinkAngle], ["4.5", "3.3", "4", "0.7", "7.72", "4", "8.96", "90"]);
  assert.equal(standardHoleText(vals({ fit: "coarse" })).holeDia, "4.8");
  assert.equal(standardHoleText(vals({ size: "M8" })).holeDia, "9");
  assert.equal(standardHoleText(vals({ kind: "tapped", pitch: "0.5" })).tapDia, "3.5");
  assert.equal(standardHoleText(vals({ kind: "tapped", pitch: "0.5" })).pitch, "0.7", "the pitch's own default stays the table's");
});
test("in_2704: a typed number is kept when the size or the type changes, said beside the standard's, until the standard is asked for again", () => {
  const typed = vals({ holeDia: "5" });
  assert.equal(ownNote(vals()), "");
  assert.ok(ownNote(typed).includes("hole diameter 5 mm (standard 4.5 mm)"));
  const bigger = { ...typed, size: "M6" };
  assert.equal(bigger.holeDia, "5", "changing the size leaves the box as it is");
  assert.ok(ownNote(bigger).includes("hole diameter 5 mm (standard 6.6 mm)"));
  assert.equal(plan(block(), bigger).own.hole, 5);
  const tapped = { ...typed, kind: "tapped", depth: "6" };
  assert.equal(ownNote(tapped), "", "a hole to tap has no hole diameter: nothing is said");
  assert.ok(hasOwn(tapped), "but the number is still there, for when the type is changed back");
  assert.deepEqual(plan(block(), tapped).own, {});
  const again = { ...typed, ...standardHole() };
  assert.ok(!hasOwn(again));
  assert.deepEqual(plan(block(), again).own, {});
  assert.equal(receiverStart().holeDia, "", "the tool opens with the standard's numbers");
});
test("in_2704: the clearance is chosen as close, normal or loose, each with its diameter", () => {
  assert.deepEqual(fitChoices("M3"), [{ id: "fine", label: "close (3.2 mm)" }, { id: "medium", label: "normal (3.4 mm)" }, { id: "coarse", label: "loose (3.6 mm)" }]);
});
test("in_2704: a hole with a typed diameter is cut at that diameter, drawn at it, and named as typed in the History list", () => {
  const s = block();
  const v = vals({ holeDia: "6" });
  const pts = holeLines(plan(s, v));
  let widest = 0;
  for (let i = 0; i + 2 < pts.length; i += 3) widest = Math.max(widest, Math.hypot(pts[i]! - 50, pts[i + 1]! - 30));
  near(widest, 3, 1e-6);
  const r = cutReceiver(s, v);
  assert.ok(r.ok, r.ok ? "" : r.error);
  if (!r.ok) return;
  near(volumes(r.value)[0]!, V - cyl(6, 8));
  assert.ok(scene(r.value).steps.some((st) => st.type === "revolve" && st.params.label === "Clearance hole M4 (typed sizes)"));
});
test("in_2704: a counterbore with typed diameter and depth takes out that counterbore", () => {
  const r = cutReceiver(block(), vals({ kind: "counterbore", boreDia: "9", boreDepth: "3" }));
  assert.ok(r.ok, r.ok ? "" : r.error);
  if (r.ok) near(volumes(r.value)[0]!, V - cyl(9, 3) - cyl(4.5, 5));
});
test("in_2704: the boxes of a row of holes start at the settings' numbers, in the number system in use", () => {
  assert.deepEqual([receiverStart().value, receiverStart().offset, receiverStart().rowGap], [String(settings.fastener.spacing), String(settings.fastener.inset), String(settings.fastener.rowGap)]);
  units.system = "in";
  try {
    assert.equal(receiverStart().value, "1.181102", "30 mm, as inches, to six places: the box is read as inches");
    assert.equal(typedLength(receiverStart().value!), 30, "and reads back as the setting's millimetres");
    assert.equal(fitChoices("M3")[0]!.label, "close (0.126 in)");
  } finally { units.system = "mm"; }
});

// ---- one fastener, placed by a click ----
test("in_2704: one fastener stands where the face was clicked, and in the middle of the face while no place is given", () => {
  const s = block();
  const p = plan(s, vals({ place: "single", at: [20, 15, 8] }));
  assert.equal(p.places.length, 1);
  close(p.places[0]!, [20, 15, 8]);
  close(plan(s, vals({ place: "single" })).places[0]!, [50, 30, 8]);
  close(plan(s, vals({ place: "single", at: [20, 15, 30] })).places[0]!, [20, 15, 8], 1e-6); // (a place above the face is taken onto it)
  assert.ok(!p.one!.outside);
  assert.ok(plan(s, vals({ place: "single", at: [120, 15, 8] })).one!.outside, "off the face is said, not refused");
});
test("in_2704: its two distances are from the two nearest edges that are not parallel, and those edges stay while it is moved", () => {
  const s = block();
  const p = plan(s, vals({ place: "single", at: [20, 15, 8] }));
  const one = p.one!;
  assert.equal(one.dims.length, 2);
  assert.deepEqual(one.dims.map((d) => d.label), ["From edge 1", "From edge 2"]);
  close(one.dims.map((d) => d.value), [15, 20]); // (the nearer edge first: 15 from the edge along x, 20 from the edge along y)
  assert.ok(one.dims.every((d) => d.unit === "mm" && d.line.length === 2));
  close(one.dims[0]!.line[0]!, [20, 0, 8]); // (the line drawn for it starts on the edge)
  const moved = plan(s, vals({ place: "single", at: [90, 50, 8], from: one.from }));
  close(moved.one!.dims.map((d) => d.value), [50, 90]); // (still from the same two edges, though two others are nearer now)
  const fresh = plan(s, vals({ place: "single", at: [90, 50, 8] }));
  close(fresh.one!.dims.map((d) => d.value), [10, 10]); // (placed anew: from the two nearest)
});
test("in_2704: a typed distance moves it to exactly that far from its edge, the other distance kept", () => {
  const s = block();
  const v = vals({ place: "single", at: [20, 15, 8] });
  const from = plan(s, v).one!.from;
  const a = oneMoveTo(s, { ...v, from }, 0, 12);
  assert.ok(a);
  close(a!, [20, 12, 8]);
  const b = oneMoveTo(s, { ...v, from, at: a! }, 1, 33.5);
  close(b!, [33.5, 12, 8]);
  close(plan(s, { ...v, from, at: b! }).one!.dims.map((d) => d.value), [12, 33.5]);
  assert.equal(oneMoveTo(s, v, 0, Number.NaN), null);
});
test("in_2704: one fastener cut where it stands takes out its hole there", () => {
  const r = cutReceiver(block(), vals({ place: "single", at: [20, 15, 8] }));
  assert.ok(r.ok, r.ok ? "" : r.error);
  if (!r.ok) return;
  near(volumes(r.value)[0]!, V - cyl(4.5, 8));
  assert.ok(scene(r.value).steps.some((st) => st.type === "revolve" && Math.abs(Number(st.params.ax) - 20) < 1e-9 && Math.abs(Number(st.params.ay) - 15) < 1e-9));
});
test("in_2704: the lines to measure from: the nearest sides, the ones chosen kept, and the lines through the middle where the face has no straight side", () => {
  const rect = pathOf([[0, 0], [10, 0], [10, 6], [0, 6]], true);
  const lines = edgeLines(rect, [5, 3], [2, 1]);
  assert.deepEqual(lines.map((l) => l.index), [0, 3]);
  assert.deepEqual(lines.map((l) => distanceFrom(l, [2, 1])), [1, 2]);
  assert.deepEqual(edgeLines(rect, [5, 3], [2, 1], [1, 2]).map((l) => distanceFrom(l, [2, 1])), [8, 5], "the sides chosen before are kept");
  assert.deepEqual(edgeLines(rect, [5, 3], [2, 1], undefined, [2]).map((l) => l.index), [2, 3], "an edge selected with the face comes first, then the nearest that is not parallel to it");
  assert.deepEqual(edgeLines(rect, [5, 3], [2, 1], [0, 2]).map((l) => l.index), [0, 3], "two parallel sides fix no place: chosen again");
  const disc = edgeLines(circlePath([0, 0], 10), [0, 0], [3, 4]);
  assert.deepEqual(disc.map((l) => l.index), [MIDDLE_ACROSS, MIDDLE_UP]);
  assert.deepEqual(disc.map((l) => distanceFrom(l, [3, 4])), [3, 4]);
  assert.deepEqual(disc.map((l) => l.label), ["Across from the middle", "Up from the middle"]);
});
test("in_2704: the place that has a typed distance", () => {
  const lines = edgeLines(pathOf([[0, 0], [10, 0], [10, 6], [0, 6]], true), [5, 3], [2, 1]);
  close(moveToDistance(lines, [2, 1], 0, 4)!, [2, 4]);
  close(moveToDistance(lines, [2, 1], 1, 7)!, [7, 1]);
  close(moveToDistance(lines.slice(0, 1), [2, 1], 0, 4)!, [2, 4]); // (one line only: straight in from it)
  assert.equal(moveToDistance(lines, [2, 1], 2, 4), null);
});
test("in_2704: a dragged fastener is drawn onto a point that is near, else into line with one, and left alone when nothing is near", () => {
  const points = [{ at: [5, 3] as const, what: "the middle of the face" }];
  const lines = [{ at: [5, 3] as const, dir: [0, 1] as const, what: "the middle of the face" }, { at: [5, 3] as const, dir: [1, 0] as const, what: "the middle of the face" }, { at: [8, 0] as const, dir: [0, 1] as const, what: "the middle of an edge" }];
  assert.deepEqual(holeSnap([5.2, 3.1], points, lines, 0.5), { at: [5, 3], what: "on the middle of the face" });
  const inLine = holeSnap([5.2, 1], points, lines, 0.5)!;
  close(inLine.at, [5, 1]);
  assert.equal(inLine.what, "in line with the middle of the face");
  const crossing = holeSnap([7.8, 3.2], points, lines, 0.5)!;
  close(crossing.at, [8, 3]); // (two lines at once: where they cross)
  assert.equal(holeSnap([2, 1], points, lines, 0.5), null);
});
test("in_2704: on a face, the snaps are its middle, and in line with its middle and the middles of its edges", () => {
  const s = block();
  const v = vals({ place: "single" });
  const on = oneSnapAt(s, v, [50.3, 29.8, 8], 1);
  close(on.at, [50, 30, 8]);
  assert.equal(on.what, "on the middle of the face");
  const line = oneSnapAt(s, v, [50.2, 10, 8], 1);
  close(line.at, [50, 10, 8]);
  assert.ok(line.what?.startsWith("in line with"));
  assert.ok(line.line && line.line.length === 2, "the line of the snap is given, to be drawn dashed");
  const free = oneSnapAt(s, v, [20, 10, 8], 1);
  close(free.at, [20, 10, 8]);
  assert.equal(free.what, undefined);
});
test("in_2704: a point is on a face when it is inside one of its triangles", () => {
  const tri = [0, 0, 0, 10, 0, 0, 0, 10, 0];
  assert.ok(insideMesh(tri, [2, 2, 0]));
  assert.ok(insideMesh(tri, [0, 0, 0]));
  assert.ok(!insideMesh(tri, [8, 8, 0]));
  assert.ok(!insideMesh([], [0, 0, 0]));
});

// ---- round faces ----
test("in_2704: a face whose outline is a whole circle (the top of a post) has an outline: rows and one fastener go on it", () => {
  const { s, top } = post();
  const onTop = select(s, [top]);
  assert.equal(receiverSurface(onTop), top);
  const ctx = receiverContext(onTop);
  assert.ok(ctx?.outline?.ok, ctx?.outline && !ctx.outline.ok ? ctx.outline.error : "");
  const one = plan(onTop, vals({ size: "M3", place: "single", at: [3, 4, 40] }));
  close(one.places[0]!, [3, 4, 40]);
  assert.deepEqual(one.one!.dims.map((d) => d.label), ["Across from the middle", "Up from the middle"]);
  assert.deepEqual(one.one!.from, [MIDDLE_ACROSS, MIDDLE_UP]);
  near(Math.hypot(one.one!.dims[0]!.value, one.one!.dims[1]!.value), 5, 1e-2); // (from the middle of the face, which is the middle of its triangles' box)
  const ring = receiverPlan(onTop, vals({ size: "M3", place: "outline", by: "count", value: "4", corners: "ignore", offset: "4" }));
  assert.ok(ring.ok, ring.ok ? "" : ring.error);
  if (ring.ok) { assert.equal(ring.value.places.length, 4); for (const c of ring.value.places) near(Math.hypot(c[0], c[1]), 6, 1e-3); } // (a bolt circle: the rim stepped in by the inset)
});
test("in_2704: one fastener on a round wall goes in straight toward the axis, with its distance from the end and its angle round the axis", () => {
  const { s, wall } = post();
  const onWall = select(s, [wall]);
  const v = vals({ size: "M3", place: "single", depth: "5", at: [10, 0, 12] });
  const p = plan(onWall, v);
  assert.ok(p.curved);
  close(p.places[0]!, [10, 0, 12], 1e-6);
  assert.deepEqual(p.one!.dims.map((d) => [d.label, d.unit]), [["From the end", "mm"], ["Angle round the axis", "deg"]]);
  near(p.one!.dims[0]!.value, 12, 1e-6);
  const up = oneMoveTo(onWall, v, 0, 20)!;
  close(up, [10, 0, 20], 1e-6);
  const turn = p.one!.dims[1]!.value;
  const round = oneMoveTo(onWall, v, 1, turn + 90)!;
  near(Math.hypot(round[0], round[1]), 10, 1e-6); // (still on the wall)
  near(round[0] * 10 + round[1] * 0, 0, 1e-6); // (a quarter turn from where it was)
  near(round[2], 12, 1e-6);
  const middle = plan(onWall, vals({ size: "M3", place: "single", depth: "5" }));
  near(middle.places[0]![2], 20, 1e-6); // (no place given: half way along the wall)
  const past = plan(onWall, { ...v, at: [10, 0, 60] }); // (in_2705, after review: a place past the end is held at the end, not refused: a refusal ended the drag and took the boxes away)
  close(past.places[0]!, [10, 0, 40], 1e-6);
  assert.equal(past.one!.held, "at the end of the round face");
  near(past.one!.dims[0]!.value, 40, 1e-6);
  assert.equal(p.one!.held, undefined);
  const snap = oneSnapAt(onWall, v, [10, 0, 20.4], 1);
  near(snap.at[2], 20, 1e-6);
  assert.equal(snap.what, "half way along the round face");
});
test("in_2705: a distance typed past the end of a round wall puts the fastener at that end, and the next number typed still moves it", () => {
  const { s, wall } = post();
  const onWall = select(s, [wall]);
  const v = vals({ size: "M3", place: "single", depth: "5", at: [10, 0, 12] });
  const far = oneMoveTo(onWall, v, 0, 100)!; // ("100" on a wall 40 long)
  close(far, [10, 0, 40], 1e-6);
  const below = oneMoveTo(onWall, v, 0, -5)!;
  close(below, [10, 0, 0], 1e-6);
  const there = plan(onWall, { ...v, at: far });
  near(there.one!.dims[0]!.value, 40, 1e-6); // (the plan stands, so the two boxes stay and the number can be typed again)
  const back = oneMoveTo(onWall, { ...v, at: far }, 0, 25)!;
  close(back, [10, 0, 25], 1e-6);
  const from = oneMoveTo(onWall, { ...v, at: [10, 0, 60] }, 1, 90)!; // (a place left past the end by a drag: the other number is typed from the end it is held at)
  near(from[2], 40, 1e-6);
  near(Math.hypot(from[0], from[1]), 10, 1e-6);
});
test("in_2705: a press is a click only while the mouse has not moved, counted by its own movement where the pointer is held at the middle of the screen", () => {
  const down = { x: 400, y: 300 };
  const free = pressTravel(down, { x: 403, y: 304 }, 0); // (a free pointer: how far it is from where it went down)
  near(free.far, 5, 1e-9);
  near(free.gone, 0, 1e-9);
  let gone = 0;
  let far = 0;
  for (let i = 0; i < 4; i++) ({ gone, far } = pressTravel(down, { x: 400, y: 300, dx: 3, dy: 4 }, gone)); // (game mode: every event at the middle, the movement in dx and dy)
  near(gone, 20, 1e-9);
  near(far, 20, 1e-9);
  assert.ok(far > settings.view.clickMovePx);
  near(pressTravel(down, { x: 400, y: 300, dx: 0, dy: 0 }, 0).far, 0, 1e-9); // (held still: still a click)
});
