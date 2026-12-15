// The piston maker (`dec_piston_maker`), test 11 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { pistonGeometry, pistonProblem, pistonSteps, pistonVolumes } from "../src/operation/modelpiston.ts";
import { bodies, P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the pin is hollow by default (0.55 of the pin), solid when asked; a typed bore is used; too thin a wall is refused", () => {
  const base = P({ bore: 68, pin: 18 }), g = pistonGeometry(base);
  assert.ok(Math.abs(g.pinBore - 0.55 * 18) < 1e-9, "auto: 0.55 of the pin");
  assert.equal(pistonGeometry({ ...base, pinKind: 0 }).pinBore, 0, "solid");
  assert.equal(pistonGeometry({ ...base, pinBore: 8 }).pinBore, 8, "typed");
  const solid = pistonVolumes({ ...base, pinKind: 0 }).pin, hollow = pistonVolumes(base).pin;
  assert.ok(Math.abs(hollow / solid - (1 - 0.55 * 0.55)) < 1e-9, "the pin's volume is the ring's");
  const bs = bodies(pistonSteps({ ...base, pinKind: 0 })).sort((a, b) => b.volume - a.volume), bh = bodies(pistonSteps(base)).sort((a, b) => b.volume - a.volume);
  assert.ok(Math.abs(bs[1]!.volume - solid) / solid < 0.001 && Math.abs(bh[1]!.volume - hollow) / hollow < 0.001, "the kernel's pins");
  assert.match(pistonProblem({ ...base, pinBore: 17 }) ?? "", /leaves too thin a wall/);
  assert.match(pistonProblem({ ...base, pinKind: 2 }) ?? "", /solid \(0\) or hollow \(1\)/);
  assert.match(pistonProblem({ ...base, pinBore: -1 }) ?? "", /bore is 0 \(auto\) or more/);
});
