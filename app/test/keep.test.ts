// "Keep it" (`keepchoice`): a "?" the person has answered goes and stays gone, is undone by undo, comes back when what it was answered about changes, and never touches a step that could not be made.
// A step waiting for a broken one names it, never by its id.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, openSession, saveText, scene, run, undoUser, redoUser } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { keepCommand, offerKeep } from "../src/interaction/keep.ts";
import { plainError } from "../src/interaction/stepwords.ts";
import { panelOf, markUnsure } from "../src/interaction/panels.ts";
import { keepChoice, asKept } from "../src/operation/keep.ts";
import { withKept, dimensionItems, dimensionUnsure } from "../src/operation/drawingdim.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { toggleInsert } from "../src/operation/history.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Scene } from "../src/operation/scene.ts";

await kernel.init();

/** A block 10 x 10 x 10, and a pull stored without a face name, off the face it is on: found by moving along its way out, so it is said. */
function doubted(): Session {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), worldRef("XY"), [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, a.command);
  const lines = a.lines;
  s = run(s, { type: "addStep", step: { id: "s_1001", type: "extrude", parts: lines, params: { depth: 10, mode: "new" } } });
  s = run(s, { type: "addStep", step: { id: "s_1002", type: "pushPull", parts: [], params: { nx: 0, ny: 0, nz: 1, fd: 8, px: 5, py: 5, pz: 8, depth: 1, extend: 1 } } });
  return s;
}
const doubtOn = (s: Session) => s.outcome.doubts?.["s_1002"];
const keep = (s: Session): Session => run(s, keepCommand(s, "s_1002")!);

test("Keep it takes the ? off, undo brings it back, redo takes it off, and it stays off when the project is opened again", () => {
  const s = doubted();
  assert.ok(doubtOn(s), JSON.stringify(s.outcome.errors));
  const kept = keep(s);
  assert.equal(doubtOn(kept), undefined);
  assert.equal(keepCommand(kept, "s_1002"), null);
  const back = undoUser(kept);
  assert.ok(doubtOn(back));
  assert.equal(doubtOn(redoUser(back)), undefined);
  const again = openSession(kernel, saveText(kept));
  assert.ok(again.ok);
  assert.equal(doubtOn(again.value), undefined);
});

test("the ? is back when what the step is made from changes and it is still unsure; a step added after it changes nothing", () => {
  const kept = keep(doubted());
  const after = run(kept, { type: "addStep", step: { id: "s_1003", type: "hollow", parts: [], params: { thickness: 1 } } });
  assert.equal(doubtOn(after), undefined);
  const lower = run(kept, { type: "setStepParams", id: "s_1001", params: { depth: 11 } }, { watchAll: true });
  assert.ok(doubtOn(lower), JSON.stringify([lower.message, lower.outcome.errors]));
});

test("the History row offers Keep it only while it is unsure", () => {
  const s = doubted();
  const rows = (x: Session) => offerKeep(markUnsure(panelOf("history", scene(x), [], {}, null, x.history), scene(x), x.outcome.doubts), x)!.rows;
  assert.ok(rows(s).some((r) => r.id === "s_1002" && r.keep));
  assert.ok(rows(keep(s)).every((r) => !r.keep && !r.unsure));
  // (the same through the row's button)
  const state = reduce({ ...createState(s), panel: "history" }, { type: "panelRow", id: "s_1002", act: "keep" }, { w: 800, h: 600, now: 0 } as never);
  assert.equal(state.session.outcome.doubts?.["s_1002"], undefined);
});

test("a step that could not be made has nothing to keep", () => {
  const s = doubted();
  const broken = { ...s, outcome: { ...s.outcome, errors: { s_1002: "face not found (x is not a face of the body any more)" } } };
  assert.equal(keepCommand(broken, "s_1002"), null);
});

