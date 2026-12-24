// Size sweeps with NO restriction on topology. node sweep.mjs [base|fixed] [variants per model and mode] [seed]
// Judge: each base edge is written down below as a curve in the PARAMETERS (which two surfaces, between which two ends).
// A result edge is "the same place" if it lies on that curve. No ids, faces or names are read by the judge.
import { samples } from "./oracle.mjs";
import { box, cyl } from "../../harness.mjs";
const which = process.argv[2] ?? "fixed", N = +(process.argv[3] ?? 150), SEED = +(process.argv[4] ?? 1);
const E = await import(which === "fixed" ? "./engine-fixed.mjs" : "../../engine.mjs");
E.options.oriented = true;
if (process.env.LOOSE) E.options.oneEndForeign = true;
let seed = SEED;
const rnd = (a, b) => { seed = (seed * 48271) % 2147483647; return +(a + ((b - a) * seed) / 2147483647).toFixed(2); };

// ---------------------------------------------------------------- the judge
const STEPS = 400, TOL = 0.005;
const curve = (f, a, b) => (b - a > 0.01 ? Array.from({ length: STEPS + 1 }, (_, i) => f(a + ((b - a) * i) / STEPS)) : []);
/** straight edge along axis k from lo to hi, clipped to the box; `at` gives the other two coordinates */
function line(B, k, at, lo, hi) {
  const p = [0, 1, 2].map((j) => (j === k ? 0 : at[j]));
  if (p.some((v, j) => j !== k && (v < -1e-9 || v > B[j] + 1e-9))) return [];
  return curve((t) => p.map((v, j) => (j === k ? t : v)), Math.max(lo, 0), Math.min(hi, B[k]));
}
/** a closed or partial circle/curve, keeping only the longest runs inside the box */
function clipped(B, pts) {
  const out = []; let run = [];
  for (const p of pts) { if (p.every((v, j) => v >= -1e-9 && v <= B[j] + 1e-9)) run.push(p); else if (run.length) { out.push(run); run = []; } }
  if (run.length) out.push(run);
  return Object.assign(out.filter((r) => r.length > 2), { full: [pts] }); // the unclipped curve catches arcs too short to sample
}
function segDist(p, a, b) {
  const ab = [0, 1, 2].map((k) => b[k] - a[k]), ap = [0, 1, 2].map((k) => p[k] - a[k]), L = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t = L ? Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L)) : 0;
  return Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]);
}
const boxOf = (l) => (l.box ??= [0, 1, 2].map((k) => [Math.min(...l.map((q) => q[k])) - TOL, Math.max(...l.map((q) => q[k])) + TOL]));
const on = (p, lines) => lines.some((l) => boxOf(l).every(([a, b], k) => p[k] >= a && p[k] <= b) && l.some((q, i) => i && segDist(p, l[i - 1], q) < TOL));
const interior = (lines) => lines.flatMap((l) => l.slice(1, -1).filter((_, i) => i % 8 === 0));
function truth(expected /* per base edge: polylines */, now) {
  const Ns = now.map((c) => samples(c.es, STEPS));
  return expected.map((o) => {
    const oi = interior(o), over = [], same = [];
    Ns.forEach((n, j) => {
      const a = oi.filter((p) => on(p, n)).length, ni = interior(n), b = ni.filter((p) => on(p, o.full ?? o)).length;
      const len = o.reduce((t, l) => t + l.reduce((u, q, i) => (i ? u + Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1], q[2] - l[i - 1][2]) : 0), 0), 0);
      // the shared length must also exceed a few tolerances, or a crossing edge at the end of a sliver would count
      if ((a <= Math.max(3, 0.1 * oi.length) || (a * len) / oi.length <= 4 * TOL) && (!ni.length || b < 0.9 * ni.length)) return; // a result edge counts if it covers part of the curve or lies on it
      over.push(j);
      if (a === oi.length && b === ni.length) same.push(j);
    });
    return { same: same.length === 1 && over.length === 1 ? same[0] : null, over };
  });
}

