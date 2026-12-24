// model_99: where the holes of the round wall's mesh are, and whether another mesh fineness closes them. Run from app/: node --experimental-strip-types ../prototypes/bug-hunt/holes-99.mjs
import { readFileSync } from "node:fs";
const APP = new URL("../../app/src/", import.meta.url).pathname;
const { kernel } = await import(APP + "compiler/kernel/index.ts");
await kernel.init();
const S = await import(APP + "interaction/session.ts");
const { graphOf } = await import(APP + "compiler/compile.ts");
const file = JSON.parse(readFileSync(new URL("./model_99.json", import.meta.url).pathname, "utf8"));
const o = S.openSession(kernel, JSON.stringify({ ...file, state: undefined, project: undefined }));
const g = graphOf(S.scene(o.value));
for (const tess of [undefined, { tolerance: 0.05, angular: 0.3 }, { tolerance: 0.01, angular: 0.1 }, { tolerance: 0.2, angular: 0.5 }, { tolerance: 0.05, angular: 0.3, draft: true, lite: true }]) {
  const r = kernel.evaluate(g, tess);
  const v = r.mesh.vertices, t = r.mesh.triangles, at = (i) => `${Math.round(v[i * 3] * 1e3)},${Math.round(v[i * 3 + 1] * 1e3)},${Math.round(v[i * 3 + 2] * 1e3)}`;
  const sides = new Map();
  for (let k = 0; k + 2 < t.length; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const [p, q] = [at(t[k + a]), at(t[k + b])]; if (p === q) continue; const key = p < q ? p + "|" + q : q + "|" + p; sides.set(key, (sides.get(key) ?? 0) + 1); }
  const open = [...sides.entries()].filter(([, n]) => n !== 2);
  console.log(JSON.stringify(tess ?? "default"), "tris", t.length / 3, "open sides", open.length);
  if (!tess) for (const [k, n] of open) console.log("   ", n, k.split("|").map((p) => p.split(",").map((x) => +x / 1e3).join(",")).join("  ->  "));
}
