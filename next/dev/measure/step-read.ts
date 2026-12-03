// measurement for dec_render_ladder, Phase A step 1 (not a test, not a check): what does reading STEP cost, per file and per body, and how does memory grow as bodies are kept? (A real million-part file is not available here: this measures a file of one body of growing size, and many small bodies read one by one and kept.)
//   node --experimental-strip-types dev/measure/step-read.ts
import { initKernel, stepBytes, stepSolids, mesh } from "../../src/engine/kernel/kernel.ts";
import { Engine } from "../../src/engine/engine.ts";
import { Body } from "../../src/engine/kernel/lineage.ts";
await initKernel();
const mb = () => Math.round(process.memoryUsage().rss / 1e6);
const gear = (n: number) => { const pts: number[][] = []; for (let i = 0; i < n; i++) for (const [da, rr] of [[0, 37], [0.3, 37], [0.4, 43], [0.7, 43]] as const) { const a = ((i + da) / n) * Math.PI * 2; pts.push([rr * Math.cos(a), rr * Math.sin(a)]); } return pts; };
const solid = (steps: any[]) => { const e = new Engine(steps); e.build(); return (e.ids().map((id) => e.result(id).value).find((v) => v instanceof Body) as any).solid; };
console.log("file | step bytes | read ms | mesh ms | rss MB");
for (const n of [4, 20, 100, 400]) {
  const s = solid([{ id: "s", kind: "sketchPolygon", params: { points: n === 4 ? [[0, 0], [10, 0], [10, 10], [0, 10]] : gear(n) }, inputs: [] }, { id: "e", kind: "extrude", params: { d: 10 }, inputs: ["s"] }]);
  const bytes = stepBytes(s); const t0 = performance.now(); const back = stepSolids(bytes); const r = performance.now() - t0;
  const t1 = performance.now(); mesh(back[0]!); const m = performance.now() - t1;
  console.log(`${n === 4 ? "box" : "gear " + n} | ${bytes.length} | ${r.toFixed(0)} | ${m.toFixed(0)} | ${mb()}`);
}
const box = stepBytes(solid([{ id: "s", kind: "sketchPolygon", params: { points: [[0, 0], [10, 0], [10, 10], [0, 10]] }, inputs: [] }, { id: "e", kind: "extrude", params: { d: 10 }, inputs: ["s"] }]));
const keep: unknown[] = []; const t0 = performance.now(); const r0 = mb();
console.log("many small bodies read one by one and kept: count | total ms | rss MB | MB per 1000 bodies");
for (const N of [100, 500, 1000, 2000]) {
  while (keep.length < N) keep.push(stepSolids(box));
  console.log(`${N} | ${(performance.now() - t0).toFixed(0)} | ${mb()} | ${(((mb() - r0) / N) * 1000).toFixed(0)}`);
}
process.exit(0);
