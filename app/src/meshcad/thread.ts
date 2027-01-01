// One mesh being made CAD, on a thread of its own where one can be had, else on the page. One ask at a time: the latest knobs win, and an answer a newer ask has overtaken is never shown.
import { readied, solve, type Failure, type Result } from "./job.ts";
import type { Knobs, Mesh } from "./compiler/types.ts";

export interface Maker { ask(knobs: Knobs): void; close(): void }
export interface Hears { done(result: Result): void; failed(why: Failure): void }

export function createMaker(mesh: Mesh, hears: Hears): Maker {
  let worker: Worker | null = null, asked: Knobs | null = null, latest: Knobs | null = null, busy = false, closed = false, sent = false;
  let kept: { mesh: Mesh; reduced: boolean } | null = null;
  const send = (): void => {
    if (busy || !asked || !worker) return;
    busy = true;
    worker.postMessage(sent ? { knobs: asked } : { mesh, knobs: asked }); // (the mesh goes over once, as a copy: the page keeps its own for when the thread fails)
    sent = true; asked = null;
  };
  const here = (): void => {
    worker?.terminate(); worker = null; busy = false;
    setTimeout(() => {
      if (closed || !asked) return;
      const knobs = asked; asked = null;
      try {
        kept ??= readied(mesh);
        const out = solve(kept.mesh, kept.reduced, knobs);
        if (asked) return here(); // (asked again meanwhile: only the last is shown)
        if ("error" in out) hears.failed(out); else hears.done(out);
      } catch (e) { hears.failed({ error: "failed", detail: String(e) }); }
    }, 30); // (the page draws its waiting words first)
  };
  try {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<Result | Failure>) => {
      busy = false;
      if (closed) return;
      if (asked) return send(); // (overtaken)
      if ("error" in e.data) hears.failed(e.data); else hears.done(e.data);
    };
    worker.onerror = () => { asked = latest; here(); }; // (the page takes over, with what was last asked)
  } catch { worker = null; }
  return {
    ask(knobs) { asked = latest = knobs; if (worker) send(); else here(); },
    close() { closed = true; worker?.terminate(); worker = null; },
  };
}
