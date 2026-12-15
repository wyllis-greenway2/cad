// The piston maker (`dec_piston_maker`), test 25 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import { kernel } from "../src/compiler/kernel/index.ts";
import assert from "node:assert/strict";
import { pistonGeometry, pistonProblem } from "../src/operation/modelpiston.ts";
import { P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the arched skirt and the flats are on by default and left out where there is no room; numbers typed for them are held to", () => {
  const usual = pistonGeometry(P()), gx = pistonGeometry(P({ bore: 68, pin: 18 }));
  assert.ok(P().skirtStyle === 1 && P().pinFlat === 2, "on by default");
  assert.ok(gx.arch.on && gx.flat.on && gx.arch.fits && gx.flat.fits, "a GX160's piston has both");
  assert.ok(usual.arch.on && usual.flat.on, "and the usual small piston");
  const tiny = pistonGeometry(P({ bore: 15, pin: 4 }));
  assert.equal(pistonProblem(P({ bore: 15, pin: 4 })), null, "a small piston is made");
  assert.ok(!tiny.arch.on || tiny.arch.fits, "an arch only where it fits");
  assert.equal(pistonProblem(P({ bore: 15, pin: 4, archHeight: 9 })) === null, !(pistonGeometry(P({ bore: 15, pin: 4, archHeight: 9 })).arch.on && !pistonGeometry(P({ bore: 15, pin: 4, archHeight: 9 })).arch.fits), "a typed arch that does not fit is refused");
});
