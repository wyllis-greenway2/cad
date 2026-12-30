// The magic tool: one pass over the whole model. It finds the long sharp lines, evens the thickness of thin parts, and solves for the skin
// whose bending changes as gradually as it can while staying near the scan, free to break along those lines only. No page, no library.
import { add, cross, dot, sub, unit } from "./fit.js";
import { around, faces } from "./form.js";
import { polish } from "./polish.js";
import { remesh } from "./remesh.js";
import { tension, volume } from "./tension.js";

const len = (a) => Math.hypot(...a);
const rebuilt = (mesh) => (mesh.around = around(mesh));

/** The faces' normals with the noise taken out but edges kept: each is averaged with those round it that face nearly the same way. */
function steadyNormals(mesh, rounds = 8, apart = 25) {
  const { facing, area } = faces(mesh), corner = mesh.around, width = 1 - Math.cos((apart * Math.PI) / 180);
  const near = facing.map((_, t) => [...new Set([0, 1, 2].flatMap((k) => corner[mesh.tris[3 * t + k]]))]);
  let n = facing;
  for (let r = 0; r < rounds; r++) n = n.map((own, t) => unit(near[t].reduce((s, u) => add(s, n[u], area[u] * Math.exp(-(((1 - dot(own, n[u])) / width) ** 2))), [0, 0, 0])));
  return n;
}

/** The points on sharp lines at least `longest` mm long: a short sharp place is a nick, a long one is meant. */
export function creases(mesh, { angle = 35, longest = 45, without = () => false } = {}) {
  rebuilt(mesh);
  const n = steadyNormals(mesh), edges = new Map(), least = Math.cos((angle * Math.PI) / 180);
  for (let t = 0; t < mesh.tris.length / 3; t++) for (let k = 0; k < 3; k++) {
    const a = mesh.tris[3 * t + k], b = mesh.tris[3 * t + ((k + 1) % 3)], key = a < b ? `${a},${b}` : `${b},${a}`;
    const had = edges.get(key);
    if (had) had.other = t; else edges.set(key, { a, b, t });
  }
  // the sharp edges, and the groups of them that hang together
  const joined = new Map();
  for (const { a, b, t, other } of edges.values()) if (other !== undefined && !without(a) && !without(b) && dot(n[t], n[other]) < least) {
    for (const [x, y] of [[a, b], [b, a]]) { if (!joined.has(x)) joined.set(x, []); joined.get(x).push(y); }
  }
  const out = new Set(), seen = new Set();
  for (const start of joined.keys()) {
    if (seen.has(start)) continue;
    const group = [start]; seen.add(start);
    for (let k = 0; k < group.length; k++) for (const u of joined.get(group[k])) if (!seen.has(u)) { seen.add(u); group.push(u); }
    // (how far the group reaches, not how much of it there is: a tangle of nicks is large but small across)
    const lo = [0, 1, 2].map((k) => Math.min(...group.map((v) => mesh.points[v][k]))), hi = [0, 1, 2].map((k) => Math.max(...group.map((v) => mesh.points[v][k])));
    if (len(sub(hi, lo)) >= longest) for (const v of group) out.add(v);
  }
  return out;
}

const vertexNormals = (mesh) => {
  const { facing, area } = faces(mesh);
  return mesh.points.map((_, v) => unit(mesh.around[v].reduce((s, t) => add(s, facing[t], area[t]), [0, 0, 0])));
};

/** How thick the part is under each point: how far in, against its facing, the other side is met. Infinity where that is over `most`. */
export function thickness(mesh, most = 20) {
  const n = vertexNormals(mesh), { facing } = faces(mesh), cell = 3, grid = new Map();
  const key = (x, y, z) => `${x},${y},${z}`;
  for (let t = 0; t < mesh.tris.length / 3; t++) {
    const p = [0, 1, 2].map((k) => mesh.points[mesh.tris[3 * t + k]]);
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(p[0][k], p[1][k], p[2][k]) / cell)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(p[0][k], p[1][k], p[2][k]) / cell));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); }
  }
  return mesh.points.map((from, v) => {
    const way = n[v].map((x) => -x), tried = new Set();
    let best = Infinity;
    for (let far = 0; far <= most && best === Infinity; far += cell / 2) {
      const at = add(from, way, far);
      for (const t of grid.get(key(...at.map((x) => Math.floor(x / cell)))) ?? []) {
        if (tried.has(t) || dot(facing[t], way) < 0.3) continue; // (the other side faces onward)
        tried.add(t);
        const [a, b, c] = [0, 1, 2].map((k) => mesh.points[mesh.tris[3 * t + k]]), e1 = sub(b, a), e2 = sub(c, a), p = cross(way, e2), det = dot(e1, p);
        if (Math.abs(det) < 1e-12) continue;
        const to = sub(from, a), u = dot(to, p) / det, q = cross(to, e1), w = dot(way, q) / det, d = dot(e2, q) / det;
        if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6 && d > 0.3 && d <= most && d < best) best = d;
      }
    }
    return best;
  });
}

