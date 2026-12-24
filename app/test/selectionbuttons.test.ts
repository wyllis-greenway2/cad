// A message in the bottom line does not take away the buttons of what is selected (`in_3185`: the pencil and the eye of a selected sketch; `in_3187`: Link and Unlink of a body).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState } from "../src/interaction/controller.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { noticesOf } from "../src/interaction/notice.ts";
import type { Notice } from "../src/interaction/notice.ts";
import { homeCamera } from "../src/interaction/camera.ts";
import { drawCircle, drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";

await kernel.init();
const XY = worldRef("XY");

/** The status notices of the frame with `ref` selected and `message` in the bottom line. */
function statuses(s: Session, ref: string, message: string | null): Notice[] {
  const st = { ...createState({ ...s, click: { ...s.click, selection: [ref] as never }, message }), cam: homeCamera() };
  return frameOf(st, { w: 800, h: 600 }).notices.filter((n) => n.kind === "status");
}

test("in_3185: the list of notices keeps the selection's buttons beside a message", () => {
  const cont: Notice = { kind: "status", text: "", action: { bar: true, label: "Edit", title: "Edit", intent: { type: "panelRow", id: "sk:k_001", act: "edit" } } };
  const base = { message: "saved", refusal: null, helper: null, busy: false };
  const out = noticesOf(base, cont);
  assert.deepEqual(out.map((n) => n.text), ["saved", ""], "the message has the line, first");
  assert.equal(out[1], cont, "and what is selected keeps its button");
  assert.deepEqual(noticesOf({ ...base, message: "" }, cont), [cont]);
});

test("in_3185: a selected sketch keeps its pencil and its eye while a message stands", () => {
  let s = createSession(kernel);
  const c = drawCircle(scene(s), XY, [0, 0, 0], 5);
  s = run(s, c.command);
  const k = scene(s).parts[c.circle]!.sketch!;
  for (const message of [null, "saved"]) {
    const list = statuses(s, c.circle, message);
    const own = list.find((n) => n.action?.icon === "pencil");
    assert.ok(own, `${message}: the pencil is there (${JSON.stringify(list)})`);
    assert.deepEqual(own!.action!.intent, { type: "panelRow", id: `sk:${k}`, act: "edit" });
    assert.equal(own!.also?.icon, "eye", `${message}: the eye is there`);
    assert.deepEqual(own!.also!.intent, { type: "runAction", id: `view:hideSketch:${k}` });
    if (message) assert.ok(list.some((n) => n.text === message && n !== own), "the message is said too");
    else assert.equal(list.length, 1);
  }
});

test("in_3187: a selected body keeps its Link button, with its words, while a message stands", () => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [20, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const id = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id, type: "extrude", parts: r.lines, params: { depth: 10, linked: 0 } } });
  const body = Object.values(scene(s).parts).find((p) => p.kind === "body")!.ref;
  const list = statuses(s, body, "saved");
  assert.ok(list.some((n) => n.text === "saved"), "the message is said");
  const own = list.find((n) => n.action?.label === "Link to sketch");
  assert.ok(own, `Link is there (${JSON.stringify(list)})`);
  assert.equal(own!.action!.bar, true, "it stands in the bar's row");
  assert.deepEqual(own!.action!.intent, { type: "panelRow", id, act: "link" });
});
