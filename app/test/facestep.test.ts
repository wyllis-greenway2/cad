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
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import type { Part } from "../src/operation/part.ts";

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
