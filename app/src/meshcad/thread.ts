// One mesh being made CAD, on a thread of its own where one can be had, else on the page. One ask at a time, the latest knobs win: an ask that comes while another is being worked on stops that one
// (the thread is ended and a new one begun: a scan takes ten seconds and more, and nobody waits those out for an answer they no longer want), and an answer a newer ask has overtaken is never shown.
import { readied, solve, type Failure, type Hint, type Result } from "./job.ts";
import type { Knobs, Mesh } from "./compiler/types.ts";

export interface Maker { ask(knobs: Knobs): void; close(): void }
export interface Hears { done(result: Result): void; failed(why: Failure): void }
/** What the page sends the thread: the mesh with the first ask of a thread (`reduced`: it is the one brought down already, by a thread before), the knobs with every ask. */
export interface Ask { mesh?: Mesh; reduced?: boolean; knobs: Knobs; hint: Hint; /** the number of the ask, handed back with its answer */ n: number }
/** What the thread sends back: that it has the mesh ready, with the mesh as it brought it down when it did (once, before its first answer, so that the next thread need not do it again), and the answers. */
export type Reply = { ready: true; kept?: Mesh } | { n: number; out: Result | Failure };

export function createMaker(mesh: Mesh, hint: Hint, hears: Hears): Maker {
  let worker: Worker | null = null, closed = false, n = 0, latest: Knobs | null = null, /** whether threads can be had at all */ threads = true;
  /** of the thread there is: the ask it is working on (0: none), and whether it has made the mesh ready (till then it is not ended for a newer ask: bringing a large mesh down takes seconds, once) */
  let busy = 0, ready = false;
  let kept: { mesh: Mesh; reduced: boolean } | null = null, timer: ReturnType<typeof setTimeout> | null = null;
  const end = (): void => { if (worker) { worker.onmessage = worker.onerror = worker.onmessageerror = null; worker.terminate(); } worker = null; busy = 0; ready = false; };
  /** The ask done on the page (no thread to be had, or it stopped): after the page has drawn its waiting words. */
  const here = (knobs: Knobs, mine: number): void => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (closed || mine !== n) return;
      let out: Result | Failure;
      try { kept ??= readied(mesh); out = solve(kept.mesh, kept.reduced, knobs, hint); } catch (e) { out = { error: "failed", detail: String(e) }; }
      if (closed || mine !== n) return;
      if ("error" in out) hears.failed(out); else hears.done(out);
    }, 30);
  };
  /** The latest ask given to a thread begun for it (the mesh goes over as a copy: the page keeps its own for when the thread fails), or done on the page. */
  const send = (): void => {
    if (closed || !latest) return;
    const knobs = latest, mine = n;
    if (!threads) return here(knobs, mine);
    try {
      const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      worker = w; busy = mine; ready = false;
      w.onmessage = (e: MessageEvent<Reply>) => {
        if (closed || w !== worker) return;
        if ("ready" in e.data) {
          ready = true;
          if (e.data.kept) kept = { mesh: e.data.kept, reduced: true };
          if (busy !== n) { end(); send(); } // (asked again while the mesh was made ready: the ask it is on is given up now)
          return;
        }
        if (e.data.n !== busy) return;
        busy = 0;
        if (e.data.n !== n) return; // (overtaken: never shown)
        if ("error" in e.data.out) hears.failed(e.data.out); else hears.done(e.data.out);
      };
      // the thread could not be begun, or stopped: the page takes over what it was working on (nothing, when it had answered all that was asked), and no thread is tried again
      const stopped = (): void => { if (w !== worker) return; const was = busy; end(); threads = false; if (was && latest) here(latest, n); };
      w.onerror = stopped; w.onmessageerror = stopped;
      w.postMessage({ mesh: kept?.mesh ?? mesh, reduced: !!kept?.reduced, knobs, hint, n: mine } satisfies Ask);
    } catch { end(); threads = false; here(knobs, mine); }
  };
  return {
    ask(knobs) {
      if (closed) return;
      latest = knobs; n++;
      if (worker && busy && !ready) return; // (it is told when the mesh is ready, above)
      if (worker && !busy) { busy = n; try { worker.postMessage({ knobs, hint, n } satisfies Ask); return; } catch { end(); } } // (the thread is idle and has the mesh)
      end(); // (the ask before is given up)
      send();
    },
    close() { closed = true; if (timer !== null) clearTimeout(timer); timer = null; end(); },
  };
}
