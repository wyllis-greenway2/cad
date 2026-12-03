// measurement for dec_render_ladder, Phase A step 1 (not a test, not a check): what does a body cost to mesh, and how do its triangles compare to its edge segments, at looser and looser tolerances?
//   node --experimental-strip-types dev/measure/geometry-cost.ts
import { readFileSync } from "node:fs";
import { initKernel, mesh } from "../../src/engine/kernel/kernel.ts";
import { open } from "../../src/engine/document.ts";
import { Engine } from "../../src/engine/engine.ts";
import { Body } from "../../src/engine/kernel/lineage.ts";
await initKernel();
const fix = new URL("../../test/fixtures/", import.meta.url).pathname;
const poly = (id: string, pts: number[][]) => ({ id, kind: "sketchPolygon", params: { points: pts }, inputs: [] });
const ext = (id: string, from: string, d: number) => ({ id, kind: "extrude", params: { d }, inputs: [from] });
/** a gear-like outline: n teeth, each four points (root, root, tip, tip) */
const gear = (n: number, r = 40) => {
  const pts: number[][] = [];
  for (let i = 0; i < n; i++) for (const [da, rr] of [[0, r - 3], [0.3, r - 3], [0.4, r + 3], [0.7, r + 3]] as const) {
    const a = ((i + da) / n) * Math.PI * 2; pts.push([rr * Math.cos(a), rr * Math.sin(a)]);
  }
  return pts;
};
const recipes: Record<string, any[]> = {
  box: [poly("s", [[0, 0], [40, 0], [40, 25], [0, 25]]), ext("e", "s", 10)],
  cylinder: [{ id: "s", kind: "sketchCircle", params: { r: 20 }, inputs: [] }, ext("e", "s", 30)],
  "gear 20 teeth": [poly("s", gear(20)), ext("e", "s", 10)],
  "gear 100 teeth": [poly("s", gear(100)), ext("e", "s", 10)],
  "gear 400 teeth": [poly("s", gear(400)), ext("e", "s", 10)],
};
for (const f of ["model_8.cad", "model_9.cad", "model_10.cad"]) recipes[f] = [...open(readFileSync(fix + f, "utf8")).doc.steps] as any[];
console.log("body | tolerance mm | triangles | edge segments | tri/seg | ms | MB of arrays");
for (const [name, steps] of Object.entries(recipes)) {
  const t0 = Date.now(), e = new Engine(steps); e.build();
  const built = Date.now() - t0;
  const solids = e.ids().map((id) => e.result(id).value).filter((v): v is Body => v instanceof Body);
  if (!solids.length) { console.log(`${name}: no body`); continue; }
  const big = solids.reduce((a, b) => (b.solid.faces().length > a.solid.faces().length ? b : a));
  console.log(`${name}: build ${built} ms, ${solids.length} bodies, largest has ${big.solid.faces().length} faces`);
  for (const tol of [0.02, 0.2, 1, 5]) {
    const t1 = performance.now(), m = mesh(big.solid, tol, tol > 0.1 ? 0.5 : 0.25), ms = performance.now() - t1;
    const tris = m.indices.length / 3, segs = m.edges.reduce((s, g) => s + Math.max(0, g.count - 1), 0);
    const mb = ((m.positions.length + m.normals.length + m.lines.length) * 4 + m.indices.length * 4) / 1e6;
    console.log(`  ${name} | ${tol} | ${tris} | ${segs} | ${(tris / Math.max(1, segs)).toFixed(1)} | ${ms.toFixed(0)} | ${mb.toFixed(2)}`);
  }
}
process.exit(0);
