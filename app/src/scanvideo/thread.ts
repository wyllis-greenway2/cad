// One scan being cleaned, on a thread of its own where one can be had, else on the page.
import { scanned, cleaned, type CleanChoice, type Cleaned, type Scanned } from "./compiler/clean.ts";

export interface Cleaner { clean(choice: CleanChoice): void; close(): void }
export interface Hears { /** the scan's size, and the two lengths that suit it, mm */ read(size: number, within: number, width: number): void; done(result: Cleaned): void; failed(why: string): void }

export function createCleaner(positions: Float32Array, hears: Hears): Cleaner {
  let worker: Worker | null = null, scan: Scanned | null = null, asked: CleanChoice | null = null, latest: CleanChoice | null = null, busy = false, closed = false;
  // (one at a time: a result that a newer choice has overtaken is never shown)
  const send = (): void => { if (busy || !asked || !worker) return; busy = true; worker.postMessage({ choice: asked }); asked = null; };
  const here = (): void => {
    worker?.terminate(); worker = null;
    setTimeout(() => {
      if (closed) return;
      try {
        if (!scan) { scan = scanned(positions); hears.read(scan.size, scan.within, scan.width); }
        if (asked) { const choice = asked; asked = null; hears.done(cleaned(scan, choice)); }
      } catch (e) { hears.failed(String(e)); }
    }, 30); // (the page draws "Working…" first)
  };
  try {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ size?: number; within?: number; width?: number; result?: Cleaned; error?: string }>) => {
      if (e.data.error !== undefined) return hears.failed(e.data.error);
      if (e.data.size !== undefined) hears.read(e.data.size, e.data.within!, e.data.width!);
      else if (e.data.result) { busy = false; if (asked) send(); else hears.done(e.data.result); }
    };
    worker.onerror = () => { asked = latest; here(); }; // (the page takes over, with what was last asked)
    worker.postMessage({ positions });
  } catch { here(); }
  return {
    clean(choice) { asked = latest = choice; if (worker) send(); else here(); },
    close() { closed = true; worker?.terminate(); worker = null; },
  };
}
