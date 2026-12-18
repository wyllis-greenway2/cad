// A name follows the kernel's own record of what a boolean made of each face (`q_kernel_history_names`, `in_3076`), where place alone lost it: a face cut in two keeps its name on one piece, a face the cut
// made round holes in is still that face. Written to be run in a testing session. The numbers were read in scratch replays of the saved models of `test/fixtures` when this was written: before, 206 of 16 944
// faces the record says went on had lost their name (matching gave them a rank name); after, 7 differ, all of one kind (the record names one face and matching another: reported, not changed).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession } from "../src/interaction/session.ts";
// @ts-ignore (the kernel files are plain JavaScript)
import { lineageOf, lineageSize } from "../src/compiler/kernel/occt/booleans.mjs";
// @ts-ignore
import { facesOf } from "../src/compiler/kernel/occt/topo.mjs";
import { makeBaseBox } from "replicad";

await kernel.init();

test("[in_3076] a boolean says which face of its argument each face of the result came from: the faces a cut changed have a parent, the faces it made have none, the faces it left alone are their own", () => {
  const box: any = makeBaseBox(40, 30, 20), tool: any = makeBaseBox(10, 10, 30);
  const was = new Map<number, unknown>((facesOf(box) as any[]).map((f) => [f.hashCode, f]));
  const cut = box.cut(tool);
  const faces = facesOf(cut) as any[];
  assert.ok(lineageSize() > 0, "the boolean kept its record");
  const changed = faces.filter((f) => !was.has(f.hashCode) && (lineageOf(f.hashCode) ?? []).length > 0);
  const made = faces.filter((f) => !was.has(f.hashCode) && !lineageOf(f.hashCode));
  const left = faces.filter((f) => was.has(f.hashCode));
  assert.equal(changed.length, 2, "the top and the bottom, which the tool went through, came from the argument's top and bottom");
  assert.equal(made.length, 4, "the four walls of the hole are new");
  assert.equal(left.length, 4, "the four sides were not touched");
  for (const f of changed) assert.ok((lineageOf(f.hashCode) ?? []).every((h: number) => was.has(h)), "a parent is a face of the argument");
});

test("[in_3076] in saved models whose faces are cut, a name the record says goes on is on a face of that record (the record and the names agree)", () => {
  process.env.LINEAGE_REPORT = "1";
  try {
    for (const name of ["holes-in_1347.cad.json", "hole-end-d-in_2292.cad.json", "ring-through.cad.json", "cannot-pull-face-in_1354.cad.json", "sketch-on-face.cad.json"]) {
      (globalThis as { lineageReport?: unknown }).lineageReport = { checked: 0, agreed: 0, differed: [] };
      const r = openSession(kernel, readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
      assert.ok(r.ok, name);
      const report = (globalThis as unknown as { lineageReport: { checked: number; differed: unknown[] } }).lineageReport;
      assert.ok(report.checked > 0, `${name}: the record was used`);
      assert.deepEqual(report.differed, [], `${name}: no name the record says goes on is lost`);
    }
  } finally { delete process.env.LINEAGE_REPORT; }
});

test("[in_3076] a body cut in two by a boolean: each piece is told by the record to be made of that body, and a piece of another body is not", async () => {
  // @ts-ignore (the kernel files are plain JavaScript)
  const { trackBodies, heirsByRecord, heirOf, solidKey } = (await import("../src/compiler/kernel/occt/bodies.mjs")) as any;
  const { makeCompound } = await import("replicad");
  const a: any = makeBaseBox(40, 30, 20), b: any = makeBaseBox(10, 10, 10).translate(100, 0, 0);
  const before: any = makeCompound([a.clone(), b.clone()]);
  const markers = trackBodies([], before, "start");
  assert.equal(markers.length, 2);
  const slab: any = makeBaseBox(6, 100, 100); // a slab through the middle of the first body (boxes are centred on the origin): two pieces
  const cutOnly: any = before.solids[0].cut(slab); // (the solid of the shape the step was made on: the record is of its faces)
  const after: any = makeCompound([cutOnly, b.clone()]);
  heirsByRecord(markers, before, after);
  const pieces = after.solids.map((s: any) => ({ s, heir: heirOf(solidKey(s)) }));
  const ofA = pieces.filter((p: any) => p.heir === markers[0].key);
  assert.equal(ofA.length, 2, "both pieces of the cut body are said to be made of it");
  assert.ok(!pieces.some((p: any) => p.heir === markers[1].key), "the other body was not cut: it is no heir of anything");
});

test("[in_3076] a round says which face of the body each trimmed face came from, as a boolean does (step 5)", async () => {
  // @ts-ignore
  const { watchRounds } = await import("../src/compiler/kernel/occt/booleans.mjs");
  watchRounds();
  const box: any = makeBaseBox(40, 30, 20);
  const was = new Set((facesOf(box) as any[]).map((f) => f.hashCode));
  for (const mode of ["fillet", "chamfer"]) {
    const rounded = mode === "fillet" ? box.fillet(2, (e: any) => e.inDirection("Z")) : box.chamfer(2, (e: any) => e.inDirection("Z"));
    const faces = facesOf(rounded) as any[];
    const trimmed = faces.filter((f) => !was.has(f.hashCode) && (lineageOf(f.hashCode) ?? []).length > 0);
    assert.ok(trimmed.length >= 4, `${mode}: the four sides the round trimmed have a parent`);
    for (const f of trimmed) assert.ok((lineageOf(f.hashCode) ?? []).every((h: number) => was.has(h)), `${mode}: a parent is a face of the body`);
  }
});

test("[in_3076] a hollowed body has a record of its wall (step 5, the offset): opening a saved model with a hollow step adds to the record", () => {
  const before = lineageSize();
  const r = openSession(kernel, readFileSync(new URL("./fixtures/hollow-thin-in_2297.cad.json", import.meta.url), "utf8"));
  assert.ok(r.ok);
  assert.ok(lineageSize() > before, "the offset and the booleans of the model were recorded");
});
