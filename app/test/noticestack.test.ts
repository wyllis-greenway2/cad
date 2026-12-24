import { test } from "node:test";
import assert from "node:assert/strict";
import { createStack, openFor } from "../src/interaction/noticestack.ts";
import type { Notice } from "../src/interaction/notice.ts";

const said = (text: string, more: Partial<Notice> = {}): Notice => ({ kind: "status", text, ...more });
const texts = (l: Notice[]): string[] => l.map((n) => n.text);

test("the newest message stands open, then folds behind the button, which opens all that hold (`in_3190`)", () => {
  const s = createStack(), a = said("saved"), b = said("linked");
  assert.deepEqual(texts(s.fold([a], 0).shown), ["saved"]);
  assert.deepEqual(texts(s.fold([a, b], 1000).shown), ["linked"]);
  const later = s.fold([a, b], 1000 + openFor("linked"));
  assert.deepEqual(later.shown, []);
  assert.equal(later.button, true);
  s.toggle([a, b]);
  assert.deepEqual(texts(s.fold([a, b], 60000).shown), ["saved", "linked"]);
});

test("a lesson's line does not fold (`in_3020`)", () => {
  const s = createStack(), line = said("press the button", { lesson: true });
  s.fold([line], 0);
  assert.deepEqual(texts(s.fold([line], 1e9).shown), ["press the button"]);
});

test("words said again are open again", () => {
  const s = createStack(), a = said("nothing to delete");
  s.fold([a], 0);
  s.again(a.text);
  assert.deepEqual(texts(s.fold([a], 100000).shown), ["nothing to delete"]);
});
