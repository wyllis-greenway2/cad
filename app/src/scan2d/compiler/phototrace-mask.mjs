// The part's edge in a photo, to a fraction of a pixel (`dec_scan_part`). Pure: pixels in, closed loops of photo points out.
// Three steps: what differs from the background (a model of the background that follows the light across the picture), then the line
// between the two moved to the sharpest edge near it (a shadow fades, a part's edge does not), then every point of it laid on that
// edge between pixels.

/** Lightness and two colour differences, each smoothed 1-2-1 both ways `passes` times. */
export function planesOf(data, w, h, passes = 1) {
  const n = w * h, planes = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    planes[0][i] = (r + g + b) / 3; planes[1][i] = (r - g) / 2; planes[2][i] = (r + g - 2 * b) / 4;
  }
  for (const p of planes) smooth(p, w, h, passes);
  return planes;
}

function smooth(p, w, h, passes) {
  const tmp = new Float32Array(w * h);
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; tmp[i] = (p[x ? i - 1 : i] + 2 * p[i] + p[x < w - 1 ? i + 1 : i]) / 4; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; p[i] = (tmp[y ? i - w : i] + 2 * tmp[i] + tmp[y < h - 1 ? i + w : i]) / 4; }
  }
}

/** Solve a small system (Gauss with pivoting). */
export function solve(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    if (Math.abs(A[c][c]) < 1e-12) return null;
    for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k]; x[r] = s / A[r][r]; }
  return x;
}

const basis = (u, v) => [1, u, v, u * u, u * v, v * v];
const median = (v) => { const s = Float64Array.from(v).sort(); return s[s.length >> 1]; };

/** The background along the picture's edges as a gently curved surface per plane, with how much it scatters about it. */
function background(planes, w, h) {
  const at = [], band = Math.max(3, Math.round(0.03 * Math.max(w, h)));
  const step = Math.max(2, Math.round(Math.max(w, h) / 250));
  for (let y = 1; y < h - 1; y += step) for (let x = 1; x < w - 1; x += step) if (x <= band || x >= w - 1 - band || y <= band || y >= h - 1 - band) at.push([y * w + x, 2 * x / w - 1, 2 * y / h - 1]);
  return planes.map((p) => {
    // start from the middle value, so that a part reaching the picture's edge is left out rather than followed
    let coef = [median(at.map(([i]) => p[i])), 0, 0, 0, 0, 0], scale = 1;
    for (let it = 0; it < 8; it++) {
      const res = at.map(([i, u, v]) => p[i] - basis(u, v).reduce((s, b, k) => s + b * coef[k], 0));
      scale = Math.max(1, 1.4826 * median(res.map(Math.abs)));
      const A = basis(0, 0).map(() => new Array(6).fill(0)), b = new Array(6).fill(0);
      at.forEach(([i, u, v], n) => {
        const t = res[n] / (3 * scale), wt = Math.abs(t) < 1 ? (1 - t * t) ** 2 : 0;
        if (!wt) return;
        const row = basis(u, v);
        for (let r = 0; r < 6; r++) { b[r] += wt * row[r] * p[i]; for (let c = 0; c < 6; c++) A[r][c] += wt * row[r] * row[c]; }
      });
      for (let k = 1; k < 6; k++) A[k][k] += k < 3 ? 1e-3 : at.length * 0.004; // the bends are held back: the middle is only guessed
      coef = solve(A, b) ?? coef;
    }
    return { coef, scale };
  });
}

/** Places far off what was expected (the part reaches the edge there) take the values carried across from either side. */
function carry(v, far = 60) {
  let last = -1;
  for (let i = 0; i <= v.length; i++) {
    if (i < v.length && Math.abs(v[i]) >= far) continue;
    for (let k = last + 1; k < i; k++) {
      const a = last < 0 ? v[i] ?? 0 : v[last], b = i < v.length ? v[i] : a;
      v[k] = a + (b - a) * (k - last) / (i - last);
    }
    last = i;
  }
}

