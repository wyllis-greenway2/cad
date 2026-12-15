// The piston maker (`dec_piston_maker`), test 2 of 26, the engine 3 of three, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import { kernel } from "../src/compiler/kernel/index.ts";
import assert from "node:assert/strict";
import { ENGINE_START, ENGINE_PRESETS, engineSteps, engineGeometry, pistonOf } from "../src/operation/modelengine.ts";
import { pistonSteps } from "../src/operation/modelpiston.ts";
import { bodies, volumes } from "./helpers/pistonbuild.ts";

await kernel.init();

test("with the engine's numbers the piston maker's piston is the engine's piston (the same volume of the piston and of the pin)", () => {
  for (const eng of [ENGINE_PRESETS[0]!.spec]) {
    const r = engineSteps(eng);
    const g = engineGeometry(eng);
    const inEngine = bodies(r).filter((b) => Math.abs(b.bbox.max[0]! - b.bbox.min[0]! - (g.sk + g.ch)) < 0.05 && Math.abs(b.bbox.max[1]! - b.bbox.min[1]! - 2 * g.rp) < 0.05 && b.bbox.max[2]! - b.bbox.min[2]! > 2 * g.rp - 0.5 || (Math.abs(b.bbox.max[2]! - b.bbox.min[2]! - 2 * g.pg.pinHalf) < 0.05 && Math.abs(b.bbox.max[1]! - b.bbox.min[1]! - eng.pin) < 0.05))
      .map((b) => b.volume).sort((a, b) => b - a);
    const alone = volumes(pistonSteps(pistonOf(eng)));
    assert.ok(inEngine.length >= 2, "the engine's piston and pin are found");
    assert.ok(Math.abs(inEngine[0]! - alone[0]!) / alone[0]! < 1e-5 && Math.abs(inEngine[1]! - alone[1]!) / alone[1]! < 1e-5, `bore ${eng.bore}: ${inEngine.map((v) => v.toFixed(2))} against ${alone.map((v) => v.toFixed(2))}`);
  }
});
