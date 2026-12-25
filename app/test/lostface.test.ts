// A step whose face is gone says so in plain words, with no internal ids, and names Pick again only where the step offers it (`dec_broken_and_rolled_back_say_so`).
// Written to be run in a testing session; not run when written (`in_1773`).
import test from "node:test";
import assert from "node:assert/strict";
import { brokenError, plainError } from "../src/interaction/stepwords.ts";

/** every face-lost message of `interpreter.mjs` */
const LOST = [
  "face not found (x_s_100:side:d/e_001.s1 is not a face of the body any more)",
  "flat face not found (x_s_099:end is not a face of the body any more)",
  "round face not found (x_s_099:side:d/e_099.k is not a face of the body any more)",
  "face not found (the model changed since this step was made)",
  "round face not found (two walls are about as near to where it was: the model changed since this step was made)",
  "round face not found (two faces of the wall are equally near to where it was: the model changed since this step was made)",
  "round face not found (the model changed since this step was made)",
];
const PLAIN = "a face this step works on cannot be found on the body any more";
const DIVIDED = "a cut added earlier in the history divided this face again: choose the face again";

test("a lost face is said plainly, with no ids", () => {
  for (const why of LOST) assert.equal(plainError(why), PLAIN, why);
});

test("a broken step says how to put it right: Pick again only where the row has it", () => {
  for (const why of LOST) {
    assert.equal(brokenError(why, true), `${PLAIN} (an earlier step changed it): press Pick again, or change the earlier step back`);
    assert.equal(brokenError(why, false), `${PLAIN} (an earlier step changed it): delete this step and make it again, or change the earlier step back`);
  }
});

test("a face divided again names Pick again only where the row has it", () => {
  assert.equal(brokenError(DIVIDED, true), "a cut added earlier in the history divided this face again: press Pick again to choose the face");
  assert.equal(brokenError(DIVIDED, false), "a cut added earlier in the history divided this face again: delete this step and make it again"); // (a row with no Pick again never says to choose)
});
