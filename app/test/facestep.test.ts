// A face or an edge of a body finds the step that made it (`dec_feature_face_to_step`, `in_2703`): selecting one lights that step's row in History (marked, not chosen: Delete is as before), and with the
// list closed the bottom line offers "Edit the step that made this".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { worldRef } from "../src/shared/ref.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run, openSession } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { faceEdit } from "../src/interaction/faceedit.ts";
import { stepOfPart, stepOfSelection } from "../src/interaction/facestep.ts";
import { facesOfEdge } from "../src/operation/roundcaps.ts";
import { drawSquaredRectangle, drawCircle } from "../src/operation/build.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { editCommand } from "../src/interaction/faceedit.ts";
import { nextId } from "../src/operation/scene.ts";
import type { Part } from "../src/operation/part.ts";
import { normalOfPlane } from "../src/operation/part.ts";
import { keptThrough } from "../src/operation/throughcut.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 };
const size = { w: 800, h: 600 };
/** a block 30 x 20 x 10 made by one extrusion */
function block(): { s: Session; step: string } {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [30, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const step = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: step, type: "extrude", parts: r.lines, params: { depth: 10 } } });
  return { s, step };
}
const partsOf = (s: Session): Part[] => Object.values(scene(s).parts) as Part[];
const select = (st: AppState, refs: string[]): AppState => ({ ...st, session: { ...st.session, click: { ...st.session.click, selection: refs as never } } });

test("[in_2703] the end and the sides of an extrusion, and an edge between them, find the extrusion", () => {
  const { s, step } = block(), sc = scene(s);
  const faces = partsOf(s).filter((p) => p.kind === "plane" && p.origin === "body");
  assert.equal(faces.length, 6);
  const top = faces.find((f) => faceEdit(sc, f.ref)?.kind === "depth")!;
  assert.deepEqual(stepOfPart(sc, top.ref), { step, by: "part" });
  for (const f of faces) assert.equal(stepOfPart(sc, f.ref)?.step, step, `${f.ref}: the block has only the one step`);
  // one body: its faces carry no `of` (`compiler/body.ts`), so the step of the body is found by "the only body there is" (`bodyOfPart`); it was null, and such a face lit no row
  assert.ok(faces.every((f) => !("of" in f) || !f.of), "a face of the only body does not name it");
  for (const f of faces.filter((x) => faceEdit(sc, x.ref) === null)) assert.deepEqual(stepOfPart(sc, f.ref), { step, by: "body" }, `${f.ref}: a face that does not say its step is on the body the step made`);
  for (const e of partsOf(s).filter((p) => p.kind === "line" && p.origin === "body")) assert.equal(stepOfPart(sc, e.ref)?.step, step, `${e.ref}: every edge of the block finds the one step, as its own or as its body's`);
  const edge = partsOf(s).find((p) => p.kind === "line" && p.origin === "body" && facesOfEdge(sc, p.ref).length === 2)!;
  assert.ok(edge, "a straight edge between two flat faces");
  assert.equal(stepOfPart(sc, edge.ref)?.step, step);
});

test("[in_2703] only a face or an edge of a body has a step that made it; and only one of them selected alone", () => {
  const { s } = block(), sc = scene(s);
  const body = partsOf(s).find((p) => p.kind === "body")!;
  const drawn = partsOf(s).find((p) => p.kind === "line" && p.origin === "drawn")!;
  assert.equal(stepOfPart(sc, body.ref), null, "the body itself is not a face");
  assert.equal(stepOfPart(sc, drawn.ref), null, "a line of the sketch is not an edge of the body");
  assert.equal(stepOfPart(sc, XY), null);
  const faces = partsOf(s).filter((p) => p.kind === "plane" && p.origin === "body");
  assert.equal(stepOfSelection(sc, []), null);
  assert.ok(stepOfSelection(sc, [faces[0]!.ref]));
  assert.equal(stepOfSelection(sc, [faces[0]!.ref, faces[1]!.ref]), null, "two faces: nothing is lit");
});

