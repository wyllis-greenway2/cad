// A sketch the person hides by hand raises the "Sketch hidden" tag with Show, as an extrude does; hiding it from the History list does not (`in_3325`, `in_1997`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce, advance } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { sketchShown } from "../src/operation/ownership.ts";
import { settings } from "../src/shared/settings.ts";

// (drawn figures alone: nothing is asked of the kernel, so it is not started)
const size = { w: 800, h: 600 };
const env = { ...size, now: 1000 };
const stay = settings.sketch.hiddenStayMs;

/** A rectangle from (0,0) to (10,10) on XY, its lines selected. */
function selected(): { st: AppState; k: string } {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), worldRef("XY"), [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const k = scene(s).parts[r.lines[0]!]!.sketch!;
  return { st: createState({ ...s, click: { ...s.click, selection: r.lines as never } }), k };
}
/** The eye of the bottom line pressed (the eye by the sketch's name sends the same). */
function hidden(): { st: AppState; k: string } {
  const a = selected();
  const eye = frameOf(a.st, size).notices.find((n) => n.also?.icon === "eye")!.also!;
  return { st: reduce(a.st, eye.intent!, env), k: a.k };
}
const shown = (st: AppState, k: string) => sketchShown(scene(st.session), k);
const tag = (st: AppState) => frameOf(st, size, env.now).notices.find((n) => n.kind === "done");

test("in_3325: hiding a sketch by hand says \"Sketch hidden\" with Show, at the sketch", () => {
  const { st, k } = hidden();
  assert.equal(shown(st, k), false, "it is hidden");
  const t = tag(st);
  assert.ok(t, "the tag is up");
  assert.equal(t!.text, "Sketch hidden");
  assert.equal(t!.action!.label, "Show");
  assert.deepEqual(t!.action!.intent, { type: "showHidden" });
  [5, 5, 0].forEach((v, i) => assert.ok(Math.abs(t!.at![i]! - v) < 1e-6, `it comes from the middle of the lines: ${t!.at}`));
});

test("in_3325: Show on that tag brings the sketch back", () => {
  const a = hidden();
  const st = reduce(a.st, tag(a.st)!.action!.intent!, env);
  assert.equal(shown(st, a.k), true);
  assert.equal(st.sketchHid, null);
  assert.equal(tag(st), undefined);
});

test("in_3325: the tag goes by itself after its time, and the pointer on it holds it", () => {
  const { st } = hidden();
  assert.ok(advance(st, env.now + stay - 1).sketchHid, "still up");
  assert.equal(advance(st, env.now + stay).sketchHid, null, "gone");
  const held = reduce(st, { type: "holdHidden" }, { ...env, now: env.now + 5000 });
  assert.ok(advance(held, env.now + stay).sketchHid, "counted again from when the pointer was on it");
});

test("in_3325: a sketch shown again by its row takes the tag with it", () => {
  const a = hidden();
  const st = reduce(a.st, { type: "panelRow", id: `sk:${a.k}`, act: "sketch" }, env);
  assert.equal(shown(st, a.k), true);
  assert.equal(st.sketchHid, null);
});

test("in_3325: hiding a sketch from the History list raises no tag, also once the list is closed", () => {
  const a = selected();
  let st = reduce(a.st, { type: "panel", name: "history" }, env);
  st = reduce(st, { type: "panelRow", id: `sk:${a.k}`, act: "sketch" }, env);
  assert.equal(shown(st, a.k), false, "it is hidden");
  assert.equal(st.sketchHid, null);
  st = reduce(st, { type: "panel", name: "history" }, env);
  assert.equal(st.panel, null, "the list is closed");
  assert.equal(tag(st), undefined);
});
