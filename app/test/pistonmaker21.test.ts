// The piston maker (`dec_piston_maker`), test 21 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { pistonGeometry, pistonProblem, pistonSteps } from "../src/operation/modelpiston.ts";
import { bodies, P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the valve reliefs: round pockets in a flat crown; each takes pi r^2 times its depth; refused with a shaped crown, too deep, too big or overlapping", () => {
  const base = P({ bore: 68, pin: 18 }), g1 = pistonGeometry({ ...base, valveReliefs: 2 });
  const v0 = bodies(pistonSteps(base)).sort((a, b) => b.volume - a.volume)[0]!.volume;
  for (const n of [1, 2]) {
    const v = bodies(pistonSteps({ ...base, valveReliefs: n })).sort((a, b) => b.volume - a.volume)[0]!.volume, expect = n * Math.PI * g1.cr.reliefs.r ** 2 * g1.cr.reliefs.depth;
    assert.ok(Math.abs((v0 - v) - expect) / expect < 0.01, `${n} pocket(s): the kernel took ${(v0 - v).toFixed(1)} mm3, the pockets are ${expect.toFixed(1)}`);
  }
  assert.ok(Math.abs(g1.cr.reliefs.r - 0.15 * 68) < 1e-9 && Math.abs(g1.cr.reliefs.depth - 0.02 * 68) < 1e-9 && Math.abs(g1.cr.reliefs.off - 0.25 * 68) < 1e-9, "the auto sizes");
  assert.match(pistonProblem({ ...base, valveReliefs: 1, crownShape: 1 }) ?? "", /valve reliefs go in a flat crown/);
  assert.match(pistonProblem({ ...base, valveReliefs: 1, reliefDepth: 6 }) ?? "", /valve relief is .* deep or less/);
  assert.match(pistonProblem({ ...base, valveReliefs: 1, reliefDia: 40 }) ?? "", /too far out or too big/);
  assert.match(pistonProblem({ ...base, valveReliefs: 2, reliefDia: 30, reliefOffset: 14 }) ?? "", /overlap/);
  assert.match(pistonProblem({ ...base, valveReliefs: 3 }) ?? "", /valve reliefs are 0 to 2/);
  assert.match(pistonProblem({ ...base, crownShape: 4 }) ?? "", /flat \(0\), a dome/);
  assert.match(pistonProblem({ ...base, crownShape: 2, crownHeight: 5 }) ?? "", /dish is .* deep or less/);
  assert.match(pistonProblem({ ...base, crownShape: 1, crownHeight: 30 }) ?? "", /dome is .* high or less/);
  assert.match(pistonProblem({ ...base, crownShape: 1, crownDia: 68 }) ?? "", /crown shape is .* across or less/);
  assert.match(pistonProblem({ ...base, crownChamfer: 5 }) ?? "", /edge chamfer is/);
  assert.match(pistonProblem({ ...base, reliefDia: -1 }) ?? "", /relief's diameter is 0 \(auto\)/);
});
