// The piston maker (`dec_piston_maker`), test 17 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { run } from "../src/interaction/session.ts";
import { pistonGeometry, pistonProblem, pistonSteps, pistonVolumes } from "../src/operation/modelpiston.ts";
import { bodies, P, section } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the scoop: a flat floor round the pin with a curved end above and below that runs out to the skirt's face; the volume is the worked-out one", () => {
  const base = P({ bore: 68, pin: 18, skirtStyle: 0, pinFlat: 0 }), sq = { ...base, pinFlat: 1 }, sc = { ...base, pinFlat: 3 }, g = pistonGeometry(sc);
  assert.ok(g.flat.on && g.flat.scoop && g.flat.x1 > 11 && -g.flat.x0 > 11, `the scoop runs from ${g.flat.x0.toFixed(1)} to ${g.flat.x1.toFixed(1)}`);
  assert.equal(pistonProblem(sc), null);
  const sS = section(sc), floor = sS(g.sk + 9 + 0.5, 0).slice(-1)[0]!, mid = sS(g.sk + (9 + 1 + g.flat.x1) / 2, 0).slice(-1)[0]!, lowMid = sS(g.sk - (9 + 1 + -g.flat.x0) / 2, 0).slice(-1)[0]!;
  assert.ok(Math.abs(floor - g.flat.z) < 0.05 && mid > g.flat.z + 0.1 && mid < g.rzPin + 0.05 && lowMid > g.flat.z + 0.1 && lowMid < g.rzPin + 0.05, `floor ${floor.toFixed(2)}, up ${mid.toFixed(2)}, down ${lowMid.toFixed(2)}, flat ${g.flat.z.toFixed(2)}`);
  const vs = bodies(pistonSteps(sq)).sort((a, b) => b.volume - a.volume)[0]!.volume, vc = bodies(pistonSteps(sc)).sort((a, b) => b.volume - a.volume)[0]!.volume;
  const expect = pistonVolumes(sq).cup - pistonVolumes(sc).cup;
  assert.ok(expect > 100 && Math.abs((vs - vc) - expect) / expect < 0.03, `the scoop's volume against the flat: kernel ${(vs - vc).toFixed(1)}, worked out ${expect.toFixed(1)}`);
  assert.match(pistonProblem({ ...sc, scoopRun: 40 }) ?? "", /scoop's run/);
});
