// The Project tool (`dec_feature_project_edges`, `in_2703`, `in_2704`, built in `in_2705`): a body's outline, or faces and edges, brought onto the plane of the open sketch as construction, reference or real
// lines. The kernel does the projection; the reference kind is a record the compiler keeps up to date with the body. Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { settings } from "../src/shared/settings.ts";
import { createSession, run, scene, saveText, openSession } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId, toJSON, fromJSON, emptyScene, withDerived } from "../src/operation/scene.ts";
import { apply } from "../src/operation/commands.ts";
import { isConstruction } from "../src/operation/part.ts";
import type { Part } from "../src/operation/part.ts";
import { projectionsOf, isReference, partsOfProjection, withProjected, withProjections, projectionRequests, curveParts, carried, curveNames, curvesInUse } from "../src/operation/projection.ts";
import { solveScene } from "../src/compiler/solve.ts";
import type { ProjectedCurve, ProjectionAnswer } from "../src/operation/projection.ts";
import { drawProjection } from "../src/operation/projectdraw.ts";
import { planPieces } from "../src/compiler/kernel/pieces.ts";
import { readsBody } from "../src/operation/file.ts";
import { linePairsBySketch } from "../src/interaction/linepairs.ts";
import { optionsOf } from "../src/interaction/options.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import { keyIntents } from "../src/interaction/input/keys.ts";
import { KEY_ACTIONS } from "../src/interaction/preferences.ts";
import { ringItemsNow } from "../src/interaction/control/pointer.ts";
import { activeOp } from "../src/interaction/control/handles.ts";
import { PROJECT_ID, PROJECT_WORDS, projectSources, projectCommand } from "../src/interaction/project.ts";
import { homeCamera } from "../src/interaction/camera.ts";

await kernel.init();
const XY = worldRef("XY"), XZ = worldRef("XZ");
const env = { w: 800, h: 600, now: 0 } as never;
type V = [number, number, number];
const near = (a: number, b: number, tol = 1e-6): boolean => Math.abs(a - b) < tol;
const select = (st: AppState, refs: readonly string[]): AppState => ({ ...st, session: { ...st.session, click: { ...st.session.click, selection: refs as never } } });
const body = (s: Session): Extract<Part, { kind: "body" }> => Object.values(scene(s).parts).find((p): p is Extract<Part, { kind: "body" }> => p.kind === "body")!;
const lines = (s: Session, pick: (p: Part) => boolean): Part[] => Object.values(scene(s).parts).filter((p) => p.origin === "drawn" && (p.kind === "line" || p.kind === "circle") && pick(p));
const at = (s: Session, r: Ref): V => (scene(s).parts[r] as unknown as { at: V }).at;

/** A box 40 x 20 x `h` standing on the XY plane, from the origin. */
function box(h = 20): { s: Session; step: string } {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const step = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: step, type: "extrude", parts: r.lines, params: { depth: h } } });
  return { s, step };
}
/** The app with that box and a sketch open on a world plane, the Project tool started. */
function projecting(plane: Ref = XZ, h = 20): { st: AppState; step: string } {
  const { s, step } = box(h);
  const n: V = plane === XZ ? [0, -1, 0] : [0, 0, 1];
  let st: AppState = { ...createState(s), cam: homeCamera(), sketchOn: { ref: plane, centre: [0, 0, 0], n } as never };
  st = reduce(st, { type: "runAction", id: PROJECT_ID }, env);
  return { st, step };
}
const boxOps = [
  { id: "s_a", type: "sketch", shape: "polygon", points: [[0, 0], [40, 0], [40, 20], [0, 20]], plane: "XY", origin: 0 },
  { id: "x_a", type: "extrude", profile: "s_a", distance: 20 },
];
const discOps = (r: number, h: number) => [
  { id: "s_a", type: "sketch", shape: "circle", radius: r, at: [0, 0], sides: ["d/c1"], plane: "XY", origin: 0 },
  { id: "x_a", type: "extrude", profile: "s_a", distance: h },
];
const ask = (ops: unknown[], projections: unknown[]): ProjectionAnswer[] => (kernel.evaluate({ params: {}, ops, names: true, projections } as never) as unknown as { projections: ProjectionAnswer[] }).projections;
/** The corners of a projection's straight pieces in the plane's own two numbers, rounded and sorted. */
const ends2 = (curves: readonly ProjectedCurve[], u: V, v: V): string[] => [...new Set(curves.flatMap((c) => (c.kind === "line" ? [c.a, c.b] : [])).map((p) => `${Math.round((p[0] * u[0] + p[1] * u[1] + p[2] * u[2]) * 1e3) / 1e3},${Math.round((p[0] * v[0] + p[1] * v[1] + p[2] * v[2]) * 1e3) / 1e3}`))].sort();

// ---------- the kernel

test("[in_2704] the kernel projects a body's outline square-on to a plane: a box seen from above is its rectangle, four straight pieces, each edge once (the bottom edges lie behind the top ones)", () => {
  const [a] = ask(boxOps, [{ id: "j_1", at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], whole: true }]);
  assert.equal(a!.error, undefined);
  assert.equal(a!.approx, 0, "nothing is approximated");
  assert.equal(a!.curves.length, 4, "the outline, not the twelve edges");
  assert.ok(a!.curves.every((c) => c.kind === "line"));
  assert.deepEqual(ends2(a!.curves, [1, 0, 0], [0, 1, 0]), ["0,0", "0,20", "40,0", "40,20"]);
  assert.ok(a!.curves.every((c) => c.kind === "line" && near(c.a[2], 0) && near(c.b[2], 0)), "the curves lie on the plane asked for");
});

