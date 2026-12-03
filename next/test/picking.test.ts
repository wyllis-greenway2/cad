// Picking bodies and the one ordered list of candidates (`docs/rebuild/sketching_requirements.md`, K21 K33 K34 K41 K47 K48 K49 K50 K55 K57 K62 K64 K69 K72 K75 K77 K80): the pure parts, with the kernel's own box.
// What needs a real page (the orb, the view turning, a drag) is in `test/browser/picking.browser.ts`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { initKernel } from "../src/engine/kernel/kernel.ts";
import { Engine } from "../src/engine/engine.ts";
import { meshOf } from "../src/engine/kernel/exchange.ts";
import { meshBuffers, type BodyMesh } from "../src/app/studio.ts";
import type { Step } from "../src/engine/steps/steps.ts";
import { chooseCandidate, orderCandidates, type Ranked } from "../src/interaction/candidates.ts";
import { ownerOf, pickAll, pickAt, visibleFrom } from "../src/interaction/pick.ts";
import { dragged } from "../src/interaction/gesture.ts";
import { createBodySelect } from "../src/controllers/bodyselect.ts";
import { createSelection } from "../src/controllers/selection.ts";
import { createPicking } from "../src/app/pickwire.ts";
import { createSketch, type SketchItem } from "../src/sketching/control.ts";
import type { SketchParams } from "../src/engine/sketch/sketchstep.ts";
import * as cam from "../src/view/camera.ts";
import { worldFrame, type Frame } from "../src/view/planes.ts";
import type { V3 } from "../src/geometry/vec.ts";

await initKernel();

// ---------------------------------------------------------------- a box of the kernel's own, 40 x 25 x 10, seen from the home view (from the +X +Y corner, above)
const W = 800,
  H = 600;
const steps: Step[] = [
  { id: "s1", kind: "sketchPolygon", params: { points: [[0, 0], [40, 0], [40, 25], [0, 25]] }, inputs: [] },
  { id: "e1", kind: "extrude", params: { d: 10 }, inputs: ["s1"] },
];
const engine = new Engine(steps);
engine.build();
const mesh: BodyMesh = meshBuffers(
  "e1",
  JSON.parse(JSON.stringify(meshOf(engine.result("e1").value as unknown as Parameters<typeof meshOf>[0]))),
);
const view = cam.frameBox([0, 0, 0], [40, 25, 10], W / H);
const at = (p: V3): [number, number] => {
  const q = cam.project(view, p, W, H);
  return [q.x, q.y];
};
const CORNER: V3 = [40, 25, 10]; // (three faces meet: a corner with a name)
const CORNER2: V3 = [40, 0, 10];

/** the pointer's list as the page makes it: the real body picker and the real list, with no drawing */
function rig() {
  const selection = createSelection();
  const said: string[] = [],
    squared: V3[] = [];
  const bodies = createBodySelect({
    view: () => ({ cam: view, w: W, h: H }),
    meshes: () => [mesh],
    press: () => undefined,
    selection,
    square: (n) => void squared.push(n),
    say: (t) => void said.push(t),
  });
  const sk = {
    candidates: (): Ranked<SketchItem>[] => [],
    pickItem: () => false,
  } as unknown as ReturnType<typeof createSketch>;
  const picking = createPicking({ bodies, sk, selection, say: (t) => void said.push(t) });
  const click = (p: V3 | [number, number], shift = false, count = 1) => {
    const [x, y] = p.length === 3 ? at(p) : p;
    return picking.selectAt(x, y, shift, count);
  };
  return { selection, said, squared, bodies, picking, click };
}

// ---------------------------------------------------------------- K21 K48 K49 K77: the bodies' list
test("[K21] a click on a body picks an edge within a few pixels of one that can be seen, else the face; Shift adds edges; a click on nothing puts the pick away", () => {
  const edge = pickAt([mesh], view, W, H, ...at([20, 25, 10]));
  assert.equal(edge?.kind, "edge");
  const [ex, ey] = at([20, 25, 10]);
  assert.equal(pickAt([mesh], view, W, H, ex + 4, ey - 2)?.kind, "edge", "a few pixels off still the edge");
  assert.equal(pickAt([mesh], view, W, H, ...at([20, 12, 10]))?.kind, "face", "well inside a face, the face");
  const hidden = pickAt([mesh], view, W, H, ...at([20, 0, 0])); // (the far bottom edge is behind the body)
  assert.ok(!hidden || hidden.kind === "face", "an edge behind the face under the pointer is not picked");
  assert.equal(pickAt([mesh], view, W, H, 5, 5), null, "nothing under the pointer");

  const r = rig();
  r.click([20, 25, 10]);
  assert.equal(r.selection.body()?.edges.length, 1);
  r.click([40, 12, 10], true); // (the top edge on the +X side)
  assert.equal(r.selection.body()?.edges.length, 2, "Shift adds an edge");
  assert.equal(r.click([5, 5]), true);
  assert.equal(r.selection.get(), null, "a click on nothing puts the pick away");
});

