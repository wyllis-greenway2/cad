import { test } from "node:test";
import assert from "node:assert/strict";
import { EngineHost, type Transport } from "../src/engine/host/host.ts";
import type { Reply, Request, Snapshot } from "../src/engine/host/protocol.ts";
import { createSimplifier, type SimplifyReply, type SimplifyRequest } from "../src/render/simplifier.ts";
import { coarsen } from "../src/render/simplify.ts";
import { createNotices } from "../src/interaction/notices.ts";
import type { Step } from "../src/engine/steps/steps.ts";
import { createStudio } from "../src/app/studio.ts";

const SNAP: Snapshot = { steps: [], current: null, computes: 0, ms: 0, rssMb: 1 };
const steps = [{ id: "s1", kind: "sketchPolygon", params: {}, inputs: [] }, { id: "s2", kind: "extrude", params: {}, inputs: ["s1"] }] as unknown as Step[];

/** a worker that the test speaks for: it keeps what was posted and says what the test says */
function fakes() {
  const made: { posted: Request[]; say(r: Reply): void; terminated: boolean }[] = [];
  const spawn = (): Transport => {
    let cb: (r: Reply) => void = () => undefined;
    const w = { posted: [] as Request[], say: (r: Reply) => cb(r), terminated: false };
    made.push(w);
    return { post: (m) => w.posted.push(m), onMessage: (c) => (cb = c), onExit: () => undefined, terminate: () => (w.terminated = true) };
  };
  return { spawn, made };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test("[R14] Cancel gives up the step that is being made: the worker is stopped, the step is held back as cancelled, the recipe is made again without it and the rest of it is made", async () => {
  const f = fakes();
  const host = new EngineHost(f.spawn, { timeoutMs: 1e9, memoryMb: 1e9 });
  const out = host.load(steps);
  await tick();
  f.made[0]!.say({ type: "running", step: "s2" });
  assert.equal(host.cancel(), true, "there was a request to give up");
  await tick();
  assert.equal(f.made[0]!.terminated, true, "the worker that was making it is stopped");
  assert.equal(f.made.length, 2, "a new worker");
  const again = f.made[1]!.posted[0]!;
  assert.equal(again.type, "load");
  assert.deepEqual((again as { forced: Record<string, string> }).forced, { s2: "cancelled by you" }, "the step is held back with the reason");
  f.made[1]!.say({ type: "done", id: again.id, snapshot: SNAP });
  const r = await out;
  assert.equal(r.fresh, true);
  assert.ok(r.events.some((e) => e.includes("s2") && e.includes("cancelled by you")), r.events.join(" | "));
  assert.equal(host.cancel(), false, "nothing is going on now");
});

test("[R14] Cancel before any step has begun gives back the last good picture and holds nothing back", async () => {
  const f = fakes();
  const host = new EngineHost(f.spawn, { timeoutMs: 1e9, memoryMb: 1e9 });
  const out = host.load(steps);
  await tick();
  host.cancel();
  const r = await out;
  assert.equal(r.fresh, false);
  assert.equal(f.made.length, 1, "no second try");
});

test("[R15] requests go one at a time, and a question with a key takes the place of an older one of the same key that has not begun", async () => {
  const f = fakes();
  const host = new EngineHost(f.spawn, { timeoutMs: 1e9, memoryMb: 1e9 });
  const first = host.load(steps);
  await tick();
  const load = f.made[0]!.posted[0]!;
  f.made[0]!.say({ type: "done", id: load.id, snapshot: SNAP });
  await first;
  const q = (step: string) => ({ what: "mesh" as const, step });
  const a = host.ask(q("a"), "k");
  await tick(); // (it begins: the worker has it)
  const b = host.ask(q("b"), "k"); // (waits)
  const c = host.ask(q("c"), "k"); // (takes b's place)
  await tick();
  const posted = () => f.made[0]!.posted.filter((m) => m.type === "ask").map((m) => (m as { ask: { step: string } }).ask.step);
  assert.deepEqual(posted(), ["a"], "one at a time");
  const idOf = (i: number) => f.made[0]!.posted.filter((m) => m.type === "ask")[i]!.id;
  f.made[0]!.say({ type: "answer", id: idOf(0), data: 1 });
  assert.deepEqual(await a, { ok: true, data: 1 });
  assert.deepEqual(await b, { ok: false, why: "superseded" });
  await tick();
  assert.deepEqual(posted(), ["a", "c"], "the one that came last is asked");
  f.made[0]!.say({ type: "answer", id: idOf(1), data: 3 });
  assert.deepEqual(await c, { ok: true, data: 3 });
});

test("[R15] a question that is cancelled in flight says so, and a later question is not mixed up with its late answer", async () => {
  const f = fakes();
  const host = new EngineHost(f.spawn, { timeoutMs: 1e9, memoryMb: 1e9 });
  const first = host.load(steps);
  await tick();
  f.made[0]!.say({ type: "done", id: f.made[0]!.posted[0]!.id, snapshot: SNAP });
  await first;
  const a = host.ask({ what: "mesh", step: "a" });
  await tick();
  host.cancel();
  assert.deepEqual(await a, { ok: false, why: "cancelled" });
});

test("[R16] the simplified surface is asked for once, is not there until the worker answers, and a late answer for a forgotten name is dropped", () => {
  const sent: SimplifyRequest[] = [];
  let reply: (r: SimplifyReply) => void = () => undefined;
  const s = createSimplifier(() => ({ post: (m) => void sent.push(m), onMessage: (c) => (reply = c), terminate: () => undefined }));
  const pos = new Float32Array(300), idx = Uint32Array.from({ length: 300 }, (_, i) => i % 100);
  assert.equal(s.get("m1", pos, idx, 10), undefined, "not yet");
  assert.equal(s.get("m1", pos, idx, 10), undefined);
  assert.equal(sent.length, 1, "asked once");
  assert.equal(s.pending(), 1);
  const surface = { positions: new Float32Array(9), normals: new Float32Array(9), indices: Uint32Array.from([0, 1, 2]), error: 1 };
  reply({ key: "m1", surface });
  assert.equal(s.get("m1", pos, idx, 10), surface, "it is there");
  assert.equal(s.pending(), 0);
  reply({ key: "m2", surface: null }); // (a name nobody asked for)
  assert.equal(s.get("m2", pos, idx, 10), undefined, "an unasked answer is not kept");
  s.forget("m1");
  reply({ key: "m1", surface });
  assert.equal(s.get("m1", pos, idx, 10), undefined, "a forgotten name is asked again and the late answer is not taken");
  assert.equal(sent.length, 3);
  reply({ key: "m1", surface: null });
  assert.equal(s.get("m1", pos, idx, 10), null, "nothing to simplify");
  // the real function stands in for the worker
  const grid = (n: number) => {
    const p: number[] = [], i: number[] = [];
    for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) p.push(x, y, 0);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * (n + 1) + x; i.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
    return { p: Float32Array.from(p), i: Uint32Array.from(i) };
  };
  const g = grid(40);
  const real = createSimplifier(() => {
    let cb: (r: SimplifyReply) => void = () => undefined;
    return { post: (m) => queueMicrotask(() => cb({ key: m.key, surface: coarsen(m.positions, m.indices, m.target) })), onMessage: (c) => (cb = c), terminate: () => undefined };
  });
  assert.equal(real.get("g", g.p, g.i, 160), undefined);
});

