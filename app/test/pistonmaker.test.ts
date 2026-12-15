// The piston maker (`dec_piston_maker`): the Piston model with its own box: its numbers (0 = auto) make the piston and its pin, stood crown up; the engine builds its piston by the same code, so with the same numbers the two are the same piston.
import test from "node:test";
import { kernel } from "../src/compiler/kernel/index.ts";
import assert from "node:assert/strict";
import { PISTON_PRESETS, pistonGeometry, pistonSteps } from "../src/operation/modelpiston.ts";
import { bodies, P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the piston stands crown up: four bodies, the piston, its pin and two circlips, the height and the width the numbers give", () => {
  for (const spec of [P(), ...PISTON_PRESETS.map((p) => p.spec)]) {
    const g = pistonGeometry(spec), bs = bodies(pistonSteps(spec));
    assert.equal(bs.length, 4, "the piston, the pin and the two circlips");
    const cup = bs.sort((a, b) => b.volume - a.volume)[0]!;
    assert.ok(Math.abs(cup.bbox.min[2]!) < 0.01 && Math.abs(cup.bbox.max[2]! - (g.sk + g.ch)) < 0.01, `from the foot (0) to the crown (${(g.sk + g.ch).toFixed(2)}): ${cup.bbox.min[2]} to ${cup.bbox.max[2]}`);
    assert.ok(Math.abs(cup.bbox.max[1]! - cup.bbox.min[1]! - 2 * g.rp) < 0.01 && Math.abs(cup.bbox.max[0]! - cup.bbox.min[0]! - (2 * g.rp - g.oval)) < 0.01 && Math.abs((cup.bbox.max[0]! + cup.bbox.min[0]!) / 2) < 0.01, "centred on the click, as wide across the thrust as the bore less the room, narrower along the pin by the oval");
  }
});
