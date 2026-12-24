// Shaping a body by its corners, edges and faces (`dec_direct_shape_editing`, `in_457`, `in_458`).
// Move with ONE flat face selected moves the whole body (`in_2691` question 16 a): a corner, an edge, several faces and a turn of a face still shape it.
// (the tests of that were brought up to date without being run, `in_2702` point 7)
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import { worldRef } from "../src/shared/ref.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";

await kernel.init();
function block() {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), worldRef("XY"), [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  return run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
}
type P = { ref: string; kind: string; origin: string; at: number[]; a?: string; b?: string; mesh?: number[] };
const parts = (s: ReturnType<typeof block>) => Object.values(scene(s).parts) as unknown as P[];
const volume = (s: ReturnType<typeof block>) => (parts(s).find((p) => p.kind === "body") as unknown as { volume: number }).volume;
const move = (s: ReturnType<typeof block>, ref: string | string[], axis: 0 | 1 | 2, value: number, target: "part" | "body" = "part") => {
  const st = startOp(scene(s), (typeof ref === "string" ? [ref] : ref) as never, "move");
  assert.ok(st.ok);
  assert.equal(st.op.target, target);
  return runOp(s, { ...st.op, axis, value, frame: undefined })!.session;
};
const bbox = (s: ReturnType<typeof block>) => (parts(s).find((p) => p.kind === "body") as unknown as { bbox: { min: number[]; max: number[] } }).bbox;
const flat = (s: ReturnType<typeof block>, i: 0 | 1 | 2, at: number) => parts(s).find((p) => p.kind === "plane" && p.origin === "body" && p.mesh && p.mesh.every((v, j) => j % 3 !== i || v === at))!;

test("Move with one flat face selected moves the whole body: nothing is shaped (`in_2691` question 16 a)", () => {
  const s = block();
  const top = flat(s, 2, 10);
  const before = scene(s).steps.length;
  const up = move(s, top.ref, 2, 5, "body");
  assert.ok(!up.message, String(up.message));
  assert.equal(scene(up).steps.length, before + 1, "one step");
  assert.equal(scene(up).steps.at(-1)!.type, "move", "a move of the body, not a reshape");
  assert.equal(Math.round(volume(up)), 1000, "the body is the size it was: the face was not raised out of it (that made 1500)");
  assert.deepEqual([bbox(up).min[2], bbox(up).max[2]].map((v) => Math.round(v! * 1e6) / 1e6 + 0), [5, 15], "all of it went up 5");
  const along = move(s, top.ref, 0, 4, "body");
  assert.equal(scene(along).steps.at(-1)!.type, "move");
  assert.equal(Math.round(volume(along)), 1000);
  assert.deepEqual([bbox(along).min[0], bbox(along).max[0]].map((v) => Math.round(v! * 1e6) / 1e6 + 0), [4, 14], "all of it went 4 along X: the top did not slide over the bottom");
});

test("two faces moved together shape the body, an edge raised makes a wedge (`in_2691`: several faces, an edge and a corner still shape)", () => {
  const s = block();
  const top = flat(s, 2, 10), side = flat(s, 0, 10);
  assert.ok(top && side && top.ref !== side.ref);
  // the top and the side at X = 10 raised 5: the top is at 15, the bottom rises from 0 to 5 across X; 10 x 10 x (15 + 10) / 2
  const raised = move(s, [top.ref, side.ref], 2, 5);
  assert.ok(!raised.message, String(raised.message));
  assert.equal(scene(raised).steps.at(-1)!.type, "reshape");
  assert.equal(Math.round(volume(raised)), 1250, "two faces raised: the body is shaped");
  const c = (x: number, y: number, z: number) => parts(s).find((p) => p.kind === "corner" && p.origin === "body" && p.at[0] === x && p.at[1] === y && p.at[2] === z)!;
  const edge = parts(s).find((p) => p.kind === "line" && p.origin === "body" && [p.a, p.b].every((r) => [c(0, 0, 10).ref, c(10, 0, 10).ref].includes(r!)))!;
  assert.ok(edge);
  assert.equal(Math.round(volume(move(s, edge.ref, 2, 3))), 1150, "an edge raised: a wedge");
});

test("a move that would leave nothing, or break the body, is refused with the reason and the body stays as it was", () => {
  const s = block();
  const corner = parts(s).find((p) => p.kind === "corner" && p.origin === "body" && p.at[0] === 10 && p.at[1] === 10 && p.at[2] === 10)!;
  const bad = move(s, corner.ref, 2, -40);
  const errors = bad.message ?? "";
  assert.match(errors, /cross itself|inside out|body/, "the reason is given");
  assert.equal(Math.round(volume(bad)), 1000, "the body is as it was");
});

test("a round body and a corner that is not there are refused by the shape step with their reasons", async () => {
  const { makeCylinder, makeBox } = await import("replicad");
  // @ts-expect-error (the kernel files are plain modules with no types)
  const { reshape } = await import("../src/compiler/kernel/occt/reshape.mjs");
  assert.throws(() => reshape((makeCylinder as never as (r: number, h: number) => never)(5, 10), [{ from: [0, 0, 0], to: [0, 0, 3] }]), /round face/);
  const box = (makeBox as never as (a: number[], b: number[]) => never)([0, 0, 0], [10, 10, 10]);
  assert.throws(() => reshape(box, [{ from: [3, 3, 3], to: [3, 3, 4] }]), /not a corner of this body/);
});

test("a face turned about its middle twists the body: its sides split into flat triangles", () => {
  const s = block();
  const top = parts(s).find((p) => p.kind === "plane" && p.origin === "body" && p.mesh && p.mesh.every((v, i) => i % 3 !== 2 || v === 10))!;
  const st = startOp(scene(s), [top.ref as never], "rotate");
  assert.ok(st.ok && st.op.target === "part");
  const r = runOp(s, { ...st.op, axis: 2, value: 20, frame: undefined })!.session;
  assert.ok(!r.message, String(r.message));
  assert.equal(scene(r).steps.at(-1)!.type, "reshape");
  const v = volume(r);
  assert.ok(v > 800 && v < 1000, `the twisted body is a little smaller: ${v}`);
});
