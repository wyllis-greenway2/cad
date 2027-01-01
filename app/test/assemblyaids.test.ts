// The assembly aids in the alignment menu (`dec_feature_assembly_aids`, `in_2704`, `in_2705`): mates named in the list, Isolate, a file put where a click is, the exploded view, a screw put into a hole of
// the Fastener tool. Written to be run later (no test is run in the session that writes it).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { settings } from "../src/shared/settings.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import type { Part } from "../src/operation/part.ts";
import { normalOfPlane } from "../src/operation/part.ts";
import { screwOfStep, holeOfStep } from "../src/operation/fasteners.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import { panelOf, mateLabel, mateKindWord } from "../src/interaction/panels.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/control/state.ts";
import { homeCamera } from "../src/interaction/camera.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { ringItemsNow } from "../src/interaction/control/pointer.ts";
import { flat } from "./helpers/menu.ts";
import { poseCommand } from "../src/interaction/align.ts";
import { bodyOfPart } from "../src/operation/roundbody.ts";
import { MATES_ID, ISOLATE_ID, EXPLODE_ID, SCREW_ID, INSERT_ID, EXPLODED_SAYS, isolatedNow, whyNoIsolate } from "../src/interaction/control/assembly.ts";
import { explodeShifts, whyNoExplode } from "../src/interaction/explode.ts";
import { screwAndHole, screwInCommand, screwOfBody, holeOfFace } from "../src/interaction/screwin.ts";
import { addPart, cutReceiver, receiverStart } from "../src/interaction/addpart.ts";
import type { ReceiverValues } from "../src/interaction/addpart.ts";
import { IMPORT_DEFAULTS, placeParams } from "../src/interaction/importfile.ts";
import { importWith, importDialog } from "../src/interaction/transfer.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 } as never;
type Body = Extract<Part, { kind: "body" }>;
type PlanePart = Extract<Part, { kind: "plane" }>;
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p): p is Body => p.kind === "body" && p.ref !== "b/body/o");
/** the one body of a model that has one: it is the whole object (`b/body/o`, `dec_independent_bodies`), which `bodies` leaves out */
const onlyBody = (s: Session): Body => { const all = Object.values(scene(s).parts).filter((p): p is Body => p.kind === "body"); assert.equal(all.length, 1, "one body"); return all[0]!; };
const select = (s: Session, refs: readonly string[]): Session => ({ ...s, click: { ...s.click, selection: refs as never } });
const stateOf = (s: Session): AppState => ({ ...createState(s), cam: homeCamera() });
const close = (a: readonly number[], b: readonly number[], tol = 1e-6) => assert.ok(a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= tol), `${JSON.stringify(a)} against ${JSON.stringify(b)}`);
/** a box of 10 standing on the ground at x, y: a body of its own */
function box(s: Session, x: number, y: number, w = 10, h = 10): Session {
  const r = drawSquaredRectangle(scene(s), XY, [x, y, 0], [x + w, y + w, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  return run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: h, mode: "new" } } } as never);
}
const faceOf = (s: Session, body: Body, n: [number, number, number]): Ref => {
  const f = Object.values(scene(s).parts).find((p): p is PlanePart => p.kind === "plane" && p.origin === "body" && bodyOfPart(scene(s), p.ref) === body.ref && !!p.mesh && !p.curved && !p.round && !p.rounded && normalOfPlane(p).every((v, i) => Math.abs(v - n[i]!) < 1e-6));
  assert.ok(f, `a face of ${body.id} facing ${n}`);
  return f!.ref;
};
const three = (): Session => box(box(box(createSession(kernel), 0, 0), 40, 0), 80, 0);
// (the ring's first level holds the categories: the assembly aids are leaves of its Move group, so the tree is opened out, as `tools.test.ts` does)
const ringItem = (st: AppState, id: string) => flat(ringItemsNow(st.session, { isolated: isolatedNow(st).length > 0, exploded: st.exploded !== null })).find((i) => i.id === id);
/** the bottom line's own note (`continueNote`, in `Frame.notices`) when nothing was just said: a message stands in its place until the next thing is done */
const lineOf = (st: AppState) => frameOf({ ...st, session: { ...st.session, message: null } }, env).notices.find((n) => n.kind === "status");

