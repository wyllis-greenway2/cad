// The judge. Geometry only: no ids, no faces, no names. It takes the list of logical edges (as kernel edge lists) and says
// which edge of the rebuilt model is the same place as an old one, through a map of space the case itself supplies.
import { oc } from "../../engine.mjs";
const TOL = 0.005;
export function samples(es, n) {
  return es.map((e) => {
    const c = new oc.BRepAdaptor_Curve(e), a = c.FirstParameter(), b = c.LastParameter(), out = [];
    for (let i = 0; i <= n; i++) { const p = c.Value(a + ((b - a) * i) / n); out.push([p.X(), p.Y(), p.Z()]); }
    return out;
  });
}
function segDist(p, a, b) {
  const ab = [0, 1, 2].map((k) => b[k] - a[k]), ap = [0, 1, 2].map((k) => p[k] - a[k]);
  const L = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t = L ? Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L)) : 0;
  return Math.hypot(...[0, 1, 2].map((k) => ap[k] - t * ab[k]));
}
const boxes = new WeakMap(); // cheap rejection before the segment distances
const boxOf = (l) => boxes.get(l) ?? (boxes.set(l, [0, 1, 2].map((k) => [Math.min(...l.map((q) => q[k])) - TOL, Math.max(...l.map((q) => q[k])) + TOL])), boxes.get(l));
const on = (p, lines) => lines.some((l) => boxOf(l).every(([a, b], k) => p[k] >= a && p[k] <= b) && l.some((q, i) => i && q[0] > -50 && l[i - 1][0] > -50 && segDist(p, l[i - 1], q) < TOL));
const interior = (lines) => lines.flatMap((l) => l.slice(1, -1).filter((_, i) => i % 8 === 0)); // ends left out: a shared corner is not overlap
/** piecewise linear per axis: from breakpoints A to breakpoints B */
export function warpAxes(A, B) {
  const one = (x, a, b) => {
    for (let k = 0; k < a.length; k++) if (!(k === 0 || (a[k] > a[k - 1] && b[k] > b[k - 1]))) throw new Error("breakpoints not monotone " + a + " -> " + b);
    let i = 1; while (i < a.length - 1 && x > a[i]) i++;
    return b[i - 1] + ((x - a[i - 1]) * (b[i] - b[i - 1])) / (a[i] - a[i - 1]);
  };
  return (p) => p.map((x, k) => one(x, A[k], B[k]));
}
/** old: kernel edge lists; now: kernel edge lists. -> per old edge {same: index|null, over: [indices that share length with it]} */
export function truth(oldEdges, nowEdges, warp) {
  const O = oldEdges.map((es) => samples(es, 400).map((l) => l.map(warp)));
  const N = nowEdges.map((es) => samples(es, 400));
  return O.map((o) => {
    const oi = interior(o), over = [], same = [];
    N.forEach((n, j) => {
      const a = oi.filter((p) => on(p, n)).length, ni = interior(n), b = ni.filter((p) => on(p, o)).length;
      // crossing curves share at most a point or two
      if (a <= Math.max(3, 0.1 * oi.length) && b <= Math.max(3, 0.1 * ni.length)) return; // a tangent touch is not overlap
      over.push(j);
      if (a === oi.length && b === ni.length) same.push(j);
    });
    if (same.length > 1) throw new Error("oracle: two identical edges");
    return { same: same.length ? same[0] : null, over };
  });
}
export const centroid = (es) => { const p = samples(es, 100).flat(); return [0, 1, 2].map((k) => p.reduce((s, q) => s + q[k], 0) / p.length); };
export const length = (es) => samples(es, 200).reduce((s, l) => s + l.reduce((t, q, i) => (i ? t + Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1], q[2] - l[i - 1][2]) : 0), 0), 0);
