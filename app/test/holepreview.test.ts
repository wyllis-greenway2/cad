// The preview of the holes in the model view (`dec_parts_tool`): lines made from the plan, with no kernel.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { receiverPlan, receiverStart, receiverContext } from "../src/interaction/addpart.ts";
import type { ReceiverValues } from "../src/interaction/addpart.ts";
import { holeLines, holesView } from "../src/interaction/holepreview.ts";

await kernel.init();
const XY = worldRef("XY");
const select = (s: Session, refs: string[]): Session => ({ ...s, click: { ...s.click, selection: refs as never } });
const vals = (o: Partial<ReceiverValues> = {}): ReceiverValues => ({ ...receiverStart(), kind: "clearance", size: "M4", fit: "medium", ...o });
/** a 100 x 60 x 8 block with its top face selected */
const block = (): Session => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [100, 60, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 8 } } });
  return select(s, [Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.ref.endsWith("0,0,1,8"))!.ref]);
};
const points = (lines: number[]): [number, number, number][] => Array.from({ length: lines.length / 3 }, (_, i) => [lines[3 * i]!, lines[3 * i + 1]!, lines[3 * i + 2]!]);
const plan = (s: Session, v: ReceiverValues) => { const p = receiverPlan(s, v); assert.ok(p.ok, p.ok ? "" : p.error); return p.value; };

test("a clearance hole is drawn as two rings and its section on four sides: 76 short lines for the one hole", () => {
  const lines = holeLines(plan(block(), vals()));
  assert.equal(lines.length / 6, 2 * 32 + 4 * 3, "two rings of 32 and 3 lines on each of 4 sides");
  const centre = [50, 30];
  const rings = points(lines).filter((p) => Math.abs(Math.hypot(p[0] - centre[0]!, p[1] - centre[1]!) - 2) < 1e-6);
  assert.ok(rings.length >= 128, "the points of the rings are on the hole's circle (drawn at the screw's size, M4: 4 across)");
});
test("a hole right through is drawn to the far side of the body, a typed depth to that depth, never beyond the body", () => {
  const z = (s: Session, v: ReceiverValues) => { const p = points(holeLines(plan(s, v))).map((q) => q[2]); return [Math.min(...p), Math.max(...p)]; };
  assert.deepEqual(z(block(), vals()).map((x) => Math.round(x * 1e6) / 1e6), [0, 8]);
  assert.deepEqual(z(block(), vals({ depth: "3" })).map((x) => Math.round(x * 1e6) / 1e6), [5, 8]);
  assert.deepEqual(z(block(), vals({ depth: "50" })).map((x) => Math.round(x * 1e6) / 1e6), [0, 8], "a depth past the body is drawn to the far side");
});
test("a countersunk hole has a ring more (the cone's mouth) than a plain one, a counterbored hole too, a nut pocket its hexagons", () => {
  const count = (v: ReceiverValues) => holeLines(plan(block(), v)).length / 6;
  const plain = count(vals());
  assert.ok(count(vals({ kind: "countersunk" })) > plain);
  assert.ok(count(vals({ kind: "counterbore" })) > plain);
  assert.equal(count(vals({ kind: "nutPocket" })), count(vals({ kind: "nutPocket" })));
  assert.ok(count(vals({ kind: "nutPocket" })) > plain + 12, "the hexagon at the face and at the floor and its six corners");
});
test("a row of holes along the outline is one set of lines for each hole", () => {
  const one = holeLines(plan(block(), vals())).length;
  const row = holeLines(plan(block(), vals({ place: "outline", by: "distance", value: "30", corners: "each", offset: "10" })));
  assert.equal(row.length, 10 * one);
});
test("the preview follows the settings: a bigger size is a bigger ring, and with no place there is no preview", () => {
  const radius = (size: string) => { const p = points(holeLines(plan(block(), vals({ size })))); return Math.max(...p.map((q) => Math.hypot(q[0] - 50, q[1] - 30))); };
  assert.ok(radius("M8") > radius("M4"));
  assert.ok(holesView(plan(block(), vals())) !== null);
  const empty = { ...plan(block(), vals()), places: [] };
  assert.equal(holesView(empty), null);
});
test("the plan says why when the settings make no hole, and the panel starts at the place the selection names", () => {
  const s = block();
  const bad = receiverPlan(s, vals({ depth: "abc" }));
  assert.ok(!bad.ok && bad.error.includes("numbers"));
  assert.ok(!receiverPlan(select(s, []), vals()).ok);
  assert.deepEqual([receiverContext(s)!.places, receiverContext(s)!.lines], [0, 0]); // (nothing picked: the panel begins with the face)
});