// ---- mates named in the list ----
function mated(): { s: Session; a: Body; b: Body } {
  const s0 = box(box(createSession(kernel), 0, 0), 40, 0);
  const [a, b] = bodies(s0);
  const act = actionsFor(scene(s0), [faceOf(s0, b!, [-1, 0, 0]), faceOf(s0, a!, [1, 0, 0])]).find((x) => x.id === "mate:flush")!;
  assert.ok(act?.enabled, `offered: ${act?.why}`);
  const s = run(s0, act.run());
  assert.ok(!s.message, `${s.message}`);
  return { s, a: a!, b: b! };
}

test("a mate's row says its kind and its two bodies, in the word the Constraints have for it (`in_2704`)", () => {
  const { s } = mated();
  const rel = scene(s).relations.find((r) => r.kind === "mate")!;
  assert.ok(rel, "the mate is kept");
  assert.equal(mateKindWord("flush"), "Coincident");
  const label = mateLabel(scene(s), rel);
  assert.match(label, /^Coincident: .+ and .+$/);
  assert.notEqual(label, "mate");
  const row = panelOf("constraints", scene(s), [])!.rows.find((r) => r.id === rel.id)!;
  assert.equal(row.label, label, "the list says the same");
  assert.equal(row.rename, rel.id, "the row can be renamed");
  assert.equal(panelOf("constraints", scene(s), [])!.rows[0]!.id, rel.id, "mates are the first rows");
});

test("a mate that is renamed is called by its name in the list (`in_2704`)", () => {
  const { s } = mated();
  const rel = scene(s).relations.find((r) => r.kind === "mate")!;
  const st = reduce(stateOf(s), { type: "rename", id: rel.id, name: "Lid on the box" } as never, env);
  assert.equal(scene(st.session).names?.[rel.id], "Lid on the box");
  assert.equal(panelOf("constraints", scene(st.session), [])!.rows.find((r) => r.id === rel.id)!.label, "Lid on the box");
});

test("Mates in the ring opens the list the mates are in (`in_2705`)", () => {
  const { s } = mated();
  const item = ringItem(stateOf(s), MATES_ID);
  assert.ok(item && item.enabled !== false, "offered when there is a mate");
  const st = reduce(stateOf(s), { type: "runAction", id: MATES_ID }, env);
  assert.equal(frameOf(st, env).panel?.kind, "constraints");
  assert.equal(ringItem(stateOf(three()), MATES_ID)?.enabled, false, "nothing to list without a mate");
});

// ---- Isolate ----
test("Isolate hides every other shown body in one step and Exit isolate shows exactly those again (`in_2704`)", () => {
  let s = three();
  const [a, b, c] = bodies(s).map((p) => p.ref);
  s = run(s, { type: "hideBodies", refs: [c!], hidden: true } as never); // (hidden before: it stays hidden after)
  let st = reduce(stateOf(select(s, [a!])), { type: "runAction", id: ISOLATE_ID }, env);
  assert.deepEqual([...(scene(st.session).hiddenBodies ?? [])].sort(), [b!, c!].sort());
  assert.deepEqual(isolatedNow(st), [b!]);
  assert.equal(scene(st.session).steps.length, scene(s).steps.length, "no step is made");
  assert.equal(ringItem(st, ISOLATE_ID)?.label, "Exit isolate");
  assert.match(st.session.message ?? "", /^isolated: 1 other body is hidden/, "said when it is done");
  const page = frameOf({ ...st, session: select(st.session, []) }, env);
  assert.equal(page.isolated, true, "the bar has its Exit Isolation button (`in_3093`)");
  assert.equal(page.confirm, null);
  st = reduce({ ...st, session: select(st.session, []) }, { type: "runAction", id: ISOLATE_ID }, env);
  assert.deepEqual(scene(st.session).hiddenBodies ?? [], [c!], "the body hidden before is still hidden");
  assert.deepEqual(isolatedNow(st), []);
  assert.equal(ringItem(st, ISOLATE_ID)?.label, "Isolate");
});

