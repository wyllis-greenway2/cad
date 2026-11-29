// Moving bodies, the orb's ball, the one rule for a click and a drag, the document and its history, box select: the rows of docs/rebuild/sketching_requirements.md that need no page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cam, near, W, H } from "./helpers.ts";
import { initKernel } from "../src/engine/kernel/kernel.ts";
import * as K from "../src/engine/kernel/kernel.ts";
import { Engine } from "../src/engine/engine.ts";
import { Body } from "../src/engine/kernel/lineage.ts";
import type { Step } from "../src/engine/steps/steps.ts";
import type { StepSnap, Reply, Request } from "../src/engine/host/protocol.ts";
import type { Transport } from "../src/engine/host/host.ts";
import { canonical } from "../src/engine/steps/params.ts";
import { solveDefinition } from "../src/engine/sketch/definition.ts";
import type { SketchParams } from "../src/engine/sketch/sketchstep.ts";
import { Undo } from "../src/interaction/undo.ts";
import { editNumber, rowsOf } from "../src/interaction/steplist.ts";
import { DocError, fromFile, toFile } from "../src/interaction/files.ts";
import { moreItems } from "../src/interaction/moremenu.ts";
import { extrudeSteps, regionAt } from "../src/interaction/extrude.ts";
import { addCircle, addRect, constrain, emptySketch, keep, refOf, type Sol } from "../src/interaction/drawing.ts";
import { moveSteps, baseFrame } from "../src/interaction/bodymove.ts";
import { dragged, repeats } from "../src/interaction/gesture.ts";
import { attach, type Intents } from "../src/view/input.ts";
import { worldFrame, type Frame } from "../src/view/planes.ts";
import { createBodyMove, type BodyMoveHost } from "../src/controllers/bodymovecontrol.ts";
import { createOrbControl, type OrbHost } from "../src/controllers/orbcontrol.ts";
import { centreOf, newPose } from "../src/controllers/mover.ts";
import { createKeys, type KeyParts } from "../src/app/keys.ts";
import { createStudio } from "../src/app/studio.ts";
import type { BodyMesh } from "../src/app/studio.ts";
import { settings } from "../src/settings.ts";
import type { V3 } from "../src/geometry/vec.ts";

await initKernel();

// ---- what the tests share ----
const sol = (p: SketchParams): Sol => {
  const s = solveDefinition(p);
  return { points: s.points, radii: s.radii };
};
const grow = (p: SketchParams, f: (p: SketchParams, s: Sol) => SketchParams | null): SketchParams => {
  const n = f(p, sol(p));
  assert.ok(n, "nothing was drawn");
  const k = keep(n);
  assert.ok(k.ok, k.ok ? "" : k.why);
  return k.params;
};
const at = (p: SketchParams, s: Sol, x: number, y: number) => refOf(p, s, [x, y], 0.5);
const rect = (): SketchParams => grow(emptySketch(), (q, s) => addRect(q, s, at(q, s, 0, 0), at(q, s, 40, 25)));
const build = (steps: readonly Step[]) => {
  const e = new Engine([...steps]);
  e.build();
  return e;
};
const vol = (e: Engine, id: string) => K.volume((e.result(id).value as Body).solid);
const boxOf = (e: Engine, id: string) => {
  const f = (e.result(id).value as Body).faces.map((x) => K.facts(x.h));
  return { lo: [0, 1, 2].map((k) => Math.min(...f.map((q) => q.lo[k]!))), hi: [0, 1, 2].map((k) => Math.max(...f.map((q) => q.hi[k]!))) };
};
/** the 40 x 25 rectangle with a dimension on its bottom side, extruded 10: the recipe s1, e1 */
function dimensioned() {
  const p = rect(),
    d = constrain(p, sol(p), ["L1"], "dimension");
  assert.ok(d.ok);
  const steps = extrudeSteps([], null, d.params, worldFrame(2), [20, 12], 10);
  return { steps, key: `c:${d.added}` };
}

// ---------------------------------------------------------------- K15 a closed part of a drawing is picked by a click inside it
test("[K15] a click inside a closed part picks that region: a rectangle with a circle drawn in it is the rectangle with a hole, and a click in the circle picks the circle", () => {
  const def = grow(rect(), (q, s) => addCircle(q, s, at(q, s, 20, 12), [25, 12]));
  const ring = regionAt(def, [5, 5]);
  assert.ok(ring, "a click in the rectangle outside the circle picks a region");
  assert.equal(ring.loops.length, 2, "the outline and one hole");
  assert.ok(Math.abs(Math.abs(ring.area) - (1000 - Math.PI * 25)) < 2, `the rectangle less the circle: ${ring.area}`);
  const disc = regionAt(def, [20, 12]);
  assert.ok(disc, "a click in the circle picks a region");
  assert.equal(disc.loops.length, 1, "the circle alone, with no hole");
  assert.ok(Math.abs(Math.abs(disc.area) - Math.PI * 25) < 2, `the circle: ${disc.area}`);
  assert.equal(regionAt(def, [100, 100]), null, "a click outside every figure picks none");
});

