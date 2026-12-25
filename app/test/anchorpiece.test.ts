// A relation to a piece of an edge keeps the piece's number as it is now, in the model, at the next change and in a saved file (`dec_stable_references`, `in_3229`, `in_3487`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, openSession, scene, run, saveText } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawChain, drawRectangle } from "../src/operation/build.ts";
import { worldRef, type Ref } from "../src/shared/ref.ts";

await kernel.init();
const XY = worldRef("XY");
type Line = { ref: Ref; kind: string; origin: string; a: Ref; b: Ref; stable?: string };
const at = (s: Session, r: Ref) => (scene(s).parts[r] as unknown as { at: number[] }).at;
/** the pieces of the bottom front edge (y 0, at the height h), left to right */
const front = (s: Session, h: number) => (Object.values(scene(s).parts) as unknown as Line[])
  .filter((p) => p.origin === "body" && p.kind === "line" && [p.a, p.b].every((q) => Math.abs(at(s, q)[1]!) < 1e-6 && Math.abs(at(s, q)[2]! - h) < 1e-6))
  .map((p) => ({ ref: p.ref, name: p.stable!, x: [at(s, p.a)[0]!, at(s, p.b)[0]!].sort((a, b) => a - b) }))
  .sort((a, b) => a.x[0]! - b.x[0]!);
const nameOf = (s: Session) => Object.values(scene(s).relations.find((r) => r.anchors)!.anchors!)[0]!.name;

test("[in_3487] the number a piece of an edge gets from a new cut is kept: in the model, after a change of the body and after saving and opening", () => {
  let s = createSession(kernel);
  const block = drawRectangle(scene(s), XY, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, block.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: block.lines, params: { depth: 10 } } });
  const notch = (id: string, x: number) => {
    const r = drawRectangle(scene(s), XY, [x, -2, 0], [x + 2, 2, 0], [1, 0, 0], [0, 1, 0]);
    s = run(s, r.command);
    s = run(s, { type: "addStep", step: { id, type: "extrude", parts: r.lines, params: { depth: 4, mode: "cut" } } });
    assert.deepEqual(s.outcome.errors, {});
  };
  notch("s_101", 20);
  const before = front(s, 0);
  assert.equal(before.length, 2, "cut in two");
  const right = before[1]!;
  s = run(s, drawChain(scene(s), XY, [[25, 5, 0], [35, 8, 0]]).command);
  const drawn = (Object.values(scene(s).parts) as unknown as Line[]).filter((p) => p.kind === "line" && p.origin === "drawn").pop()!;
  s = run(s, { type: "addRelation", relation: { id: "r_900", kind: "parallel", parts: [drawn.ref, right.ref] } } as never);
  assert.equal(s.message, null);
  assert.equal(nameOf(s), right.name);
  notch("s_102", 8);
  const after = front(s, 0);
  assert.equal(after.length, 3);
  assert.notEqual(after[2]!.name, right.name, "the cut to the left renumbered the piece");
  assert.equal(nameOf(s), after[2]!.name);
  const again = openSession(kernel, saveText(s));
  assert.ok(again.ok);
  assert.equal(nameOf(again.value), after[2]!.name, "the same once opened again");
  for (const t of [s, again.value]) {
    const taller = run(t, { type: "setStepParams", id: "s_100", params: { depth: 14 } });
    const rel = scene(taller).relations.find((r) => r.id === "r_900")!;
    assert.equal(rel.parts[1], front(taller, 0)[2]!.ref, "still the right-hand piece");
  }
});
