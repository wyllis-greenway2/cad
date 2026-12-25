// Tracing a flat part in a photo into straight lines, arcs and circles (`dec_scan_part`). Pure: pixels in, shapes in
// millimetres out. Taken from `prototypes/photo-outline` (camera tilt and the picked-piece tools were left out).
// The edge found is never altered: what the cleanup changes is laid over a copy of it (`build`, `snap`).

const hyp = Math.hypot;

function blur(data, w, h) { // RGBA to 3 planes, 1-2-1 both ways, twice
  const planes = [0, 1, 2].map((c) => { const p = new Float32Array(w * h); for (let i = 0; i < w * h; i++) p[i] = data[i * 4 + c]; return p; });
  const tmp = new Float32Array(w * h);
  for (const p of planes) for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; tmp[i] = (p[x ? i - 1 : i] + 2 * p[i] + p[x < w - 1 ? i + 1 : i]) / 4; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; p[i] = (tmp[y ? i - w : i] + 2 * tmp[i] + tmp[y < h - 1 ? i + w : i]) / 4; }
  }
  return planes;
}

const inPoly = (pt, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < a[0] + (pt[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
};

const median = (v) => { v.sort((a, b) => a - b); return v[v.length >> 1]; };

/** Colour distance from the background, minus a threshold: positive on the part. */
function field(planes, w, h, factor) {
  const inside = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) inside[y * w + x] = 1;
  const samples = [[], [], []];
  const take = (x, y) => { const i = Math.round(y) * w + Math.round(x); if (i >= 0 && i < w * h) for (let c = 0; c < 3; c++) samples[c].push(planes[c][i]); };
  for (let x = 1; x < w - 1; x += 3) { take(x, 2); take(x, h - 3); }
  for (let y = 1; y < h - 1; y += 3) { take(2, y); take(w - 3, y); }
  const bg = samples.map(median);
  const dist = new Float32Array(w * h), hist = new Float64Array(442);
  for (let i = 0; i < w * h; i++) if (inside[i]) { dist[i] = hyp(planes[0][i] - bg[0], planes[1][i] - bg[1], planes[2][i] - bg[2]); hist[dist[i] | 0]++; }
  let total = 0, sum = 0; for (let i = 0; i < 442; i++) { total += hist[i]; sum += i * hist[i]; }
  let n0 = 0, s0 = 0, best = 0, lo = 40, hi = 40; // Otsu; the middle of a flat best stretch
  for (let t = 0; t < 441; t++) {
    n0 += hist[t]; s0 += t * hist[t];
    if (!n0 || n0 === total) continue;
    const d = s0 / n0 - (sum - s0) / (total - n0), v = n0 * (total - n0) * d * d;
    if (v > best * (1 + 1e-9)) { best = v; lo = hi = t + 1; } else if (v >= best * (1 - 1e-9)) hi = t + 1;
  }
  const thr = Math.max(8, (lo + hi) / 2 * factor);
  const f = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) f[i] = inside[i] ? dist[i] - thr : -thr;
  return f;
}

/** Marching squares: every crossing lies on one grid edge shared by two cells, so every loop closes. */
function contours(f, w, h) {
  const pts = new Map(), next = new Map();
  const cross = (i, j) => { // grid edge between pixels i < j
    const key = i * 2 + (j - i === 1 ? 0 : 1);
    if (!pts.has(key)) { const t = f[i] / (f[i] - f[j]); pts.set(key, j - i === 1 ? [i % w + t, (i / w) | 0] : [i % w, ((i / w) | 0) + t]); }
    return key;
  };
  const link = (a, b) => { (next.get(a) || next.set(a, []).get(a)).push(b); (next.get(b) || next.set(b, []).get(b)).push(a); };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const a = y * w + x, b = a + 1, c = a + w + 1, d = a + w;
    const A = f[a] > 0, B = f[b] > 0, C = f[c] > 0, D = f[d] > 0;
    const e = [];
    if (A !== B) e.push(cross(a, b));
    if (B !== C) e.push(cross(b, c));
    if (C !== D) e.push(cross(d, c));
    if (D !== A) e.push(cross(a, d));
    if (e.length === 2) link(e[0], e[1]);
    else if (e.length === 4) { // saddle: e = top, right, bottom, left
      const mid = (f[a] + f[b] + f[c] + f[d]) / 4 > 0;
      if (mid === A) { link(e[0], e[1]); link(e[2], e[3]); } else { link(e[0], e[3]); link(e[1], e[2]); }
    }
  }
  const loops = [], seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    for (let k = start; k !== undefined && !seen.has(k); k = next.get(k).find((n) => !seen.has(n))) { seen.add(k); loop.push(pts.get(k)); }
    if (loop.length > 8) loops.push(loop);
  }
  return loops;
}

const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };

/** The part's outline and its holes: the loop round `click`, or the largest. */
function pickPart(loops, minArea, click) {
  const big = loops.map((p) => ({ p, a: Math.abs(area(p)) })).filter((l) => l.a >= minArea);
  for (const l of big) l.parents = big.filter((o) => o !== l && o.a > l.a && inPoly(l.p[0], o.p));
  const solids = big.filter((l) => l.parents.length % 2 === 0);
  let outer = click && solids.filter((l) => inPoly(click, l.p)).sort((a, b) => a.a - b.a)[0];
  if (!outer) outer = solids.sort((a, b) => b.a - a.a)[0];
  if (!outer) return null;
  return [outer.p, ...big.filter((l) => l.parents.length === outer.parents.length + 1 && l.parents.includes(outer)).map((l) => l.p)];
}

