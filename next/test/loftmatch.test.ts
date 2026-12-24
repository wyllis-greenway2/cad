// The matching of a loft's sections (`engine/steps/loftmatch.ts`): pure, no kernel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchSections } from "../src/engine/steps/loftmatch.ts";
import type { RV3 } from "../src/geometry/vec.ts";

const square = (z: number): RV3[] => [[0, 0, z], [10, 0, z], [10, 10, z], [0, 10, z]];
const tri = (z: number): RV3[] => [[0, 0, z], [8, 0, z], [4, 6, z]];

test("[K97] loft sections are matched: refused in words, split to match, reversed, started further on", () => {
  const same = matchSections([square(0), square(5)]);
  assert.ok("sections" in same);
  assert.deepEqual(same.origin.map((o) => [o.line, o.half]), [[0, 0], [1, 0], [2, 0], [3, 0]]);
  const no = matchSections([square(0), tri(5)]);
  assert.ok("why" in no && /Split to match/.test(no.why) && /4, 3/.test(no.why));
  // split: the triangle's longest side (0 to 1, 8 long) is cut at its middle; the square is untouched
  const sp = matchSections([tri(0), square(5)], { split: true });
  assert.ok("sections" in sp);
  assert.deepEqual(sp.sections.map((s) => s.length), [4, 4]);
  assert.deepEqual(sp.sections[0]![1], [4, 0, 0], "cut at the middle of the longest side");
  assert.deepEqual(sp.origin.map((o) => [o.line, o.half]), [[0, 0], [0, 1], [1, 0], [2, 0]], "the second half of the cut side says so");
  // reverse: the first corner stays first and the others come the other way
  const rv = matchSections([square(0), square(5)], { rev: [true, false] });
  assert.ok("sections" in rv);
  assert.deepEqual(rv.sections[0]!.map((p) => [p[0], p[1]]), [[0, 0], [0, 10], [10, 10], [10, 0]]);
  assert.deepEqual(rv.origin.map((o) => o.line), [3, 2, 1, 0], "the side that follows corner 0 now is the line that ended there");
  // shift: starts further on, round past the last, for each section alone
  const sh = matchSections([square(0), square(5)], { shift: [1, 5] });
  assert.ok("sections" in sh);
  assert.deepEqual(sh.sections[0]![0], [10, 0, 0]);
  assert.deepEqual(sh.sections[1]![0], [10, 0, 5], "5 is round to 1");
  assert.deepEqual(sh.origin.map((o) => o.line), [1, 2, 3, 0]);
});
