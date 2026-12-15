// The piston maker (`dec_piston_maker`), test 18 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { pistonGeometry, pistonProblem, pistonSteps, pistonVolumes } from "../src/operation/modelpiston.ts";
import { bodies, P, section } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the flats round the pin: the skirt's face ends on a flat at each side of the pin; the circlip groove is placed from the flat; the volume is the worked-out one", () => {
  const base = P({ bore: 68, pin: 18, skirtStyle: 0, pinFlat: 0 }), flat = { ...base, pinFlat: 1 }, g0 = pistonGeometry(base), g = pistonGeometry(flat);
  assert.ok(g.flat.on && !g0.flat.on && Math.abs(g.flat.z - (g.rzPin - 0.02 * 68)) < 1e-9 && Math.abs(g.flat.yf - (g.shell.boss + 1)) < 1e-9, "the auto flat: 0.02 of the bore deep, the boss and a millimetre wide");
  assert.ok(g.clip!.z < g0.clip!.z && Math.abs(g.clip!.z - (Math.min(g.outerZ(g.clip!.bore + g.clip!.depth)) - 1 - g.clip!.width)) < 1e-9 && g.outerZ(0) === g.flat.z, "the circlip groove is placed from the flat, and the pin is shorter");
  assert.ok(g.pinHalf < g0.pinHalf, "the pin is shorter");
  const sq = pistonGeometry(flat).pinHalf, zq = g.sk + 18 / 2 + 2.5; // (a plane just above the pin's bore, in the flat's height)
  const noFlat = section(base), withFlat = section(flat);
  const out0 = noFlat(zq, 0).slice(-1)[0]!, out1 = withFlat(zq, 0).slice(-1)[0]!;
  assert.ok(out0 > g.rzPin - 0.2 && Math.abs(out1 - g.flat.z) < 0.05, `along the pin's axis the skirt's face is at ${out0.toFixed(2)} without the flat, at ${out1.toFixed(2)} with it (the flat at ${g.flat.z.toFixed(2)})`);
  void sq;
  const above = g.sk + g.ch - g.skirtTop + 1; // (a plane inside the ring belt: the flat does not reach it)
  assert.ok(Math.abs(withFlat(above, 0).slice(-1)[0]! - noFlat(above, 0).slice(-1)[0]!) < 0.05, "the ring belt is round above the flat");
  const v0 = bodies(pistonSteps(base)).sort((a, b) => b.volume - a.volume)[0]!.volume, v1 = bodies(pistonSteps(flat)).sort((a, b) => b.volume - a.volume)[0]!.volume;
  const expect = pistonVolumes(base).cup - pistonVolumes(flat).cup;
  assert.ok(Math.abs((v0 - v1) - expect) / expect < 0.06 && v0 - v1 > 50, `the flats take ${(v0 - v1).toFixed(1)} mm3 in the kernel, ${expect.toFixed(1)} worked out (the groove moves too)`);
  assert.equal(pistonGeometry({ ...flat, flatDepth: 3 }).flat.z, g.rzPin - 3, "typed depth");
  assert.equal(pistonGeometry({ ...flat, flatWidth: 30 }).flat.yf, 15, "typed width");
  assert.match(pistonProblem({ ...flat, flatDepth: 30 }) ?? "", /flat is too deep/);
  assert.match(pistonProblem({ ...flat, flatWidth: 12 }) ?? "", /narrower than the pin bore/);
  assert.match(pistonProblem({ ...base, pinFlat: 4 }) ?? "", /flats are 0 \(none\), 1 \(flat\), 2 \(flat with a ramp\) or 3 \(scoop\)/);
  assert.match(pistonProblem({ ...flat, flatDepth: -1 }) ?? "", /flat's depth is 0 \(auto\)/);
});