function resample(loop, step) {
  const len = [0];
  for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; len.push(len[i] + hyp(b[0] - a[0], b[1] - a[1])); }
  const total = len[loop.length], n = Math.max(24, Math.min(1500, Math.round(total / step)));
  const out = [];
  for (let k = 0, i = 0; k < n; k++) {
    const s = k * total / n; while (len[i + 1] < s) i++;
    const a = loop[i], b = loop[(i + 1) % loop.length], t = (s - len[i]) / (len[i + 1] - len[i] || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

function fitLine(p, i, j) { // p[i..j], indices wrap
  const n = p.length, m = j - i + 1;
  let mx = 0, my = 0; for (let k = i; k <= j; k++) { mx += p[k % n][0]; my += p[k % n][1]; } mx /= m; my /= m;
  let xx = 0, xy = 0, yy = 0; for (let k = i; k <= j; k++) { const x = p[k % n][0] - mx, y = p[k % n][1] - my; xx += x * x; xy += x * y; yy += y * y; }
  const a = Math.atan2(2 * xy, xx - yy) / 2, dir = [Math.cos(a), Math.sin(a)];
  let max = 0, se = 0; for (let k = i; k <= j; k++) { const e = Math.abs((p[k % n][0] - mx) * dir[1] - (p[k % n][1] - my) * dir[0]); max = Math.max(max, e); se += e * e; }
  return { k: "line", at: [mx, my], dir, max, mse: se / m };
}

function fitCircle(p, i, j) {
  const n = p.length, m = j - i + 1;
  let mx = 0, my = 0; for (let k = i; k <= j; k++) { mx += p[k % n][0]; my += p[k % n][1]; } mx /= m; my /= m;
  let uu = 0, uv = 0, vv = 0, uz = 0, vz = 0;
  for (let k = i; k <= j; k++) { const u = p[k % n][0] - mx, v = p[k % n][1] - my, z = u * u + v * v; uu += u * u; uv += u * v; vv += v * v; uz += u * z; vz += v * z; }
  const det = uu * vv - uv * uv;
  if (Math.abs(det) < 1e-12) return null;
  const a = (uz * vv - vz * uv) / det / 2, b = (vz * uu - uz * uv) / det / 2;
  const c = [mx + a, my + b], r = Math.sqrt(a * a + b * b + (uu + vv) / m);
  let max = 0, se = 0, sweep = 0, prev;
  for (let k = i; k <= j; k++) {
    const q = p[k % n], e = Math.abs(hyp(q[0] - c[0], q[1] - c[1]) - r), ang = Math.atan2(q[1] - c[1], q[0] - c[0]);
    max = Math.max(max, e); se += e * e;
    if (prev !== undefined) sweep += Math.atan2(Math.sin(ang - prev), Math.cos(ang - prev));
    prev = ang;
  }
  return { k: "arc", c, r, sweep, max, mse: se / m };
}

/** A closed loop as the fewest lines and arcs that stay within `tol` (dynamic programming over break points), then each break slid to where the two fits are best. */
function segment(p, tol, from0) {
  const n = p.length, w = Math.max(3, Math.min(8, n >> 4));
  let start = from0 ?? 0, sharp = -1;
  for (let i = 0; from0 === undefined && i < n; i++) {
    const a = p[(i - w + n) % n], b = p[i], c = p[(i + w) % n];
    const turn = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
    if (turn > sharp) { sharp = turn; start = i; }
  }
  const q = p.map((_, i) => p[(start + i) % n]);
  const K = Math.min(240, n), at = Array.from({ length: K + 1 }, (_, i) => Math.round(i * n / K));
  const cost = new Array(K + 1).fill(Infinity), from = new Array(K + 1); cost[0] = 0;
  for (let j = 1; j <= K; j++) for (let i = 0; i < j; i++) {
    if (!(cost[i] + 1 < cost[j])) continue;
    const line = fitLine(q, at[i], at[j]);
    let fit = line, c = line.max <= tol ? 1 + 0.5 * line.mse / tol ** 2 : Infinity;
    const arc = at[j] - at[i] >= 8 ? fitCircle(q, at[i], at[j]) : null;
    if (arc && arc.max <= tol && Math.abs(arc.sweep) > 0.25 && Math.abs(arc.sweep) < 5.8) {
      const ac = 1.4 + 0.5 * arc.mse / tol ** 2;
      if (ac < c) { fit = arc; c = ac; }
    }
    if (c === Infinity && i === j - 1) { fit = line; c = 20; } // always a way through
    if (cost[i] + c < cost[j]) { cost[j] = cost[i] + c; from[j] = { i, fit }; }
  }
  const cuts = [], kinds = []; // cuts[k] is the index in p where piece k starts
  for (let j = K; j > 0; j = from[j].i) { cuts.unshift((start + at[from[j].i]) % n); kinds.unshift(from[j].fit.k); }
  // Once more from a real break, so no piece is split just because the first pass had to start somewhere.
  if (from0 === undefined && cuts.length > 1) return segment(p, tol, cuts[cuts.length >> 1]);
  const m = cuts.length;
  const fitOf = (k, a, b) => (kinds[k] === "line" ? fitLine : fitCircle)(p, a, b <= a ? b + n : b);
  const sse = (k, a, b) => { const len = (b - a + n) % n || n, f = fitOf(k, a, b); return f ? f.mse * (len + 1) : Infinity; };
  const reach = Math.ceil(2 * n / K) + 12;
  for (let pass = 0; pass < 3 && m > 1; pass++) for (let k = 0; k < m; k++) {
    const prev = (k - 1 + m) % m, lo = cuts[prev], hi = cuts[(k + 1) % m];
    let best = cuts[k], least = Infinity;
    for (let d = -reach; d <= reach; d++) {
      const c = (cuts[k] + d + n) % n, before = (c - lo + n) % n, whole = (hi - lo + n) % n || n;
      if (before < 4 || before > whole - 4) continue;
      const e = sse(prev, lo, c) + sse(k, c, hi);
      if (e < least) { least = e; best = c; }
    }
    cuts[k] = best;
  }
  for (let k = 0; k < cuts.length && cuts.length > 2;) { // neighbouring arcs on one circle are one arc
    const next = (k + 1) % cuts.length, end = cuts[(k + 2) % cuts.length];
    const both = kinds[k] === "arc" && kinds[next] === "arc" && fitCircle(p, cuts[k], end <= cuts[k] ? end + n : end);
    if (both && both.max <= 1.6 * tol && Math.abs(both.sweep) < 5.8) { cuts.splice(next, 1); kinds.splice(next, 1); k = 0; } else k++;
  }
  const count = cuts.length;
  const prims = cuts.map((c, k) => {
    const next = cuts[(k + 1) % count], len = (next - c + n) % n || n;
    const pr = fitOf(k, c, next);
    pr.pts = Array.from({ length: len + 1 }, (_, i) => p[(c + i) % n]); // the traced points it stands for
    if (pr.k === "line") { // pointing the way the loop runs
      const a = pr.pts[0], b = pr.pts[len];
      if ((b[0] - a[0]) * pr.dir[0] + (b[1] - a[1]) * pr.dir[1] < 0) pr.dir = [-pr.dir[0], -pr.dir[1]];
    }
    return pr;
  });
  return { prims, breaks: cuts.map((c) => p[c]) }; // breaks[k] is where prims[k] starts
}

const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** Where two neighbouring pieces meet, near the break found in the data. */
function join(a, b, near, tol) {
  let found = [];
  if (a.k === "line" && b.k === "line") {
    const d = a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0];
    if (Math.abs(d) > 0.05) { const t = ((b.at[0] - a.at[0]) * b.dir[1] - (b.at[1] - a.at[1]) * b.dir[0]) / d; found = [[a.at[0] + t * a.dir[0], a.at[1] + t * a.dir[1]]]; }
  } else if (a.k !== b.k) {
    const l = a.k === "line" ? a : b, c = a.k === "line" ? b : a;
    const t = (c.c[0] - l.at[0]) * l.dir[0] + (c.c[1] - l.at[1]) * l.dir[1], foot = [l.at[0] + t * l.dir[0], l.at[1] + t * l.dir[1]];
    const h2 = c.r ** 2 - hyp(c.c[0] - foot[0], c.c[1] - foot[1]) ** 2, h = Math.sqrt(Math.max(0, h2));
    const touching = Math.abs(hyp(c.c[0] - foot[0], c.c[1] - foot[1]) - c.r) < tol; // a fillet: one point, not two that straddle it
    if (touching && c.set) return foot; // a join that was asked to be smooth, wherever it falls
    found = touching || h2 <= 0 ? [foot] : [[foot[0] + h * l.dir[0], foot[1] + h * l.dir[1]], [foot[0] - h * l.dir[0], foot[1] - h * l.dir[1]]];
  }
  const off = (v) => hyp(v[0] - near[0], v[1] - near[1]);
  found.sort((u, v) => off(u) - off(v));
  if (found.length && off(found[0]) <= 4 * tol) return found[0];
  const l = a.k === "line" ? a : b.k === "line" ? b : null; // stay on a line so it stays square
  if (!l) return near;
  const t = (near[0] - l.at[0]) * l.dir[0] + (near[1] - l.at[1]) * l.dir[1];
  return [l.at[0] + t * l.dir[0], l.at[1] + t * l.dir[1]];
}

const TURN = 2 * Math.PI;
const deep = (v) => Array.isArray(v) ? v.map(deep) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "pts" ? x : deep(x)])) : v;
const normal = (dir) => [-dir[1], dir[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const offSquare = (dir) => { const t = Math.atan2(dir[1], dir[0]); return Math.round(t / (Math.PI / 2)) * (Math.PI / 2) - t; };
const isRound = (pr) => pr && pr.k !== "line";

/** Loops in millimetres to what was measured: lines, arcs and circles with their traced points, nothing made to agree. */
function measure(loops, tol) {
  const shapes = loops.map((loop) => {
    const p = resample(loop, tol * 0.75);
    const whole = fitCircle(p, 0, p.length - 1);
    if (whole && whole.max <= 1.5 * tol && Math.abs(whole.sweep) > 5.8) return { circle: { ...whole, k: "circle", sweep: TURN, pts: p } };
    return segment(p, tol);
  });
  // Turn the whole drawing so its long sides lie level: a rigid turn, no shape changes.
  let sn = 0, cs = 0;
  for (const f of shapes) if (!f.circle) for (const pr of f.prims) if (pr.k === "line") {
    const a = pr.pts[0], b = pr.pts[pr.pts.length - 1], len = hyp(b[0] - a[0], b[1] - a[1]) ** 2, t = Math.atan2(pr.dir[1], pr.dir[0]);
    sn += len * Math.sin(4 * t); cs += len * Math.cos(4 * t);
  }
  return { shapes, angle: Math.atan2(sn, cs) / 4 };
}

/** Turn every point by -angle and scale by k. */
function place(shapes, angle, k) {
  const at = (v) => { const [x, y] = rot(v, -angle); return [x * k, y * k]; };
  const one = (pr) => {
    pr.pts = pr.pts.map(at);
    if (pr.k === "line") { pr.at = at(pr.at); pr.dir = rot(pr.dir, -angle); } else { pr.c = at(pr.c); pr.r *= k; }
  };
  for (const f of shapes) if (f.circle) one(f.circle); else { f.prims.forEach(one); f.breaks = f.breaks.map(at); }
}

const byId = (shapes) => new Map(shapes.flatMap((f, l) => (f.circle ? [f.circle] : f.prims).map((pr, k) => [`${l}:${k}`, pr])));

/** The centre of radius `r` touching two lines, on the given side of each; null when they are parallel. */
function between(a, sa, b, sb, r) {
  const na = normal(a.dir), nb = normal(b.dir), det = na[0] * nb[1] - na[1] * nb[0];
  if (Math.abs(det) < 0.2) return null;
  const u = dot(na, a.at) + sa * r, v = dot(nb, b.at) + sb * r;
  return [(u * nb[1] - v * na[1]) / det, (na[0] * v - nb[0] * u) / det];
}

const ORDER = ["straight", "square", "circle", "equal", "concentric", "place", "tangent"];
/** The changes the person asked for, laid over a copy of what was measured. */
function apply(shapes, ops) {
  const S = deep(shapes), at = byId(S), all = ops.flatMap((op) => op.parts || [op]); // one change may have parts: a corner is a size and two smooth joins
  for (const type of ORDER) all.forEach((op) => {
    if (op.type !== type) return;
    const picked = (op.ids || []).map((id) => at.get(id)).filter(Boolean), round = picked.filter(isRound);
    if (type === "straight") for (const pr of picked) {
      if (pr.k === "arc") Object.assign(pr, fitLine(pr.pts, 0, pr.pts.length - 1), { along: pr.pts });
      const a = pr.pts[0], b = pr.pts[pr.pts.length - 1];
      if (pr.along && (b[0] - a[0]) * pr.dir[0] + (b[1] - a[1]) * pr.dir[1] < 0) pr.dir = [-pr.dir[0], -pr.dir[1]];
    }
    if (type === "place") for (const [id, to] of Object.entries(op.to)) {
      const pr = at.get(id);
      if (pr && isRound(pr)) { pr.c = [to.x ?? pr.c[0], to.y ?? pr.c[1]]; pr.set = true; }
    }
    if (type === "square") for (const pr of picked) {
      if (pr.k !== "line") continue;
      const t = Math.atan2(pr.dir[1], pr.dir[0]) + offSquare(pr.dir);
      pr.dir = [Math.round(Math.cos(t)), Math.round(Math.sin(t))];
    }
    if (type === "circle" && round.length > 1) {
      const pts = round.flatMap((pr) => pr.pts), fit = fitCircle(pts, 0, pts.length - 1);
      if (fit) for (const pr of round) { pr.c = [...fit.c]; pr.r = fit.r; pr.set = true; }
    }
    if (type === "equal" && round.length) {
      const weight = round.map((pr) => Math.abs(pr.sweep)), r = round.reduce((t, pr, k) => t + pr.r * weight[k], 0) / weight.reduce((t, v) => t + v, 0);
      for (const pr of round) { pr.r = r; pr.set = true; }
      // a short straight cut picked along with round corners becomes a corner like them
      for (const id of op.ids) {
        const pr = at.get(id);
        if (!pr || pr.k !== "line") continue;
        const [l, k] = id.split(":").map(Number), list = S[l].prims, a = list[(k - 1 + list.length) % list.length], b = list[(k + 1) % list.length];
        if (a.k !== "line" || b.k !== "line") continue;
        const turn = Math.atan2(a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0], dot(a.dir, b.dir));
        const c = between(a, Math.sign(turn), b, Math.sign(turn), r);
        if (c) Object.assign(pr, { k: "arc", c, r, sweep: turn, set: true });
      }
    }
    if (type === "concentric" && round.length > 1) {
      const c = [0, 1].map((i) => round.reduce((t, pr) => t + pr.c[i], 0) / round.length);
      for (const pr of round) { pr.c = [...c]; pr.set = true; }
    }
    if (type === "tangent") {
      const lines = new Map();
      for (const [ia, ib] of op.pairs) {
        const a = at.get(ia), b = at.get(ib);
        if (!a || !b) continue;
        if (a.k === "arc" && b.k === "line") (lines.get(a) || lines.set(a, []).get(a)).push(b);
        else if (b.k === "arc" && a.k === "line") (lines.get(b) || lines.set(b, []).get(b)).push(a);
        else if (a.k === "arc" && b.k === "arc") {
          const d = hyp(b.c[0] - a.c[0], b.c[1] - a.c[1]), sum = a.r + b.r, diff = Math.abs(a.r - b.r), want = Math.abs(d - sum) < Math.abs(d - diff) ? sum : diff;
          if (d > 1e-9) { b.c = [a.c[0] + (b.c[0] - a.c[0]) * want / d, a.c[1] + (b.c[1] - a.c[1]) * want / d]; a.set = b.set = true; }
        }
      }
      for (const [arc, ls] of lines) {
        const side = (l) => Math.sign(dot(normal(l.dir), [arc.c[0] - l.at[0], arc.c[1] - l.at[1]])) || 1;
        const c = ls.length > 1 && between(ls[0], side(ls[0]), ls[1], side(ls[1]), arc.r);
        if (c) arc.c = c;
        else { const l = ls[0], m = normal(l.dir), move = side(l) * arc.r - dot(m, [arc.c[0] - l.at[0], arc.c[1] - l.at[1]]); arc.c = [arc.c[0] + m[0] * move, arc.c[1] + m[1] * move]; }
        arc.set = true;
      }
    }
  });
  return S;
}

/** Measured shapes plus the chosen changes, as closed lines, arcs and circles. Each piece says which measured ids it is. */
function build(shapes, ops, tol) {
  const pieces = [];
  apply(shapes, ops).forEach((f, l) => {
    if (f.circle) { pieces.push({ k: "circle", c: f.circle.c, r: f.circle.r, ids: [`${l}:0`] }); return; }
    const list = f.prims.map((pr, k) => ({ pr, ids: [`${l}:${k}`], from: f.breaks[k] }));
    const same = (a, b) => a.k === "arc" && b.k === "arc" && a.set && b.set && Math.abs(a.r - b.r) < 1e-9 && hyp(a.c[0] - b.c[0], a.c[1] - b.c[1]) < 1e-9;
    for (let k = 0; k < list.length && list.length > 1;) { // neighbours now on one circle are one arc
      const a = list[k], b = list[(k + 1) % list.length];
      if (same(a.pr, b.pr)) { a.pr.sweep += b.pr.sweep; a.ids.push(...b.ids); list.splice((k + 1) % list.length, 1); k = 0; } else k++;
    }
    if (list.length === 1) { pieces.push({ k: "circle", c: list[0].pr.c, r: list[0].pr.r, ids: list[0].ids }); return; }
    const n = list.length;
    const v = list.map((e, k) => {
      const before = list[(k - 1 + n) % n].pr;
      let q = join(before, e.pr, e.from, tol);
      const arc = e.pr.set ? e.pr : before.set && before.k === "arc" ? before : null;
      if (arc && arc.k === "arc") { const d = hyp(q[0] - arc.c[0], q[1] - arc.c[1]); if (d > 1e-9 && Math.abs(d - arc.r) > 1e-9) q = [arc.c[0] + (q[0] - arc.c[0]) * arc.r / d, arc.c[1] + (q[1] - arc.c[1]) * arc.r / d]; }
      return q;
    });
    list.forEach(({ pr, ids }, k) => {
      const p = v[k], q = v[(k + 1) % n], chord = hyp(q[0] - p[0], q[1] - p[1]);
      if (chord < 1e-6) return;
      if (pr.k === "line") { pieces.push({ k: "seg", p, q, ids }); return; }
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], u = [-(q[1] - p[1]) / chord, (q[0] - p[0]) / chord];
      let t = (pr.c[0] - m[0]) * u[0] + (pr.c[1] - m[1]) * u[1]; // the centre's place on the bisector: through both ends exactly
      if (pr.set && pr.r >= chord / 2) t = (Math.sign(t) || 1) * Math.sqrt(pr.r ** 2 - chord ** 2 / 4);
      const c = [m[0] + t * u[0], m[1] + t * u[1]];
      pieces.push({ k: "arc", c, r: hyp(p[0] - c[0], p[1] - c[1]), p, q, ccw: pr.sweep > 0, ids });
    });
  });
  return pieces;
}

