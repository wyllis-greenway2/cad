// The surfaces the brush can settle a patch onto, each fitted to weighted points: flat, cylinder, ball, and a curved sheet (a cubic
// height over the patch's own plane). Plain numbers only, no page and no library, so it can be run in Node.

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Solves a small square system (rows of `m`, right side `r`); null when it has no one answer. */
function solve(m, r) {
  const n = r.length, a = m.map((row, i) => [...row, r[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(a[i][c]) > Math.abs(a[p][c])) p = i;
    if (Math.abs(a[p][c]) < 1e-10) return null;
    [a[c], a[p]] = [a[p], a[c]];
    for (let i = 0; i < n; i++) if (i !== c) { const k = a[i][c] / a[c][c]; for (let j = c; j <= n; j++) a[i][j] -= k * a[c][j]; }
  }
  return a.map((row, i) => row[n] / row[i]);
}

/** Weighted least squares of `target` on the `terms` of each point. */
function least(terms, target, w, ridge = 0) {
  const n = terms[0].length, m = Array.from({ length: n }, () => Array(n).fill(0)), r = Array(n).fill(0);
  for (let i = 0; i < terms.length; i++) {
    const t = terms[i];
    for (let j = 0; j < n; j++) { r[j] += w[i] * t[j] * target[i]; for (let k = 0; k < n; k++) m[j][k] += w[i] * t[j] * t[k]; }
  }
  for (let j = 3; j < n; j++) m[j][j] += ridge * m[0][0]; // (the higher terms are held back a little)
  return solve(m, r);
}

/** The directions of a symmetric 3x3, smallest spread first (Jacobi turns). */
function directions(m) {
  const a = m.map((r) => [...r]), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 12; sweep++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-15) continue;
      const th = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]), c = Math.cos(th), s = Math.sin(th);
      for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
    }
  }
  return [0, 1, 2].sort((i, j) => a[i][i] - a[j][j]).map((i) => [v[0][i], v[1][i], v[2][i]]);
}

function frame(points, w) {
  let total = 0, mid = [0, 0, 0];
  points.forEach((p, i) => { total += w[i]; mid = add(mid, p, w[i]); });
  mid = mid.map((x) => x / total);
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  points.forEach((p, i) => { const d = sub(p, mid); for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) m[j][k] += w[i] * d[j] * d[k]; });
  const [n, v, u] = directions(m);
  return { mid, n, u, v };
}

// Each fitter answers with `near(point)`: the point of the fitted surface that the point goes to; or null.
function flat(points, normals, w) {
  const { mid, n } = frame(points, w);
  return { params: 3, near: (p) => add(p, n, -dot(sub(p, mid), n)) };
}

function ball(points, normals, w) {
  const { mid } = frame(points, w), q = points.map((p) => sub(p, mid));
  const s = least(q.map((p) => [1, p[0], p[1], p[2]]), q.map((p) => dot(p, p)), w);
  if (!s) return null;
  const c = [s[1] / 2, s[2] / 2, s[3] / 2], radius = Math.sqrt(Math.max(0, s[0] + dot(c, c))), centre = add(mid, c);
  if (!(radius > 0 && radius < 1e4)) return null;
  return { params: 4, radius, near: (p) => add(centre, unit(sub(p, centre)), radius) };
}

function cylinder(points, normals, w) {
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  normals.forEach((d, i) => { for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) m[j][k] += w[i] * d[j] * d[k]; });
  const [axis] = directions(m), a = unit(cross(axis, Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), b = cross(axis, a);
  const { mid } = frame(points, w);
  const q = points.map((p) => { const d = sub(p, mid); return [dot(d, a), dot(d, b)]; });
  const s = least(q.map(([x, y]) => [1, x, y]), q.map(([x, y]) => x * x + y * y), w);
  if (!s) return null;
  const cx = s[1] / 2, cy = s[2] / 2, radius = Math.sqrt(Math.max(0, s[0] + cx * cx + cy * cy));
  if (!(radius > 0 && radius < 1e4)) return null;
  const centre = add(add(mid, a, cx), b, cy);
  return { params: 5, radius, near: (p) => {
    const d = sub(p, centre), along = dot(d, axis), out = unit(add(d, axis, -along));
    return add(add(centre, axis, along), out, radius);
  } };
}

function sheet(points, normals, w) {
  const { mid, n, u, v } = frame(points, w);
  const local = points.map((p) => { const d = sub(p, mid); return [dot(d, u), dot(d, v), dot(d, n)]; });
  const size = Math.max(...local.map(([x, y]) => Math.hypot(x, y))) || 1;
  const terms = (x, y) => [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y, x * y * y, y * y * y];
  const s = least(local.map(([x, y]) => terms(x / size, y / size)), local.map((l) => l[2]), w, 1e-3);
  if (!s) return null;
  return { params: 10, near: (p) => {
    const d = sub(p, mid), x = dot(d, u), y = dot(d, v);
    const h = terms(x / size, y / size).reduce((sum, t, i) => sum + t * s[i], 0);
    return add(add(add(mid, u, x), v, y), n, h);
  } };
}

export const KINDS = { flat, cylinder, ball, sheet };
/** how each is named to the person */
export const NAMES = { flat: "flat", cylinder: "cylinder", ball: "ball", sheet: "curved sheet" };

/** A surface of one kind fitted so that stray bumps count for little: fitted, then fitted again with far points weighted down. */
function sturdy(kind, points, normals, w) {
  let weights = w, shape = null, off = 0;
  for (let round = 0; round < 4; round++) {
    shape = KINDS[kind](points, normals, weights);
    if (!shape) return null;
    const miss = points.map((p) => Math.hypot(...sub(p, shape.near(p))));
    const typical = [...miss].sort((a, b) => a - b)[miss.length >> 1] * 2.5 + 0.05;
    weights = w.map((x, i) => x * (miss[i] < typical ? 1 : typical / miss[i]));
    let sum = 0, total = 0;
    miss.forEach((m, i) => { const c = Math.min(m, 3 * typical); sum += w[i] * c * c; total += w[i]; });
    off = Math.sqrt(sum / total);
  }
  return { ...shape, kind, off };
}

/** `want`: one of KINDS, or "auto": the simplest kind that is nearly as close as the closest one. */
export function fit(points, normals, w, want = "auto") {
  if (points.length < 12) return null;
  if (want !== "auto") return sturdy(want, points, normals, w);
  const found = ["flat", "ball", "cylinder", "sheet"].map((k) => sturdy(k, points, normals, w)).filter(Boolean);
  const best = Math.min(...found.map((f) => f.off));
  return found.find((f) => f.off <= best * 1.2 + 0.03) ?? null;
}