test("[in_2703] a fillet's face finds the fillet, not the step that made the body", () => {
  const s = (openSession(kernel, readFileSync(new URL("./fixtures/hollow-rotated.cad.json", import.meta.url), "utf8")) as unknown as { value: Session }).value;
  const sc = scene(s);
  const fillets = partsOf(s).filter((p) => p.kind === "plane" && p.origin === "body" && p.rounded === "TORUS");
  assert.ok(fillets.length >= 1);
  for (const f of fillets) {
    const e = faceEdit(sc, f.ref) as { kind: string; step: string };
    assert.deepEqual(stepOfPart(sc, f.ref), { step: e.step, by: "part" });
    assert.equal(sc.steps.find((x) => x.id === e.step)?.type, "edgeMod");
  }
});

test("[in_2703] the edge a fillet leaves along a flat face is the fillet's, not the extrusion's; an edge the fillet did not touch is still the extrusion's", () => {
  const { s: s0, step } = block(), sc0 = scene(s0);
  const at = (sc: ReturnType<typeof scene>, r: string): number[] => (sc.parts[r] as unknown as { at: number[] }).at;
  // the top edge along x at y = 0
  const top = partsOf(s0).find((p) => p.kind === "line" && p.origin === "body" && [p.a, p.b].every((c) => Math.abs(at(sc0, c)[1]!) < 1e-6 && Math.abs(at(sc0, c)[2]! - 10) < 1e-6))!;
  assert.ok(top, "the top front edge");
  const fillet = nextId(sc0, "s");
  const s = run(s0, { type: "addStep", step: { id: fillet, type: "edgeMod", parts: [top.ref], params: { mode: "fillet", value: 2 } } });
  assert.equal(s.message, null);
  const sc = scene(s);
  const straight = partsOf(s).filter((p): p is Extract<Part, { kind: "line" }> => p.kind === "line" && p.origin === "body" && !p.circle && !p.mid);
  const tangent = straight.filter((l) => l.sides?.length === 2 && l.sides.some((x) => !x.plane));
  assert.equal(tangent.length, 2, "the two straight edges where the fillet's face runs into the flat faces beside it");
  for (const l of tangent) {
    assert.equal(facesOfEdge(sc, l.ref).length, 1, "only one flat face is beside it: the rule of the two flat faces alone credited the extrusion");
    assert.deepEqual(stepOfPart(sc, l.ref), { step: fillet, by: "part" }, `${l.ref}: made by the fillet`);
  }
  const untouched = straight.find((l) => [l.a, l.b].every((c) => Math.abs(at(sc, c)[1]! - 20) < 1e-6 && Math.abs(at(sc, c)[2]! - 10) < 1e-6))!;
  assert.ok(untouched, "the top back edge");
  assert.equal(stepOfPart(sc, untouched.ref)?.step, step);
  // no edge is said to be the extrusion's own unless both faces beside it are flat
  for (const l of partsOf(s).filter((p): p is Extract<Part, { kind: "line" }> => p.kind === "line" && p.origin === "body")) {
    const m = stepOfPart(sc, l.ref);
    if (m?.by === "part" && m.step === step) assert.ok(!l.circle && !l.mid && (l.sides ?? []).every((x) => x.plane), `${l.ref}: the extrusion's own edge lies between two flat faces`);
  }
});

test("[in_2703] with History open, one face selected marks the row of its step: marked, not chosen, so Delete is as before", () => {
  const { s, step } = block();
  const top = partsOf(s).find((p) => p.kind === "plane" && p.origin === "body" && faceEdit(scene(s), p.ref)?.kind === "depth")!;
  const open: AppState = { ...createState(s), panel: "history" };
  assert.ok(!frameOf(open, size).panel!.rows.some((r) => r.made), "nothing selected: no row is marked");
  const st = select(open, [top.ref]);
  const rows = frameOf(st, size).panel!.rows;
  assert.deepEqual(rows.filter((r) => r.made).map((r) => r.id), [step]);
  assert.equal(st.stepSel, null, "the step is not the chosen one: Delete does not take it");
  assert.ok(!frameOf(st, size).notices.some((n) => n.action?.label === "Edit the step that made this"), "the list is open: the row has its pencil, the bottom line does not repeat it");
  const body = partsOf(s).find((p) => p.kind === "body")!;
  assert.ok(!frameOf(select(open, [body.ref]), size).panel!.rows.some((r) => r.made), "a whole body selected marks no step this way");
});