test("[in_2704] the outline is the body's as it is seen from the plane's side: the same box seen from the front (the XZ plane) is 40 wide and 20 high whatever its depth", () => {
  const [a] = ask(boxOps, [{ id: "j_1", at: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], whole: true }]);
  assert.equal(a!.curves.length, 4);
  assert.deepEqual(ends2(a!.curves, [1, 0, 0], [0, 0, 1]), ["0,0", "0,20", "40,0", "40,20"]);
  assert.ok(a!.curves.every((c) => c.kind === "line" && near(c.a[1], 0) && near(c.b[1], 0)), "on the XZ plane, wherever the box stands behind it");
});

test("[in_2704] a round body: seen along its axis the outline is its circle; seen from the side it is the rectangle of its silhouette", () => {
  const [top, side] = ask(discOps(6, 10), [{ id: "j_1", at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], whole: true }, { id: "j_2", at: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], whole: true }]);
  // (the kernel's hidden-line projection may hand the rim back whole or as arcs: either way it is the true circle, never chords)
  assert.ok(top!.curves.length >= 1 && top!.curves.every((c) => c.kind === "circle" || c.kind === "arc"), top!.curves.map((c) => c.kind).join(","));
  for (const c of top!.curves) {
    if (c.kind === "circle") assert.ok(near(c.radius, 6) && near(c.centre[0], 0) && near(c.centre[1], 0));
    if (c.kind === "arc") for (const p of [c.a, c.m, c.b]) assert.ok(near(Math.hypot(p[0], p[1]), 6, 1e-5));
  }
  assert.equal(top!.approx, 0);
  assert.ok(side!.curves.every((k) => k.kind === "line"), "a circle seen edge-on is a straight piece, and the sides are the silhouette");
  assert.deepEqual(ends2(side!.curves, [1, 0, 0], [0, 0, 1]), ["-6,0", "-6,10", "6,0", "6,10"]);
});

test("[in_2704] what curve comes back as what: a circle seen aslant is an exact ellipse (two halves, with the true radii), never a string of chords", () => {
  // the top rim of a disc of radius 6, seen from a plane tilted 60 degrees about X: its minor radius is 6 * cos(60) = 3. (The rim of a drawn circle is two half edges in the kernel, each with its own two ends, and
  // the page asks for each by its ends, so both are asked for here: a whole circle asked for as one edge that ends where it starts is not an edge this body has.)
  const tilt = Math.PI / 3, v: V = [0, Math.cos(tilt), Math.sin(tilt)];
  const [a] = ask(discOps(6, 10), [{ id: "j_1", at: [0, 0, 0], u: [1, 0, 0], v, edges: [{ a: [6, 0, 10], b: [-6, 0, 10], mid: [0, 6, 10] }, { a: [-6, 0, 10], b: [6, 0, 10], mid: [0, -6, 10] }] }]);
  assert.equal(a!.error, undefined);
  assert.equal(a!.approx, 0);
  assert.deepEqual(a!.curves.map((c) => c.kind), ["exact", "exact"], "a whole ellipse is two halves: a line of a drawing has two different ends");
  for (const c of a!.curves) {
    assert.ok(c.kind === "exact" && c.curve.kind === "ellipse");
    if (c.kind !== "exact" || c.curve.kind !== "ellipse") continue;
    assert.ok(near(c.curve.major, 6) && near(c.curve.minor, 3), `${c.curve.major} x ${c.curve.minor}`);
    assert.ok(near(Math.abs(c.curve.last - c.curve.first), Math.PI), "half of it");
  }
});

test("[in_2704] faces and edges: a face gives its own edges, an edge itself, both found again by where they are; what is seen end-on gives nothing and says so in plain words", () => {
  // the top face of the box onto XY: its four edges
  const [face] = ask(boxOps, [{ id: "j_1", at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], faces: [{ point: [10, 10, 20], n: [0, 0, 1] }] }]);
  assert.equal(face!.curves.length, 4);
  assert.deepEqual(ends2(face!.curves, [1, 0, 0], [0, 1, 0]), ["0,0", "0,20", "40,0", "40,20"]);
  // one top edge
  const [edge] = ask(boxOps, [{ id: "j_1", at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], edges: [{ a: [0, 0, 20], b: [40, 0, 20], mid: [20, 0, 20] }] }]);
  assert.deepEqual(ends2(edge!.curves, [1, 0, 0], [0, 1, 0]), ["0,0", "40,0"]);
  // an upright edge seen from above is a point
  const [none] = ask(boxOps, [{ id: "j_1", at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], edges: [{ a: [0, 0, 0], b: [0, 0, 20], mid: [0, 0, 10] }] }]);
  assert.equal(none!.curves.length, 0);
  assert.match(none!.error ?? "", /end-on/);
  // an edge that is not there
  const [gone] = ask(boxOps, [{ id: "j_1", at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], edges: [{ a: [100, 0, 0], b: [140, 0, 0], mid: [120, 0, 0] }] }]);
  assert.match(gone!.error ?? "", /not there any more/);
  assert.ok(!/[a-z]_\d{3}|undefined|null/.test(`${none!.error} ${gone!.error}`), "no internal name in what is said");
});

test("[in_2705] a model with a projection is made whole, not in pieces: the projection is asked of the whole model", () => {
  assert.equal(planPieces({ params: {}, ops: boxOps, projections: [{ id: "j_1", at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], whole: true }] } as never), null);
});

// ---------- the record, the derived lines and the compiler

