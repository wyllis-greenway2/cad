// The silent steps of the naming field test (`in_3580`, `docs/naming_field_test.md` items 7 and 8): a sketch on a face goes with a number edited in History, what is left behind or does nothing is said, and
// a chamfer is made on the edge a push moved, not on a seam left where it was.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene, openSession, saveText, undoUser } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import type { Part } from "../src/operation/part.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import { patternCommand } from "../src/interaction/pattern.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { createState } from "../src/interaction/controller.ts";
import { doStepMove } from "../src/interaction/control/modal.ts";

await kernel.init();
type V = [number, number, number];
const parts = (s: Session): Part[] => Object.values(scene(s).parts);
const volume = (s: Session): number => parts(s).reduce((t, p) => t + (p.kind === "body" ? (p.volume ?? 0) : 0), 0);
const body = (s: Session): string => parts(s).find((p) => p.kind === "body")!.ref;
const step = (s: Session, type: string, ps: readonly string[], params: Record<string, number | string>): Session => run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: type as "extrude", parts: ps as never, params } });
const stepOf = (s: Session, type: string): string => [...scene(s).steps].reverse().find((x) => x.type === type)!.id;
const set = (s: Session, id: string, params: Record<string, number>): Session => run(s, { type: "setStepParams", id, params });
/** the flat face looking up with a corner of its box at these x (its mesh's smallest and largest) */
const topFace = (s: Session, x: number, z: number): string => {
  const hit = parts(s).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.some((v, i) => i % 3 === 2 && Math.abs(v - z) < 1e-4) && p.mesh.every((v, i) => i % 3 !== 2 || Math.abs(v - z) < 1e-4) && Math.abs((Math.min(...p.mesh.filter((_, i) => i % 3 === 0)) + Math.max(...p.mesh.filter((_, i) => i % 3 === 0))) / 2 - x) < 0.5);
  assert.ok(hit, `a top face about x=${x}`);
  return hit.ref;
};
function box(): Session {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), worldRef("XY"), [0, 0, 0], [30, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  return step(s, "extrude", r.lines, { depth: 8 });
}
function pocket(s: Session, face: string, c0: V, c1: V): Session {
  s = { ...s, sketchNow: null };
  const pd = planeForDrawing(scene(s), face as never);
  if (pd.command) s = run(s, pd.command);
  const r = drawRectangle(scene(s), pd.plane, c0, c1, [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  return step(s, "extrude", r.lines, { depth: -3, mode: "cut" });
}
function move(s: Session, x: number): Session {
  const r = startOp(scene(s), [body(s) as never], "move") as { ok: true; op: Parameters<typeof opCommand>[1] };
  return run(s, opCommand(scene(s), { ...r.op, axis: 0, value: x, typed: String(x) })!);
}
const WHOLE = 30 * 20 * 8, CUT = WHOLE - 10 * 7 * 3;

test("[dec_sketch_on_face_follows_body] a move's number changed in History takes the pocket along, drawn after the move or before it: one undo, and it reads back", () => {
  let after = move(box(), 50);
  after = pocket(after, topFace(after, 65, 8), [55, 5, 8], [65, 12, 8]);
  let before = pocket(box(), topFace(box(), 15, 8), [5, 5, 8], [15, 12, 8]);
  before = move(before, 50);
  for (const made of [after, before]) {
    assert.ok(Math.abs(volume(made) - CUT) < 1e-3);
    const far = set(made, stepOf(made, "move"), { value: 90 });
    assert.ok(Math.abs(volume(far) - CUT) < 1e-3, `the pocket is still there: ${volume(far)} ${far.message}`);
    assert.ok(!far.message, far.message ?? "");
    assert.ok(Math.abs(volume(undoUser(far)) - CUT) < 1e-3);
    const again = openSession(kernel, saveText(far));
    assert.ok(again.ok && Math.abs(volume(again.value) - CUT) < 1e-3);
  }
});

test("a repeat's spacing changed takes a pocket on the copy along", () => {
  let s = box();
  const r = startOp(scene(s), [body(s) as never], "linear") as { ok: true; op: Parameters<typeof patternCommand>[1] };
  s = run(s, patternCommand(scene(s), { ...r.op, pat: ["2", "50", "1", "0", "1", "0"] })!);
  s = pocket(s, topFace(s, 65, 8), [55, 5, 8], [65, 12, 8]);
  const far = set(s, stepOf(s, "pattern"), { dx: 70 });
  assert.ok(Math.abs(volume(far) - volume(s)) < 1e-3, `${volume(far)} ${far.message}`);
  assert.ok(!far.message, far.message ?? "");
});

test("a cut that takes nothing away says so, and still does after it is read back", () => {
  let s = box();
  const c = drawCircle(scene(s), worldRef("XY"), [60, 10, 0], 3);
  s = run(s, c.command);
  s = step(s, "extrude", [c.circle], { depth: 8, mode: "cut" });
  const id = stepOf(s, "extrude");
  assert.match(s.outcome.doubts?.[id] ?? "", /takes nothing away/);
  const again = openSession(kernel, saveText(s));
  assert.ok(again.ok && /takes nothing away/.test(again.value.outcome.doubts?.[id] ?? ""));
});

test("a face that moves sideways from under a sketch drawn on it is said", () => {
  // the pocket is on the top of a boss added after the box was moved: the boss's own figure is free, so its top does not go with the move
  let s = box();
  const lines = parts(s).filter((p) => p.kind === "corner" && p.origin === "drawn").map((p) => p.ref);
  s = pocket(s, topFace(s, 15, 8), [2, 2, 8], [6, 6, 8]);
  const at = parts(s).filter((p) => lines.includes(p.ref) && p.kind === "corner").map((p) => (p as unknown as { at: V }).at);
  const narrow = run(s, { type: "batch", commands: lines.flatMap((ref, i) => (at[i]![0] < 1 ? [{ type: "movePart" as const, ref, to: [12, at[i]![1], 0] as V }] : [])) });
  assert.match(narrow.message ?? "", /no longer over that face|takes nothing away/, narrow.message ?? "nothing said");
});

test("a move tied to a named parameter takes the pocket along when the parameter changes", () => {
  let s = move(box(), 50);
  s = pocket(s, topFace(s, 65, 8), [55, 5, 8], [65, 12, 8]);
  s = run(s, { type: "setParameter", name: "far", expr: "50" } as never);
  s = run(s, { type: "linkParam", id: stepOf(s, "move"), key: "value", expr: "far" } as never);
  const far = run(s, { type: "setParameter", name: "far", expr: "90" } as never);
  assert.ok(Math.abs(volume(far) - CUT) < 1e-3 && !far.message, `${volume(far)} ${far.message}`);
});

test("History rows dragged so a wall stays split: the chamfer is made on the rim the push moved, not on the seam left behind", () => {
  const o = openSession(kernel, readFileSync(new URL("./fixtures/seam-chamfer.cad.json", import.meta.url), "utf8"));
  assert.ok(o.ok);
  if (!o.ok) return;
  const was = volume(o.value);
  const moved = doStepMove(createState(o.value), "s_011", "s_013").session;
  assert.ok(Math.abs(volume(moved) - was) < 0.05, `the same model: ${volume(moved)} for ${was} (${moved.message})`);
});