/**
 * A smooth backdrop (a studio sweep, light falling off) can curve more than that surface follows. Where the edges of the picture are
 * free of grain and the surface misses them, what it misses is carried across from edge to edge and added to it. Returns the
 * background itself, pixel by pixel, and whether that was done (`plain`).
 */
function surface(planes, w, h, model) {
  const bg = model.map((m) => {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const row = basis(2 * x / w - 1, 2 * y / h - 1); let t = 0; for (let k = 0; k < 6; k++) t += row[k] * m.coef[k]; out[y * w + x] = t; }
    return out;
  });
  const band = Math.max(4, Math.round(0.02 * Math.max(w, h))), half = Math.max(2, Math.round(0.03 * Math.max(w, h)));
  // along each side (top, bottom, left, right): what is left over, the middle of the strip at each place
  const sides = [[w, (i, d) => d * w + i], [w, (i, d) => (h - 1 - d) * w + i], [h, (i, d) => i * w + d], [h, (i, d) => i * w + w - 1 - d]];
  const rough = [];
  const profiles = planes.map((p, c) => sides.map(([len, at]) => {
    const raw = new Float64Array(len);
    for (let i = 0; i < len; i++) { const v = []; for (let d = 1; d <= band; d++) v.push(p[at(i, d)] - bg[c][at(i, d)]); raw[i] = median(v); }
    const out = new Float64Array(len);
    for (let i = 0; i < len; i++) { const v = []; for (let k = Math.max(0, i - half); k <= Math.min(len - 1, i + half); k += 2) v.push(raw[k]); out[i] = median(v); }
    carry(out);
    if (!c) for (let i = 0; i < len; i += 3) for (let d = 1; d <= band; d += 3) rough.push(Math.abs(p[at(i, d)] - bg[0][at(i, d)] - out[i]));
    return out;
  }));
  // only where it is needed: a backdrop all but free of grain (a studio sweep) which the surface misses somewhere along the edges
  const miss = Float64Array.from(profiles[0].flatMap((p) => Array.from(p, Math.abs))).sort();
  if (median(rough) > 0.3 || miss[Math.floor(miss.length * 0.95)] < 3) return { bg, plain: false };
  profiles.forEach(([top, bottom, left, right], c) => {
    const c00 = (top[0] + left[0]) / 2, c10 = (top[w - 1] + right[0]) / 2, c01 = (bottom[0] + left[h - 1]) / 2, c11 = (bottom[w - 1] + right[h - 1]) / 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / (w - 1), v = y / (h - 1);
      bg[c][y * w + x] += (1 - v) * top[x] + v * bottom[x] + (1 - u) * left[y] + u * right[y] - ((1 - u) * (1 - v) * c00 + u * (1 - v) * c10 + (1 - u) * v * c01 + u * v * c11);
    }
  });
  return { bg, plain: true };
}

/** How unlike the background each pixel is, in units of the background's own scatter. */
function unlike(planes, w, h, model, { bg, plain }) {
  const out = new Float32Array(w * h), floor = plain ? [2.5, 1.2, 1.2] : [4, 1.4, 1.4];
  const sig = model.map((m, c) => (plain ? floor[c] : Math.max(floor[c], m.scale)));
  for (let i = 0; i < w * h; i++) {
    let d = 0;
    for (let c = 0; c < 3; c++) { const r = (planes[c][i] - bg[c][i]) / sig[c]; d += r * r; }
    out[i] = Math.sqrt(d);
  }
  return out;
}