test("[K21] what the pointer is over is marked fainter than what is picked", () => {
  const r = rig();
  const [fx, fy] = at([20, 12, 10]);
  r.bodies.setOver(pickAt([mesh], view, W, H, fx, fy));
  assert.deepEqual(r.bodies.marks().map((m) => m.strength), ["hover"]);
  r.click([20, 12, 10]);
  r.bodies.setOver(pickAt([mesh], view, W, H, ...at([20, 25, 10])));
  assert.deepEqual(r.bodies.marks().map((m) => m.strength), ["pick", "hover"], "the pick first, the over after, fainter");
});

test("[K48] a corner with a name is picked ahead of edges and faces; Shift adds a corner or takes it out; no arrow comes of it; a corner behind a face is not under the pointer", () => {
  const list = pickAll([mesh], view, W, H, ...at(CORNER));
  assert.equal(list[0]?.kind, "vertex", "corners come first");
  assert.equal(list.at(-1)?.kind, "face", "the face last");
  assert.ok(list.some((h) => h.kind === "edge"));
  const r = rig();
  r.click(CORNER);
  assert.equal(r.selection.body()?.vertices.length, 1);
  assert.equal(r.selection.body()?.faces.length, 0);
  assert.equal(r.selection.body()?.edges.length, 0);
  r.click(CORNER2, true);
  assert.equal(r.selection.body()?.vertices.length, 2, "Shift adds a corner");
  r.click(CORNER, true); // (a Shift click on the same place again would take the next thing there, K49: the corner itself is a click elsewhere)
  assert.equal(r.selection.body()?.vertices.length, 1, "and a corner already picked is taken out");
  assert.deepEqual(r.bodies.marks()[0]?.corners.length, 1, "it is marked as a ball");
  // every corner that the body hides from the eye is not found by pointing at where it seems to be
  const hiddenOnes = mesh.vertexInfo.filter((v) => !visibleFrom([mesh], view, v.at));
  assert.ok(hiddenOnes.length > 0, "the box has corners the home view cannot see");
  for (const v of hiddenOnes)
    assert.ok(
      !pickAll([mesh], view, W, H, ...at(v.at)).some((h) => h.kind === "vertex" && h.vertex.key === v.key),
      "a corner behind a face is not under the pointer",
    );
});

test("[K49] a click again on the same place takes the next of what is under the pointer, saying 'n of N here'; a double click is not one", () => {
  const r = rig();
  const n = pickAll([mesh], view, W, H, ...at(CORNER)).length;
  assert.ok(n >= 3, `corner, edges and the face are under it: ${n}`);
  r.click(CORNER);
  assert.equal(r.selection.body()?.vertices.length, 1, "the first: the corner");
  assert.equal(r.said.at(-1), `1 of ${n} here`);
  r.click(CORNER);
  assert.equal(r.selection.body()?.edges.length, 1, "the next: an edge");
  assert.equal(r.said.at(-1), `2 of ${n} here`);
  for (let i = 2; i < n; i++) r.click(CORNER);
  assert.equal(r.selection.body()?.faces.length, 1, "the last: the face");
  r.click(CORNER);
  assert.equal(r.selection.body()?.vertices.length, 1, "round to the first");
  const said = r.said.length;
  r.click(CORNER, false, 2);
  assert.equal(r.said.length, said, "a double click says no 'n of N' and takes the body whole");
  assert.equal(r.selection.body()?.whole.length, 1);
});