test("Isolate of a face keeps the face's body; with nothing selected, or no other body, it says why (`in_2704`)", () => {
  const s = three();
  const [a, b, c] = bodies(s);
  const st = reduce(stateOf(select(s, [faceOf(s, b!, [0, 0, 1])])), { type: "runAction", id: ISOLATE_ID }, env);
  assert.deepEqual([...(scene(st.session).hiddenBodies ?? [])].sort(), [a!.ref, c!.ref].sort());
  assert.equal(whyNoIsolate(scene(s), []), "select the bodies to keep in view");
  assert.equal(whyNoIsolate(scene(s), [a!.ref, b!.ref, c!.ref]), "there is no other body in view to hide");
  const none = reduce(stateOf(s), { type: "runAction", id: ISOLATE_ID }, env);
  assert.equal(none.session.message, "select the bodies to keep in view");
  assert.equal(scene(none.session).hiddenBodies, undefined);
});

test("All bodies leaves a hidden body out; Hide body and Isolate from a right click on a body with nothing selected take that body (`view-12`, `view-13`, `in_4148`)", () => {
  const s = three();
  const [a, b, c] = bodies(s);
  const all = reduce(stateOf(run(s, { type: "hideBodies", refs: [c!.ref], hidden: true } as never)), { type: "runAction", id: "select:bodies" }, env);
  assert.deepEqual([...all.session.click.selection].sort(), [a!.ref, b!.ref].sort(), "the hidden body is not selected (`dec_hidden_bodies` point 3)");
  assert.equal(all.session.message, "selected bodies: 2");
  const onB = { ...stateOf(s), menu: { x: 0, y: 0, items: [], plane: null, over: faceOf(s, b!, [0, 0, 1]) } as never };
  const hid = reduce(onB, { type: "runAction", id: "view:hide" }, env);
  assert.deepEqual(scene(hid.session).hiddenBodies ?? [], [b!.ref], "the body the right click was on is hidden");
  const iso = reduce(onB, { type: "runAction", id: ISOLATE_ID }, env);
  assert.deepEqual([...(scene(iso.session).hiddenBodies ?? [])].sort(), [a!.ref, c!.ref].sort(), "the body the right click was on is the one kept in view");
  assert.deepEqual(iso.session.click.selection, [], "nothing is left selected");
  const away = reduce({ ...stateOf(s), menu: { x: 0, y: 0, items: [], plane: null, over: null } as never }, { type: "runAction", id: "view:hide" }, env);
  assert.equal(scene(away.session).hiddenBodies, undefined, "a right click on nothing still asks for a body");
});

test("while isolated, with something selected, the way back stays (`in_3093`)", () => {
  const s = three();
  const [a] = bodies(s);
  const st = reduce(stateOf(select(s, [a!.ref])), { type: "runAction", id: ISOLATE_ID }, env);
  assert.equal(isolatedNow(st).length, 2);
  assert.equal(frameOf({ ...st, session: select(st.session, [faceOf(st.session, a!, [0, 0, 1])]) }, env).isolated, true);
  assert.equal(ringItem(st, ISOLATE_ID)?.label, "Exit isolate", "the way back is in the ring too");
});

// ---- a file put where a click is ----
const cubeStl = (e: number, at = [0, 0, 0]): Uint8Array => {
  const p = (i: number) => [at[0]! + (i & 1) * e, at[1]! + ((i >> 1) & 1) * e, at[2]! + ((i >> 2) & 1) * e];
  const quad = (a: number, b: number, c: number, d: number) => [...p(a), ...p(b), ...p(c), ...p(a), ...p(c), ...p(d)];
  const corners = [...quad(0, 2, 3, 1), ...quad(4, 5, 7, 6), ...quad(0, 1, 5, 4), ...quad(2, 6, 7, 3), ...quad(0, 4, 6, 2), ...quad(1, 3, 7, 5)];
  const out = new Uint8Array(84 + 50 * 12); const v = new DataView(out.buffer); v.setUint32(80, 12, true);
  for (let t = 0; t < 12; t++) for (let k = 0; k < 9; k++) v.setFloat32(84 + 50 * t + 12 + 4 * k, corners[t * 9 + k]!, true);
  return out;
};

