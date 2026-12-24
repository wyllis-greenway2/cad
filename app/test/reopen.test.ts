// A step opened again comes back in the state it was left in (`dec_step_reopen`, `in_2138`, `in_2139`, `in_2140`): rounds, extrusions, revolves, and the move, turn and scale of a whole body.
// Written to be run in a testing session; not run when written. Each test opens a step by its pencil (`doStepPencil`), changes what the operation holds, accepts it (`commitOp`) or gives it up (`doEscape`),
// and reads the step back.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { worldRef } from "../src/shared/ref.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, createSession, scene as sceneAt, run, takeBackLast, goToCursor } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState } from "../src/interaction/controller.ts";
import { normalOfPlane } from "../src/operation/part.ts";
import { activeOp } from "../src/interaction/control/handles.ts";
import type { AppState } from "../src/interaction/control/state.ts";
import { homeCamera } from "../src/interaction/camera.ts";
import { doStepPencil, commitOp, doEscape } from "../src/interaction/control/modal.ts";
import { startOp, isLive, motionOpen } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { loopFaceRef } from "../src/operation/loops.ts";
import type { Vec3 } from "../src/math/vec.ts";

await kernel.init();
const block = () => (openSession(kernel, readFileSync(new URL("./fixtures/block-fillet-in_405.cad.json", import.meta.url), "utf8")) as unknown as { value: Session }).value;
/** the model at the end of the history: a step opened again leaves the cursor at the step until the operation is closed in the page (`stepBack`), so a test reads the end */
const scene = (s: Session) => sceneAt(s.history.cursor < s.history.commands.length ? goToCursor(s, s.history.commands.length) : s);
const stateOf = (s: Session): AppState => ({ ...createState(s), cam: homeCamera() });
const step = (s: Session, id: string) => scene(s).steps.find((x) => x.id === id)!;
const volume = (s: Session): number => Object.values(scene(s).parts).reduce((t, p) => t + (p.kind === "body" ? (p.volume ?? 0) : 0), 0);
const bodyOf = (s: Session) => Object.values(scene(s).parts).find((p) => p.kind === "body")!.ref;
/** open `id` by its pencil and return the state, which has the operation open */
function open(s: Session, id: string): AppState {
  const st = doStepPencil(stateOf(s.history.cursor < s.history.commands.length ? goToCursor(s, s.history.commands.length) : s), id);
  assert.ok(st.op, `the step ${id} opens as an operation (message: ${st.session.message ?? "none"})`);
  return st;
}
const withOp = (st: AppState, over: Partial<Op>): AppState => ({ ...st, op: { ...st.op!, ...over } });

// the block: an extrude s_013 (depth 17.9) and a fillet s_014 of one vertical edge (12.3)
const faceX = "1,0,0,29.7,29.7,15,9";

test("a round opened again is the round operation with its kind and size; it can be changed to a chamfer and back", () => {
  const st = open(block(), "s_014");
  assert.equal(st.op!.roundStep, "s_014");
  assert.equal(st.op!.mode, "fillet");
  assert.equal(st.op!.pick, "fillet");
  assert.ok(Math.abs((st.op!.value ?? 0) - 12.3) < 1e-9, `value ${st.op!.value}`);
  const chamfered = commitOp(withOp(st, { mode: "chamfer", pick: "chamfer", value: -3 }));
  assert.equal(chamfered.op, null);
  assert.equal(scene(chamfered.session).steps.length, 2, "the step is changed, not made again");
  const c = step(chamfered.session, "s_014");
  assert.equal(c.params.mode, "chamfer");
  assert.equal(Number(c.params.value), 3);
  assert.deepEqual(chamfered.session.outcome.errors, {});
  // and again: a chamfer that was made can be made a fillet (in_2138: "you can never change it back")
  const again = open(chamfered.session, "s_014");
  assert.equal(again.op!.mode, "chamfer");
  assert.equal(again.op!.pick, "fillet", "out is a fillet and in a chamfer whatever the step is (`in_2897`, `in_2907`)");
  const filleted = commitOp(withOp(again, { mode: "fillet", pick: "fillet", value: 2 }));
  const f = step(filleted.session, "s_014");
  assert.equal(f.params.mode, "fillet");
  assert.equal(Number(f.params.value), 2);
  assert.equal(scene(filleted.session).steps.length, 2);
});

