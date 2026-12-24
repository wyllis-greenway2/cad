// The piston maker (`dec_piston_maker`), test 8 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import { kernel } from "../src/compiler/kernel/index.ts";
import assert from "node:assert/strict";
import { pistonGeometry, pistonProblem, pistonSteps } from "../src/operation/modelpiston.ts";
import { bodies, P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the pin is held by circlips: a groove in the pin bore near each face, a ring in each, the pin ends short of them", () => {
  const base = P({ bore: 68, pin: 18 }), g = pistonGeometry(base), c = g.clip!;
  assert.ok(c, "circlips are the default");
  assert.ok(Math.abs(c.width - 1.08) < 1e-9 && Math.abs(c.depth - 0.504) < 1e-9 && Math.abs(c.z - (g.outerZ(c.bore + c.depth) - 1 - 1.08)) < 1e-9, "the groove: 0.06 and 0.028 of the pin, 1 mm from the face where the groove is widest");
  assert.ok(Math.abs(g.pinHalf - (c.z - 0.1)) < 1e-9, "the pin ends 0.1 mm short of the groove");
  for (const y of [0, 3, 6, c.bore + c.depth]) assert.ok(c.z + c.width + 1 <= g.outerZ(y) + 1e-9 || y < c.bore + c.depth - 1e-9 && c.z + c.width + 1 <= g.outerZ(c.bore + c.depth) + 1e-9, `the groove stays inside the skirt's face at y = ${y}: it was breaking out at its sides`);
  assert.ok(c.z + c.width + 1 <= g.outerZ(c.bore + c.depth) + 1e-9, "the groove's outer face is 1 mm inside the skirt where the groove is widest");
  assert.ok(c.inner < 9 && c.outer < c.bore + c.depth, "the circlip reaches in over the pin's end and stays inside its groove");
  const bs = bodies(pistonSteps(base)).sort((a, b) => b.volume - a.volume);
  assert.equal(bs.length, 4);
  const clipVol = Math.PI * (c.outer ** 2 - c.inner ** 2) * c.thick;
  assert.ok(Math.abs(bs[2]!.volume - clipVol) / clipVol < 0.001 && Math.abs(bs[3]!.volume - clipVol) / clipVol < 0.001, `each circlip is ${clipVol.toFixed(2)} mm3: ${bs[2]!.volume.toFixed(2)}, ${bs[3]!.volume.toFixed(2)}`);
  const pin = bs[1]!;
  assert.ok(Math.abs(pin.bbox.max[0]! - pin.bbox.min[0]! - 2 * g.pinHalf) < 0.01, "the pin's length is the shorter one (the pin lies along the model's x here)");
  // without circlips: two bodies, the longer pin, and more metal in the piston (no grooves)
  const none = pistonGeometry({ ...base, retention: 0 });
  assert.equal(none.clip, null);
  assert.ok(none.pinHalf > g.pinHalf, "no circlips: the pin runs the whole way");
  const bn = bodies(pistonSteps({ ...base, retention: 0 })).sort((a, b) => b.volume - a.volume);
  assert.equal(bn.length, 2, "no circlips, no ring bodies");
  const grooves = 2 * Math.PI * ((c.bore + c.depth) ** 2 - c.bore ** 2) * c.width;
  assert.ok(Math.abs((bn[0]!.volume - bs[0]!.volume) - grooves) / grooves < 0.01, `the grooves take ${grooves.toFixed(2)} mm3 out of the piston: ${(bn[0]!.volume - bs[0]!.volume).toFixed(2)}`);
  assert.match(pistonProblem(P({ retention: 2 })) ?? "", /retention is 0/);
  assert.match(pistonProblem({ ...base, pinLen: 2 * c.z + 4 }) ?? "", /too long for the circlips/);
  assert.match(pistonProblem({ ...base, clipEdge: 0.2 }) ?? "", /0.5 mm or more/);
  assert.match(pistonProblem({ ...base, clipWidth: 26 }) ?? "", /no room for the pin between the bosses/);
});