test("a file placed by a click is kept as standing on that point: the floor placement and a shift (`in_2704`)", () => {
  assert.deepEqual(placeParams({ place: "file" }), {});
  assert.deepEqual(placeParams({ place: "center" }), { place: "center" });
  assert.deepEqual(placeParams({ place: "click", at: [30, -20, 8] }), { place: "floor", sx: 30, sy: -20, sz: 8 });
  assert.deepEqual(placeParams({ place: "click", at: [30, 0, 0] }), { place: "floor", sx: 30 }, "a shift of nothing is not kept");
  assert.deepEqual(placeParams({ place: "click" }), { place: "floor" }, "no point: on the XY plane");
  const where = importDialog("a.step", { ...IMPORT_DEFAULTS, place: "click" }).fields.find((f) => f.id === "place")!;
  assert.equal(where.value, "click");
  assert.ok(where.choices!.some((c) => c.value === "click" && /click/i.test(c.label)));
  assert.ok(!importDialog("a.svg", IMPORT_DEFAULTS).fields.find((f) => f.id === "place")!.choices!.some((c) => c.value === "click"), "a drawing is not placed by a click");
});

test("an STL put where the click was stands on that point, its middle over it (`in_2704`)", async () => {
  const done = await importWith(createSession(kernel), "c.stl", cubeStl(10, [100, 50, 30]), { ...IMPORT_DEFAULTS, place: "click", at: [30, -20, 8] });
  assert.ok(done.ok, done.ok ? "" : done.error);
  if (!done.ok) return;
  const b = onlyBody(done.session).bbox!;
  close([...b.min], [25, -25, 8]);
  close([...b.max], [35, -15, 18]);
});

test("Insert file is in the ring's Move group with the other assembly aids, each of two words at most (`in_2705`)", () => {
  const top = ringItemsNow(createSession(kernel));
  const items = flat(top);
  assert.deepEqual(top.find((c) => c.id === "place")?.children?.slice(-3).map((i) => i.id), [MATES_ID, INSERT_ID, SCREW_ID], "the last three of the Move group");
  assert.deepEqual(top.find((c) => c.id === "view")?.children?.map((i) => i.id).filter((id) => id === ISOLATE_ID || id === EXPLODE_ID), [ISOLATE_ID, EXPLODE_ID], "Isolate and the exploded view are ways of looking (`in_3093`)");
  for (const id of [MATES_ID, ISOLATE_ID, EXPLODE_ID, INSERT_ID, SCREW_ID]) {
    const it = items.find((i) => i.id === id);
    assert.ok(it, `${id} is in the ring`);
    assert.ok(it!.label.split(" ").length <= 2, it!.label);
  }
  assert.notEqual(items.find((i) => i.id === INSERT_ID)!.enabled, false, "a file can be inserted into an empty model");
});

// ---- the exploded view ----
test("explodeShifts moves each shown body straight out from the middle of them all, by the amount (`in_2704`)", () => {
  const s = three(); // (middles at x = 5, 45, 85: the middle of all is 45)
  const [a, b, c] = bodies(s).map((p) => p.ref);
  const shifts = explodeShifts(scene(s), 0.5);
  close([...shifts.find((x) => x.body === a)!.shift], [-20, 0, 0]);
  close([...shifts.find((x) => x.body === c)!.shift], [20, 0, 0]);
  assert.ok(!shifts.some((x) => x.body === b), "the body in the middle stays");
  assert.deepEqual(explodeShifts(scene(s), 0), []);
  const hidden = run(s, { type: "hideBodies", refs: [c!], hidden: true } as never);
  close([...explodeShifts(scene(hidden), 1).find((x) => x.body === a)!.shift], [-20, 0, 0]); // (of the two that are shown: middle 25)
  assert.ok(!explodeShifts(scene(hidden), 1).some((x) => x.body === c), "a hidden body is not of it");
  assert.equal(whyNoExplode(scene(s)), null);
  assert.match(whyNoExplode(scene(box(createSession(kernel), 0, 0))) ?? "", /two bodies or more/);
});