test("a two-distance chamfer opened again has both distances, the face the first is measured along, and the chamfer kind", () => {
  const s = run(block(), { type: "setStepParams", id: "s_014", params: { mode: "chamfer", value: 3, d2: 6, face: faceX } } as never);
  assert.deepEqual(s.outcome.errors, {});
  const st = open(s, "s_014");
  assert.equal(st.op!.twoDist, true);
  assert.equal(st.op!.pick, "chamfer");
  assert.equal(st.op!.mode, "chamfer");
  assert.equal(Math.abs(st.op!.value ?? 0), 3);
  assert.equal(String(st.op!.endTyped), "6");
  // accepted as it is: the step keeps both distances and its face
  const kept = commitOp(st);
  const p = step(kept.session, "s_014").params;
  assert.equal(p.mode, "chamfer");
  assert.equal(Number(p.value), 3);
  assert.equal(Number(p.d2), 6);
  assert.ok(String(p.face).startsWith("1,0,0,"), `the face it was measured along: ${p.face}`); // (the point of the face reads as the body has it now)
  assert.deepEqual(kept.session.outcome.errors, {});
});

test("an extrusion opened again has its depth; a changed depth changes that step only", () => {
  const st = open(block(), "s_013");
  assert.equal(st.op!.stepOpen, "s_013");
  assert.ok(Math.abs((st.op!.value ?? 0) - 17.9) < 1e-9, `depth ${st.op!.value}`);
  const done = commitOp(withOp(st, { value: 15 }));
  assert.equal(done.op, null);
  assert.equal(scene(done.session).steps.length, 2, "no step added");
  assert.equal(Number(step(done.session, "s_013").params.depth), 15);
  assert.equal(step(done.session, "s_014").type, "edgeMod", "the round after it stays");
  assert.equal(step(done.session, "s_013").params.mode, step(block(), "s_013").params.mode, "what the step decided is kept");
});

// a revolve of a rectangle 2 wide, 1.5 high, 8 from the Z axis, a whole turn about Z
function revolved(): { s: Session; id: string } {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), worldRef("XZ"), [8, 0, 0], [10, 0, 1.5], [1, 0, 0], [0, 0, 1]);
  s = run(s, r.command);
  const started = startOp(scene(s), [loopFaceRef(r.lines)], "revolve");
  assert.ok(started.ok);
  const d: Vec3 = [0, 0, 1], u: Vec3 = [1, 0, 0], w: Vec3 = [0, 1, 0];
  const made = runOp(s, { ...(started as { op: Op }).op, pivot: [0, 0, 0], frame: [d, u, w], axis: 0, value: 360 })!;
  assert.deepEqual(made.session.outcome.errors, {});
  return { s: made.session, id: scene(made.session).steps.at(-1)!.id };
}
const pappus = (turns: number) => 3 * 2 * Math.PI * 9 * turns;

test("a revolve opened again has its angle and its line; a changed angle changes that step only", () => {
  const { s, id } = revolved();
  assert.ok(Math.abs(volume(s) - pappus(1)) < 0.1);
  const st = open(s, id);
  assert.equal(st.op!.stepOpen, id);
  assert.equal(st.op!.value, 360);
  const done = commitOp(withOp(st, { value: 180 }));
  assert.equal(scene(done.session).steps.length, 1, "no step added");
  assert.equal(Number(step(done.session, id).params.angle), 180);
  assert.deepEqual(done.session.outcome.errors, {});
  assert.ok(Math.abs(volume(done.session) - pappus(0.5)) < 0.1, `volume ${volume(done.session)}`);
});

// the block moved, turned and scaled, each its own step
function moved(): { s: Session; mv: string; rot: string; sc: string } {
  let s = block();
  const make = (kind: "move" | "rotate" | "scale", over: Partial<Op>): string => {
    const started = startOp(scene(s), [bodyOf(s)], kind);
    assert.ok(started.ok, started.ok ? "" : started.why);
    const made = runOp(s, { ...(started as { op: Op }).op, auto: false, ...over })!;
    assert.deepEqual(made.session.outcome.errors, {}, kind);
    s = made.session;
    return scene(s).steps.at(-1)!.id;
  };
  const mv = make("move", { axis: 0, value: 5 });
  const rot = make("rotate", { axis: 2, value: 30 });
  const sc = make("scale", { value: 2 });
  return { s, mv, rot, sc };
}

test("a move of a body opened again is live: its total, the old step taken out when it is changed, the step keeps its name, the steps after it stay", () => {
  const { s, mv, rot, sc } = moved();
  const st = open(s, mv);
  assert.equal(st.op!.stepOpen, mv);
  assert.ok(st.op!.wasCmd, "the command that made it is kept");
  assert.ok(motionOpen(st.op!) && isLive(st.op!), "it is live");
  assert.equal(st.op!.value, 5);
  assert.equal(st.op!.axis, 0);
  const before = scene(s).steps.length;
  const done = commitOp(withOp(st, { value: 8 }));
  assert.equal(done.op, null);
  const steps = scene(done.session).steps;
  assert.equal(steps.length, before, "one step for the whole, not a second on top");
  assert.deepEqual(steps.slice(-3).map((x) => x.id), [mv, rot, sc], "the same names, in the same order");
  assert.equal(Number(step(done.session, mv).params.value), 8);
  assert.equal(Number(step(done.session, rot).params.value), 30, "a later step is as it was");
  assert.deepEqual(done.session.outcome.errors, {});
});

