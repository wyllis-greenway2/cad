import { test } from "node:test";
import assert from "node:assert/strict";
import { createReadGate } from "../src/interaction/loading.ts";

test("what waits for the reads goes on after the last has ended and its own answer was taken up (`in_3488`)", async () => {
  const gate = createReadGate(), order: string[] = [];
  assert.equal(gate.busy(), false);
  const first = gate.hold(), second = gate.hold();
  const waited = gate.done().then(() => order.push("restore"));
  first();
  first(); // (counted once)
  assert.equal(gate.busy(), true);
  await Promise.resolve().then(() => { second(); }).then(() => order.push("the file is taken up"));
  await waited;
  assert.deepEqual(order, ["the file is taken up", "restore"]);
});

test("a read that begins as the last ends is waited for too", async () => {
  const gate = createReadGate();
  const first = gate.hold();
  let second: (() => void) | null = null, went = false;
  const waited = gate.done().then(() => { went = true; });
  first();
  second = gate.hold();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(went, false);
  second();
  await waited;
  assert.equal(went, true);
});

test("with nothing being read it goes on at once", async () => { await createReadGate().done(); });