// ---- the path the holes follow, and a line alone ----
import { guideLines } from "../src/interaction/holepreview.ts";
import { drawChain } from "../src/operation/build.ts";
import { selectedFace } from "../src/interaction/addpart.ts";

test("holes along the outline carry the path they follow: the outline moved in by the inset, as a closed line on the face, and the spacing", () => {
  const p = plan(block(), vals({ place: "outline", by: "distance", value: "30", corners: "each", offset: "10" }));
  assert.ok(p.guide[0]!.length > 20);
  assert.ok(p.guide[0]!.every((q) => Math.abs(q[2] - 8) < 1e-6), "on the face");
  const xs = p.guide[0]!.map((q) => q[0]), ys = p.guide[0]!.map((q) => q[1]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map((x) => Math.round(x * 1e6) / 1e6), [10, 90, 10, 50]);
  assert.ok(p.spacing !== null && p.spacing <= 30 + 1e-9 && p.spacing >= 20 - 1e-9);
  assert.deepEqual(plan(block(), vals()).guide, [], "no path for a hole in the middle");
  assert.equal(plan(block(), vals()).spacing, null);
});
test("a different inset moves the guide with it, and the preview draws it dashed and pale next to the holes", () => {
  const at = (inset: string) => { const g = plan(block(), vals({ place: "outline", by: "count", value: "4", corners: "ignore", offset: inset })).guide[0]!.map((q) => q[0]); return Math.min(...g); };
  assert.ok(Math.abs(at("5") - 5) < 1e-6 && Math.abs(at("15") - 15) < 1e-6);
  const view = holesView(plan(block(), vals({ place: "outline", by: "count", value: "4", corners: "ignore", offset: "10" })))!;
  assert.ok(view.done.travel!.length > 0 && view.done.wire!.length > 0);
  assert.equal(holesView(plan(block(), vals()))!.done.travel, undefined);
});
test("a dashed line: dashes and gaps by turns along the polyline, a dash a fifth of the way when the dash is 4 and the gap 3 and the line 20 long", () => {
  const d = guideLines([[0, 0, 0], [20, 0, 0]], 4, 3);
  assert.deepEqual(d.map((x) => Math.round(x * 1e6) / 1e6), [0, 0, 0, 4, 0, 0, 7, 0, 0, 11, 0, 0, 14, 0, 0, 18, 0, 0]);
  assert.deepEqual(guideLines([[0, 0, 0]]), []);
});
test("a line drawn on a face is enough: it stands for the face, and the holes follow it", () => {
  const s0 = block();
  const top = (s0.click.selection as readonly string[])[0]!;
  const on = onFace(s0, top as never);
  const l = drawChain(scene(on.s), on.plane, [[10, 30, 8], [90, 30, 8]]);
  const s = select(run(on.s, l.command), [l.lines[0]!]); // the line alone, no face selected
  const f = selectedFace(s);
  assert.ok(f.ok, f.ok ? "" : f.error);
  assert.equal(f.value.lines.length, 1);
  const p = plan(s, vals({ place: "lines", by: "count", value: "5", corners: "ignore" }));
  assert.equal(p.places.length, 5);
  assert.deepEqual(p.places.map((q) => Math.round(q[0])), [10, 30, 50, 70, 90]);
});