// ---------------------------------------------------------------- K18 undo and redo
test("[K18] undo goes back one change at a time and says what it would undo; redo goes forward; a change after an undo drops the redo", () => {
  const u = new Undo<number>(0);
  assert.equal(u.canUndo || u.canRedo, false);
  u.do(1, "Rectangle");
  u.do(2, "Extrude");
  u.do(3, "Round");
  assert.deepEqual(u.next, { undo: "Round", redo: null }, "it says what it would undo");
  assert.equal(u.undo(), 2);
  assert.deepEqual(u.next, { undo: "Extrude", redo: "Round" }, "and what it would redo");
  assert.equal(u.undo(), 1);
  assert.equal(u.redo(), 2);
  u.do(9, "Move");
  assert.equal(u.canRedo, false, "a change after an undo drops the redo");
  assert.equal(u.state, 9);
  assert.equal(u.undo(), 2);
});

test("[K18] a number typed again and again into one bubble or pill is one change, and an undo ends the merging", () => {
  const u = new Undo<number>(0);
  u.do(1, "Number", "pill");
  u.do(2, "Number", "pill");
  u.do(3, "Number", "pill");
  assert.equal(u.undo(), 0, "three typings, one change");
  assert.equal(u.canUndo, false);
  const v = new Undo<number>(0);
  v.do(1, "Number", "pill");
  v.undo();
  v.redo();
  v.do(2, "Number", "pill");
  assert.equal(v.undo(), 1, "after an undo the next typing is a change of its own");
});

// ---------------------------------------------------------------- K19 the step list
test("[K19] the step list shows each step in order with its status and its numbers: an extrude's distance, a sketch step's dimension", () => {
  const { steps, key } = dimensioned();
  const e = build(steps),
    snap = steps.map((s) => ({ id: s.id, status: e.result(s.id).status })) as unknown as StepSnap[];
  const rows = rowsOf(steps, snap);
  assert.deepEqual(rows.map((r) => r.id), ["s1", "e1"]);
  assert.deepEqual(rows.map((r) => r.status), ["ok", "ok"]);
  assert.ok(rows[0]!.numbers.some((n) => n.key === key && n.value === 40 && n.unit === "mm"), "the sketch's dimension");
  assert.equal(rows[1]!.numbers[0]!.key, "d");
  assert.equal(rows[1]!.numbers[0]!.value, 10);
});

test("[K19] a new number is a new recipe the engine makes again; a step that then cannot be made is flagged with the reason, and the old recipe is untouched", () => {
  const { steps } = dimensioned();
  const bigger = editNumber(steps, "e1", "d", 20);
  assert.ok(bigger);
  assert.ok(Math.abs(vol(build(bigger), "e1") - 20000) < 1e-6, "40 x 25 x 20");
  assert.equal((steps[1]!.params as { d: number }).d, 10, "the recipe it came from is not changed");
  const none = editNumber(steps, "e1", "d", 0)!,
    e = build(none),
    st = e.result("e1").status;
  assert.equal(st.kind, "flagged");
  assert.match((st as { why: string }).why, /distance is nothing/);
  const rows = rowsOf(none, [{ id: "e1", status: st }] as unknown as StepSnap[]);
  assert.equal(rows[1]!.status, "flagged");
  assert.match(rows[1]!.why, /distance is nothing/, "the row says why in the engine's words");
  assert.equal(editNumber(steps, "x9", "d", 1), null, "no such step");
  assert.equal(editNumber(steps, "e1", "nope", 1), null, "no such number");
});

// ---------------------------------------------------------------- K20 first corner held; no length is flagged
test("[K20] the engine's sketch step is solved with its first corner held: a new dimension moves the far end", () => {
  const { steps, key } = dimensioned();
  const wider = editNumber(steps, "s1", key, 60)!,
    e = build(wider);
  assert.equal(e.result("e1").status.kind, "ok");
  assert.ok(Math.abs(vol(e, "e1") - 15000) < 1e-3, "60 x 25 x 10");
  const b = boxOf(e, "e1");
  assert.equal(b.lo[0], 0, "the first corner stayed");
  assert.equal(b.lo[1], 0);
  assert.ok(Math.abs(b.hi[0]! - 60) < 1e-6, "the far end moved");
});

test("[K20] an extrude of no length is flagged in words, and the kernel is not asked", () => {
  const { steps } = dimensioned();
  const e = build(editNumber(steps, "e1", "d", 0)!),
    st = e.result("e1").status;
  assert.equal(st.kind, "flagged");
  assert.match((st as { why: string }).why, /distance is nothing/);
});

