// The page's end of the sculpting thread. A thread that cannot be had or fails leaves the brushes to the page, as before.
import { setSculptThread, type FromThread } from "./interaction/sculptwork.ts";

export function startSculptThread(): void {
  setSculptThread((hear, failed) => {
    let worker: Worker;
    try { worker = new Worker(new URL("./sculpt-worker.ts", import.meta.url), { type: "module" }); } catch { return null; }
    const fail = (): void => { setSculptThread(null); worker.terminate(); failed(); };
    worker.addEventListener("error", fail);
    worker.addEventListener("messageerror", fail);
    worker.addEventListener("message", (e: MessageEvent<FromThread>) => hear(e.data));
    return { send: (ask) => worker.postMessage(ask), close: () => worker.terminate() };
  });
}
