// `in_2071` (model_42): a face pushed in as far as the far side of the body, or past it, goes all the way through: its column is cut out of the body. It was refused: "the push goes through the body".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";

await kernel.init();
const open = () => (openSession(kernel, readFileSync(new URL("./fixtures/push-through-in_2071.cad.json", import.meta.url), "utf8")) as unknown as { value: Session }).value;

test("a push of a face deeper than the body is deep goes through, and leaves the rest of the body", () => {
  const s = open();
  assert.deepEqual(s.outcome.errors, {}, "the model is made");
  const before = s.outcome.kernel!.volume!;
  const step = scene(s).steps.find((x) => x.type === "pushPull")!;
  for (const depth of [-20, -60, -200]) {
    const next = run(s, { type: "setStepParams", id: step.id, params: { depth } });
    assert.deepEqual(next.outcome.errors, {}, `a push of ${-depth} goes through`);
    assert.ok(next.outcome.kernel!.volume! < before + 1e-6 && next.outcome.kernel!.volume! > 0, `volume ${next.outcome.kernel!.volume} of ${before}`);
  }
});
