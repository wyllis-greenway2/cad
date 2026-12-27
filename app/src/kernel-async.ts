// The kernel as the app sees it, but worked out on its own thread (`in_132`). `evaluate` stays the same call: it answers at once with the result for this graph if it is known
// (the cache), else with the last result there was (the picture lags a little) and asks the worker, newest request first, one at a time. When an answer comes `onChange` is called
// so the app compiles again and picks the new result up from the cache. A heavy model therefore never freezes the page; it just takes a moment to appear.
import { lowMemory } from "./shared/memory.ts";
import type { ExportQuality, ExportResult, Kernel, KernelJob, KernelGraph, KernelResult, ReplayAnswer, StepResult, ExactFormat, Vec, ViewsResult } from "./compiler/kernel/adapter.ts";
import type { ViewRequest } from "./operation/drawing.ts";
import type { ResultStore as Store } from "./platform/result-store.ts";
import { TOO_BIG_SAID, isMemoryError, isKernelStop } from "./shared/toobig.mjs";
type ResultStore = Store<KernelResult>; // (the store is made for the kernel's answer without knowing it: the platform layer does not import the compiler)

/** The size (MB) of its memory above which the kernel makes no more steps (`memoryStopMb` in `interpreter.mjs`): a thread this big is restarted before the next job, whatever it was at its first answer (`in_997`). */
const KERNEL_MEMORY_STOP_MB = 3300;
const EMPTY: KernelResult = { ops: [], finalId: null, volume: null, bbox: null, mesh: null, faces: null, edges: null, vertices: null, totalMs: 0 };
const KEEP = 24; // results kept, newest last
/** The triangles the kept results may hold together: a big model's meshes are dropped before there are 24 of them (the newest few stay whatever their size). */
const KEEP_TRIANGLES = lowMemory ? 1_000_000 : 3_000_000;
const KEEP_ALWAYS = 4;
function trim(cache: Map<string, KernelResult>): void {
  let held = 0;
  for (const r of cache.values()) held += (r.mesh?.triangles.length ?? 0) / 3;
  for (const [key, r] of cache) {
    if (cache.size <= KEEP && (cache.size <= KEEP_ALWAYS || held <= KEEP_TRIANGLES)) break;
    held -= (r.mesh?.triangles.length ?? 0) / 3;
    cache.delete(key); // (the oldest first: one asked for again is put last)
  }
}
const KEEP_JOBS = 30; // jobs noted for the shared state file, newest last
const HIGH_MB = 2000; // (a thread that stops without a word of why with a memory at least this big is taken to have run out of it)
const BACKSTOP_MS = 900000; // (a job still going after a quarter of an hour is taken for broken; the person stops one sooner with Cancel, `in_2471`: no shorter wait is a limit, since some work takes minutes)
const CANCEL_QUIET_MS = 3000; // (a question that was cancelled is not asked again for this long: the page is taking the step back meanwhile)

export interface AsyncKernel extends Kernel {
  draft: boolean;
  lite: boolean;
  /** is the worker still working something out */
  readonly pending: boolean;
  /** stop what the thread is working on and what waits for it (the Cancel of the working notice, `dec_work_limits_hold`); the thread is replaced */
  cancel(): void;
}

/** The part of a worker this needs (so a test can stand in for it). */
export interface WorkerLike { postMessage(m: unknown): void; addEventListener(type: "message" | "error" | "messageerror", f: (e: any) => void): void; /** stop it at once (a real worker can; a stand-in need not) */ terminate?(): void } // eslint-disable-line @typescript-eslint/no-explicit-any
/** The thread `early.ts` started while the app was still loading, once (a restart makes its own). */
const takeEarlyKernel = (): WorkerLike | null => { const w = (globalThis as unknown as { __earlyKernel?: WorkerLike }).__earlyKernel ?? null; (globalThis as unknown as { __earlyKernel?: WorkerLike }).__earlyKernel = undefined; return w; };
const spawn = (): WorkerLike => takeEarlyKernel() ?? new Worker(new URL("./kernel-worker.ts", import.meta.url), { type: "module" });

