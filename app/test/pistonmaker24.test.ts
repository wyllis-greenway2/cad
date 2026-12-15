// The piston maker (`dec_piston_maker`), test 24 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { pistonGeometry, pistonProblem, pistonSteps, pistonVolumes } from "../src/operation/modelpiston.ts";
import { bodies, P, section } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the pin bosses are round and ribbed by default: lighter than block pads; the volumes are the worked-out ones; a section above the boss shows only the rib", () => {
  const base = P({ bore: 68, pin: 18, skirtStyle: 0, pinFlat: 0 }), g = pistonGeometry(base), gb = pistonGeometry({ ...base, bossShape: 0 });
  assert.ok(g.round.on && !gb.round.on && Math.abs(g.round.r - g.shell.boss) < 1e-9 && Math.abs(g.round.rib - 0.8 * g.shell.wall) < 1e-9, "round by default: the boss's radius round the pin, the rib 0.8 of the wall");
  assert.equal(pistonGeometry({ ...base, ribWidth: 3 }).round.rib, 3, "typed");
  assert.ok(g.ch >= Math.max(g.belt.length, g.shell.crown) + g.shell.boss + 0.5 - 1e-9, "the pin height leaves room for the boss under the ring belt");
  const round = bodies(pistonSteps(base)).sort((a, b) => b.volume - a.volume)[0]!.volume, block = bodies(pistonSteps({ ...base, bossShape: 0 })).sort((a, b) => b.volume - a.volume)[0]!.volume;
  assert.ok(round < block - 1000, `round bosses are lighter: ${round.toFixed(0)} against ${block.toFixed(0)} mm3`);
  for (const [name, spec, v] of [["round", base, round], ["block", { ...base, bossShape: 0 }, block]] as const) { const want = pistonVolumes(spec).cup; assert.ok(Math.abs(v - want) / want < 0.0015, `${name}: the kernel's ${v.toFixed(1)} mm3, worked out ${want.toFixed(1)}`); }
  const wide = pistonGeometry({ ...base, ribWidth: 6 }), v6 = bodies(pistonSteps({ ...base, ribWidth: 6 })).sort((a, b) => b.volume - a.volume)[0]!.volume;
  assert.ok(v6 > round && Math.abs(v6 - pistonVolumes({ ...base, ribWidth: 6 }, wide).cup) / v6 < 0.0015, "a thicker rib: more metal, still the worked-out volume");
  // a section just above the boss, at the height of the rib alone: along the pin's axis the rib is there (the metal from the gap to the wall); 40 degrees off, there is nothing inside the wall (a block pad would fill it)
  const zq = g.sk + g.round.r + 0.8, rd = section(base), blk = section({ ...base, bossShape: 0 });
  assert.ok(rd(zq, 0).length >= 2 && Math.abs(rd(zq, 0)[0]! - g.zoff) < 0.05, `the rib along the pin's axis from the gap: ${rd(zq, 0).map((v) => v.toFixed(2))}`);
  assert.ok(rd(zq, 45).length === 2 && blk(zq, 45).length === 4 && Math.abs(rd(zq, 45)[0]! - g.shell.inner) < 0.6, "45 degrees off the pin's axis a round boss has only the wall there, a block pad fills the way");
  assert.ok(rd(zq, 20).length === 2 && blk(zq, 20).length >= 2, "the section is the wall at 20 degrees round boss");
  assert.match(pistonProblem({ ...base, bossShape: 2 }) ?? "", /block pads \(0\) or round with a rib \(1\)/);
  assert.match(pistonProblem({ ...base, ribWidth: 0.2 }) ?? "", /rib is 0.5 to/);
  assert.match(pistonProblem({ ...base, ribWidth: -1 }) ?? "", /rib's thickness is 0 \(auto\)/);
});
