// Real parts of the FreeCAD parts library (CC-BY 3.0): each STEP gives the true volume; the input is a coarse STL cut from it here, or the library's own STL beside it.
// node bench.ts <library> <out folder> [how many]
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, basename } from "node:path";
import { loadOC } from "../../app/src/compiler/kernel/occt/oc.mjs";
import * as R from "../../app/node_modules/replicad/dist/replicad.js";
import { parseStl, weld } from "../../app/src/compiler/meshfile.ts";
import { stlBytes, openEdges } from "../../app/src/compiler/stl.ts";
import { volume } from "../../app/src/compiler/meshrestore/restore.ts";

const [lib, out, many = "20"] = process.argv.slice(2);
if (!lib || !out) throw new Error("usage: node bench.ts <library> <out folder> [how many]");
mkdirSync(out, { recursive: true });
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name.startsWith(".") ? [] : walk(join(d, e.name))) : [join(d, e.name)]));
// pairs of a STEP and an STL of one name, of a size that is one part; a spread over the folders
const all = walk(join(lib, "Mechanical Parts")).sort();
const pairs = all.filter((f) => /\.st(e)?p$/i.test(f)).flatMap((step) => { const stl = all.find((g) => g.toLowerCase() === step.replace(/\.st(e)?p$/i, ".stl").toLowerCase()); return stl && statSync(step).size > 5e3 && statSync(step).size < 4e5 && statSync(stl).size < 4e5 && statSync(stl).size > 1e4 ? [{ step, stl }] : []; });
const picked = pairs.filter((_, i) => i % Math.max(1, Math.floor(pairs.length / Number(many))) === 0).slice(0, Number(many));
console.log(`${pairs.length} pairs, ${picked.length} taken`);
await loadOC();
const load = (f: string) => { const r = parseStl(readFileSync(f)); return r.ok ? weld(r.value).mesh : null; };
for (const { step, stl } of picked) {
  const name = basename(step).replace(/\.st(e)?p$/i, "");
  try {
    const shape = (await R.importSTEP(new Blob([readFileSync(step)]) as any)) as any;
    const truth = Math.abs(R.measureVolume(shape));
    const [lo, hi] = shape.boundingBox.bounds, diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    const m = shape.mesh({ tolerance: diag * 0.01, angularTolerance: 0.6 });
    const cut = join(out, `${name}.coarse.stl`);
    writeFileSync(cut, stlBytes(m.vertices, m.triangles, name));
    for (const [kind, from] of [["ours", cut], ["library", stl]] as const) {
      const before = load(from);
      if (!before) { console.log(`${name} [${kind}]: not read`); continue; }
      const to = join(out, `${name}.${kind}.fine.stl`);
      const t0 = Date.now(), run = spawnSync(process.execPath, [new URL("./run.ts", import.meta.url).pathname, from, to], { timeout: 60000, encoding: "utf8" });
      if (run.status !== 0 || !existsSync(to)) { console.log(`${name} [${kind}]: ${run.signal ? "took over a minute" : "failed: " + run.stderr.split("\n").find((l) => l.includes("Error"))}`); continue; }
      const after = load(to)!;
      const err = (v: number) => `${((Math.abs(Math.abs(v) - truth) / truth) * 100).toFixed(3)}%`;
      const left = /(\d+) left as they were/.exec(run.stdout)?.[1];
      console.log(`${name} [${kind}]: ${before.triangles.length / 3} -> ${after.triangles.length / 3} tri, off ${err(volume(before))} -> ${err(volume(after))}, left ${left}, open ${openEdges(before.vertices, before.triangles)}->${openEdges(after.vertices, after.triangles)}, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    }
  } catch (e) { console.log(`${name}: ${(e as Error).message ?? e}`); }
}