// ---------------------------------------------------------------- K23 an extrude from a face
test("[K23] an extrude from a sketch on a face is a sketch step on the face with the body as its input and a combine: out adds a boss, in cuts a pocket", () => {
  const def = rect(),
    face = { step: "e1", role: "end", of: [], pieces: [] } as never,
    base = dimensioned().steps;
  const out = extrudeSteps(base, "e1", def, worldFrame(2), [20, 12], 5, { face, body: "e1" }),
    sketch = out[0]!;
  assert.equal(sketch.kind, "sketch");
  assert.deepEqual(sketch.inputs, ["e1"], "the body is the sketch step's input");
  assert.deepEqual((sketch.params as { face: unknown }).face, face, "the sketch is on the face");
  assert.deepEqual(out.map((s) => s.kind), ["sketch", "extrude", "combine"]);
  assert.equal(out[2]!.params.mode, "add", "out adds a boss");
  assert.deepEqual(out[2]!.inputs, ["e1", out[1]!.id], "joined to the model as it is");
  const pocket = extrudeSteps(base, "e1", def, worldFrame(2), [20, 12], -3, { face, body: "e1" });
  assert.equal(pocket[2]!.params.mode, "cut", "in cuts a pocket");
});

// ---------------------------------------------------------------- K26 the "..." menu
test("[K26] the '...' list has New, Open, Save, Export STL and Export STEP; what cannot be made is dimmed with its reason", () => {
  const empty = moreItems({ hasModel: false, hasBody: false, history: false }),
    ids = (xs: { id: string }[]) => xs.map((i) => i.id);
  for (const id of ["new", "open", "save", "export:stl", "export:step"]) assert.ok(ids(empty).includes(id), id);
  assert.deepEqual(empty.filter((i) => i.enabled).map((i) => i.id), ["open"], "nothing made yet: only Open");
  for (const i of empty.filter((x) => !x.enabled)) assert.ok(i.why && i.why.length > 5, `${i.id} says why`);
  const sketched = moreItems({ hasModel: true, hasBody: false, history: false });
  assert.ok(sketched.find((i) => i.id === "save")!.enabled && sketched.find((i) => i.id === "new")!.enabled);
  assert.equal(sketched.find((i) => i.id === "export:stl")!.enabled, false, "no body yet: no export");
  assert.match(sketched.find((i) => i.id === "export:step")!.why!, /no body/);
  assert.ok(moreItems({ hasModel: true, hasBody: true, history: false }).every((i) => i.enabled));
});

// ---------------------------------------------------------------- K27 the file
test("[K27] Save is the document's canonical text with the drawings on the planes and the planes on faces; the same model is the same text", () => {
  const { steps } = dimensioned();
  const model = {
    steps,
    drawings: { "world:2": rect() },
    faces: { "face:x": { frame: { origin: [1, 2, 3], normal: [0, 0, 1], u: [1, 0, 0] }, source: { face: { step: "e1", role: "end", of: [], pieces: [] }, body: "e1" } } },
  };
  const text = toFile(model as never);
  assert.ok(text.startsWith('{"format":"cad-document"'));
  assert.ok(text.includes('"drawings":') && text.includes('"faces":') && text.includes('"steps":'));
  assert.equal(toFile(model as never), text);
  const back = fromFile(text).model;
  assert.equal(canonical(back.steps), canonical(steps));
  assert.equal(canonical(back.drawings), canonical(model.drawings));
  assert.equal(canonical(back.faces), canonical(model.faces));
});

test("[K27] Open reads it back: the same recipe makes the same body", () => {
  const { steps } = dimensioned(),
    back = fromFile(toFile({ steps, drawings: {}, faces: {} })).model.steps;
  const a = build(steps),
    b = build(back);
  assert.equal(a.result("e1").status.kind, "ok");
  assert.equal(a.result("e1").fingerprint, b.result("e1").fingerprint);
});

test("[K27] a file that is not one, or is newer than the program, is said in words", () => {
  const { steps } = dimensioned(),
    text = toFile({ steps, drawings: {}, faces: {} });
  const bad = (t: string) => {
    try {
      fromFile(t);
      return "";
    } catch (x) {
      assert.ok(x instanceof DocError, `not a DocError: ${String(x)}`);
      return x.message;
    }
  };
  assert.match(bad("hello"), /not a document/);
  assert.match(bad('{"a":1}'), /not ours|not a document/);
  assert.match(bad(text.replace('"version":1', '"version":99')), /newer/);
});

// ---------------------------------------------------------------- K39 K56 K78 a body moved
const tri = (x: number): number[] => [x, 0, 0, x + 4, 0, 0, x, 4, 0];
/** a mesh of two bodies, `A` (key b1) near x = 0 and `B` (key b2) near x = 10, one triangle face each */
const twoBodies = (names: { key: string; id: string }[] = [{ key: "b1", id: "A" }, { key: "b2", id: "B" }]): BodyMesh =>
  ({
    id: "e1",
    positions: new Float32Array([...tri(0), ...tri(10)]),
    indices: new Uint32Array([0, 1, 2, 3, 4, 5]),
    faces: [
      { id: "f1", start: 0, count: 3, body: "b1" },
      { id: "f2", start: 3, count: 3, body: "b2" },
    ],
    bodies: names,
  }) as unknown as BodyMesh;
