// A hole of the Fastener tool stays on its face when the face moves, and one that cannot be followed is said (`dec_fastener_holes_follow_face`, `in_3234`, `in_3235`).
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
import { addPart } from "../src/interaction/addpart.ts";
import { screwInCommand, screwOfBody, holeOfFace } from "../src/interaction/screwin.ts";
import { startOp } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { onFace } from "./onface.ts";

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
  test(`in_3234: ${name} stays on the face when the body is made deeper, then shallower`, () => {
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
test("in_3234: several holes of one Cut all follow", () => {
  const v = vals({ kind: "countersunk", place: "auto" });
  const b = block(20);
  let s = cut(b.s, v, face(b.s, 20));
  const n = mouths(s).length;
  assert.ok(n > 1, `${n} holes`);
  s = deepen(s, b.ex, 30);
  assert.deepEqual(mouths(s), Array(n).fill(30));
  near(volumes(s)[0]!, fresh(30, v));
});
test("in_3234: the screw, the washer and the nut on the far side go with their faces", () => {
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
test("in_3234: push / pull of the end face and a parameter move the holes too", () => {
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
test("in_3234: a hole on the face the extrusion started from stays there, and one right through stays through", () => {
  const b = block(20);
  let s = cut(b.s, vals(), face(b.s, 0, -1));
  const hole = 120000 - volumes(s)[0]!;
  s = deepen(s, b.ex, 40);
  assert.deepEqual(mouths(s), [0]);
  near(240000 - volumes(s)[0]!, 2 * hole);
});
test("in_3234: a body moved before the depth edit keeps its hole on the moved face", () => {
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
test("in_3234: undo, redo, save and open again, and a change at an earlier step of the History", () => {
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
/** the file as it was saved before holes kept their face */
const oldFile = (s: Session, change: (f: unknown) => void = () => {}): Session => {
  const file = JSON.parse(saveText(s), (k, v) => (k === "host" || k === "hfar" || k === "into" ? undefined : v));
  change(file);
  const opened = openSession(kernel, JSON.stringify(file));
  assert.ok(opened.ok, opened.ok ? "" : opened.error);
  return opened.value;
};
test("in_3323: a hole cut before holes kept their face is not moved on opening, and follows the next change", () => {
  for (const v of [vals({ depth: "6", place: "single" }), vals({ kind: "nutPocket", depth: "8", place: "single" }), vals({ place: "single" })]) {
    const b = block(20);
    let s = oldFile(cut(b.s, v, face(b.s, 20)));
    assert.deepEqual(mouths(s), [20]);
    s = deepen(s, b.ex, 30);
    assert.deepEqual(mouths(s), [30]);
    near(volumes(s)[0]!, fresh(30, v));
    assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
  }
});
test("in_3323: the washer and both nuts of an old Cut go with their own faces", () => {
  const v = vals({ washer: "yes", insert: "screw", far: "nut", place: "single" });
  const b = block(20);
  let s = oldFile(cut(b.s, v, face(b.s, 20)));
  s = deepen(s, b.ex, 30);
  const z = (bodies(s) as { bbox?: { min: number[]; max: number[] } }[]).map((q) => [q.bbox!.min[2]!, q.bbox!.max[2]!].map((x) => Math.round(x * 10) / 10));
  assert.deepEqual(z[1], [30, 30.8]); // (the washer on the top face)
  assert.equal(z[2]![1], 34.8); // (the screw's head on it; its length is what it was)
  assert.deepEqual(z[3], [0, 3.2]); // (the nut in the ground face stays)
});
test("in_3323: a hole an older file has buried already is left, and said when its body is changed", () => {
  const b = block(20);
  let s = oldFile(cut(b.s, vals({ depth: "6", place: "single" }), face(b.s, 20)), (f) => {
    const walk = (o: unknown): void => { if (o && typeof o === "object") { const q = o as { id?: string; params?: { depth?: number } }; if (q.id === b.ex && q.params?.depth === 20) q.params.depth = 30; Object.values(o).forEach(walk); } };
    walk(f);
  });
  assert.deepEqual(mouths(s), [20]);
  s = deepen(s, b.ex, 35);
  assert.deepEqual(mouths(s), [20]);
  assert.match(s.message ?? "", /buried under its face, and was before/);
});
test("in_3323: a pull that adds material over a hole says what that did: a plain hole is longer, a counterbore is sunk", () => {
  for (const [v, said] of [[vals({ depth: "6", place: "single" }), /runs up through the new material/], [vals({ kind: "counterbore", depth: "8", place: "single" }), /counterbore is now 5 mm under/], [vals({ kind: "nutPocket", depth: "8", place: "single" }), /nut pocket is now 5 mm under/]] as const) {
    const b = block(20);
    let s = cut(b.s, v, face(b.s, 20));
    // (another step between the Cut and the pull: the pull is made where it stands, on top of the hole, `in_3341`)
    const r = drawSquaredRectangle(scene(s), worldRef("XY"), [200, 0, 0], [260, 40, 0], [1, 0, 0], [0, 1, 0]);
    s = run(s, r.command);
    s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 8 } } });
    s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "pushPull", parts: [face(s, 20) as never], params: { depth: 5, nx: 0, ny: 0, nz: 1, fd: 20, extend: 1 } } });
    assert.match(s.message ?? "", said);
    assert.deepEqual(mouths(s), [20]);
  }
});
test("in_3234: a later cut that takes the face away, and a change of that cut, are not said", () => {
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
test("in_3234: nothing is said of a hole on a round face", () => {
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
test("in_3234: a hole on a side of a linked body follows the sketch line, and one on a pocket floor follows the pocket", () => {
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
  const on = onFace(t, face(t, 20) as never);
  t = on.s;
  const r = drawSquaredRectangle(scene(t), on.plane, [20, 20, 20], [60, 40, 20], [1, 0, 0], [0, 1, 0]);
  t = run(t, r.command);
  const pocket = nextId(scene(t), "s");
  t = run(t, { type: "addStep", step: { id: pocket, type: "extrude", parts: r.lines, params: { depth: -5, mode: "cut" } } });
  t = cut(t, vals({ depth: "6" }), face(t, 15));
  assert.deepEqual(mouths(t), [15]);
  t = run(t, { type: "setStepParams", id: pocket, params: { depth: -9 } }, { watchAll: true });
  assert.deepEqual(mouths(t), [11]);
  assert.ok(!SEATED.test(t.message ?? ""), t.message ?? "");
});

test("in_3234: with two pieces of one height, a hole on the end of either follows its own piece", () => {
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
test("in_3234: a hole on the back end of an extrusion that goes both ways follows it", () => {
  const b = block(20);
  let s = run(b.s, { type: "setStepParams", id: b.ex, params: { both: 1 } }, { watchAll: true });
  s = cut(s, vals({ depth: "6", place: "single" }), face(s, -20, -1));
  s = deepen(s, b.ex, 30);
  assert.deepEqual(mouths(s), [-30]);
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
});
/** a turn or a scale of the one body about its middle, as the Rotate and Scale tools keep it: the point as how far it is from the middle of the body's box */
const aboutMiddle = (s: Session, type: "rotate" | "scale", axis: number, value: number, high = 20): Session =>
  run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type, parts: [bodies(s)[0]!.ref as never], params: { axis, value, px: 50, py: 30, pz: high / 2, rx: 0, ry: 0, rz: 0, follow: 1 } } });
test("in_3323: a hole cut after a turn about the body's middle, or a scale, follows like one cut without", () => {
  for (const [type, value] of [["rotate", 90], ["scale", 2]] as const) {
    const made = (depth: number) => {
      const b = block(depth);
      let s = aboutMiddle(b.s, type, 0, value, depth);
      const top = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.stable === `x_${b.ex}:end`)!.ref;
      return { s: cut(s, vals({ depth: "6", place: "single" }), top), ex: b.ex };
    };
    const a = made(20), want = made(30);
    const s = deepen(a.s, a.ex, 30);
    assert.deepEqual(mouths(s), mouths(want.s));
    near(volumes(s)[0]!, volumes(want.s)[0]!);
    assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
    const opened = openSession(kernel, saveText(s));
    assert.ok(opened.ok, opened.ok ? "" : opened.error);
    assert.deepEqual(mouths(opened.value), mouths(s));
  }
});
test("in_3234: nothing false is said of a hole cut before a turn, or of one whose body is taken out", () => {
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

test("in_3323: a hole in a round wall stays on the surface when the circle's size changes, blind or right through", () => {
  for (const depth of ["5", ""]) {
    const made = (r: number) => {
      let s = createSession(kernel);
      const c = drawCircle(scene(s), worldRef("XY"), [0, 0, 0], r);
      s = run(s, c.command);
      s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: [c.circle], params: { depth: 40, ...figureParams([{ outer: [c.circle], holes: [] }]) } } });
      const wall = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.curved)!.ref;
      return { s: cut(s, vals({ depth, place: "single" }), wall), circle: c.circle };
    };
    const a = made(10), want = made(15);
    const s = run(a.s, { type: "setRadius", ref: a.circle, radius: 15 }, { watchAll: true });
    assert.deepEqual(mouths(s), mouths(want.s));
    near(volumes(s)[0]!, volumes(want.s)[0]!);
  }
});
test("in_3323: a hole on the flat end of a revolved ring, and one on the floor of a hollowed block, follow", () => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), worldRef("XZ"), [10, 0, 0], [30, 0, 20], [1, 0, 0], [0, 0, 1]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "revolve", parts: r.lines, params: { angle: 360, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1 } } });
  s = cut(s, { ...vals({ depth: "5", place: "single" }), at: [20, 0, 20] }, face(s, 20));
  const top = Object.values(scene(s).parts).filter((p) => p.kind === "corner" && p.at[2] > 19 && r.lines.some((l) => { const q = scene(s).parts[l]; return q?.kind === "line" && (q.a === p.ref || q.b === p.ref); })) as unknown as { ref: string; at: number[] }[];
  s = run(s, { type: "batch", commands: top.map((p) => ({ type: "movePart" as const, ref: p.ref as never, to: [p.at[0]!, p.at[1]!, 30] as [number, number, number] })) }, { watchAll: true });
  assert.deepEqual(mouths(s), [30]);

  const b = block(20);
  const body = bodies(b.s)[0]!;
  const lid = Object.values(scene(b.s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.stable === `x_${b.ex}:end`)!.ref;
  const op = startOp(scene(b.s), [lid] as never, "hollow");
  assert.ok(op.ok && body);
  let h = runOp(b.s, { ...(op as { op: Op }).op, value: 4 })!.session;
  const wall = scene(h).steps.at(-1)!.id;
  h = cut(h, vals({ depth: "2", place: "single" }), face(h, 4));
  h = run(h, { type: "setStepParams", id: wall, params: { thickness: 6 } }, { watchAll: true });
  assert.deepEqual(mouths(h), [6]);
  assert.ok(!SEATED.test(h.message ?? ""), h.message ?? "");
});
test("in_3323: a screw put into a hole with Screw in goes with the hole", () => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), worldRef("XY"), [20, 20, 0], [120, 80, 0], [1, 0, 0], [0, 1, 0]); // (clear of the origin, where Add part puts the screw)
  s = run(s, r.command);
  const b = { ex: nextId(scene(s), "s") };
  s = run(s, { type: "addStep", step: { id: b.ex, type: "extrude", parts: r.lines, params: { depth: 8 } } });
  s = cut(s, vals({ kind: "counterbore", place: "single" }), face(s, 8));
  const made = addPart({ ...s, click: { ...s.click, selection: [] } }, { family: "socketHead", size: "M4", length: "12" } as never);
  assert.ok(made.ok, made.ok ? "" : made.error);
  s = (made as { value: Session }).value;
  const screw = bodies(s).find((q) => screwOfBody(scene(s), q.ref as never))!.ref;
  const wall = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && holeOfFace(scene(s), p.ref))!.ref;
  const c = screwInCommand(scene(s), [screw as never, wall]);
  assert.ok(!("why" in c));
  s = run(s, (c as { command: Parameters<typeof run>[1] }).command);
  const high = () => Math.round((scene(s).parts[screw as never] as unknown as { bbox: { max: number[] } }).bbox.max[2]! * 100) / 100;
  const was = high();
  s = deepen(s, b.ex, 18);
  assert.equal(high(), was + 10);
  s = deepen(s, b.ex, 6);
  assert.equal(high(), was - 2);
});
/** two plates 8 high side by side, a counterbore in each (the first with its screw put in by the Cut, when `inserted`) */
function twoPlates(inserted: boolean): { s: Session; ex: string[] } {
  let s = createSession(kernel);
  const ex = [20, 120].map((x) => {
    const r = drawSquaredRectangle(scene(s), worldRef("XY"), [x, 20, 0], [x + 60, 80, 0], [1, 0, 0], [0, 1, 0]);
    s = run(s, r.command);
    const id = nextId(scene(s), "s");
    s = run(s, { type: "addStep", step: { id, type: "extrude", parts: r.lines, params: { depth: 8 } } });
    return id;
  });
  const top = (id: string) => Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.stable === `x_${id}:end`)!.ref;
  s = cut(s, vals({ kind: "counterbore", place: "single", ...(inserted ? { insert: "screw" } : {}) }), top(ex[0]!));
  s = cut(s, vals({ kind: "counterbore", place: "single" }), top(ex[1]!));
  return { s, ex };
}
type Box = { ref: string; id: string; volume: number; bbox: { min: number[]; max: number[] } };
const screwBody = (s: Session): Box => (bodies(s) as Box[]).find((q) => screwOfBody(scene(s), q.ref as never))!;
/** where the screw is: its lowest X and Z, and its volume (a head socket left behind would change it) */
const where = (s: Session): number[] => { const q = screwBody(s); return [q.bbox.min[0]!, q.bbox.min[2]!, q.volume].map((x) => Math.round(x * 10) / 10); };
/** Screw in: the screw into the hole nearest `x` */
function screwIn(s: Session, x: number): Session {
  const screw = screwBody(s).ref;
  const wall = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && Math.abs((holeOfFace(scene(s), p.ref)?.at[0] ?? Infinity) - x) < 1)!.ref;
  const c = screwInCommand(scene(s), [screw as never, wall]);
  assert.ok(!("why" in c), "why" in c ? c.why : "");
  return run(s, (c as { command: Parameters<typeof run>[1] }).command);
}
const slide = (s: Session, id: string, value: number): Session => {
  const body = (bodies(s) as Box[]).find((q) => q.id === id)!;
  return run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "move", parts: [body.ref as never], params: { axis: 0, value, body: id, follow: 1 } } });
};
test("in_3323: a screw screwed into a second hole, or taken out, is not moved by the hole it left", () => {
  for (const inserted of [true, false]) {
    const t = twoPlates(inserted);
    let s = t.s;
    if (!inserted) { // (a screw from Add part, first put into the first hole)
      s = (addPart({ ...s, click: { ...s.click, selection: [] } }, { family: "socketHead", size: "M4", length: "4" } as never) as { value: Session }).value;
      s = screwIn(s, 50);
    }
    const inA = where(s);
    s = screwIn(s, 150);
    const inB = where(s);
    assert.equal(inB[0], inA[0]! + 100);
    s = deepen(s, t.ex[0]!, 18);
    assert.deepEqual(where(s), inB);
    s = deepen(s, t.ex[1]!, 28); // (the hole it is in goes 20 up: so does the screw, once)
    assert.deepEqual(where(s), [inB[0], inB[1]! + 20, inB[2]]);
    s = slide(s, screwBody(s).id, 200);
    const out = where(s);
    s = deepen(s, t.ex[1]!, 8);
    assert.deepEqual(where(s), out);
  }
});
test("in_3323: a screw and the plate taken somewhere together still go with the hole", () => {
  const t = twoPlates(true);
  const screw = screwBody(t.s).id;
  const plate = `x_${t.ex[0]}`;
  let s = slide(slide(t.s, plate, 300), screw, 300);
  const was = where(s);
  s = deepen(s, t.ex[0]!, 18);
  assert.deepEqual(where(s), [was[0], was[1]! + 10, was[2]]);
});

