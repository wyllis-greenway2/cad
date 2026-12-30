// Smooth form: every point is drawn onto a small curved patch (a cubic) fitted to the points round it, pass after pass. A cubic follows the
// shape's own curve, so bumps go without the shrinking that averaging brings. Where the triangles round a point are two faces meeting at a
// sharp edge, only its own face is fitted, and a point on the edge stays. No page, no library.
import { add, cross, dot, sub, unit } from "./fit.js";

const OWN = Math.cos((30 * Math.PI) / 180);

/** The triangles each point is a corner of. */
export function around({ points, tris }) {
  const out = points.map(() => []);
  for (let t = 0; t < tris.length / 3; t++) for (let k = 0; k < 3; k++) out[tris[3 * t + k]].push(t);
  return out;
}
export function faces({ points, tris }) {
  const facing = [], area = [];
  for (let t = 0; t < tris.length / 3; t++) {
    const [a, b, c] = [points[tris[3 * t]], points[tris[3 * t + 1]], points[tris[3 * t + 2]]], n = cross(sub(b, a), sub(c, a)), l = Math.hypot(...n);
    facing.push(l ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 1]);
    area.push(l);
  }
  return { facing, area };
}

/** Two directions the triangles gather round with little between (a sharp edge), or null (one surface, however bent). */
export function edge(list, facing, area) {
  if (list.length < 8) return null;
  let total = 0;
  for (const t of list) total += area[t];
  const furthest = (from) => list.reduce((best, t) => (dot(facing[t], from) < dot(best, from) ? facing[t] : best), facing[list[0]]);
  let one = furthest(facing[list[0]]), two = furthest(one);
  for (let round = 0; round < 6; round++) {
    const sum = [[0, 0, 0], [0, 0, 0]];
    for (const t of list) { const s = sum[dot(facing[t], one) >= dot(facing[t], two) ? 0 : 1]; for (let k = 0; k < 3; k++) s[k] += facing[t][k] * area[t]; }
    one = unit(sum[0]); two = unit(sum[1]);
  }
  const apart = Math.acos(Math.max(-1, Math.min(1, dot(one, two))));
  if (apart < (55 * Math.PI) / 180) return null;
  let first = 0, between = 0;
  for (const t of list) {
    const a = dot(facing[t], one) >= dot(facing[t], two);
    if (a) first += area[t];
    if (Math.acos(Math.max(-1, Math.min(1, dot(facing[t], a ? one : two)))) > 0.3 * apart) between += area[t];
  }
  return first > 0.08 * total && first < 0.92 * total && between < 0.15 * total ? [one, two] : null;
}

/** The value at the middle of the cubic fitted to heights `h` at places (x, y), weights `w`; null when it cannot be told. */
export function middle(x, y, h, w, whole = false) {
  const n = 10, m = Array.from({ length: n }, () => Array(n + 1).fill(0));
  for (let i = 0; i < h.length; i++) {
    const a = x[i], b = y[i], t = [1, a, b, a * a, a * b, b * b, a * a * a, a * a * b, a * b * b, b * b * b];
    for (let j = 0; j < n; j++) { for (let k = 0; k < n; k++) m[j][k] += w[i] * t[j] * t[k]; m[j][n] += w[i] * t[j] * h[i]; }
  }
  for (let j = 3; j < n; j++) m[j][j] += 1e-4 * m[0][0];
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(m[i][c]) > Math.abs(m[p][c])) p = i;
    if (Math.abs(m[p][c]) < 1e-12) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let i = 0; i < n; i++) if (i !== c) { const k = m[i][c] / m[c][c]; for (let j = c; j <= n; j++) m[i][j] -= k * m[c][j]; }
  }
  return whole ? m.map((row, i) => row[n] / row[i]) : m[0][n] / m[0][0];
}

/**
 * One pass over `verts` (all points when not given), each drawn toward its patch; they are all read before any is moved. `reach`: how far round
 * a point its patch looks, mm; `share(v)`: how much of the way, 0 to 1. Returns what moved (with where it was) and the furthest.
 */
export function pass(mesh, { reach, strength, verts = null, share = null }) {
  const corner = (mesh.around ??= around(mesh)), { facing, area } = faces(mesh);
  const own = mesh.points.map((_, v) => unit(corner[v].reduce((s, t) => add(s, facing[t], area[t]), [0, 0, 0])));
  const next = [];
  for (const v of verts ?? mesh.points.keys()) {
    const at = mesh.points[v], patch = [v], seen = new Set(patch);
    for (let k = 0; k < patch.length; k++) for (const u of mesh.next[patch[k]]) {
      if (seen.has(u) || Math.hypot(...sub(mesh.points[u], at)) > reach) continue;
      seen.add(u);
      if (dot(own[u], own[v]) > 0.2) patch.push(u); // (not the far side of a thin wall)
    }
    const tris = [...new Set(patch.flatMap((u) => corner[u]))];
    const sides = edge(tris, facing, area);
    let mine = patch, way = null;
    if (sides) {
      way = sides.find((s) => corner[v].every((t) => dot(facing[t], s) > OWN));
      if (!way) continue; // (on the edge itself: left where it is)
      mine = patch.filter((u) => corner[u].every((t) => dot(facing[t], way) > OWN));
    }
    if (mine.length < 14) continue;
    const n = way ?? unit(mine.reduce((s, u) => add(s, own[u]), [0, 0, 0]));
    const a = unit(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), b = cross(n, a);
    const x = [], y = [], h = [], w = [];
    for (const u of mine) {
      const d = sub(mesh.points[u], at), r = Math.hypot(...d) / reach;
      x.push(dot(d, a) / reach); y.push(dot(d, b) / reach); h.push(dot(d, n)); w.push((1 - r * r) ** 2 + 0.02);
    }
    let to = middle(x, y, h, w);
    if (to === null) continue;
    // (bumps that stand far off the patch count for little the second time)
    to = Math.max(-reach * 0.25, Math.min(reach * 0.25, to));
    next.push([v, add(at, n, to * strength * (share ? share(v) : 1))]);
  }
  const moved = [];
  let most = 0;
  for (const [v, p] of next) { most = Math.max(most, Math.hypot(...sub(p, mesh.points[v]))); moved.push([v, mesh.points[v]]); mesh.points[v] = p; }
  return { moved, most };
}