/** Thin parts made to change their thickness gradually: each side gives or takes half of what is missing. Returns how many points moved. */
function evenThickness(mesh, held, reach) {
  const thick = thickness(mesh), n = vertexNormals(mesh);
  // evened over the surface, about `reach` mm each way
  let even = thick;
  const edge = len(sub(mesh.points[mesh.tris[0]], mesh.points[mesh.tris[1]])) || 1, rounds = Math.min(80, Math.ceil((reach / edge) ** 2));
  for (let r = 0; r < rounds; r++) even = even.map((t, v) => {
    if (!Number.isFinite(t)) return t;
    let sum = t, count = 1;
    for (const u of mesh.next[v]) if (Number.isFinite(even[u])) { sum += even[u]; count++; }
    return sum / count;
  });
  // the push each point would take, then evened over the surface, so that neighbours are never pushed very differently (which tore the edges)
  let moved = 0, push = thick.map((t, v) => {
    if (!Number.isFinite(t) || held.has(v)) return 0;
    moved++;
    // (fading out as the part grows thick, so that a join is not stepped)
    return Math.max(-1.5, Math.min(1.5, (even[v] - t) / 2)) * Math.max(0, Math.min(1, (20 - t) / 6));
  });
  for (let r = 0; r < 12; r++) push = push.map((d, v) => mesh.next[v].reduce((s, u) => s + push[u], d) / (mesh.next[v].length + 1));
  mesh.points = mesh.points.map((p, v) => (held.has(v) ? p : add(p, n[v], push[v])));
  return moved;
}

/** The skin: (bending change + hold) d = -bending change of where it is; `wave`: what is shorter than this mm goes. */
function skin(mesh, held, wave, scan, keep) {
  const n = mesh.points.length, corner = mesh.around;
  const area = new Float64Array(n), links = mesh.points.map(() => new Map());
  for (let t = 0; t < mesh.tris.length / 3; t++) {
    const id = [0, 1, 2].map((k) => mesh.tris[3 * t + k]), p = id.map((v) => mesh.points[v]), twice = len(cross(sub(p[1], p[0]), sub(p[2], p[0])));
    for (let k = 0; k < 3; k++) {
      const i = (k + 1) % 3, j = (k + 2) % 3, cot = dot(sub(p[i], p[k]), sub(p[j], p[k])) / Math.max(twice, 1e-9) / 2;
      links[id[i]].set(id[j], (links[id[i]].get(id[j]) ?? 0) + cot); links[id[j]].set(id[i], (links[id[j]].get(id[i]) ?? 0) + cot);
      area[id[k]] += twice / 6;
    }
  }
  const start = new Uint32Array(n + 1);
  for (let v = 0; v < n; v++) start[v + 1] = start[v] + links[v].size;
  const to = new Uint32Array(start[n]), w = new Float64Array(start[n]), sum = new Float64Array(n);
  links.forEach((m, v) => { let k = start[v]; for (const [u, x] of m) { to[k] = u; w[k] = Math.min(5, Math.max(0.1, x)); sum[v] += w[k]; k++; } area[v] = Math.max(area[v], 0.05); });
  // (no bending is asked about at a sharp line, so it may bend there as it likes)
  const inv = Float64Array.from(area, (a, v) => (held.has(v) ? 0 : 1 / a));
  const lap = (x, y) => { for (let v = 0; v < n; v++) { let s = sum[v] * x[v]; for (let k = start[v]; k < start[v + 1]; k++) s -= w[k] * x[to[k]]; y[v] = s; } };
  const one = new Float64Array(n), two = new Float64Array(n);
  const change = (x, y) => { lap(x, one); for (let v = 0; v < n; v++) two[v] = one[v] * inv[v]; lap(two, y); };
  const hold = (2 * Math.PI / wave) ** 4, mass = Float64Array.from(area, (a, v) => a * hold * (held.has(v) ? 30 : 1));
  const diag = Float64Array.from(area, (a, v) => (sum[v] ** 2) / a + mass[v]);
  const out = mesh.points.map((p) => [...p]);
  const q = new Float64Array(n);
  for (let axis = 0; axis < 3; axis++) {
    const x = Float64Array.from(mesh.points, (p) => p[axis]), r = new Float64Array(n);
    change(x, r);
    for (let v = 0; v < n; v++) r[v] = -r[v] + mass[v] * (scan[v][axis] - x[v]);
    const d = new Float64Array(n), z = r.map((v, i) => v / diag[i]), p = Float64Array.from(z);
    let rz = 0;
    for (let v = 0; v < n; v++) rz += r[v] * z[v];
    for (let it = 0; it < 2500; it++) {
      change(p, q);
      let pq = 0;
      for (let v = 0; v < n; v++) { q[v] += mass[v] * p[v]; pq += p[v] * q[v]; }
      if (!(pq > 0)) break;
      const a = rz / pq;
      let next = 0;
      for (let v = 0; v < n; v++) { d[v] += a * p[v]; r[v] -= a * q[v]; z[v] = r[v] / diag[v]; next += r[v] * z[v]; }
      for (let v = 0; v < n; v++) p[v] = z[v] + (next / rz) * p[v];
      rz = next;
      if (next < 1e-10) break;
    }
    for (let v = 0; v < n; v++) out[v][axis] += d[v];
  }
  mesh.points = out.map((p, v) => { const gone = sub(p, scan[v]), far = len(gone); return far > keep ? add(scan[v], gone, keep / far) : p; });
}

