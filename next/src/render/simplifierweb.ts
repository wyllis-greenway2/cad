// A browser's Web Worker as the simplifier's transport.
import type { SimplifyReply, SimplifySpawn, SimplifyTransport } from "./simplifier.ts";

export const webSimplifier = (): SimplifySpawn => () => {
  const w = new Worker(new URL("./simplify.worker.ts", import.meta.url), { type: "module" });
  const t: SimplifyTransport = {
    post: (m) => w.postMessage(m),
    onMessage: (cb: (r: SimplifyReply) => void) => w.addEventListener("message", (e) => cb(e.data as SimplifyReply)),
    terminate: () => w.terminate(),
  };
  return t;
};