function bodyRig(meshes: BodyMesh[], busy = false) {
  const log = { changed: [] as Step[][], said: [] as string[], busy };
  const recipe: Step[] = [{ id: "e1", kind: "extrude", params: { d: 1 }, inputs: [] }];
  const host: BodyMoveHost = {
    meshes: () => meshes,
    recipe: () => recipe,
    busy: () => log.busy,
    change: (s) => log.changed.push(s),
    say: (t) => log.said.push(t),
    forget: () => {},
  };
  return { mv: createBodyMove(host), log, recipe };
}
const shifted = (f: Frame, by: V3): Frame => ({ ...f, origin: [f.origin[0] + by[0], f.origin[1] + by[1], f.origin[2] + by[2]] });

test("[K39] a body carried is one change when let go: one move step for the whole carry, however many frames it was taken through", () => {
  const { mv, log } = bodyRig([twoBodies()]);
  assert.ok(mv.start("e1", []));
  const t0 = mv.target()!.frame;
  for (const x of [1, 3, 7, 12]) mv.set(shifted(t0, [x, 2, 0])); // (the drag, picture by picture)
  assert.equal(log.changed.length, 0, "nothing is made while it is carried");
  mv.commit();
  assert.equal(log.changed.length, 1, "one change when it is let go");
  const added = log.changed[0]!.slice(1);
  assert.deepEqual(added.map((s) => s.kind), ["move"]);
  assert.deepEqual(added[0]!.params.by, [12, 2, 0], "by where it was taken to");
  assert.equal(mv.on(), false);
});

test("[K56] bodies picked whole are moved together: all of the answer is `all`, some are each by name, a single body has no name", () => {
  const all = bodyRig([twoBodies()]);
  all.mv.start("e1", []);
  all.mv.set(shifted(all.mv.target()!.frame, [5, 0, 0]));
  all.mv.commit();
  const m = all.log.changed[0]!.slice(1);
  assert.equal(m.length, 1);
  assert.equal(m[0]!.params.body, "all", "one step for all the bodies of the answer");
  const some = bodyRig([twoBodies([{ key: "b1", id: "A" }, { key: "b2", id: "B" }, { key: "b3", id: "C" }])]);
  some.mv.start("e1", ["b1", "b2"]);
  some.mv.set(shifted(some.mv.target()!.frame, [5, 0, 0]));
  some.mv.commit();
  const s = some.log.changed[0]!.slice(1);
  assert.deepEqual(s.map((x) => x.params.body), ["A", "B"], "some: each by its name");
  assert.deepEqual(s[1]!.inputs, [s[0]!.id], "the second takes what the first made");
  assert.deepEqual(s[0]!.inputs, ["e1"]);
  const one = bodyRig([twoBodies([{ key: "b1", id: "A" }])]);
  one.mv.start("e1", []);
  one.mv.set(shifted(one.mv.target()!.frame, [5, 0, 0]));
  one.mv.commit();
  assert.equal("body" in one.log.changed[0]![1]!.params, false, "one body: a step that names it is not needed");
  // the steps of a move by name, from the recipe alone
  const steps = moveSteps([], "e1", baseFrame([0, 0, 0]), shifted(baseFrame([0, 0, 0]), [1, 0, 0]), ["A", "B"] as never);
  assert.deepEqual(steps.map((x) => x.kind), ["move", "move"]);
});

test("[K56] the orb of bodies picked whole stands in the middle of their box together", () => {
  const { mv } = bodyRig([twoBodies()]);
  mv.start("e1", []);
  const o = mv.target()!.frame.origin;
  near(o[0], 7, 1e-6, "x: between 0 and 14");
  near(o[1], 2, 1e-6, "y");
  const b = bodyRig([twoBodies()]);
  b.mv.start("e1", ["b2"]);
  near(b.mv.target()!.frame.origin[0], 12, 1e-6, "one of them: its own middle");
});

test("[K78] while the last change is still being made a move does not begin, and says so; once it is made it begins", () => {
  const { mv, log } = bodyRig([twoBodies()], true);
  assert.equal(mv.start("e1", []), false);
  assert.equal(mv.on(), false);
  assert.deepEqual(log.said, ["Still making the last change: a moment"]);
  log.busy = false;
  assert.equal(mv.start("e1", []), true);
});

