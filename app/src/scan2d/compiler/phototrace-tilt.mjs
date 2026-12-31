// A camera held at a slant makes circles into ellipses and changes proportions (`dec_scan_part`). Pure. Where a part has two or more
// round edges, the one view from straight above that makes all of them round is looked for, and used only when it plainly exists.
import { resample, area, length } from "./phototrace-mask.mjs";

/** How far a loop is from a circle once its own stretch is taken out: the spread of its points' distances over the radius. */
function roundness(p) {
  const n = p.length;
  let mx = 0, my = 0; for (const [x, y] of p) { mx += x; my += y; } mx /= n; my /= n;
  let xx = 0, xy = 0, yy = 0; for (const [x, y] of p) { const u = x - mx, v = y - my; xx += u * u; xy += u * v; yy += v * v; }
  xx /= n; xy /= n; yy /= n;
  const det = xx * yy - xy * xy;
  if (!(det > 0)) return 1;
  // the square root of the inverse of the covariance, up to a scale
  const s = Math.sqrt(det), t = Math.sqrt(xx + yy + 2 * s), a = (yy + s) / t, b = -xy / t, c = (xx + s) / t;
  return circleSpread(p.map(([x, y]) => [a * (x - mx) + b * (y - my), b * (x - mx) + c * (y - my)]));
}

function circleSpread(p) {
  const n = p.length;
  let mx = 0, my = 0; for (const [x, y] of p) { mx += x; my += y; } mx /= n; my /= n;
  let uu = 0, uv = 0, vv = 0, uz = 0, vz = 0;
  for (const [x, y] of p) { const u = x - mx, v = y - my, z = u * u + v * v; uu += u * u; uv += u * v; vv += v * v; uz += u * z; vz += v * z; }
  const det = uu * vv - uv * uv;
  if (!(det > 0)) return 1;
  const a = (uz * vv - vz * uv) / det / 2, b = (vz * uu - uz * uv) / det / 2, r = Math.sqrt(a * a + b * b + (uu + vv) / n);
  let se = 0; for (const [x, y] of p) se += (Math.hypot(x - mx - a, y - my - b) - r) ** 2;
  return Math.sqrt(se / n) / r;
}

/** A view: a stretch (e1, e2) after a perspective (l1, l2), about the part's middle and in units of its half size. */
function viewOf(q, mid, size) {
  const [e1, e2, l1, l2] = q, a = 1 + e1, b = e2, d = 1 - e1, det = a * d - b * b;
  return {
    to: ([x, y]) => { const u = (x - mid[0]) / size, v = (y - mid[1]) / size, k = 1 + l1 * u + l2 * v, s = u / k, t = v / k; return [mid[0] + size * (a * s + b * t), mid[1] + size * (b * s + d * t)]; },
    from: ([x, y]) => { const u = (x - mid[0]) / size, v = (y - mid[1]) / size, s = (d * u - b * v) / det, t = (a * v - b * u) / det, k = 1 - l1 * s - l2 * t; return [mid[0] + size * s / k, mid[1] + size * t / k]; },
  };
}

/** The simplex walk downhill (Nelder and Mead). */
function lowest(f, start, step) {
  let pts = [start, ...start.map((_, i) => start.map((v, k) => v + (i === k ? step : 0)))].map((x) => ({ x, v: f(x) }));
  for (let it = 0; it < 500; it++) {
    pts.sort((a, b) => a.v - b.v);
    if (pts[pts.length - 1].v - pts[0].v < 1e-10) break;
    const worst = pts[pts.length - 1], rest = pts.slice(0, -1);
    const mid = start.map((_, i) => rest.reduce((t, p) => t + p.x[i], 0) / rest.length);
    const along = (k) => { const x = mid.map((m, i) => m + k * (m - worst.x[i])); return { x, v: f(x) }; };
    let next = along(1);
    if (next.v < pts[0].v) { const far = along(2); if (far.v < next.v) next = far; }
    else if (next.v >= rest[rest.length - 1].v) next = along(-0.5);
    if (next.v < worst.v) pts[pts.length - 1] = next;
    else pts = pts.map((p, i) => { if (!i) return p; const x = p.x.map((v, k) => (v + pts[0].x[k]) / 2); return { x, v: f(x) }; });
  }
  return pts.sort((a, b) => a.v - b.v)[0].x;
}

/** The straight-down view of loops in photo pixels, or null when there is nothing to judge a slant by or none to speak of. */
export function findTilt(loops) {
  const rounds = [];
  for (const loop of loops) {
    const r = Math.sqrt(Math.abs(area(loop)) / Math.PI);
    if (r < 8) continue;
    const p = resample(loop, length(loop) / 96, 96);
    // a slot or a square is nowhere near an ellipse; an ellipse (or circle) is within the trace's own grain
    if (roundness(p) < 0.01 + 0.5 / r) rounds.push({ p, r });
  }
  if (rounds.length < 2) return null;
  const xs = loops[0].map((v) => v[0]), ys = loops[0].map((v) => v[1]);
  const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2;
  const spreads = (q) => { const v = viewOf(q, mid, size); return rounds.map((o) => circleSpread(o.p.map(v.to))); };
  const total = rounds.reduce((t, o) => t + o.r, 0);
  const cost = (q) => {
    if (Math.abs(q[0]) > 0.35 || Math.abs(q[1]) > 0.35 || Math.hypot(q[2], q[3]) > 0.3) return 1;
    // bigger rounds are measured better; one that will not come round stops counting more (it may not be a circle)
    return spreads(q).reduce((t, s, i) => t + rounds[i].r * Math.min(s, 0.15) ** 2, 0) / total + 1e-5 * (q[2] ** 2 + q[3] ** 2) + 1e-6 * (q[0] ** 2 + q[1] ** 2);
  };
  let q = lowest(cost, [0, 0, 0, 0], 0.08);
  q = lowest(cost, q, 0.03);
  const before = spreads([0, 0, 0, 0]), after = spreads(q);
  const wmean = (v) => v.reduce((t, s, i) => t + rounds[i].r * Math.min(s, 0.15), 0) / total;
  const fit = after.filter((s, i) => s < 0.004 + 0.45 / rounds[i].r).length;
  const stretch = Math.hypot(q[0], q[1]), lean = Math.hypot(q[2], q[3]);
  if (fit < 2 || wmean(after) > 0.65 * wmean(before) || (stretch < 0.004 && lean < 0.008)) return null;
  return { ...viewOf(q, mid, size), stretch, lean };
}