const square: ProjectedCurve[] = [
  { kind: "line", a: [0, 0, 0], b: [10, 0, 0] }, { kind: "line", a: [10, 0, 0], b: [10, 10, 0] }, { kind: "line", a: [10, 10, 0], b: [0, 10, 0] }, { kind: "line", a: [0, 10, 0], b: [0, 0, 0] },
];

test("[in_2704] a reference projection is a record of the scene: its lines are made from it each time the scene is derived, cannot be moved, are construction geometry and close no profile", () => {
  const added = apply(emptyScene(), { type: "addProjection", record: { id: "j_001", plane: XY, whole: true, curves: square } });
  assert.ok(added.ok);
  if (!added.ok) return;
  assert.equal(added.value.counter, 1, "the id is taken");
  const sc = withDerived(added.value);
  const made = partsOfProjection(sc, "j_001").map((r) => sc.parts[r]!);
  const sides = made.filter((p) => p.kind === "line");
  assert.equal(sides.length, 4);
  assert.ok(made.every((p) => !p.movable && p.origin === "drawn" && p.plane === XY));
  assert.ok(sides.every((p) => isReference(p) && isConstruction(p)), "reference lines are construction geometry too");
  assert.ok(!Object.values(sc.parts).some((p) => p.kind === "face" && p.origin === "drawn"), "four reference lines that close a square are no figure");
  // moving a corner of one, or making it ordinary, is refused in plain words
  const corner = made.find((p) => p.kind === "corner")!;
  const moved = apply(sc, { type: "movePart", ref: corner.ref, to: [5, 5, 0] } as never);
  assert.ok(!moved.ok && /reference/.test(moved.error));
  const ordinary = apply(sc, { type: "setConstruction", refs: [sides[0]!.ref], on: false });
  assert.ok(!ordinary.ok);
  // derived again it is the same lines by the same names
  assert.deepEqual(Object.keys(withDerived(sc).parts).sort(), Object.keys(sc.parts).sort());
});

test("[in_2704] the record is saved with the scene and the view draws its lines apart from the construction lines and the ordinary ones", () => {
  const added = apply(emptyScene(), { type: "addProjection", record: { id: "j_001", plane: XY, sketch: "k_001", whole: true, curves: square } });
  assert.ok(added.ok);
  if (!added.ok) return;
  const sc = withDerived(added.value);
  const back = fromJSON(JSON.parse(JSON.stringify(toJSON(sc))));
  assert.deepEqual(projectionsOf(back), projectionsOf(sc));
  const count = (which: "ordinary" | "construction" | "reference") => [...linePairsBySketch(sc, new Set(), which).values()].flat().length;
  assert.equal(count("reference"), 4 * 6, "four pieces, two points each");
  assert.equal(count("construction"), 0, "not drawn a second time as construction lines");
  assert.equal(count("ordinary"), 0);
  assert.notEqual(settings.theme.sketch.reference, settings.theme.sketch.construction, "a colour of its own, from the table");
  assert.ok(settings.theme.sketch.referenceDash > 0);
});

test("[in_2704] the kernel's answer is written into the record; an answer with nothing keeps the lines where they last were and records why; the same answer changes nothing", () => {
  const added = apply(emptyScene(), { type: "addProjection", record: { id: "j_001", plane: XY, whole: true, curves: [] } });
  assert.ok(added.ok);
  if (!added.ok) return;
  assert.deepEqual(projectionRequests(added.value), [{ id: "j_001", at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], whole: true }]);
  assert.equal(partsOfProjection(withProjections(added.value), "j_001").length, 0, "no lines before the first answer");
  const first = withProjected(added.value, [{ id: "j_001", curves: square, approx: 0 }]);
  assert.deepEqual(projectionsOf(first)[0]!.curves, square);
  assert.equal(withProjected(first, [{ id: "j_001", curves: square, approx: 0 }]), first, "the same scene comes back");
  const lost = withProjected(first, [{ id: "j_001", curves: [], approx: 0, error: "the body it was projected from is not there any more" }]);
  assert.deepEqual(projectionsOf(lost)[0]!.curves, square, "the lines stay where they last were");
  assert.match(projectionsOf(lost)[0]!.lost ?? "", /not there any more/);
  const found = withProjected(lost, [{ id: "j_001", curves: square.slice(0, 2), approx: 0 }]);
  assert.equal(projectionsOf(found)[0]!.lost, undefined);
  assert.equal(projectionsOf(found)[0]!.curves.length, 2);
});

test("[in_2704] a curve is drawn as what it is: an arc with its centre, a whole circle, points as a spline; a sketch on a face shown where its face is now takes the curves along", () => {
  const curves: ProjectedCurve[] = [{ kind: "arc", a: [5, 0, 0], m: [0, 5, 0], b: [-5, 0, 0] }, { kind: "circle", centre: [20, 0, 0], radius: 3 }, { kind: "points", pts: [[0, 0, 0], [1, 2, 0], [2, 3, 0], [3, 3.5, 0]] }];
  const parts = curveParts(curves, "j_001.k", { at: [0, 0, 4], n: [0, 0, 1] }, { plane: XY }, { movable: false, construction: true, reference: true });
  const arc = parts.find((p) => p.ref === "d/j_001.k0") as Extract<Part, { kind: "line" }>;
  assert.equal(arc.center, "d/j_001.k0c");
  assert.equal(arc.ccw, true, "through its middle point, counter-clockwise seen along the normal");
  const centre = parts.find((p) => p.ref === "d/j_001.k0c") as unknown as { at: V };
  assert.ok(near(centre.at[0], 0) && near(centre.at[1], 0) && near(centre.at[2], 4), "brought onto the plane as it is now, along its normal");
  assert.equal((parts.find((p) => p.ref === "d/j_001.k1") as Extract<Part, { kind: "circle" }>).radius, 3);
  assert.equal((parts.find((p) => p.ref === "d/j_001.k2") as Extract<Part, { kind: "line" }>).spline?.length, 2, "the points between its ends");
});

