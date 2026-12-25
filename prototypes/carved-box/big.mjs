// The size limit: a very large OBJ read line by line, made a mesh body, drilled and split.   node --max-old-space-size=8000 big.mjs file.obj
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { Manifold, Mesh } from "./model.mjs";

let t0 = performance.now();
const took = (label, extra = "") => { console.log(`  ${label.padEnd(36)} ${((performance.now() - t0) / 1000).toFixed(1).padStart(6)} s ${extra}   (memory ${(process.memoryUsage().rss / 1e9).toFixed(1)} GB)`); t0 = performance.now(); };
const grow = (a, n) => { if (n <= a.length) return a; const b = new a.constructor(a.length * 2); b.set(a); return b; };

let v = new Float32Array(3e6), f = new Uint32Array(3e6), nv = 0, nf = 0;
for await (const line of createInterface({ input: createReadStream(process.argv[2]), crlfDelay: Infinity })) {
  if (line.startsWith("v ")) { const p = line.split(/\s+/); v = grow(v, nv + 3); v[nv++] = +p[1]; v[nv++] = +p[2]; v[nv++] = +p[3]; }
  else if (line.startsWith("f ")) {
    const p = line.trim().split(/\s+/).slice(1).map((s) => parseInt(s, 10) - 1);
    for (let i = 1; i + 1 < p.length; i++) { f = grow(f, nf + 3); f[nf++] = p[0]; f[nf++] = p[i]; f[nf++] = p[i + 1]; }
  }
}
took("read", `${nf / 3} triangles`);
let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < nv; i++) { if (v[i] < lo[i % 3]) lo[i % 3] = v[i]; if (v[i] > hi[i % 3]) hi[i % 3] = v[i]; }
const s = 120 / (hi[1] - lo[1]); // (Y is upward in the file)
const out = new Float32Array(nv);
for (let i = 0; i < nv; i += 3) { out[i] = (v[i] - (lo[0] + hi[0]) / 2) * s; out[i + 1] = -(v[i + 2] - (lo[2] + hi[2]) / 2) * s; out[i + 2] = (v[i + 1] - lo[1]) * s; }
try {
  const mesh = new Mesh({ numProp: 3, vertProperties: out, triVerts: f.subarray(0, nf) });
  mesh.merge(); // (corners that a texture seam had doubled)
  const m = Manifold.ofMesh(mesh);
  took("made a mesh body", `${m.status()}, ${m.numTri()} triangles`);
  const hole = Manifold.cylinder(80, 5, 5, 64).rotate([-90, 0, 0]).translate([0, -40, 34]);
  const drilled = m.subtract(hole); took("drill a hole", `${drilled.numTri()} triangles`);
  const top = drilled.trimByPlane([0, 0, 1], 58); took("split, one side", `${top.numTri()} triangles`);
} catch (e) { console.log(`  stopped: ${e.message}`); }