/** a worker that answers the first recipe and refuses the second */
function fakeWorker(): Transport {
  let cb: (r: Reply) => void = () => {};
  let n = 0;
  return {
    post(m: Request) {
      n++;
      const snapshot = { steps: [], current: null, computes: 0, ms: 0, rssMb: 0 };
      queueMicrotask(() => cb(n === 1 ? { type: "done", id: (m as { id: number }).id, snapshot } : { type: "error", id: (m as { id: number }).id, message: "no way" }));
    },
    onMessage: (f) => void (cb = f),
    onExit: () => {},
    terminate: () => {},
  };
}
test("[K78] a recipe the engine refuses goes back to the recipe the picture is of: a step that cannot be made is not kept", async () => {
  const studio = createStudio(() => fakeWorker());
  const good: Step[] = [{ id: "s1", kind: "sketchPolygon", params: { points: [[0, 0], [1, 0], [1, 1]] }, inputs: [] }];
  studio.change(good);
  await studio.settled();
  assert.deepEqual(studio.state().steps, good);
  const worse: Step[] = [...good, { id: "e1", kind: "extrude", params: { d: 1 }, inputs: ["s1"] }];
  studio.change(worse);
  assert.equal(studio.state().steps.length, 2, "while it is made the recipe is the new one");
  assert.equal(studio.state().busy, true);
  await studio.settled();
  assert.deepEqual(studio.state().steps, good, "refused: back to the recipe the picture is of");
  assert.match(studio.state().problem, /refused|could not/);
  assert.equal(studio.state().busy, false);
});

// ---------------------------------------------------------------- K60 K63 K39 the one rule for a click and a drag, through the page's own input
const g = globalThis as unknown as Record<string, unknown>;
g.addEventListener = () => {}; // (the keyboard's and the window's listeners: not needed here)
g.removeEventListener = () => {};
type H = (e: Record<string, unknown>) => void;
function input(answers: Partial<Record<"grab" | "carries", boolean>> = {}) {
  const calls: [string, number[]][] = [],
    handlers = new Map<string, H>();
  const out = new Proxy({} as Record<string, unknown>, {
    get: (_, name: string) => (...a: unknown[]) => {
      calls.push([name, a.filter((x): x is number => typeof x === "number")]);
      return name === "grab" ? (answers.grab ?? false) : name === "carries" ? (answers.carries ?? false) : undefined;
    },
  }) as unknown as Intents;
  const el = {
    addEventListener: (t: string, f: H) => void handlers.set(t, f),
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture: () => {},
  };
  attach(el as unknown as HTMLElement, out, () => false);
  const fire = (type: string, o: Record<string, unknown>) =>
    handlers.get(type)!({ type, pointerId: 1, pointerType: "mouse", button: 0, buttons: 0, clientX: 0, clientY: 0, timeStamp: 0, shiftKey: false, altKey: false, movementX: 0, movementY: 0, preventDefault() {}, ...o });
  const names = () => calls.map((c) => c[0]),
    gestures = () => names().filter((n) => n !== "hover" && n !== "grab" && n !== "carries"),
    last = (n: string) => calls.filter((c) => c[0] === n).at(-1)?.[1];
  return { calls, fire, names, gestures, last };
}
const { dragPx, touchDragPx } = settings.input;

test("[K63] one rule: a press that moves less than dragPx is a click, a touch less than touchDragPx; further it is a drag", () => {
  assert.equal(dragged(dragPx - 0.5, 0), false);
  assert.equal(dragged(0, dragPx), true);
  assert.equal(dragged(touchDragPx - 0.5, 0, true), false);
  assert.equal(dragged(touchDragPx, 0, true), true);
  assert.equal(dragged(3, 4) === dragged(0, 5), true, "the distance counts, not each axis");
});

test("[K63] two clicks soon and near are a double click", () => {
  const { multiClickMs: ms, multiClickPx: px } = settings.input;
  assert.equal(repeats(ms - 1, 0, 0), true);
  assert.equal(repeats(ms, 0, 0), false, "too late");
  assert.equal(repeats(10, px, 0), false, "too far");
  assert.equal(repeats(10, px - 0.5, 0), true);
});

test("[K63] the view, a body carried and a handle use the same rule: a press that goes less than dragPx is a click", () => {
  // the view
  const v = input();
  v.fire("pointerdown", { buttons: 1, clientX: 50, clientY: 50, timeStamp: 0 });
  v.fire("pointermove", { buttons: 1, clientX: 50 + dragPx - 1, clientY: 50, timeStamp: 20 });
  v.fire("pointerup", { clientX: 50 + dragPx - 1, clientY: 50, timeStamp: 40 });
  assert.deepEqual(v.gestures(), ["click"], "a view press that went less than dragPx");
  // a body carried
  const c = input({ carries: true });
  c.fire("pointerdown", { buttons: 1, clientX: 50, clientY: 50, timeStamp: 0 });
  c.fire("pointermove", { buttons: 1, clientX: 50 + dragPx - 1, clientY: 50, timeStamp: 20 });
  c.fire("pointerup", { clientX: 50 + dragPx - 1, clientY: 50, timeStamp: 40 });
  assert.deepEqual(c.gestures(), ["click"], "a press on a carried body that did not drag is a click");
  const d = input({ carries: true });
  d.fire("pointerdown", { buttons: 1, clientX: 50, clientY: 50, timeStamp: 0 });
  d.fire("pointermove", { buttons: 1, clientX: 50 + dragPx + 5, clientY: 50, timeStamp: 20 });
  d.fire("pointermove", { buttons: 1, clientX: 50 + dragPx + 25, clientY: 50, timeStamp: 40 });
  d.fire("pointerup", { clientX: 50 + dragPx + 25, clientY: 50, timeStamp: 60 });
  const dg = d.gestures();
  assert.equal(dg[0], "carryStart");
  assert.equal(dg.at(-1), "carryEnd");
  assert.ok(dg.slice(1, -1).every((n) => n === "carryMove") && dg.length >= 3, `a carry: ${dg}`);
  assert.equal(dg.includes("click") || dg.includes("dragStart"), false);
  assert.equal(d.last("carryEnd")?.[0], 50 + dragPx + 25);
  // a handle
  const h = input({ grab: true });
  h.fire("pointerdown", { buttons: 1, clientX: 50, clientY: 50, timeStamp: 0 });
  h.fire("pointermove", { buttons: 1, clientX: 80, clientY: 50, timeStamp: 20 });
  h.fire("pointerup", { clientX: 80, clientY: 50, timeStamp: 40 });
  assert.deepEqual(h.names().filter((n) => n !== "hover"), ["grab", "grabMove", "grabEnd"], "a handle has the press, its moves and its release, and the view does not turn");
});