test("[in_2703] with the list closed, one face selected is offered \"Edit the step that made this\": an offer, and pressing it opens the step in History", () => {
  const { s, step } = block();
  const top = partsOf(s).find((p) => p.kind === "plane" && p.origin === "body" && faceEdit(scene(s), p.ref)?.kind === "depth")!;
  const st = select(createState(s), [top.ref]);
  assert.equal(st.panel, null);
  const note = frameOf(st, size).notices.find((n) => n.kind === "status");
  assert.ok(note && /^This face was made by the step /.test(note.text), note?.text ?? "no line");
  assert.equal(note!.action?.label, "Edit the step that made this");
  assert.deepEqual(note!.action?.intent, { type: "stepEdit", id: step, list: true });
  assert.equal(st.stepEdit, null, "nothing is opened until the button is pressed");
  const after = reduce(st, note!.action!.intent, env);
  assert.equal(after.panel, "history", "the list is opened with the step");
  assert.ok(after.stepSel === step || after.stepEdit === step || !!after.op, "the step is the one opened");
});

/**
 * The model of the page checks of `in_2740`: a block 60 x 40 x 10 on the XY plane, a hole cut 10 deep from a circle on its top (so the cut ends at z = 0, in the plane of the block's bottom and going out of it),
 * or a pocket when `deep` is less, and a second body of its own beside the block on the XY plane.
 */
function blockHoleAndBody(deep = 10): { s: Session; made: string; hole: string; other: string } {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [60, 40, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const made = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: made, type: "extrude", parts: r.lines, params: { depth: 10 } } });
  const top = partsOf(s).find((p) => p.kind === "plane" && p.origin === "body" && p.stable === `x_${made}:end`)!;
  const on = planeForDrawing(scene(s), top.ref);
  if (on.command) s = run(s, on.command);
  const c = drawCircle(scene(s), on.plane, [30, 20, 10], 5);
  s = run(s, c.command);
  const hole = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: hole, type: "extrude", parts: [c.circle], params: { depth: -deep, mode: "cut" } } });
  const r2 = drawSquaredRectangle(scene(s), XY, [70, 0, 0], [85, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r2.command);
  const other = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: other, type: "extrude", parts: r2.lines, params: { depth: 6, mode: "new" } } });
  assert.deepEqual(s.outcome.errors, {});
  return { s, made, hole, other };
}
const normalOfFace = (f: Extract<Part, { kind: "plane" }>): number[] => normalOfPlane(f) as unknown as number[];
const flatFaces = (s: Session): Extract<Part, { kind: "plane" }>[] => partsOf(s).filter((p): p is Extract<Part, { kind: "plane" }> => p.kind === "plane" && p.origin === "body" && !p.curved && !p.rounded);

test("[in_2743] a face in the plane where a cut ends is not said to be made by the cut: the bottom of the block it was cut down to, and of a body beside it, are their own steps' faces", () => {
  const { s, made, hole, other } = blockHoleAndBody(), sc = scene(s);
  assert.equal(partsOf(s).filter((p) => p.kind === "body").length, 2);
  const bottoms = flatFaces(s).filter((f) => f.stable?.endsWith(":start"));
  assert.deepEqual(bottoms.map((f) => f.stable).sort(), [`x_${made}:start`, `x_${other}:start`].sort(), "the bottom of each body, each named by the step that made it; both lie at z = 0, where the cut ends");
  for (const f of bottoms) {
    const e = faceEdit(sc, f.ref) as { step?: string } | null;
    assert.notEqual(e?.step, hole, `${f.stable}: not the end of the hole`);
    const own = f.stable === `x_${made}:start` ? made : other;
    assert.deepEqual(stepOfPart(sc, f.ref), { step: own, by: "body" }, `${f.stable}: it is on the body its own step made (as the base face of any extrusion is told, choice 6)`);
  }
  // the bottom line of the page, with the list closed: the second body's bottom is not offered the hole
  const note = frameOf(select(createState(s), [bottoms.find((f) => f.stable === `x_${other}:start`)!.ref]), size).notices.find((n) => n.kind === "status");
  assert.ok(note && /^This face is on a body made by the step /.test(note.text) && !/was made by the step/.test(note.text), note?.text ?? "no line");
  const open: AppState = { ...createState(s), panel: "history" };
  assert.deepEqual(frameOf(select(open, [bottoms.find((f) => f.stable === `x_${other}:start`)!.ref]), size).panel!.rows.filter((r) => r.made).map((r) => r.id), [other], "and with History open the row marked is the step that made that body");
  // no face of the model says the hole is its step by lying in a plane: the hole went through, it has no end
  assert.ok(flatFaces(s).every((f) => (faceEdit(sc, f.ref) as { step?: string } | null)?.step !== hole));
});