test("a step that waits for a broken one names it as the History does, never by its id", () => {
  const s = doubted(), sc = scene(s);
  for (const why of ["upstream x_s_1001 failed", "upstream s_s_1001_f0 failed", "upstream x_s_9999 failed"]) {
    const said = plainError(why, sc)!;
    assert.match(said, /^waits for the step before it/);
    assert.doesNotMatch(said, /s_\d|x_s/);
  }
  assert.match(plainError("upstream x_s_1001 failed", sc)!, /Extrude/);
});

test("a flag of a guess is taken off only what is as it was answered", () => {
  const curve = { kind: "line", a: [0, 0, 0], b: [10, 0, 0] };
  const anchor = { center: [0, 0, 0], radius: 2, guessed: 1 };
  const sc = { projections: [{ id: "j", curves: [curve], unsure: [0] }], relations: [{ id: "r", parts: ["e"], anchors: { e: anchor } }] } as unknown as Scene;
  const done = keepChoice(sc, { type: "keepChoice", marks: {}, curves: [{ id: "j", name: 0, was: asKept(curve) }], anchors: [{ id: "r", ref: "e" as never, was: asKept(anchor) }] });
  assert.equal(done.projections![0]!.unsure, undefined);
  assert.equal((done.relations[0]!.anchors as never as Record<string, { guessed?: 1 }>)["e"]!.guessed, undefined);
  const stale = keepChoice(sc, { type: "keepChoice", marks: {}, curves: [{ id: "j", name: 0, was: "x" }], anchors: [{ id: "r", ref: "e" as never, was: "x" }] });
  assert.deepEqual(stale.projections![0]!.unsure, [0]);
});

test("a sketch and its cut on a face divided again: one Keep it answers both, and it lasts after opening again", () => {
  const env = { w: 800, h: 600, now: 0 };
  const XY = worldRef("XY");
  const add = (s: Session, x0: number, x1: number, id: string, depth: number, mode?: "cut") => {
    const a = drawRectangle(scene(s), XY, [x0, 0, 0], [x1, 10, 0], [1, 0, 0], [0, 1, 0]);
    s = run(s, a.command);
    return run(s, { type: "addStep", step: { id, type: "extrude", parts: a.lines, params: { depth, ...(mode ? { mode } : {}) } } } as never);
  };
  let s = add(createSession(kernel), -30, 30, "s_100", -20);
  s = add(s, -2, 2, "s_101", -6, "cut");
  const top = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => (i % 3 === 0 ? v > 1 : i % 3 === 2 ? Math.abs(v) < 1e-4 : true))) as unknown as { stable: string; cuts: string[] };
  const plane = "d/onTop" as never;
  s = run(s, { type: "addPart", part: { ref: plane, origin: "drawn", kind: "plane", movable: true, at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], face: top.stable, faceCuts: top.cuts } } as never);
  const a = drawRectangle(scene(s), plane, [20, 3, 0], [25, 7, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_102", type: "extrude", parts: a.lines, params: { depth: -3, mode: "cut" } } } as never);
  assert.deepEqual([s.outcome.errors, s.outcome.doubts], [{}, undefined]);
  let st = reduce(createState(s), { type: "stepGo", id: "s_100" }, env as never);
  st.session = add(st.session, -20, -16, "s_200", -6, "cut");
  st = reduce(st, { type: "stepGo", id: "s_102" }, env as never);
  s = st.session;
  assert.ok(s.outcome.doubts?.["s_102"], JSON.stringify([s.outcome.errors, s.outcome.doubts]));
  const kept = run(s, keepCommand(s, "s_102")!);
  assert.equal(kept.outcome.doubts, undefined, JSON.stringify(kept.outcome.doubts));
  const again = openSession(kernel, saveText(kept));
  assert.ok(again.ok);
  assert.equal(again.value.outcome.doubts, undefined, JSON.stringify(again.value.outcome.doubts));

  // a later cut elsewhere on the same face does not bring it back, on the step or on the sketch
  const later = add(kept, 8, 12, "s_300", -2, "cut");
  assert.deepEqual([later.outcome.errors, later.outcome.doubts], [{}, undefined]);
  // the figure moved to the other piece: the sketch is asked about again, as its cut is
  const moved = run(kept, { type: "batch", commands: Object.values(scene(kept).parts).flatMap((c) => (c.kind === "corner" && c.origin === "drawn" && c.plane === plane ? [{ type: "movePart" as const, ref: c.ref, to: [c.at[0] - 48, c.at[1], c.at[2]] as [number, number, number] }] : [])) }, { watchAll: true, ownHold: true });
  assert.ok(Object.keys(moved.outcome.doubts ?? {}).some((k) => k.startsWith("sk:")), JSON.stringify([moved.message, moved.outcome.doubts]));
  // kept at an earlier step gone to, with a step after it: it holds at the end of the history too
  const full = add(s, 8, 12, "s_300", -2, "cut");
  let back = reduce(createState(full), { type: "stepGo", id: "s_102" }, env as never);
  back = { ...back, session: run(back.session, keepCommand(back.session, "s_102")!) };
  assert.equal(back.session.outcome.doubts, undefined);
  const end = reduce(back, { type: "stepGo", id: "s_300" }, env as never).session;
  assert.ok(scene(end).steps.some((x) => x.id === "s_300"));
  assert.equal(end.outcome.doubts, undefined, JSON.stringify(end.outcome.doubts));
});

