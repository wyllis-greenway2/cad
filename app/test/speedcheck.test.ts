// The speed check (`dec_speed_check`, `in_3488` answer 10).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSpeedWatch, drawsInSoftware, speedDialog, speedHelpUseful } from "../src/interaction/speedcheck.ts";

const limits = { frames: 5, slowMs: 50, ignoreAboveMs: 2000, warmupMs: 1000 };

test("slow drawing is found once, after enough frames", () => {
  const w = createSpeedWatch(limits);
  const found = [1, 2, 3, 4, 5, 6].map((i) => w.add(80, 1000 + i));
  assert.deepEqual(found, [false, false, false, false, true, false]);
  assert.equal(w.slow, true);
});

test("fast drawing with a few long frames is not slow", () => {
  const w = createSpeedWatch(limits);
  for (let i = 0; i < 50; i++) w.add(i % 4 === 0 ? 300 : 16, 2000);
  assert.equal(w.slow, false);
});

test("start-up and long gaps are not counted", () => {
  const w = createSpeedWatch(limits);
  for (let i = 0; i < 20; i++) { w.add(200, 500); w.add(5000, 9000); }
  assert.equal(w.slow, false);
});

test("reset starts again", () => {
  const w = createSpeedWatch(limits);
  for (let i = 0; i < 5; i++) w.add(80, 2000);
  w.reset();
  assert.equal(w.slow, false);
  assert.equal(w.add(80, 2000), false);
});

test("software drawing is told by its name", () => {
  for (const n of ["Google SwiftShader", "llvmpipe (LLVM 15.0.7, 256 bits)", "ANGLE (Microsoft, Microsoft Basic Render Driver)"]) assert.equal(drawsInSoftware(n), true, n);
  for (const n of ["ANGLE (Intel, Mesa Intel(R) Iris(R) Plus Graphics)", "Apple M2", ""]) assert.equal(drawsInSoftware(n), false, n);
});

test("help is offered only while there is something to do", () => {
  assert.equal(speedHelpUseful({ sharp: false, glossy: false, software: false }), false);
  assert.equal(speedHelpUseful({ sharp: false, glossy: false, software: true }), true);
  assert.equal(speedHelpUseful({ sharp: true, glossy: false, software: false }), true);
});

test("the box asks before lowering quality, and only advises when nothing is left to lower", () => {
  const ids = (d: ReturnType<typeof speedDialog>): string[] => d.fields.map((f) => f.id);
  const open = speedDialog({ sharp: true, glossy: true, software: false }, false);
  assert.deepEqual(ids(open), ["lower", "browser", "device"]);
  assert.equal(open.ok, "Apply");
  assert.deepEqual(ids(speedDialog({ sharp: false, glossy: false, software: true }, false)), ["browser", "device"]);
  assert.deepEqual(ids(speedDialog({ sharp: true, glossy: true, software: false }, true)), ["lower", "device"]);
});
