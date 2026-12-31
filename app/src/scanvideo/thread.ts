// One scan being cleaned, on a thread of its own where one can be had, else on the page.
import { scanned, cleaned, type CleanChoice, type Cleaned, type Scanned } from "./compiler/clean.ts";

export interface Cleaner { clean(choice: CleanChoice): void; close(): void }
export interface Hears { read(usual: number, size: number): void; done(result: Cleaned): void; failed(why: string): void }

export function createCleaner(positions: Float32Array, hears: Hears): Cleaner {
  let worker: Worker | null = null, scan: Scanned | null = null, asked: CleanChoice | null = null, closed = false;
  const here = (): void => {
    worker?.terminate(); worker = null;
    setTimeout(() => {
      if (closed) return;
      try {
        if (!scan) { scan = scanned(positions); hears.read(scan.usual, scan.size); }
        if (asked) { const choice = asked; asked = null; hears.done(cleaned(scan, choice)); }
      } catch (e) { hears.failed(String(e)); }
    }, 30); // (the page draws "Working…" first)
  };
  try {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ usual?: number; size?: number; result?: Cleaned; error?: string }>) => {
      if (e.data.error !== undefined) return hears.failed(e.data.error);
      if (e.data.usual !== undefined) hears.read(e.data.usual, e.data.size!);
      else if (e.data.result) { asked = null; hears.done(e.data.result); }
    };
    worker.onerror = () => here();
    worker.postMessage({ positions });
  } catch { here(); }
  return {
    clean(choice) { asked = choice; if (worker) worker.postMessage({ choice }); else here(); },
    close() { closed = true; worker?.terminate(); worker = null; },
  };
}