test("[K63] a touch that moves less than touchDragPx is a tap (a click), further it turns the view", () => {
  const tap = input();
  tap.fire("pointerdown", { pointerType: "touch", clientX: 50, clientY: 50, timeStamp: 0 });
  tap.fire("pointermove", { pointerType: "touch", clientX: 50 + touchDragPx - 1, clientY: 50, timeStamp: 20 });
  tap.fire("pointerup", { pointerType: "touch", clientX: 50 + touchDragPx - 1, clientY: 50, timeStamp: 40 });
  assert.deepEqual(tap.names(), ["click"]);
  const turn = input();
  turn.fire("pointerdown", { pointerType: "touch", clientX: 50, clientY: 50, timeStamp: 0 });
  turn.fire("pointermove", { pointerType: "touch", clientX: 50 + touchDragPx + 10, clientY: 50, timeStamp: 20 });
  turn.fire("pointerup", { pointerType: "touch", clientX: 50 + touchDragPx + 10, clientY: 50, timeStamp: 40 });
  assert.ok(turn.names().includes("dragStart") && turn.names().includes("orbit") && !turn.names().includes("click"));
});

test("[K63] a second press soon and near the first is a double click, whatever stands under it", () => {
  const r = input({ grab: true });
  r.fire("pointerdown", { buttons: 1, clientX: 50, clientY: 50, timeStamp: 0 });
  r.fire("pointerup", { clientX: 50, clientY: 50, timeStamp: 40 }); // (a press on a handle that went nowhere: counts as a click)
  r.fire("pointerdown", { buttons: 1, clientX: 50, clientY: 50, timeStamp: 100 });
  r.fire("pointerup", { clientX: 50, clientY: 50, timeStamp: 140 });
  assert.equal(r.names().filter((n) => n === "grab").length, 1, "the second press is not asked for a handle");
  assert.deepEqual(r.last("click"), [50, 50, 2], "it is a click with a count of two");
});

test("[K60] both mouse buttons down and dragged draw a box and do not turn the view", () => {
  const r = input();
  r.fire("pointerdown", { button: 0, buttons: 1, clientX: 100, clientY: 100, timeStamp: 0 });
  r.fire("pointerdown", { button: 2, buttons: 3, clientX: 100, clientY: 100, timeStamp: 10 });
  r.fire("pointermove", { buttons: 3, clientX: 160, clientY: 130, timeStamp: 20 });
  r.fire("pointermove", { buttons: 3, clientX: 200, clientY: 180, timeStamp: 30 });
  r.fire("pointerup", { button: 2, buttons: 1, clientX: 200, clientY: 180, timeStamp: 40 });
  r.fire("pointerup", { button: 0, buttons: 0, clientX: 200, clientY: 180, timeStamp: 50 });
  assert.deepEqual(r.last("boxStart"), [100, 100], "from where the first press began");
  assert.deepEqual(r.last("boxMove"), [200, 180]);
  assert.deepEqual(r.last("boxEnd"), [200, 180]);
  for (const n of ["dragStart", "orbit", "pan", "click", "menu", "dragEnd"]) assert.equal(r.names().includes(n), false, `${n} is not called`);
});

