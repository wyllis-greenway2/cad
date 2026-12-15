// The piston maker (`dec_piston_maker`), test 3 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import { kernel } from "../src/compiler/kernel/index.ts";
import assert from "node:assert/strict";
import { PISTON_START, pistonGeometry, pistonSteps } from "../src/operation/modelpiston.ts";
import { P, volumes } from "./helpers/pistonbuild.ts";

await kernel.init();

test("a number typed as what auto works out is the same piston as auto; a different one moves just that thing", () => {
  const g = pistonGeometry(P({ bore: 68, pin: 18 })), base = P({ bore: 68, pin: 18 }), v0 = volumes(pistonSteps(base));
  const same = (o: Partial<typeof PISTON_START>): void => { const v = volumes(pistonSteps({ ...base, ...o })); assert.ok(Math.abs(v[0]! - v0[0]!) < 1e-6 && Math.abs(v[1]! - v0[1]!) < 1e-6, `${JSON.stringify(o)} should change nothing`); };
  same({ pinHeight: g.ch });
  same({ skirtLen: g.sk });
  same({ pinLen: 2 * g.pinHalf });
  same({ ringHeight: 1.5 });
  same({ oilRingHeight: 2.5 });
  same({ ringRadial: 68 / 22 });
  same({ land: 1.6 * 1.5 });
  same({ backRoom: 0.45 });
  same({ drainDia: 0.03 * 68 });
  same({ bossGap: 2 * g.zoff });
  same({ bossReach: g.shell.wall });
  // and a different one: the geometry follows
  assert.ok(Math.abs(pistonGeometry({ ...base, pinHeight: 40 }).ch - 40) < 1e-9 && pistonGeometry({ ...base, pinHeight: 40 }).ch !== g.ch, "the pin height typed");
  assert.equal(pistonGeometry({ ...base, skirtLen: 30 }).sk, 30);
  assert.equal(pistonGeometry({ ...base, ringHeight: 2 }).belt.grooves[0]!.height, 2 + base.ringSide);
  assert.equal(pistonGeometry({ ...base, oilRingHeight: 3 }).belt.grooves[2]!.height, 3 + base.ringSide);
  assert.ok(Math.abs(pistonGeometry({ ...base, ringRadial: 3, backRoom: 1 }).belt.depth - 4) < 1e-9, "the depth is the radial width and the back room");
  assert.ok(Math.abs(pistonGeometry({ ...base, land: 4 }).belt.grooves[1]!.top - pistonGeometry({ ...base, land: 4 }).belt.grooves[0]!.top - (1.5 + base.ringSide) - 4) < 1e-9, "the land between rings");
  assert.equal(pistonGeometry({ ...base, bossGap: 20 }).zoff, 10);
  assert.ok(Math.abs(pistonGeometry({ ...base, bossReach: 5 }).shell.boss - (9 + base.pinFit / 2 + 5)) < 1e-9, "the boss reach");
  assert.ok(Math.abs(pistonGeometry({ ...base, drainDia: 1.2 }).drainR - 0.6) < 1e-9, "the drain hole diameter");
  assert.equal(pistonGeometry({ ...base, pinLen: 40 }).pinHalf, 20);
  // a typed ring height takes room: the volume of the piston changes (a different groove)
  assert.ok(Math.abs(volumes(pistonSteps({ ...base, ringHeight: 2 }))[0]! - v0[0]!) > 1, "a taller ring groove removes more metal");
});
