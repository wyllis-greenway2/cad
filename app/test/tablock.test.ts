// A page that is open holds a lock of its own name; another page does not take its kept copy away from it (`in_2689`, `onshape-second-tab-offers-restore-of-live-session`): `holdTab`, `tabOpen` and `hold` / `owner` /
// `takeOver` in `platform/autosave.ts`. And the mark of a step the page never came back from (`dec_frozen_page_recovery`, `in_2491`). The browser's lock API is a stand-in.
// Written to be run in a testing session; not run when written.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createAutosave, holdTab, tabOpen, withoutStep } from "../src/platform/autosave.ts";

const was = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const setNavigator = (value: unknown): void => { Object.defineProperty(globalThis, "navigator", { value, configurable: true, writable: true }); };
after(() => { if (was) Object.defineProperty(globalThis, "navigator", was); else delete (globalThis as { navigator?: unknown }).navigator; });

/** The browser's locks: a name is held until the work given with it is done, or the page that asked is closed (`close`). */
function fakeLocks() {
  const held = new Set<string>();
  setNavigator({ locks: {
    request: (name: string, f: () => Promise<unknown>) => { held.add(name); return f().finally(() => held.delete(name)); },
    query: async () => ({ held: [...held].map((name) => ({ name })) }),
  } });
  return { held, close: () => held.clear() };
}
const turn = () => new Promise<void>((done) => setImmediate(done));
function storage() {
  const data = new Map<string, string>();
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
  const page = (tab: string, hold = false) => createAutosave(store, { tab, hold, later: () => 1, cancel: () => {} });
  return { data, page };
}

test("[in_2689] a page that holds its tab is seen as open for as long as it lives, by its own name only", async () => {
  const locks = fakeLocks();
  assert.equal(await tabOpen("a1"), false);
  holdTab("a1");
  await turn();
  assert.equal(await tabOpen("a1"), true, "the lock is not let go by the page itself");
  assert.equal(await tabOpen("a"), false);
  assert.equal(await tabOpen("a12"), false);
  locks.close();
  assert.equal(await tabOpen("a1"), false, "the browser let it go: the page is closed");
});

test("[in_2689] a browser with no locks, or with locks that fail, answers that no page is open and throws nothing", async () => {
  for (const nav of [undefined, {}]) {
    setNavigator(nav);
    holdTab("a1");
    assert.equal(await tabOpen("a1"), false);
  }
  setNavigator({ locks: { request: () => { throw new Error("refused"); }, query: () => Promise.reject(new Error("refused")) } });
  holdTab("a1");
  assert.equal(await tabOpen("a1"), false);
  setNavigator({ locks: { request: () => Promise.reject(new Error("refused")), query: async () => ({}) } });
  holdTab("a1");
  await turn(); // (a rejection that nobody took would fail the test)
  assert.equal(await tabOpen("a1"), false);
});

test("[in_2689] a second page leaves the copy of a page that is still open where it is, and takes it over once that page is gone", async () => {
  const locks = fakeLocks(), s = storage();
  holdTab("one");
  const first = s.page("one");
  first.remember(() => "work of the first page", 3); first.flush();
  const second = s.page("two", true);
  assert.equal(second.owner(), "one");
  assert.equal(await tabOpen("one"), true);
  assert.equal(second.previous(), null, "nothing is offered as the last session while its page is open");
  assert.ok(s.data.has("cad.autosave"), "and its copy is not moved");
  locks.close();
  assert.equal(await tabOpen("one"), false);
  second.takeOver();
  assert.deepEqual([second.previous()?.text, second.previous()?.steps, second.previous()?.tab], ["work of the first page", 3, "one"]);
});

test("[in_2491] a page that never came back from a step leaves its mark: the copy is taken over with it, and is restored without that step", () => {
  const s = storage();
  const text = JSON.stringify({ commands: [{ type: "addStep", step: { id: "s_001" } }, { type: "addStep", step: { id: "s_002" } }], cursor: 2 });
  const first = s.page("one");
  first.remember(() => text, 2);
  first.busy("x_s_002"); // (what waits is written before the step is worked out)
  const second = s.page("two", true);
  assert.equal(second.owner(), null, "a page in the middle of a step is not asked whether it is open");
  second.takeOver();
  const kept = second.previous()!;
  assert.equal(kept.text, text);
  assert.equal(kept.stoppedOn, "x_s_002");
  assert.equal(withoutStep(kept.text, kept.stoppedOn!).step, "s_002");
});

test("[in_2492] a step that was worked out leaves no mark", () => {
  const s = storage();
  const first = s.page("one");
  first.remember(() => "text", 1);
  first.busy("x_s_001");
  first.idle();
  assert.equal(s.page("two").previous()?.stoppedOn, undefined);
});
