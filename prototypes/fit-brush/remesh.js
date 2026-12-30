// Even triangles: inside a painted area long edges are split, short ones merged, diagonals swapped and the points spread along the surface,
// until the triangles are about the size of those round the area. The mesh stays closed; the number of points changes. No page, no library.
import { add, cross, dot, sub, unit } from "./fit.js";

const SHARP = Math.cos((40 * Math.PI) / 180);
const dist = (a, b) => Math.hypot(...sub(a, b));

/** Changes `mesh` in place. `verts`: the points of the painted area. Returns the points of the area afterwards. */
export function remesh(mesh, verts, { rounds = 6 } = {}) {
  const P = [...mesh.points], T = [], VT = P.map(() => new Set()), area = new Set(verts);
  for (let i = 0; i < mesh.tris.length; i += 3) { const t = [mesh.tris[i], mesh.tris[i + 1], mesh.tris[i + 2]]; for (const v of t) VT[v].add(T.length); T.push(t); }
  const nbrs = (v) => { const out = new Set(); for (const t of VT[v]) for (const u of T[t]) if (u !== v) out.add(u); return [...out]; };
  const normal = (a, b, c) => unit(cross(sub(b, a), sub(c, a)));
  const facing = (t) => normal(P[T[t][0]], P[T[t][1]], P[T[t][2]]);
  const both = (a, b) => [...VT[a]].filter((t) => VT[b].has(t));
  const third = (t, a, b) => T[t].find((v) => v !== a && v !== b);
  const way = (v) => unit([...VT[v]].reduce((s, t) => add(s, facing(t)), [0, 0, 0]));
  const edges = () => { const out = [], seen = new Set(); for (const a of area) for (const b of nbrs(a)) if (area.has(b)) { const key = a < b ? `${a},${b}` : `${b},${a}`; if (!seen.has(key)) { seen.add(key); out.push([a, b]); } } return out; };
  // the size to aim at: the usual edge of what surrounds the area
  const round = [];
  for (const a of area) for (const b of nbrs(a)) if (!area.has(b)) for (const c of nbrs(b)) if (!area.has(c)) round.push(dist(P[b], P[c]));
  if (!round.length) for (const a of area) for (const b of nbrs(a)) round.push(dist(P[a], P[b])); // (the whole model: its own usual size)
  if (!round.length) return [...area];
  const L = round.sort((x, y) => x - y)[round.length >> 1];

  const split = (a, b) => {
    const pair = both(a, b);
    if (pair.length !== 2) return;
    const m = P.length;
    P.push([0, 1, 2].map((k) => (P[a][k] + P[b][k]) / 2)); VT.push(new Set()); area.add(m);
    for (const t of pair) {
      const half = T.length, other = T[t].map((v) => (v === a ? m : v));
      T[t] = T[t].map((v) => (v === b ? m : v)); T.push(other);
      VT[b].delete(t); VT[m].add(t);
      for (const v of other) VT[v].add(half);
      VT[a].delete(half);
    }
  };
  const collapse = (a, b) => { // b goes into a
    const pair = both(a, b);
    if (pair.length !== 2 || !VT[b].size) return;
    const ends = pair.map((t) => third(t, a, b)), na = new Set(nbrs(a));
    if (nbrs(b).filter((v) => na.has(v)).length !== 2 || ends.some((v) => VT[v].size < 4)) return; // (it would pinch the surface)
    const mid = [0, 1, 2].map((k) => (P[a][k] + P[b][k]) / 2);
    for (const v of [a, b]) for (const t of VT[v]) {
      if (pair.includes(t)) continue;
      const [x, y, z] = T[t].map((u) => (u === a || u === b ? mid : P[u]));
      if (dot(normal(x, y, z), facing(t)) < 0.5 || [x, y, z].some((q) => q !== mid && dist(q, mid) > 1.5 * L)) return;
    }
    for (const t of pair) { for (const v of T[t]) VT[v].delete(t); T[t] = null; }
    for (const t of VT[b]) { T[t] = T[t].map((v) => (v === b ? a : v)); VT[a].add(t); }
    VT[b].clear(); area.delete(b); P[a] = mid;
  };
  const flip = (a, b) => {
    const pair = both(a, b);
    if (pair.length !== 2) return;
    let [s, t] = pair;
    if (T[s][(T[s].indexOf(a) + 1) % 3] !== b) [s, t] = [t, s]; // (s runs a to b)
    const c = third(s, a, b), d = third(t, a, b);
    if (c === d || both(c, d).length) return;
    const angle = (v) => Math.acos(Math.max(-1, Math.min(1, dot(unit(sub(P[a], P[v])), unit(sub(P[b], P[v])))))); // opposite the edge
    if (angle(c) + angle(d) <= Math.PI + 1e-3 || dot(facing(s), facing(t)) < SHARP) return;
    const one = normal(P[a], P[d], P[c]), two = normal(P[b], P[c], P[d]), was = unit(add(facing(s), facing(t)));
    if (dot(one, was) < 0.5 || dot(two, was) < 0.5) return;
    T[s] = [a, d, c]; T[t] = [b, c, d];
    VT[b].delete(s); VT[a].delete(t); VT[d].add(s); VT[c].add(t);
  };

  for (let r = 0; r < rounds; r++) {
    for (const [a, b] of edges().filter(([a, b]) => dist(P[a], P[b]) > (4 / 3) * L).sort((x, y) => dist(P[y[0]], P[y[1]]) - dist(P[x[0]], P[x[1]]))) if (dist(P[a], P[b]) > (4 / 3) * L) split(a, b);
    for (const [a, b] of edges()) if (area.has(a) && area.has(b) && VT[a].size && VT[b].size && dist(P[a], P[b]) < 0.75 * L) collapse(a, b);
    for (const [a, b] of edges()) flip(a, b);
    const moved = [...area].map((v) => {
      const list = nbrs(v), n = way(v), mid = [0, 1, 2].map((k) => list.reduce((s, u) => s + P[u][k], 0) / list.length), d = sub(mid, P[v]);
      return [v, add(P[v], add(d, n, -dot(d, n)), 0.6)];
    });
    for (const [v, p] of moved) P[v] = p;
  }

  // the points that are gone are dropped and the rest numbered again
  const at = new Int32Array(P.length).fill(-1), points = [];
  P.forEach((p, v) => { if (VT[v].size) { at[v] = points.length; points.push(p); } });
  const tris = new Uint32Array(T.filter(Boolean).flatMap((t) => t.map((v) => at[v])));
  const next = points.map(() => new Set());
  for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) { const a = tris[i + k], b = tris[i + ((k + 1) % 3)]; next[a].add(b); next[b].add(a); }
  Object.assign(mesh, { points, tris, next: next.map((s) => [...s]), triangles: new Map(), around: undefined });
  return [...area].filter((v) => at[v] >= 0).map((v) => at[v]);
}
