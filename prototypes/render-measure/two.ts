// Memory of one kernel worker against two (q_render_ladder_gaps 5): each worker starts the kernel, builds 50 bracket parts, fuses nothing, meshes them. Prototype.
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import * as K from "../../next/src/engine/kernel/kernel.ts";
const rss = () => Math.round(process.memoryUsage().rss / 1048576);
if (isMainThread) {
  const start = (): Promise<void> => new Promise((ok) => {
    const w = new Worker(new URL(import.meta.url), { execArgv: ["--experimental-strip-types", "--no-warnings"] });
    w.on("message", () => ok());
  });
  console.log(`page process alone: ${rss()} MB`);
  const t0 = performance.now();
  await start();
  console.log(`one worker, kernel started and 50 parts meshed: ${rss()} MB (${Math.round(performance.now() - t0)} ms)`);
  const t1 = performance.now();
  await start();
  console.log(`two workers: ${rss()} MB (second one took ${Math.round(performance.now() - t1)} ms to be ready)`);
  process.exit(0);
} else {
  await K.initKernel();
  const solids = Array.from({ length: 50 }, (_, i) => {
    const x = i * 30;
    return K.prism(K.profileFace({ kind: "poly", pts: [[x, 0, 0], [x + 20, 0, 0], [x + 20, 12, 0], [x, 12, 0]], mids: [null, null, null, null] }, [{ kind: "circle", c: [x + 10, 6, 0], r: 3, normal: [0, 0, 1] }]), [0, 0, 6]).solid;
  });
  for (const s of solids) K.scoped(() => K.mesh(s, 0.1, 0.5));
  parentPort!.postMessage("ready");
}
