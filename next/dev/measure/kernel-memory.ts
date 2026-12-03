// measurement for dec_render_ladder, Phase A step 1 (not a test, not a check): what does a second kernel (a second worker with its own wasm) cost in memory, idle and holding a 400-tooth gear?
//   node --experimental-strip-types dev/measure/kernel-memory.ts
import { Worker, isMainThread, parentPort } from "node:worker_threads";
const mb = (b: number) => Math.round(b / 1e6);
if (isMainThread) {
  const rss = () => mb(process.memoryUsage().rss);
  console.log(`node alone: rss ${rss()} MB`);
  const start = (build: boolean) => new Promise<void>((res) => {
    const w = new Worker(new URL(import.meta.url), { execArgv: ["--experimental-strip-types"], workerData: { build } });
    w.on("message", () => res());
  });
  await start(false); console.log(`one kernel worker, idle: rss ${rss()} MB`);
  await start(false); console.log(`two kernel workers, idle: rss ${rss()} MB`);
  await start(true); console.log(`three: the third built a 400-tooth gear and meshed it: rss ${rss()} MB`);
  process.exit(0);
} else {
  const { initKernel, mesh } = await import("../../src/engine/kernel/kernel.ts");
  const { Engine } = await import("../../src/engine/engine.ts");
  const { Body } = await import("../../src/engine/kernel/lineage.ts");
  const { workerData } = await import("node:worker_threads");
  await initKernel();
  if (workerData.build) {
    const n = 400, pts: number[][] = [];
    for (let i = 0; i < n; i++) for (const [da, rr] of [[0, 37], [0.3, 37], [0.4, 43], [0.7, 43]] as const) { const a = ((i + da) / n) * Math.PI * 2; pts.push([rr * Math.cos(a), rr * Math.sin(a)]); }
    const e = new Engine([{ id: "s", kind: "sketchPolygon", params: { points: pts }, inputs: [] }, { id: "e", kind: "extrude", params: { d: 10 }, inputs: ["s"] }] as any); e.build();
    const b = e.ids().map((id) => e.result(id).value).find((v) => v instanceof Body) as any; mesh(b.solid);
  }
  parentPort!.postMessage("ready");
  setInterval(() => {}, 1000);
}
