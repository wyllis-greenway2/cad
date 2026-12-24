// The piston maker (`dec_piston_maker`), test 9 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import { kernel } from "../src/compiler/kernel/index.ts";
import assert from "node:assert/strict";
import { PISTON_START, pistonGeometry, pistonProblem, MATERIALS } from "../src/operation/modelpiston.ts";
import { P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the material gives the room in the bore (0 = auto): cast aluminium Honda's 0.03, forged 0.05, cast iron 0.13; a typed room replaces it", () => {
  const fit = (o: Partial<typeof PISTON_START>): number => pistonGeometry(P({ bore: 68, pin: 18, ...o })).fit;
  assert.equal(fit({}), 0.03);
  assert.equal(fit({ material: 1 }), 0.03);
  assert.equal(fit({ material: 2 }), 0.05);
  assert.equal(fit({ material: 3 }), 0.13);
  assert.equal(fit({ material: 4 }), 0.13);
  assert.equal(fit({ material: 3, skirtFit: 0.07 }), 0.07, "a number typed replaces the material's");
  const r = (m: number): number => pistonGeometry(P({ bore: 68, pin: 18, material: m })).rp;
  assert.ok(r(3) < r(2) && r(2) < r(0), "more room, a smaller piston");
  assert.ok(Math.abs(r(2) - (34 - 0.025)) < 1e-9 && Math.abs(r(3) - (34 - 0.065)) < 1e-9);
  assert.deepEqual(MATERIALS.map((m) => m.name), ["Cast aluminium", "Hypereutectic aluminium", "Forged aluminium", "Cast iron", "Steel"]);
  assert.match(pistonProblem(P({ material: 5 })) ?? "", /the material is 0 to 4/);
  assert.match(pistonProblem(P({ material: 1.5 })) ?? "", /the material is 0 to 4/);
});