test("[in_2704] the reference kind follows the body: a box made taller, its projection onto the front plane is taller, with no command but the change to the box", () => {
  const { st, step } = projecting(XZ, 20);
  let s2 = reduce(select(st, [body(st.session).ref]), { type: "runAction", id: "project:kind:reference" }, env);
  s2 = reduce(s2, { type: "typed", key: "Enter", shift: false }, env);
  assert.equal(s2.awaiting, null, "the tool closed");
  assert.equal(projectionsOf(scene(s2.session)).length, 1);
  const rec = projectionsOf(scene(s2.session))[0]!;
  assert.ok(rec.sketch, "it belongs to the sketch that is open");
  const top = (s: Session): number => Math.max(...partsOfProjection(scene(s), rec.id).flatMap((r) => { const p = scene(s).parts[r]!; return p.kind === "corner" ? [p.at[2]] : []; }));
  assert.ok(near(top(s2.session), 20));
  const taller = run(s2.session, { type: "setStepParams", id: step, params: { depth: 35 } });
  assert.equal(taller.message ?? null, null);
  assert.ok(near(top(taller), 35), "the lines are where the body is now");
  assert.equal(lines(taller, isReference).length, 4);
  // saved and opened again it is still a projection that follows
  assert.ok(readsBody(saveText(taller)), "a file with a projection is made again against the kernel");
  const again = openSession(kernel, saveText(taller));
  assert.ok(again.ok);
  if (again.ok) assert.ok(near(top(again.value), 35));
});

test("[in_2704] a body that is gone: the reference lines stay where they last were and the compiler says why, in plain words", () => {
  const { st, step } = projecting(XZ, 20);
  let s2 = reduce(select(st, [body(st.session).ref]), { type: "runAction", id: "project:kind:reference" }, env);
  s2 = reduce(s2, { type: "typed", key: "Enter", shift: false }, env);
  const id = projectionsOf(scene(s2.session))[0]!.id;
  const gone = run(s2.session, { type: "removeStep", id: step });
  assert.equal(lines(gone, isReference).length, 4, "still there, as they were");
  // (with no body there is nothing to ask the kernel: the record keeps its last curves)
  assert.equal(projectionsOf(scene(gone))[0]!.curves.length, 4);
  assert.equal(projectionsOf(scene(gone))[0]!.id, id);
});

// ---------- the two kinds that are drawn once

test("[in_2704] real lines are an ordinary copy: they close a profile, can be moved, and stay when the body changes; construction lines are the same, dashed, and close nothing", () => {
  const sc0 = emptyScene();
  const real = drawProjection(sc0, XY, square, false)!;
  assert.equal(real.skipped, 0);
  const made = apply(sc0, real.command);
  assert.ok(made.ok);
  if (!made.ok) return;
  const sc = withDerived(made.value);
  const sides = real.lines.map((r) => sc.parts[r]!);
  assert.ok(sides.every((p) => p.kind === "line" && p.movable && !isConstruction(p) && !isReference(p)));
  assert.equal(Object.values(sc.parts).filter((p) => p.kind === "corner" && p.origin === "drawn" && !p.derived).length, 4, "ends that meet share a corner");
  assert.equal(Object.values(sc.parts).filter((p) => p.kind === "face" && p.origin === "drawn").length, 1, "a closed profile");
  const cons = drawProjection(sc0, XY, square, true)!;
  const made2 = apply(sc0, cons.command);
  assert.ok(made2.ok);
  if (!made2.ok) return;
  const sc2 = withDerived(made2.value);
  assert.ok(cons.lines.every((r) => isConstruction(sc2.parts[r]) && !isReference(sc2.parts[r]) && sc2.parts[r]!.movable));
  assert.equal(Object.values(sc2.parts).filter((p) => p.kind === "face" && p.origin === "drawn").length, 0);
});

test("[in_2704] the tool with Real chosen draws the outline as lines of the open sketch and leaves no record: nothing follows the body afterwards", () => {
  const { st, step } = projecting(XZ, 20);
  let s2 = reduce(select(st, [body(st.session).ref]), { type: "runAction", id: "project:kind:real" }, env);
  s2 = reduce(s2, { type: "typed", key: "Enter", shift: false }, env);
  assert.equal(s2.awaiting, null);
  assert.equal(projectionsOf(scene(s2.session)).length, 0);
  const drawn = lines(s2.session, (p) => p.plane === XZ && !isConstruction(p));
  assert.equal(drawn.length, 4);
  assert.ok(drawn.every((p) => p.movable && !!p.sketch));
  const top = (s: Session): number => Math.max(...drawn.flatMap((p) => (p.kind === "line" ? [at(s, p.a)[2], at(s, p.b)[2]] : [])));
  const taller = run(s2.session, { type: "setStepParams", id: step, params: { depth: 35 } });
  assert.ok(near(top(taller), 20), "a copy: it stays as it was drawn");
});

