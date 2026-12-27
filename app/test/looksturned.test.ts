// What is said of names when a turn is put in before the cut that parts a body (`interaction/bodylooks.ts`), and a push on one of three pieces after the slot beside it is removed (`withHalves`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { createSession, run, scene, goToCursor, toggleInserting } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawCircle, drawRectangle } from "../src/operation/build.ts";
import { startOp } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { LOOKS_MOVED } from "../src/interaction/bodylooks.ts";
import { onFace } from "./onface.ts";

await kernel.init();
const step = (s: Session, id: string, parts: readonly string[], params: Record<string, unknown>, type = "extrude"): Session => run(s, { type: "addStep", step: { id, type, parts, params } } as never);
const bodies = (s: Session) => Object.values(scene(s).parts).flatMap((p) => (p.kind === "body" && p.bbox ? [p] : [])).sort((a, b) => a.bbox!.min[0] - b.bbox!.min[0]);
const tops = (s: Session, z: number) => Object.values(scene(s).parts).filter((p) => p.kind === "plane" && p.origin === "body" && p.ref.includes(`0,0,1,${z}`));

function block(width: number, depth = 20): Session {
  const s = createSession(kernel);
  const r = drawRectangle(scene(s), worldRef("XY"), [0, 0, 0], [width, 30, 0], [1, 0, 0], [0, 1, 0]);
  return step(run(s, r.command), "s_090", r.lines, { depth });
}
/** slots right across the top, 4 wide at each `x`, `deep` deep */
function slot(s: Session, id: string, x: number, deep: number, z: number): Session {
  const on = onFace(s, tops(s, z)[0]!.ref as Ref);
  const r = drawRectangle(scene(on.s), on.plane, [x, -5, z], [x + 4, 35, z], [1, 0, 0], [0, 1, 0]);
  return step(run(on.s, r.command), id, r.lines, { depth: -deep, mode: "cut" });
}
function named(hole: boolean): Session {
  let s = block(100);
  if (hole) {
    const on = onFace(s, tops(s, 20)[0]!.ref as Ref), c = drawCircle(scene(on.s), on.plane, [8, 15, 20], 3);
    s = step(run(on.s, c.command), "s_095", [c.circle], { depth: -30, mode: "cut" });
  }
  s = slot(s, "s_100", 48, 30, 20);
  const [a, b] = bodies(s);
  return run(run(s, { type: "rename", id: a!.id!, name: "A" }), { type: "rename", id: b!.id!, name: "B" });
}
/** the body turned by `value` degrees about Z, put into the History before the slot */
function turnedBefore(s0: Session, value: number): Session {
  const at = (s0 as unknown as { history: { commands: { type: string; step?: { id: string } }[] } }).history.commands.findIndex((c) => c.type === "addStep" && c.step?.id === "s_100");
  let s = toggleInserting(goToCursor(s0, at));
  const b = bodies(s)[0]!;
  s = step(s, "s_099", [b.ref], { axis: 2, value, body: b.id }, "rotate");
  return goToCursor(toggleInserting(s), 1e9);
}

test("a half turn put before the cut takes the hole to the piece with the other name: said", () => {
  assert.equal(turnedBefore(named(true), 180).message, LOOKS_MOVED);
});

test("a half turn that gives the same two solids, and a small turn: nothing said", () => {
  assert.equal(turnedBefore(named(false), 180).message, null);
  assert.equal(turnedBefore(named(true), 2).message, null);
});

test("push on an end piece, then the slot beside it removed: the piece past the other slot is not pushed", () => {
  let s = slot(slot(block(49, 10), "s_100", 13, 4, 10), "s_101", 31, 4, 10);
  const first = tops(s, 10).find((p) => p.kind === "plane" && p.mesh && Math.max(...Array.from(p.mesh).filter((_, i) => i % 3 === 0)) < 20)!;
  s = runOp(s, { ...(startOp(scene(s), [first.ref as Ref], "pushpull") as { op: Op }).op, value: 3, typed: "", noEdit: true })!.session;
  s = run(s, { type: "removeStep", id: "s_100" } as never);
  const raised = tops(s, 13).map((p) => (p.kind === "plane" && p.mesh ? Math.max(...Array.from(p.mesh).filter((_, i) => i % 3 === 0)) : 0));
  assert.deepEqual(raised.map(Math.round), [31]);
});

test("a turn taken out or suppressed from before the cut moves the hole to the piece with the other name: said, as when it is set to 0", () => {
  const s = turnedBefore(named(true), 180);
  assert.equal(run(s, { type: "removeStep", id: "s_099" } as never).message, LOOKS_MOVED);
  assert.equal(run(s, { type: "suppressStep", id: "s_099", on: true } as never).message, LOOKS_MOVED);
  assert.equal(run(turnedBefore(named(false), 180), { type: "removeStep", id: "s_099" } as never).message, null);
});

test("push on the piece past a slot, then a notch beside the other piece moved to divide the pushed one: both halves stay pushed", () => {
  let s = slot(block(100), "s_100", 30, 10, 20);
  const left = tops(s, 20).find((p) => p.kind === "plane" && p.mesh && Math.min(...Array.from(p.mesh).filter((_, i) => i % 3 === 0)) < 1)!;
  const on = onFace(s, left.ref as Ref);
  const r = drawRectangle(scene(on.s), on.plane, [10, -5, 20], [14, 5, 20], [1, 0, 0], [0, 1, 0]);
  s = step(run(on.s, r.command), "s_101", r.lines, { depth: -10, mode: "cut" });
  const right = tops(s, 20).find((p) => p.kind === "plane" && p.mesh && Math.max(...Array.from(p.mesh).filter((_, i) => i % 3 === 0)) > 99)!;
  s = runOp(s, { ...(startOp(scene(s), [right.ref as Ref], "pushpull") as { op: Op }).op, value: 5, typed: "", noEdit: true })!.session;
  s = run(s, { type: "batch", commands: r.corners.map((ref) => { const at = (scene(s).parts[ref] as unknown as { at: number[] }).at; return { type: "movePart", ref, to: [at[0]! > 12 ? 64 : 60, at[1]! > 0 ? 45 : at[1]!, at[2]!] }; }) } as never);
  assert.equal(tops(s, 25).length, 2);
});
