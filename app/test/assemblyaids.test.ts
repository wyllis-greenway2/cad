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
  const f = Object.values(scene(s).parts).find((p): p is PlanePart => p.kind === "plane" && p.origin === "body" && p.of === body.ref && !!p.mesh && !p.curved && !p.round && !p.rounded && normalOfPlane(p).every((v, i) => Math.abs(v - n[i]!) < 1e-6));
  assert.ok(f, `a face of ${body.id} facing ${n}`);
  return f!.ref;
};
const three = (): Session => box(box(box(createSession(kernel), 0, 0), 40, 0), 80, 0);
const ringItem = (st: AppState, id: string) => ringItemsNow(st.session, { isolated: isolatedNow(st).length > 0, exploded: st.exploded !== null }).find((i) => i.id === id);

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
  const bar = frameOf(st, env).bar as { text?: string; action?: { label: string; intent: { type: string; id?: string } } } | null;
  assert.match(bar?.text ?? "", /^Isolated: 1 other body is hidden/);
  assert.equal(bar?.action?.label, "Exit isolate");
  assert.equal(bar?.action?.intent.id, ISOLATE_ID);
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
  const b = bodies(done.session)[0]!.bbox!;
  close([...b.min], [25, -25, 8]);
  close([...b.max], [35, -15, 18]);
});

test("Insert file is in the ring's Move group with the other assembly aids, each of two words at most (`in_2705`)", () => {
  const items = ringItemsNow(createSession(kernel));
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
  assert.deepEqual(f.explodeBar, { amount: settings.assembly.explodeStart, max: settings.assembly.explodeMax });
  assert.ok(f.bodyMatrix && f.bodySplit, "a body is drawn moved");
  assert.equal(1 + f.followers.length, explodeShifts(scene(s), settings.assembly.explodeStart).length, "one matrix for each body that moves");
  assert.equal(ringItem(st, EXPLODE_ID)?.label, "Assembled view");
  st = reduce(st, { type: "explodeAt", amount: 99 }, env);
  assert.equal(st.exploded, settings.assembly.explodeMax, "the slider stops at its end");
  st = reduce(st, { type: "explodeAt", amount: -1 }, env);
  assert.equal(st.exploded, 0);
  st = reduce(st, { type: "explodeAt", amount: 1 }, env);
  const clicked = reduce(st, { type: "click", x: 400, y: 300, count: 1, shift: false } as never, env);
  assert.equal(clicked.session.message, EXPLODED_SAYS, "a click selects nothing: it says the view is for looking");
  assert.deepEqual(clicked.session.click.selection, []);
  assert.equal(clicked.exploded, 1);
  st = reduce(clicked, { type: "escape" } as never, env);
  assert.equal(st.exploded, null);
  f = frameOf(st, env);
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
/** a 100 x 60 x 8 block with a hole of the Fastener tool cut from its top face, and a screw from Add part beside it */
function blockHoleScrew(hole: Partial<ReceiverValues>, screw: { family: string; size: string; length: string }): { s: Session; screw: Ref; wall: Ref } {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [100, 60, 0], [1, 0, 0], [0, 1, 0]);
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
  const bar = frameOf(st, env).bar as { action?: { label: string; intent: { id?: string } } } | null;
  assert.equal(bar?.action?.label, "Put the screw in the hole");
  assert.equal(bar?.action?.intent.id, SCREW_ID);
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
});

test("a screw of another size, or of the wrong head, is not offered the hole: the reason is said (`in_2704`)", () => {
  const size = blockHoleScrew({ kind: "clearance", size: "M5" }, { family: "socketHead", size: "M4", length: "12" });
  const a = screwAndHole(scene(size.s), [size.screw, size.wall]);
  assert.ok(!a.ok && a.both && /the screw is M4 and the hole is M5/.test(a.why), a.ok ? "" : a.why);
  assert.equal(ringItem(stateOf(select(size.s, [size.screw, size.wall])), SCREW_ID)?.enabled, false);
  const head = blockHoleScrew({ kind: "countersunk" }, { family: "socketHead", size: "M4", length: "12" });
  const b = screwAndHole(scene(head.s), [head.screw, head.wall]);
  assert.ok(!b.ok && b.both && /takes a countersunk screw/.test(b.why), b.ok ? "" : b.why);
  const alone = screwAndHole(scene(head.s), [head.screw]);
  assert.ok(!alone.ok && !alone.both, "a screw alone is no offer");
});