test("[K77] the candidates are ONE list: corners and points, then edges and lines, circles and arcs, then surfaces; each class nearest first, a surface nearest the eye, a figure before the face it lies on", () => {
  const c = (item: string, rank: 0 | 1 | 2, px: number, depth: number, figure = false): Ranked<string> => ({ rank, px, depth, figure, item });
  const names = (l: Ranked<string>[]) => orderCandidates(l).map((x) => x.item).join(" ");
  assert.equal(names([c("face", 2, 0, 50), c("edge", 1, 2, 50), c("corner", 0, 5, 50)]), "corner edge face");
  assert.equal(names([c("far", 1, 6, 50), c("near", 1, 1, 80)]), "near far");
  assert.equal(names([c("body corner", 0, 4, 50), c("sketch point", 0, 2, 90)]), "sketch point body corner");
  assert.equal(names([c("face", 2, 0, 50), c("figure", 2, 0, 50.004, true)]), "figure face", "the same depth to a hundredth: the figure first");
  assert.equal(names([c("figure", 2, 0, 80, true), c("face", 2, 0, 50)]), "face figure", "a face in front of a figure: the face");
  assert.equal(chooseCandidate(3, null, false), 0);
  assert.equal(chooseCandidate(3, 0, true), 1);
  assert.equal(chooseCandidate(3, 2, true), 0);
});

test("[K77] bodies and parts of drawings are candidates of one list: hover is the first, a click the first, a double click the first body candidate's", () => {
  const selection = createSelection();
  const bodies = createBodySelect({
    view: () => ({ cam: view, w: W, h: H }),
    meshes: () => [mesh],
    press: () => undefined,
    selection,
    square: () => undefined,
    say: () => undefined,
  });
  const picked: string[] = [];
  const item: SketchItem = { from: "sketch", kind: "part", plane: {} as SketchItem["plane"], id: "L1" };
  const sk = {
    candidates: (): Ranked<SketchItem>[] => [{ rank: 1, px: 1, depth: 0, item }], // (a line of a drawing, nearer the pointer than the face)
    pickItem: (i: SketchItem) => (picked.push(i.id ?? ""), true),
  } as unknown as ReturnType<typeof createSketch>;
  const picking = createPicking({ bodies, sk, selection, say: () => undefined });
  const [x, y] = at([20, 12, 10]);
  const list = picking.candidatesAt(x, y).list;
  assert.deepEqual(list.map((l) => l.item.from), ["sketch", "body"], "the line before the face");
  picking.selectAt(x, y, false, 1);
  assert.deepEqual(picked, ["L1"], "a click takes the first");
  picking.selectAt(x, y, false, 2); // (a double click is the first body candidate's, whatever the drawing says)
  assert.equal(selection.body()?.whole.length, 1);
  assert.deepEqual(picked, ["L1"]);
});

// ---------------------------------------------------------------- K33 K47 K50 K55 K62 K64: whole bodies, three clicks
test("[K33 K55] a double click picks the whole body from whatever part of it; Shift takes the body under the pointer out; a click again goes back to a part", () => {
  for (const p of [[20, 12, 10], [20, 25, 10], CORNER] as V3[]) {
    const r = rig();
    r.click(p, false, 2);
    const b = r.selection.body();
    assert.ok(b && b.whole.length === 1 && !b.faces.length && !b.edges.length && !b.vertices.length, `whole from ${p}`);
    r.click([20, 12, 10], true);
    assert.equal(r.selection.get(), null, "Shift on the body under the pointer takes it out");
  }
  const r = rig();
  r.click([20, 12, 10], false, 2);
  r.click([20, 12, 10]);
  assert.equal(r.selection.body()?.whole.length, 0, "a click goes back to the part");
  assert.equal(r.selection.body()?.faces.length, 1);
});

test("[K47] a double click takes the whole body also where an arrow stood: the second press of a double click is not a handle's (a press that moves less than a drag is a click)", () => {
  assert.equal(dragged(0, 0), false);
  assert.equal(dragged(3, 0), false, "a press that went nowhere counts as a click");
  assert.equal(dragged(4, 0), true);
  const r = rig();
  const [x, y] = at([12, 4, 10]);
  r.click([x, y]);
  assert.equal(r.selection.body()?.faces.length, 1);
  r.click([x, y], false, 2);
  assert.equal(r.selection.body()?.whole.length, 1);
  assert.equal(r.selection.body()?.faces.length, 0);
});

test("[K50] three clicks on a face take it alone and ask the view to turn square to it", () => {
  const r = rig();
  r.click([5, 3, 10], false, 3);
  const b = r.selection.body();
  assert.equal(b?.faces.length, 1);
  assert.equal(b?.whole.length, 0);
  assert.equal(r.squared.length, 1);
  assert.ok(r.squared[0]![2] > 0.99, `square to the top face: ${r.squared[0]}`);
});

