// Surface tension: the ways the triangles face are run into one another, as a liquid's skin evens out, and the points are moved to suit them.
// The points also slide apart evenly, and after every round the volume is put back, so that a thin handle does not shrink away. No edge is
// spared: what is under it flows. No page, no library.
import { add, cross, dot, sub, unit } from "./fit.js";
import { around } from "./form.js";

function facesOf(mesh) {
  const { points, tris } = mesh, count = tris.length / 3, n = Array(count), area = new Float64Array(count), mid = Array(count);
  for (let t = 0; t < count; t++) {
    const a = points[tris[3 * t]], b = points[tris[3 * t + 1]], c = points[tris[3 * t + 2]], x = cross(sub(b, a), sub(c, a)), l = Math.hypot(...x);
    n[t] = l ? [x[0] / l, x[1] / l, x[2] / l] : [0, 0, 0]; area[t] = l / 2; mid[t] = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
  }
  return { n, area, mid };
}

export function volume({ points, tris }) {
  let v = 0;
  for (let i = 0; i < tris.length; i += 3) { const a = points[tris[i]], b = points[tris[i + 1]], c = points[tris[i + 2]]; v += dot(a, cross(b, c)); }
  return v / 6;
}

/**
 * `rounds` of flow. `weight(v)`: how much of it each point takes, 0 to 1 (all of it when not given). `spread`: how many times the facings are
 * run into their neighbours each round (more reaches wider).
 */
export function tension(mesh, { rounds = 20, spread = 6, weight = () => 1 } = {}) {
  const corner = (mesh.around ??= around(mesh)), share = mesh.points.map((_, v) => weight(v));
  const touched = new Set(), mine = [];
  share.forEach((s, v) => { if (s > 0) { mine.push(v); for (const t of corner[v]) touched.add(t); } });
  // the triangles that share a corner with each triangle
  const near = new Map([...touched].map((t) => [t, [...new Set([0, 1, 2].flatMap((k) => corner[mesh.tris[3 * t + k]]))]]));
  const before = [...mesh.points], whole = volume(mesh);
  for (let round = 0; round < rounds; round++) {
    const f = facesOf(mesh);
    let n = f.n;
    for (let s = 0; s < spread; s++) {
      const next = n.slice();
      for (const [t, list] of near) {
        let sum = [0, 0, 0];
        for (const u of list) sum = add(sum, n[u], f.area[u] + 1e-6);
        next[t] = unit(sum);
      }
      n = next;
    }
    for (let step = 0; step < 3; step++) {
      const g = facesOf(mesh);
      const moves = mine.map((v) => {
        const p = mesh.points[v];
        let sum = [0, 0, 0], total = 0;
        for (const t of corner[v]) { sum = add(sum, n[t], g.area[t] * dot(n[t], sub(g.mid[t], p))); total += g.area[t]; }
        return add(p, sum, total ? share[v] / total : 0);
      });
      mine.forEach((v, i) => { mesh.points[v] = moves[i]; });
    }
    // slide each point toward the middle of its neighbours, along the surface only, so that pinched and folded places open out
    const way = (v) => unit(corner[v].reduce((s, t) => add(s, n[t]), [0, 0, 0]));
    const slid = mine.map((v) => {
      const p = mesh.points[v], list = mesh.next[v], normal = way(v);
      let mid = [0, 0, 0];
      for (const u of list) mid = add(mid, mesh.points[u], 1 / list.length);
      const d = sub(mid, p);
      return add(p, add(d, normal, -dot(d, normal)), 0.5 * share[v]);
    });
    mine.forEach((v, i) => { mesh.points[v] = slid[i]; });
    // what the flow took from the volume is given back, evenly over what flowed
    const g = facesOf(mesh);
    let skin = 0;
    for (const v of mine) for (const t of corner[v]) skin += (share[v] * g.area[t]) / 3;
    const lift = skin ? (whole - volume(mesh)) / skin : 0;
    const lifted = mine.map((v) => add(mesh.points[v], way(v), lift * share[v]));
    mine.forEach((v, i) => { mesh.points[v] = lifted[i]; });
  }
  let most = 0;
  for (const v of mine) most = Math.max(most, Math.hypot(...sub(mesh.points[v], before[v])));
  return { moved: mine.map((v) => [v, before[v]]), most };
}
