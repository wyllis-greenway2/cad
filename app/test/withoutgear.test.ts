// A restore after a stopped step leaves out a step made by a gear or planetary command too (`dec_frozen_page_recovery`, `withoutStep` in `platform/autosave.ts`).
import test from "node:test";
import assert from "node:assert/strict";
import { withoutStep } from "../src/platform/autosave.ts";
import { fromText, toText } from "../src/operation/file.ts";
import { newHistory, exec } from "../src/operation/history.ts";
import type { History } from "../src/operation/history.ts";
import type { Command } from "../src/operation/commands.ts";
import { emptyScene } from "../src/operation/scene.ts";
import type { Scene } from "../src/operation/scene.ts";

const same = (s: Scene) => s;
const did = (h: History, c: Command): History => { const r = exec(h, c); assert.ok(r.ok, r.ok ? "" : r.error); return r.ok ? r.value : h; };
const gear = (id: string, x: number): Command => ({ type: "gear", id, plane: "w/XY" as never, at: [x, 0, 0], spec: { teeth: 20, module: 2, width: 6 } });
const start = (): History => newHistory(emptyScene(), same);
const open = (text: string): History => { const o = fromText(text, same); assert.ok(o.ok, o.ok ? "" : o.error); return o.ok ? o.value : start(); };
const two = (): History => did(did(start(), gear("g_001", 0)), gear("g_002", 60));
const stepsOfGear = (h: History, id: string): string[] => h.scene.steps.filter((x) => x.params.gear === id).map((x) => x.id);

test("the step of a gear command is left out with the gear, and what works on it", () => {
  let h = two();
  const step = stepsOfGear(h, "g_002")[0]!;
  h = did(h, { type: "setGear", id: "g_002", spec: { teeth: 30, module: 2, width: 6 } });
  const r = withoutStep(toText(h), `x_${step}`);
  assert.equal(r.step, step);
  const o = open(r.text);
  assert.deepEqual((o.scene.gears ?? []).map((g) => g.id), ["g_001"]);
  assert.equal(o.commands.length, 1);
});

test("a mark that is a gear join leaves out the newest gear, not the one the join is named after", () => {
  const h = two();
  const first = stepsOfGear(h, "g_001")[0]!;
  const r = withoutStep(toText(h), `j_x_${first}`);
  assert.equal(r.step, stepsOfGear(h, "g_002")[0]);
  assert.deepEqual((open(r.text).scene.gears ?? []).map((g) => g.id), ["g_001"]);
  assert.equal(withoutStep(toText(start()), "j_x_s_001").step, null);
});

test("the step of a planetary command is left out with the whole set", () => {
  let h = did(start(), gear("g_001", -200));
  h = did(h, { type: "planetary", id: "q_002", plane: "w/XY" as never, at: [0, 0, 0], spec: { sun: 12, planet: 18, planets: 3, module: 2, width: 6 } as never });
  const step = stepsOfGear(h, "q_002p2")[0]!;
  assert.ok(step, "the set's planets have steps");
  const r = withoutStep(toText(h), `x_${step}`);
  assert.equal(r.step, step);
  const o = open(r.text);
  assert.deepEqual((o.scene.gears ?? []).map((g) => g.id), ["g_001"]);
  assert.deepEqual(o.scene.planetaries ?? [], []);
  assert.equal(o.scene.steps.length, 1);
});

test("a step the person made from the gear's outline goes with the gear, and so do the later changes of it", () => {
  const h = two();
  const step = stepsOfGear(h, "g_002")[0]!;
  const kept = JSON.parse(toText(h)) as { commands: unknown[]; cursor: number };
  kept.commands.push({ type: "addStep", step: { id: "s_090", type: "extrude", parts: ["d/g_002.s0"], params: { distance: 3 } } });
  kept.commands.push({ type: "setStepParams", id: "s_090", params: { distance: 4 } }, { type: "suppressStep", id: "s_090", on: true });
  kept.cursor = kept.commands.length;
  const r = withoutStep(JSON.stringify(kept), `x_${step}`);
  assert.equal(r.step, step);
  const left = JSON.parse(r.text) as { commands: { type: string }[]; cursor: number };
  assert.deepEqual(left.commands.map((c) => c.type), ["gear"]);
  assert.equal(left.cursor, 1);
});