test("[in_2743] the History row of a hole lights the hole's wall, and not the faces that lie in the plane it ends in", () => {
  const { s, hole } = blockHoleAndBody();
  const st = reduce({ ...createState(s), panel: "history" }, { type: "panelRow", id: hole, act: "select" }, env);
  assert.equal(st.stepSel, hole);
  const lit = st.session.click.selection.map((r) => scene(s).parts[r]!) as Part[];
  assert.ok(lit.length >= 1, "something of the hole is lit");
  for (const p of lit) assert.ok(p.kind === "plane" && p.origin === "body" && !!p.curved && p.stable?.startsWith(`x_${hole}:side:`), `${p.ref} (${(p as { stable?: string }).stable}): only the round wall of the hole`);
});

test("[in_2743] the ends that are a step's own are told as before: the top of each body and the floor of a pocket change their step's depth, and a pocket's row lights its floor and its wall", () => {
  const { s, made, hole, other } = blockHoleAndBody(3), sc = scene(s);
  const edits = Object.fromEntries(flatFaces(s).map((f) => [f.stable ?? f.ref, faceEdit(sc, f.ref)]));
  assert.deepEqual(edits[`x_${made}:end`], { kind: "depth", step: made, depth: 10, along: 1 });
  assert.deepEqual(edits[`x_${other}:end`], { kind: "depth", step: other, depth: 6, along: 1 });
  assert.deepEqual(edits[`x_${hole}:end`], { kind: "depth", step: hole, depth: -3, along: 1 }, "the floor of the pocket is the end of the cut");
  const floor = flatFaces(s).find((f) => f.stable === `x_${hole}:end`)!;
  assert.deepEqual(stepOfPart(sc, floor.ref), { step: hole, by: "part" });
  assert.deepEqual(editCommand(sc, edits[`x_${hole}:end`]!, -2), { type: "setStepParams", id: hole, params: { depth: -5 } }, "pushed in 2 mm, the pocket is 5 deep");
  const st = reduce({ ...createState(s), panel: "history" }, { type: "panelRow", id: hole, act: "select" }, env);
  const lit = st.session.click.selection.map((r) => (sc.parts[r] as { stable?: string }).stable).sort();
  assert.deepEqual([...new Set(lit.map((n) => n?.replace(/#\d+$/, "")))].sort(), [`x_${hole}:end`, ...new Set(partsOf(s).filter((p) => p.kind === "plane" && !!p.curved && p.stable?.startsWith(`x_${hole}:side:`)).map((p) => (p as { stable: string }).stable.replace(/#\d+$/, "")))].sort());
});

test("[in_2743] a face is not another step's for carrying its name: the half of a block's top beside a slot is still the end of the block, and the split-off half's bottom is not the floor of the slot", () => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [60, 40, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const made = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: made, type: "extrude", parts: r.lines, params: { depth: 10 } } });
  const on = planeForDrawing(scene(s), partsOf(s).find((p) => p.kind === "plane" && p.origin === "body" && p.stable === `x_${made}:end`)!.ref);
  if (on.command) s = run(s, on.command);
  const slotOf = (depth: number): { s: Session; slot: string } => {
    const q = drawSquaredRectangle(scene(s), on.plane, [25, -5, 10], [35, 45, 10], [1, 0, 0], [0, 1, 0]);
    const drawn = run(s, q.command);
    const slot = nextId(scene(drawn), "s");
    return { s: run(drawn, { type: "addStep", step: { id: slot, type: "extrude", parts: q.lines, params: { depth, mode: "cut" } } }), slot };
  };
  { // a slot 4 deep across the top: the top is two faces, and the kernel names the one that lost the block's name as the slot's (`<slot>:start`); both are the end of the block, as before
    const { s: cut, slot } = slotOf(-4), sc = scene(cut);
    const tops = flatFaces(cut).filter((f) => normalOfFace(f)[2]! > 0.5 && Math.abs(f.at[2]! - 10) < 1e-6);
    assert.equal(tops.length, 2);
    assert.ok(tops.some((f) => f.stable?.startsWith(`x_${slot}:`)), "one of them carries the slot's name");
    for (const f of tops) assert.deepEqual(faceEdit(sc, f.ref), { kind: "depth", step: made, depth: 10, along: 1 }, `${f.stable}`);
    assert.deepEqual(faceEdit(sc, flatFaces(cut).find((f) => normalOfFace(f)[2]! > 0.5 && Math.abs(f.at[2]! - 6) < 1e-6)!.ref), { kind: "depth", step: slot, depth: -4, along: 1 }, "the slot's floor");
  }
  { // the slot through the block: two bodies; each half's top is the end of the block, and no bottom is the slot's (it went through: it has no floor)
    const { s: cut, slot } = slotOf(-10), sc = scene(cut);
    assert.equal(partsOf(cut).filter((p) => p.kind === "body").length, 2);
    const tops = flatFaces(cut).filter((f) => normalOfFace(f)[2]! > 0.5 && Math.abs(f.at[2]! - 10) < 1e-6);
    assert.equal(tops.length, 2);
    for (const f of tops) assert.deepEqual(faceEdit(sc, f.ref), { kind: "depth", step: made, depth: 10, along: 1 }, `${f.stable}`);
    for (const f of flatFaces(cut).filter((x) => normalOfFace(x)[2]! < -0.5)) assert.notEqual((faceEdit(sc, f.ref) as { step?: string } | null)?.step, slot, `${f.stable}: a bottom, in the plane the slot ends in`);
  }
});

test("[in_2743] the face of a body of its own that lies in the plane where an earlier extrusion ends, looking the same way, is that body's and not the extrusion's end", () => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [60, 40, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const made = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: made, type: "extrude", parts: r.lines, params: { depth: 10 } } });
  const on = planeForDrawing(scene(s), partsOf(s).find((p) => p.kind === "plane" && p.origin === "body" && p.stable === `x_${made}:end`)!.ref);
  if (on.command) s = run(s, on.command);
  // a body made downwards from the plane of the block's top, beside the block: its upper face lies in that plane and looks up, as the block's top does
  const q = drawSquaredRectangle(scene(s), on.plane, [70, 0, 10], [85, 20, 10], [1, 0, 0], [0, 1, 0]);
  s = run(s, q.command);
  const other = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: other, type: "extrude", parts: q.lines, params: { depth: -4, mode: "new" } } });
  assert.deepEqual(s.outcome.errors, {});
  const sc = scene(s);
  const ups = flatFaces(s).filter((f) => normalOfFace(f)[2]! > 0.5 && Math.abs(f.at[2]! - 10) < 1e-6);
  assert.deepEqual(ups.map((f) => f.stable).sort(), [`x_${made}:end`, `x_${other}:start`].sort());
  assert.deepEqual(faceEdit(sc, ups.find((f) => f.stable === `x_${made}:end`)!.ref), { kind: "depth", step: made, depth: 10, along: 1 });
  const theirs = ups.find((f) => f.stable === `x_${other}:start`)!;
  assert.notEqual((faceEdit(sc, theirs.ref) as { step?: string } | null)?.step, made, "the other body's upper face is not the end of the block");
  assert.equal(stepOfPart(sc, theirs.ref)?.step, other);
});

