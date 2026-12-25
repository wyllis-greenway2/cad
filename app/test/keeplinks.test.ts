// A step opened again writes all its numbers, also those nobody touched: a number tied to a formula stays tied unless the person gives a number (`dec_named_parameters` point 6, `dec_step_reopen`, `in_3391`).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, createSession, scene as sceneAt, run, goToCursor, saveText, toggleInserting } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/control/state.ts";
import { homeCamera, viewAxes } from "../src/interaction/camera.ts";
import { doStepPencil, commitOp, doApply, doTyped, doEntry } from "../src/interaction/control/modal.ts";
import { doStepSet } from "../src/interaction/control/history.ts";
import { startOp, typeOp } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { loopFaceRef } from "../src/operation/loops.ts";
import { worldRef } from "../src/shared/ref.ts";
import { typedLength, units } from "../src/shared/units.ts";

await kernel.init();
const XY = worldRef("XY");
/** an extrusion `s_013` (17.9 deep) and a fillet `s_014` of one of its edges (12.3) */
const block = () => (openSession(kernel, readFileSync(new URL("./fixtures/block-fillet-in_405.cad.json", import.meta.url), "utf8")) as unknown as { value: Session }).value;
/** one body, `s_100`, 20 x 20 and `depth` deep */
function box(depth = 10): Session {
  let s = createSession(kernel);
  const a = drawRectangle(sceneAt(s), XY, [0, 0, 0], [20, 20, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  return run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth } } } as never);
}
/** the step's number tied to the parameter `p`, which has the number it has now */
const tie = (s: Session, id: string, key: string, expr = "p", value = Number(sceneAt(s).steps.find((x) => x.id === id)!.params[key])): Session => {
  const made = run(run(s, { type: "setParameter", name: "p", expr: String(value) }), { type: "linkParam", id, key, expr });
  assert.equal(made.message ?? null, null);
  return made;
};
const atEnd = (s: Session): Session => (s.history.cursor < s.history.commands.length ? goToCursor(s, s.history.commands.length) : s);
const step = (s: Session, id: string) => sceneAt(atEnd(s)).steps.find((x) => x.id === id)!;
const set = (s: Session, value: number): Session => run(atEnd(s), { type: "setParameter", name: "p", expr: String(value) });
const open = (s: Session, id: string): AppState => {
  const st = doStepPencil({ ...createState(s), cam: homeCamera() }, id);
  assert.ok(st.op || st.repeat, `the step ${id} opens as it was made (message: ${st.session.message ?? "none"})`);
  return st;
};
const withOp = (st: AppState, over: Partial<Op>): AppState => ({ ...st, op: { ...st.op!, ...over } });
const typed = (st: AppState, text: string): AppState => ({ ...st, op: [...text].reduce((op, key) => typeOp(op, key), st.op!) });
/** Enter on the open operation: it closes, with nothing refused */
const accept = (st: AppState): Session => { const done = commitOp(st); assert.equal(done.op, null, done.session.message ?? ""); return done.session; };

test("a depth tied to a formula is still tied after its pencil and Enter with nothing typed, and follows the parameter", () => {
  const s = accept(open(tie(block(), "s_013", "depth", "p + 1", 16.9), "s_013"));
  assert.deepEqual(step(s, "s_013").links, { depth: "p + 1" });
  assert.equal(step(set(s, 20), "s_013").params.depth, 21);
});

test("a number typed at the pencil replaces the formula, also the number the step has; a number dragged to another replaces it too", () => {
  const tied = () => tie(box(), "s_100", "depth");
  for (const [what, st] of [["typed", typed(open(tied(), "s_100"), "14")], ["typed, the same", typed(open(tied(), "s_100"), "10")], ["dragged", withOp(open(tied(), "s_100"), { value: 14 })]] as const) {
    assert.equal(step(accept(st), "s_100").links, undefined, what);
  }
  assert.deepEqual(step(accept(withOp(open(tied(), "s_100"), { value: 10 })), "s_100").links, { depth: "p" }, "dragged back to where it was");
});

