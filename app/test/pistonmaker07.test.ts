// The piston maker (`dec_piston_maker`), test 7 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { PISTON_START, pistonGeometry, pistonProblem, pistonSteps } from "../src/operation/modelpiston.ts";
import { P, volumes } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the lands are cut smaller than the skirt: the top land 0.003 and the others 0.002 of the bore across, and a typed relief changes the volume by the ring it takes", () => {
  const base = P({ bore: 68, pin: 18 }), g = pistonGeometry(base);
  assert.equal(g.lands.length, 3, "the top land and the two lands between the three grooves");
  assert.ok(Math.abs(g.lands[0]!.radius - (g.rt - 0.003 * 68 / 2)) < 1e-9 && Math.abs(g.lands[1]!.radius - (g.rt - 0.002 * 68 / 2)) < 1e-9 && Math.abs(g.lands[2]!.radius - (g.rt - 0.002 * 68 / 2)) < 1e-9, "auto: smaller than the skirt's top radius");
  assert.ok(g.lands[0]!.top === 0 && Math.abs(g.lands[0]!.bottom - g.belt.grooves[0]!.top) < 1e-9 && Math.abs(g.lands[1]!.top - (g.belt.grooves[0]!.top + g.belt.grooves[0]!.height)) < 1e-9 && Math.abs(g.lands[1]!.bottom - g.belt.grooves[1]!.top) < 1e-9, "each land runs from the groove above to the groove below");
  const cup = (o: Partial<typeof PISTON_START>): number => volumes(pistonSteps({ ...base, ...o }))[0]!;
  const v0 = cup({}), big = cup({ topLandRelief: 1.0 }), gg = pistonGeometry({ ...base, topLandRelief: 1.0 });
  const expect = Math.PI * ((g.lands[0]!.radius) ** 2 - gg.lands[0]!.radius ** 2) * (g.lands[0]!.bottom - g.lands[0]!.top);
  assert.ok(Math.abs((v0 - big) - expect) / expect < 0.02, `the kernel took ${(v0 - big).toFixed(2)} mm3 more, the ring is ${expect.toFixed(2)} mm3`);
  const same = cup({ topLandRelief: 0.003 * 68, landRelief: 0.002 * 68 });
  assert.ok(Math.abs(same - v0) < 1e-6, "the auto value typed is auto");
  assert.match(pistonProblem(P({ bore: 68, pin: 18, topLandRelief: 8 })) ?? "", /cut too far below the skirt/);
  assert.match(pistonProblem(P({ landRelief: -1 })) ?? "", /relief is 0/);
});
