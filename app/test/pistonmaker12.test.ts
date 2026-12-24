// The piston maker (`dec_piston_maker`), test 12 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { pistonGeometry, pistonSteps, pistonVolumes } from "../src/operation/modelpiston.ts";
import { bodies, P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the skirt is oval and tapered by default: narrower along the pin and at the top, the foot's radius is the sized one, and Round is the plain cylinder", () => {
  const base = P({ bore: 68, pin: 18, skirtStyle: 0, pinFlat: 0 }), g = pistonGeometry(base);
  assert.ok(Math.abs(g.oval - 0.068) < 1e-9 && Math.abs(g.taper - 0.0007 * 68) < 1e-9 && Math.abs(g.chamfer - 0.272) < 1e-9, "auto: 0.001, 0.0007 and 0.004 of the bore");
  assert.ok(Math.abs(g.rt - (g.rp - g.taper / 2)) < 1e-9 && g.rt < g.rp, "the top of the skirt is narrower than the foot, whose radius is the bore less the room");
  assert.ok(g.radiusAt(-g.sk) === g.rp && Math.abs(g.radiusAt(g.ch - g.belt.length) - g.rt) < 1e-9, "the radius runs from the foot's to the top's");
  assert.ok(g.rzPin <= g.rp - g.oval / 2 + 1e-12 && g.rzPin > g.rt - 1e-9 - g.oval, "the skirt's outer face at the pin");
  const round = pistonGeometry({ ...base, skirtShape: 0 });
  assert.ok(round.oval === 0 && round.taper === 0 && round.rt === round.rp && round.rzPin === round.rp, "Round: no oval, no taper");
  // the kernel: the piston is narrower along the pin by the oval and as wide as the bore across the thrust
  const b1 = bodies(pistonSteps(base)).sort((a, b) => b.volume - a.volume)[0]!, b0 = bodies(pistonSteps({ ...base, skirtShape: 0 })).sort((a, b) => b.volume - a.volume)[0]!;
  assert.ok(Math.abs(b1.bbox.max[1]! - b1.bbox.min[1]! - 2 * g.rp) < 0.005 && Math.abs(b0.bbox.max[1]! - b0.bbox.min[1]! - 2 * g.rp) < 0.005, "across the thrust: the bore less the room, both");
  assert.ok(Math.abs(b1.bbox.max[0]! - b1.bbox.min[0]! - (2 * g.rp - g.oval)) < 0.005 && Math.abs(b0.bbox.max[0]! - b0.bbox.min[0]! - 2 * g.rp) < 0.005, "along the pin: narrower by the oval (the pin lies along the model's z, the world's x here)");
  assert.ok(b1.volume < b0.volume, "less metal");
  const v = pistonVolumes(base, g).cup, v0 = pistonVolumes({ ...base, skirtShape: 0 }).cup;
  assert.ok(Math.abs(b1.volume - v) / v < 0.0015 && Math.abs(b0.volume - v0) / v0 < 0.0015, `the worked-out volumes: ${b1.volume.toFixed(1)} against ${v.toFixed(1)}, round ${b0.volume.toFixed(1)} against ${v0.toFixed(1)}`);
  assert.ok(Math.abs((v0 - v) - (b0.volume - b1.volume)) < 6, `what oval and taper take off: ${(v0 - v).toFixed(2)} worked out, ${(b0.volume - b1.volume).toFixed(2)} in the kernel (mm3)`);
});