/** Points along a piece. */
function sample(e, count = 64) {
  if (e.k === "seg") return Array.from({ length: count + 1 }, (_, i) => [e.p[0] + (e.q[0] - e.p[0]) * i / count, e.p[1] + (e.q[1] - e.p[1]) * i / count]);
  let a = 0, sweep = TURN;
  if (e.k === "arc") {
    a = Math.atan2(e.p[1] - e.c[1], e.p[0] - e.c[0]);
    sweep = Math.atan2(e.q[1] - e.c[1], e.q[0] - e.c[0]) - a;
    if (e.ccw && sweep <= 0) sweep += TURN;
    if (!e.ccw && sweep >= 0) sweep -= TURN;
  }
  return Array.from({ length: count + 1 }, (_, i) => [e.c[0] + e.r * Math.cos(a + sweep * i / count), e.c[1] + e.r * Math.sin(a + sweep * i / count)]);
}

// Distances to many polylines, without looking at what cannot matter. Each polyline is cut into short runs with a box round each: a run
// whose box is no nearer than the best so far is skipped.
const RUN = 16;
function runs(lines) {
  const out = [];
  for (const line of lines) for (let from = 1; from < line.length; from += RUN) {
    const to = Math.min(from + RUN, line.length), box = { line, from, to, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (let i = from - 1; i < to; i++) { const [x, y] = line[i]; box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y); box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y); }
    out.push(box);
  }
  return out;
}
/** How far `pt` is from the nearest of the runs. Once it is known to be no more than `enough` the look stops: the caller keeps a largest. */
function nearest(pt, boxes, enough) {
  let best = Infinity, square = Infinity;
  for (const box of boxes) {
    const ox = Math.max(box.x0 - pt[0], 0, pt[0] - box.x1), oy = Math.max(box.y0 - pt[1], 0, pt[1] - box.y1);
    if (ox * ox + oy * oy >= square) continue;
    for (let i = box.from; i < box.to; i++) {
      const a = box.line[i - 1], dx = box.line[i][0] - a[0], dy = box.line[i][1] - a[1];
      const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const x = pt[0] - a[0] - t * dx, y = pt[1] - a[1] - t * dy, d = x * x + y * y;
      if (d < square) { square = d; best = Math.sqrt(d); }
    }
    if (best <= enough) break;
  }
  return best;
}

