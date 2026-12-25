// The thread Scan part traces in (`dec_scan_part`): the page stays in the person's hands while a photo is worked out. It keeps the trace of
// the last photo, so the Cleanup dial only cleans it up again.
import { tracePhoto, cleanUp } from "./compiler/scantrace.ts";
import type { ScanResult } from "./compiler/scantrace.ts";

export interface ScanAsk { id: number; level: number; /** a new photo to trace; without one, the last photo's trace is used */ photo?: { data: Uint8ClampedArray; w: number; h: number } }
export interface ScanAnswer { id: number; result: ScanResult | null }

let traced: ReturnType<typeof tracePhoto> = null;
self.addEventListener("message", (e: MessageEvent<ScanAsk>) => {
  const { id, level, photo } = e.data;
  let result: ScanResult | null = null;
  try {
    if (photo) traced = tracePhoto(photo);
    if (traced) result = cleanUp(traced, level);
  } catch (error) { console.error(error); }
  self.postMessage({ id, result } satisfies ScanAnswer);
});
