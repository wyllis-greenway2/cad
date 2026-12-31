// Throwaway: find an edge on a mesh, treat each side as its own surface, and make the two meet. See README.md.
//   node edge.mjs in.stl out.stl [edge angle, degrees = 45] [crisp 1|0]
import { readFileSync, writeFileSync } from "node:fs";

const [, , inPath, outPath, angleArg = "45", crispArg = "1"] = process.argv;
const EDGE = (Number(angleArg) * Math.PI) / 180, CRISP = crispArg !== "0";
const SPAN = 2.5, LONG = 25, FIT = 9, MOST = 3; // mm: the turn is measured over SPAN; shorter edges are roughness; a side is read over FIT; no corner moves more than MOST

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => mul(a, 1 / (len(a) || 1));

// ---- the mesh
const file = readFileSync(inPath), count = file.readUInt32LE(80), P = [], T = [], seen = new Map();
for (let i = 0; i < count; i++) T.push([0, 1, 2].map((c) => {
  const p = [0, 1, 2].map((o) => file.readFloatLE(84 + 50 * i + 12 + 12 * c + 4 * o)), key = p.join();
  if (!seen.has(key)) seen.set(key, P.push(p) - 1);
  return seen.get(key);
}));
const faceCross = (t) => cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]]));
const mid = (t) => mul(add(add(P[t[0]], P[t[1]]), P[t[2]]), 1 / 3);

function grid(points, cell) {
  const g = new Map(), key = (p) => p.map((x) => Math.floor(x / cell)).join();
  points.forEach((p, i) => { const k = key(p); if (!g.has(k)) g.set(k, []); g.get(k).push(i); });
  return (p, r) => {
    const out = [], n = Math.ceil(r / cell), c = p.map((x) => Math.floor(x / cell));
    for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++)
      for (const i of g.get(`${c[0] + x},${c[1] + y},${c[2] + z}`) ?? []) if (len(sub(points[i], p)) <= r) out.push(i);
    return out;
  };
}

// ---- where the surface turns: each face's normal is evened over half the span, then compared with those a span away
const centres = T.map(mid), areas = T.map(faceCross), near = grid(centres, SPAN);
const even = centres.map((c) => unit(near(c, SPAN / 2).reduce((s, j) => add(s, areas[j]), [0, 0, 0])));
const turn = centres.map((c, i) => near(c, SPAN).reduce((m, j) => Math.max(m, Math.acos(Math.max(-1, Math.min(1, dot(even[i], even[j]))))), 0));