test("a drag that changed the depth and is taken back to the number it had leaves the formula", () => {
  const st = open(tie(box(), "s_100", "depth"), "s_100");
  const dragged = runOp(st.session, { ...st.op!, value: 14 })!;
  assert.equal(step(dragged.session, "s_100").links, undefined);
  const s = accept({ ...st, session: dragged.session, op: { ...st.op!, value: 10, made: true } });
  assert.deepEqual(step(s, "s_100").links, { depth: "p" });
});

test("both ways chosen on an open pocket is written, and the depth keeps its formula", () => {
  const st = open(tie(box(-10), "s_100", "depth", "-(p)", 10), "s_100");
  const s = accept(withOp(st, { twoWay: true }));
  assert.equal(step(s, "s_100").params.both, 1);
  assert.equal(step(s, "s_100").params.depth, -10);
  assert.deepEqual(step(s, "s_100").links, { depth: "-(p)" });
});

test("a round keeps its size's formula after Enter and after a change to a chamfer; a size typed replaces it", () => {
  const tied = () => tie(block(), "s_014", "value");
  assert.deepEqual(step(accept(open(tied(), "s_014")), "s_014").links, { value: "p" });
  const chamfer = accept(withOp(open(tied(), "s_014"), { mode: "chamfer", pick: "chamfer", value: -12.3 }));
  assert.equal(step(chamfer, "s_014").params.mode, "chamfer");
  assert.deepEqual(step(chamfer, "s_014").links, { value: "p" });
  assert.equal(step(accept(typed(open(tied(), "s_014"), "3")), "s_014").links, undefined);
});

test("a number a step opened again no longer has loses its formula, and a parameter does not put it back", () => {
  let s = block();
  s = run(s, { type: "setStepParams", id: "s_014", params: { mode: "chamfer", value: 2, d2: 4, face: "1,0,0,29.7,29.7,15,9" } });
  assert.equal(s.message ?? null, null);
  const made = accept(withOp(open(tie(s, "s_014", "d2"), "s_014"), { twoDist: false, mode: "fillet", pick: "fillet", value: 2 }));
  assert.equal(step(made, "s_014").links, undefined);
  assert.equal(step(set(made, 5), "s_014").params.d2, undefined);
});

test("a hollow's wall keeps its formula after Enter; a wall typed replaces it", () => {
  const hollow = () => tie(run(box(), { type: "addStep", step: { id: "s_200", type: "hollow", parts: [], params: { thickness: 2, mode: "closed", faces: "" } } }), "s_200", "thickness");
  assert.deepEqual(step(accept(open(hollow(), "s_200")), "s_200").links, { thickness: "p" });
  assert.equal(step(accept(typed(open(hollow(), "s_200"), "2")), "s_200").links, undefined);
});

