// A hyperbola's numbers, from points that lie on it (`dec_exact_curve_edges`). The kernel's build here does not bind `gp_Hypr` (an ellipse's `gp_Elips` is bound), so the numbers are fitted to points the kernel put on the curve: a conic through them, taken apart into its centre, its real axis and the two radii. The points are exact (the kernel's own `pointAt`), so the fit is to about 1e-9; `residual` says how well.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

/** The eigenvalues and vectors (columns) of a symmetric matrix, by Jacobi's rotations. */
function jacobi(M) {
  const n = M.length;
  const A = M.map((r) => [...r]);
  const V = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - s * y; A[k][q] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - s * y; A[q][k] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - s * y; V[k][q] = s * x + c * y; }
    }
  }
  return { values: A.map((r, i) => r[i]), vectors: V };
}

/**
 * The hyperbola through `pts` (3D points in one plane with normal `n`): `{ centre, x, y, n, major, minor, first, last, residual }`, its real axis `x` pointing to the branch the points are on, `y = n x x`, the points as `centre + major cosh t x + minor sinh t y`
 * (`first` and `last` the `t` of the first and the last point); null when the points are not on a hyperbola.
 */
export function fitHyperbola(pts, n) {
  const nn = unit(n);
  const ex = unit(Math.abs(nn[0]) < 0.9 ? cross(nn, [1, 0, 0]) : cross(nn, [0, 1, 0]));
  const ey = cross(nn, ex);
  const o = pts[0];
  const q = pts.map((p) => [dot(sub(p, o), ex), dot(sub(p, o), ey)]);
  const scale = Math.max(...q.map(([x, y]) => Math.hypot(x, y))) || 1;
  const z = q.map(([x, y]) => [x / scale, y / scale]);
  const M = Array.from({ length: 6 }, () => new Array(6).fill(0));
  for (const [x, y] of z) { const r = [x * x, x * y, y * y, x, y, 1]; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) M[i][j] += r[i] * r[j]; }
  const { values, vectors } = jacobi(M);
  let lo = 0; for (let i = 1; i < 6; i++) if (values[i] < values[lo]) lo = i;
  const [A, B, C, D, E, F] = vectors.map((r) => r[lo]);
  const det = 4 * A * C - B * B; // (a hyperbola: negative)
  if (!(det < 0)) return null;
  const cx = (B * E - 2 * C * D) / det, cy = (B * D - 2 * A * E) / det;
  const F2 = F + (D * cx + E * cy) / 2;
  const { values: lam, vectors: W } = jacobi([[A, B / 2], [B / 2, C]]);
  const k = lam.findIndex((l) => -F2 / l > 0); // the real axis: the direction on which the curve meets the axis
  if (k < 0) return null;
  const a2 = -F2 / lam[k], b2 = F2 / lam[1 - k];
  if (!(a2 > 0) || !(b2 > 0)) return null;
  let xd = [W[0][k], W[1][k]];
  const mean = z.reduce((s, p) => [s[0] + p[0] / z.length, s[1] + p[1] / z.length], [0, 0]);
  if ((mean[0] - cx) * xd[0] + (mean[1] - cy) * xd[1] < 0) xd = [-xd[0], -xd[1]];
  const yd = [-xd[1], xd[0]]; // (n x x, in the plane's own axes)
  const major = Math.sqrt(a2) * scale, minor = Math.sqrt(b2) * scale;
  const world = (u) => [u[0] * ex[0] + u[1] * ey[0], u[0] * ex[1] + u[1] * ey[1], u[0] * ex[2] + u[1] * ey[2]];
  const centre = [0, 1, 2].map((i) => o[i] + world([cx * scale, cy * scale])[i]);
  const x = world(xd), y = world(yd);
  let residual = 0;
  const ts = pts.map((p) => { const d = sub(p, centre); const u = dot(d, x) / major, v = dot(d, y) / minor; residual = Math.max(residual, Math.abs(u * u - v * v - 1)); return Math.asinh(v); });
  return { centre, x, y, n: nn, major, minor, first: ts[0], last: ts[ts.length - 1], residual };
}