test("the exploded view is a state of the view: the model is not changed, one slider, and Esc goes back (`in_2704`)", () => {
  const s = three();
  let st = reduce(stateOf(select(s, [bodies(s)[0]!.ref])), { type: "runAction", id: EXPLODE_ID }, env);
  assert.equal(st.exploded, settings.assembly.explodeStart);
  assert.deepEqual(scene(st.session).steps, scene(s).steps, "the model is the same one");
  assert.deepEqual(st.session.click.selection, [], "nothing is selected while it is on");
  let f = frameOf(st, env);
  assert.deepEqual(f.explodeBar, { amount: settings.assembly.explodeStart, max: settings.assembly.explodeMax, moved: false });
  assert.ok(f.bodyMatrix && f.bodySplit, "a body is drawn moved");
  assert.equal(1 + f.followers.length, explodeShifts(scene(s), settings.assembly.explodeStart).length, "one matrix for each body that moves");
  assert.equal(ringItem(st, EXPLODE_ID)?.label, "Assembled view");
  st = reduce(st, { type: "explodeAt", amount: 99 }, env);
  assert.equal(st.exploded, settings.assembly.explodeMax, "the slider stops at its end");
  st = reduce(st, { type: "explodeAt", amount: -1 }, env);
  assert.equal(st.exploded, 0);
  st = reduce(st, { type: "explodeAt", amount: 1 }, env);
  const clicked = reduce(st, { type: "click", x: 400, y: 300, count: 1, shift: false } as never, env);
    assert.deepEqual(clicked.session.click.selection, []);
  assert.equal(clicked.exploded, 1);
  const undone = reduce(clicked, { type: "undo" } as never, env);
  assert.equal(undone.session.message, "nothing more to undo", "Undo steps through the bodies moved in the view (`in_3116`), and none was: it does not reach the model");
  assert.deepEqual(scene(undone.session).steps, scene(s).steps);
  assert.equal(undone.exploded, 1);
  const refused = reduce(clicked, { type: "begin", name: "move" }, env);
  assert.equal(refused.session.message, EXPLODED_SAYS, "what would change the model: not while the view is for looking only");
  assert.equal(refused.op, null);
  assert.deepEqual(scene(refused.session).steps, scene(s).steps);
  st = reduce(clicked, { type: "escape" } as never, env);
  assert.equal(st.exploded, null);
  f = frameOf({ ...st, explodeOut: null }, env); // (once the bodies have glided back)
  assert.equal(f.explodeBar, null);
  assert.equal(f.bodyMatrix, null, "the bodies are drawn where they are");
  assert.deepEqual(scene(st.session).steps, scene(s).steps, "and nothing was changed on the way");
});

test("the exploded view is refused, with the reason, when there is one body (`in_2704`)", () => {
  const one = box(createSession(kernel), 0, 0);
  const st = reduce(stateOf(one), { type: "runAction", id: EXPLODE_ID }, env);
  assert.equal(st.exploded, null);
  assert.match(st.session.message ?? "", /two bodies or more/);
  assert.equal(ringItem(stateOf(one), EXPLODE_ID)?.enabled, false);
});

// ---- a screw put into a hole of the Fastener tool ----
const vals = (o: Partial<ReceiverValues> = {}): ReceiverValues => ({ ...receiverStart(), kind: "clearance", size: "M4", fit: "medium", ...o });
/**
 * A 100 x 60 x 8 block with a hole of the Fastener tool cut from its top face, and a screw from Add part beside it. The block stands away from the origin: Add part makes its part at the origin, and a part made
 * where it touches a body joins that body (`dec_independent_bodies`), so a block with a corner on the origin would take the screw into itself and there would be no screw to select.
 */
