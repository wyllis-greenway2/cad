import { test } from "node:test";
import assert from "node:assert/strict";
import { clearOfNumbers, type Box } from "../src/interaction/sketchnames.ts";

const name: Box = [600, 230, 700, 250];
const clear = (d: [number, number], avoid: Box[]) => avoid.every((r) => name[2] + d[0] <= r[0] || name[0] + d[0] >= r[2] || name[3] + d[1] <= r[1] || name[1] + d[1] >= r[3]);

test("a sketch's name that no number lies on stays where it is", () => {
  assert.deepEqual(clearOfNumbers(name, [[600, 100, 700, 120]]), [0, 0]);
});

test("a sketch's name under a number moves off it, the shortest way that is not up", () => {
  for (const avoid of [[[607, 215, 674, 240]], [[690, 225, 760, 260]], [[607, 238, 674, 264], [607, 270, 674, 296]]] as Box[][]) {
    const d = clearOfNumbers(name, avoid);
    assert.ok(clear(d, avoid), JSON.stringify(d));
    assert.ok(d[1] >= 0);
  }
  assert.deepEqual(clearOfNumbers(name, [[690, 225, 760, 260]]), [-14, 0]);
});
