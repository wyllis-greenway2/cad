import { test } from "node:test";
import assert from "node:assert/strict";
import { createDismissal, createStack, saysAgain, openFor } from "../src/interaction/noticestack.ts";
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

test("the cross dismisses a message that only informs, until it is said again; an older one does not come up in its place (`in_3488`)", () => {
  const s = createStack(), a = said("linked"), b = said("saved");
  s.fold([a], 0);
  s.fold([a, b], 1000);
  s.dismiss(b, [a, b]);
  const f = s.fold([a, b], 1100);
  assert.deepEqual(f.shown, []);
  assert.equal(f.button, true); // (the older one, not dismissed, is still behind the button)
  s.toggle([a, b]);
  assert.deepEqual(texts(s.fold([a, b], 1200).shown), ["linked"]);
  s.toggle([a, b]);
  s.again(b.text);
  assert.deepEqual(texts(s.fold([a, b], 1300).shown), ["saved"]);
});

test("a dismissed message with nothing else leaves no message button", () => {
  const s = createStack(), a = said("saved");
  s.fold([a], 0);
  s.dismiss(a, [a]);
  const f = s.fold([a], 10);
  assert.deepEqual([f.shown, f.button], [[], false]);
});

test("a lesson's words and a message with a button are put away behind the message button, and it brings them back", () => {
  const s = createStack(), line = said("press the button", { lesson: true }), save = said("not saved", { action: { label: "Save", title: "Save", pulse: "warn" } });
  s.fold([line, save], 0);
  s.dismiss(line, [line, save]);
  s.dismiss(save, [line, save]);
  const f = s.fold([line, save], 10);
  assert.deepEqual([f.shown, f.button, f.warn], [[], true, true]);
  s.toggle([line, save]);
  assert.deepEqual(texts(s.fold([line, save], 20).shown), ["press the button", "not saved"]);
});

test("a put away lesson line stays away while a refusal stands in its place, and the next words of the lesson show", () => {
  const s = createStack(), line = said("press the button", { lesson: true }), no = said("cannot do that");
  s.fold([line], 0);
  s.dismiss(line, [line]);
  s.fold([no], 10);
  assert.deepEqual(texts(s.fold([line], 5000).shown), []);
  assert.deepEqual(texts(s.fold([said("now drag it", { lesson: true })], 6000).shown), ["now drag it"]);
});

test("with all open, each cross takes its own message out", () => {
  const s = createStack(), a = said("one"), b = said("two");
  s.fold([a, b], 0);
  s.toggle([a, b]);
  s.dismiss(a, [a, b]);
  assert.deepEqual(texts(s.fold([a, b], 10).shown), ["two"]);
  s.dismiss(b, [a, b]);
  const f = s.fold([a, b], 20);
  assert.deepEqual([f.shown, f.button], [[], false]);
});

test("a dismissed pill stays away while the same holds, and another, or the same after it went, is shown", () => {
  const d = createDismissal();
  assert.equal(d.hidden("a"), false);
  d.dismiss();
  assert.equal(d.hidden("a"), true);
  assert.equal(d.hidden("b"), false);
  d.dismiss();
  assert.equal(d.hidden(null), false);
  assert.equal(d.hidden("b"), false);
  d.dismiss();
  d.again();
  assert.equal(d.hidden("b"), false);
});

test("a press that does something says the line again, so a cross pressed before does not hide it (`in_3488`)", () => {
  for (const t of ["click", "runAction", "undo", "redo", "delete", "dragEnd", "panelRow"]) assert.equal(saysAgain(t), true, t);
  for (const t of ["hover", "hoverEnd", "orbit", "pan", "zoom", "holdFlash"]) assert.equal(saysAgain(t), false, t);
  const st = createStack(), list: Notice[] = [{ kind: "status", text: "nothing more to undo" }];
  st.fold(list, 0);
  st.dismiss(list[0]!, list);
  assert.equal(st.fold(list, 10).shown.length, 0);
  st.again(list[0]!.text); // (what `main.ts` does after a second Ctrl+Z, `saysAgain`)
  assert.equal(st.fold(list, 20).shown.length, 1);
});