test("Enter on a move opened again and not changed leaves the model as it was", () => {
  const { s, mv } = moved();
  const done = commitOp(open(s, mv));
  assert.equal(scene(done.session).steps.length, scene(s).steps.length);
  assert.equal(Number(step(done.session, mv).params.value), 5);
  assert.ok(Math.abs(volume(done.session) - volume(s)) < 1e-6);
});

test("Esc on a move opened again and changed puts the step it was back", () => {
  const { s, mv, rot, sc } = moved();
  const st = open(s, mv);
  // what a drag let go does: the old command out, the new one in, the operation marked as made
  const out = takeBackLast(st.session);
  const made = runOp(out, { ...st.op!, value: 9 })!;
  const changed: AppState = { ...st, session: made.session, op: { ...st.op!, value: 9, made: true } };
  assert.equal(Number(step(changed.session, mv).params.value), 9);
  const back = doEscape(changed);
  assert.equal(back.op, null);
  assert.equal(Number(step(back.session, mv).params.value), 5, "the move as it was");
  assert.deepEqual(scene(back.session).steps.slice(-3).map((x) => x.id), [mv, rot, sc]);
  assert.equal(scene(back.session).steps.length, scene(s).steps.length);
});

test("a turn and a scale of a body opened again have their totals, and a changed number changes that step only", () => {
  const { s, rot, sc } = moved();
  const r = open(s, rot);
  assert.equal(r.op!.value, 30);
  assert.equal(r.op!.axis, 2);
  const turned = commitOp(withOp(r, { value: 45 }));
  assert.equal(Number(step(turned.session, rot).params.value), 45);
  assert.equal(scene(turned.session).steps.length, scene(s).steps.length);
  const z = open(turned.session, sc);
  assert.equal(z.op!.value, 2);
  const scaled = commitOp(withOp(z, { value: 3 }));
  assert.equal(Number(step(scaled.session, sc).params.value), 3);
  assert.equal(scene(scaled.session).steps.length, scene(s).steps.length);
  assert.deepEqual(scaled.session.outcome.errors, {});
});

test("a move made new is not live: each drag is a step on top, as before", () => {
  const started = startOp(scene(block()), [bodyOf(block())], "move");
  assert.ok(started.ok);
  const op = { ...(started as { op: Op }).op, auto: false };
  assert.ok(!motionOpen(op));
  assert.ok(!isLive(op));
});

// ---- hollow, loft, sweep, mirror (`in_2141`) ----
import { drawnRef } from "../src/shared/ref.ts";
import { nextId } from "../src/operation/scene.ts";
import { drawRectangle as rect } from "../src/operation/build.ts";
import { BODY_OBJECT } from "../src/compiler/body.ts";

function made(s: Session, kind: "hollow" | "mirror", sel: string[], over: Partial<Op>): Session {
  const st = startOp(scene(s), sel as never, kind);
  assert.ok(st.ok, st.ok ? "" : st.why);
  const r = runOp(s, { ...(st as { op: Op }).op, auto: false, ...over })!;
  assert.deepEqual(r.session.outcome.errors, {}, kind);
  return r.session;
}

test("a hollow opened again has its wall and its mode; a changed wall changes that step only", () => {
  let plain = createSession(kernel); // (a plain block: the fixture has a round on it that the wall would not clear)
  const q = rect(scene(plain), worldRef("XY"), [2, 1, 0], [12, 7, 0], [1, 0, 0], [0, 1, 0]);
  plain = run(plain, q.command);
  plain = run(plain, { type: "addStep", step: { id: nextId(scene(plain), "s"), type: "extrude", parts: q.lines, params: { depth: 4 } } });
  const s = made(plain, "hollow", [bodyOf(plain)], { value: 1.5, hollowMode: "open", openFaces: "0,0,1,4,7,4,4" }); // (the top face, z = 4, left open)
  const id = scene(s).steps.at(-1)!.id;
  assert.equal(step(s, id).type, "hollow");
  const st = open(s, id);
  assert.equal(st.op!.stepOpen, id);
  assert.equal(st.op!.hollowMode, "open");
  assert.equal(st.op!.openFaces, "0,0,1,4,7,4,4");
  assert.equal(st.op!.value, 1.5);
  const before = scene(s).steps.length;
  const done = commitOp(withOp(st, { value: 2 }));
  assert.equal(scene(done.session).steps.length, before, "no step added");
  assert.equal(Number(step(done.session, id).params.thickness), 2);
  assert.equal(step(done.session, id).params.mode, "open");
  assert.equal(step(done.session, id).params.faces, "0,0,1,4,7,4,4");
  assert.deepEqual(done.session.outcome.errors, {});
});

