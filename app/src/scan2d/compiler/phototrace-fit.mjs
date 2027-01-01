// A closed edge (points about a pixel apart) cut into straight lines, arcs and circles (`dec_scan_part`). Pure.
// The corners are found first and are always breaks; between them the cut that costs least is taken, where each piece costs a fixed
// amount and every point costs the square of its distance from its piece.
import { solve } from "./phototrace-mask.mjs";

const hyp = Math.hypot, TURN = 2 * Math.PI;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function fitLine(p, i, j) { // p[i..j], indices wrap
  const n = p.length, m = j - i + 1;
  let mx = 0, my = 0; for (let k = i; k <= j; k++) { mx += p[k % n][0]; my += p[k % n][1]; } mx /= m; my /= m;
  let xx = 0, xy = 0, yy = 0; for (let k = i; k <= j; k++) { const x = p[k % n][0] - mx, y = p[k % n][1] - my; xx += x * x; xy += x * y; yy += y * y; }
  const a = Math.atan2(2 * xy, xx - yy) / 2, dir = [Math.cos(a), Math.sin(a)];
  let max = 0, se = 0; for (let k = i; k <= j; k++) { const e = Math.abs((p[k % n][0] - mx) * dir[1] - (p[k % n][1] - my) * dir[0]); max = Math.max(max, e); se += e * e; }
  return { k: "line", at: [mx, my], dir, max, mse: se / m };
}

/** The circle nearest the points p[i..j]: a first guess from the sums, then moved until the distances themselves are least. */
export function fitCircle(p, i, j) {
  const n = p.length, m = j - i + 1;
  let mx = 0, my = 0; for (let k = i; k <= j; k++) { mx += p[k % n][0]; my += p[k % n][1]; } mx /= m; my /= m;
  let uu = 0, uv = 0, vv = 0, uz = 0, vz = 0;
  for (let k = i; k <= j; k++) { const u = p[k % n][0] - mx, v = p[k % n][1] - my, z = u * u + v * v; uu += u * u; uv += u * v; vv += v * v; uz += u * z; vz += v * z; }
  const det = uu * vv - uv * uv;
  if (!(Math.abs(det) > 1e-12 * (uu + vv) ** 2)) return null;
  let a = (uz * vv - vz * uv) / det / 2, b = (vz * uu - uz * uv) / det / 2, r = Math.sqrt(a * a + b * b + (uu + vv) / m);
  for (let it = 0; it < 4; it++) {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], g = [0, 0, 0];
    for (let k = i; k <= j; k++) {
      const u = p[k % n][0] - mx - a, v = p[k % n][1] - my - b, d = hyp(u, v) || 1e-12, e = d - r, J = [-u / d, -v / d, -1];
      for (let q = 0; q < 3; q++) { g[q] -= J[q] * e; for (let s = 0; s < 3; s++) A[q][s] += J[q] * J[s]; }
    }
    const step = solve(A, g);
    if (!step || !(hyp(step[0], step[1]) < r)) break;
    a += step[0]; b += step[1]; r += step[2];
  }
  const c = [mx + a, my + b];
  let max = 0, se = 0, sweep = 0, prev;
  for (let k = i; k <= j; k++) {
    const q = p[k % n], e = Math.abs(hyp(q[0] - c[0], q[1] - c[1]) - r), ang = Math.atan2(q[1] - c[1], q[0] - c[0]);
    max = Math.max(max, e); se += e * e;
    if (prev !== undefined) sweep += wrap(ang - prev);
    prev = ang;
  }
  return { k: "arc", c, r, sweep, max, mse: se / m };
}

/**
 * Where the edge turns all at once. The turn between short runs just before and just after a point is compared with the turn between
 * runs further off: a sharp corner has all of it close by, a rounded one does not (it is left to be fitted as an arc).
 */
function corners(p) {
  const n = p.length;
  if (n < 40) return [];
  const way = (from, to) => Math.atan2(p[(to + n) % n][1] - p[(from + n) % n][1], p[(to + n) % n][0] - p[(from + n) % n][0]);
  const turn = (i, gap, run) => Math.abs(wrap(way(i + gap, i + gap + run) - way(i - gap - run, i - gap)));
  const near = p.map((_, i) => turn(i, 2, 5));
  const out = [];
  for (let i = 0; i < n; i++) {
    if (near[i] < 0.5 || near[i] < 0.75 * turn(i, 8, 6)) continue;
    let top = true;
    for (let d = -7; d <= 7 && top; d++) { const v = near[(i + d + n) % n]; if (v > near[i] || (v === near[i] && d < 0)) top = false; }
    if (top) out.push(i);
  }
  return out;
}