test("[in_2704] the tool with Construction chosen draws the same lines as construction geometry of the sketch", () => {
  const { st } = projecting(XZ, 20);
  let s2 = reduce(select(st, [body(st.session).ref]), { type: "runAction", id: "project:kind:construction" }, env);
  s2 = reduce(s2, { type: "typed", key: "Enter", shift: false }, env);
  const drawn = lines(s2.session, (p) => p.plane === XZ);
  assert.equal(drawn.length, 4);
  assert.ok(drawn.every((p) => isConstruction(p) && !isReference(p) && p.movable));
});

// ---------- the tool: where it is, what it asks, what it refuses

test("[in_2705] Project is in the Sketch ring with the other sketch tools, has a keyboard action with no key of its own, and a key set on it starts it", () => {
  const items = ringItemsNow(createSession(kernel)) as { id: string; children?: { id: string; label: string; icon?: string; enabled: boolean }[] }[];
  const item = items.find((i) => i.id === "sketch")!.children!.find((c) => c.id === PROJECT_ID)!;
  assert.equal(item.label, "Project");
  assert.ok(item.icon && item.enabled);
  const row = KEY_ACTIONS.find((a) => a.run === PROJECT_ID)!;
  assert.deepEqual([row.id, row.label, row.group], ["project", "Project", "Sketch"]);
  assert.equal(settings.input.keys[row.id], undefined, "no default key");
  const keys = { ...settings.input.keys, [row.id]: ["j"] };
  assert.deepEqual(keyIntents({ kind: "key", key: "j", down: true, mods: { shift: false, ctrl: false, alt: false }, t: 0 }, { ...settings.input, keys }), [{ type: "runAction", id: PROJECT_ID, key: true }]);
});

test("[in_2704] Project needs an open sketch and says so; in one it waits, with its choices on the bar and none of the three kinds chosen for the person", () => {
  const { s } = box();
  const out = reduce({ ...createState(s), cam: homeCamera() }, { type: "runAction", id: PROJECT_ID }, env);
  assert.equal(out.awaiting, null);
  assert.equal(out.session.message, PROJECT_WORDS.needsSketch);
  const { st } = projecting();
  assert.deepEqual(st.awaiting?.project, { what: "outline", kind: null });
  assert.equal(st.session.message, PROJECT_WORDS.ask);
  const opts = optionsOf(st);
  assert.deepEqual(opts.map((o) => [o.group, o.label, o.on]), [["Project", "Body outline", true], ["Project", "Faces and edges", false], ["Lines", "Construction", false], ["Lines", "Reference", false], ["Lines", "Real", false]]);
  assert.ok(opts.every((o) => o.title.length > 20), "each says what it means");
  assert.ok(opts.length <= 6 && opts.reduce((n, o) => n + o.label.length, 0) <= 60, "they fit the bar's strip");
  // applied with no kind chosen: nothing is drawn, it says to choose, and waits on
  const asked = reduce(select(st, [body(st.session).ref]), { type: "typed", key: "Enter", shift: false }, env);
  assert.equal(asked.session.message, PROJECT_WORDS.chooseKind);
  assert.ok(asked.awaiting?.project);
  assert.equal(asked.session.history, st.session.history, "nothing was made");
  // a choice is kept, and choosing does not close the tool
  const chosen = reduce(asked, { type: "runAction", id: "project:kind:reference" }, env);
  assert.equal(chosen.awaiting?.project?.kind, "reference");
  assert.ok(optionsOf(chosen).find((o) => o.label === "Reference")!.on);
  // Esc leaves it with nothing made
  const left = reduce(chosen, { type: "escape" }, env);
  assert.equal(left.awaiting, null);
  assert.equal(left.session.history, st.session.history);
});

test("[in_2704] what the picks stand for: with Body outline a face or an edge stands for its body; with Faces and edges, for itself; lines of a sketch are refused in plain words", () => {
  const { s } = box();
  const sc = scene(s);
  const face = Object.values(sc.parts).find((p) => p.kind === "plane" && p.origin === "body" && near(p.at[2], 20))!;
  const edge = Object.values(sc.parts).find((p) => p.kind === "line" && p.origin === "body")!;
  const outline = projectSources(sc, [face.ref, edge.ref], "outline");
  assert.ok("sources" in outline && outline.sources.length === 1 && (outline.sources[0]!.body !== undefined || outline.sources[0]!.whole), "one body, once");
  const picked = projectSources(sc, [face.ref, edge.ref], "picked");
  assert.ok("sources" in picked && picked.sources[0]!.faces?.length === 1 && picked.sources[0]!.edges?.length === 1);
  if ("sources" in picked) { const f = picked.sources[0]!.faces![0]!; assert.ok(near(f.point[2], 20) && f.n && near(f.n[2], 1), "a point of the face and its normal, to find it again"); }
  const drawn = Object.values(sc.parts).find((p) => p.kind === "line" && p.origin === "drawn")!;
  const no = projectSources(sc, [drawn.ref], "outline");
  assert.ok("why" in no && no.why === PROJECT_WORDS.notBody);
  assert.ok("why" in projectSources(sc, [], "outline"));
  // nothing picked: Apply says what to click
  const made = projectCommand(s, sc, XZ, [], { what: "outline", kind: "real" });
  assert.ok("why" in made && made.why === PROJECT_WORDS.nothing);
});

test("[in_2704] while Project waits, a face that is clicked for it brings up no arrows of its own", () => {
  const { st } = projecting();
  const face = Object.values(scene(st.session).parts).find((p) => p.kind === "plane" && p.origin === "body" && near(p.at[2], 20))!;
  assert.equal(activeOp(select(st, [face.ref])), null);
});

