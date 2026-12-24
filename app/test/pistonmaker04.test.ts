// The piston maker (`dec_piston_maker`), test 4 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import { kernel } from "../src/compiler/kernel/index.ts";
import assert from "node:assert/strict";
import { pistonProblem, pistonSteps } from "../src/operation/modelpiston.ts";
import { P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("numbers that make no piston are said, and a negative number is not auto", () => {
  assert.equal(pistonProblem(P()), null);
  assert.match(pistonProblem(P({ pinHeight: -1 })) ?? "", /pin height is 0 \(auto\) or more/);
  assert.match(pistonProblem(P({ ringHeight: -0.1 })) ?? "", /compression ring's height/);
  assert.match(pistonProblem(P({ pinHeight: 6 })) ?? "", /pin height is too small for the ring belt/);
  assert.match(pistonProblem(P({ skirtLen: 2 })) ?? "", /skirt below the pin is too short/);
  assert.match(pistonProblem(P({ bossGap: 1 })) ?? "", /gap between the pin bosses/);
  assert.match(pistonProblem(P({ pinLen: 5 })) ?? "", /long \(through both bosses/);
  assert.match(pistonProblem(P({ pinLen: 80 })) ?? "", /long \(through both bosses/);
  assert.match(pistonProblem(P({ bore: 8, pin: 2 })) ?? "", /bore must be 12|pin is/);
  assert.match(pistonProblem(P({ rings: 5 })) ?? "", /rings are 0 to 3/);
  assert.ok(!pistonSteps(P({ pinHeight: 6 })).ok, "and no piston is made of them");
});
