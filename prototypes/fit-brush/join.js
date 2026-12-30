// Rebuild: what is inside a painted area is thrown away and grown again from what is round it, so that the new surface leaves the old one
// with the same slope (`order` 2) and the same bend (`order` 3). For a lumpy join between a handle and a body, where smoothing only softens
// the lumps. The triangles are kept; only their points move. No page, no library.
import { cross, dot, sub } from "./fit.js";
import { around } from "./form.js";

/** The area of each point of `list` and its links to the others of it (cotangent weights). */
function survey(mesh, corner, list) {
  const at = new Map(list.map((v, i) => [v, i])), area = new Float64Array(list.length);
  const links = list.map((v, i) => {
    const out = new Map();
    for (const t of corner[v]) {
      const ids = [0, 1, 2].map((k) => mesh.tris[3 * t + k]), p = ids.map((u) => mesh.points[u]), twice = Math.hypot(...cross(sub(p[1], p[0]), sub(p[2], p[0])));
      area[i] += twice / 6;
      const k = ids.indexOf(v);
      for (const [o, third] of [[(k + 1) % 3, (k + 2) % 3], [(k + 2) % 3, (k + 1) % 3]]) {
        const j = at.get(ids[o]);
        if (j !== undefined) out.set(j, (out.get(j) ?? 0) + dot(sub(p[k], p[third]), sub(p[o], p[third])) / Math.max(twice, 1e-9) / 2);
      }
    }
    area[i] = Math.max(area[i], 0.02);
    return [...out].map(([j, w]) => [j, Math.min(5, Math.max(0.1, w))]);
  });
  return { area, links };
}

/** Rebuilds the points `verts`. Returns what moved (with where it was) and the furthest move. */
export function rebuild(mesh, verts, { order = 3, rounds = 2, even = false } = {}) {
  const corner = (mesh.around ??= around(mesh));
  const free = verts.filter((v) => corner[v].length), context = [...free], seen = new Set(context);
  for (let ring = 0, from = 0; ring < order; ring++) {
    const to = context.length;
    for (let i = from; i < to; i++) for (const u of mesh.next[context[i]]) if (!seen.has(u)) { seen.add(u); context.push(u); }
    from = to;
  }
  const n = context.length, f = free.length, before = free.map((v) => [v, mesh.points[v]]);
  if (!f || n === f) return { moved: [], most: 0 }; // (nothing round it to grow from)
  for (let round = 0; round < rounds; round++) {
    const { area, links } = survey(mesh, corner, context);
    if (even) { area.fill(1); for (const list of links) for (const link of list) link[1] = 1; } // (the triangles' own shapes are not listened to: the points spread out evenly)
    const lap = (x) => { const y = new Float64Array(n); for (let i = 0; i < n; i++) for (const [j, w] of links[i]) y[i] += w * (x[i] - x[j]); return y; };
    const times = (x) => { let y = lap(x); for (let k = 1; k < order; k++) y = lap(y.map((v, i) => v / area[i])); return y; };
    const diag = Float64Array.from({ length: f }, (_, i) => { const sum = links[i].reduce((s, [, w]) => s + w, 0); return sum ** order / area[i] ** (order - 1); });
    for (let axis = 0; axis < 3; axis++) {
      // conjugate gradients on the free points, the points round them held where they are
      const x = Float64Array.from(context, (v) => mesh.points[v][axis]), full = new Float64Array(n);
      const r = times(x).subarray(0, f).map((v) => -v), z = r.map((v, i) => v / diag[i]), p = Float64Array.from(z);
      let rz = r.reduce((s, v, i) => s + v * z[i], 0);
      const first = r.reduce((s, v) => s + v * v, 0);
      for (let it = 0; it < 3000 && first > 0; it++) {
        full.set(p);
        const q = times(full);
        let pq = 0;
        for (let i = 0; i < f; i++) pq += p[i] * q[i];
        if (!(pq > 0)) break;
        const a = rz / pq;
        let left = 0, next = 0;
        for (let i = 0; i < f; i++) { x[i] += a * p[i]; r[i] -= a * q[i]; left += r[i] * r[i]; z[i] = r[i] / diag[i]; next += r[i] * z[i]; }
        if (left < 1e-10 * first) break;
        for (let i = 0; i < f; i++) p[i] = z[i] + (next / rz) * p[i];
        rz = next;
      }
      for (let i = 0; i < f; i++) { const q = [...mesh.points[free[i]]]; q[axis] = x[i]; mesh.points[free[i]] = q; }
    }
  }
  let most = 0;
  for (const [v, p] of before) most = Math.max(most, Math.hypot(...sub(mesh.points[v], p)));
  return { moved: before, most };
}
