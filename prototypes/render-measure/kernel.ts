// Phase A step 1, kernel side (dec_render_ladder, q_render_ladder_gaps 2 and 5). Prototype: throwaway, nothing imports it.
// usage: node --experimental-strip-types kernel.ts step N       (make N solids, time the STEP write, keep the file)
//        node --experimental-strip-types kernel.ts read FILE    (time the STEP read, the mesh at two tolerances, memory)
//        node --experimental-strip-types kernel.ts two          (memory of one kernel, then of two, in worker threads)
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { writeFileSync, readFileSync, statSync } from "node:fs";
import * as K from "../../next/src/engine/kernel/kernel.ts";

const mb = (n: number) => Math.round(n / 1048576);
const rss = () => mb(process.memoryUsage().rss);
const ms = (t0: number) => Math.round(performance.now() - t0);

/** one small part: a 20 x 12 x 6 plate with a hole and four corner holes (like a bracket) */
function part(i: number): K.Solid {
  const x = (i % 100) * 30, y = Math.floor(i / 100) * 20;
  const outer: K.Loop = { kind: "poly", pts: [[x, y, 0], [x + 20, y, 0], [x + 20, y + 12, 0], [x, y + 12, 0]], mids: [null, null, null, null] };
  const holes: K.Loop[] = [{ kind: "circle", c: [x + 10, y + 6, 0], r: 3, normal: [0, 0, 1] }];
  for (const [dx, dy] of [[3, 3], [17, 3], [17, 9], [3, 9]]) holes.push({ kind: "circle", c: [x + dx, y + dy, 0], r: 1, normal: [0, 0, 1] });
  return K.prism(K.profileFace(outer, holes), [0, 0, 6]).solid;
}

async function main() {
  const [mode, arg] = process.argv.slice(2);
  await K.initKernel();
  console.log(`kernel started: rss ${rss()} MB`);
  if (mode === "step") {
    const n = Number(arg);
    let t0 = performance.now();
    const solids = Array.from({ length: n }, (_, i) => part(i));
    console.log(`${n} parts built in ${ms(t0)} ms, rss ${rss()} MB`);
    t0 = performance.now();
    const bytes = K.stepBytes(K.compoundOf(solids));
    console.log(`STEP written in ${ms(t0)} ms, ${mb(bytes.length)} MB (${bytes.length} bytes)`);
    writeFileSync(`/tmp/measure-${n}.step`, bytes);
  } else if (mode === "read") {
    const bytes = new Uint8Array(readFileSync(arg!));
    const base = rss();
    let t0 = performance.now();
    const solids = K.stepSolids(bytes);
    console.log(`read ${mb(bytes.length)} MB STEP: ${solids.length} solids in ${ms(t0)} ms; rss ${base} -> ${rss()} MB`);
    const all = solids.length === 1 ? solids[0]! : K.compoundOf(solids);
    for (const tol of [1, 0.1, 0.01]) {
      t0 = performance.now();
      const m = K.scoped(() => K.mesh(all, tol, 0.5));
      console.log(`mesh tol ${tol} mm: ${ms(t0)} ms, ${m.indices.length / 3} triangles, ${m.edges.length} edges, ${m.positions.length / 3} verts; rss ${rss()} MB`);
    }
    t0 = performance.now();
    const f = all.faces().length;
    console.log(`faces() ${f} in ${ms(t0)} ms; rss ${rss()} MB`);
  }
}
if (isMainThread && process.argv[2] !== "two") main();