/** The furthest either drawing strays from the other. */
function deviation(a, b) {
  let worst = 0;
  for (const [from, to] of [[a, b], [b, a]]) {
    const boxes = runs(to.map((e) => sample(e)));
    for (const e of from) for (const pt of sample(e, 32)) worst = Math.max(worst, nearest(pt, boxes, worst));
  }
  return worst;
}

/** Neighbouring ids in the same loop, both among `ids`. */
function joints(shapes, ids) {
  const want = new Set(ids);
  return shapes.flatMap((f, l) => f.circle ? [] : f.prims.map((_, k) => [`${l}:${k}`, `${l}:${(k + 1) % f.prims.length}`])).filter(([a, b]) => want.has(a) && want.has(b));
}

/** The traced loops of a photo, ready to be measured against: made once, they never change. */
const traced = new WeakMap();
function tracedLoops(shapes) {
  let known = traced.get(shapes);
  if (!known) {
    const loops = shapes.map((f) => { const pts = f.circle ? f.circle.pts : f.prims.flatMap((pr) => pr.pts); return [...pts, pts[0]]; });
    traced.set(shapes, (known = { loops, boxes: runs(loops) }));
  }
  return known;
}

/** How far a drawing strays from the traced edge, both ways. Past `limit` the answer is only that it is past. */
function offTrace(shapes, pieces, limit = Infinity) {
  const { loops, boxes } = tracedLoops(shapes), lines = pieces.map((e) => sample(e)), drawn = runs(lines);
  let worst = 0;
  for (const l of loops) for (let i = 0; i < l.length; i += 2) {
    worst = Math.max(worst, nearest(l[i], drawn, worst));
    if (worst > limit) return worst;
  }
  for (const d of lines) for (let i = 0; i < d.length; i += 3) {
    worst = Math.max(worst, nearest(d[i], boxes, worst));
    if (worst > limit) return worst;
  }
  return worst;
}