// After the reading of `e9c38672` (`in_2743`): three faces that were told as their step's end before that commit and were not after it.
const sideways = (name: "XZ" | "YZ"): { plane: ReturnType<typeof worldRef>; way: number } => {
  const plane = worldRef(name), n = normalOfPlane(scene(createSession(kernel)).parts[plane] as Extract<Part, { kind: "plane" }>) as unknown as number[];
  return { plane, way: n[name === "XZ" ? 1 : 0]! }; // (+1 or -1: the way a positive depth goes along y, or along x)
};
const extruded = (s0: Session, plane: ReturnType<typeof worldRef>, a: number[], b: number[], u: number[], v: number[], params: Record<string, number | string>): { s: Session; id: string; lines: string[] } => {
  const r = drawSquaredRectangle(scene(s0), plane, a as never, b as never, u as never, v as never);
  const drawn = run(s0, r.command);
  const id = nextId(scene(drawn), "s");
  return { s: run(drawn, { type: "addStep", step: { id, type: "extrude", parts: r.lines, params } }), id, lines: r.lines as string[] };
};

test("[in_2743] a cut that is kept through has a floor where a part of the body further along now stands in its way: that floor is the end of the cut, and a push of it changes the cut's depth", () => {
  // a block 40 high with a window cut sideways through it (a top wall from z = 30 and a bottom wall up to z = 10), and a hole 15 deep from the top: it comes out of the top wall and is kept through
  const xz = sideways("XZ");
  const block = extruded(createSession(kernel), XY, [0, 0, 0], [60, 40, 0], [1, 0, 0], [0, 1, 0], { depth: 40 });
  const win = extruded(block.s, xz.plane, [-5, 0, 10], [65, 0, 30], [1, 0, 0], [0, 0, 1], { depth: 40 * xz.way, mode: "cut" });
  let s = win.s;
  const on = planeForDrawing(scene(s), partsOf(s).find((p) => p.kind === "plane" && p.origin === "body" && p.stable === `x_${block.id}:end`)!.ref);
  if (on.command) s = run(s, on.command);
  const c = drawCircle(scene(s), on.plane, [30, 20, 40], 5);
  s = run(s, c.command);
  const hole = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: hole, type: "extrude", parts: [c.circle], params: { depth: -15, mode: "cut" } } });
  assert.deepEqual(s.outcome.errors, {});
  const kept = (): boolean => keptThrough(scene(s).steps.find((x) => x.id === hole)!).fwd;
  assert.ok(kept(), "the hole came out of the top wall: it is kept through");
  assert.ok(flatFaces(s).every((f) => (faceEdit(scene(s), f.ref) as { step?: string } | null)?.step !== hole), "it has no floor yet");
  // the window's lower side is moved up to z = 28: the bottom wall now stands 3 mm into the hole's depth, and the kernel cuts it only that far
  const low = [...new Set(win.lines.flatMap((l) => { const q = scene(s).parts[l] as Extract<Part, { kind: "line" }>; return [q.a, q.b]; }))].filter((r) => Math.abs((scene(s).parts[r] as Extract<Part, { kind: "corner" }>).at[2]! - 10) < 1e-6);
  assert.equal(low.length, 2);
  s = run(s, { type: "batch", commands: low.map((ref) => { const at = (scene(s).parts[ref] as Extract<Part, { kind: "corner" }>).at; return { type: "movePart" as const, ref, to: [at[0]!, at[1]!, 28] as never }; }) });
  assert.deepEqual(s.outcome.errors, {});
  assert.ok(kept(), "the hole is still kept through the top wall");
  const sc = scene(s);
  const floor = flatFaces(s).find((f) => normalOfFace(f)[2]! > 0.5 && Math.abs(f.at[2]! - 25) < 1e-6);
  assert.ok(floor, "the hole ends in the bottom wall, at its own depth");
  assert.deepEqual(faceEdit(sc, floor.ref), { kind: "depth", step: hole, depth: -15, along: 1 }, `${floor.stable}: the floor is the end of the cut`);
  assert.deepEqual(stepOfPart(sc, floor.ref), { step: hole, by: "part" });
  assert.deepEqual(editCommand(sc, faceEdit(sc, floor.ref)!, -2), { type: "setStepParams", id: hole, params: { depth: -17 } }, "pushed in 2 mm, the cut is 17 deep");
  // and the faces that only lie in a plane the hole could end in are still not its end: the top of the bottom wall beside it, the under side of the top wall
  for (const f of flatFaces(s).filter((x) => x !== floor)) assert.notEqual((faceEdit(sc, f.ref) as { step?: string } | null)?.step, hole, `${f.stable}`);
});

