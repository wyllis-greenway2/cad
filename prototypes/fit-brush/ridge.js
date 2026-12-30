// The ridge mode: one drag along a ridge (or a groove). The surface on each side of the drag is fitted as its own smooth sheet, and the two
// are carried on until they meet, so the spine is where they cross and bumps along the crest do not decide it. No page, no library.
import { add, cross, dot, sub, unit } from "./fit.js";

/** Weighted least squares (Gaussian elimination); null when there is no one answer. */
function least(rows, target, w) {
  const n = rows[0].length, m = Array.from({ length: n }, () => Array(n + 1).fill(0));
  rows.forEach((t, i) => {
    for (let j = 0; j < n; j++) { for (let k = 0; k < n; k++) m[j][k] += w[i] * t[j] * t[k]; m[j][n] += w[i] * t[j] * target[i]; }
  });
  const hold = m[0][0] * 1e-4;
  for (let j = 1; j < n; j++) if (j !== 4) m[j][j] += hold; // (all but the height and the slope are held back a little)
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(m[i][c]) > Math.abs(m[p][c])) p = i;
    if (Math.abs(m[p][c]) < 1e-12) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let i = 0; i < n; i++) if (i !== c) { const k = m[i][c] / m[c][c]; for (let j = c; j <= n; j++) m[i][j] -= k * m[c][j]; }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/** The dragged line, its points `step` apart and its shake taken out. */
export function steady(path, step) {
  const out = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const a = out[out.length - 1], d = sub(path[i], a), far = Math.hypot(...d);
    for (let k = 1; k * step <= far; k++) out.push(add(a, d, (k * step) / far));
  }
  let line = out;
  for (let round = 0; round < 12; round++) line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : [0, 1, 2].map((k) => 0.25 * line[i - 1][k] + 0.5 * p[k] + 0.25 * line[i + 1][k])));
  return line;
}

// how a side's height varies: along the line (u) as a cubic, across (x) as a straight slope with a little bend
const terms = (u, x) => [1, u, u * u, u * u * u, x, x * u, x * u * u, x * x, x * x * u];
const value = (s, u, x) => terms(u, x).reduce((sum, t, i) => sum + t * s[i], 0);

/**
 * Works the drag `path` over `mesh`. `radius`: how far to each side, mm; `strength` 0 to 1; `round`: how round the join is, mm (0 crisp).
 * Returns what moved and how the sides stood, or null with why.
 */