test("[K62] bodies picked whole are marked as a fill of the body's every face, the pick's strength (the one teal)", () => {
  const r = rig();
  r.click([20, 12, 10], false, 2);
  const whole = r.bodies.marks().find((m) => m.whole);
  assert.ok(whole, "a fill mark");
  assert.equal(whole.strength, "pick");
  assert.equal(whole.faces.length, mesh.faces.length);
});

test("[K64] a click on a body picked whole picks that part alone; a press carries only when it is a drag", () => {
  const r = rig();
  r.click([20, 12, 10], false, 2);
  const hit = pickAt([mesh], view, W, H, ...at([12, 4, 10]));
  const cur = r.selection.body()!;
  assert.ok(hit && cur.whole.includes(ownerOf(hit)), "the pointer is over one of the bodies picked whole");
  r.click([12, 4, 10]);
  assert.equal(r.selection.body()?.faces.length, 1, "a click picks the face alone");
  assert.equal(r.selection.body()?.whole.length, 0);
  assert.equal(dragged(2, 2), false, "a press that has moved a little is still a click");
  assert.equal(dragged(5, 0), true, "a clear drag is one");
});

// ---------------------------------------------------------------- K69
test("[K69] an edge or a corner near the pointer is found (so the page can prefer it to an orb handle's reach of 12 px)", () => {
  const r = rig();
  const [ex, ey] = at([20, 25, 10]);
  assert.ok(r.bodies.featureNear(ex + 3, ey + 2) < 12, "an edge nearer than the handles' reach");
  assert.ok(r.bodies.featureNear(...at(CORNER)) < 1, "a corner on the pointer");
  assert.equal(r.bodies.featureNear(...at([20, 12, 10])), Infinity, "none on a face's middle");
});

// ---------------------------------------------------------------- K80
test("[K80] a flat view does not hide what is on a face in front of the view: a place on the face it lies on is seen", () => {
  const down = { ...view, ortho: 80, eye: [20, 12, 300] as V3, pitch: -Math.PI / 2, yaw: -Math.PI / 2 };
  assert.ok(visibleFrom([mesh], down, [20, 12, 10]), "on the top face (the origin dot's case)");
  assert.ok(visibleFrom([mesh], down, [0, 0, 10]), "the corner of the top face");
  assert.ok(visibleFrom([mesh], down, [20, 12, 10.005]), "a hair above the face");
  assert.ok(!visibleFrom([mesh], down, [20, 12, 0]), "under the body is not seen");
  assert.ok(visibleFrom([mesh], down, [80, 12, 0]), "beside the body");
});

// ---------------------------------------------------------------- the drawings' part of the list: K34 K41 K72 K75
const P = (id: string, x: number, y: number) => ({ id, x, y });
const rectOf = (x0: number, y0: number, x1: number, y1: number): SketchParams => ({
  points: [P("P1", x0, y0), P("P2", x1, y0), P("P3", x1, y1), P("P4", x0, y1)],
  lines: [
    { id: "L1", a: "P1", b: "P2" },
    { id: "L2", a: "P2", b: "P3" },
    { id: "L3", a: "P3", b: "P4" },
    { id: "L4", a: "P4", b: "P1" },
  ],
  circles: [],
  arcs: [],
  constraints: [],
});
const withCircle = (p: SketchParams, x: number, y: number, r: number): SketchParams => ({
  ...p,
  points: [...p.points, P("P9", x, y)],
  circles: [{ id: "K1", c: "P9", r }],
});

/** a sketch controller looking straight down (1000 px for 100 mm) at planes at heights; `front` says which places have a body's surface in front of them */
function drawings(planes: Record<string, number>, defs: Record<string, SketchParams>, on: string, front: (p: V3) => boolean = () => false) {
  const c: cam.Cam = { eye: [0, 0, 100], yaw: 0, pitch: -Math.PI / 2, ortho: 100, lens: 1 };
  const frames = new Map<string, Frame>(Object.entries(planes).map(([k, z]) => [k, { ...worldFrame(2), origin: [0, 0, z] as V3 }]));
  const selection = createSelection();
  const host = {
    selection,
    notify: () => undefined,
    startEdit: () => false,
    editing: () => false,
    view: () => ({ cam: c, w: 1000, h: 1000 }),
    planes: () => ({ all: frames, on, step: 1 }),
    ray: (x: number, y: number) => cam.rayFrom(c, (x / 1000) * 2 - 1, -((y / 1000) * 2 - 1), 1),
    inFront: (p: V3) => front(p),
  };
  const sk = createSketch(host as never);
  sk.restore(defs);
  const px = (x: number, y: number, z = 0): [number, number] => {
    const q = cam.project(c, [x, y, z], 1000, 1000);
    return [q.x, q.y];
  };
  return { sk, selection, px };
}

