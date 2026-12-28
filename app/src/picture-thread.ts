// The page's end of the packing thread. A thread that cannot be had or fails leaves the packing to the page, as before.
import { setPacker, type PackAsk, type PackAnswer } from "./interaction/picture.ts";

export function startPicturePacker(): void {
  let worker: Worker;
  try { worker = new Worker(new URL("./picture-worker.ts", import.meta.url), { type: "module" }); } catch { return; }
  const waiting = new Map<number, { yes: (packed: string[]) => void; no: (why: Error) => void }>();
  let next = 0;
  const fail = (why: string): void => { setPacker(null); worker.terminate(); for (const w of waiting.values()) w.no(new Error(why)); waiting.clear(); };
  worker.addEventListener("error", () => fail("the packing thread failed")); // i18n:ok an error inside the page, never shown
  worker.addEventListener("message", (e: MessageEvent<PackAnswer>) => {
    if ("error" in e.data) return fail(e.data.error);
    waiting.get(e.data.id)?.yes(e.data.packed);
    waiting.delete(e.data.id);
  });
  setPacker((arrays) => new Promise((yes, no) => { const id = ++next; waiting.set(id, { yes, no }); worker.postMessage({ id, arrays } satisfies PackAsk, arrays.map((a) => a.buffer as ArrayBuffer)); }));
}
