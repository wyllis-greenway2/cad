// Two bodies never go by one name: the automatic number "Body N" skips a number a name already takes (`in_3330`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { bodyLabel } from "../src/interaction/panels.ts";
import { loadLanguage, language, translateText } from "../src/shared/i18n.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";

await kernel.init();
const XY = worldRef("XY");

function block(s: Session, x: number): Session {
  const r = drawSquaredRectangle(scene(s), XY, [x, 0, 0], [x + 10, 10, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  return run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 5 } } });
}
const bodies = (s: Session) => Object.values(scene(s).parts).flatMap((p) => (p.kind === "body" && p.id ? [p] : []));
const labels = (s: Session) => bodies(s).map((b) => bodyLabel(scene(s), b.ref));
const rename = (s: Session, i: number, name: string) => run(s, { type: "rename", id: bodies(s)[i]!.id!, name });

test("[in_3330] a body named as the next number: the body made next takes another number", () => {
  let s = block(createSession(kernel), 0);
  s = block(s, 20);
  s = rename(s, 0, "Body 3");
  s = block(s, 40);
  assert.deepEqual(labels(s), ["Body 3", "Body 2", "Body 4"]);
  s = block(s, 60);
  assert.deepEqual(labels(s), ["Body 3", "Body 2", "Body 4", "Body 5"]);
});

test("[in_3330] copies of a repeat skip a number in use; a name given back frees it", () => {
  let s = block(createSession(kernel), 0);
  s = rename(s, 0, "Body 2");
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "pattern", parts: [bodies(s)[0]!.ref], params: { mode: "linear", nx: 3, ny: 1, nz: 1, dx: 20, dy: 0, dz: 0 } } });
  const l = labels(s);
  assert.equal(new Set(l).size, l.length, l.join(", "));
  s = rename(s, 0, "");
  assert.deepEqual(labels(s).slice(0, 2), ["Body 1", "Body 2"]);
});

test("[in_3330] a name in use is refused, also as the language shows it", async () => {
  await loadLanguage("de");
  language.code = "de";
  try {
    const s = block(block(createSession(kernel), 0), 20);
    const second = translateText("Body 2")!;
    assert.notEqual(second, "Body 2");
    const st = createState(s);
    const out = reduce(st, { type: "rename", id: bodies(s)[0]!.id!, name: second }, { w: 800, h: 600, now: 0 } as never);
    assert.equal(scene(out.session).names, undefined, out.session.message ?? "");
    // the next number, typed in the language, is skipped by the body made after it
    let t = rename(s, 0, translateText("Body 3")!);
    t = block(t, 40);
    assert.equal(labels(t)[2], "Body 4");
  } finally { language.code = "en"; }
});