/** Otsu's threshold of `d`, cut off at `top`. */
function otsu(d, top = 40) {
  const bins = 400, hist = new Float64Array(bins);
  for (let i = 0; i < d.length; i++) hist[Math.min(bins - 1, (d[i] / top * bins) | 0)]++;
  let total = 0, sum = 0; for (let i = 0; i < bins; i++) { total += hist[i]; sum += i * hist[i]; }
  let n0 = 0, s0 = 0, best = 0, lo = bins / 4, hi = bins / 4;
  for (let t = 0; t < bins - 1; t++) {
    n0 += hist[t]; s0 += t * hist[t];
    if (!n0 || n0 === total) continue;
    const gap = s0 / n0 - (sum - s0) / (total - n0), v = n0 * (total - n0) * gap * gap;
    if (v > best * (1 + 1e-9)) { best = v; lo = hi = t + 1; } else if (v >= best * (1 - 1e-9)) hi = t + 1;
  }
  return (lo + hi) / 2 / bins * top;
}

/** The strength of the colour edge at each pixel. */
function edges(planes, w, h) {
  const g = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    let s = 0;
    for (let c = 0; c < 3; c++) {
      const p = planes[c];
      const gx = (p[i - w + 1] + 2 * p[i + 1] + p[i + w + 1] - p[i - w - 1] - 2 * p[i - 1] - p[i + w - 1]) / 8;
      const gy = (p[i + w - 1] + 2 * p[i + w] + p[i + w + 1] - p[i - w - 1] - 2 * p[i - w] - p[i - w + 1]) / 8;
      s += (gx * gx + gy * gy) * (c ? 2 : 1);
    }
    g[i] = Math.sqrt(s);
  }
  return g;
}

/** On a plain backdrop grain is the part's own, even where its colour is the backdrop's: such pixels count as part. */
function grainy(d, grad, thr, w, h) {
  const tex = Float32Array.from(grad, Math.sqrt);
  smooth(tex, w, h, 6);
  const edge = [], band = Math.max(4, Math.round(0.02 * Math.max(w, h)));
  for (let y = 2; y < h - 2; y += 3) for (let x = 2; x < w - 2; x += 3) if (x <= band || x >= w - 1 - band || y <= band || y >= h - 1 - band) edge.push(tex[y * w + x]);
  edge.sort((a, b) => a - b);
  const most = Math.max(1.2, 2 * (edge[Math.floor(edge.length * 0.95)] ?? 0));
  for (let i = 0; i < w * h; i++) if (tex[i] > most && d[i] <= thr) d[i] = thr * 1.05;
}

/** Steps (4-connected) from each pixel to the nearest one of the other side. */
function depth(mask, w, h) {
  const n = w * h, d = new Int32Array(n).fill(1 << 20);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, m = mask[i];
    if ((x && mask[i - 1] !== m) || (x < w - 1 && mask[i + 1] !== m) || (y && mask[i - w] !== m) || (y < h - 1 && mask[i + w] !== m)) d[i] = 0;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x) d[i] = Math.min(d[i], d[i - 1] + 1); if (y) d[i] = Math.min(d[i], d[i - w] + 1); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) d[i] = Math.min(d[i], d[i + 1] + 1); if (y < h - 1) d[i] = Math.min(d[i], d[i + w] + 1); }
  return d;
}

/**
 * Within `reach` pixels of the first guess, the line between part and background is settled again: both sides grow from what is sure,
 * over weak edges first, so that they meet on the strong one. A pixel far from the guess is sure; so is one nearer whose colour is
 * plainly its side's (that keeps a thin web from being swallowed).
 */