test("a mirror of a body opened again is the mirror operation with the plane it has (it was opened as a repeat)", () => {
  let s = createSession(kernel);
  const r = rect(scene(s), worldRef("XY"), [2, 1, 0], [12, 7, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 4 } } });
  s = made(s, "mirror", [BODY_OBJECT], { mirrorAxis: 0 });
  const id = scene(s).steps.at(-1)!.id;
  assert.equal(step(s, id).params.mode, "mirror");
  const was = { ...step(s, id).params };
  const st = open(s, id);
  assert.equal(st.op!.kind, "mirror", "it comes back as a mirror, not a linear repeat");
  assert.equal(st.op!.stepOpen, id);
  const kept = commitOp(st);
  const p = step(kept.session, id).params;
  for (const k of ["px", "py", "pz", "nx", "ny", "nz"]) assert.ok(Math.abs(Number(p[k]) - Number(was[k])) < 1e-6, `${k}: ${p[k]} was ${was[k]}`);
  assert.equal(p.mode, "mirror");
  assert.deepEqual(kept.session.outcome.errors, {});
});

test("a loft opened again has its sketches and how they were joined; a changed choice changes that step only", () => {
  let s = createSession(kernel);
  const r1 = rect(scene(s), worldRef("XY"), [-5, -5, 0], [5, 5, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r1.command);
  const ref = drawnRef(nextId(scene(s), "p"));
  s = run(s, { type: "addPart", part: { ref, kind: "plane", origin: "drawn", plane: null, movable: true, at: [0, 0, 20], u: [1, 0, 0], v: [0, 1, 0] } } as never);
  const r2 = rect(scene(s), ref as never, [-2, -2, 20], [2, 2, 20], [1, 0, 0], [0, 1, 0]);
  s = run(s, r2.command);
  const started = startOp(scene(s), [loopFaceRef(r1.lines), loopFaceRef(r2.lines)] as never, "loft");
  assert.ok(started.ok);
  s = runOp(s, { ...(started as { op: Op }).op, loftRuled: true })!.session;
  const id = scene(s).steps.at(-1)!.id;
  assert.equal(step(s, id).type, "loft");
  const st = open(s, id);
  assert.equal(st.op!.stepOpen, id);
  assert.equal(st.op!.loftRuled, true, "ruled, as it was left");
  assert.equal(st.op!.loftFigs!.length, 2);
  const done = commitOp(withOp(st, { loftRuled: false, loftSplit: true }));
  const p = step(done.session, id).params;
  assert.equal(p.ruled, undefined);
  assert.equal(Number(p.split), 1);
  assert.equal(scene(done.session).steps.length, scene(s).steps.length);
  assert.deepEqual(done.session.outcome.errors, {});
});

test("a sweep opened again has its shape, its path and how it is placed", () => {
  const d = JSON.parse(readFileSync(new URL("./fixtures/sweep-chamfer-in_653.cad.json", import.meta.url), "utf8"));
  d.commands[25].step.params.place = "sketch";
  const s = (openSession(kernel, JSON.stringify(d)) as unknown as { value: Session }).value;
  const id = "s_027";
  const st = open(s, id);
  assert.equal(st.op!.stepOpen, id);
  assert.equal(st.op!.sweepPlace, "sketch");
  const done = commitOp(withOp(st, { sweepPlace: "path" }));
  assert.equal(step(done.session, id).params.place, "path");
  assert.equal(String(step(done.session, id).params.path), String(step(s, id).params.path), "the path stays");
});

test("a flat chamfer face selected comes up as its operation, with its two distances (not as a plain face)", () => {
  const s = run(block(), { type: "setStepParams", id: "s_014", params: { mode: "chamfer", value: 3, d2: 6, face: faceX } } as never);
  const sc = scene(s);
  const face = Object.values(sc.parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && !(p as { curved?: unknown }).curved && normalOfPlane(p).every((v) => Math.abs(v) < 0.9999));
  assert.ok(face, "the chamfer's slanted face is there");
  const st = { ...stateOf(s), session: { ...s, click: { ...s.click, selection: [face!.ref] } } } as AppState;
  const op = activeOp(st);
  assert.equal(op?.kind, "edge");
  assert.equal(op?.twoDist, true);
  assert.equal(String(op?.endTyped), "6");
});
