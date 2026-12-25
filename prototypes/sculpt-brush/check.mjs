// Runs the sculpting code of index.html in Node: random strokes, then is the mesh still closed, and how long does a dab take.
import { readFileSync } from "node:fs";
const html = readFileSync(new URL("index.html", import.meta.url), "utf8");
const core = html.split('<script id="core">')[1].split("</script>")[0];
const lib = new Function(core + "; return { ballMesh, blockMesh, dab };")();
for (const s of html.split("<script>").slice(1)) new Function(s.split("</script>")[0]); // (the page's own script parses)

function closed(m) {
  const edges = new Map();
  let volume = 0, bad = 0;
  for (let t = 0; t < m.T.length; t += 3) {
    if (m.T[t] < 0) continue;
    const c = [m.T[t], m.T[t + 1], m.T[t + 2]], q = c.map((v) => [m.P[3 * v], m.P[3 * v + 1], m.P[3 * v + 2]]);
    for (let k = 0; k < 3; k++) { const key = c[k] + ">" + c[(k + 1) % 3]; edges.set(key, (edges.get(key) ?? 0) + 1); }
    volume += (q[0][0] * (q[1][1] * q[2][2] - q[1][2] * q[2][1]) - q[0][1] * (q[1][0] * q[2][2] - q[1][2] * q[2][0]) + q[0][2] * (q[1][0] * q[2][1] - q[1][1] * q[2][0])) / 6;
  }
  for (const [key, n] of edges) if (n !== 1 || edges.get(key.split(">").reverse().join(">")) !== 1) bad++;
  return { openEdges: bad, volume: Math.round(volume), triangles: m.live, finite: m.P.every(Number.isFinite) };
}
let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
for (const [name, mesh] of [["ball", lib.ballMesh(30, 5)], ["block", lib.blockMesh(22, 24)]]) {
  console.log(name, "start", closed(mesh));
  for (const tool of ["add", "sub", "smooth", "flat", "detail"]) {
    const t0 = performance.now();
    let n = 0;
    for (let s = 0; s < 6; s++) {
      let v; do v = Math.floor(random() * mesh.vt.length); while (!mesh.vt[v].length);
      const at = [mesh.P[3 * v], mesh.P[3 * v + 1], mesh.P[3 * v + 2]];
      for (let i = 0; i < 15; i++, n++) lib.dab(mesh, tool, [at[0] + i * 0.6, at[1], at[2]], 8, 0.5, tool === "detail" ? 0.8 : 1.4, true);
    }
    console.log(name, tool, closed(mesh), ((performance.now() - t0) / n).toFixed(1), "ms a dab");
  }
}