/**
 * The simplicity slider's work. `allow` is how far (mm) each layer may carry the drawing beyond where the measured one already sits from the
 * traced edge: { shape, size, position }. A change is kept only if the whole drawing, with it and those before it, stays within that.
 * `released` are measured ids the person has set free. Returns changes, each with its layer and how far it moved things.
 */
function snap(shapes, tol, allow, released = new Set()) {
  const plain = build(shapes, [], tol), base = offTrace(shapes, plain), kept = [];
  let drawn = plain;
  const free = (id) => !released.has(id);
  const tryIt = (op, layer) => {
    if (!(allow[layer] > 0)) return false;
    const next = build(shapes, [...kept, op], tol);
    if (offTrace(shapes, next, base + allow[layer]) > base + allow[layer]) return false;
    const moves = deviation(drawn, next);
    if (moves > 1e-6) { kept.push({ ...op, layer, moves }); drawn = next; }
    return true;
  };
  const now = () => byId(apply(shapes, kept));
  const entries = [...byId(shapes)].filter(([id]) => free(id));
  const where = (id) => id.split(":").map(Number);
  const beside = (id, step) => { const [l, k] = where(id), n = shapes[l].prims.length; return `${l}:${(k + step + n) % n}`; };
  const inward = (id, pr) => (pr.k === "circle" ? where(id)[0] > 0 : pr.sweep < 0);

  // Shape: flat arcs are straight lines; arcs that lie on one circle of their own size are that circle.
  for (const [id, pr] of entries) {
    if (pr.k !== "arc" || Math.abs(pr.sweep) > 1) continue;
    const fit = fitLine(pr.pts, 0, pr.pts.length - 1);
    if (fit.max <= tol + allow.shape) tryIt({ type: "straight", ids: [id], label: "a flat arc is a straight line" }, "shape"); // i18n:ok a change's own note, not shown in the app
  }
  const circled = new Map();
  let arcs = [...now()].filter(([id, pr]) => free(id) && pr.k === "arc");
  for (const [id, pr] of arcs) {
    if (circled.has(id)) continue;
    let group = [id];
    for (const [other, o] of arcs) {
      if (other === id || circled.has(other) || o.sweep * pr.sweep < 0 || Math.abs(o.r - pr.r) > 0.25 * pr.r) continue;
      const ids = [...group, other], pts = ids.flatMap((g) => now().get(g).pts), fit = fitCircle(pts, 0, pts.length - 1);
      // about the size of each arc, or two small corners would lie on one huge circle
      if (!fit || ids.some((g) => Math.abs(fit.r - now().get(g).r) > 0.2 * now().get(g).r) || fit.max > tol + allow.shape) continue;
      group = ids;
    }
    if (group.length > 1 && tryIt({ type: "circle", ids: group, label: `${group.length} arcs are one circle` }, "shape")) for (const g of group) circled.set(g, group); // i18n:ok a change's own note, not shown in the app
  }

  // Position, first part: sides square, since corners and insets are measured from them.
  for (const [id, pr] of [...now()]) {
    if (!free(id) || pr.k !== "line" || Math.abs(offSquare(pr.dir)) < 1e-9 || Math.abs(offSquare(pr.dir)) > 0.12) continue;
    tryIt({ type: "square", ids: [id], label: "a side is square" }, "position"); // i18n:ok a change's own note, not shown in the app
  }

  // Size: corner rounds (and stubs cut across a corner) between two straight sides, then holes and bores.
  const state = now();
  const corners = entries.map(([id]) => [id, state.get(id)]).filter(([id, pr]) => {
    if (shapes[where(id)[0]].circle || circled.has(id)) return false;
    const a = state.get(beside(id, -1)), b = state.get(beside(id, 1));
    if (a.k !== "line" || b.k !== "line") return false;
    const turn = Math.abs(Math.atan2(a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0], dot(a.dir, b.dir)));
    if (turn < 0.9 || turn > 2.2) return false;
    const len = (q) => hyp(q.pts[q.pts.length - 1][0] - q.pts[0][0], q.pts[q.pts.length - 1][1] - q.pts[0][1]);
    return pr.k === "arc" || len(pr) < 0.25 * Math.min(len(a), len(b));
  });
  const cornerIds = new Set(corners.map(([id]) => id));
  const cornerOp = (ids) => ({ type: "corner", ids, label: `${ids.length} corners share one radius`, parts: [{ type: "equal", ids }, { type: "tangent", pairs: ids.flatMap((id) => [[beside(id, -1), id], [id, beside(id, 1)]]) }] }); // i18n:ok a change's own note, not shown in the app
  for (const way of [false, true]) {
    // start from the best-supported corner (the longest arc), and let the others join it one at a time
    const side = corners.filter(([id, pr]) => pr.k === "arc" && inward(id, pr) === way).sort((a, b) => b[1].pts.length - a[1].pts.length);
    if (!side.length) continue;
    const lead = side[0], others = [...side.slice(1).sort((a, b) => Math.abs(a[1].r - lead[1].r) - Math.abs(b[1].r - lead[1].r)), ...corners.filter(([, pr]) => pr.k === "line")];
    let group = [lead[0]], best = null;
    for (const [id] of others) {
      const ids = [...group, id], next = build(shapes, [...kept, cornerOp(ids)], tol);
      if (offTrace(shapes, next, base + allow.size) <= base + allow.size) { group = ids; best = cornerOp(ids); }
    }
    if (best) tryIt(best, "size");
  }
  const rounds = entries.filter(([id, pr]) => isRound(pr) && !cornerIds.has(id));
  for (const way of [false, true]) {
    const side = rounds.filter(([id, pr]) => inward(id, pr) === way).map(([id]) => [id, state.get(id).r]).sort((a, b) => a[1] - b[1]);
    let group = [];
    const close = () => { if (new Set(group.map(([id]) => circled.get(id) || id)).size > 1) tryIt({ type: "equal", ids: group.map(([id]) => id), label: `${group.length} radii equal (${group[0][1].toFixed(2)} to ${group[group.length - 1][1].toFixed(2)} mm)` }, "size"); }; // i18n:ok a change's own note, not shown in the app
    for (const item of side) {
      const ids = [...group, item].map(([id]) => id);
      const fits = !group.length || (item[1] - group[0][1] <= 0.15 * item[1] && offTrace(shapes, build(shapes, [...kept, { type: "equal", ids }], tol), base + allow.size) <= base + allow.size);
      if (!fits) { close(); group = []; }
      group.push(item);
    }
    close();
  }

  // Position: shared centres, rows and columns, then equal insets from the outer sides.
  const big = () => { // every whole or near-whole round, once, with all the ids it stands for
    const at = now(), seen = new Set(), out = [];
    for (const [id] of entries) {
      if (seen.has(id) || cornerIds.has(id)) continue;
      const ids = circled.get(id) || [id], pr = at.get(id);
      ids.forEach((i) => seen.add(i));
      if (isRound(pr) && ids.reduce((t, i) => t + Math.abs(at.get(i).sweep), 0) > 3) out.push({ ids, c: pr.c });
    }
    return out;
  };
  const runs = (items, value) => { // neighbours in value, each run no wider than what is allowed
    const sorted = [...items].sort((a, b) => value(a) - value(b)), out = [];
    for (const item of sorted) { const run = out[out.length - 1]; if (run && value(item) - value(run[0]) <= tol + allow.position) run.push(item); else out.push([item]); }
    return out.filter((run) => run.length > 1);
  };
  const mean = (run, value) => run.reduce((t, i) => t + value(i), 0) / run.length;
  const placeOp = (run, axis, targets, label) => ({ type: "place", ids: run.flatMap((i) => i.ids), label, to: Object.fromEntries(run.flatMap((item) => item.ids.map((id) => [id, { [axis]: targets(item) }]))) });
  for (const run of runs(big(), (i) => i.c[0])) for (const inner of runs(run, (i) => i.c[1])) {
    const ids = inner.flatMap((i) => i.ids);
    tryIt({ type: "concentric", ids, label: `${inner.length} share a centre` }, "position"); // i18n:ok a change's own note, not shown in the app
  }
  for (const [axis, i, word] of [["x", 0, "column"], ["y", 1, "row"]]) for (const run of runs(big(), (q) => q.c[i])) {
    const v = mean(run, (q) => q.c[i]);
    tryIt(placeOp(run, axis, () => v, `${run.length} centres in one ${word}`), "position"); // i18n:ok a change's own note, not shown in the app
  }
  const sides = [...now()].filter(([id, pr]) => where(id)[0] === 0 && pr.k === "line" && Math.abs(offSquare(pr.dir)) < 1e-9);
  const length = (pr) => hyp(pr.pts[pr.pts.length - 1][0] - pr.pts[0][0], pr.pts[pr.pts.length - 1][1] - pr.pts[0][1]);
  const far = Math.max(...sides.map(([, pr]) => length(pr)), 0);
  const edge = (i) => sides.filter(([, pr]) => Math.abs(pr.dir[i]) < 0.5 && length(pr) > 0.3 * far).map(([, pr]) => pr.at[i]); // i = 0: upright sides, at an x
  const inset = [];
  for (const [axis, i] of [["x", 0], ["y", 1]]) {
    const at = edge(i);
    if (at.length < 2) continue;
    const lo = Math.min(...at), hi = Math.max(...at);
    for (const item of big()) {
      if (item.c[i] <= lo || item.c[i] >= hi) continue;
      const near = item.c[i] - lo < hi - item.c[i] ? lo : hi, gap = Math.abs(item.c[i] - near);
      if (gap < 0.3 * (hi - lo)) inset.push({ ...item, axis, gap, near, sign: Math.sign(item.c[i] - near) });
    }
  }
  for (const run of runs(inset, (q) => q.gap)) {
    const v = mean(run, (q) => q.gap), to = {};
    for (const q of run) for (const id of q.ids) to[id] = { ...to[id], [q.axis]: q.near + q.sign * v };
    tryIt({ type: "place", ids: run.flatMap((q) => q.ids), to, label: `${run.length} insets from the sides are ${v.toFixed(2)} mm` }, "position"); // i18n:ok a change's own note, not shown in the app
  }

  // Position, last: lines and arcs that all but touch run smoothly into each other.
  const at = now();
  for (const [ia, ib] of joints(shapes, entries.map(([id]) => id))) {
    const a = at.get(ia), b = at.get(ib);
    if ((a.k === "arc") === (b.k === "arc") || cornerIds.has(ia) || cornerIds.has(ib)) continue;
    const arc = a.k === "arc" ? a : b, line = a.k === "arc" ? b : a, meet = a.pts[a.pts.length - 1];
    const radial = [meet[0] - arc.c[0], meet[1] - arc.c[1]];
    if (Math.abs(dot(radial, line.dir)) / (hyp(...radial) || 1) < 0.35) tryIt({ type: "tangent", ids: [ia, ib], pairs: [[ia, ib]], label: "a join is smooth" }, "position"); // i18n:ok a change's own note, not shown in the app
  }
  return kept;
}