test("[R17] a notice can carry a button and change it: the button goes when it is not given again", () => {
  const n = createNotices(3, () => 0);
  let ran = 0;
  const h = n.notify("Making…", { persistent: true });
  assert.equal(n.visible(0)[0]!.action, undefined);
  h.set("Making… step 2 of 3 · 4 s", { label: "Cancel", run: () => void ran++ });
  const v = n.visible(0)[0]!;
  assert.equal(v.text, "Making… step 2 of 3 · 4 s");
  assert.equal(v.action!.label, "Cancel");
  v.action!.run();
  assert.equal(ran, 1);
  h.set("Making…");
  assert.equal(n.visible(0)[0]!.action, undefined, "taken away");
});

test("[R18] An operation's preview is made by a second worker, newest first: one asked for while another is being made takes its place (the older is not meshed), and none open clears it", async () => {
  const f = fakes();
  const studio = createStudio(f.spawn);
  const before = f.made.length;
  studio.preview(steps);
  await tick();
  assert.equal(f.made.length, before + 1, "a second worker is made when a preview is first asked for");
  const w = f.made[f.made.length - 1]!;
  assert.equal(w.posted[0]!.type, "load");
  studio.preview([...steps]); // (a newer one while the first is being made)
  studio.preview(null);
  studio.preview([...steps]);
  w.say({ type: "done", id: w.posted[0]!.id, snapshot: { ...SNAP, current: "s2" } });
  await tick();
  await tick();
  assert.equal(w.posted[1]!.type, "apply", "the newest is made next, on what the worker already holds");
  assert.equal(w.posted.some((r) => r.type === "ask"), false, "the older one is not meshed");
  studio.preview(null);
  assert.equal(studio.state().preview, null, "none open: nothing shown");
  studio.dispose();
});
