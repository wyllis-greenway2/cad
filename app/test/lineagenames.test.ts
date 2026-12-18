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
