// The piston maker (`dec_piston_maker`), test 5 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import { kernel } from "../src/compiler/kernel/index.ts";
import assert from "node:assert/strict";
import { PISTON_START, PISTON_PRESETS } from "../src/operation/modelpiston.ts";
import { modelNumbers, modelFields } from "../src/operation/modelkinds.ts";

await kernel.init();

test("the Piston model's box: the Honda presets, a typed number stays, the others are auto", () => {
  const n = modelNumbers("piston", { preset: 2 });
  assert.ok(n.bore === 68 && n.pin === 18 && n.rings === 2 && n.oil === 1 && n.preset === 2 && n.pinHeight === 0, JSON.stringify(n));
  assert.deepEqual(PISTON_PRESETS.map((p) => p.name), ["Honda GX120", "Honda GX160", "Honda GX200"]);
  const t = modelNumbers("piston", { pinHeight: 22 });
  assert.equal(t.pinHeight, 22, "a number typed stays");
  assert.ok(t.skirtLen === 0 && t.land === 0 && t.drainDia === 0, "the rest stay auto");
  const keys = modelFields("piston").map((f) => f.key);
  for (const k of Object.keys(PISTON_START)) assert.ok(keys.includes(k), `the box has a field for ${k}`);
});