function settle(mask, d, thr, grad, w, h, reach) {
  const n = w * h, away = depth(mask, w, h), side = new Int8Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (away[i] >= reach || (away[i] >= 2 && (mask[i] ? d[i] > thr * 2.2 : d[i] < thr * 0.3))) side[i] = mask[i];
  seedBare(mask, side, away, w, h);
  const levels = 1024, queues = Array.from({ length: levels }, () => []), queued = new Uint8Array(n);
  let top = 0; for (let i = 0; i < n; i++) if (grad[i] > top) top = grad[i];
  const level = (i) => Math.min(levels - 1, (Math.sqrt(grad[i] / (top || 1)) * (levels - 1)) | 0);
  const near = [-1, 1, -w, w];
  const push = (i, from) => { if (i < 0 || i >= n || side[i] >= 0 || queued[i]) return; queued[i] = 1 + from; queues[Math.max(level(i), current)].push(i); };
  let current = 0;
  for (let i = 0; i < n; i++) if (side[i] >= 0) for (const s of near) push(i + s, side[i]);
  for (current = 0; current < levels; current++) {
    const q = queues[current];
    for (let k = 0; k < q.length; k++) { const i = q[k]; side[i] = queued[i] - 1; for (const s of near) push(i + s, side[i]); }
    q.length = 0;
  }
  for (let i = 0; i < n; i++) if (side[i] < 0) side[i] = mask[i];
  return Uint8Array.from(side);
}

/** The 4-connected regions of one value of a mask, each as its pixels. */
function regions(mask, w, h, value) {
  const n = w * h, seen = new Uint8Array(n), out = [];
  for (let i = 0; i < n; i++) {
    if (mask[i] !== value || seen[i]) continue;
    const list = [i]; seen[i] = 1;
    for (let k = 0; k < list.length; k++) {
      const j = list[k], x = j % w;
      for (const s of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (s >= 0 && s < n && !seen[s] && mask[s] === value) { seen[s] = 1; list.push(s); }
    }
    out.push(list);
  }
  return out;
}

/** A region too small to hold anything sure (a small hole, a thin finger) is sure at its own middle: without that it would be swallowed. */
function seedBare(mask, side, away, w, h) {
  for (const value of [0, 1]) for (const list of regions(mask, w, h, value)) {
    if (list.length < 30) continue;
    let deepest = 0, sure = false;
    for (const i of list) { if (side[i] >= 0) { sure = true; break; } if (away[i] > deepest) deepest = away[i]; }
    if (!sure && deepest >= 2) for (const i of list) if (away[i] >= deepest - 1) side[i] = value;
  }
}

/**
 * A shadow is the background with less light on it: the same colour, only darker, and not as dark as the part. Where the part has
 * a much darker (or differently coloured) body, shadow-like pixels reached from the background are given back to it.
 */
function unshadow(mask, planes, back, w, h) {
  const n = w * h, like = new Uint8Array(n);
  let inMask = 0, shade = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!mask[i]) continue;
    inMask++;
    const bg = back.map((p) => p[i]);
    const k = planes[0][i] / Math.max(1, bg[0]);
    if (k > 0.4 && k < 0.95 && Math.hypot(planes[1][i] - k * bg[1], planes[2][i] - k * bg[2]) < 5) { like[i] = 1; shade++; }
  }
  if (shade < inMask * 0.02 || shade > inMask * 0.45) return null; // none to speak of, or the part itself looks like this
  const out = mask.slice(), queue = [];
  for (let i = 0; i < n; i++) if (like[i] && (!mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w])) { out[i] = 0; queue.push(i); }
  for (let k = 0; k < queue.length; k++) for (const s of [queue[k] - 1, queue[k] + 1, queue[k] - w, queue[k] + w]) if (out[s] && like[s]) { out[s] = 0; queue.push(s); }
  return queue.length > inMask * 0.02 ? out : null;
}

/** Marching squares over a mask: every crossing lies on one grid edge shared by two cells, so every loop closes. */
function contours(mask, w, h) {
  const next = new Map();
  const cross = (i, j) => i * 2 + (j - i === 1 ? 0 : 1);
  const link = (a, b) => { (next.get(a) || next.set(a, []).get(a)).push(b); (next.get(b) || next.set(b, []).get(b)).push(a); };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const a = y * w + x, b = a + 1, c = a + w + 1, d = a + w;
    const A = mask[a], B = mask[b], C = mask[c], D = mask[d];
    if (A === B && B === C && C === D) continue;
    const e = [];
    if (A !== B) e.push(cross(a, b));
    if (B !== C) e.push(cross(b, c));
    if (C !== D) e.push(cross(d, c));
    if (D !== A) e.push(cross(a, d));
    if (e.length === 2) link(e[0], e[1]);
    else if (A) { link(e[0], e[1]); link(e[2], e[3]); } else { link(e[0], e[3]); link(e[1], e[2]); }
  }
  const loops = [], seen = new Set();
  const point = (key) => { const i = key >> 1, x = i % w, y = (i / w) | 0; return key & 1 ? [x, y + 0.5] : [x + 0.5, y]; };
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    for (let k = start; k !== undefined && !seen.has(k); k = next.get(k).find((n) => !seen.has(n))) { seen.add(k); loop.push(point(k)); }
    if (loop.length > 8) loops.push(loop);
  }
  return loops;
}

