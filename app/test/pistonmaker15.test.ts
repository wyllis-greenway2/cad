// The piston maker (`dec_piston_maker`), test 15 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { pistonGeometry, pistonProblem, pistonSteps, pistonVolumes } from "../src/operation/modelpiston.ts";
import { bodies, P, section } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the arched cutaway: the skirt is cut away at the sides of the pin in an arch and the ears on the thrust sides reach down; a section shows it; the volume is the worked-out one", () => {
  const base = P({ bore: 68, pin: 18, skirtShape: 0, skirtLen: 40, skirtStyle: 0, pinFlat: 0 }), arched = { ...base, skirtStyle: 1 }, g = pistonGeometry(arched);
  assert.ok(Math.abs(g.wedge - (50 * Math.PI) / 180) < 1e-9 && g.arch.on && Math.abs(g.arch.w - g.rp * Math.sin(g.wedge)) < 1e-9, "80 degrees a pad: the arch is as wide at the foot as the pads leave");
  assert.ok(Math.abs(g.arch.h - (40 - g.shell.boss - 0.3)) < 1e-9, "auto height: up to just below the bosses");
  assert.equal(pistonGeometry({ ...arched, archHeight: 10 }).arch.h, 10);
  assert.equal(pistonGeometry(base).arch.on, false, "full: no arch");
  const full = section(base), cut = section(arched);
  for (const dz of [1, g.arch.h / 2, g.arch.h - 1]) {
    assert.equal(full(dz, 0).length > 0, true, "full: the wall at the pin's sides");
    assert.equal(cut(dz, 0).length, 0, `arched, ${dz.toFixed(1)} mm above the foot: nothing on the pin's axis: the wall is cut away`);
    assert.ok(cut(dz, 90).length > 0 && Math.abs(cut(dz, 90).slice(-1)[0]! - g.rp) < 0.05, "and the ear stands on the thrust side");
  }
  const above = g.arch.h + 2;
  assert.ok(cut(above, 0).length > 0, "above the arch the wall is there");
  const fv = bodies(pistonSteps(base)).sort((a, b) => b.volume - a.volume)[0]!.volume, av = bodies(pistonSteps(arched)).sort((a, b) => b.volume - a.volume)[0]!.volume;
  const expect = pistonVolumes(base).cup - pistonVolumes(arched).cup;
  assert.ok(Math.abs((fv - av) - expect) / expect < 0.03 && fv - av > 1000, `the arch takes ${(fv - av).toFixed(1)} mm3 in the kernel, ${expect.toFixed(1)} worked out`);
  const tallArch = pistonGeometry({ ...arched, padAngle: 140, archHeight: 22 }), wideV = bodies(pistonSteps({ ...arched, padAngle: 140, archHeight: 22 })).sort((a, b) => b.volume - a.volume)[0]!.volume;
  const wantTall = pistonVolumes(base).cup - pistonVolumes({ ...arched, padAngle: 140, archHeight: 22 }).cup;
  assert.ok(tallArch.arch.h >= tallArch.arch.w * 0 && Math.abs((fv - wideV) - wantTall) / wantTall < 0.03, `a narrow tall arch (straight sides, a semicircular top): ${(fv - wideV).toFixed(1)} against ${wantTall.toFixed(1)}`);
  assert.match(pistonProblem({ ...arched, archHeight: 30 }) ?? "", /the arch reaches the pin bosses/);
  assert.match(pistonProblem({ ...arched, archHeight: 1 }) ?? "", /the arch is 2 mm high or more/);
  assert.match(pistonProblem({ ...base, skirtStyle: 1, skirtLen: 10, padAngle: 70 }) ?? "", /arch is 2 mm high or more/);
  assert.equal(pistonProblem({ ...base, skirtStyle: 1, skirtLen: 10 }), null, "on by default and left out where there is no room: a skirt too short for an arch is a full skirt");
  assert.equal(pistonGeometry({ ...base, skirtStyle: 1, skirtLen: 10 }).arch.on, false);
  assert.match(pistonProblem({ ...base, skirtStyle: 1, padAngle: 10 }) ?? "", /a pad spans 30 to 150 degrees/);
  assert.match(pistonProblem({ ...base, skirtStyle: 3 }) ?? "", /full \(0\), two arched pads \(1\)/);
  assert.match(pistonProblem({ ...arched, archHeight: -1 }) ?? "", /arch's height is 0 \(auto\)/);
});
