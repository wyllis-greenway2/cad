// The piston maker (`dec_piston_maker`), test 13 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { pistonGeometry, pistonProblem, pistonSteps } from "../src/operation/modelpiston.ts";
import { bodies, P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("typed oval, taper and chamfer are used; the foot chamfer takes metal off the foot; they are refused when absurd", () => {
  const base = P({ bore: 68, pin: 18, skirtStyle: 0, pinFlat: 0 });
  assert.equal(pistonGeometry({ ...base, oval: 0.2 }).oval, 0.2);
  assert.equal(pistonGeometry({ ...base, taper: 0.1 }).taper, 0.1);
  assert.equal(pistonGeometry({ ...base, footChamfer: 1 }).chamfer, 1);
  const c1 = bodies(pistonSteps({ ...base, footChamfer: 0.2 })).sort((a, b) => b.volume - a.volume)[0]!.volume, c2 = bodies(pistonSteps({ ...base, footChamfer: 2 })).sort((a, b) => b.volume - a.volume)[0]!.volume;
  const rp = pistonGeometry(base).rp, ring = (c: number): number => Math.PI * (rp - c / 3) * c * c; // (a chamfer's triangle turned about the axis: its area c^2/2 times 2 pi times its centroid's radius)
  assert.ok(Math.abs((c1 - c2) - (ring(2) - ring(0.2))) / (ring(2) - ring(0.2)) < 0.03, `a 2 mm chamfer takes ${(ring(2) - ring(0.2)).toFixed(1)} mm3 more than a 0.2 mm one: the kernel's ${(c1 - c2).toFixed(1)}`);
  assert.match(pistonProblem({ ...base, oval: 2 }) ?? "", /oval and taper are 0.68 mm across or less/);
  assert.match(pistonProblem({ ...base, footChamfer: 40 }) ?? "", /chamfer is .* mm or less/);
  assert.match(pistonProblem({ ...base, skirtShape: 2 }) ?? "", /skirt shape is 0/);
  assert.match(pistonProblem({ ...base, oval: -1 }) ?? "", /oval is 0 \(auto\)/);
});
