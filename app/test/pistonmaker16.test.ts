// The piston maker (`dec_piston_maker`), test 16 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { pistonGeometry, pistonProblem, pistonSteps, pistonVolumes } from "../src/operation/modelpiston.ts";
import { bodies, P, section } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the flat with a ramp: its top angles out to the skirt's face before the ring belt; the volume is the worked-out one", () => {
  const base = P({ bore: 68, pin: 18, skirtStyle: 0, pinFlat: 0 }), sq = { ...base, pinFlat: 1 }, ramp = { ...base, pinFlat: 2 }, g = pistonGeometry(ramp), gs = pistonGeometry(sq);
  assert.ok(g.flat.on && g.flat.xa < g.flat.x1 - 1 && Math.abs((g.rzPin - g.flat.z) / (g.flat.x1 - g.flat.xa) - g.flat.tan) < 1e-9, "the ramp is 30 degrees and reaches the face at the flat's end");
  assert.equal(pistonProblem(ramp), null);
  const sqS = section(sq), rS = section(ramp), mid = g.sk + (g.flat.xa + g.flat.x1) / 2;
  assert.ok(sqS(mid, 0).slice(-1)[0]! < gs.flat.z + 0.05 && rS(mid, 0).slice(-1)[0]! > g.flat.z + 0.2 && rS(mid, 0).slice(-1)[0]! < g.rzPin, "half way up the ramp the face is between the flat and the skirt's face");
  assert.ok(Math.abs(rS(g.sk + g.flat.xa - 0.3, 0).slice(-1)[0]! - g.flat.z) < 0.05, `below the ramp the flat is flat`);
  const vs = bodies(pistonSteps(sq)).sort((a, b) => b.volume - a.volume)[0]!.volume, vr = bodies(pistonSteps(ramp)).sort((a, b) => b.volume - a.volume)[0]!.volume;
  const expect = pistonVolumes(sq).cup - pistonVolumes(ramp).cup;
  assert.ok(vr > vs && Math.abs((vr - vs) - expect) / expect < 0.1, `the ramp leaves ${(vr - vs).toFixed(1)} mm3 more in the kernel, ${expect.toFixed(1)} worked out`);
  assert.match(pistonProblem({ ...ramp, flatRamp: 85 }) ?? "", /ramp's angle/);
});
