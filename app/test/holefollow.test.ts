// A hole of the Fastener tool stays on its face when the face moves, and one that cannot be followed is said (`dec_fastener_holes_follow_face`, `in_3184`, `in_3185`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, openSession, saveText, run, scene, undoUser, redoUser, goToCursor, toggleInserting } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawCircle, drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId, figureParams } from "../src/operation/scene.ts";
import { holeOfStep } from "../src/operation/fasteners.ts";
import { cutReceiver, receiverStart } from "../src/interaction/addpart.ts";
import type { ReceiverValues } from "../src/interaction/addpart.ts";
import { faceEdit, editCommand } from "../src/interaction/faceedit.ts";

await kernel.init();
const vals = (o: Partial<ReceiverValues> = {}): ReceiverValues => ({ ...receiverStart(), kind: "clearance", size: "M4", fit: "medium", ...o });
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body") as { ref: string; id?: string; volume?: number }[];
const volumes = (s: Session) => bodies(s).map((b) => b.volume ?? 0);
const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} against ${b}`);
const face = (s: Session, z: number, way = 1) => Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.ref.endsWith(`0,0,${way},${way * z}`))!.ref;
/** where the holes' mouths are, along Z */
const mouths = (s: Session) => scene(s).steps.flatMap((st) => holeOfStep(st)?.at[2] ?? []).map((z) => Math.round(z * 1000) / 1000);

/** a 100 x 60 block, `depth` high */
function block(depth = 20): { s: Session; ex: string } {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), worldRef("XY"), [0, 0, 0], [100, 60, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const ex = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: ex, type: "extrude", parts: r.lines, params: { depth } } });
  return { s, ex };
}
function cut(s: Session, v: ReceiverValues, ref: string): Session {
  const r = cutReceiver({ ...s, click: { ...s.click, selection: [ref] as never } }, v);
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.value;
}
const deepen = (s: Session, ex: string, depth: number): Session => run(s, { type: "setStepParams", id: ex, params: { depth } }, { watchAll: true });
/** the holes as they are when cut into a block that high to begin with */
const fresh = (depth: number, v: ReceiverValues): number => { const b = block(depth); return volumes(cut(b.s, v, face(b.s, depth)))[0]!; };
const SEATED = /no longer on a face/;

for (const [name, v] of [
  ["a clearance hole right through", vals()],
  ["a countersunk hole", vals({ kind: "countersunk" })],
  ["a blind hole of a typed depth", vals({ depth: "6" })],
  ["a counterbore", vals({ kind: "counterbore", depth: "8" })],
  ["a nut pocket", vals({ kind: "nutPocket", depth: "8" })],
] as const) {
  test(`in_3184: ${name} stays on the face when the body is made deeper, then shallower`, () => {
    const b = block(20);
    let s = cut(b.s, v, face(b.s, 20));
    for (const depth of [30, 10]) {
      s = deepen(s, b.ex, depth);
      assert.deepEqual(mouths(s), [depth]);
      assert.equal(volumes(s).length, 1);
      near(volumes(s)[0]!, fresh(depth, v)); // (as if it had been cut into a block that high: nothing buried, nothing floating)
      assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
    }
  });
}
test("in_3184: several holes of one Cut all follow", () => {
  const v = vals({ kind: "countersunk", place: "auto" });
  const b = block(20);
  let s = cut(b.s, v, face(b.s, 20));
  const n = mouths(s).length;
  assert.ok(n > 1, `${n} holes`);
  s = deepen(s, b.ex, 30);
  assert.deepEqual(mouths(s), Array(n).fill(30));
  near(volumes(s)[0]!, fresh(30, v));
});
test("in_3184: the screw, the washer and the nut on the far side go with their faces", () => {
  const v = vals({ insert: "screw", washer: "yes", far: "nut" });
  const b = block(20);
  let s = cut(b.s, v, face(b.s, 20));
  const before = volumes(s);
  assert.equal(before.length, 4); // (the block, the washer, the screw, the nut)
  const top = (x: Session) => (bodies(x) as { bbox?: { min: number[]; max: number[] } }[]).map((q) => [q.bbox!.min[2]!, q.bbox!.max[2]!].map((z) => Math.round(z * 100) / 100));
  const was = top(s);
  s = deepen(s, b.ex, 30);
  const now = top(s);
  // the block grows from the ground up; the washer and the screw go up with its top; the nut on the ground face stays
  assert.deepEqual(now[1], was[1]!.map((z) => z + 10));
  assert.deepEqual(now[2], was[2]!.map((z) => z + 10));
  assert.deepEqual(now[3], was[3]);
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
});
test("in_3184: push / pull of the end face and a parameter move the holes too", () => {
  const b = block(20);
  let s = cut(b.s, vals({ depth: "6" }), face(b.s, 20));
  const edit = faceEdit(scene(s), face(s, 20) as never)!;
  assert.equal(edit.kind, "depth");
  s = run(s, editCommand(scene(s), edit, 5)!, { watchAll: true });
  assert.deepEqual(mouths(s), [25]);
  s = run(s, { type: "setParameter", name: "h", expr: "40" });
  s = run(s, { type: "linkParam", id: b.ex, key: "depth", expr: "h" }, { watchAll: true });
  assert.deepEqual(mouths(s), [40]);
  s = run(s, { type: "setParameter", name: "h", expr: "12" }, { watchAll: true });
  assert.deepEqual(mouths(s), [12]);
  near(volumes(s)[0]!, fresh(12, vals({ depth: "6" })));
});
test("in_3184: a hole on the face the extrusion started from stays there, and one right through stays through", () => {
  const b = block(20);
  let s = cut(b.s, vals(), face(b.s, 0, -1));
  const hole = 120000 - volumes(s)[0]!;
  s = deepen(s, b.ex, 40);
  assert.deepEqual(mouths(s), [0]);
  near(240000 - volumes(s)[0]!, 2 * hole);
});
test("in_3184: a body moved before the depth edit keeps its hole on the moved face", () => {
  const b = block(20);
  let s = b.s;
  const body = bodies(s)[0]!;
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "move", parts: [body.ref as never], params: { axis: 2, value: 7, follow: 1 } } });
  s = cut(s, vals({ depth: "6" }), face(s, 27));
  assert.deepEqual(mouths(s), [27]);
  s = deepen(s, b.ex, 30);
  assert.deepEqual(mouths(s), [37]);
  // and the move itself changed: the body goes, the hole with it
  const move = scene(s).steps.find((x) => x.type === "move")!;
  s = run(s, { type: "setStepParams", id: move.id, params: { value: -3 } }, { watchAll: true });
  assert.deepEqual(mouths(s), [27]);
  near(volumes(s)[0]!, fresh(30, vals({ depth: "6" })));
});
test("in_3184: undo, redo, save and open again, and a change at an earlier step of the History", () => {
  const b = block(20);
  const cutAt = b.s.history.cursor;
  let s = cut(b.s, vals({ kind: "counterbore", depth: "8" }), face(b.s, 20));
  s = deepen(s, b.ex, 30);
  const v30 = volumes(s)[0]!;
  s = undoUser(s);
  assert.deepEqual(mouths(s), [20]);
  near(volumes(s)[0]!, fresh(20, vals({ kind: "counterbore", depth: "8" })));
  s = redoUser(s);
  assert.deepEqual(mouths(s), [30]);
  const opened = openSession(kernel, saveText(s));
  assert.ok(opened.ok, opened.ok ? "" : opened.error);
  assert.deepEqual(mouths(opened.value), [30]);
  near(volumes(opened.value)[0]!, v30);
  // the depth changed at the point before the Cut (the Cut is made again after it, and follows)
  let e = cut(b.s, vals({ depth: "6" }), face(b.s, 20));
  e = toggleInserting(goToCursor(e, cutAt));
  e = deepen(e, b.ex, 10);
  e = goToCursor(e, e.history.commands.length);
  assert.deepEqual(mouths(e), [10]);
});
test("in_3184: a hole cut before holes kept their face is left where it was, and said", () => {
  const b = block(20);
  let s = cut(b.s, vals({ depth: "6" }), face(b.s, 20));
  const file = JSON.parse(saveText(s), (k, v) => (k === "host" || k === "hfar" ? undefined : v));
  const opened = openSession(kernel, JSON.stringify(file));
  assert.ok(opened.ok, opened.ok ? "" : opened.error);
  s = opened.value;
  assert.deepEqual(mouths(s), [20]); // (not moved on opening)
  s = deepen(s, b.ex, 30);
  assert.deepEqual(mouths(s), [20]);
  assert.match(s.message ?? "", SEATED);
  assert.equal(scene(s).steps.find((x) => x.id === b.ex)!.params.depth, 30); // (the change is made all the same)
});
test("in_3184: a pull that covers a hole is said", () => {
  const b = block(20);
  let s = cut(b.s, vals({ depth: "6" }), face(b.s, 20));
  const top = face(s, 20);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "pushPull", parts: [top as never], params: { depth: 5, nx: 0, ny: 0, nz: 1, fd: 20, extend: 1 } } });
  assert.match(s.message ?? "", SEATED);
  assert.deepEqual(mouths(s), [20]);
});
test("in_3184: a later cut that takes the face away, and a change of that cut, are not said", () => {
  const b = block(20);
  let s = cut(b.s, vals({ depth: "6" }), face(b.s, 20));
  const r = drawSquaredRectangle(scene(s), worldRef("XY"), [-10, -10, 0], [120, 80, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const mill = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: mill, type: "extrude", parts: r.lines, params: { depth: 1, mode: "cut" } } });
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
  s = run(s, { type: "setStepParams", id: mill, params: { depth: 2 } }, { watchAll: true });
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
});
test("in_3184: nothing is said of a hole on a round face", () => {
  let s = createSession(kernel);
  const c = drawCircle(scene(s), worldRef("XY"), [0, 0, 0], 10);
  s = run(s, c.command);
  const ex = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: ex, type: "extrude", parts: [c.circle], params: { depth: 40, ...figureParams([{ outer: [c.circle], holes: [] }]) } } });
  const wall = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!(p.curved || p.round))!.ref;
  s = cut(s, vals({ depth: "5", place: "single" }), wall);
  s = deepen(s, ex, 60);
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
});
test("in_3184: a hole on a side of a linked body follows the sketch line, and one on a pocket floor follows the pocket", () => {
  const b = block(20);
  let s = run(b.s, { type: "setStepParams", id: b.ex, params: { linked: 1 } });
  const side = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.ref.endsWith("0,1,0,60"))!.ref;
  s = cut(s, vals({ depth: "6" }), side);
  const y = (x: Session) => scene(x).steps.flatMap((st) => holeOfStep(st)?.at[1] ?? []).map((v) => Math.round(v * 1000) / 1000);
  assert.deepEqual(y(s), [60]);
  const edit = faceEdit(scene(s), Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.ref.endsWith("0,1,0,60"))!.ref as never)!;
  assert.equal(edit.kind, "side");
  s = run(s, editCommand(scene(s), edit, 15)!, { watchAll: true });
  assert.deepEqual(y(s), [75]);
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");

  let t = block(20).s;
  // a pocket 5 deep drawn on the top face, and a hole in its floor
  const r = drawSquaredRectangle(scene(t), face(t, 20) as never, [20, 20, 20], [60, 40, 20], [1, 0, 0], [0, 1, 0]);
  t = run(t, r.command);
  const pocket = nextId(scene(t), "s");
  t = run(t, { type: "addStep", step: { id: pocket, type: "extrude", parts: r.lines, params: { depth: -5, mode: "cut" } } });
  t = cut(t, vals({ depth: "6" }), face(t, 15));
  assert.deepEqual(mouths(t), [15]);
  t = run(t, { type: "setStepParams", id: pocket, params: { depth: -9 } }, { watchAll: true });
  assert.deepEqual(mouths(t), [11]);
  assert.ok(!SEATED.test(t.message ?? ""), t.message ?? "");
});

test("in_3184: with two pieces of one height, a hole on the end of either follows its own piece", () => {
  for (const which of [0, 1]) {
    const b = block(20);
    const r = drawSquaredRectangle(scene(b.s), worldRef("XY"), [200, 0, 0], [260, 40, 0], [1, 0, 0], [0, 1, 0]);
    let s = run(b.s, r.command);
    const other = nextId(scene(s), "s");
    s = run(s, { type: "addStep", step: { id: other, type: "extrude", parts: r.lines, params: { depth: 20 } } });
    const ex = [b.ex, other][which]!;
    const top = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.stable === `x_${ex}:end`)!.ref;
    s = cut(s, vals({ depth: "6", place: "single" }), top);
    s = deepen(s, ex, 30);
    assert.deepEqual(mouths(s), [30]);
    assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
  }
});
test("in_3184: a hole on the back end of an extrusion that goes both ways follows it", () => {
  const b = block(20);
  let s = run(b.s, { type: "setStepParams", id: b.ex, params: { both: 1 } }, { watchAll: true });
  s = cut(s, vals({ depth: "6", place: "single" }), face(s, -20, -1));
  s = deepen(s, b.ex, 30);
  assert.deepEqual(mouths(s), [-30]);
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
});
/** a turn or a scale of the one body about its middle, as the Rotate and Scale tools keep it: the point as how far it is from the middle of the body's box */
const aboutMiddle = (s: Session, type: "rotate" | "scale", axis: number, value: number): Session =>
  run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type, parts: [bodies(s)[0]!.ref as never], params: { axis, value, px: 50, py: 30, pz: 10, rx: 0, ry: 0, rz: 0, follow: 1 } } });
test("in_3184: after a turn that takes the face's way with the body's middle, or a scale, a hole is left and said, never moved to a wrong place", () => {
  for (const [type, value] of [["rotate", 90], ["scale", 2]] as const) {
    const b = block(20);
    let s = aboutMiddle(b.s, type, 0, value);
    const top = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.stable === `x_${b.ex}:end`)!.ref;
    s = cut(s, vals({ depth: "6", place: "single" }), top);
    const was = scene(s).steps.flatMap((st) => holeOfStep(st)?.at ?? []);
    s = deepen(s, b.ex, 30);
    assert.deepEqual(scene(s).steps.flatMap((st) => holeOfStep(st)?.at ?? []), was);
  }
  // about the face's own way it follows as before
  const b = block(20);
  let s = aboutMiddle(b.s, "rotate", 2, 90);
  s = cut(s, vals({ depth: "6", place: "single" }), face(s, 20));
  s = deepen(s, b.ex, 30);
  assert.deepEqual(mouths(s), [30]);
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
});
test("in_3184: nothing false is said of a hole cut before a turn, or of one whose body is taken out", () => {
  const b = block(20);
  let s = cut(b.s, vals({ depth: "6", place: "single" }), face(b.s, 20));
  const holed = s;
  s = aboutMiddle(s, "rotate", 0, 90);
  s = deepen(s, b.ex, 30);
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
  const r = drawSquaredRectangle(scene(holed), worldRef("XY"), [200, 0, 0], [260, 40, 0], [1, 0, 0], [0, 1, 0]);
  let t = run(holed, r.command);
  t = run(t, { type: "addStep", step: { id: nextId(scene(t), "s"), type: "extrude", parts: r.lines, params: { depth: 20 } } });
  t = run(t, { type: "removeStep", id: b.ex } as never);
  assert.ok(!SEATED.test(t.message ?? ""), t.message ?? "");
});