test("[in_2704] Delete on a line of a reference projection takes the whole projection away; while a dimension is to it, it is refused with the reason", () => {
  const { st } = projecting(XZ, 20);
  let s2 = reduce(select(st, [body(st.session).ref]), { type: "runAction", id: "project:kind:reference" }, env);
  s2 = reduce(s2, { type: "typed", key: "Enter", shift: false }, env);
  const sc = scene(s2.session);
  const one = lines(s2.session, isReference)[0]!;
  const del = actionsFor(sc, [one.ref]).find((a) => a.id === "delete")!;
  assert.equal(del.label, "Delete projection");
  assert.ok(del.enabled);
  const after = run(s2.session, del.run(0) as never);
  assert.equal(projectionsOf(scene(after)).length, 0);
  assert.equal(lines(after, isReference).length, 0, "its lines went with it");
  // tied by a dimension from a corner of the drawing: refused, in plain words. (A constraint that only fixes a corner of the projection is not one to try this with: the corner stands still already, so the session
  // says it is already true of the sketch and does not add it, as it has since the redundant constraints were first said.)
  const end = (one as Extract<Part, { kind: "line" }>).a, [ex, ey, ez] = at(s2.session, end);
  const free = "d/e_900.p0" as Ref;
  let tied = run(s2.session, { type: "addPart", part: { ref: free, kind: "corner", origin: "drawn", plane: XZ, movable: true, at: [ex + 7, ey, ez] } } as never);
  tied = run(tied, { type: "addRelation", relation: { id: nextId(scene(tied), "r"), kind: "distance", parts: [free, end], value: 7 } } as never);
  assert.equal(tied.message ?? null, null, "the dimension was taken");
  assert.ok(scene(tied).relations.some((r) => r.parts.includes(end)), "and is to the projection's corner");
  const del2 = actionsFor(scene(tied), [one.ref]).find((a) => a.id === "delete")!;
  assert.equal(del2.enabled, false);
  assert.match(del2.why ?? "", /constraint or a dimension/);
});

test("[in_2704] a sketch deleted whole takes its reference projections with it: deleting parts that include a projection's lines removes the projection, and a corner a drawn line still starts from stays as an ordinary corner", () => {
  const added = apply(emptyScene(), { type: "addProjection", record: { id: "j_001", plane: XY, whole: true, curves: square } });
  assert.ok(added.ok);
  if (!added.ok) return;
  let sc = withDerived(added.value);
  // a line of the drawing from a corner of the projection
  const from = "d/j_001.k0a" as Ref;
  for (const c of [
    { type: "addPart", part: { ref: "d/e_050.p1", kind: "corner", origin: "drawn", plane: XY, movable: true, at: [-5, -5, 0] } },
    { type: "addPart", part: { ref: "d/e_050.s0", kind: "line", origin: "drawn", plane: XY, movable: true, a: from, b: "d/e_050.p1" } },
  ] as never[]) { const r = apply(sc, c); assert.ok(r.ok); if (r.ok) sc = r.value; }
  const out = apply(sc, { type: "deleteParts", refs: ["d/j_001.k1" as Ref, "d/j_001.k2" as Ref] });
  assert.ok(out.ok, out.ok ? "" : out.error);
  if (!out.ok) return;
  assert.equal(projectionsOf(out.value).length, 0);
  assert.equal(Object.values(out.value.parts).filter((p) => isReference(p)).length, 0);
  assert.equal(out.value.parts[from]?.movable, true, "the corner the drawn line starts from is the drawing's now");
  assert.ok(out.value.parts["d/e_050.s0" as Ref], "and the line stays");
});

// After review (`in_2705`): a line of a reference projection keeps its name through a change of the body; a sketch a step is built from follows a reference line it is dimensioned to; the rough answers of a
// drag do not work projections out; Project ends when its sketch is left.
const sq = (w: number, h: number): ProjectedCurve[] => [
  { kind: "line", a: [0, 0, 0], b: [w, 0, 0] }, { kind: "line", a: [w, 0, 0], b: [w, h, 0] }, { kind: "line", a: [w, h, 0], b: [0, h, 0] }, { kind: "line", a: [0, h, 0], b: [0, 0, 0] },
];
/** A scene with one reference projection `j_001` on the XY plane with these curves, its lines made. */
function projected(curves: ProjectedCurve[]) {
  const added = apply(emptyScene(), { type: "addProjection", record: { id: "j_001", plane: XY, whole: true, curves } });
  assert.ok(added.ok);
  return withProjections(added.ok ? added.value : emptyScene());
}
const cornerAt = (sc: ReturnType<typeof emptyScene>, ref: string): V => (sc.parts[ref] as unknown as { at: V }).at;

test("[in_2705] a curve of a reference projection keeps its name when the body gains a curved piece (a hole through it): the kernel's answer lists curves first and may read a line the other way round, and every line and every end is still the one it was", () => {
  const sc = projected(sq(40, 20));
  // the next answer: a circle first, the four sides in another order, two of them read from the other end
  const next: ProjectedCurve[] = [
    { kind: "circle", centre: [20, 10, 0], radius: 3 },
    { kind: "line", a: [0, 20, 0], b: [40, 20, 0] }, { kind: "line", a: [0, 0, 0], b: [0, 20, 0] }, { kind: "line", a: [0, 0, 0], b: [40, 0, 0] }, { kind: "line", a: [40, 0, 0], b: [40, 20, 0] },
  ];
  const after = withProjections(withProjected(sc, [{ id: "j_001", curves: next, approx: 0 }]));
  const rec = projectionsOf(after)[0]!;
  assert.equal(rec.curves.length, 5);
  assert.deepEqual(curveNames(rec), [0, 1, 2, 3, 4], "the four sides keep 0 to 3, the circle is new: 4");
  for (const k of [0, 1, 2, 3]) for (const end of ["a", "b"]) assert.deepEqual(cornerAt(after, `d/j_001.k${k}${end}`), cornerAt(sc, `d/j_001.k${k}${end}`), `side ${k}, end ${end}, is where it was`);
  assert.equal(after.parts["d/j_001.k4"]?.kind, "circle");
  assert.equal(withProjected(after, [{ id: "j_001", curves: next, approx: 0 }]), after, "the same answer again changes nothing");
});