/** What the kernel says when a job cannot be answered: an error on the last operation of the graph, so the step that asked for it is the one that is reported (and is taken back). */
/** The answer to a job that could not be made: the step that asked has the error. What was drawn before stays drawn (`shown`: the last answer that was made; a model of hundreds of parts whose newest step cannot be made was a blank screen, `in_997`). */
const failedResult = (graph: KernelGraph, error: string, ms = 0, shown: KernelResult = EMPTY): KernelResult => ({ ...shown, stale: undefined, gaveUp: true, ops: graph.ops.map((o, i) => ({ id: o.id, type: o.type, error: i === graph.ops.length - 1 ? error : null, ms: i === graph.ops.length - 1 ? ms : 0 })) });

/**
 * `limitMs`: how long a job may take (`in_255`: a body scaled to half a million times its size did not come back from the kernel, and with the worker stuck on it nothing after it was ever answered). A job that
 * takes longer is given up: the worker is stopped and a new one started, and the job is answered as an error, so the step that asked for it is refused and the page works again.
 */
export function createAsyncKernel(onChange: () => void, first: WorkerLike = spawn(), opts: { limitMs?: number; respawn?: () => WorkerLike; /** the size (MB) the thread's memory may grow to before it is restarted when nothing waits (default 1800), and before it is restarted even though jobs wait (default 3000; the most the kernel can have is 4096) */ restartMb?: number; hardMb?: number; /** answers kept from earlier sessions (`dec_description_cache`) */ store?: ResultStore | null; } = {}): AsyncKernel {
  const store = opts.store ?? null;
  const asked = new Set<string>(); // (the graphs the store has been asked for: once each)
  const limit = opts.limitMs ?? BACKSTOP_MS;
  const respawn = opts.respawn ?? spawn;
  const [restartMb, hardMb] = [opts.restartMb ?? 1800, opts.hardMb ?? 3000];
  let heapMb = 0; // (how big the thread's memory has grown, as its last answer said)
  let baseMb = 0; // (how big it was at its first answer: what making the model from nothing takes. A thread is restarted only when it has grown well beyond this: a model that needs more than the limit would otherwise be restarted after every answer and made again from nothing each time, `in_857`)
  const grown = () => heapMb > baseMb * 1.4;
  // how much the memory has grown by a job after the first (the biggest lately, a little over): a job begun with less room than that would be refused part way, so the thread is restarted before it, not in the middle of it (`in_1275`)
  let jobStartMb = 0, maxGrow = 0;
  const headroom = (): number => Math.min(1500, Math.round(maxGrow * 1.25));
  const tooFull = (): boolean => baseMb > 0 && maxGrow > 0 && heapMb > baseMb * 1.2 && heapMb + headroom() > KERNEL_MEMORY_STOP_MB;
  let lastDone: { key: string; graph: KernelGraph } | null = null; // (the last whole answer: a new thread makes it again at once when it has nothing else to do, so the model is warm for the next edit, `in_1275`)
  let warm: { key: string; graph: KernelGraph } | null = null;
  const retried = new Set<string>(); // (the jobs that were refused for want of memory and are made again once on a new thread)
  let worker = first;
  let up = false; // (the current worker has said it is ready)
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cache = new Map<string, KernelResult>();
  let last: KernelResult = EMPTY;
  let good: KernelResult = EMPTY; // (the last whole answer that was made, or the one the page says it draws: what stays on the screen when a model is too big to work out, `in_3488` answer 9)
  /** the answer for a model that is too big: the last good picture under the errors of this graph */
  const kept = (graph: KernelGraph, error: string, ms = 0): KernelResult => { const shown = good.mesh ? good : last; return { ...failedResult(graph, error, ms, shown), tooBig: shown.mesh ? "kept" : "part" }; };
  // when the page last said that another answer than `last` is the one drawn (`showing`): an answer to a question asked before that is for a model the person has since left (a step being made when it was undone),
  // so it is kept for when it is asked for again but does not become what stands in (the audit of `in_2029`: the undone model came back for a moment when its late answer arrived)
  let shownAt = -1;
  const left = (job: { at?: number }): boolean => job.at !== undefined && job.at < shownAt;
  let thinned: { of: KernelResult; ids: string; value: KernelResult } | null = null;
  /** `r` without the bodies `gone` (their places in `r.bodies`): the triangles of the bodies that stay, so that deleting one body of many does not blank the rest while the answer is worked out; null when the answer does not say whose each triangle is (a rough one). */
  const without = (r: KernelResult, gone: Set<number>): KernelResult | null => {
    if (!r.mesh || !r.faces?.length || !r.bodies) return null;
    const keep: number[] = [], skins: number[] = [], mine = r.mesh.skins ?? [];
    const meshed = (at: number): boolean => { for (let i = 0; i < mine.length; i += 2) if (at >= mine[i]! && at < mine[i]! + mine[i + 1]!) return true; return false; };
    for (const f of r.faces) {
      if (f.body === undefined) return null;
      if (gone.has(f.body)) continue;
      for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = g.start; i < g.start + g.count; i++) { if (i === g.start && meshed(i)) skins.push(keep.length, g.count); keep.push(r.mesh.triangles[i]!); }
    }
    // (no faces, edges or corners: their places in the mesh are no longer these; the lines of the corners go with them, as they do not say whose they are)
    return { ...r, mesh: { vertices: r.mesh.vertices, normals: r.mesh.normals, triangles: Uint32Array.from(keep), ...(skins.length ? { skins: Uint32Array.from(skins) } : {}) }, bodies: r.bodies.filter((_, i) => !gone.has(i)), faces: null, edges: null, vertices: null, vertexBodies: undefined, sections: undefined };
  };
  let busy: { id: number; key: string; graph: KernelGraph; /** the whole answer to ask for when this rough one is in (`in_2200`) */ after?: { key: string; graph: KernelGraph }; asked?: { resolve: (r: ExportResult | StepResult | ReplayAnswer) => void }; /** the job is a project being made again, not a model */ replay?: true; at?: number; posted?: number; /** the answers so far of a model made in pieces have begun to come (`dec_progressive_open`) */ pieces?: boolean; /** and the thread has been asked to stop (a newer question is waiting) */ stopping?: boolean; /** asked for a project that has since been left (`clear`): its answer is not what stands in */ old?: boolean } | null = null;
  const replays: { text: string; resolve: (r: ReplayAnswer) => void }[] = []; // (the projects waiting to be made again against the kernel's answers, `in_2100`: each is answered, none is dropped for a newer one)
  const exports: { graph: KernelGraph; quality: ExportQuality; resolve: (r: ExportResult | StepResult) => void }[] = []; // (the exports waiting: each is answered, none is dropped for a newer one)
  let queued: { key: string; graph: KernelGraph; draft: boolean; lite: boolean; at: number; eye?: Vec; /** the whole answer asked for after this rough one (`in_2200`) */ after?: { key: string; graph: KernelGraph } } | null = null;
  const madeSteps: string[] = []; // (the step lists answered whole lately: a question that differs from one of them only in its section sheets or projections makes no step again)
  let skipped = -1; // (the job whose section cut the thread was last told to leave)
  let counter = 0;
  const log: KernelJob[] = [];
  /** notes a job that has ended: what was asked, how long it waited and ran, and its slowest steps */
  const slowest = (ops: KernelResult["ops"] = []): { slowest?: [string, string, number][] } => {
    const made = ops.filter((o) => !(o as { cached?: boolean }).cached && o.ms >= 1).sort((a, b) => b.ms - a.ms).slice(0, 3);
    return made.length ? { slowest: made.map((o) => [o.id, (o as { type?: string }).type ?? "", Math.round(o.ms)]) } : {};
  };
  const whole = (perf: object) => Object.fromEntries(Object.entries(perf).map(([n, v]) => [n, Math.round(v as number)]));
  const note = (job: NonNullable<typeof busy>, r?: KernelResult, end?: KernelJob["end"], threadMs?: number, said?: { memMB?: number; probeMs?: number; part?: { ms: number; perf?: object; ops?: KernelResult["ops"] } }) => {
    const now = performance.now(), posted = job.posted ?? now;
    const heap = said?.memMB ?? (heapMb || undefined), part = said?.part; // (a job that was given up says nothing: the memory is what was last heard)
    log.push({ at: Math.round(posted), kind: job.replay ? "replay" : job.asked ? "export" : job.key.startsWith("draft:") ? "draft" : job.key.startsWith("lite:") ? "lite" : "full", waitMs: Math.round(posted - (job.at ?? posted)), ms: Math.round(now - posted), ...(threadMs !== undefined ? { threadMs: Math.round(threadMs) } : {}), ...(r ? { ops: r.ops.length } : {}), ...(r?.perf ? { perf: whole(r.perf) } : {}), ...slowest(r?.ops), ...(end ? { end } : {}), ...(heap !== undefined ? { heapMB: heap } : {}), ...(said?.probeMs !== undefined ? { probeMs: said.probeMs } : {}), ...(part ? { part: { ms: part.ms, ...(part.perf ? { perf: whole(part.perf) } : {}), ...slowest(part.ops) } } : {}) });
    if (log.length > KEEP_JOBS) log.shift();
  };
  /** A thread whose memory has grown big is stopped and a new one started (the memory of a kernel only grows: a heavy model leaves it big for the rest of the session, and the next edits add to it until the browser stops it). What it kept is lost: the next answer is worked out from nothing, and the answers the page has kept (the last few) are still shown. */
  const restart = (why: string) => {
    console.warn(`the kernel's thread is restarted: its memory was ${heapMb} MB (${why})`);
    warm = lastDone && baseMb > 0 && baseMb < KERNEL_MEMORY_STOP_MB * 0.8 ? lastDone : null; // (not for a model that is over the limit from its start: that would be made again for ever)
    heapMb = 0;
    baseMb = 0;
    jobStartMb = 0;
    maxGrow = 0;
    up = false;
    try { worker.terminate?.(); } catch { /* (already gone) */ }
    worker = respawn();
    attach(worker);
  };
  const pump = () => {
    if (busy) return;
    if ((heapMb > KERNEL_MEMORY_STOP_MB || (heapMb > hardMb && grown()) || tooFull()) && up) { restart(tooFull() && heapMb <= KERNEL_MEMORY_STOP_MB ? "no room for the next job" : "too big to go on"); return; } // (the jobs wait for the new thread: it says when it is ready, and the next pump posts them)
    if (!up) return;
    const again = replays.shift();
    if (again) {
      const job = { id: ++counter, key: "", graph: { params: {}, ops: [] } as KernelGraph, asked: { resolve: again.resolve as (r: ExportResult | StepResult | ReplayAnswer) => void }, replay: true as const, posted: performance.now() };
      busy = job;
      worker.postMessage({ id: job.id, graph: job.graph, replay: again.text });
      timer = setTimeout(() => stuck(job.id), limit); // (a model of hundreds of steps takes a while, and every step is made)
      (timer as { unref?: () => void }).unref?.();
      return;
    }
    const wanted = exports.shift();
    if (wanted) {
      const job = { id: ++counter, key: "", graph: wanted.graph, asked: { resolve: wanted.resolve as (r: ExportResult | StepResult | ReplayAnswer) => void }, posted: performance.now() };
      busy = job;
      worker.postMessage({ id: job.id, graph: wanted.graph, export: wanted.quality });
      timer = setTimeout(() => stuck(job.id), limit);
      (timer as { unref?: () => void }).unref?.();
      return;
    }
    if (!queued) return;
    const { key, graph, draft, lite, at, eye, after } = queued;
    queued = null;
    const job = { id: ++counter, key, graph, at, posted: performance.now(), ...(after ? { after } : {}) };
    jobStartMb = baseMb ? heapMb : 0; // (the first job of a thread makes the whole model: its growth says nothing of what an edit costs)
    busy = job;
    worker.postMessage({ id: job.id, graph, draft, lite, ...(eye ? { eye } : {}) });
    timer = setTimeout(() => stuck(job.id), jobLimit());
    (timer as { unref?: () => void }).unref?.(); // (a timer must not keep a process alive that has nothing else to do)
  };
  /** how long a job may go on: only the backstop (`BACKSTOP_MS`); a stuck one is stopped by the person with Cancel (`in_2471`) */
  const jobLimit = () => limit;
  /** the step lists that stopped a thread: a graph that begins with one of them is answered at once with the error on the step that was last, not sent to the thread to hang it again */
  const stoppedLists: { params: string; ops: string[]; /** stopped for its time or its memory, not a crash of another kind */ big: boolean }[] = [];
  const cancelled = new Map<string, number>(); // (the questions the person cancelled, and until when they are not asked again)
  const stuck = (id: number, byHand = false, died?: string) => {
    if (!busy || busy.id !== id) return;
    const job = busy;
    busy = null;
    up = false;
    if (timer) clearTimeout(timer);
    note(job, undefined, byHand ? "cancelled" : "failed");
    const full = !!died && isMemoryError(died);
    const why = (timed: string): string => (byHand ? "cancelled" : full ? TOO_BIG_SAID : died ? `the kernel's thread failed: ${died}` : timed);
    try { worker.terminate?.(); } catch { /* (already gone) */ }
    if (!byHand && !died) console.error(`the kernel's thread was stopped after ${Math.round(jobLimit() / 1000)} seconds on a job`);
    if (job.asked && job.replay) { job.asked.resolve({ ok: false, error: why(`the kernel was still making the project again after ${Math.round(limit / 1000)} seconds and was stopped`) }); worker = respawn(); attach(worker); pump(); return; }
    if (job.asked) { job.asked.resolve({ ok: false, error: why(`the kernel was still working on the export after ${Math.round(limit / 1000)} seconds and was stopped`) }); worker = respawn(); attach(worker); pump(); return; }
    if (byHand) cancelled.set(job.key, performance.now() + CANCEL_QUIET_MS);
    else if (!job.key.startsWith("draft:") && !job.key.startsWith("lite:")) { stoppedLists.push({ params: JSON.stringify(job.graph.params), ops: job.graph.ops.map((o) => JSON.stringify(o)), big: !died || full }); if (stoppedLists.length > 5) stoppedLists.shift(); }
    const said = why(`the kernel was still working on that after ${Math.round(jobLimit() / 1000)} seconds and was stopped: it cannot be made (try something smaller)`);
    cache.set(job.key, byHand || (died && !full) ? failedResult(job.graph, said, jobLimit(), last) : kept(job.graph, said, jobLimit()));
    worker = respawn();
    attach(worker);
    onChange();
  };
  let resolveReady: () => void = () => {};
  let rejectReady: (e: Error) => void = () => {};
  const ready = new Promise<void>((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const onMessage = (e: MessageEvent<{ ready?: boolean; failed?: string; id?: number; heapMB?: number; memMB?: number; probeMs?: number; part?: { ms: number; perf?: object; ops?: KernelResult["ops"] }; partial?: boolean; cancelled?: boolean; result?: KernelResult; exported?: ExportResult | StepResult; replayed?: ReplayAnswer; at?: { started: number; sent: number } }>) => {
    const received = performance.timeOrigin + performance.now();
    const m = e.data;
    if (m.ready) {
      up = true; resolveReady();
      if (!queued && !busy && warm) { queued = { key: warm.key, graph: warm.graph, draft: false, lite: false, at: performance.now() }; } // (nothing is asked yet: the model is made again while the page is idle, so the next edit finds it warm)
      warm = null;
      pump();
      return;
    }
    if (m.id === undefined) return void rejectReady(new Error(m.failed ?? "the kernel could not start"));
    const job = busy;
    if (!job || job.id !== m.id) return; // (the answer to a job that was given up)
    if (m.partial && m.result) { // the parts made so far of a model made in pieces: shown at once, the job goes on (`dec_progressive_open`); each answer is a sign that it is alive, so its time starts again
      job.pieces = true;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => stuck(job.id), jobLimit());
      (timer as { unref?: () => void }).unref?.();
      if (!left(job) && !job.old) last = { ...m.result, stale: true };
      onChange();
      return;
    }
    busy = null;
    note(job, m.result, m.cancelled ? "cancelled" : m.failed ? "failed" : undefined, m.at ? m.at.sent - m.at.started : undefined, m);
    if (m.cancelled) { if (timer) clearTimeout(timer); if (typeof m.heapMB === "number") heapMb = m.heapMB; pump(); return; } // (stopped for a newer question: what was made stays on the screen)
    if (timer) clearTimeout(timer);
    if (typeof m.heapMB === "number") { if (jobStartMb > 0) maxGrow = Math.max(maxGrow * 0.9, m.heapMB - jobStartMb); heapMb = m.heapMB; if (!baseMb) baseMb = heapMb; }
    // the thread ran out of memory, or its WebAssembly stopped: it is not used again (`dec_work_limits_hold` section 4)
    const full = !!m.failed && (isMemoryError(m.failed) || (isKernelStop(m.failed) && (m.memMB ?? heapMb) >= HIGH_MB));
    const broken = !!m.failed && (full || isKernelStop(m.failed));
    if (job.asked) {
      job.asked.resolve(m.replayed ?? m.exported ?? { ok: false, error: full ? TOO_BIG_SAID : m.failed ?? (job.replay ? "the kernel could not make the project again" : "the kernel could not make the mesh") });
      if (broken) restart("an export or a replay stopped it"); // i18n:ok the console
      pump();
      return;
    }
    if (m.failed) {
      console.error("the kernel's thread failed on a job:", m.failed);
      if (full && !retried.has(job.key)) { // (once more on a new thread, whose memory is empty)
        retried.add(job.key);
        if (!queued) queued = { key: job.key, graph: job.graph, draft: job.key.startsWith("draft:"), lite: job.key.startsWith("lite:"), at: performance.now() };
        restart("out of memory"); // i18n:ok the console
        return;
      }
      retried.delete(job.key);
      cache.set(job.key, full ? kept(job.graph, TOO_BIG_SAID) : failedResult(job.graph, m.failed, 0, last)); // (an answer, so what waits for it is not held up for ever, and the step that asked is reported)
      if (broken) restart(full ? "out of memory" : "it stopped"); // i18n:ok the console
      onChange();
      if (broken) return; // (the new thread says when it is ready)
    }
    const refused = !!m.result?.ops.some((o) => /too big for the kernel's memory/.test(o.error ?? ""));
    if (refused && !retried.has(job.key)) { // a step was refused for want of memory: not shown; the thread is restarted and the job made again once (`in_1275`)
      retried.add(job.key);
      if (!queued) queued = { key: job.key, graph: job.graph, draft: job.key.startsWith("draft:"), lite: job.key.startsWith("lite:"), at: performance.now() };
      restart("a step was refused for want of memory");
      return;
    }
    if (m.result && refused) { // (refused again on a new thread: the last good picture stays, under this graph's errors; with none, what could be made is shown. Nothing of it is kept for later)
      retried.delete(job.key);
      const answer: KernelResult = good.mesh ? { ...good, stale: undefined, gaveUp: true, tooBig: "kept", ops: m.result.ops } : { ...m.result, gaveUp: true, tooBig: "part" };
      cache.set(job.key, answer);
      trim(cache);
      if (!left(job) && !job.old) last = answer;
      onChange();
    } else if (m.result) {
      retried.delete(job.key);
      if (!job.key.startsWith("draft:") && !job.key.startsWith("lite:") && !m.result.stale && !m.result.lost && !m.result.ops.some((o) => o.error) && !left(job) && !job.old) good = m.result;
      if (!job.key.startsWith("draft:") && !job.key.startsWith("lite:") && !m.result.stale) { if (!m.result.lost && !job.old) lastDone = { key: job.key, graph: job.graph }; madeSteps.push(JSON.stringify(job.graph.ops)); if (madeSteps.length > 4) madeSteps.shift(); } // (a lost order's steps were made too: no rough answer of them is asked for again)
      if (job.at !== undefined && job.posted !== undefined) { const now = performance.now(); const tripMs = now - job.posted; m.result.trip = { waitMs: job.posted - job.at, tripMs, messageMs: tripMs - (m.result.totalMs ?? 0), ...(m.at ? { toThreadMs: m.at.started - (performance.timeOrigin + job.posted), threadMs: m.at.sent - m.at.started, backMs: received - m.at.sent } : {}) }; }
      cache.set(job.key, m.result);
      if (store && !job.key.startsWith("draft:") && !job.key.startsWith("lite:") && !m.result.stale && !m.result.lost) store.put(job.key, m.result); // (the whole answers only: a rough one made while a size is dragged is not kept, nor one with no body in it, which would be written over the winner's: the store writes the last one asked)
      trim(cache);
      if (!left(job) && !job.old && !m.result.lost) last = m.result; // (a lost order has no body: it is never what stands in while the next answer is made)
      onChange();
    }
    if (job.after && m.result && !queued && (busy as { key: string } | null)?.key !== job.after.key && !cache.has(job.after.key)) queued = /* (what was told of the rough answer may already have asked for the whole one: it is not made a second time) */ { key: job.after.key, graph: job.after.graph, draft: false, lite: false, at: performance.now() }; // (the rough answer is in and drawn: the whole one is made now, `in_2200`)
    if ((heapMb > KERNEL_MEMORY_STOP_MB || (heapMb > restartMb && grown()) || tooFull()) && !queued && exports.length === 0) { restart("nothing is waiting"); return; }
    pump();
  };
  const attach = (w: WorkerLike) => {
    w.addEventListener("message", onMessage);
    w.addEventListener("error", (e: ErrorEvent) => {
      rejectReady(new Error(e.message || "the kernel's thread failed"));
      if (w !== worker) return; // (an old thread)
      // a thread that has died is not waited for: the job it had is answered as an error and a new thread is started, so nothing is left waiting for an answer that cannot come
      const job = busy;
      if (job) stuck(job.id, false, e.message || "the kernel's thread failed");
    });
    w.addEventListener("messageerror", () => { if (w === worker && busy) stuck(busy.id, false, "out of memory"); }); // (an answer the page had no room to take in) i18n:ok told apart by `isMemoryError`, not shown
  };
  attach(worker);
  // the thread started ahead of the app may have spoken before anyone listened (`vite.config.ts` keeps what it said): without this, its "ready" was lost and the page waited for it forever
  const said = (worker as { said?: Parameters<typeof onMessage>[0]["data"] }).said;
  if (said) onMessage({ data: said } as Parameters<typeof onMessage>[0]);
  const self: AsyncKernel = {
    name: "occt (worker)",
    lagging: true,
    draft: false,
    lite: false,
    eye: undefined as Vec | undefined,
    init: () => ready,
    cancel() {
      const job = busy;
      queued = null;
      for (const e of exports.splice(0)) e.resolve({ ok: false, error: "cancelled" } as ExportResult | StepResult);
      for (const r of replays.splice(0)) r.resolve({ ok: false, error: "cancelled" });
      if (job) stuck(job.id, true);
      else if (!up) { try { worker.terminate?.(); } catch { /* (already gone) */ } worker = respawn(); attach(worker); onChange(); } // (a thread that never became ready is replaced: Cancel is the way out of a start that hangs)
      else onChange();
    },
    clear() {
      last = good = EMPTY; // (`shownAt` is left alone: a project being opened has asked its question before the page clears the model before it, and its parts must still show as they come)
      lastDone = warm = null; // (nor does a new thread make the model before again)
      if (busy && queued) busy.old = true; // (a job still going while a newer question waits is for the model before)
    },
    /**
     * The answer that is drawn now. `last` was only what the thread finished last, and an answer taken from the cache (the model after Ctrl+Z, or at an earlier step) is not that: the next change then showed, until
     * its own answer came, the model as it was before the undo (`in_2028`: a body moved, the move undone, its diameter changed: it stood where it had been moved to for a moment).
     */
    showing(r: KernelResult) { if (r.stale) return; if (!r.gaveUp && r.mesh && r.faces) good = r; if (r === last) return; last = r; shownAt = performance.now(); },
    jobs: () => log.slice(),
    noteJob(job) { log.push(job); if (log.length > KEEP_JOBS) log.shift(); },
    get pending() { return busy !== null || queued !== null || exports.length > 0 || replays.length > 0; },
    replay(text: string): Promise<ReplayAnswer> {
      return new Promise((resolve) => { replays.push({ text, resolve }); pump(); });
    },
    exportMesh(graph: KernelGraph, quality: ExportQuality): Promise<ExportResult> {
      return new Promise((resolve) => { exports.push({ graph, quality, resolve: (r) => resolve(r as ExportResult) }); pump(); });
    },
    exportStep(graph: KernelGraph, bodies?: string[], unit?: "in", schema?: ExactFormat, names?: Record<string, string>): Promise<StepResult> {
      // the same queue as the mesh exports (one at a time, none dropped); the answer is a STEP result and is handed back as one
      return new Promise((resolve) => { exports.push({ graph, quality: { tolerance: 0, angular: 0, step: true, ...(unit ? { unit } : {}), ...(schema ? { schema } : {}), ...(bodies ? { bodies } : {}), ...(names ? { names } : {}) }, resolve: (r) => resolve(r as StepResult) }); pump(); });
    },
    exportViews(graph: KernelGraph, requests: ViewRequest[]): Promise<ViewsResult> {
      // the same queue as the exports (one at a time, none dropped): a drawing's views are asked of the thread that has the model (`dec_drawings`)
      return new Promise((resolve) => { exports.push({ graph, quality: { tolerance: 0, angular: 0, views: requests }, resolve: (r) => resolve(r as unknown as ViewsResult) }); pump(); });
    },
    evaluate(graph: KernelGraph): KernelResult {
      const [draft, lite] = [self.draft, self.lite]; // (a rough mesh while a size is dragged, `in_216`, and with no faces and edges, `in_358`: asked for and kept apart from the fine and whole one)
      const key = (draft ? "draft:" : "") + (lite ? "lite:" : "") + JSON.stringify(graph);
      const hit = cache.get(key);
      if (hit && cancelled.has(key) && performance.now() >= cancelled.get(key)!) { cancelled.delete(key); cache.delete(key); } // (asked again after the quiet time: worked out afresh)
      else if (hit) { cache.delete(key); cache.set(key, hit); return hit; } // (`last` is only what the worker finished last: a hit on an old graph must not make the picture jump back to it)
      if (store && !draft && !lite && !asked.has(key)) {
        // an answer kept from an earlier session: shown the moment it is found, while the thread works the model out (and its own answer replaces it)
        asked.add(key);
        if (asked.size > 200) asked.delete(asked.values().next().value as string);
        void store.get(key).then((kept) => { if (kept && !cache.has(key)) { cache.set(key, { ...kept, fromCache: true }); onChange(); } });
      }
      // what is shown meanwhile is the last finished result, unless it has a body that this graph no longer makes (a gear that was deleted): that one is not shown, nothing is, until the answer comes (`in_951`)
      const shown = (): KernelResult => {
        const gone = new Set((last.bodies ?? []).flatMap((b, i) => (graph.ops.some((o) => o.id === b.id) ? [] : [i])));
        if (!gone.size) return last;
        const ids = [...gone].join(",");
        if (thinned?.of !== last || thinned.ids !== ids) thinned = { of: last, ids, value: without(last, gone) ?? EMPTY }; // (the bodies that stay are still drawn, `in_2030`: the whole model went blank until the answer came)
        return thinned.value;
      };
      // a graph that begins with the steps that stopped the thread before: the step that came after them is the one that is refused, at once (the thread is not hung again for it)
      if (!draft && !lite && stoppedLists.length) {
        const mine = graph.ops.map((o) => JSON.stringify(o));
        const params = JSON.stringify(graph.params);
        const at = stoppedLists.find((st) => st.params === params && mine.length >= st.ops.length && st.ops.every((o, i) => o === mine[i]));
        if (at) {
          const culprit = at.ops.length - 1;
          const why = "the kernel was stopped on this step before and could not finish it: change it or take it away";
          const failed = at.big ? kept(graph, why) : failedResult(graph, why, 0, last); // (said as too big again: a Redo or a later step has nothing to take back)
          failed.ops = failed.ops.map((o, i) => ({ ...o, error: i === culprit ? "stopped before: this step (with the ones before it) never finished; change it or take it away" : null }));
          cache.set(key, failed);
          return failed;
        }
      }
      if (busy?.key === key) { // already being worked out
        if (skipped === busy.id) { skipped = -1; worker.postMessage({ skipCut: -1 }); } // (asked for again before its cut was begun: it is wanted after all)
        return { ...shown(), stale: true };
      }
      // a spiral typed or changed otherwise than by a drag (`in_2200`): its overlapping turns take seconds to fuse, so the rough answer (the turns not fused, as while a size is dragged) is asked for first and drawn, and the whole one after it
      const rough = "draft:" + key;
      if (!draft && !lite && graph.ops.some((o) => o.type === "revolve" && Number((o as { advance?: unknown }).advance ?? 0) !== 0) && !madeSteps.includes(JSON.stringify(graph.ops))) { // (not for steps already made: a section sheet moved leaves the turns as they were, `dec_speed_audit_fixes`)
        if (busy?.key === rough || queued?.key === rough || queued?.after?.key === key || (busy?.after?.key === key)) return { ...shown(), stale: true };
        if (!cache.has(rough)) { queued = { key: rough, graph, draft: true, lite: false, at: performance.now(), after: { key, graph }, ...(self.eye ? { eye: self.eye } : {}) }; pump(); return { ...shown(), stale: true }; }
      }
      queued = { key, graph, draft, lite, at: performance.now(), ...(self.eye ? { eye: self.eye } : {}) }; // only the newest request is kept: what was asked before it is no longer wanted
      if (busy?.pieces && !busy.stopping) { busy.stopping = true; worker.postMessage({ cancel: busy.id }); } // (a model being made in pieces is not finished for a question that has been overtaken: the parts made are kept)
      // (nor is the section cut of one: said at once, so that it is waiting when the thread has sent the shape and looks)
      if (!draft && busy && !busy.asked && busy.graph.sheets?.length) { skipped = busy.id; worker.postMessage({ skipCut: busy.id }); }
      pump();
      return { ...shown(), stale: true }; // (what is shown meanwhile is marked, so nothing is built on it)
    },
  };
  return self;
}
