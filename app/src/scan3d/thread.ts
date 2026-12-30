// The panel's thread, asked from the page (`dec_compute_offload`, step two). The large things a panel is made of are sent once each and named after that, so
// the thread keeps what it worked out of them. Where no thread can be had, or it dies, the page does the work itself, as it did.
import { createBuilder, HELD, type Ask, type Reply, type Op, type Builder, type Work } from "./compiler/build.ts";

export function createPanelThread() {
  let worker: Worker | null = null, broken = false, asked = 0, named = 0, here: Builder | null = null;
  let names = new WeakMap<object, number>();
  const waiting = new Map<number, { done(got: unknown): void; inline(): void }>();
  function drop(): void {
    worker?.terminate();
    worker = null;
    names = new WeakMap();
  }
  function fail(why: unknown): void {
    console.warn("Scan to Impression: the thread is not used", why); // i18n:ok only logged
    broken = true;
    drop();
    const left = [...waiting.values()];
    waiting.clear();
    for (const w of left) w.inline();
  }
  function start(): Worker | null {
    if (worker || broken) return worker;
    try { worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }); }
    catch (e) { fail(e); return null; }
    worker.onmessage = (e: MessageEvent<Reply>) => {
      if (e.data.error !== undefined) return fail(e.data.error);
      waiting.get(e.data.id)?.done(e.data.got);
      waiting.delete(e.data.id);
    };
    worker.onerror = (e) => fail(e.message);
    return worker;
  }
  /** `op` of the builder, worked out in the thread; null when stopped meanwhile. */
  function ask<K extends Op>(op: K, work: Work, long?: number, limit?: number): Promise<ReturnType<Builder[K]> | null> {
    return new Promise((done, refused) => {
      const inline = (): void => {
        const run = (here ??= createBuilder())[op] as (w: Work, long?: number, limit?: number) => ReturnType<Builder[K]>;
        try { done(run(work, long, limit)); } catch (e) { refused(e); }
      };
      const thread = start();
      if (!thread) return inline();
      const message: Ask = { id: ++asked, op, long, limit, work: { ...work }, names: {}, fresh: [] };
      for (const key of HELD) {
        const value = work[key];
        if (!value) continue;
        let name = names.get(value);
        if (name === undefined) { names.set(value, (name = ++named)); message.fresh.push([name, key === "source" ? { data: work.source.data, w: work.source.w, h: work.source.h } : value]); }
        message.names[key] = name;
        delete message.work[key];
      }
      waiting.set(message.id, { done: done as (got: unknown) => void, inline });
      try { thread.postMessage(message); } catch (e) { fail(e); }
    });
  }
  return {
    ask,
    /** What is being worked out is given up, and what was kept forgotten. */
    stop(): void {
      drop();
      here = null;
      for (const w of waiting.values()) w.done(null);
      waiting.clear();
    },
  };
}
