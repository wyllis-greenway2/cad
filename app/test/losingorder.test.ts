// The other order of the rounds is made only as far as it takes to know that it loses (`onlyIfFewer`, `compile`): no body is described for it, and one that wins is answered as ever.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { troubles } from "../src/compiler/compile.ts";
import { createAsyncKernel } from "../src/kernel-async.ts";
import { marksOf } from "../src/kernel-pieces.ts";
import type { WorkerLike } from "../src/kernel-async.ts";
import type { KernelGraph, KernelResult } from "../src/compiler/kernel/adapter.ts";

await kernel.init();
const rect = (id: string, x: number) => ({ id: `s_${id}`, type: "sketch", plane: "XY", origin: 0, shape: "rect", w: 10, d: 10, at: [x, 5] });
const add = (id: string, target: string | null) => ({ id: `x_${id}`, type: "extrude", profile: `s_${id}`, distance: 10, mode: "add", ...(target ? { target } : {}) });
const bad = (id: string, target: string) => ({ id, type: "nothing-of-the-kind", target });
const graph = (...more: object[]): KernelGraph => ({ params: {}, ops: [rect("a", 5), add("a", null), ...more] } as unknown as KernelGraph);
const without = (r: KernelResult) => ({ volume: r.volume, faces: r.faces, edges: r.edges, bbox: r.bbox, bodies: r.bodies, ops: r.ops.map((o) => [o.id, o.error, o.skipped]) });

test("an order with as many troubles as it is to beat is answered without a body, and no further than the step that settled it", () => {
  const g = graph(bad("b1", "x_a"), rect("c", 35), add("c", "x_a"));
  const r = kernel.evaluate({ ...g, onlyIfFewer: { than: 1, aside: "~was~" } });
  assert.equal(r.lost, true);
  assert.equal(troubles(r), 1);
  assert.equal(r.mesh, null);
  assert.deepEqual(r.ops.map((o) => o.id), ["s_a", "x_a", "b1"]);
});

test("an order with fewer troubles is answered as if nothing had been asked of it, and a step made beside the model is not counted", () => {
  const g = graph(bad("b~was~1", "x_a"), bad("b2", "x_a"), rect("c", 35), add("c", "x_a"));
  const asked = kernel.evaluate({ ...g, onlyIfFewer: { than: 2, aside: "~was~" } });
  assert.equal(asked.lost, undefined);
  assert.deepEqual(without(asked), without(kernel.evaluate(g)));
});

test("on the kernel's thread a lost order is never what stands in while the next answer is made", () => {
  const posted: { id: number }[] = [];
  let answer: (e: { data: unknown }) => void = () => {};
  const w: WorkerLike = { postMessage: (m) => { posted.push(m as { id: number }); }, addEventListener: (t, f) => { if (t === "message") answer = f; } };
  const k = createAsyncKernel(() => {}, w);
  answer({ data: { ready: true } });
  const empty: KernelResult = { ops: [], finalId: null, volume: null, bbox: null, mesh: null, faces: null, edges: null, vertices: null, totalMs: 0 };
  const ask = (n: number) => k.evaluate({ params: {}, ops: [{ id: `o${n}`, type: "box" }] });
  ask(1);
  answer({ data: { id: posted.at(-1)!.id, result: { ...empty, volume: 1 } } });
  ask(2);
  answer({ data: { id: posted.at(-1)!.id, result: { ...empty, lost: true } } });
  assert.equal(ask(2).lost, true, "it is kept as the answer to its own question");
  const meanwhile = ask(3);
  assert.equal(meanwhile.volume, 1);
  assert.equal(meanwhile.lost, undefined);
});

const answered = (): KernelResult => ({ ops: [], finalId: null, volume: 1, bbox: null, mesh: null, faces: null, edges: null, vertices: null, totalMs: 0 });

test("a lost order is never put in the store kept between sessions, and its steps count as made", () => {
  const posted: { id: number; draft?: boolean }[] = [], stored: string[] = [];
  let answer: (e: { data: unknown }) => void = () => {};
  const w: WorkerLike = { postMessage: (m) => { posted.push(m as { id: number }); }, addEventListener: (t, f) => { if (t === "message") answer = f; } };
  const k = createAsyncKernel(() => {}, w, { store: { get: async () => null, put: (text) => { stored.push(text); }, clear: async () => {} } });
  answer({ data: { ready: true } });
  const spiral: KernelGraph = { params: {}, ops: [{ id: "r", type: "revolve", advance: 2 }] };
  const loser = { ...spiral, onlyIfFewer: { than: 1, aside: "~was~" } };
  k.evaluate(loser);
  answer({ data: { id: posted.at(-1)!.id, result: answered() } }); // (the rough one)
  answer({ data: { id: posted.at(-1)!.id, result: { ...answered(), lost: true } } });
  assert.deepEqual(stored, []);
  k.evaluate(spiral);
  assert.equal(posted.at(-1)!.draft, false, "no rough answer of steps already made");
  answer({ data: { id: posted.at(-1)!.id, result: answered() } });
  assert.deepEqual(stored, [JSON.stringify(spiral)]);
});

test("a model worked out body by body is still made so when it is the other order of the rounds", () => {
  const made = (id: string) => ({ id, type: "extrude", mode: "new" });
  assert.ok(marksOf({ params: {}, ops: [made("a"), made("b")] }).length);
  assert.equal(marksOf(graph()).length, 0);
});
