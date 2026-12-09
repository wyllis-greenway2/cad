// The exact side's curve as numbers (`dec_sketch_exact_curve`): an arc of an ellipse or a (rational) B-spline in the terms of its chord (`t` along it, `u` out to the left, both in the chord's length).
// Pure maths: nothing here knows the scene, so the constraint solver can use it too (`inv_math_pure`).

/** the knot vector with each knot as many times as its multiplicity says */
export const expandKnots = (knots, mults) => knots.flatMap((k, i) => Array(mults[i] ?? 1).fill(k));

/** A point of a (rational) B-spline at the parameter `u` (the NURBS Book, A2.1 and A2.2). */
export function splineAt(e, U, u) {
  const p = e.degree, n = e.poles.length - 1;
  const uu = Math.min(U[n + 1], Math.max(U[p], u));
  let k = p;
  while (k < n && uu >= U[k + 1]) k++;
  const N = [1], left = [], right = [];
  for (let j = 1; j <= p; j++) {
    left[j] = uu - U[k + 1 - j]; right[j] = U[k + j] - uu;
    let saved = 0;
    for (let r = 0; r < j; r++) { const d = right[r + 1] + left[j - r]; const tmp = d === 0 ? 0 : N[r] / d; N[r] = saved + right[r + 1] * tmp; saved = left[j - r] * tmp; }
    N[j] = saved;
  }
  let x = 0, y = 0, w = 0;
  for (let i = 0; i <= p; i++) {
    const q = e.poles[k - p + i], wt = e.weights ? e.weights[k - p + i] : 1, b = N[i] * wt;
    x += b * q[0]; y += b * q[1]; w += b;
  }
  return w === 0 ? [e.poles[0][0], e.poles[0][1]] : [x / w, y / w];
}

/** the parameter of the curve (the kernel's own) at `tau`, 0 to 1 along it from its first end to its last */
export const nativeAt = (e, tau) => e.first + tau * (e.last - e.first);
const knotsOf = new WeakMap();
/** The point of the curve at `tau` (0 at its first end, 1 at its last; not even in length) in its chord's terms. The exact curve, not samples of it. */
export function exactAt(e, tau) {
  const th = nativeAt(e, tau);
  if (e.kind === "ellipse") {
    const x = e.major * Math.cos(th), y = e.minor * Math.sin(th);
    const cs = Math.cos(e.angle), sn = Math.sin(e.angle);
    return [e.centre[0] + x * cs - y * sn, e.centre[1] + x * sn + y * cs];
  }
  let U = knotsOf.get(e);
  if (!U) { U = expandKnots(e.knots, e.mults); knotsOf.set(e, U); }
  if (e.poles.length < e.degree + 1 || U.length !== e.poles.length + e.degree + 1) return e.poles[0] ?? [0, 0];
  return splineAt(e, U, th);
}