function blockHoleScrew(hole: Partial<ReceiverValues>, screw: { family: string; size: string; length: string }): { s: Session; screw: Ref; wall: Ref } {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [20, 20, 0], [120, 80, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 8 } } });
  const top = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.ref.endsWith("0,0,1,8"))!.ref;
  const cut = cutReceiver(select(s, [top]), vals(hole));
  assert.ok(cut.ok, cut.ok ? "" : cut.error);
  if (!cut.ok) throw new Error("no hole");
  const added = addPart(select(cut.value, []), screw as never);
  assert.ok(added.ok, added.ok ? "" : added.error);
  if (!added.ok) throw new Error("no screw");
  s = added.value;
  const sc = scene(s);
  const screwBody = bodies(s).map((b) => b.ref).find((b) => screwOfBody(sc, b));
  assert.ok(screwBody, "the body Add part made is known as a screw");
  const wall = Object.values(sc.parts).find((p) => p.kind === "plane" && p.origin === "body" && holeOfFace(sc, p.ref))?.ref;
  assert.ok(wall, "a round face of the block is known as the wall of the hole");
  return { s, screw: screwBody!, wall: wall! };
}

test("a screw and a hole keep what they are in the steps that made them (`in_2704`)", () => {
  const { s } = blockHoleScrew({ kind: "counterbore" }, { family: "socketHead", size: "M4", length: "12" });
  const steps = scene(s).steps;
  const screw = steps.map((st) => screwOfStep(st)).find((x) => x);
  const hole = steps.map((st) => holeOfStep(st)).find((x) => x);
  assert.equal(screw?.family, "socketHead"); assert.equal(screw?.size, "M4"); assert.equal(screw?.length, 12);
  assert.equal(hole?.kind, "counterbore"); assert.equal(hole?.size, "M4");
  assert.ok(hole!.seat > 0, "a counterbore's seat is its floor, below the face");
  assert.equal(holeOfStep({ type: "revolve", params: { mode: "cut", label: "Clearance hole M4", ax: 1, ay: 2, az: 8, dx: 0, dy: 0, dz: 1 } })?.kind, "clearance", "a hole cut before the record was kept is known by its name");
  assert.equal(screwOfStep({ type: "revolve", params: { ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1 } }), null, "a turned body with no record is not a screw");
});

test("a screw and a hole of its size selected: the screw is offered the hole, and put in it, its seat on the hole's (`in_2704`)", () => {
  const { s, screw, wall } = blockHoleScrew({ kind: "clearance" }, { family: "socketHead", size: "M4", length: "12" });
  const both = screwAndHole(scene(s), [screw, wall]);
  assert.ok(both.ok, both.ok ? "" : both.why);
  if (!both.ok) return;
  assert.equal(both.text, "a M4 socket head cap screw and a M4 clearance hole");
  let st = stateOf(select(s, [screw, wall]));
  assert.notEqual(ringItem(st, SCREW_ID)?.enabled, false, "Screw in is offered in the ring");
  assert.equal(ringItem(st, SCREW_ID)?.enabled, true);
  const line = lineOf(st);
  assert.equal(line?.action?.label, "Put the screw in the hole", line?.text ?? "the line is empty");
  assert.deepEqual(line?.action?.intent, { type: "runAction", id: SCREW_ID });
  assert.equal(scene(st.session).steps.length, scene(s).steps.length, "nothing is done until it is asked for");
  st = reduce(st, { type: "runAction", id: SCREW_ID }, env);
  const sc = scene(st.session);
  const now = screwOfBody(sc, screw)!, hole = holeOfFace(sc, wall)!;
  close([...now.seat], [hole.at[0] - hole.dir[0] * hole.record.seat, hole.at[1] - hole.dir[1] * hole.record.seat, hole.at[2] - hole.dir[2] * hole.record.seat], 1e-6);
  close([...now.dir], [...hole.dir], 1e-6);
  assert.ok(sc.steps.some((x) => x.params.label === "Screw M4 into its hole"), "the steps are named for what they did");
  assert.equal(sc.relations.filter((r) => r.kind === "mate").length, 0, "the screw is placed, not held");
  const again = screwInCommand(sc, [screw, wall]);
  assert.ok("why" in again && /already/.test(again.why), "in the hole already: nothing moves");
  // (the screw's shank now runs along the hole's axis, under its mouth: it is the outside of something round, and no face of the screw is taken for the inside of the hole)
  const ofScrew = Object.values(sc.parts).filter((p) => p.kind === "plane" && p.origin === "body" && bodyOfPart(sc, p.ref) === screw);
  assert.ok(ofScrew.length > 0, "the screw has faces");
  assert.deepEqual(ofScrew.filter((p) => holeOfFace(sc, p.ref)).map((p) => p.ref), []);
});