export function ridge(mesh, facing, path, { radius, strength, round = 0 }) {
  const line = steady(path, radius / 4);
  if (line.length < 4) return { why: "drag further along the ridge" };
  const last = line.length - 1;
  const along = line.map((_, i) => unit(sub(line[Math.min(last, i + 2)], line[Math.max(0, i - 2)])));

  // each point near the line: the nearest place on it
  const near = [];
  mesh.points.forEach((p, v) => {
    let best = Infinity, at = 0, part = 0;
    for (let i = 0; i < last; i++) {
      const d = sub(line[i + 1], line[i]), t = Math.max(0, Math.min(1, dot(sub(p, line[i]), d) / (dot(d, d) || 1))), far = Math.hypot(...sub(p, add(line[i], d, t)));
      if (far < best) { best = far; at = i; part = t; }
    }
    if (best < radius) near.push({ v, at, part, far: best });
  });
  if (near.length < 30) return { why: "too few points here: make the brush larger" };

  // the way "up" at each place: the facing of all that is round it, so the two sides count alike
  const up = line.map(() => [0, 0, 0]);
  for (const q of near) for (let i = Math.max(0, q.at - 6); i <= Math.min(last, q.at + 6); i++) up[i] = add(up[i], facing[q.v]);
  const n = up.map((s, i) => unit(add(s, along[i], -dot(s, along[i])))), across = n.map((d, i) => unit(cross(along[i], d)));

  for (const q of near) {
    const i = q.at, j = i + 1, mix = (a, b) => [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * q.part);
    q.origin = mix(line[i], line[j]);
    q.n = unit(mix(n[i], n[j])); q.across = unit(mix(across[i], across[j]));
    const d = sub(mesh.points[q.v], q.origin);
    q.x = dot(d, q.across); q.z = dot(d, q.n); q.u = ((i + q.part) / last) * 2 - 1;
  }
  const use = near.filter((q) => dot(facing[q.v], q.n) > -0.2); // (not the far side of a thin wall)

  // the spine's place across the line, a gentle curve along it; first taken as the line dragged
  let spine = [0, 0, 0, 0];
  const spineAt = (u) => spine[0] + spine[1] * u + spine[2] * u * u + spine[3] * u * u * u;
  let sides = null, convex = true;
  const gap = radius * 0.18 + round; // (the crest is left out of the fit: it is what is being remade)
  for (let pass = 0; pass < 4; pass++) {
    sides = [-1, 1].map((side) => {
      const mine = use.filter((q) => side * (q.x - spineAt(q.u)) > gap);
      if (mine.length < 12) return null;
      let w = mine.map(() => 1), s = null;
      for (let k = 0; k < 4; k++) {
        s = least(mine.map((q) => terms(q.u, q.x / radius)), mine.map((q) => q.z), w);
        if (!s) return null;
        const miss = mine.map((q) => Math.abs(q.z - value(s, q.u, q.x / radius)));
        const typical = [...miss].sort((a, b) => a - b)[miss.length >> 1] * 2.5 + 0.05;
        w = miss.map((m) => (m < typical ? 1 : typical / m));
      }
      return s;
    });
    if (!sides[0] || !sides[1]) return { why: "one side of the drag has too little surface: drag along the crest itself" };
    // where the two cross, place by place
    const stations = [], found = [];
    for (let k = 0; k <= 20; k++) {
      const u = k / 10 - 1;
      let x = spineAt(u);
      for (let step = 0; step < 12; step++) {
        const f = (at) => value(sides[0], u, at / radius) - value(sides[1], u, at / radius), slope = (f(x + 0.01) - f(x - 0.01)) / 0.02;
        if (Math.abs(slope) < 0.08) { x = NaN; break; } // (the sides run nearly as one: there is no ridge to find)
        x -= f(x) / slope;
      }
      if (Math.abs(x) < radius * 0.6) { stations.push([1, u, u * u, u * u * u]); found.push(x); }
    }
    if (found.length < 8) return { why: "no two sides meeting here: this looks like one surface" };
    spine = least(stations, found, found.map(() => 1)) ?? spine;
    const s = (side) => (value(sides[side], 0, (spineAt(0) + 0.5) / radius) - value(sides[side], 0, (spineAt(0) - 0.5) / radius));
    convex = s(0) > s(1); // (the side before the spine climbs faster than the side after it: a ridge; else a groove)
  }

  const height = (u, x) => {
    const a = value(sides[0], u, x / radius), b = value(sides[1], u, x / radius), sign = convex ? 1 : -1;
    if (round <= 0.01) return sign * Math.min(sign * a, sign * b);
    const h = Math.max(0, 1 - Math.abs(a - b) / round); // (a smooth meeting of the two, `round` high)
    return sign * (Math.min(sign * a, sign * b) - (h * h * round) / 4);
  };
  // half a triangle's side, to bring a row of points onto the spine itself
  let edge = 0, edges = 0;
  for (const q of use) for (const j of mesh.next[q.v]) { edge += Math.hypot(...sub(mesh.points[j], mesh.points[q.v])); edges++; }
  const snap = (0.55 * edge) / (edges || 1);

  const moved = [];
  let most = 0;
  for (const q of use) {
    const fade = (d, from) => { const t = Math.min(1, Math.max(0, (1 - d) / (1 - from))); return t * t * (3 - 2 * t); };
    const share = strength * fade(q.far / radius, 0.6) * fade(Math.abs(q.u), 0.9);
    if (share <= 0) continue;
    const at = spineAt(q.u), x = round <= 0.01 && Math.abs(q.x - at) < snap ? at : q.x;
    const to = add(add(mesh.points[q.v], q.across, x - q.x), q.n, height(q.u, x) - q.z);
    const step = sub(to, mesh.points[q.v]), far = Math.hypot(...step);
    if (far > radius * 0.5) continue;
    moved.push([q.v, mesh.points[q.v]]);
    mesh.points[q.v] = add(mesh.points[q.v], step, share);
    most = Math.max(most, share * far);
  }
  return { moved, most, convex };
}
