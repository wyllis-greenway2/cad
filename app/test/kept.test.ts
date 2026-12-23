// The result of opening a project, kept so it can be shown at once (`interaction/kept.ts`, `platform/opened-store.ts`; `design_saved_shapes_2026-12-23.md`, stage 1).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateSync, inflateSync } from "fflate";
import { setZip } from "../src/shared/zip.ts";
import { pack, unpack, firstDifference } from "../src/shared/packing.ts";
import { keyOf, sealOutcome, readOutcome, differenceFrom, sessionToDraw, settledOutcome } from "../src/interaction/kept.ts";
import { toDrop } from "../src/platform/opened-store.ts";
import type { OpenedEntry } from "../src/platform/opened-store.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession } from "../src/interaction/session.ts";
import { createState } from "../src/interaction/controller.ts";
import { frameOf } from "../src/interaction/frame.ts";

setZip({ deflate: (b, level) => deflateSync(b, { level: level as 4 }), inflate: (b) => inflateSync(b) });
await kernel.init();

test("what is packed is read back the same; what cannot be is refused; damage is found", async () => {
  const value = { a: [1, undefined, -0, Infinity, NaN], f: Float32Array.of(1.5, 2), u: new Uint32Array([7]), m: new Map([[1, { x: "y" }]]), s: new Set([2]), n: null };
  const bytes = await pack(value);
  assert.equal(firstDifference(await unpack(bytes), value), null);
  await assert.rejects(pack({ f: () => 1 }));
  const bad = bytes.slice();
  bad[bad.length >> 1]! ^= 1;
  await assert.rejects(unpack(bad));
  await assert.rejects(unpack(bytes.slice(0, 40)));
});

test("the key follows the commands, the cursor and the build, not the view or the pictures beside the model", async () => {
  const file = { format: "cad-project", version: 1, linkMark: 1, base: {}, commands: [{ type: "a" }], cursor: 1 };
  const key = (f: object, context = "build 1") => keyOf(JSON.stringify(f), context);
  assert.equal(await key(file), await key({ ...file, state: { camera: 1 }, picture: {}, boxes: [] }));
  for (const other of [{ ...file, cursor: 0 }, { ...file, commands: [] }, { ...file, base: { x: 1 } }, { ...file, linkMark: undefined }]) assert.notEqual(await key(file), await key(other));
  assert.notEqual(await key(file), await key(file, "build 2"));
  assert.equal(await keyOf("not a project", "b"), null);
});

test("the oldest go first, one result for each project, none of another build", () => {
  const e = (id: string, at: number, bytes: number, over: Partial<OpenedEntry> = {}): OpenedEntry => ({ id, keys: [id], project: id, stamp: "now", at, bytes, ...over });
  assert.deepEqual(toDrop([e("old", 1, 60), e("new", 2, 60)], e("next", 3, 60), 150), ["old"]);
  assert.deepEqual(toDrop([e("was", 1, 1, { project: "next" }), e("stale", 2, 1, { stamp: "before" }), e("other", 3, 1)], e("next", 4, 1), 150).sort(), ["stale", "was"]);
});

test("a kept result draws what the replay draws, and a difference is seen", async () => {
  const text = readFileSync(new URL("./fixtures/two-bodies.cad.json", import.meta.url), "utf8");
  const opened = openSession(kernel, text);
  assert.ok(opened.ok);
  const real = opened.value;
  assert.ok(settledOutcome(real.outcome));
  const bytes = await sealOutcome(["k"], real.outcome);
  assert.equal(await readOutcome("another", bytes), null);
  const kept = await readOutcome("k", bytes);
  assert.ok(kept);
  assert.equal(differenceFrom(kept, real.outcome), null);
  const size = { w: 1000, h: 700 };
  const a = frameOf(createState(real), size), b = frameOf(createState(sessionToDraw(kept)), size);
  for (const layer of ["scene", "mesh", "hiddenBodies", "bodyColors", "hiddenEdges", "sections", "sectionPlanes"] as const) assert.equal(firstDifference(a[layer], b[layer], layer), null);
  const other = { ...kept, kernel: { ...kept.kernel!, volume: kept.kernel!.volume! + 1e-6 } };
  assert.equal(differenceFrom(other, real.outcome), "kernel.volume");
});