test("a nut pocket on the far side adds its hexagon at the far face and at its floor, and its corners, for each hole: 18 more lines", () => {
  const s = block();
  const one = holeLines(plan(s, vals())).length / 6;
  const far = holeLines(plan(s, vals({ far: "nut" })));
  assert.equal(far.length / 6, one + 18);
  const z = points(far).map((q) => q[2]);
  assert.ok(Math.min(...z) >= -1e-6 && Math.max(...z) <= 8 + 1e-6, "all within the body");
  assert.ok(points(far).some((q) => Math.abs(q[2] - 3.2 * 0) < 1e-6), "the hexagon is at the far face (z = 0)");
});

test("the holes also have surfaces, as triangles, to draw them nearly clear and dark like a part in wireframe (`in_965`)", () => {
  const view = holesView(plan(block(), vals({ kind: "countersunk" })))!;
  assert.ok(view.surfaces && view.surfaces.length > 0 && view.surfaces.length % 9 === 0);
  const pocket = holesView(plan(block(), vals({ kind: "nutPocket" })))!;
  assert.ok(pocket.surfaces!.length > view.surfaces!.length / 2);
});

import { pickPlace, dragTarget } from "../src/interaction/holemove.ts";
test("a previewed hole can be picked up and moved: it stays where it was put until the rules of the row change (`in_965`)", () => {
  const s = block();
  const base = plan(s, vals({ place: "outline", by: "count", value: "4", corners: "ignore" }));
  const flatTop = (p: readonly [number, number, number]): [number, number] => [p[0] * 4, p[1] * 4]; // (a stand-in screen: the plan's x and y, scaled)
  const i = pickPlace(base, flatTop, base.spots[2]!.centre[0] * 4 + 3, base.spots[2]!.centre[1] * 4 - 2);
  assert.equal(i, 2);
  assert.equal(pickPlace(base, flatTop, -500, -500), -1);
  // a ray straight down onto the face at (50, 30)
  const t = dragTarget(base, 2, { o: [50, 30, 100], d: [0, 0, -1] });
  assert.ok(t && Math.abs(t[0] - 50) < 1e-9 && Math.abs(t[1] - 30) < 1e-9 && Math.abs(t[2] - 8) < 1e-9);
  const moved = plan(s, vals({ place: "outline", by: "count", value: "4", corners: "ignore", moved: { 2: t! } }));
  assert.deepEqual(moved.places[2]!.map((x) => Math.round(x * 1e6) / 1e6), [50, 30, 8]);
  assert.deepEqual(moved.places[0], base.places[0], "the others stay");
  assert.equal(moved.places.length, base.places.length);
  assert.equal(moved.spots[2]!.centre[0], 50, "the cut is made at the moved place too");
});

import { rowOf, nearestOnLine } from "../src/interaction/holemove.ts";
test("a hole moved by hand snaps to the line it is meant to be on when the pointer is near it, and is free when it is not (`in_1012`)", () => {
  const s = block();
  const base = plan(s, vals({ place: "outline", by: "count", value: "6", corners: "ignore", offset: "10" }));
  const i = 1;
  const row = rowOf(base, i);
  assert.equal(row, 0, "the one line round the face");
  const c = base.spots[i]!.centre;
  // the pointer's ray comes down on the face 2 mm from the line, and 25 mm from it
  const onLine = (extra: number): [number, number] => { const q = nearestOnLine(base.guide[0]!, [c[0] + extra, c[1] + extra, c[2]]).at; return [q[0] + extra, q[1] + extra]; };
  const [nx, ny] = onLine(2);
  const near = dragTarget(base, i, { o: [nx, ny, 100], d: [0, 0, -1] }, { row, mm: 6 });
  assert.ok(near && nearestOnLine(base.guide[0]!, near).dist < 1e-6, "snapped onto the line");
  const [fx, fy] = onLine(25);
  const far = dragTarget(base, i, { o: [fx, fy, 100], d: [0, 0, -1] }, { row, mm: 6 });
  assert.ok(far && Math.abs(far[0] - fx) < 1e-9 && Math.abs(far[1] - fy) < 1e-9, "free when the pointer is away from it");
  const held = dragTarget(base, i, { o: [nx, ny, 100], d: [0, 0, -1] });
  assert.ok(held && Math.abs(held[0] - nx) < 1e-9, "no snap asked for: free");
  assert.equal(rowOf(plan(s, vals({ place: "picked" })), 0), -1, "places picked follow no line");
});

