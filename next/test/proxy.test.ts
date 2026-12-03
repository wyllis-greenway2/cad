import { test } from "node:test";
import assert from "node:assert/strict";
import { OUTPUTS_SKETCH, proxiesOf, standInOf } from "../src/engine/steps/proxy.ts";
import { kinds, type Step } from "../src/engine/steps/steps.ts";
import "../src/engine/sketch/sketchstep.ts";
import "../src/engine/steps/pattern.ts";
import "../src/engine/steps/pull.ts";
import "../src/engine/steps/hole.ts";
import "../src/engine/steps/placestep.ts";
import { createStudio } from "../src/app/studio.ts";
import type { Transport } from "../src/engine/host/host.ts";

const sq = { id: "s1", kind: "sketchPolygon", params: { points: [[0, 0], [20, 0], [20, 10], [0, 10]] }, inputs: [] } as unknown as Step;
const ex = { id: "s2", kind: "extrude", params: { d: 30 }, inputs: ["s1"] } as unknown as Step;
const near = (a: readonly number[], b: readonly number[]) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]!) < 1e-9, `${a} vs ${b}`));

test("[R20] A step's stand-in is worked out from its numbers and its inputs' boxes, with no kernel: a sketch is its points in its plane, an extrude is the sketch and the sketch moved along its way by the length, and the model's stand-in is the last body's", () => {
  const all = proxiesOf([sq, ex]);
  near(all.get("s1")!.lo, [0, 0, 0]);
  near(all.get("s1")!.hi, [20, 10, 0]);
  near(all.get("s2")!.hi, [20, 10, 30]);
  near(all.get("s2")!.lo, [0, 0, 0]);
  const down = proxiesOf([{ ...sq, params: { ...sq.params, plane: "XZ" } } as Step, { ...ex, params: { d: 5 } } as Step]);
  near(down.get("s2")!.lo, [0, -5, 0]); // (XZ faces -y: pulling 5 goes to -y)
  near(down.get("s2")!.hi, [20, 0, 10]);
  assert.deepEqual(standInOf([sq, ex])!.hi, [20, 10, 30]);
  assert.equal(standInOf([sq]), null, "a sketch alone has no body");
});

test("[R20] Move, turn and combine: a move of the whole body is the box moved, of one body of several it holds both places, a quarter turn about z swaps the sides, a cut keeps the first box and an add holds both", () => {
  const mv = { id: "s3", kind: "move", params: { by: [100, 0, 0] }, inputs: ["s2"] } as unknown as Step;
  near(proxiesOf([sq, ex, mv]).get("s3")!.lo, [100, 0, 0]);
  const one = { ...mv, params: { by: [100, 0, 0], body: "b1" } } as Step;
  near(proxiesOf([sq, ex, one]).get("s3")!.hi, [120, 10, 30]);
  near(proxiesOf([sq, ex, one]).get("s3")!.lo, [0, 0, 0]);
  const tn = { id: "s3", kind: "turn", params: { axis: [0, 0, 1], deg: 90 }, inputs: ["s2"] } as unknown as Step;
  const t = proxiesOf([sq, ex, tn]).get("s3")!;
  near(t.lo, [-10, 0, 0]);
  near(t.hi, [0, 20, 30]);
  const tool = { id: "t1", kind: "sketchPolygon", params: { points: [[50, 0], [60, 0], [60, 5]] }, inputs: [] } as unknown as Step;
  const tex = { id: "t2", kind: "extrude", params: { d: 8 }, inputs: ["t1"] } as unknown as Step;
  near(proxiesOf([sq, ex, tool, tex, { id: "c", kind: "combine", params: { mode: "add" }, inputs: ["s2", "t2"] } as unknown as Step]).get("c")!.hi, [60, 10, 30]);
  near(proxiesOf([sq, ex, tool, tex, { id: "c", kind: "combine", params: { mode: "cut" }, inputs: ["s2", "t2"] } as unknown as Step]).get("c")!.hi, [20, 10, 30]);
});

test("[R20] A kind that says nothing keeps the box of its first input; odd numbers give no box and do not stop the steps after; and the list of sketch kinds is the kinds' own", () => {
  const push = { id: "s3", kind: "push", params: { face: "x", dist: 3 }, inputs: ["s2"] } as unknown as Step;
  near(proxiesOf([sq, ex, push]).get("s3")!.hi, [20, 10, 30]);
  const bad = { ...ex, params: { d: "x" } } as Step;
  assert.equal(proxiesOf([sq, bad]).get("s2"), null);
  assert.equal(proxiesOf([{ id: "s1", kind: "nothing-like-this", params: {}, inputs: [] } as unknown as Step]).get("s1"), null);
  for (const [name, k] of Object.entries(kinds)) assert.equal(OUTPUTS_SKETCH.has(name), k.outputs === "sketch", `${name}: the list of sketch kinds in proxy.ts is out of date`);
});

test("[R20] The studio has the stand-in of a recipe as soon as it is given, while there is no picture yet, and none for no body", async () => {
  const spawn = (): Transport => ({ post: () => undefined, onMessage: () => undefined, onExit: () => undefined, terminate: () => undefined });
  const studio = createStudio(spawn);
  assert.equal(studio.state().standIn, null);
  studio.change([sq, ex]);
  assert.deepEqual(studio.state().standIn!.hi, [20, 10, 30]);
  await new Promise((r) => setTimeout(r, 0)); // (the worker has been asked: the one that never answers is let go with its time limit)
  studio.dispose();
});
