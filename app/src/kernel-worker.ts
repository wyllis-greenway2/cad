// The kernel's own thread (`in_132`): the geometry kernel runs here so that a heavy model does not freeze the page while it is being worked out. It takes an operation graph,
// answers with the result, and keeps nothing between jobs. `kernel-async.ts` is the other end.
import { kernel } from "./compiler/kernel/index.ts";
import { initKernelWeb } from "./compiler/kernel/web.ts";
import { hasMeshBodies } from "./compiler/kernel/mesh/interpret.ts";
import { heapBytes, seedWays, takeNewWays } from "./compiler/kernel/occt/web.mjs";
import { loadWays, addWays } from "./platform/way-store.ts";
import type { ExportQuality, KernelGraph, KernelResult, Vec } from "./compiler/kernel/adapter.ts";
import { evaluateInPieces, evaluateByBody, marksOf, type PieceHooks } from "./kernel-pieces.ts";
import { replayText } from "./kernel-replay.ts";
import { planPieces } from "./compiler/kernel/pieces.ts";

const send = (message: unknown, transfer: Transferable[] = []) => (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(message, transfer);
// (which way of making a hollow wall worked is written down when an answer has found out a new one, `platform/way-store.ts`)
// (for the job log in a saved file, `dec_speed_audit_fixes`: the same sum every time, so that a slow processor can be told from a slow model)
const probe = (): number => { const t = performance.now(); let x = 0; for (let i = 0; i < 300_000; i++) x = Math.sqrt(x + i); return x < 0 ? 0 : Math.round((performance.now() - t) * 10) / 10; };
const post = (message: { partial?: boolean; ready?: boolean; [key: string]: unknown }, transfer: Transferable[] = []) => {
  send(message.partial || message.ready || !("id" in message) ? message : { ...message, memMB: Math.round(heapBytes() / 1048576), probeMs: probe() }, transfer);
  const found = takeNewWays();
  if (found.length) void addWays(found);
};

const buffers = (r: KernelResult): Transferable[] => {
  const out: Transferable[] = [];
  if (r.mesh) out.push(r.mesh.vertices.buffer, r.mesh.normals.buffer, r.mesh.triangles.buffer);
  if (r.mesh?.sharp) out.push(r.mesh.sharp.buffer);
  for (const e of r.edges ?? []) out.push(e.pts.buffer);
  return out;
};

// (what was learned in earlier sessions is read first; a browser that is slow to give it is not waited for more than half a second)
const kept = Promise.race([loadWays(), new Promise<[string, string][]>((resolve) => setTimeout(() => resolve([]), 500))]);
Promise.all([initKernelWeb(), kept]).then(
  ([, ways]) => { seedWays(ways); post({ ready: true }); },
  (e: unknown) => post({ failed: String(e) }),
);
let stopId = -1; // (the job the page has asked to stop: a newer question is waiting, `dec_progressive_open`)
let skipCut = -1; // (the job whose section cut is not wanted any more: a newer question is waiting)
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
self.onmessage = (e: MessageEvent<{ id: number; graph: KernelGraph; draft?: boolean; lite?: boolean; eye?: Vec; cancel?: number; skipCut?: number; export?: ExportQuality; replay?: string }>) => {
  if (e.data.cancel !== undefined) { stopId = e.data.cancel; return; }
  if (e.data.skipCut !== undefined) { skipCut = e.data.skipCut; return; }
  try {
    if (e.data.replay !== undefined) { // a project made again here, where the kernel answers at once (`in_2100`)
      kernel.draft = false;
      kernel.lite = false;
      const replayed = replayText(kernel, e.data.replay);
      post({ id: e.data.id, replayed, heapMB: Math.round(heapBytes() / 1048576) });
      return;
    }
    if (e.data.export?.views) { // the views of a drawing (`dec_drawings`)
      void kernel.exportViews!(e.data.graph, e.data.export.views).then((exported) => post({ id: e.data.id, exported }), (err: unknown) => post({ id: e.data.id, failed: String(err) }));
      return;
    }
    if (e.data.export?.step) {
      void kernel.exportStep(e.data.graph, e.data.export.bodies, e.data.export.unit, e.data.export.schema, e.data.export.names).then((exported) => post({ id: e.data.id, exported }, exported.ok ? [exported.bytes.buffer] : []), (err: unknown) => post({ id: e.data.id, failed: String(err) }));
      return;
    }
    if (e.data.export) {
      void kernel.exportMesh(e.data.graph, e.data.export).then((exported) => post({ id: e.data.id, exported }, exported.ok ? [exported.vertices.buffer, exported.triangles.buffer] : []), (err: unknown) => post({ id: e.data.id, failed: String(err) }));
      return;
    }
    const started = performance.timeOrigin + performance.now(); // (the time on one clock for both threads, to tell where a trip's time went)
    kernel.draft = !!e.data.draft;
    kernel.lite = !!e.data.lite;
    const id = e.data.id;
    stopId = -1;
    // another order of the rounds, wanted only if it has fewer troubles (`onlyIfFewer`): nothing of it is sent on the way. A model made in pieces or body by body is made that way, as before (it can be stopped part way and shows how far it is): the count is not asked of it
    if (e.data.graph.onlyIfFewer && !e.data.draft && !e.data.lite) {
      if (!planPieces(e.data.graph) && !marksOf(e.data.graph).length) { void shapeThenCut().catch((err: unknown) => post({ id, failed: String(err) })); return; }
      delete e.data.graph.onlyIfFewer;
    }
    // a model of many parts apart is made in pieces, nearest the eye first, and what is made so far is sent as it goes (the page draws it, and ghosts for the rest); anything else is made whole, as it always was
    if (!e.data.draft && !e.data.lite && !hasMeshBodies(e.data.graph)) { // (mesh bodies are made whole: they are not parts apart of the exact shape)
      const hooks: PieceHooks = {
        partial: (r) => post({ id, partial: true, result: r }, buffers(r)),
        stopped: () => stopId === id,
        yieldNow: tick,
        now: () => performance.now(),
      };
      void evaluateInPieces(kernel, e.data.graph, e.data.eye, hooks).then((r) => r ?? evaluateByBody(kernel, e.data.graph, hooks)).then((r) => {
        if (r === "stopped") { post({ id, cancelled: true, heapMB: Math.round(heapBytes() / 1048576) }); return; }
        if (r === null) { void shapeThenCut().catch((err: unknown) => post({ id, failed: String(err) })); return; }
        post({ id, result: r, heapMB: Math.round(heapBytes() / 1048576), at: { started, sent: performance.timeOrigin + performance.now() } }, buffers(r));
      }).catch((err: unknown) => post({ id, failed: String(err) })); // (a `catch`, not a second handler: an answer too big to send also says so, or the page would wait for it)
      return;
    }
    whole();
    // A model with a section sheet cutting it: the shape is sent first and the exact cut faces, which take a boolean of the whole body, after it (`dec_speed_audit_fixes`). What is sent first is a part answer: the page
    // draws it, holds it for stale, and builds nothing on it, so nothing is ever made from the cut before the exact one is there. A newer question asked meanwhile stops the cut from being made at all.
    // (A model with projections is made whole: their lines are part of the drawing.)
    async function shapeThenCut() {
      const { sheets, ...uncut } = e.data.graph;
      if (!sheets?.length || e.data.graph.projections?.length) { whole(); return; }
      const before = performance.now();
      const first = kernel.evaluate(uncut);
      if (first.lost) { post({ id, result: first, heapMB: Math.round(heapBytes() / 1048576), at: { started, sent: performance.timeOrigin + performance.now() } }); return; }
      const part = { ms: Math.round(performance.now() - before), ...(first.perf ? { perf: first.perf } : {}), ops: first.ops };
      // (a step refused for want of memory is not shown: the whole answer says it, and the page makes it again on a new thread)
      if (!first.ops.some((o) => /too big for the kernel's memory/.test(o.error ?? ""))) post({ id, partial: true, result: first }, buffers(first));
      await tick();
      if (stopId === id || skipCut === id) { post({ id, cancelled: true, heapMB: Math.round(heapBytes() / 1048576), part }); return; }
      whole(part);
    }
    function whole(part?: unknown) {
    const result = kernel.evaluate(e.data.graph);
    post({ id: e.data.id, result, heapMB: Math.round(heapBytes() / 1048576), ...(part ? { part } : {}), at: { started, sent: performance.timeOrigin + performance.now() } }, buffers(result)); // (`heapMB`: how big its memory has grown: the page restarts it when that is high and nothing waits)
    }
  } catch (err) {
    post({ id: e.data.id, failed: String(err) });
  }
};