test("[K60] a right drag alone turns the view, Shift with it pans, and a right click that does not move opens the ring", () => {
  const turn = input();
  turn.fire("pointerdown", { button: 2, buttons: 2, clientX: 100, clientY: 100, timeStamp: 0 });
  turn.fire("pointermove", { buttons: 2, clientX: 160, clientY: 100, timeStamp: 50 });
  turn.fire("pointerup", { button: 2, clientX: 160, clientY: 100, timeStamp: 100 });
  assert.ok(turn.names().includes("dragStart") && turn.names().includes("orbit") && turn.names().includes("dragEnd"));
  assert.equal(turn.names().includes("boxStart") || turn.names().includes("menu"), false);
  const pan = input();
  pan.fire("pointerdown", { button: 2, buttons: 2, shiftKey: true, clientX: 100, clientY: 100, timeStamp: 0 });
  pan.fire("pointermove", { buttons: 2, shiftKey: true, clientX: 160, clientY: 100, timeStamp: 50 });
  pan.fire("pointerup", { button: 2, shiftKey: true, clientX: 160, clientY: 100, timeStamp: 100 });
  assert.ok(pan.names().includes("pan") && !pan.names().includes("orbit"));
  const click = input();
  click.fire("pointerdown", { button: 2, buttons: 2, clientX: 100, clientY: 100, timeStamp: 0 });
  click.fire("pointerup", { button: 2, clientX: 100, clientY: 100, timeStamp: 80 });
  assert.deepEqual(click.last("menu"), [100, 100]);
  assert.equal(click.names().includes("dragStart"), false);
});

test("[K60] a left drag, or Alt with a left press, turns the view", () => {
  const held = input();
  held.fire("pointerdown", { buttons: 1, clientX: 100, clientY: 100, timeStamp: 0 });
  held.fire("pointermove", { buttons: 1, clientX: 100 + dragPx + 2, clientY: 100, timeStamp: 900 });
  held.fire("pointermove", { buttons: 1, clientX: 100 + dragPx + 30, clientY: 100, timeStamp: 950 });
  held.fire("pointerup", { clientX: 100 + dragPx + 30, clientY: 100, timeStamp: 1000 });
  assert.ok(held.names().includes("dragStart") && held.names().includes("orbit") && !held.names().includes("click"));
  const alt = input();
  alt.fire("pointerdown", { buttons: 1, altKey: true, clientX: 100, clientY: 100, timeStamp: 0 });
  alt.fire("pointermove", { buttons: 1, altKey: true, clientX: 100 + dragPx + 5, clientY: 100, timeStamp: 10 });
  alt.fire("pointerup", { altKey: true, clientX: 100 + dragPx + 5, clientY: 100, timeStamp: 20 });
  assert.ok(alt.names().includes("dragStart") && alt.names().includes("orbit"));
});

// ---------------------------------------------------------------- K53 Esc
test("[K53] Esc lets go one step at a time, the nearest first: the ring, a box waited for, an armed tool, game mode, the selection", () => {
  const handlers: ((e: Record<string, unknown>) => void)[] = [];
  g.addEventListener = (_t: string, f: (e: Record<string, unknown>) => void) => void handlers.push(f);
  const s = { ring: true, box: true, tool: true, auto: false, game: true, selection: true };
  const let_go: string[] = [];
  const parts = {
    sk: { key: () => false },
    ext: { key: () => false, pulling: () => false },
    tools: { cancel: () => (s.tool ? ((s.tool = false), let_go.push("tool"), true) : false) },
    auto: { cancel: () => (s.auto ? ((s.auto = false), let_go.push("auto"), true) : false) },
    box: { cancel: () => (s.box ? ((s.box = false), let_go.push("box"), true) : false) },
    orbc: { orienting: () => false, release: () => (let_go.push("orb"), false), keep: () => {} },
    selection: { clear: () => (s.selection ? ((s.selection = false), let_go.push("selection"), true) : false) },
    infobar: { editing: () => false },
    menu: { isOpen: () => s.ring, close: () => ((s.ring = false), let_go.push("ring")) },
    more: { isOpen: () => false, close: () => {} },
    game: { get on() { return s.game; }, moves: () => false, key: () => false },
    undo: {},
    restore: () => {},
    startGame: () => {},
    endGame: () => ((s.game = false), let_go.push("game")),
  };
  createKeys(parts as unknown as KeyParts);
  g.addEventListener = () => {};
  const esc = () => { for (const f of handlers) f({ code: "Escape", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, preventDefault() {} }); };
  for (let i = 0; i < 5; i++) {
    esc();
    assert.equal(let_go.length, i + 1, `one step for press ${i + 1}: ${let_go.join(", ")}`);
  }
  assert.deepEqual(let_go, ["ring", "box", "tool", "game", "selection"]);
});

