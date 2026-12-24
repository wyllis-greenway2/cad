// A step the kernel could not make is not tried again from the same body with the same numbers (the answer is the same): a change asks for it once, not three times (the change, the answer after it, taking it back). Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { kernelStats, clearKernelCaches } from "../src/compiler/kernel/occt/interpreter.mjs";
import { openSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Part } from "../src/operation/part.ts";
import { readFileSync } from "node:fs";
import { startOp, opCommand } from "../src/interaction/operations.ts";

await kernel.init();

// the top outline of a tilted round cut: refused alone at every size, made only with the edge that meets it at a corner (`in_379`; `neighbours.test.ts`)
const open = () => (openSession(kernel, readFileSync(new URL("./fixtures/tilted-cut-edges-in_372.cad.json", import.meta.url), "utf8")) as unknown as { value: Session }).value;
const box = open;
const round = (s: Session, value: number, which = 1) => {
  const lines = (Object.values(scene(s).parts) as Part[]).filter((p): p is Extract<Part, { kind: "line" }> => p.kind === "line" && p.origin === "body" && !!p.path);
  const st = startOp(scene(s), [lines[which]!.ref as never], "edge") as { ok: boolean; op: object };
  assert.ok(st.ok);
  return run(s, opCommand(scene(s), { ...st.op, value } as never)!);
};

test("a round the kernel cannot make is found out once: the same step on the same body is refused again at once, with the same words", () => {
  clearKernelCaches();
  const s = box();
  const before = kernelStats.failuresKept;
  const a = round(s, -0.3);
  assert.equal(scene(a).steps.length, scene(s).steps.length, "refused: the step is not kept");
  assert.match(a.message ?? "", /cannot be made/);
  const b = round(s, -0.3);
  assert.equal(b.message, a.message, "the same words the second time");
  assert.ok(kernelStats.failuresKept > before, "the second asking was answered from what was found out");
});

test("a round that can be made is made, whatever was refused before on another edge", () => {
  clearKernelCaches();
  const s = box();
  round(s, -0.3);
  const ok = round(s, -0.4, 0); // (the first edge is rounded alone)
  assert.equal(scene(ok).steps.length, scene(s).steps.length + 1, "made");
  assert.deepEqual(ok.outcome.errors, {});
});