// ---------------------------------------------------------------- models: parameters -> document and expected curves
const boxEdges = (p, frontTop, backTop, leftZ = p.H, rightZ = p.H, leftTop = true, rightTop = true) => {
  const B = [p.W, p.D, p.H], out = [];
  const L = (k, at, lo, hi) => out.push([line(B, k, at, lo, hi)].filter((l) => l.length));
  for (const [lo, hi] of frontTop) L(0, [0, 0, p.H], lo, hi);
  for (const [lo, hi] of backTop) L(0, [0, p.D, p.H], lo, hi);
  L(0, [0, 0, 0], 0, p.W); L(0, [0, p.D, 0], 0, p.W);
  L(1, [0, 0, 0], 0, p.D); L(1, [p.W, 0, 0], 0, p.D);
  if (leftTop) L(1, [0, 0, p.H], 0, p.D); else out.push(null);
  if (rightTop) L(1, [p.W, 0, p.H], 0, p.D); else out.push(null);
  for (const y of [0, p.D]) { L(2, [0, y, 0], 0, leftZ); L(2, [p.W, y, 0], 0, rightZ); }
  return out;
};
const one = (l) => (l.length ? [l] : []);
const notched = {
  name: "two notches",
  p: { W: 40, D: 20, H: 10, a: 8, aw: 4, b: 24, bw: 5, nd1: 5, nh1: 3, nd2: 5, nh2: 3 },
  ranges: { W: [30, 60], D: [12, 30], H: [7, 16], a: [-4, 44], aw: [1, 22], b: [-4, 44], bw: [1, 22], nd1: [2, 9], nh1: [1, 5], nd2: [2, 9], nh2: [1, 5] },
  doc: (p) => [box("s1", 0, 0, p.W, p.D, 0, p.H), box("s2", p.a, -1, p.a + p.aw, p.nd1, p.H - p.nh1, p.nh1 + 1, "cut"), box("s3", p.b, -1, p.b + p.bw, p.nd2, p.H - p.nh2, p.nh2 + 1, "cut")],
  spec: (p) => {
    const B = [p.W, p.D, p.H], mid = (x, y) => [[0, x], [y, p.W]];
    const out = boxEdges(p, [[0, p.a], [p.a + p.aw, p.b], [p.b + p.bw, p.W]], [[0, p.W]]);
    const L = (k, at, lo, hi) => out.push(one(line(B, k, at, lo, hi)));
    for (const [x0, w, nd, nh] of [[p.a, p.aw, p.nd1, p.nh1], [p.b, p.bw, p.nd2, p.nh2]]) {
      const x1 = x0 + w, z = p.H - nh;
      for (const x of [x0, x1]) { L(2, [x, 0, 0], z, p.H); L(1, [x, 0, p.H], 0, nd); L(1, [x, 0, z], 0, nd); L(2, [x, nd, 0], z, p.H); }
      L(0, [0, 0, z], x0, x1); L(0, [0, nd, p.H], x0, x1); L(0, [0, nd, z], x0, x1);
    }
    return out;
  },
};
const groove = (name, cx0, ranges) => ({
  name, p: { W: 40, D: 20, H: 10, cx: cx0, r: 4 }, ranges: { W: [30, 60], D: [10, 40], H: [8, 18], cx: [-5, 45], r: [1, 7], ...ranges },
  doc: (p) => [box("s1", 0, 0, p.W, p.D, 0, p.H), cyl("s2", [p.cx, p.H], p.r, -1, p.D + 2, "cut", "s1", "XZ")],
  spec: (p) => {
    const B = [p.W, p.D, p.H], cutL = Math.abs(p.cx) < p.r, cutR = Math.abs(p.W - p.cx) < p.r;
    const zAt = (x) => p.H - Math.sqrt(p.r ** 2 - (x - p.cx) ** 2);
    const top = [[0, p.cx - p.r], [p.cx + p.r, p.W]];
    const out = boxEdges(p, top, top, cutL ? zAt(0) : p.H, cutR ? zAt(p.W) : p.H, true, true);
    if (cutL) out[out.findIndex((_, i) => i === 8)] = []; if (cutR) out[9] = [];
    for (const x of [p.cx - p.r, p.cx + p.r]) out.push(x > 0 && x < p.W ? one(line(B, 1, [x, 0, p.H], 0, p.D)) : []);
    for (const y of [0, p.D]) out.push(clipped(B, curve((t) => [p.cx + p.r * Math.cos(t), y, p.H + p.r * Math.sin(t)], Math.PI, 2 * Math.PI)));
    out.push(cutL ? one(line(B, 1, [0, 0, zAt(0)], 0, p.D)) : []);
    out.push(cutR ? one(line(B, 1, [p.W, 0, zAt(p.W)], 0, p.D)) : []);
    return out;
  },
});
const slotted = {
  name: "slot + through hole",
  p: { W: 40, D: 30, H: 10, sx: 10, sw: 6, sd: 4, hx: 28, hy: 15, hr: 4 },
  ranges: { W: [34, 60], D: [26, 45], H: [7, 16], sx: [-4, 42], sw: [1, 22], sd: [1.5, 5], hx: [2, 38], hy: [4, 22], hr: [1.5, 12] },
  doc: (p) => [box("s1", 0, 0, p.W, p.D, 0, p.H), box("s2", p.sx, -1, p.sx + p.sw, p.D + 1, p.H - p.sd, p.sd + 1, "cut"), cyl("s3", [p.hx, p.hy], p.hr, -1, p.H + 2, "cut")],
  spec: (p) => {
    const B = [p.W, p.D, p.H], x0 = p.sx, x1 = p.sx + p.sw, z = p.H - p.sd;
    const top = [[0, x0], [x1, p.W]];
    const out = boxEdges(p, top, top);
    const L = (k, at, lo, hi) => out.push(one(line(B, k, at, lo, hi)));
    for (const x of [x0, x1]) { L(1, [x, 0, p.H], 0, p.D); L(1, [x, 0, z], 0, p.D); for (const y of [0, p.D]) L(2, [x, y, 0], z, p.H); }
    for (const y of [0, p.D]) L(0, [0, y, z], x0, x1);
    for (const h of [0, p.H]) out.push(clipped(B, curve((t) => [p.hx + p.hr * Math.cos(t), p.hy + p.hr * Math.sin(t), h], 0, 2 * Math.PI)));
    return out;
  },
};
const bar = {
  name: "cross-drilled round bar",
  p: { L: 40, R: 8, x: 20, r: 3 }, ranges: { L: [30, 60], R: [8, 12], x: [-2, 50], r: [1, 7] },
  doc: (p) => [{ id: "s1", op: "extrude", plane: "YZ", sketch: [{ id: "c", c: [0, 0], r: p.R }], at: 0, h: p.L }, cyl("s2", [p.x, 0], p.r, -p.R - 1, 2 * p.R + 2, "cut")],
  spec: (p) => {
    const inL = (pts) => { const out = []; let run = []; for (const q of pts) { if (q[0] >= -1e-9 && q[0] <= p.L + 1e-9) run.push(q); else if (run.length) { out.push(run); run = []; } } if (run.length) out.push(run); return Object.assign(out.filter((r) => r.length > 2), { full: [pts] }); };
    return [
      ...[0, p.L].map((x) => [curve((t) => [x, p.R * Math.cos(t), p.R * Math.sin(t)], 0, 2 * Math.PI)]),
      ...[1, -1].map((s) => inL(curve((t) => [p.x + p.r * Math.cos(t), p.r * Math.sin(t), s * Math.sqrt(p.R ** 2 - (p.r * Math.sin(t)) ** 2)], 0, 2 * Math.PI))),
    ];
  },
};
const MODELS = [notched, groove("groove in the middle", 20), groove("groove with one lip, x=0 end", 2), groove("groove with one lip, x=W end", 38), slotted, bar];

