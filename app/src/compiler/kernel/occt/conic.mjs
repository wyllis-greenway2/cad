// A hyperbola's numbers in closed form (`dec_exact_curve_edges`). The kernel's build here does not bind `gp_Hypr`, but it does give the cone a hyperbola lies on (`Geom_ConicalSurface`: apex, axis, half angle): the plane that cuts the cone cuts it in
// ((x - apex) . axis)^2 = cos^2(half angle) |x - apex|^2 on the plane, a conic whose coefficients are written down here and taken apart into the hyperbola's centre, its real axis and its two radii. No fitting: the numbers are the cone's and the plane's.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

/** The eigenvalues and eigenvectors (columns) of a symmetric 2 x 2 matrix [[a, b], [b, c]]. */
function eigen2(a, b, c) {
  const mid = (a + c) / 2, r = Math.hypot((a - c) / 2, b);
  const l1 = mid + r, l2 = mid - r;
  const th = 0.5 * Math.atan2(2 * b, a - c); // (the direction of the first)
  const v1 = [Math.cos(th), Math.sin(th)];
  return { values: [l1, l2], vectors: [v1, [-v1[1], v1[0]]] };
}

/**
 * The hyperbola where the plane through `pts[0]` with normal `n` cuts the cone `{ apex, axis, semi }` (the apex and the unit axis, the half angle in radians): `{ centre, x, y, n, major, minor, first, last, residual }`; the real axis `x` points to the
 * branch the points `pts` are on, `y = n x x`, and the points are `centre + major cosh t x + minor sinh t y` (`first` and `last` the `t` of the first and the last of `pts`). `residual`: how far the points are off the curve (in units of its radii).
 * Null when the plane's cut of the cone is not a hyperbola.
 */
export function hyperbolaOfCone(cone, pts, n) {
  const nn = unit(n), w = unit(cone.axis), c2 = Math.cos(cone.semi) ** 2;
  const ex = unit(Math.abs(nn[0]) < 0.9 ? cross(nn, [1, 0, 0]) : cross(nn, [0, 1, 0]));
  const ey = cross(nn, ex);
  const o = pts[0];
  const d = sub(o, cone.apex);
  const [xw, yw, dw] = [dot(ex, w), dot(ey, w), dot(d, w)];
  const A = xw * xw - c2, B = 2 * xw * yw, C = yw * yw - c2;
  const D = 2 * (dw * xw - c2 * dot(d, ex)), E = 2 * (dw * yw - c2 * dot(d, ey)), F = dw * dw - c2 * dot(d, d);
  const det = 4 * A * C - B * B; // (a hyperbola: negative)
  if (!(det < -1e-12)) return null;
  const cx = (B * E - 2 * C * D) / det, cy = (B * D - 2 * A * E) / det;
  const F2 = F + (D * cx + E * cy) / 2;
  const { values: lam, vectors: W } = eigen2(A, B / 2, C);
  const k = lam.findIndex((l) => -F2 / l > 0); // the real axis: the direction the curve crosses
  if (k < 0) return null;
  const a2 = -F2 / lam[k], b2 = F2 / lam[1 - k];
  if (!(a2 > 0) || !(b2 > 0)) return null;
  const q = pts.map((p) => [dot(sub(p, o), ex), dot(sub(p, o), ey)]);
  const mean = q.reduce((s, p) => [s[0] + p[0] / q.length, s[1] + p[1] / q.length], [0, 0]);
  let xd = W[k];
  if ((mean[0] - cx) * xd[0] + (mean[1] - cy) * xd[1] < 0) xd = [-xd[0], -xd[1]];
  const yd = [-xd[1], xd[0]];
  const world = (u) => [0, 1, 2].map((i) => u[0] * ex[i] + u[1] * ey[i]);
  const centre = [0, 1, 2].map((i) => o[i] + world([cx, cy])[i]);
  const x = world(xd), y = world(yd);
  const [major, minor] = [Math.sqrt(a2), Math.sqrt(b2)];
  let residual = 0;
  const ts = pts.map((p) => { const dd = sub(p, centre); const u = dot(dd, x) / major, v = dot(dd, y) / minor; residual = Math.max(residual, Math.abs(u * u - v * v - 1)); return Math.asinh(v); });
  return { centre, x, y, n: nn, major, minor, first: ts[0], last: ts[ts.length - 1], residual };
}