/** A sharp line drawn smooth along itself, so that it is held clean and not with the scan's raggedness. */
function smoothLines(mesh, held, rounds = 30) {
  for (let r = 0; r < rounds; r++) {
    const moves = [...held].map((v) => {
      const on = mesh.next[v].filter((u) => held.has(u)), p = mesh.points[v];
      if (on.length < 2) return [v, p];
      return [v, add(p, sub([0, 1, 2].map((k) => on.reduce((s, u) => s + mesh.points[u][k], 0) / on.length), p), 0.5)];
    });
    for (const [v, p] of moves) mesh.points[v] = p;
  }
}

/** `clean` 0 (faithful) to 1. Changes `mesh.points`; returns what was found. */
export function magic(mesh, { clean = 0.5, even = true, steps = () => {} } = {}) {
  const wave = 8 + 20 * clean, keep = 0.5 + 2 * clean;
  const before = volume(mesh);
  // even triangles all over, then the slivers and nicks of thin parts run out as a liquid's skin would
  remesh(mesh, mesh.points.map((_, v) => v), { rounds: 3 });
  rebuilt(mesh);
  const slim = thickness(mesh);
  tension(mesh, { rounds: 10, spread: 4, weight: (v) => Math.max(0, Math.min(1, (16 - slim[v]) / 4)) });
  rebuilt(mesh);
  const scan = [...mesh.points];
  steps("triangles", Math.round(before));
  // a first quick smoothing, so that the lines and the thickness are not read off the grain
  // (on a thin part a sharp place is its own edge, which its thickness rounds: nothing is held there)
  // (left out before the length is asked, so that the stubs of them left on a thin part's edge do not count)
  const lines = () => { const thick = thickness(mesh); return creases(mesh, { without: (v) => thick[v] < 16 }); };
  skin(mesh, lines(), wave * 0.5, scan, keep);
  const held = lines();
  steps("lines", held.size);
  smoothLines(mesh, held);
  const thin = even ? evenThickness(mesh, held, 3 + 6 * clean) : 0;
  steps("thickness", thin);
  skin(mesh, held, wave, [...mesh.points], keep);
  steps("skin", 1);
  polish(mesh, { wave, keep: 0.6 });
  rebuilt(mesh);
  mesh.points = mesh.points.map((p, v) => { const gone = sub(p, scan[v]), far = len(gone); return far > keep ? add(scan[v], gone, keep / far) : p; });
  return { lines: held, thin };
}