test("Keep it is refused where it would drop the steps after the point shown", () => {
  let s = doubted();
  const a = drawRectangle(scene(s), worldRef("XY"), [30, 0, 0], [40, 10, 0], [1, 0, 0], [0, 1, 0]);
  s = run(run(s, a.command), { type: "addStep", step: { id: "s_1003", type: "extrude", parts: a.lines, params: { depth: 5, mode: "new" } } });
  assert.ok(scene(s).steps.some((x) => x.id === "s_1003"));
  const env = { w: 800, h: 600, now: 0 } as never;
  const gone = reduce({ ...createState(s), panel: "history" }, { type: "stepGo", id: "s_1002" }, env);
  const off = { ...gone, session: { ...gone.session, history: toggleInsert(gone.session.history) } };
  const after = reduce(off, { type: "panelRow", id: "s_1002", act: "keep" }, env);
  assert.deepEqual([after.session.history.commands.length, after.session.history.cursor, after.session.outcome.doubts], [off.session.history.commands.length, off.session.history.cursor, off.session.outcome.doubts]);
  assert.match(after.session.message ?? "", /^steps are undone/);
});

test("Keep it on a drawing dimension records what it took; another line as near brings the ? back", () => {
  const d = { id: "w", name: "w", size: "A4", portrait: false, angle: "third", block: {}, views: [{ id: "v", bodies: [], dir: "front", scale: 1, at: [100, 100], hidden: false }], dims: [{ id: "m", view: "v", a: { k: "line", a: [0, 0], b: [100, 0] }, at: [50, -10] }] } as never;
  const lines = (ys: number[]) => ({ v: { id: "v", hidden: [], visible: [...ys.map((y) => ({ k: "line" as const, a: [0, y] as [number, number], b: [100, y] as [number, number] })), { k: "line" as const, a: [0, 0] as [number, number], b: [0, 100] as [number, number] }] } });
  assert.ok(dimensionItems(d, lines([5, -4, 100]))[0]!.unsure);
  assert.ok(dimensionUnsure(d, "m"));
  const kept = withKept(d, "m", lines([5, -4, 100]));
  assert.equal(dimensionItems(kept, lines([5, -4, 100]))[0]!.unsure, undefined);
  assert.equal(dimensionUnsure(kept, "m"), false);
  assert.ok(dimensionItems(kept, lines([-2.6, -6, 100]))[0]!.unsure);
});