test("[K34] a closed figure is picked by a click inside it where no part is: parts first, then the figure, the innermost; one selection with the rest; it follows the drawing and goes with the figure", () => {
  const def = withCircle(rectOf(0, 0, 40, 25), 20, 12, 5);
  const d = drawings({ xy: 0 }, { xy: def }, "xy");
  const first = (x: number, y: number) => orderCandidates(d.sk.candidates(...d.px(x, y)))[0];
  // inside the circle: the circle's figure, not the rectangle's
  const inner = first(22, 12);
  assert.equal(inner?.item.kind, "figure");
  d.sk.pickItem(inner!.item, false);
  assert.equal(d.selection.get()?.kind, "region");
  let lit = d.sk.litRegions().lit;
  assert.equal(lit.length, 1);
  assert.equal(lit[0]!.loops.length, 1, "a figure with no hole");
  assert.ok(lit[0]!.loops[0]!.every(([x, y]) => Math.hypot(x - 20, y - 12) < 5.1), "the circle's inside");
  // the rectangle with a hole elsewhere
  d.sk.pickItem(first(5, 5)!.item, false);
  lit = d.sk.litRegions().lit;
  assert.equal(lit[0]!.loops.length, 2, "the outline and the hole");
  // a part comes before the figure: on the rectangle's line
  const onLine = first(20, 0)!;
  assert.equal(onLine.item.kind, "part");
  d.sk.pickItem(onLine.item, false);
  assert.equal(d.selection.get()?.kind, "sketch", "picking a part puts the figure away (one selection)");
  // the pick is a place: the figure is let go when it is gone
  d.sk.pickItem(first(5, 5)!.item, false);
  assert.equal(d.selection.get()?.kind, "region");
  d.sk.restore({ xy: { ...def, lines: [] } });
  assert.equal(d.sk.litRegions().lit.length, 0);
  assert.equal(d.selection.region(), null, "gone with the figure");
});

test("[K41 K75] a closed figure or a part of a drawing behind a body's surface is not a candidate; where nothing is in front it is", () => {
  const def = rectOf(0, 0, 40, 25);
  const clear = drawings({ xy: 0 }, { xy: def }, "xy");
  assert.deepEqual(clear.sk.candidates(...clear.px(20, 12)).map((c) => c.item.kind), ["figure"]);
  assert.ok(clear.sk.candidates(...clear.px(20, 0)).some((c) => c.item.kind === "part"), "a line of the drawing");
  const hidden = drawings({ xy: 0 }, { xy: def }, "xy", () => true);
  assert.deepEqual(hidden.sk.candidates(...hidden.px(20, 12)), [], "a figure behind a body's surface is not there");
  assert.deepEqual(hidden.sk.candidates(...hidden.px(20, 0)), [], "nor a line of the drawing");
  assert.equal(hidden.sk.regionAt(...hidden.px(20, 12)), null);
});

test("[K72] a part or a figure is a candidate on any plane that has a drawing, the nearer plane along the ray first; behind a surface, not at all", () => {
  const lower = rectOf(0, 0, 40, 25),
    upper = rectOf(10, 5, 30, 20);
  const d = drawings({ xy: 0, up: 10 }, { xy: lower, up: upper }, "xy");
  const at12 = orderCandidates(d.sk.candidates(...d.px(20, 12)));
  assert.deepEqual(at12.map((c) => c.item.plane.key), ["up", "xy"], "both figures, the nearer plane first");
  const onUpperLine = orderCandidates(d.sk.candidates(...d.px(20, 5)));
  assert.equal(onUpperLine[0]?.item.kind, "part");
  assert.equal(onUpperLine[0]?.item.plane.key, "up", "a line of the drawing that is not on the plane that is on");
  const hideUp = drawings({ xy: 0, up: 10 }, { xy: lower, up: upper }, "xy", (p) => p[2] > 5);
  assert.deepEqual(
    orderCandidates(hideUp.sk.candidates(...hideUp.px(20, 12))).map((c) => c.item.plane.key),
    ["xy"],
    "the figure behind a body's surface is left out",
  );
});
