// Dashed guides along one line are one guide (`in_2146`): two corners level with the pointer each gave a guide, dashed from its own end, and the dashes filled each other's gaps.
import test from "node:test";
import assert from "node:assert/strict";
import { mergeGuides } from "../src/interaction/tools.ts";
import type { Vec3 } from "../src/math/vec.ts";

test("guides on one line that overlap are one piece; lines that cross, and pieces apart, stay as they are (`in_2146`)", () => {
  const g = (a: Vec3, b: Vec3): [Vec3, Vec3] => [a, b];
  const one = mergeGuides([g([0, 5, 0], [10, 5, 0]), g([4, 5, 0], [10, 5, 0]), g([-3, 5, 0], [10, 5, 0])]);
  assert.equal(one.length, 1);
  const xs = one[0]!.map((p) => p[0]).sort((p, q) => p - q);
  assert.deepEqual(xs, [-3, 10]);
  const cross = mergeGuides([g([0, 5, 0], [10, 5, 0]), g([4, 0, 0], [4, 9, 0])]);
  assert.equal(cross.length, 2, "a level and an upright guide are two");
  const apart = mergeGuides([g([0, 5, 0], [2, 5, 0]), g([6, 5, 0], [9, 5, 0])]);
  assert.equal(apart.length, 2, "two pieces with a gap between stay two");
  assert.equal(mergeGuides([g([0, 5, 0], [10, 5, 0]), g([10, 5, 0], [0, 5, 0])]).length, 1, "the same line the other way round");
});