// ---------------------------------------------------------------- run
const logical = (m) => Object.entries(m.bodies).flatMap(([bid, body]) => E.logicalEdges(body).map((le) => ({ bid, body, ...le })));
const total = {}, fails = [];
const bump = (k, m) => { total[m] ??= {}; total[m][k] = (total[m][k] ?? 0) + 1; };
for (const M of MODELS) {
  const base = E.build(M.doc(M.p)), old = logical(base);
  // the written-down curves must match the base model one to one, or the judge itself is wrong
  const spec0 = M.spec(M.p).map((s, i) => ({ s: s ?? [], i }));
  const T0 = truth(spec0.map((x) => x.s), old);
  const slot = old.map((_, j) => { const m = spec0.filter((x) => T0[x.i].same === j); if (m.length !== 1) throw new Error(`${M.name}: base edge ${j} matches ${m.length} curves`); return m[0].i; });
  const refs = old.map((c) => JSON.parse(JSON.stringify(E.pickEdge(base, c.bid, c))));
  const keys = Object.keys(M.ranges);
  for (const mode of ["one size changed", "all sizes random"]) {
    for (let v = 0; v < N; v++) {
      const q = { ...M.p };
      if (mode === "one size changed") { const k = keys[Math.floor(rnd(0, keys.length - 0.001))]; q[k] = rnd(...M.ranges[k]); }
      else for (const k of keys) q[k] = rnd(...M.ranges[k]);
      const m = E.build(M.doc(q));
      if (Object.keys(m.errors).length) { bump("(variant: build stopped, not judged)", mode); continue; }
      const now = logical(m);
      bump(now.length === old.length ? "(variant: same edge count)" : "(variant: edge count changed)", mode);
      const all = M.spec(q), T = truth(slot.map((i) => all[i] ?? []), now);
      refs.forEach((ref, i) => {
        const r = E.resolveEdge(m, ref);
        const hits = r.status === "one" || r.status === "many" ? r.hits.map((h) => now.findIndex((c) => c.bid === h.bid && c.es[0].IsSame(h.es[0]))) : [];
        const t = T[i];
        let k;
        if (t.same !== null) k = hits.length === 1 && hits[0] === t.same ? "right" : hits.length ? "SILENT WRONG" : r.status === "gone" ? "false gone" : "ambiguous (edge exists)";
        else if (!t.over.length) k = hits.length ? "SILENT WRONG" : r.status === "gone" ? "right: gone" : "ambiguous (edge removed)";
        else k = !hits.length ? (r.status === "gone" ? "edge cut/extended: gone" : "edge cut/extended: ambiguous")
          : hits.some((h) => !t.over.includes(h)) ? "SILENT WRONG" : hits.length === t.over.length ? "edge cut/extended: all its pieces" : "edge cut/extended: only some of its pieces, silently";
        bump(k, mode);
        if (r.why) bump(`${mode} | ${r.why} -> ${k}`, "by branch of the fixed rule");
        if (/SILENT|some of its/.test(k)) fails.push({ model: M.name, mode, k, q, i, edge: `${ref.a}|${ref.b} from=${ref.from} to=${ref.to}`, status: r.status, hits, over: t.over });
      });
    }
  }
}
console.log(JSON.stringify(total, null, 1));
const g = new Map();
for (const f of fails) { const key = `${f.model} | ${f.k} | ${f.edge}`; (g.get(key) ?? g.set(key, []).get(key)).push(f); }
console.log(`${fails.length} silent/partial cases in ${g.size} groups`);
for (const [k, l] of [...g].sort((a, b) => b[1].length - a[1].length)) console.log(`${l.length} x ${k}\n     ${JSON.stringify({ q: l[0].q, status: l[0].status, hits: l[0].hits, over: l[0].over })}`);