/** the push / pull tool on a face, as the page uses it: after a Cut it makes a step of its own */
function pull(s: Session, ref: string, value: number): Session {
  const op = startOp(scene(s), [ref] as never, "pushpull");
  assert.ok(op.ok);
  return runOp(s, { ...(op as { op: Op }).op, value })!.session;
}
const faces = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "plane" && p.origin === "body") as unknown as { ref: string; stable?: string; curved?: { radius: number }; rounded?: string; radius?: number }[];
const named = (s: Session, stable: string) => faces(s).find((f) => f.stable === stable)!.ref;
const holeAt = (s: Session) => holeOfStep(scene(s).steps.find((x) => holeOfStep(x))!)!.at.map((v) => Math.round(v * 100) / 100);

for (const [name, v] of [
  ["a blind hole", vals({ depth: "6", place: "single" })],
  ["a hole right through", vals({ place: "single" })],
  ["a countersunk hole", vals({ kind: "countersunk", place: "single" })],
  ["a nut pocket", vals({ kind: "nutPocket", depth: "8", place: "single" })],
] as const) {
  test(`in_3341: ${name} follows a push / pull made after the Cut, and the History keeps its order`, () => {
    const b = block(20);
    const cutOnly = cut(b.s, v, face(b.s, 20));
    for (const by of [5, -5]) {
      let s = pull(cutOnly, face(cutOnly, 20), by);
      const step = scene(s).steps.at(-1)!;
      assert.equal(step.type, "pushPull");
      assert.deepEqual(mouths(s), [20 + by]);
      near(volumes(s)[0]!, fresh(20 + by, v));
      assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
      s = run(s, { type: "setStepParams", id: step.id, params: { depth: by + 3 } }, { watchAll: true });
      assert.deepEqual(mouths(s), [23 + by]);
      near(volumes(s)[0]!, fresh(23 + by, v));
      const opened = openSession(kernel, saveText(s));
      assert.ok(opened.ok);
      assert.deepEqual(mouths(opened.value), [23 + by]);
      // moved before the Cut in the History, the hole is still on the face as pulled
      const first = scene(s).steps.find((x) => holeOfStep(x))!.id;
      const before = run(s, { type: "moveSteps", ids: [step.id], before: first }, { watchAll: true });
      assert.deepEqual(mouths(before), [23 + by]);
      s = run(s, { type: "removeStep", id: step.id }, { watchAll: true });
      assert.deepEqual(mouths(s), [20]);
      near(volumes(s)[0]!, fresh(20, v));
    }
  });
}
test("in_3341: the screw and washer follow a pull of their face, the far nut a pull of the other", () => {
  const b = block(20);
  let s = cut(b.s, vals({ washer: "yes", insert: "screw", far: "nut", place: "single" }), face(b.s, 20));
  const z = (x: Session) => (bodies(x) as { bbox?: { min: number[]; max: number[] } }[]).slice(1).map((q) => [q.bbox!.min[2]!, q.bbox!.max[2]!].map((v) => Math.round(v * 10) / 10));
  const was = z(s);
  s = pull(s, face(s, 20), 5);
  const moved = (by: number[]) => was.map((q, i) => q.map((v) => Math.round((v + by[i]!) * 10) / 10));
  assert.deepEqual(z(s), moved([5, 5, 0]));
  s = pull(s, named(s, `x_${b.ex}:start`), 4);
  assert.deepEqual(z(s), moved([5, 5, -4]));
});
test("in_3341: a screw taken out and put back by hand where the hole went is not moved a second time", () => {
  const b = block(20);
  let s = cut(b.s, vals({ insert: "screw", place: "single" }), face(b.s, 20));
  const move = (x: Session, axis: number, value: number) => run(x, { type: "addStep", step: { id: nextId(scene(x), "s"), type: "move", parts: [screwBody(x).ref as never], params: { axis, value, body: screwBody(x).id, follow: 1 } } });
  const start = where(s);
  s = move(s, 0, 200);
  s = deepen(s, b.ex, 30);
  s = move(move(s, 0, -200), 2, 10);
  assert.deepEqual(where(s).slice(0, 2), [start[0], start[1]! + 10]);
  s = deepen(s, b.ex, 40);
  assert.deepEqual(where(s).slice(0, 2), [start[0], start[1]! + 20]);
});
test("in_3341: a hole on the end of a part turn goes round with the angle", () => {
  const ring = (angle: number) => {
    let s = createSession(kernel);
    const r = drawSquaredRectangle(scene(s), worldRef("XZ"), [10, 0, 0], [40, 0, 20], [1, 0, 0], [0, 0, 1]);
    s = run(s, r.command);
    return run(s, { type: "addStep", step: { id: "s_800", type: "revolve", parts: r.lines, params: { angle, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1 } } });
  };
  const made = (angle: number) => { const s = ring(angle); return cut(s, vals({ depth: "5", place: "single" }), named(s, "x_s_800:end")); };
  let s = made(90);
  for (const angle of [150, 60]) {
    s = run(s, { type: "setStepParams", id: "s_800", params: { angle } }, { watchAll: true });
    assert.deepEqual(holeAt(s), holeAt(made(angle)));
    near(volumes(s)[0]!, volumes(made(angle))[0]!);
    assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
  }
});
test("in_3341: a hole on the end of a loft follows its section when that is tilted", () => {
  let s = createSession(kernel);
  const a = drawSquaredRectangle(scene(s), worldRef("XY"), [0, 0, 0], [40, 40, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, a.command);
  s = run(s, { type: "addPart", part: { ref: "d/top.pl" as never, kind: "plane", origin: "drawn", plane: null, movable: false, at: [0, 0, 30], u: [1, 0, 0], v: [0, 1, 0] } as never });
  const top = drawSquaredRectangle(scene(s), "d/top.pl" as never, [5, 5, 30], [35, 35, 30], [1, 0, 0], [0, 1, 0]);
  s = run(s, top.command);
  const op = startOp(scene(s), [a.lines[0], top.lines[0]] as never, "loft");
  assert.ok(op.ok);
  s = runOp(s, (op as { op: Op }).op)!.session;
  const loft = scene(s).steps.at(-1)!;
  s = cut(s, vals({ depth: "5", place: "single" }), named(s, `x_${loft.id}:end`));
  s = run(s, { type: "transformFigure", parts: String(loft.params.also).split(",") as never, plane: "d/top.pl" as never, newPlane: "d/tilted.pl" as never, turns: [{ axis: 1, angle: 10 }], pivot: [0, 0, 30], translate: [0, 0, 0] }, { watchAll: true });
  const [c, n] = [Math.cos(Math.PI / 18), Math.sin(Math.PI / 18)];
  assert.deepEqual(holeAt(s), [20 * c, 20, 30 - 20 * n].map((v) => Math.round(v * 100) / 100));
});
test("in_3341: a hole on a fillet follows its radius and the body's depth, and a chamfer in its place is said", () => {
  const b = block(20);
  const corners = (x: Session, ref: string) => (scene(x).parts[ref as never] as unknown as { at: number[] }).at;
  const edge = (Object.values(scene(b.s).parts).filter((p) => p.kind === "line" && p.origin === "body") as unknown as { ref: string; a: string; b: string }[]).find((e) => [e.a, e.b].every((c) => corners(b.s, c)[1] === 0 && corners(b.s, c)[2] === 20))!;
  const rounded = (value: number) => run(b.s, { type: "addStep", step: { id: "s_900", type: "edgeMod", parts: [edge.ref as never], params: { mode: "fillet", value } } });
  const holed = (value: number) => { const s = rounded(value); return cut(s, vals({ depth: "4", place: "single" }), faces(s).find((f) => f.rounded)!.ref); };
  let s = holed(10);
  s = run(s, { type: "setStepParams", id: "s_900", params: { value: 14 } }, { watchAll: true });
  assert.deepEqual(holeAt(s), holeAt(holed(14)));
  near(volumes(s)[0]!, volumes(holed(14))[0]!);
  const at = holeAt(s);
  s = deepen(s, b.ex, 30);
  assert.deepEqual(holeAt(s), [at[0], at[1], at[2]! + 10]);
  s = run(s, { type: "setStepParams", id: "s_900", params: { mode: "chamfer" } }, { watchAll: true });
  assert.match(s.message ?? "", SEATED);
});
test("in_3341: a hole in a round wall away from the origin follows a pull of that wall", () => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), worldRef("XZ"), [10, 0, 0], [40, 0, 20], [1, 0, 0], [0, 0, 1]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: "s_800", type: "revolve", parts: r.lines, params: { angle: 360, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1 } } });
  s = run(s, { type: "addStep", step: { id: "s_801", type: "move", parts: [bodies(s)[0]!.ref as never], params: { axis: 0, value: 70, follow: 1 } } });
  const outer = (x: Session) => faces(x).find((f) => (f.curved?.radius ?? f.radius) === 40)!.ref;
  s = cut(s, vals({ depth: "5", place: "single" }), outer(s));
  const was = holeAt(s);
  s = pull(s, outer(s), 3);
  assert.equal(scene(s).steps.at(-1)!.type, "pushPull");
  near(Math.hypot(holeAt(s)[0]! - 70, holeAt(s)[1]!), 43);
  assert.equal(holeAt(s)[2], was[2]);
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
});
test("in_3341: a hole on a mirrored copy follows a deeper body and a pull of the copy's face", () => {
  const b = block(20);
  let s = run(b.s, { type: "addStep", step: { id: "s_900", type: "pattern", parts: [bodies(b.s)[0]!.ref as never], params: { mode: "mirror", px: 130, py: 0, pz: 0, nx: 1, ny: 0, nz: 0 } } });
  const top = `x_s_900:x_${b.ex}:end@1`;
  s = cut(s, vals({ depth: "6", place: "single" }), named(s, top));
  s = deepen(s, b.ex, 30);
  assert.deepEqual(mouths(s), [30]);
  s = pull(s, named(s, top), 5);
  assert.deepEqual(mouths(s), [35]);
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
});
test("in_3341: with another step between the Cut and the pull the hole stays, and it is said", () => {
  const b = block(20);
  let s = cut(b.s, vals({ depth: "6", place: "single" }), face(b.s, 20));
  const r = drawSquaredRectangle(scene(s), worldRef("XY"), [200, 0, 0], [260, 40, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 8 } } });
  s = pull(s, named(s, `x_${b.ex}:end`), 5);
  assert.deepEqual(mouths(s), [20]);
  assert.match(s.message ?? "", /runs up through the new material/);
});
test("in_3341: a hole cut on the end of a push / pull follows a deeper body", () => {
  const b = block(20);
  let s = cut(b.s, vals({ depth: "6", place: "single" }), face(b.s, 0, -1));
  s = pull(s, face(s, 20), 5);
  s = cut(s, vals({ depth: "6", place: "single" }), face(s, 25));
  s = deepen(s, b.ex, 30);
  assert.deepEqual(mouths(s), [0, 35]);
  assert.ok(!SEATED.test(s.message ?? ""), s.message ?? "");
  const opened = openSession(kernel, saveText(s));
  assert.ok(opened.ok);
  assert.deepEqual(mouths(deepen(opened.value, b.ex, 20)), [0, 25]);
  s = pull(s, face(s, 35), 5);
  assert.deepEqual(mouths(s), [0, 40]);
});
test("in_3341: a screw moved away by hand does not stop a later pull taking its hole", () => {
  const b = block(20);
  let s = cut(b.s, vals({ insert: "screw", place: "single" }), face(b.s, 20));
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "move", parts: [screwBody(s).ref as never], params: { axis: 0, value: 200, body: screwBody(s).id, follow: 1 } } });
  const was = where(s);
  s = pull(s, face(s, 20), 5);
  assert.deepEqual(mouths(s), [25]);
  assert.deepEqual(where(s), was);
});
