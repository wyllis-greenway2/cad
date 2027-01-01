// A parameter set to a number a step tied to it cannot take (a depth of 0), the kernel answering later as in the page: the step that cannot be made is said, with undo, as when the answer is there at once
// (`in_1365`, `in_4151`; before, the late answer said only a round left out after it, or nothing). Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createAsyncKernel } from "../src/kernel-async.ts";
import type { WorkerLike } from "../src/kernel-async.ts";
import type { Kernel, KernelGraph } from "../src/compiler/kernel/adapter.ts";
import { createSession, refresh, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { worldRef } from "../src/shared/ref.ts";

await kernel.init();
const XY = worldRef("XY");
/** The kernel answering later, as in the page: `deliver` gives the answer that is awaited (as `holelag.test.ts` has it). */
function lagging(onChange: () => void) {
  let job: { id: number; graph: KernelGraph; draft?: boolean } | null = null;
  const listeners: ((e: { data: unknown }) => void)[] = [];
  const worker: WorkerLike = { postMessage: (m) => { job = m as typeof job; }, addEventListener: (t, f) => { if (t === "message") { listeners.push(f); f({ data: { ready: true } }); } } };
  const k = createAsyncKernel(onChange, worker);
  return { kernel: k as Kernel, deliver: (): boolean => { if (!job) return false; const j = job; job = null; kernel.draft = !!j.draft; const result = kernel.evaluate(j.graph); for (const f of listeners) f({ data: { id: j.id, result } }); return true; } };
}

test("[in_1365] a parameter set to 0 under a step's depth, the kernel answering later: the step is named as one that cannot be made any more, with undo", () => {
  let s!: Session;
  const lag = lagging(() => { if (s) s = refresh(s); });
  const drain = (): void => { for (let i = 0; i < 40 && lag.deliver(); i++); };
  s = createSession(lag.kernel);
  const go = (c: unknown): void => { s = run(s, c as never); drain(); };
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); go(a.command);
  go({ type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } });
  const b = drawRectangle(scene(s), XY, [30, 0, 0], [40, 10, 0], [1, 0, 0], [0, 1, 0]); go(b.command);
  go({ type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: 10, mode: "new" } } });
  const c = drawRectangle(scene(s), XY, [60, 0, 0], [70, 10, 0], [1, 0, 0], [0, 1, 0]); go(c.command);
  go({ type: "addStep", step: { id: "s_102", type: "extrude", parts: c.lines, params: { depth: 10, mode: "new" } } });
  go({ type: "setParameter", name: "h", expr: "10" });
  go({ type: "linkParam", id: "s_101", key: "depth", expr: "h" });
  assert.deepEqual(s.outcome.errors, {});
  go({ type: "setParameter", name: "h", expr: "0" });
  assert.equal(s.outcome.kernel?.stale ?? false, false, "the answer has come");
  assert.ok(s.outcome.errors["s_101"], "the change stays and the step is in error (`dec_named_parameters`)");
  assert.match(s.message ?? "", /cannot be made any more: a distance of 0 makes nothing.*; undo takes the change back$/);
});