test("[in_2743] a name is not proof of who made a face: the top of a block that took the name of a part subtracted from it is still the end of the block", () => {
  // a tool made first, sideways, with a flat top at z = 10; then a block of its own round it, 10 high
  const xz = sideways("XZ");
  const tool = extruded(createSession(kernel), xz.plane, [20, 0, 0], [40, 0, 10], [1, 0, 0], [0, 0, 1], { depth: 20 * xz.way });
  const block = extruded(tool.s, XY, [0, 0, 0], [60, 40, 0], [1, 0, 0], [0, 1, 0], { depth: 10, mode: "new" });
  let s = block.s;
  assert.deepEqual(s.outcome.errors, {});
  const tops = (): Extract<Part, { kind: "plane" }>[] => flatFaces(s).filter((f) => normalOfFace(f)[2]! > 0.5 && Math.abs(f.at[2]! - 10) < 1e-6);
  { // two bodies: the tool's top lies in the plane the block ends in and looks the same way; it is on the tool's own body under the tool's name, and the block made a body of its own, so it is not the block's end
    const sc = scene(s);
    assert.equal(tops().length, 2);
    const mine = tops().find((f) => f.stable === `x_${block.id}:end`)!, theirs = tops().find((f) => f.stable?.startsWith(`x_${tool.id}:side:`))!;
    assert.deepEqual(faceEdit(sc, mine.ref), { kind: "depth", step: block.id, depth: 10, along: 1 });
    assert.notEqual((faceEdit(sc, theirs.ref) as { step?: string } | null)?.step, block.id, "the tool's top is not the end of the block");
  }
  const bodies = partsOf(s).filter((p) => p.kind === "body") as (Part & { id?: string })[];
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "combine", parts: [bodies.find((b) => b.id === `x_${block.id}`)!.ref, bodies.find((b) => b.id === `x_${tool.id}`)!.ref], params: { mode: "subtract" } } });
  assert.deepEqual(s.outcome.errors, {});
  assert.equal(partsOf(s).filter((p) => p.kind === "body").length, 1);
  const top = tops();
  assert.equal(top.length, 1);
  // (the kernel gives the name of the tool's top, whose face is gone, to the nearest face left on its plane: the block's top. If it ever keeps the block's own name here, the face is the block's end all the same)
  assert.deepEqual(faceEdit(scene(s), top[0]!.ref), { kind: "depth", step: block.id, depth: 10, along: 1 }, `${top[0]!.stable}: the top of the block changes the block's depth, whatever name it bears`);
  assert.deepEqual(editCommand(scene(s), faceEdit(scene(s), top[0]!.ref)!, 2), { type: "setStepParams", id: block.id, params: { depth: 12 } });
});

