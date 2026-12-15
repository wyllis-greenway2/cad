// The piston maker (`dec_piston_maker`), test 20 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { pistonGeometry, pistonSteps, pistonVolumes, pistonExtent } from "../src/operation/modelpiston.ts";
import { bodies, P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("the crown: a dome rises above the flat crown, a dish and a bowl go down into it; the pin height stays the distance to the flat edge; the volumes are the worked-out ones", () => {
  const base = P({ bore: 68, pin: 18 }), g = pistonGeometry(base), flat = bodies(pistonSteps(base)).sort((a, b) => b.volume - a.volume)[0]!;
  assert.equal(g.cr.shape, 0);
  assert.ok(Math.abs(flat.bbox.max[2]! - (g.sk + g.ch)) < 0.01, "flat: the top is at the pin height above the foot");
  assert.ok(Math.abs(g.cr.edge - 0.272) < 1e-9, "the edge chamfer: 0.004 of the bore");
  for (const shape of [1, 2, 3]) {
    const spec = { ...base, crownShape: shape }, gs = pistonGeometry(spec), cup = bodies(pistonSteps(spec)).sort((a, b) => b.volume - a.volume)[0]!;
    const want = pistonVolumes(spec, gs).cup;
    assert.ok(Math.abs(cup.volume - want) / want < 0.0015, `shape ${shape}: the kernel's ${cup.volume.toFixed(1)} mm3, worked out ${want.toFixed(1)}`);
    const top = g.sk + g.ch;
    if (shape === 1) { assert.ok(Math.abs(cup.bbox.max[2]! - (top + gs.cr.height)) < 0.02 && Math.abs(gs.cr.height - 0.04 * 68) < 1e-9, `a dome ${gs.cr.height.toFixed(2)} mm high`); assert.ok(cup.volume > flat.volume, "more metal"); }
    else { assert.ok(Math.abs(cup.bbox.max[2]! - top) < 0.02, "the dish and the bowl stay under the flat edge"); assert.ok(cup.volume < flat.volume, "less metal"); }
  }
  assert.ok(Math.abs(pistonGeometry({ ...base, crownShape: 2 }).cr.height - 0.03 * 68) < 1e-9 && Math.abs(pistonGeometry({ ...base, crownShape: 3 }).cr.height - 0.04 * 68) < 1e-9 && Math.abs(pistonGeometry({ ...base, crownShape: 3 }).cr.radius - 0.3 * 68) < 1e-9, "the auto sizes");
  assert.equal(pistonGeometry({ ...base, crownShape: 1, crownHeight: 4, crownDia: 40 }).cr.height, 4, "typed");
  assert.equal(pistonExtent({ ...base, crownShape: 1 }).height, g.sk + g.ch + 0.04 * 68, "the extent counts the dome");
});