/** The slider (0 as measured, 1 tidy, 2 designed, 3 idealized) as a distance, in units of the fitting tolerance. */
const reach = (level, tol) => tol * (level <= 1 ? level : level <= 2 ? 1 + 2 * (level - 1) : 3 + 5 * (level - 2));

/** The whole run: photo pixels in, measured shapes and millimetre pieces out, with the map used so they can be drawn on the photo. */
function run({ planes, w, h, click, widthMm, thrFactor = 1, tolPx = 2 }) {
  const loops = pickPart(contours(field(planes, w, h, thrFactor), w, h), w * h * 0.0002, click);
  if (!loops) return null;
  const xs = loops[0].map((p) => p[0]), ys = loops[0].map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = widthMm / (x1 - x0), toMm = (p) => [(p[0] - x0) * s, (y1 - p[1]) * s];
  const mm = loops.map((l) => l.map(toMm));
  const mid = [(x0 + x1) / 2, (y0 + y1) / 2], m0 = toMm(mid), m1 = toMm([mid[0] + 1, mid[1]]);
  const tol = tolPx * hyp(m1[0] - m0[0], m1[1] - m0[1]);
  const { shapes, angle } = measure(mm, tol);
  // The typed width is the part's width once level, not as it lay in the photo.
  const across = mm[0].map((v) => rot(v, -angle)[0]);
  const k = widthMm / (Math.max(...across) - Math.min(...across));
  place(shapes, angle, k);
  const toSketch = (p) => { const [x, y] = rot(toMm(p), -angle); return [x * k, y * k]; };
  return { shapes, pieces: build(shapes, [], tol * k), loops, toSketch, tol: tol * k };
}

export { blur, run, build, snap, reach, sample, deviation };