/** The cuts of q (a loop opened at q[0], q[n] being q[0] again): `walls` may not lie inside a piece. */
function cut(q, walls, sigma) {
  const n = q.length - 1, stride = Math.max(1, Math.round(n / 700));
  const wall = new Uint8Array(n + 1); for (const i of walls) wall[i] = 1;
  wall[0] = wall[n] = 1;
  const weight = new Float64Array(n + 1).fill(1);
  for (let i = 0; i <= n; i++) if (wall[i]) for (let d = -2; d <= 2; d++) if (i + d >= 0 && i + d <= n) weight[i + d] = 0.15; // (the camera rounds a corner off)
  const at = []; for (let i = 0; i <= n; i++) if (wall[i] || i % stride === 0) at.push(i);
  const K = at.length - 1, cost = new Float64Array(K + 1).fill(Infinity), from = new Array(K + 1);
  cost[0] = 0;
  const LINE = 14, ARC = 18, s2 = sigma * sigma;
  for (let a = 0; a < K; a++) {
    if (cost[a] === Infinity) continue;
    const i = at[a], ox = q[i][0], oy = q[i][1];
    let W = 0, x = 0, y = 0, xx = 0, xy = 0, yy = 0, xz = 0, yz = 0, zz = 0, done = i - 1, poor = 0;
    for (let b = a + 1; b <= K; b++) {
      const j = at[b];
      while (done < j) {
        done++;
        const u = q[done][0] - ox, v = q[done][1] - oy, wt = weight[done], z = u * u + v * v;
        W += wt; x += wt * u; y += wt * v; xx += wt * u * u; xy += wt * u * v; yy += wt * v * v; xz += wt * u * z; yz += wt * v * z; zz += wt * z * z;
      }
      const mx = x / W, my = y / W, cxx = xx / W - mx * mx, cxy = xy / W - mx * my, cyy = yy / W - my * my;
      const tr = cxx + cyy, disc = Math.sqrt(Math.max(0, (cxx - cyy) ** 2 / 4 + cxy * cxy));
      const lineSse = Math.max(0, tr / 2 - disc) * W;
      let best = lineSse / s2 + LINE, kind = "line", sse = lineSse;
      if (j - i >= 8) {
        // moments about the middle, z = u² + v²
        const mz = (xx + yy) / W;
        const xzm = xz / W - mx * mz - 2 * (mx * cxx + my * cxy), yzm = yz / W - my * mz - 2 * (mx * cxy + my * cyy);
        const det = cxx * cyy - cxy * cxy;
        if (det > 1e-9 * tr * tr) {
          const ca = (xzm * cyy - yzm * cxy) / det / 2, cb = (yzm * cxx - xzm * cxy) / det / 2, r2 = ca * ca + cb * cb + tr;
          const cx = mx + ca, cy = my + cb;
          // the variance of (u² + v² - 2 cx u - 2 cy v), over 4 r², is nearly the mean square distance from the circle
          const zvar = zz / W - mz * mz;
          const zx = xz / W - mz * mx, zy = yz / W - mz * my;
          const resid = Math.max(0, zvar - 4 * cx * zx - 4 * cy * zy + 4 * (cx * cx * cxx + 2 * cx * cy * cxy + cy * cy * cyy));
          const arcSse = resid / (4 * r2) * W;
          if (arcSse / s2 + ARC < best) {
            const mid = q[(i + j) >> 1], a0 = Math.atan2(q[i][1] - oy - cy, q[i][0] - ox - cx), am = Math.atan2(mid[1] - oy - cy, mid[0] - ox - cx), a1 = Math.atan2(q[j][1] - oy - cy, q[j][0] - ox - cx);
            const sweep = Math.abs(wrap(am - a0) + wrap(a1 - am));
            if (sweep > 0.22 && sweep < 5.9) { best = arcSse / s2 + ARC; kind = "arc"; sse = arcSse; }
          }
        }
      }
      if (cost[a] + best < cost[b]) { cost[b] = cost[a] + best; from[b] = { a, kind }; }
      if (wall[j]) break;
      // no longer anything like one piece: stop looking further from here
      if (sse / W > 36 * s2) { if (++poor > 12) break; } else poor = 0;
    }
  }
  const cuts = [], kinds = [];
  for (let b = K; b > 0; b = from[b].a) { cuts.unshift(at[from[b].a]); kinds.unshift(from[b].kind); }
  return { cuts, kinds };
}

/** The four points of a loop nearest the corners of the box along its long way. */
function slotCorners(p) {
  const n = p.length, cx = p.reduce((s, q) => s + q[0], 0) / n, cy = p.reduce((s, q) => s + q[1], 0) / n;
  let xx = 0, xy = 0, yy = 0;
  for (const q of p) { xx += (q[0] - cx) ** 2; xy += (q[0] - cx) * (q[1] - cy); yy += (q[1] - cy) ** 2; }
  const t = Math.atan2(2 * xy, xx - yy) / 2, c = Math.cos(t), s = Math.sin(t);
  const at = p.map((q) => [(q[0] - cx) * c + (q[1] - cy) * s, (q[1] - cy) * c - (q[0] - cx) * s]);
  const along = Math.max(...at.map((q) => Math.abs(q[0]))) || 1, across = Math.max(...at.map((q) => Math.abs(q[1]))) || 1;
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => at.reduce((best, q, i) => (a * q[0] / along + b * q[1] / across > a * at[best][0] / along + b * at[best][1] / across ? i : best), 0));
}