test("[in_2743] the end of a boss pulled flush with an older wall is one face with it under the older name, and is still the end of the boss: a pull changes the boss's depth, not the block's sketch", () => {
  const yz = sideways("YZ");
  const block = extruded(createSession(kernel), XY, [0, 0, 0], [60, 40, 0], [1, 0, 0], [0, 1, 0], { depth: 10 });
  // a boss standing on the block's top, made along x from the plane x = 0 to x = 60: its end is flush with the block's wall there
  const boss = extruded(block.s, yz.plane, [0, 10, 10], [0, 30, 20], [0, 1, 0], [0, 0, 1], { depth: 60 * yz.way, mode: "add" });
  const s = boss.s, sc = scene(s);
  assert.deepEqual(s.outcome.errors, {});
  assert.equal(partsOf(s).filter((p) => p.kind === "body").length, 1);
  const walls = flatFaces(s).filter((f) => normalOfFace(f)[0]! > 0.5 && Math.abs(f.at[0]! - 60) < 1e-6);
  assert.equal(walls.length, 1, "the wall and the boss's end are one face");
  assert.deepEqual(faceEdit(sc, walls[0]!.ref), { kind: "depth", step: boss.id, depth: 60 * yz.way, along: yz.way as 1 | -1 }, `${walls[0]!.stable}`);
  assert.deepEqual(editCommand(sc, faceEdit(sc, walls[0]!.ref)!, 2), { type: "setStepParams", id: boss.id, params: { depth: 62 * yz.way } }, "pulled out 2 mm, the boss is 2 longer");
});