test("[in_2705] a body made wider: each side of the outline is the side that looks most like it, so a dimension to the right side stays on the right side", () => {
  const sc = projected(sq(40, 20));
  const wider = sq(55, 20);
  const after = withProjections(withProjected(sc, [{ id: "j_001", curves: [wider[2]!, wider[3]!, wider[0]!, wider[1]!], approx: 0 }]));
  assert.deepEqual(curveNames(projectionsOf(after)[0]!), [0, 1, 2, 3]);
  assert.deepEqual([cornerAt(after, "d/j_001.k1a"), cornerAt(after, "d/j_001.k1b")], [[55, 0, 0], [55, 20, 0]], "side 1 is the right side, moved");
  assert.deepEqual([cornerAt(after, "d/j_001.k3a"), cornerAt(after, "d/j_001.k3b")], [[0, 20, 0], [0, 0, 0]], "side 3 is the left side, as it was");
  // (the pairing itself: old place to new place, and a line read the other way round is turned back)
  const m = carried([{ kind: "line", a: [0, 0, 0], b: [10, 0, 0] }], [{ kind: "arc", a: [0, 0, 0], m: [5, 5, 0], b: [10, 0, 0] }, { kind: "line", a: [12, 0, 0], b: [0, 0, 0] }]);
  assert.deepEqual(m.to, [1], "a line is never an arc");
  assert.deepEqual(m.curves[1], { kind: "line", a: [0, 0, 0], b: [12, 0, 0] });
});

test("[in_2705] a line the body does not show any more: it goes when nothing is made from it; with a constraint to it, it stays where it was, the record says so, and nothing of the person's is taken away", () => {
  const sc = projected(sq(40, 20));
  const three = sq(40, 20).slice(0, 3);
  // nothing made from it: the fourth side goes, the others keep their names
  const plain = withProjections(withProjected(sc, [{ id: "j_001", curves: three, approx: 0 }]));
  assert.equal(projectionsOf(plain)[0]!.curves.length, 3);
  assert.equal(plain.parts["d/j_001.k3"], undefined);
  assert.equal(projectionsOf(plain)[0]!.lost, undefined);
  // a constraint to an end of the fourth side
  const tied = apply(sc, { type: "addRelation", relation: { id: "r_001", kind: "fixed", parts: ["d/j_001.k3a"] } } as never);
  assert.ok(tied.ok);
  if (!tied.ok) return;
  assert.deepEqual([...curvesInUse(tied.value, "j_001")], [3]);
  const held = withProjections(withProjected(tied.value, [{ id: "j_001", curves: three, approx: 0 }]));
  const rec = projectionsOf(held)[0]!;
  assert.equal(rec.curves.length, 4, "the side is kept");
  assert.deepEqual(rec.gone, [3]);
  assert.match(rec.lost ?? "", /1 of its lines is not in what the body shows now/);
  assert.deepEqual(cornerAt(held, "d/j_001.k3a"), [0, 20, 0], "where it last was");
  assert.equal(held.relations.length, 1, "the constraint is still there, and still has its part");
  assert.ok(held.relations[0]!.parts.every((q) => q in held.parts));
  // a new curve never takes the name of one that is kept
  const more = withProjected(held, [{ id: "j_001", curves: [...three, { kind: "circle", centre: [5, 5, 0], radius: 1 }], approx: 0 }]);
  assert.deepEqual(curveNames(projectionsOf(more)[0]!).slice().sort((a, b) => a - b), [0, 1, 2, 3, 4]);
  // the body shows the side again: it is that side again, and the record no longer says it is gone
  const back = withProjected(held, [{ id: "j_001", curves: sq(40, 20), approx: 0 }]);
  assert.equal(projectionsOf(back)[0]!.gone, undefined);
  assert.equal(projectionsOf(back)[0]!.lost, undefined);
  assert.deepEqual(curveNames(projectionsOf(back)[0]!), [0, 1, 2, 3]);
  // the names are in the file
  assert.deepEqual(projectionsOf(fromJSON(toJSON(held)))[0], rec);
});

