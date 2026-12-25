// A model too big to work out: the last good picture stays and it is said (`dec_work_limits_hold` section 4, `in_3488` answer 9).
import test from "node:test";
import assert from "node:assert/strict";
import { createAsyncKernel } from "../src/kernel-async.ts";
import type { WorkerLike } from "../src/kernel-async.ts";
import type { KernelGraph, KernelResult } from "../src/compiler/kernel/adapter.ts";
import { TOO_BIG_SAID, isMemoryError, isKernelStop } from "../src/shared/toobig.mjs";

const EMPTY: KernelResult = { ops: [], finalId: null, volume: null, bbox: null, mesh: null, faces: null, edges: null, vertices: null, totalMs: 0 };
const GOOD: KernelResult = { ...EMPTY, ops: [{ id: "o1", type: "box", error: null, ms: 1 }] as never, volume: 8, mesh: { vertices: new Float32Array(9), normals: new Float32Array(9), triangles: new Uint32Array(3) } as never, faces: [] };
const graph = (...n: number[]): KernelGraph => ({ params: {}, ops: n.map((i) => ({ id: `o${i}`, type: "box" })) } as unknown as KernelGraph);

function rig() {
  const workers: { posted: { id: number }[]; terminated: boolean; say(m: object): void; reply(m: object): void }[] = [];
  const make = (): WorkerLike => {
    const listeners: ((e: { data: unknown }) => void)[] = [];
    const rec = { posted: [] as { id: number }[], terminated: false, say(m: object) { for (const f of listeners) f({ data: m }); }, reply(m: object) { rec.say({ id: rec.posted.shift()!.id, ...m }); } };
    workers.push(rec);
    return { postMessage: (m) => { rec.posted.push(m as { id: number }); }, addEventListener: (t, f) => { if (t === "message") listeners.push(f); }, terminate: () => { rec.terminated = true; } };
  };
  const k = createAsyncKernel(() => {}, make(), { respawn: make });
  workers[0]!.say({ ready: true });
  return { k, workers };
}

/** A first model that works, and then one step more. */
function twoSteps() {
  const r = rig();
  r.k.evaluate(graph(1));
  r.workers[0]!.reply({ result: GOOD, heapMB: 400 });
  r.k.showing!(r.k.evaluate(graph(1)));
  r.k.evaluate(graph(1, 2));
  return r;
}

test("a thread out of memory is replaced, the job is tried once more, and then the last good picture stays with the reason", () => {
  const { k, workers } = twoSteps();
  workers[0]!.reply({ failed: "RangeError: Array buffer allocation failed" });
  assert.equal(workers[0]!.terminated, true);
  workers[1]!.say({ ready: true });
  assert.equal(workers[1]!.posted.length, 1);
  workers[1]!.reply({ failed: "RangeError: Out of memory" });
  const out = k.evaluate(graph(1, 2));
  assert.equal(out.tooBig, "kept");
  assert.equal(out.volume, 8);
  assert.equal(out.ops[1]!.error, TOO_BIG_SAID);
  assert.equal(workers[1]!.terminated, true);
});

test("a step refused for want of memory twice keeps the last good picture, not the part that could be made", () => {
  const { k, workers } = twoSteps();
  const refused: KernelResult = { ...GOOD, volume: 1, ops: [{ id: "o1", type: "box", error: null, ms: 1 }, { id: "o2", type: "box", error: TOO_BIG_SAID, ms: 0 }] as never };
  workers[0]!.reply({ result: refused, heapMB: 3400 });
  workers[1]!.say({ ready: true });
  workers[1]!.reply({ result: refused, heapMB: 3400 });
  const out = k.evaluate(graph(1, 2));
  assert.equal(out.tooBig, "kept");
  assert.equal(out.volume, 8);
  assert.equal(out.ops[1]!.error, TOO_BIG_SAID);
});

test("a thread that stops for another reason is replaced, and is not called too big", () => {
  const { k, workers } = twoSteps();
  workers[0]!.reply({ failed: "RuntimeError: unreachable", memMB: 400 });
  assert.equal(workers[0]!.terminated, true);
  const out = k.evaluate(graph(1, 2));
  assert.equal(out.tooBig, undefined);
  assert.equal(out.ops[1]!.error, "RuntimeError: unreachable");
});

test("the words for no more memory are told from the others", () => {
  for (const e of ["RangeError: Array buffer allocation failed", "InternalError: out of memory", "Aborted(OOM)", "std::bad_alloc", TOO_BIG_SAID]) assert.equal(isMemoryError(e), true, e);
  for (const e of ["kernel returned an invalid solid", "room for the wall", new RangeError("Maximum call stack size exceeded")]) assert.equal(isMemoryError(e), false, String(e));
  assert.equal(isKernelStop("RuntimeError: Aborted()"), true);
});