// ---------------------------------------------------------------- K68 K74 K39 the orb's ball
function orbRig() {
  const calls = { set: [] as Frame[] };
  let target: { id: string; frame: Frame } | null = { id: "m1", frame: { origin: [0, 0, 0], normal: [0, 0, 1], u: [1, 0, 0] } };
  const host: OrbHost = {
    target: () => target,
    set: (_id, f) => {
      calls.set.push(f);
      if (target) target = { ...target, frame: f };
    },
    copy: () => null,
    view: () => ({ cam: cam.home(), w: W, h: H }),
  };
  const orb = createOrbControl(host);
  const ball = (): [number, number] => {
    const t = target!, q = cam.project(cam.home(), centreOf(t.frame, newPose()), W, H);
    return [q.x, q.y];
  };
  return { orb, calls, ball, retarget: (id: string) => void (target = { ...target!, id }) };
}
test("[K68] a press on the ball that goes nowhere goes: normal, free move, orient, normal again; a new thing picked is normal", () => {
  const r = orbRig(),
    press = () => { const [x, y] = r.ball(); assert.ok(r.orb.grab(x, y, false), "the ball takes the press"); r.orb.grabEnd(); };
  assert.deepEqual([r.orb.freeMove(), r.orb.orienting()], [false, false], "normal");
  press();
  assert.deepEqual([r.orb.freeMove(), r.orb.orienting()], [true, false], "free move");
  press();
  assert.deepEqual([r.orb.freeMove(), r.orb.orienting()], [false, true], "orient");
  press();
  assert.deepEqual([r.orb.freeMove(), r.orb.orienting()], [false, false], "normal again (what was oriented is kept)");
  press();
  assert.equal(r.orb.freeMove(), true);
  r.retarget("m2");
  r.orb.drawing(null);
  assert.equal(r.orb.freeMove(), false, "a new thing picked is normal");
});

test("[K68] in free move a press on the thing carries it freely across the view; in normal a drag of the ball moves nothing more than its arrows do", () => {
  const r = orbRig(),
    [x, y] = r.ball();
  assert.ok(r.orb.grabFree(x + 30, y + 30));
  r.orb.grabMove(x + 80, y + 30);
  assert.ok(r.calls.set.length > 0, "the thing was taken");
  const f = r.calls.set.at(-1)!;
  assert.ok(Math.hypot(...f.origin) > 1, `it moved: ${f.origin}`);
  r.orb.grabEnd();
  assert.deepEqual([r.orb.freeMove(), r.orb.orienting()], [false, false], "a carry does not change the mode");
});

test("[K74] free move shows the pan arrows over the ball (the drawing says so), and the ball is lit only then", () => {
  const r = orbRig();
  assert.equal(r.orb.drawing(null)!.free, false);
  const [x, y] = r.ball();
  r.orb.grab(x, y, false);
  r.orb.grabEnd();
  const d = r.orb.drawing(null)!;
  assert.equal(d.free, true);
  assert.equal(d.orient, false);
  assert.ok(d.handles.some((h) => h.kind === "ball"), "the ball it stands on");
  r.orb.grab(x, y, false);
  r.orb.grabEnd();
  assert.equal(r.orb.drawing(null)!.free, false, "not in orient mode");
});

test("[K74] in orient mode a click on a surface, an edge or a corner puts the orb there, and in no other mode", () => {
  const r = orbRig();
  assert.equal(r.orb.place([5, 6, 7]), false, "normal: nothing is placed");
  const [x, y] = r.ball();
  r.orb.grab(x, y, false); r.orb.grabEnd(); // free
  assert.equal(r.orb.place([5, 6, 7]), false, "free move: nothing is placed");
  r.orb.grab(x, y, false); r.orb.grabEnd(); // orient
  assert.equal(r.orb.orienting(), true);
  assert.equal(r.orb.place([5, 6, 7]), true);
  const ball = r.orb.drawing(null)!.handles.find((h) => h.kind === "ball")!.points[0]!;
  near(ball[0], 5, 1e-6); near(ball[1], 6, 1e-6); near(ball[2], 7, 1e-6);
  assert.equal(r.calls.set.length, 0, "the thing itself did not move");
});

// ---------------------------------------------------------------- K76 a new body joins the model as it is now
test("[K76] a body made after a move is joined to the move's body, not to the extrude before it, and the engine keeps what the move did", () => {
  const base = dimensioned().steps.slice(1), // (the extrude alone is not a recipe: keep the sketch too)
    recipe = dimensioned().steps,
    moved = [...recipe, ...moveSteps(recipe, "e1", baseFrame([20, 12, 5]), shifted(baseFrame([20, 12, 5]), [100, 0, 0]))];
  void base;
  const e = build(moved);
  assert.equal(e.current(), "m1", "the engine says the model is the move's body");
  const circle: SketchParams = { points: [{ id: "P1", x: 0, y: 0 }], circles: [{ id: "K1", c: "P1", r: 3 }], lines: [], arcs: [], constraints: [] },
    far: Frame = { origin: [0, 500, 0], normal: [0, 0, 1], u: [1, 0, 0] },
    added = extrudeSteps(moved, e.current(), circle, far, [0, 0], 5),
    join = added.find((s) => s.kind === "combine")!;
  assert.equal(join.inputs[0], "m1", "joined to the model as it is now");
  const all = build([...moved, ...added]);
  assert.equal(all.result(join.id).status.kind, "ok");
  assert.ok(Math.abs(vol(all, join.id) - (10000 + Math.PI * 9 * 5)) < 1, "the box and the cylinder");
  assert.ok(boxOf(all, join.id).hi[0]! > 120, "the moved box is where the move put it, not back at the extrude's");
});