test("a revolve's angle keeps its formula after Enter", () => {
  let s = createSession(kernel);
  const a = drawRectangle(sceneAt(s), XY, [10, 0, 0], [20, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  const r = startOp(sceneAt(s), [loopFaceRef(a.lines)], "revolve", viewAxes(homeCamera()));
  assert.ok(r.ok);
  s = runOp(s, { ...r.op, value: 90 })!.session;
  assert.equal(s.message ?? null, null);
  const id = sceneAt(s).steps[0]!.id;
  const made = accept(open(tie(s, id, "angle"), id));
  assert.deepEqual(step(made, id).links, { angle: "p" });
});

test("a repeat opened again keeps the formulas of the numbers nobody gave", () => {
  let s = box();
  const body = Object.values(sceneAt(s).parts).find((p) => p.kind === "body")!.ref;
  s = run(s, { type: "addStep", step: { id: "s_300", type: "pattern", parts: [body], params: { mode: "linear", nx: 2, dx: 30, ny: 1, dy: 30, nz: 1, dz: 30 } } });
  const made = doApply(open(tie(s, "s_300", "dx"), "s_300"));
  assert.equal(made.repeat, null, made.session.message ?? "");
  assert.deepEqual(step(made.session, "s_300").links, { dx: "p" });
  const st = open(tie(s, "s_300", "dx"), "s_300");
  const pat = [...st.repeat!.op.pat]; pat[1] = "45";
  const changed = doApply({ ...st, repeat: { ...st.repeat!, op: { ...st.repeat!.op, pat } } });
  assert.equal(step(changed.session, "s_300").links, undefined);
});

test("the number typed in the History list's box replaces the formula, also the number the step has", () => {
  const st = doStepSet({ ...createState(tie(box(), "s_100", "depth")), cam: homeCamera() }, "s_100", "depth", 10);
  assert.equal(step(st.session, "s_100").links, undefined);
});

test("a formula kept by a step opened again is there after save and open", () => {
  const s = accept(open(tie(box(), "s_100", "depth"), "s_100"));
  const back = (openSession(kernel, saveText(atEnd(s))) as unknown as { value: Session }).value;
  assert.deepEqual(step(back, "s_100").links, { depth: "p" });
  assert.equal(step(set(back, 12), "s_100").params.depth, 12);
});

/** The fillet of `block` made a chamfer with two distances (2 and 4), or a fillet whose size goes from 2 at the start through 3 in the middle to 4 at the end. */
const further = (kind: "d2" | "end"): Session => {
  const made = run(block(), { type: "setStepParams", id: "s_014", params: kind === "d2" ? { mode: "chamfer", value: 2, d2: 4, face: "1,0,0,29.7,29.7,15,9" } : { mode: "fillet", value: 2, end: 4, sizes: "3" }, replace: true });
  assert.equal(made.message ?? null, null);
  return made;
};
/** The second size's box emptied and `text` typed into it, by the keys. */
const retype = (st: AppState, text: string): AppState => {
  const at = { ...st, op: { ...st.op!, varField: 1 } };
  return [...Array.from({ length: (at.op.endTyped ?? "").length }, () => "Backspace"), ...text].reduce<AppState>((acc, key) => doTyped(acc, key), at);
};

test("[in_3391] the second size of a round opened again keeps its formula; typed, also the number it has, it replaces it", () => {
  for (const key of ["d2", "end"] as const) {
    const tied = () => tie(further(key), "s_014", key);
    assert.deepEqual(step(accept(open(tied(), "s_014")), "s_014").links, { [key]: "p" }, `${key} untouched`);
    for (const [how, st] of [["keys", retype(open(tied(), "s_014"), "4")], ["its bubble", doEntry(open(tied(), "s_014"), 1, "4")]] as const) {
      const made = accept(st);
      assert.equal(step(made, "s_014").params[key], 4, `${key} by ${how}`);
      assert.equal(step(made, "s_014").links, undefined, `${key} by ${how}`);
    }
  }
});

test("[in_3391] in inches, a round with further sizes opened again and accepted unchanged keeps its sizes and formulas", () => {
  for (const key of ["d2", "end"] as const) {
    const s = tie(further(key), "s_014", key);
    units.system = "in";
    try {
      const st = open(s, "s_014");
      assert.equal(st.op!.endTyped, "0.15748", "the box is in inches, to six places");
      assert.equal(typedLength(st.op!.endTyped!), 4, "and reads back as the step's millimetres");
      const made = accept(st);
      const sizes = (x: Session) => { const p = step(x, "s_014").params; return [p.value, p.d2, p.end, p.sizes]; };
      assert.deepEqual(sizes(made), sizes(s), key);
      assert.deepEqual(step(made, "s_014").links, { [key]: "p" });
    } finally { units.system = "mm"; }
  }
});

test("[in_3391] a kept formula goes on holding when the pencil's Enter is made again after a change before it", () => {
  let s = tie(box(), "s_100", "depth"); // (p = 10)
  const b = drawRectangle(sceneAt(s), XY, [40, 0, 0], [50, 10, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, b.command);
  const beforeSecond = s.history.commands.length; // (where a click on the first step's row in History goes)
  s = run(s, { type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: 5 } } } as never);
  s = atEnd(accept(open(set(s, 12), "s_100")));
  s = toggleInserting(goToCursor(s, beforeSecond));
  s = run(s, { type: "linkParam", id: "s_100", key: "depth", expr: "p+5" });
  assert.equal(s.message ?? null, null);
  assert.equal(step(s, "s_100").params.depth, 17);
  assert.deepEqual(step(s, "s_100").links, { depth: "p+5" });
  const back = (openSession(kernel, saveText(atEnd(s))) as unknown as { value: Session }).value;
  assert.equal(step(back, "s_100").params.depth, 17);
  assert.deepEqual(step(back, "s_100").links, { depth: "p+5" });
});