test("a screw of another size, or of the wrong head, is not offered the hole: the reason is said (`in_2704`)", () => {
  const size = blockHoleScrew({ kind: "clearance", size: "M5" }, { family: "socketHead", size: "M4", length: "12" });
  const a = screwAndHole(scene(size.s), [size.screw, size.wall]);
  assert.ok(!a.ok && a.both && /the screw is M4 and the hole M5/.test(a.why), a.ok ? "" : a.why);
  assert.equal(ringItem(stateOf(select(size.s, [size.screw, size.wall])), SCREW_ID)?.enabled, false);
  const head = blockHoleScrew({ kind: "countersunk" }, { family: "socketHead", size: "M4", length: "12" });
  const b = screwAndHole(scene(head.s), [head.screw, head.wall]);
  assert.ok(!b.ok && b.both && /takes a countersunk screw/.test(b.why), b.ok ? "" : b.why);
  const alone = screwAndHole(scene(head.s), [head.screw]);
  assert.ok(!alone.ok && !alone.both, "a screw alone is no offer");
});

test("of two plates bolted together, each with its own hole on one axis, a wall is of the hole of its own plate (`in_2705`)", () => {
  // the lower plate (z 0 to 8) with holes to tap cut from its top; then the upper plate, made aside and moved onto it (z 8 to 16), with clearance holes cut from its top: the same places, the later step above
  let s = box(createSession(kernel), 0, 0, 60, 8);
  const lower = onlyBody(s);
  const cutLow = cutReceiver(select(s, [faceOf(s, lower, [0, 0, 1])]), vals({ kind: "tapped" }));
  assert.ok(cutLow.ok, cutLow.ok ? "" : cutLow.error);
  if (!cutLow.ok) return;
  s = box(select(cutLow.value, []), 200, 0, 60, 8);
  const upper = bodies(s).find((b) => b.id !== lower.id)!;
  const onto = poseCommand(scene(s), upper.ref, { turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], shift: [-200, 0, 8], k: 1 }, [0, 0, 0], {}, "it is there already");
  assert.ok("command" in onto, "why" in onto ? onto.why : "");
  if (!("command" in onto)) return;
  s = run(s, onto.command);
  assert.ok(!s.message, `${s.message}`);
  const upperNow = bodies(s).find((b) => b.id !== lower.id)!;
  const cutUp = cutReceiver(select(s, [faceOf(s, upperNow, [0, 0, 1])]), vals({ kind: "clearance" }));
  assert.ok(cutUp.ok, cutUp.ok ? "" : cutUp.error);
  if (!cutUp.ok) return;
  const sc = scene(cutUp.value);
  const walls = Object.values(sc.parts).flatMap((p) => { const h = p.kind === "plane" && p.origin === "body" ? holeOfFace(sc, p.ref) : null; return h ? [{ body: bodyOfPart(sc, p.ref), kind: h.record.kind }] : []; });
  const lowerRef = Object.values(sc.parts).find((p) => p.kind === "body" && p.id === lower.id)!.ref;
  const [low, up] = [walls.filter((w) => w.body === lowerRef), walls.filter((w) => w.body !== lowerRef)];
  assert.ok(low.length > 0 && up.length > 0, `walls found in both plates: ${low.length} and ${up.length}`);
  assert.deepEqual([...new Set(low.map((w) => w.kind))], ["tapped"], "the lower plate's walls are of its own holes, though the upper plate's were cut later on the same axes");
  assert.deepEqual([...new Set(up.map((w) => w.kind))], ["clearance"]);
});