/** A closed loop as lines and arcs within about `tol`: the pieces, and where each begins. */
export function segment(p, tol) {
  const n = p.length;
  let sharp = corners(p);
  let start = sharp[0];
  if (start === undefined) { // no corner: begin where the edge turns most
    let most = -1;
    const w = Math.max(3, Math.min(8, n >> 4));
    for (let i = 0; i < n; i++) {
      const a = p[(i - w + n) % n], b = p[i], c = p[(i + w) % n];
      const t = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
      if (t > most) { most = t; start = i; }
    }
  }
  const run = (from, walls) => {
    const q = Array.from({ length: n + 1 }, (_, i) => p[(from + i) % n]);
    const got = cut(q, walls.map((i) => (i - from + n) % n), tol * 0.55);
    return { cuts: got.cuts.map((c) => (c + from) % n), kinds: got.kinds };
  };
  let { cuts, kinds } = run(start, sharp);
  // once more from a real break, so no piece is split just because the first pass had to start somewhere
  if (!sharp.length && cuts.length > 1) ({ cuts, kinds } = run(cuts[cuts.length >> 1], sharp));
  // Two lines there and back hold no area: a narrow slot read as one line. Its two ends are told to the cutter as corners.
  if (cuts.length < 3 && kinds.every((kind) => kind === "line")) {
    sharp = [...new Set([...sharp, ...slotCorners(p)])].sort((a, b) => a - b);
    if (sharp.length) ({ cuts, kinds } = run(sharp[0], sharp));
  }
  const isSharp = new Set(sharp);
  const span = (a, b) => (b - a + n) % n || n;
  // the points that speak for a piece: all but the few at its ends, which belong to the joins
  const fitOf = (kind, a, b) => {
    const len = span(a, b), off = len > 12 ? (isSharp.has(a) ? 3 : 1) : 0, end = len > 12 ? (isSharp.has(b) ? 3 : 1) : 0;
    return (kind === "line" ? fitLine : fitCircle)(p, a + off, a + Math.max(off + 1, len - end));
  };
  for (let k = 0; k < cuts.length && cuts.length > 2;) { // neighbours on one circle, or on one line, are one
    const next = (k + 1) % cuts.length, end = cuts[(k + 2) % cuts.length];
    if (kinds[k] === kinds[next] && !isSharp.has(cuts[next])) {
      const both = fitOf(kinds[k], cuts[k], end);
      if (both && both.max <= 1.3 * tol && (kinds[k] === "line" || Math.abs(both.sweep) < 5.8)) { cuts.splice(next, 1); kinds.splice(next, 1); k = 0; continue; }
    }
    k++;
  }
  for (let k = 0; k < cuts.length; k++) { // a "curve" that is two straight runs meeting is a corner the turn did not show (a small chamfer)
    if (kinds[k] !== "arc") continue;
    const from = cuts[k], len = span(from, cuts[(k + 1) % cuts.length]), arc = fitOf("arc", from, cuts[(k + 1) % cuts.length]);
    if (!arc || len < 10 || Math.abs(arc.sweep) > 1.4) continue;
    let best = null;
    for (let m = 4; m <= len - 4; m++) {
      const a = fitLine(p, from + (m > 8 ? 1 : 0), from + m), b = fitLine(p, from + m, from + len - (len - m > 8 ? 1 : 0));
      const sse = a.mse * m + b.mse * (len - m);
      if (!best || sse < best.sse) best = { m, a, b, sse };
    }
    if (!best || best.a.max > 0.6 * tol || best.b.max > 0.6 * tol || best.sse > 0.25 * arc.mse * len || Math.abs(best.a.dir[0] * best.b.dir[1] - best.a.dir[1] * best.b.dir[0]) < 0.5) continue;
    cuts.splice(k + 1, 0, (from + best.m) % n); kinds.splice(k, 1, "line", "line");
    k++;
  }
  const count = cuts.length;
  const prims = cuts.map((c, k) => {
    const next = cuts[(k + 1) % count], len = span(c, next);
    const pr = fitOf(kinds[k], c, next) ?? fitLine(p, c, c + len);
    pr.pts = Array.from({ length: len + 1 }, (_, i) => p[(c + i) % n]); // the traced points it stands for
    if (pr.k === "arc") pr.sweep = wrapSweep(pr, pr.pts);
    else { // pointing the way the loop runs
      const a = pr.pts[0], b = pr.pts[len];
      if ((b[0] - a[0]) * pr.dir[0] + (b[1] - a[1]) * pr.dir[1] < 0) pr.dir = [-pr.dir[0], -pr.dir[1]];
    }
    return pr;
  });
  return { prims, breaks: cuts.map((c) => p[c]) }; // breaks[k] is where prims[k] starts
}

