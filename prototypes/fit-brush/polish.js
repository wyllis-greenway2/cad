// Polish: evens out how the surface bends, which is what zebra stripes show. The bending (mean curvature) is taken at every point, its waves
// shorter than `wave` are taken out of it, and the points are moved along their facing until the surface bends that way. Sharp edges are
// left where they are and nothing is read across them. No page, no library.
import { add, cross, dot, sub, unit } from "./fit.js";
import { around } from "./form.js";

const SHARP = Math.cos((40 * Math.PI) / 180);

/** Conjugate gradients for a symmetric positive system given as a product, with its diagonal to precondition it. */
function solve(times, diagonal, b, most = 200) {
  const n = b.length, x = new Float64Array(n), r = Float64Array.from(b), z = r.map((v, i) => v / diagonal[i]), p = Float64Array.from(z), q = new Float64Array(n);
  let rz = 0, first = 0;
  for (let i = 0; i < n; i++) { rz += r[i] * z[i]; first += b[i] * b[i]; }
  for (let it = 0; it < most && first > 0; it++) {
    times(p, q);
    let pq = 0;
    for (let i = 0; i < n; i++) pq += p[i] * q[i];
    if (!(pq > 0)) break;
    const a = rz / pq;
    let left = 0;
    for (let i = 0; i < n; i++) { x[i] += a * p[i]; r[i] -= a * q[i]; left += r[i] * r[i]; }
    if (left < 1e-8 * first) break;
    let next = 0;
    for (let i = 0; i < n; i++) { z[i] = r[i] / diagonal[i]; next += r[i] * z[i]; }
    for (let i = 0; i < n; i++) p[i] = z[i] + (next / rz) * p[i];
    rz = next;
  }
  return x;
}

/** The points of `list` with their area, facing, links (cotangent weights) and whether each lies on a sharp edge. */
function survey(mesh, corner, list) {
  const at = new Map(list.map((v, i) => [v, i])), n = list.length;
  const area = new Float64Array(n), normal = Array(n), links = list.map(() => new Map()), sharp = new Uint8Array(n);
  const faces = new Map();
  const face = (t) => {
    let f = faces.get(t);
    if (!f) {
      const v = [0, 1, 2].map((k) => mesh.tris[3 * t + k]), p = v.map((u) => mesh.points[u]), x = cross(sub(p[1], p[0]), sub(p[2], p[0])), twice = Math.hypot(...x);
      faces.set(t, (f = { v, p, twice, n: unit(x) }));
    }
    return f;
  };
  list.forEach((v, i) => {
    let sum = [0, 0, 0];
    const around = corner[v].map(face);
    for (const f of around) {
      sum = add(sum, f.n, f.twice);
      area[i] += f.twice / 6;
      const k = f.v.indexOf(v);
      for (const [other, third] of [[(k + 1) % 3, (k + 2) % 3], [(k + 2) % 3, (k + 1) % 3]]) {
        const u = f.v[other], cot = dot(sub(f.p[k], f.p[third]), sub(f.p[other], f.p[third])) / Math.max(f.twice, 1e-9);
        links[i].set(u, (links[i].get(u) ?? 0) + cot / 2);
      }
    }
    normal[i] = unit(sum);
    for (let a = 0; a < around.length && !sharp[i]; a++) for (let b = a + 1; b < around.length; b++) {
      // (only faces that share a side: a saddle's far faces may differ without any edge)
      if (around[a].v.filter((u) => around[b].v.includes(u)).length === 2 && dot(around[a].n, around[b].n) < SHARP) { sharp[i] = 1; break; }
    }
    area[i] = Math.max(area[i], 1e-6);
  });
  const near = links.map((m) => [...m].filter(([u]) => at.has(u)).map(([u, w]) => [at.get(u), Math.min(10, Math.max(0.05, w))]));
  return { n, area, normal, near, sharp, links };
}

/**
 * `rounds` of polishing. `weight(v)`: how much of it each point takes, 0 to 1. `wave`: waves in the bending shorter than this go, mm.
 * `keep`: the furthest a point may end up from where this call found it, mm.
 */
export function polish(mesh, { weight = () => 1, wave = 20, keep = 0.6, rounds = 3 } = {}) {
  const corner = (mesh.around ??= around(mesh));
  const share = new Map();
  mesh.points.forEach((_, v) => { const w = weight(v); if (w > 0) share.set(v, w); });
  // the bending is read a way beyond what is moved, so that the brushed place meets what is round it
  const context = [...share.keys()], seen = new Set(context);
  const edge = Math.hypot(...sub(mesh.points[mesh.tris[0]], mesh.points[mesh.tris[1]])) || 1;
  for (let ring = 0, from = 0; ring < Math.min(20, Math.ceil(wave / 2 / edge)); ring++) {
    const to = context.length;
    for (let i = from; i < to; i++) for (const u of mesh.next[context[i]]) if (!seen.has(u)) { seen.add(u); context.push(u); }
    from = to;
  }
  const before = new Map([...share.keys()].map((v) => [v, mesh.points[v]]));
  const t = (wave / (2 * Math.PI)) ** 2;
  for (let round = 0; round < rounds; round++) {
    const s = survey(mesh, corner, context), { n, area, normal, near, sharp } = s;
    const bend = Float64Array.from(context, (v, i) => {
      let sum = [0, 0, 0];
      for (const [u, w] of s.links[i]) sum = add(sum, sub(mesh.points[u], mesh.points[v]), Math.min(10, Math.max(0.05, w)));
      return sharp[i] ? 0 : dot(sum, normal[i]) / area[i];
    });
    // the bending, evened: twice through (area + t * stiffness) h = area * h, never across a sharp edge
    const open = near.map((list, i) => (sharp[i] ? [] : list.filter(([j]) => !sharp[j])));
    const diag = Float64Array.from(area, (a, i) => a + t * open[i].reduce((sum, [, w]) => sum + w, 0));
    const smooth = (x, out) => { for (let i = 0; i < n; i++) { let y = area[i] * x[i]; for (const [j, w] of open[i]) y += t * w * (x[i] - x[j]); out[i] = y; } };
    let even = bend;
    for (let k = 0; k < 2; k++) even = solve(smooth, diag, even.map((h, i) => area[i] * h));
    // the move along the facing that bends the surface that way; `held` stops it drifting off, and points not brushed or on an edge stay
    const free = Uint8Array.from(context, (v, i) => (share.has(v) && !sharp[i] ? 1 : 0)), held = 1 / ((2 * wave) / (2 * Math.PI)) ** 2;
    const stiff = (x, out) => { for (let i = 0; i < n; i++) { if (!free[i]) { out[i] = x[i]; continue; } let y = held * area[i] * x[i]; for (const [j, w] of near[i]) y += w * (x[i] - (free[j] ? x[j] : 0)); out[i] = y; } };
    const dd = Float64Array.from(context, (_, i) => (free[i] ? held * area[i] + near[i].reduce((sum, [, w]) => sum + w, 0) : 1));
    const move = solve(stiff, dd, Float64Array.from(context, (_, i) => (free[i] ? -area[i] * (even[i] - bend[i]) : 0)), 400);
    context.forEach((v, i) => {
      if (!free[i]) return;
      const to = add(mesh.points[v], normal[i], move[i] * share.get(v)), gone = sub(to, before.get(v)), far = Math.hypot(...gone);
      mesh.points[v] = far > keep ? add(before.get(v), gone, keep / far) : to;
    });
  }
  let most = 0;
  for (const [v, p] of before) most = Math.max(most, Math.hypot(...sub(mesh.points[v], p)));
  return { moved: [...before], most };
}
