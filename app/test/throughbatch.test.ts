// The kernel's answers about several cuts are written in all at once (`dec_feature_through_cut`, `throughAnswered`, `amendAtOnce`) where the model has nothing that follows the body (`standsAlone`): it is compiled
// once with the questions and once with the answers, not once for each cut (the default engine asks of 23, and was compiled 24 times). Any other model has them written one at a time.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, openSession, run, scene, saveText, undoUser, redoUser } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";
import type { Command } from "../src/operation/commands.ts";
import type { Ref } from "../src/shared/ref.ts";
import { throughBits, askingSteps } from "../src/operation/throughcut.ts";
import { standsAlone } from "../src/operation/standsalone.ts";
import { apply } from "../src/operation/commands.ts";
import { emptyScene } from "../src/operation/scene.ts";
import { asCommand } from "../src/operation/modelparts.ts";
import { engineSteps, ENGINE_START } from "../src/operation/modelengine.ts";

await kernel.init();
let asked = 0;
const counting = { ...kernel, evaluate: ((g, t) => { asked++; return kernel.evaluate(g, t); }) as typeof kernel.evaluate };
const marks = (s: Session) => ["s_a", "s_b", "s_c", "s_d"].map((id) => { const st = scene(s).steps.find((x) => x.id === id)!; return st.params.through === undefined ? undefined : throughBits(st); });
const volume = (s: Session): number => Object.values(scene(s).parts).reduce((t, p) => t + (p.kind === "body" ? (p.volume ?? 0) : 0), 0);

test("[in_2704] one command with several cuts: the kernel is asked once with the questions and once with the answers, and the file replays to the same model", () => {
  let s = createSession(counting);
  const r = drawRectangle(scene(s), worldRef("XY"), [0, 0, 0], [80, 40, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: "s_plate", type: "extrude", parts: r.lines, params: { depth: 10 } } });
  const circles: Ref[] = [];
  for (const x of [10, 30, 50, 70]) { const c = drawCircle(scene(s), worldRef("XY"), [x, 20, 0], 3); s = run(s, c.command); circles.push(c.circle as Ref); }
  const cuts: Command[] = [["s_a", 10], ["s_b", 5], ["s_c", 20], ["s_d", 4]].map(([id, depth], i) => ({ type: "addStep", step: { id: id as string, type: "extrude", parts: [circles[i]!], params: { depth: depth as number, mode: "cut" } } }));
  asked = 0;
  const cut = run(s, { type: "batch", commands: cuts });
  assert.ok(!cut.message, cut.message ?? "");
  assert.equal(asked, 2, "not once for each cut");
  assert.ok(standsAlone(scene(cut)));
  assert.deepEqual(askingSteps(scene(cut)), []);
  assert.deepEqual(marks(cut), [1, undefined, 1, undefined]);
  assert.equal(cut.history.commands.length, s.history.commands.length + 1);
  assert.equal(cut.history.snapshots.at(-1), cut.history.scene);
  assert.deepEqual(marks(redoUser(undoUser(cut))), [1, undefined, 1, undefined]);
  const opened = openSession(kernel, saveText(cut));
  assert.ok(opened.ok);
  if (!opened.ok) return;
  assert.deepEqual(marks(opened.value), marks(cut));
  assert.ok(Math.abs(volume(opened.value) - volume(cut)) < 1e-6);
});

test("[in_2704] the default engine is a model that has nothing following its body, so its answers are written at once", () => {
  const made = apply(emptyScene(), (asCommand(emptyScene(), (engineSteps(ENGINE_START) as { value: { steps: Parameters<typeof asCommand>[1] } }).value.steps) as { value: Command }).value);
  assert.ok(made.ok);
  if (made.ok) assert.ok(standsAlone(made.value));
});

test("[in_2704] sketches on the faces of the body: several cuts answered are as when the file is opened again (written one at a time)", () => {
  const commands = JSON.parse(readFileSync(new URL("./fixtures/through-facesketch.json", import.meta.url), "utf8")) as Command[];
  let s = createSession(kernel);
  for (const c of commands) { const next = run(s, c); assert.equal(next.history.commands.length, s.history.commands.length + 1, next.message ?? ""); s = next; }
  assert.ok(!standsAlone(scene(s)));
  const opened = openSession(kernel, saveText(s));
  assert.ok(opened.ok);
  if (!opened.ok) return;
  const of = (x: Session) => ({ volume: Math.round(x.outcome.kernel!.volume! * 10) / 10, errors: Object.keys(x.outcome.errors).sort() });
  assert.deepEqual(of(s), { volume: 30870.6, errors: ["s_f12", "s_f13"] });
  assert.deepEqual(of(opened.value), of(s));
});
