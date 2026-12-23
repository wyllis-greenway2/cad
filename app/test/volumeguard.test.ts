// The mesh volume of a body and its integral volume agree for a sound body (`volumesAgree`): the guard that stops a region round with a badly meshed face from being shown (the gear's 0.3 round before the corner patch: 0.33 per cent apart).
import test from "node:test";
import assert from "node:assert/strict";
import { makeBox, makeSphere, makeCylinder, measureVolume } from "replicad";
import { kernel } from "../src/compiler/kernel/index.ts";
// @ts-ignore (the interpreter is plain JavaScript)
import { meshVolume, volumesAgree, VOLUME_AGREE } from "../src/compiler/kernel/occt/interpreter.mjs";

await kernel.init();

test("a box, a sphere and a cylinder: the mesh volume is the integral volume, so the guard lets them through", () => {
  for (const b of [makeBox([0, 0, 0], [10, 20, 30]), makeSphere(7), makeCylinder(5, 12)]) {
    const a = measureVolume(b);
    assert.ok(Math.abs(meshVolume(b) - a) <= VOLUME_AGREE * a, `mesh ${meshVolume(b)} against ${a}`);
    assert.ok(volumesAgree(b));
  }
});

test("a body that is cut and filled many times still agrees with itself", () => {
  let b = makeBox([0, 0, 0], [40, 40, 10]);
  for (let k = 0; k < 6; k++) b = b.cut(makeCylinder(2, 12, [5 + k * 6, 20, -1]));
  assert.ok(volumesAgree(b));
});