export const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
export const length = (p) => { let t = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; t += Math.hypot(q[0] - p[i][0], q[1] - p[i][1]); } return t; };

export const inPoly = (pt, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < a[0] + (pt[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
};

/** The part's outline and its holes: the loop round `click`, or the largest. */
function pickPart(loops, frame, click, through, atEdge) {
  const all = loops.map((p) => ({ p, a: Math.abs(area(p)) })).filter((l) => l.a >= 28);
  // a small loop is a hole if it is round or compact, or shows the background through it; specks of glare and grain do neither
  const big = all.filter((l) => l.a >= frame * 0.0006 || 4 * Math.PI * l.a / length(l.p) ** 2 > 0.6 || (l.a >= 40 && through(l.p)));
  for (const l of big) l.parents = big.filter((o) => o !== l && o.a > l.a && inPoly(l.p[0], o.p));
  const solids = big.filter((l) => l.parents.length % 2 === 0 && l.a >= frame * 0.0006);
  let outer = click && solids.filter((l) => inPoly(click, l.p)).sort((a, b) => a.a - b.a)[0];
  // a shape running along the picture's own edge is mostly backdrop (a shaded corner): another, clear of it, is the part
  if (!outer) {
    const clear = solids.filter((l) => !(l.parents.length === 0 && atEdge(l.p) > 0.25) && l.a >= frame * 0.004);
    outer = (clear.length ? clear : solids).sort((a, b) => b.a - a.a)[0];
  }
  if (!outer) return null;
  return [outer.p, ...big.filter((l) => l.parents.length === outer.parents.length + 1 && l.parents.includes(outer)).map((l) => l.p)];
}

/** A closed loop as points `step` apart along it. */
export function resample(loop, step, most = 4000) {
  const len = [0];
  for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = len[loop.length], n = Math.max(24, Math.min(most, Math.round(total / step)));
  const out = [];
  for (let k = 0, i = 0; k < n; k++) {
    const s = k * total / n; while (len[i + 1] < s) i++;
    const a = loop[i], b = loop[(i + 1) % loop.length], t = (s - len[i]) / (len[i + 1] - len[i] || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/** Each point of a loop moved along its normal onto the strongest edge within a few pixels. */
function sharpen(loop, grad, w, h) {
  const p = resample(loop, 1.2), n = p.length, reach = 3.5, dt = 0.5, steps = Math.round(2 * reach / dt) + 1;
  const read = (x, y) => {
    const xi = Math.max(0, Math.min(w - 2, Math.floor(x))), yi = Math.max(0, Math.min(h - 2, Math.floor(y))), fx = x - xi, fy = y - yi, i = yi * w + xi;
    return grad[i] * (1 - fx) * (1 - fy) + grad[i + 1] * fx * (1 - fy) + grad[i + w] * (1 - fx) * fy + grad[i + w + 1] * fx * fy;
  };
  const w4 = Math.min(5, n >> 3) || 1, move = new Array(n), normal = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = p[(i - w4 + n) % n], b = p[(i + w4) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (b[1] - a[1]) / len, ny = -(b[0] - a[0]) / len;
    normal[i] = [nx, ny];
    const v = [];
    for (let k = 0; k < steps; k++) { const t = -reach + k * dt; v.push(read(p[i][0] + nx * t, p[i][1] + ny * t) * (1 - 0.25 * (t / reach) ** 2)); }
    let best = 0; for (let k = 1; k < steps; k++) if (v[k] > v[best]) best = k;
    let t = -reach + best * dt;
    if (best > 0 && best < steps - 1) { const q = v[best - 1] - 2 * v[best] + v[best + 1]; if (q < 0) t += dt * 0.5 * (v[best - 1] - v[best + 1]) / q; }
    else t = 0; // the edge found is not within reach: the point stays
    move[i] = t;
  }
  // a point that jumps unlike its neighbours took some other edge: the middle of five says where
  const out = move.map((_, i) => median([-2, -1, 0, 1, 2].map((d) => move[(i + d + n) % n])));
  return p.map(([x, y], i) => [x + normal[i][0] * out[i], y + normal[i][1] * out[i]]);
}

/**
 * How far each point of each loop may be from the true edge, pixels (`dec_scan_cleanup_trust`): a crisp edge on its own is where it
 * was found; a soft one, one with another edge beside it (a shadow, a bevel) and a faint one are in doubt.
 */
function doubts(loops, grad, w, h) {
  const read = (x, y) => Math.sqrt(grad[Math.max(0, Math.min(h - 1, Math.round(y))) * w + Math.max(0, Math.min(w - 1, Math.round(x)))]);
  const REACH = 6, STEP = 0.5, mid = REACH / STEP;
  const strengths = loops.flatMap((p) => p.map(([x, y]) => read(x, y))).sort((a, b) => a - b), usual = strengths[strengths.length >> 1] || 1;
  return loops.map((p) => {
    const n = p.length, raw = p.map(([x, y], i) => {
      const a = p[(i - 4 + n) % n], b = p[(i + 4) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / len, ny = -(b[0] - a[0]) / len;
      const v = [];
      for (let k = -mid; k <= mid; k++) v.push(read(x + nx * k * STEP, y + ny * k * STEP));
      const peak = Math.max(v[mid - 1], v[mid], v[mid + 1]) || 1e-9;
      let lo = mid, hi = mid, other = 0;
      while (lo > 0 && v[lo - 1] > 0.5 * peak) lo--;
      while (hi < v.length - 1 && v[hi + 1] > 0.5 * peak) hi++;
      // another edge beyond a dip: how near as strong it is
      for (const [from, way] of [[lo, -1], [hi, 1]]) for (let k = from + way; k > 0 && k < v.length - 1; k += way) if (v[k] >= v[k - 1] && v[k] >= v[k + 1] && v[k] > 0.6 * peak) other = Math.max(other, Math.min(1, v[k] / peak));
      const soft = Math.max(0, (hi - lo) * STEP - 3), faint = Math.max(0, 1 - peak / (0.5 * usual));
      return Math.min(4, soft / 2 + 1.5 * Math.max(0, other - 0.6) / 0.4 * 0.5 + 2 * faint);
    });
    return raw.map((_, i) => median([-3, -2, -1, 0, 1, 2, 3].map((d) => raw[(i + d + n) % n])));
  });
}

/** Which pixels a depth reading says stand up from what the part lies on: nearer than the plane through the picture's rim. */
function standing(depth, w, h) {
  const band = Math.round(0.06 * Math.min(w, h)), at = [];
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) if (x < band || y < band || x >= w - band || y >= h - band) at.push([x / w, y / h, depth[y * w + x]]);
  let c = [0, 0, 0], use = at;
  for (let it = 0; it < 4; it++) {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], g = [0, 0, 0];
    for (const [x, y, z] of use) { const v = [1, x, y]; for (let i = 0; i < 3; i++) { g[i] += v[i] * z; for (let j = 0; j < 3; j++) A[i][j] += v[i] * v[j]; } }
    c = solve(A, g) ?? c;
    const off = at.map(([x, y, z]) => Math.abs(z - c[0] - c[1] * x - c[2] * y)), lim = 2 * [...off].sort((a, b) => a - b)[off.length >> 1] + 1e-6;
    use = at.filter((_, i) => off[i] <= lim);
  }
  const e = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) e[y * w + x] = Math.max(0, depth[y * w + x] - c[0] - c[1] * x / w - c[2] * y / h);
  // (half of nearly the highest: a few stray high points do not set the level)
  const high = Float32Array.from(e).sort()[Math.floor(0.97 * e.length)];
  return Uint8Array.from(e, (v) => (v > 0.5 * high ? 1 : 0));
}

/** A mask grown by `by` pixels. */
function grown(mask, w, h, by) {
  let out = mask;
  for (let n = 0; n < by; n++) { const a = out; out = a.slice(); for (let i = w; i < w * h - w; i++) if (!a[i] && (a[i - 1] || a[i + 1] || a[i - w] || a[i + w])) out[i] = 1; }
  return out;
}

/** How much two readings of which pixels are the part have in common, of all either has. */
function shared(loops, up, w, h) {
  const inside = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const cuts = [];
    for (const loop of loops) for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; if ((a[1] > y) !== (b[1] > y)) cuts.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) for (let x = Math.max(0, Math.ceil(cuts[k])); x <= Math.min(w - 1, cuts[k + 1]); x++) inside[y * w + x] = 1;
  }
  let both = 0, either = 0;
  for (let i = 0; i < w * h; i++) { if (inside[i] && up[i]) both++; if (inside[i] || up[i]) either++; }
  return both / (either || 1);
}

/** The loops of the part in a photo (outline first), photo pixels; null when nothing stands out from the background. */
export function findLoops(data, w, h, { click = null, factor = 1, depth = null } = {}) {
  const fine = planesOf(data, w, h, 1), soft = planesOf(data, w, h, 2);
  const model = background(soft, w, h);
  const back = surface(soft, w, h, model);
  const d = unlike(soft, w, h, model, back);
  const thr = back.plain ? Math.min(6, Math.max(4, otsu(d) * factor)) : Math.max(4, otsu(d) * factor);
  const first = new Uint8Array(w * h);
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) first[y * w + x] = d[y * w + x] > thr ? 1 : 0;
  const grad = edges(fine, w, h);
  if (back.plain) {
    grainy(d, grad, thr, w, h);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) if (d[y * w + x] > thr) first[y * w + x] = 1;
  }
  const reach = Math.max(6, Math.round(0.012 * Math.max(w, h)));
  let sharpD = null; // (the less smoothed picture, so a small hole is not mostly its blurred rim; made only if asked)
  // how unlike the background the middle of what a loop holds is, against the threshold (1 and over: part, near 0: background)
  const shows = (loop) => {
    const v = [], ys = loop.map((q) => q[1]);
    for (let y = Math.ceil(Math.min(...ys)); y <= Math.floor(Math.max(...ys)); y++) {
      const cuts = [];
      for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; if ((a[1] > y) !== (b[1] > y)) cuts.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
      cuts.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k += 2) for (let x = Math.ceil(cuts[k] + 1); x <= cuts[k + 1] - 1; x++) v.push((sharpD ??= unlike(fine, w, h, model, back))[y * w + x]);
    }
    return v.length > 3 ? v.sort((a, b) => a - b)[v.length >> 2] / thr : 1; // (the lower quarter: a small hole is mostly its blurred rim)
  };
  const outline = (guess) => {
    const mask = guess.slice();
    for (let x = 0; x < w; x++) mask[x] = mask[w + x] = mask[(h - 1) * w + x] = mask[(h - 2) * w + x] = 0;
    for (let y = 0; y < h; y++) mask[y * w] = mask[y * w + 1] = mask[y * w + w - 1] = mask[y * w + w - 2] = 0;
    const loops = pickPart(contours(mask, w, h), w * h, click, (loop) => shows(loop) < 0.6, (loop) => loop.filter(([x, y]) => x < 3 || y < 3 || x > w - 4 || y > h - 4).length / loop.length);
    return loops && loops.map((l) => sharpen(l, grad, w, h));
  };
  // Several readings of which pixels are the part; the one whose edge lies best on edges in the picture is taken.
  const plain = outline(settle(first, d, thr, grad, w, h, reach));
  const lit = unshadow(first, soft, back.bg, w, h);
  const tries = [[plain, 1]];
  if (lit) tries.push([outline(settle(lit, d, thr, grad, w, h, reach)), 1.08]);
  let best = null, score = -1, worst = 0;
  const size = (loops) => Math.abs(area(loops[0]));
  for (const [loops, need] of tries) {
    if (!loops) continue;
    const { score: s, ragged } = onEdge(loops, grad, w, h);
    if (best && plain && loops !== plain && (size(loops) < 0.7 * size(plain) || size(loops) > 3 * size(plain))) continue;
    if (s > score * need) { best = loops; score = s; worst = ragged; }
  }
  // A depth reading knows a shadow from the thing that casts it (`dec_scan_depth_shadow`). Where it and the colours disagree, the colours
  // are read again without what it says lies flat. It only says which side is part: the edge is still found in the picture itself, and the
  // second reading is taken only if the two then agree well (a part the model cannot see changes nothing).
  let deeper = false;
  if (depth && best) {
    const up = standing(depth, w, h), had = shared(best, up, w, h);
    if (had < 0.95) {
      const near = grown(up, w, h, 2);
      const again = outline(settle(Uint8Array.from(lit ?? first, (v, i) => (v && near[i] ? 1 : 0)), d, thr, grad, w, h, reach));
      const now = again ? shared(again, up, w, h) : 0;
      if (now > 0.945 && now > had + 0.01) { best = again; worst = onEdge(again, grad, w, h).ragged; deeper = true; }
    }
  }
  // A darker patch of the part's own surface can pass for a hole. A real hole shows the background through it, or its rim is as sharp
  // as the part's own outline (or nearly, and runs clean). A patch of surface has none of these.
  if (best) {
    const rim = onEdge([best[0]], grad, w, h).strength;
    const real = (loop) => {
      if (shows(loop) < 0.45) return true;
      const e = onEdge([loop], grad, w, h);
      return e.strength >= 0.86 * rim || (e.ragged <= 0.08 && e.strength >= 0.7 * rim);
    };
    best = best.filter((loop, i) => !i || real(loop));
  }
  // an edge that wanders is one the picture hardly shows: the part is nearly the colour of what it lies on
  return best && Object.assign(best, { ragged: worst, doubt: doubts(best, grad, w, h), deeper });
}

/** How well a set of loops lies on edges: the middle strength under them, less for a ragged run. */
function onEdge(loops, grad, w, h) {
  const v = [];
  let ragged = 0, all = 0;
  for (const loop of loops) {
    const n = loop.length;
    for (let i = 0; i < n; i++) {
      const [x, y] = loop[i];
      v.push(Math.sqrt(grad[Math.max(0, Math.min(h - 1, Math.round(y))) * w + Math.max(0, Math.min(w - 1, Math.round(x)))]));
      const a = loop[(i - 4 + n) % n], c = loop[(i + 4) % n];
      const turn = Math.abs(Math.atan2((x - a[0]) * (c[1] - y) - (y - a[1]) * (c[0] - x), (x - a[0]) * (c[0] - x) + (y - a[1]) * (c[1] - y)));
      if (turn > 0.6) ragged++;
      all++;
    }
  }
  v.sort((a, b) => a - b);
  const mean = (v[v.length >> 2] + v[v.length >> 1] + v[v.length >> 3]) / 3; // the weaker stretches tell the readings apart
  return { score: mean * (1 - ragged / all) ** 3, ragged: ragged / all, strength: v[v.length >> 1] };
}