import { movedBy, movedTarget } from "../src/interaction/holemove.ts";
import { onFace } from "./onface.ts";
test("how far a hole is moved by hand is shown along and across its line, and typed distances move it (`in_1051`)", () => {
  const s = block();
  const v = vals({ place: "outline", by: "count", value: "6", corners: "ignore", offset: "10" });
  const base = plan(s, v);
  const i = 1;
  const none = movedBy(base, i)!;
  assert.ok(Math.abs(none.along) < 1e-9 && Math.abs(none.across) < 1e-9, "not moved: nothing");
  assert.deepEqual(base.base[i], base.spots[i]!.centre);
  const t = movedTarget(base, i, 3, 2)!;
  const moved = plan(s, { ...v, moved: { [i]: t } });
  const m = movedBy(moved, i)!;
  assert.ok(Math.abs(m.along - 3) < 1e-6 && Math.abs(m.across - 2) < 1e-6, `${m.along} ${m.across}`);
  assert.deepEqual(moved.base[i]!.map((x) => Math.round(x * 1e6)), base.base[i]!.map((x) => Math.round(x * 1e6)), "where the rules put it does not move with it");
  // across is toward the inside of the outline: the bottom row (y = 10) moved across 2 stands at y = 12
  const row0 = plan(s, v).spots[0]!.centre;
  const inward = plan(s, { ...v, moved: { 0: movedTarget(base, 0, 0, 2)! } }).spots[0]!.centre;
  assert.ok(Math.hypot(inward[0] - row0[0], inward[1] - row0[1]) > 1.99 && inward[0] >= 0);
  const back = plan(s, { ...v, moved: {} });
  assert.deepEqual(back.spots[i]!.centre, base.spots[i]!.centre);
});

test("a hole picked has its origin marked, and dragging it back near the origin snaps to it (`in_1075`)", () => {
  const s = block();
  const v = vals({ place: "outline", by: "count", value: "6", corners: "ignore", offset: "10" });
  const base = plan(s, v);
  const i = 2;
  const o = base.base[i]!;
  const view = holesView(base, i)!;
  assert.ok(view.done.score && view.done.score.length > 30, "a ring and a cross at the origin");
  // the pointer's ray comes down 2 mm from the origin: back on it; 20 mm away: not
  const near = dragTarget(base, i, { o: [o[0] + 2, o[1] + 1, 100], d: [0, 0, -1] }, { row: -1, mm: -1, origin: o, originMm: 5 });
  assert.deepEqual(near, o, "snapped back to where the rules put it");
  const far = dragTarget(base, i, { o: [o[0] + 20, o[1] + 1, 100], d: [0, 0, -1] }, { row: -1, mm: -1, origin: o, originMm: 5 });
  assert.ok(far && Math.abs(far[0] - (o[0] + 20)) < 1e-9, "free away from it");
  const moved = plan(s, { ...v, moved: { [i]: [o[0] + 4, o[1] + 3, o[2]] } });
  const withLine = holesView(moved, i)!;
  assert.ok(withLine.done.score!.length > view.done.score!.length, "a dashed line from the origin to the hole once it is moved");
});
