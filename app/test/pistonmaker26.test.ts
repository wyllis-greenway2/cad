// The piston maker (`dec_piston_maker`), test 26 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import { kernel } from "../src/compiler/kernel/index.ts";
import assert from "node:assert/strict";
import { pistonGeometry, pistonSteps } from "../src/operation/modelpiston.ts";
import { bodies, P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the scoop builds with the arch and the round bosses", () => {
  const all = { ...P({ bore: 68, pin: 18 }), pinFlat: 3 }, bs = bodies(pistonSteps(all));
  assert.ok(pistonGeometry(all).arch.on && pistonGeometry(all).round.on && bs.length >= 1 && bs.every((b) => b.volume > 0), "the scoop builds with the arch and the round bosses");
});
