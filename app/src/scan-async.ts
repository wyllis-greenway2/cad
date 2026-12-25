// The page's end of the thread Scan part traces in (`scan-worker.ts`). Only the latest question is answered: an older one resolves to
// undefined, and the caller does nothing with it.
import type { ScanAsk, ScanAnswer } from "./scan-worker.ts";
import type { ScanResult } from "./compiler/scantrace.ts";

export function createScanTracer() {
  let worker: Worker | null = null, id = 0;
  let waiting: ((r: ScanResult | null | undefined) => void) | null = null;
  const answer = (r: ScanResult | null | undefined): void => { const done = waiting; waiting = null; done?.(r); };
  const drop = (): void => { worker?.terminate(); worker = null; };
  const spawn = (): Worker => {
    const w = new Worker(new URL("./scan-worker.ts", import.meta.url), { type: "module" });
    w.addEventListener("message", (e: MessageEvent<ScanAnswer>) => { if (e.data.id === id) answer(e.data.result); });
    w.addEventListener("error", () => { drop(); answer(null); });
    return w;
  };
  const ask = (q: Omit<ScanAsk, "id">): Promise<ScanResult | null | undefined> => {
    // (a new photo does not wait behind work on the old one)
    if (q.photo && waiting) drop();
    answer(undefined);
    worker ??= spawn();
    return new Promise((resolve) => { waiting = resolve; worker!.postMessage({ ...q, id: ++id } satisfies ScanAsk); });
  };
  return {
    trace: (photo: { data: Uint8ClampedArray; w: number; h: number }, level: number) => ask({ level, photo: { data: photo.data, w: photo.w, h: photo.h } }),
    clean: (level: number) => ask({ level }),
  };
}