/**
 * A small many-sided hole differs from a circle by less than the edge is sure to, but not at random: its distance from the middle
 * rises and falls once a side. Where it does, and straight sides fit plainly better than the circle, they are what it is; else null.
 */
export function polygon(p, circle, tol) {
  const n = p.length, [cx, cy] = circle.c, r = circle.r;
  const at = p.map((q) => Math.atan2(q[1] - cy, q[0] - cx)), off = p.map((q) => hyp(q[0] - cx, q[1] - cy) - r);
  let sides = 0, size = 0, phase = 0;
  for (let k = 3; k <= 8; k++) {
    let a = 0, b = 0;
    for (let i = 0; i < n; i++) { a += off[i] * Math.cos(k * at[i]); b += off[i] * Math.sin(k * at[i]); }
    const amp = 2 * hyp(a, b) / n;
    if (amp > size) { size = amp; sides = k; phase = Math.atan2(b, a) / k; } // (furthest out at the corners)
  }
  if (size < Math.max(0.022 * r, 0.1 * tol) || n < 5 * sides) return null;
  const step = TURN / sides, way = circle.sweep > 0 ? 1 : -1, turned = (a) => ((((a - phase) * way) % TURN) + TURN) % TURN;
  const first = at.findIndex((a, i) => turned(a) < turned(at[(i - 1 + n) % n]) - Math.PI);
  if (first < 0) return null;
  const runs = Array.from({ length: sides }, () => []);
  for (let j = 0; j < n; j++) { const i = (first + j) % n; runs[Math.min(sides - 1, Math.floor(turned(at[i]) / step))].push(i); }
  const lines = [];
  for (const run of runs) {
    const trim = Math.floor(run.length * 0.15), inner = run.slice(trim, run.length - trim);
    if (inner.length < 3) return null;
    const q = inner.map((i) => p[i]), line = fitLine(q, 0, q.length - 1);
    const a = q[0], b = q[q.length - 1];
    if ((b[0] - a[0]) * line.dir[0] + (b[1] - a[1]) * line.dir[1] < 0) line.dir = [-line.dir[0], -line.dir[1]];
    line.pts = run.map((i) => p[i]);
    lines.push(line);
  }
  const breaks = lines.map((b, k) => {
    const a = lines[(k - 1 + sides) % sides], det = a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0];
    const t = ((b.at[0] - a.at[0]) * b.dir[1] - (b.at[1] - a.at[1]) * b.dir[0]) / det;
    return [a.at[0] + a.dir[0] * t, a.at[1] + a.dir[1] * t];
  });
  // (only an even one: a round hole half in shadow also rises and falls, but not alike on every side)
  const reach = breaks.map((q) => hyp(q[0] - cx, q[1] - cy)), long = breaks.map((q, k) => hyp(breaks[(k + 1) % sides][0] - q[0], breaks[(k + 1) % sides][1] - q[1]));
  const even = (v, by) => { const mean = v.reduce((t, x) => t + x, 0) / v.length; return v.every((x) => Math.abs(x - mean) <= by * mean); };
  if (!even(reach, 0.12) || !even(long, 0.22) || lines.some((line, k) => { const next = lines[(k + 1) % sides]; return Math.abs(Math.abs(Math.atan2(line.dir[0] * next.dir[1] - line.dir[1] * next.dir[0], line.dir[0] * next.dir[0] + line.dir[1] * next.dir[1])) - step) > 0.2; })) return null;
  let se = 0;
  lines.forEach((line, k) => {
    const a = breaks[k], b = breaks[(k + 1) % sides], ux = b[0] - a[0], uy = b[1] - a[1], len = ux * ux + uy * uy || 1e-12;
    for (const q of line.pts) { const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * ux + (q[1] - a[1]) * uy) / len)); se += (a[0] + ux * t - q[0]) ** 2 + (a[1] + uy * t - q[1]) ** 2; }
  });
  return se / n < 0.35 * circle.mse ? { prims: lines, breaks } : null;
}

/** The angle an arc's own points go round its centre, all of them. */
function wrapSweep(pr, pts) {
  let total = 0, prev;
  for (const q of pts) { const a = Math.atan2(q[1] - pr.c[1], q[0] - pr.c[0]); if (prev !== undefined) total += wrap(a - prev); prev = a; }
  return Math.max(-TURN, Math.min(TURN, total));
}
