// The page's end of the thread Scan part traces in (`scan2d/worker.ts`). Only the latest question is answered: an older one resolves to
// undefined, and the caller does nothing with it.
import type { ScanAsk, ScanAnswer, ScanSettings } from "./worker.ts";
type Answer = ScanAnswer["result"] | undefined;

export function createScanTracer() {
  let worker: Worker | null = null, id = 0;
  let waiting: ((r: Answer) => void) | null = null;
  const answer = (r: Answer): void => { const done = waiting; waiting = null; done?.(r); };
  const drop = (): void => { worker?.terminate(); worker = null; };
  const spawn = (): Worker => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    w.addEventListener("message", (e: MessageEvent<ScanAnswer>) => { if (e.data.id === id) answer(e.data.result); });
    w.addEventListener("error", () => { drop(); answer(null); });
    return w;
  };
  const ask = (q: Omit<ScanAsk, "id">): Promise<Answer> => {
    // (a new photo does not wait behind work on the old one)
    if (q.photo && waiting) drop();
    answer(undefined);
    worker ??= spawn();
    return new Promise((resolve) => { waiting = resolve; worker!.postMessage({ ...q, id: ++id } satisfies ScanAsk); });
  };
  return {
    trace: (photo: { data: Uint8ClampedArray; w: number; h: number; depth?: Float32Array }, settings: ScanSettings) => ask({ settings, photo: { data: photo.data, w: photo.w, h: photo.h, ...(photo.depth ? { depth: photo.depth } : {}) } }),
    deepen: (depth: Float32Array, settings: ScanSettings) => ask({ settings, depth }),
    again: (settings: ScanSettings) => ask({ settings }),
  };
}