// ---- the faces on a turn make bands; the rest make surfaces
const sides = new Map();
T.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`; if (!sides.has(key)) sides.set(key, []); sides.get(key).push(i); } });
const beside = T.map(() => []);
for (const f of sides.values()) if (f.length === 2) { beside[f[0]].push(f[1]); beside[f[1]].push(f[0]); }
function groups(inside) {
  const of = new Int32Array(T.length).fill(-1), list = [];
  for (let i = 0; i < T.length; i++) {
    if (of[i] >= 0 || !inside(i)) continue;
    const g = [i]; of[i] = list.length;
    for (let h = 0; h < g.length; h++) for (const j of beside[g[h]]) if (of[j] < 0 && inside(j)) { of[j] = list.length; g.push(j); }
    list.push(g);
  }
  return { of, list };
}
const extent = (g) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of g) centres[i].forEach((x, a) => { lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x); }); return len(sub(hi, lo)); };
const bands = groups((i) => turn[i] > EDGE), edge = new Uint8Array(T.length);
for (const g of bands.list) if (extent(g) >= LONG) for (const i of g) edge[i] = 1;
// (a band is carried on over what turns a little less, and widened by a triangle, so that it has no gaps to leak through)
for (let i = 0, q = [...T.keys()].filter((f) => edge[f]); i < q.length; i++) for (const j of beside[q[i]]) if (!edge[j] && turn[j] > 0.6 * EDGE) { edge[j] = 1; q.push(j); }
const wide = new Set(T.flatMap((t, i) => (edge[i] ? t : [])));
T.forEach((t, i) => { if (t.some((v) => wide.has(v))) edge[i] = 1; });
if (process.env.LOOK) { const g = groups((i) => !edge[i]); console.log("surfaces mm2", g.list.map((x) => Math.round(x.reduce((s, i) => s + len(areas[i]) / 2, 0))).filter((a) => a > 60).join(" "), "| band mm2", Math.round(T.reduce((s, t, i) => s + (edge[i] ? len(areas[i]) / 2 : 0), 0)), "| top z", Math.max(...P.map((p) => p[2])).toFixed(1), Math.min(...P.map((p) => p[2])).toFixed(1)); }
const surfaces = groups((i) => !edge[i]);
const big = surfaces.list.map((g) => g.reduce((s, i) => s + len(areas[i]) / 2, 0) > 60);
const vertsOf = surfaces.list.map(() => new Set()), inSurface = new Uint8Array(P.length);
T.forEach((t, i) => { const s = surfaces.of[i]; if (s >= 0 && big[s]) for (const v of t) { vertsOf[s].add(v); inSurface[v] = 1; } });
const original = P.map((p) => p.slice()), vn = P.map(() => [0, 0, 0]);
T.forEach((t, i) => { for (const v of t) vn[v] = add(vn[v], areas[i]); });
const sideNear = vertsOf.map((s) => { const ids = [...s], pts = ids.map((v) => original[v]), find = grid(pts, 3); return (p, r) => find(p, r).map((j) => ids[j]); });

// ---- one side's surface near a point: a gently curved sheet fitted to it, and how far a point is from it
function solve(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    if (Math.abs(A[c][c]) < 1e-9) return null;
    for (let r = c + 1; r < n; r++) { const k = A[r][c] / A[c][c]; for (let j = c; j < n; j++) A[r][j] -= k * A[c][j]; b[r] -= k * b[c]; }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let j = r + 1; j < n; j++) s -= A[r][j] * x[j]; x[r] = s / A[r][r]; }
  return x;
}
function fit(surface, at) {
  const ids = sideNear[surface](at, FIT);
  if (ids.length < 12) return null;
  const n = unit(ids.reduce((s, v) => add(s, unit(vn[v])), [0, 0, 0]));
  const u = unit(cross(n, Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), w = cross(n, u);
  const o = mul(ids.reduce((s, v) => add(s, original[v]), [0, 0, 0]), 1 / ids.length);
  const A = Array.from({ length: 6 }, () => new Array(6).fill(0)), b = new Array(6).fill(0);
  for (const v of ids) {
    const d = sub(original[v], o), x = dot(d, u), y = dot(d, w), z = dot(d, n), row = [1, x, y, x * x, x * y, y * y], k = (1 - (len(sub(original[v], at)) / FIT) ** 2) ** 2 + 1e-3;
    for (let i = 0; i < 6; i++) { b[i] += k * row[i] * z; for (let j = 0; j < 6; j++) A[i][j] += k * row[i] * row[j]; }
  }
  for (let i = 3; i < 6; i++) A[i][i] += 1; // (a little pull toward flat)
  const c = solve(A, b);
  if (!c) return null;
  return {
    n,
    at(p) {
      const d = sub(p, o), x = dot(d, u), y = dot(d, w), hx = c[1] + 2 * c[3] * x + c[4] * y, hy = c[2] + c[4] * x + 2 * c[5] * y;
      const g = unit(sub(sub(n, mul(u, hx)), mul(w, hy)));
      return { d: (dot(d, n) - (c[0] + c[1] * x + c[2] * y + c[3] * x * x + c[4] * x * y + c[5] * y * y)) / Math.sqrt(1 + hx * hx + hy * hy), g };
    },
  };
}
function nearestSurfaces(p) {
  for (let r = 3; r <= 12; r += 3) {
    const found = [];
    for (let s = 0; s < vertsOf.length; s++) if (big[s]) { const ids = sideNear[s](p, r); if (ids.length) found.push([Math.min(...ids.map((v) => len(sub(original[v], p)))), s]); }
    if (found.length >= 2) return found.sort((a, b) => a[0] - b[0]).slice(0, 2).map((f) => f[1]);
  }
  return null;
}

// ---- every corner in a band, or close beside one, goes onto the two sheets and stops where they cross
const inBand = new Uint8Array(P.length);
T.forEach((t, i) => { if (edge[i]) for (const v of t) inBand[v] = 1; });
const nearBand = grid(P.filter((_, v) => inBand[v]), 2);
const meets = new Map(); // vertex -> its two sheets
let moved = 0, skipped = 0;
for (let v = 0; v < P.length; v++) {
  const beyond = !inBand[v];
  if (beyond && !nearBand(original[v], 2).length) continue;
  const two = nearestSurfaces(original[v]);
  if (!two) { skipped++; continue; }
  const a = fit(two[0], original[v]), b = fit(two[1], original[v]);
  if (!a || !b || dot(a.n, b.n) > 0.87) { skipped++; continue; } // (less than 30 degrees between them: the line where they cross is not steady)
  // (an outward corner or an inward one: whether the mesh between them lies behind each sheet or in front of it)
  const sign = a.at(original[v]).d + b.at(original[v]).d <= 0 ? 1 : -1;
  let p = P[v];
  if (CRISP) {
    for (let k = 0; k < 8; k++) { const x = a.at(p), y = b.at(p), h = sign * x.d > sign * y.d ? x : y; p = sub(p, mul(h.g, h.d)); }
  } else if (beyond) { const x = a.at(p); p = sub(p, mul(x.g, x.d)); } else continue;
  if (len(sub(p, original[v])) > MOST) { skipped++; continue; }
  P[v] = p; moved++;
  meets.set(v, { a, b, sign });
}

// ---- the mesh is made to have sides along the line: a side of a triangle that reaches from one sheet to the other is cut where they cross
let cuts = 0;
if (CRISP) {
  const on = (m, p) => { const x = m.a.at(p), y = m.b.at(p); return m.sign * x.d > m.sign * y.d ? 0 : 1; };
  const crossing = (m, p) => {
    for (let k = 0; k < 12; k++) {
      const x = m.a.at(p), y = m.b.at(p), c = dot(x.g, y.g), det = 1 - c * c;
      if (det < 0.05) return null;
      const s = (x.d - c * y.d) / det, t = (y.d - c * x.d) / det;
      p = sub(p, add(mul(x.g, s), mul(y.g, t)));
    }
    return p;
  };
  const onLine = new Set();
  // (first, corners already close to the line go onto it)
  const lengths = new Array(P.length).fill(0), links = new Array(P.length).fill(0);
  for (const t of T) for (let k = 0; k < 3; k++) { lengths[t[k]] += len(sub(P[t[k]], P[t[(k + 1) % 3]])); links[t[k]]++; }
  for (const [v, m] of meets) { const q = crossing(m, P[v]); if (q && len(sub(q, P[v])) < 0.35 * (lengths[v] / links[v])) { P[v] = q; onLine.add(v); } }
  const todo = new Map();
  T.forEach((t) => { for (let k = 0; k < 3; k++) {
    const x = t[k], y = t[(k + 1) % 3], m = meets.get(x), other = meets.get(y);
    if (!m || !other || onLine.has(x) || onLine.has(y) || on(m, P[x]) === on(m, P[y])) continue;
    const key = x < y ? `${x},${y}` : `${y},${x}`;
    if (todo.has(key)) continue;
    const q = crossing(m, mul(add(P[x], P[y]), 0.5));
    if (q && len(sub(q, mul(add(P[x], P[y]), 0.5))) < 2) todo.set(key, q);
  } });
  const point = new Map();
  for (const [key, q] of todo) { const i = P.push(q) - 1; point.set(key, i); meets.set(i, meets.get(Number(key.split(",")[0]))); onLine.add(i); }
  cuts = point.size;
  const out = [];
  for (const t of T) {
    const q = [0, 1, 2].map((k) => { const x = t[k], y = t[(k + 1) % 3]; return point.get(x < y ? `${x},${y}` : `${y},${x}`); });
    const n = q.filter((x) => x !== undefined).length;
    if (!n) out.push(t);
    else if (n === 3) out.push([t[0], q[0], q[2]], [q[0], t[1], q[1]], [q[2], q[1], t[2]], [q[0], q[1], q[2]]);
    else {
      // (turned round so that the first side is cut, and with two cuts the second as well)
      const k = [0, 1, 2].find((i) => q[i] !== undefined && (n === 1 || q[(i + 1) % 3] !== undefined));
      const [a, b, c] = [0, 1, 2].map((i) => t[(k + i) % 3]), ab = q[k], bc = q[(k + 1) % 3];
      if (n === 1) out.push([a, ab, c], [ab, b, c]);
      else if (len(sub(P[a], P[bc])) < len(sub(P[ab], P[c]))) out.push([ab, b, bc], [a, ab, bc], [a, bc, c]);
      else out.push([ab, b, bc], [a, ab, c], [ab, bc, c]);
    }
  }
  T.length = 0; T.push(...out);
  tidy(on, crossing, onLine);
}

// ---- needles are taken out, the line is straightened along itself, and what is beside it is spread evenly on its own sheet
function tidy(on, crossing, onLine) {
  const around = () => { const of = new Map(); T.forEach((t, i) => { for (const v of t) { if (!of.has(v)) of.set(v, []); of.get(v).push(i); } }); return of; };
  const next = (of, v) => new Set((of.get(v) ?? []).flatMap((i) => T[i]).filter((u) => u !== v));
  // (a side much shorter than the rest, at or beside the line, is closed up where that leaves the mesh whole)
  for (let round = 0; round < 4; round++) {
    const of = around(), gone = new Set(), used = new Set();
    for (const a of meets.keys()) {
      if (used.has(a) || !of.has(a)) continue;
      for (const b of next(of, a)) {
        if (used.has(b) || len(sub(P[a], P[b])) > 0.55) continue;
        const na = next(of, a), nb = next(of, b), shared = [...na].filter((u) => nb.has(u));
        const both = of.get(a).filter((i) => T[i].includes(b));
        if (both.length !== 2 || shared.length !== 2) continue;
        const keep = onLine.has(b) && !onLine.has(a) ? b : a, drop = keep === a ? b : a;
        for (const i of both) gone.add(i);
        for (const i of of.get(drop)) if (!both.includes(i)) T[i] = T[i].map((v) => (v === drop ? keep : v));
        for (const u of [a, b, ...na, ...nb]) used.add(u);
        meets.delete(drop); onLine.delete(drop);
        break;
      }
    }
    const rest = T.filter((_, i) => !gone.has(i)); T.length = 0; T.push(...rest);
  }
  const of = around();
  for (let round = 0; round < 25; round++) {
    for (const v of onLine) {
      const along = [...next(of, v)].filter((u) => onLine.has(u));
      if (along.length < 2) continue;
      const q = crossing(meets.get(v), mul(along.reduce((s, u) => add(s, P[u]), [0, 0, 0]), 1 / along.length));
      if (q && len(sub(q, P[v])) < 1) P[v] = add(P[v], mul(sub(q, P[v]), 0.6));
    }
    if (round % 5) continue;
    for (const [v, m] of meets) {
      if (onLine.has(v) || !of.has(v)) continue;
      const ring = [...next(of, v)];
      let p = mul(ring.reduce((s, u) => add(s, P[u]), [0, 0, 0]), 1 / ring.length);
      const sheet = () => (on(m, P[v]) ? m.b : m.a);
      for (let k = 0; k < 3; k++) { const x = sheet().at(p); p = sub(p, mul(x.g, x.d)); }
      if (len(sub(p, P[v])) < 1.2) P[v] = p;
    }
  }
}

// ---- out, and what was found
const out = Buffer.alloc(84 + 50 * T.length); out.writeUInt32LE(T.length, 80);
T.forEach((t, i) => t.forEach((v, c) => P[v].forEach((x, o) => out.writeFloatLE(x, 84 + 50 * i + 12 + 12 * c + 4 * o))));
writeFileSync(outPath, out);
const uses = new Map();
for (const t of T) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`; uses.set(key, (uses.get(key) ?? 0) + 1); }
const volume = T.reduce((s, t) => s + dot(P[t[0]], cross(P[t[1]], P[t[2]])) / 6, 0);
console.log(`edges ${bands.list.filter((g) => extent(g) >= LONG).map((g) => Math.round(extent(g)) + " mm").join(", ") || "none"} | surfaces ${big.filter(Boolean).length} | corners moved ${moved}, left ${skipped}, cuts ${cuts} | open sides ${[...uses.values()].filter((n) => n !== 2).length} | volume ${Math.round(volume)} mm3`);
