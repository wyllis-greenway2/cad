// The sketches the Fastener tool draws for itself are no sketches to the person (`in_3250`, `in_3176` question 9): no list has them, they are not drawn, and they do not count in "Sketch N".
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene, saveText, openSession } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { cutReceiver, receiverStart, addPart, addPartStart } from "../src/interaction/addpart.ts";
import type { ReceiverValues } from "../src/interaction/addpart.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { panelOf } from "../src/interaction/panels.ts";
import { namedSketches } from "../src/interaction/sketchnames.ts";
import { consumed } from "../src/operation/ownership.ts";

await kernel.init();
const env = { w: 800, h: 600, now: 0 };

function block(): { s: Session; top: string } {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), worldRef("XY"), [0, 0, 0], [100, 60, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 20 } } });
  const top = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.ref.endsWith("0,0,1,20"))!.ref;
  return { s, top };
}
function cut(s: Session, ref: string, o: Partial<ReceiverValues> = {}): Session {
  const r = cutReceiver({ ...s, click: { ...s.click, selection: [ref] as never } }, { ...receiverStart(), size: "M4", ...o });
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.value;
}
const rows = (s: Session, kind: "sketches" | "history") => panelOf(kind, scene(s), [], s.outcome.errors, null, s.history)!.rows;
const sketchRows = (s: Session, kind: "sketches" | "history") => rows(s, kind).filter((r) => r.id.startsWith("sk:")).map((r) => r.label);
const drawnInView = (s: Session) => { const used = consumed(scene(s)); return Object.values(scene(s).parts).filter((p) => p.origin === "drawn" && (p.kind === "line" || p.kind === "circle") && !used.has(p.ref)); };
function assertNone(s: Session, mine: string[], why: string) {
  assert.deepEqual(sketchRows(s, "sketches"), mine, `${why}: the Sketches list`);
  assert.deepEqual(sketchRows(s, "history"), mine, `${why}: the History`);
  assert.deepEqual(namedSketches(scene(s)), [], `${why}: no name in the view`);
  assert.equal(drawnInView(s).length, 0, `${why}: nothing drawn in view`);
}

for (const [name, v] of [
  ["a clearance hole", { kind: "clearance" }],
  ["a countersunk hole with its screw", { kind: "countersunk", insert: "screw" }],
  ["a counterbore with screw and washer", { kind: "counterbore", insert: "screw", washer: "yes" }],
  ["a nut pocket with its nut", { kind: "nutPocket", depth: "6", insert: "screw" }],
  ["a clearance hole with a nut on the far side", { kind: "clearance", insert: "screw", far: "nut" }],
] as const) {
  test(`in_3250: ${name} shows no sketch`, () => {
    const b = block();
    const s = cut(b.s, b.top, v);
    assertNone(s, ["Sketch 1"], name);
    // and the person's next sketch is the second one
    const r = drawSquaredRectangle(scene(s), worldRef("XY"), [200, 0, 0], [210, 10, 0], [1, 0, 0], [0, 1, 0]);
    assert.deepEqual(sketchRows(run(s, r.command), "sketches"), ["Sketch 1", "Sketch 2"]);
  });
}

test("in_3250: a screw, a nut and a washer from the library show no sketch", () => {
  for (const family of ["socketHead", "countersunk", "nut", "washer"]) {
    const r = addPart(createSession(kernel), { ...addPartStart(), family, size: "M4" });
    assert.ok(r.ok, r.ok ? "" : r.error);
    assertNone(r.value, [], family);
  }
});

test("in_3250: a suppressed hole leaves no lines behind, and an open sketch takes none of the tool's", () => {
  const b = block();
  let s = cut(b.s, b.top, { kind: "countersunk", insert: "screw" });
  const hole = scene(s).steps.find((x) => x.params.fcut !== undefined)!.id;
  s = reduce(createState(s), { type: "panelRow", id: hole, act: "suppress" }, env).session;
  assert.ok(scene(s).steps.some((x) => x.id === hole && x.suppressed), s.message ?? "");
  assertNone(s, ["Sketch 1"], "suppressed");
  const c = block();
  const drawing = { ...c.s, sketchNow: { id: "k_001", plane: c.top as never } };
  assertNone(cut(drawing, c.top, { kind: "nutPocket", depth: "6" }), ["Sketch 1"], "with a sketch open");
});

test("in_3250: taking the hole's row out takes what the tool drew, for one step or several", () => {
  for (const v of [{ kind: "clearance" }, { kind: "countersunk", insert: "screw" }]) {
    const b = block();
    const drawnBefore = Object.values(scene(b.s).parts).filter((p) => p.origin === "drawn" && p.kind !== "plane").length;
    const s = cut(b.s, b.top, v);
    const id = scene(s).steps.find((x) => x.params.fcut !== undefined)!.id;
    let st = createState(s);
    st = reduce(st, { type: "panelRow", id, act: "remove" }, env);
    assert.equal(scene(st.session).steps.length, 1);
    assert.equal(Object.values(scene(st.session).parts).filter((p) => p.origin === "drawn" && p.kind !== "plane").length, drawnBefore);
  }
});

test("in_3250: a file saved before the mark: what a Cut drew is still no sketch of the person's", () => {
  const b = block();
  const s = cut(b.s, b.top, { kind: "countersunk", insert: "screw" });
  const old = openSession(kernel, saveText(s).replaceAll("kf_", "k_9"));
  assert.ok(old.ok, old.ok ? "" : old.error);
  assertNone(old.value, ["Sketch 1"], "old file");
});
