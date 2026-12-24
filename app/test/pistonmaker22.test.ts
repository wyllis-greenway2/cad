// The piston maker (`dec_piston_maker`), test 22 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import { kernel } from "../src/compiler/kernel/index.ts";
import assert from "node:assert/strict";
import { ENGINE_PRESETS, engineSteps, engineGeometry } from "../src/operation/modelengine.ts";
import { bodies } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the engine's head clears a dome: the cylinder is taller by the dome's height, and the engine builds with it", () => {
  const eng = { ...ENGINE_PRESETS[1]!.spec, crownShape: 1 }, g = engineGeometry(eng), g0 = engineGeometry(ENGINE_PRESETS[1]!.spec);
  assert.ok(Math.abs(g.x1 - g0.x1 - g.pg.cr.height) < 1e-9 && g.pg.cr.height > 2, `the cylinder reaches ${(g.x1 - g0.x1).toFixed(2)} mm further`);
  assert.equal(bodies(engineSteps(eng)).length, 9, "nine bodies");
});
