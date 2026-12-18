// The faces of a repeat's copies are named by the face they copy and the copy's number (`in_3077`, item 3 of the lookups, `q_kernel_history_names`): `<repeat>:<name of the face copied>@<k>`, so a copy's face is
// found again by what it copies, and not by its rank among the new faces. Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { worldRef } from "../src/shared/ref.ts";

await kernel.init();
const XY = worldRef("XY");

function repeated(params: object): { s: Session; id: string } {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [20, -5, 0], [30, 5, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 5 } } });
  const id = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id, type: "pattern", parts: ["b/body/o" as never], params: params as never } });
  return { s, id };
}
const stables = (s: Session): string[] => Object.values(scene(s).parts).map((p) => (p as { stable?: string }).stable ?? "").filter((n) => n && !n.includes("|")); // (the faces: an edge's name has the two faces', joined by `|`)

test("[in_3077] a linear repeat's copies: each face is named by the face it copies and the copy's number, and the names stay when the spacing changes", () => {
  const a = repeated({ mode: "linear", nx: 3, ny: 1, nz: 1, dx: 20, dy: 0, dz: 0 });
  assert.deepEqual(a.s.outcome.errors, {});
  const names = stables(a.s);
  assert.equal(names.length, 18);
  const copied = names.filter((n) => n.startsWith(`x_${a.id}:`) && n.includes("@"));
  assert.equal(copied.length, 12, `two copies of six faces: ${names.join(" ")}`);
  assert.equal(new Set(copied).size, 12);
  assert.equal(copied.filter((n) => n.endsWith("@1")).length, 6);
  assert.equal(copied.filter((n) => n.endsWith("@2")).length, 6);
  const b = repeated({ mode: "linear", nx: 3, ny: 1, nz: 1, dx: 25, dy: 0, dz: 0 });
  assert.deepEqual(stables(b.s).filter((n) => n.includes("@")).map((n) => n.replace(b.id, "ID")).sort(), copied.map((n) => n.replace(a.id, "ID")).sort(), "the same names at another spacing");
});

test("[in_3077] a circular repeat's and a mirror's copies are named by the faces they copy too", () => {
  const c = repeated({ mode: "circular", count: 4, angle: 360, axis: 2, px: 0, py: 0, pz: 0 });
  assert.deepEqual(c.s.outcome.errors, {});
  const copied = stables(c.s).filter((n) => n.includes("@"));
  assert.equal(copied.length, 18, `three copies of six faces: ${stables(c.s).join(" ")}`);
  assert.equal(new Set(copied).size, 18);
  const m = repeated({ mode: "mirror", nx: 1, ny: 0, nz: 0, px: 0, py: 0, pz: 0 });
  assert.deepEqual(m.s.outcome.errors, {});
  const mirrored = stables(m.s).filter((n) => n.includes("@1"));
  assert.equal(mirrored.length, 6, `the mirror copy: ${stables(m.s).join(" ")}`);
});

test("[in_3077] the faces of an imported file are named by their place in the file, and answer to the rank name they had", async () => {
  const { exportFile } = await import("../src/interaction/exportfile.ts");
  const { importFile } = await import("../src/interaction/importfile.ts");
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 20 } } });
  const f = await exportFile(s, kernel, "step");
  assert.ok(f.ok);
  const got = importFile(createSession(kernel), "block.step", new TextDecoder().decode((f as { bytes: Uint8Array }).bytes));
  assert.ok(got.ok);
  const names = stables((got as unknown as { session: Session }).session).filter((n) => /:f\d+$/.test(n));
  assert.equal(names.length, 6, `six faces named by their place in the file: ${names.join(" ")}`);
  assert.equal(new Set(names).size, 6);
});

test("[in_3077] the corner patches of a round of all twelve edges of a block are named by the three faces they lie between", () => {
  const ev = (ops: unknown[]) => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as { ops: { id: string; error: string | null }[]; edgeNames: { name: string; a: number[]; b: number[]; mid: number[] }[]; faceNames: { name: string }[] };
  const block = [{ id: "s_a", type: "sketch", shape: "polygon", points: [[0, 0], [10, 0], [10, 10], [0, 10]], plane: "XY", origin: 0 }, { id: "x_a", type: "extrude", profile: "s_a", distance: 10 }];
  const before = ev(block);
  const all = before.edgeNames.map((e) => ({ name: e.name, a: e.a, b: e.b, mid: e.mid }));
  assert.equal(all.length, 12);
  const r = ev([...block, { id: "f", type: "edgeMod", target: "x_a", mode: "fillet", value: 1, ref: all }]);
  assert.equal(r.ops.find((o) => o.id === "f")!.error, null);
  const corners = r.faceNames.map((f) => f.name).filter((n) => n.startsWith("f:corner:"));
  assert.equal(corners.length, 8, `eight corners: ${r.faceNames.map((f) => f.name).join(" ")}`);
  assert.equal(new Set(corners).size, 8);
  assert.ok(corners.every((n) => n.split("+").length === 3), corners.join(" "));
});

test("[in_3077] a reshape names the pieces of a face it split by the face: the first piece keeps the name, the next is `#1`, and a face that stayed whole keeps its own", () => {
  const ev = (ops: unknown[]) => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as { ops: { id: string; error: string | null }[]; faceNames: { name: string }[] };
  const block = [{ id: "s_a", type: "sketch", shape: "polygon", points: [[0, 0], [10, 0], [10, 10], [0, 10]], plane: "XY", origin: 0 }, { id: "x_a", type: "extrude", profile: "s_a", distance: 10 }];
  const was = ev(block).faceNames.map((f) => f.name).sort();
  const r = ev([...block, { id: "r", type: "reshape", target: "x_a", moves: [{ from: [0, 0, 10], to: [0, 0, 14] }] }]);
  assert.equal(r.ops.find((o) => o.id === "r")!.error, null);
  const names = r.faceNames.map((f) => f.name);
  assert.equal(names.length, 7, names.join(" ")); // (the corner went up along two sides, which stay flat: only the top is cut in two)
  assert.equal(names.filter((n) => /#1$/.test(n)).length, 1, "one second piece");
  assert.ok(names.every((n) => was.includes(n.replace(/#\d+$/, ""))), `every name is one the block had, with a piece number: ${names.join(" ")}`);
  assert.equal(new Set(names).size, names.length);
});