test("[in_2705] a sketch a step is built from, dimensioned to a reference line, is not held where it is: the line moves with the body and the sketch follows it, with no conflict", () => {
  let sc = projected([{ kind: "line", a: [-50, 30, 0], b: [50, 30, 0] }]);
  const r = drawSquaredRectangle(sc, XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]);
  const drawn = apply(sc, r.command);
  assert.ok(drawn.ok);
  if (!drawn.ok) return;
  const stepped = apply(drawn.value, { type: "addStep", step: { id: "s_001", type: "extrude", parts: r.lines, params: { depth: 5 } } } as never);
  assert.ok(stepped.ok);
  if (!stepped.ok) return;
  sc = stepped.value;
  const corner = (sc.parts[r.lines[0]!] as Extract<Part, { kind: "line" }>).a;
  const gap = 30 - cornerAt(sc, corner)[1];
  const tied = apply(sc, { type: "addRelation", relation: { id: "r_001", kind: "distance", parts: [corner, "d/j_001.k0"], value: gap } } as never);
  assert.ok(tied.ok);
  if (!tied.ok) return;
  const still = solveScene(tied.value);
  assert.ok(still.planes.every((p) => p.status === "ok"));
  // the body moves the line 5 further away
  const moved = withProjections(withProjected(tied.value, [{ id: "j_001", curves: [{ kind: "line", a: [-50, 35, 0], b: [50, 35, 0] }], approx: 0 }]));
  const out = solveScene(moved);
  assert.ok(out.planes.every((p) => p.status === "ok"), "no conflict between a hold on the built sketch and the dimension");
  assert.ok(near(Math.abs(35 - cornerAt(out.scene, corner)[1]), Math.abs(gap), 1e-5), "the corner is the dimension away from the line as it is now");
  assert.ok(out.moves.some((m) => m.type === "movePart" && m.ref === corner), "the built corner moved, so the model is made again with it there");
  assert.deepEqual(cornerAt(out.scene, "d/j_001.k0a"), [-50, 35, 0], "the reference line is never moved by the drawing");
});

test("[in_2705] across a change of the body: a second body's sketch dimensioned to the top of the first body's outline goes up with it when the first body is made taller", () => {
  let { s, step } = box(20);
  const r = drawSquaredRectangle(scene(s), XZ, [50, 0, 0], [60, 0, 10], [1, 0, 0], [0, 0, 1]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 5 } } });
  const first = Object.values(scene(s).parts).find((p): p is Extract<Part, { kind: "body" }> => p.kind === "body" && !!p.bbox && p.bbox.max[0] < 45)!;
  assert.ok(first, "two bodies, the box among them");
  let st: AppState = { ...createState(s), cam: homeCamera(), sketchOn: { ref: XZ, centre: [0, 0, 0], n: [0, -1, 0] } as never };
  st = reduce(st, { type: "runAction", id: PROJECT_ID }, env);
  st = reduce(select(st, [first.ref]), { type: "runAction", id: "project:kind:reference" }, env);
  st = reduce(st, { type: "typed", key: "Enter", shift: false }, env);
  s = st.session;
  const rec = projectionsOf(scene(s))[0]!;
  const top = (x: Session): Extract<Part, { kind: "line" }> => lines(x, isReference).find((p): p is Extract<Part, { kind: "line" }> => p.kind === "line" && near(at(x, p.a)[2], at(x, p.b)[2]) && at(x, p.a)[2] > 1)!;
  const line = top(s);
  assert.ok(near(at(s, line.a)[2], 20));
  const high = r.lines.flatMap((l) => { const p = scene(s).parts[l] as Extract<Part, { kind: "line" }>; return [p.a, p.b]; }).find((c) => near(at(s, c)[2], 10))!;
  s = run(s, { type: "addRelation", relation: { id: nextId(scene(s), "r"), kind: "distance", parts: [high, line.ref], value: 10 } } as never);
  assert.equal(s.message ?? null, null);
  const taller = run(s, { type: "setStepParams", id: step, params: { depth: 35 } });
  assert.equal(taller.message ?? null, null, "no conflict");
  assert.ok(taller.outcome.solve.planes.every((p) => p.status === "ok"));
  assert.equal(scene(taller).parts[line.ref]?.kind, "line", "the top line is still the line the dimension is to");
  assert.ok(near(at(taller, line.a)[2], 35), "and it is where the body's top is now");
  assert.ok(near(Math.abs(35 - at(taller, high)[2]), 10, 1e-4), "the second body's sketch followed it");
  assert.equal(projectionsOf(scene(taller))[0]!.id, rec.id);
});

test("[in_2705] the rough answers made while a size is dragged do not work projections out; the whole answer does", () => {
  const graph = { params: {}, ops: boxOps, names: true, projections: [{ id: "j_1", at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], whole: true }] } as never;
  const answered = (r: unknown): ProjectionAnswer[] | undefined => (r as { projections?: ProjectionAnswer[] }).projections;
  kernel.draft = true;
  try { assert.equal(answered(kernel.evaluate(graph)), undefined, "a draft"); } finally { kernel.draft = false; }
  kernel.lite = true;
  try { assert.equal(answered(kernel.evaluate(graph)), undefined, "a lite answer"); } finally { kernel.lite = false; }
  assert.equal(answered(kernel.evaluate(graph))?.[0]?.curves.length, 4);
  // an answer without projections leaves the record, and so the lines, as they were
  const sc = projected(sq(40, 20));
  assert.equal(withProjected(sc, undefined), sc);
});

test("[in_2705] Project ends when its sketch is left: after Finish sketch its bar is gone and a click is an ordinary click again", () => {
  const { st } = projecting();
  assert.ok(st.awaiting?.project);
  const out = reduce(st, { type: "exitSketch" }, env);
  assert.equal(out.sketchOn, null);
  assert.equal(out.awaiting, null, "Project no longer waits");
  assert.ok(!optionsOf(out).some((o) => o.group === PROJECT_WORDS.whatGroup || o.group === PROJECT_WORDS.kindGroup), "its choices are off the bar");
  assert.notEqual(out.session.message, PROJECT_WORDS.ask);
  assert.equal(out.session.history, st.session.history, "nothing was made");
  // left any other way (the sketch's plane gone, the sketch's pencil): the same
  const other = reduce({ ...st, sketchOn: null }, { type: "runAction", id: "project:kind:reference" }, env);
  assert.equal(other.awaiting, null);
});