test("a screw moved by any step is followed; one turned about a point that was not recorded, or scaled, is not offered: the reason is said (`in_2705`)", () => {
  const { s, screw, wall } = blockHoleScrew({ kind: "clearance" }, { family: "socketHead", size: "M4", length: "12" });
  const sc = scene(s);
  const id = (sc.parts[screw] as Body).id;
  const was = screwOfBody(sc, screw)!;
  const withStep = (type: string, params: Record<string, number | string>) => ({ ...sc, steps: [...sc.steps, { id: "zz1", type, parts: [screw], params: { ...params, body: id } }] }) as never as typeof sc;
  // a move that carried no sketch with it (no `follow`) still moved the body
  const moved = screwOfBody(withStep("move", { axis: 0, value: 0, vx: 5, vy: -2, vz: 1 }), screw);
  assert.ok(moved, "followed");
  close([...moved!.seat], [was.seat[0] + 5, was.seat[1] - 2, was.seat[2] + 1]);
  close([...moved!.dir], [...was.dir]);
  // a turn about a recorded point is followed
  const turnedScene = withStep("rotate", { axis: 0, value: 90, px: 0, py: 0, pz: 0 });
  assert.ok(screwOfBody(turnedScene, screw), "a turn about a recorded point is followed");
  assert.ok(Math.abs(screwOfBody(turnedScene, screw)!.dir[2] - was.dir[2]) > 0.5 || Math.abs(was.dir[2]) < 0.5, "and its direction is turned with it");
  // a turn with no point recorded: where the screw stands cannot be told, and that is said
  const lost = withStep("rotate", { axis: 0, value: 90 });
  assert.equal(screwOfBody(lost, screw), null);
  const a = screwAndHole(lost, [screw, wall]);
  assert.ok(!a.ok && a.both && /turned after it was made, about a point that was not recorded/.test(a.why), a.ok ? "" : a.why);
  const cmd = screwInCommand(lost, [screw, wall]);
  assert.ok("why" in cmd && /not recorded/.test(cmd.why), "nothing is moved on a guess");
  // a scale: no longer the size it was made as
  const scaled = screwAndHole(withStep("scale", { axis: 0, value: 2, px: 0, py: 0, pz: 0 }), [screw, wall]);
  assert.ok(!scaled.ok && /scaled after it was made/.test(scaled.why), scaled.ok ? "" : scaled.why);
  // a move of another body is not the screw's
  const other = { ...sc, steps: [...sc.steps, { id: "zz2", type: "move", parts: [screw], params: { axis: 0, value: 0, vx: 9, vy: 0, vz: 0, body: "x_none" } }] } as never as typeof sc;
  close([...screwOfBody(other, screw)!.seat], [...was.seat]);
});

test("Undo and Redo in the exploded view step through the moves of the bodies, and the model's steps stay (`in_3116`)", () => {
  const s = createSession(kernel);
  let st = reduce({ ...createState(s), cam: homeCamera() }, { type: "runAction", id: EXPLODE_ID }, env);
  const moved = { amount: 1, moves: { "b/x/o": [1, 0, 0] as [number, number, number] } };
  st = { ...st, exploded: 1, explodeKept: moved, explodeSteps: { back: [{}], forth: [] } };
  st = reduce(st, { type: "undo" }, env);
  assert.deepEqual(st.explodeKept?.moves, {});
  st = reduce(st, { type: "redo" }, env);
  assert.deepEqual(st.explodeKept?.moves, moved.moves);
  assert.equal(st.session.history, s.history);
});
