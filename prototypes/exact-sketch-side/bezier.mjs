// A B-spline cut into Bezier pieces by blossoming: the control points of the piece on a knot span [a, b] are the blossom of the spline at (a, ..., a, b, ..., b). Checked against direct evaluation.
export function beziers(poles, U, p, first, last) {
  const n = poles.length - 1;
  const cuts = [...new Set([first, ...U.filter((k) => k > first && k < last), last])].sort((x, y) => x - y);
  const blossom = (k, args) => { // generalised de Boor at the span k
    const d = poles.slice(k - p, k + 1).map((q) => [...q]);
    for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) {
      const i = k - p + j;
      const den = U[i + p - r + 1] - U[i];
      const al = den === 0 ? 0 : (args[r - 1] - U[i]) / den;
      d[j] = [(1 - al) * d[j - 1][0] + al * d[j][0], (1 - al) * d[j - 1][1] + al * d[j][1]];
    }
    return d[p];
  };
  const out = [];
  for (let s = 0; s + 1 < cuts.length; s++) {
    const [a, b] = [cuts[s], cuts[s + 1]];
    let k = p; while (k < n && a >= U[k + 1]) k++;
    out.push(Array.from({ length: p + 1 }, (_, j) => blossom(k, [...Array(p - j).fill(a), ...Array(j).fill(b)])));
  }
  return out;
}
// check: a cubic with an interior knot against de Boor evaluation
const p = 3, poles = [[0, 0], [1, 2], [3, 3], [4, -1], [6, 0], [7, 2]], U = [0, 0, 0, 0, 1, 2, 3, 3, 3, 3];
const at = (u) => { // Cox-de Boor by recursion
  const N = (i, d, x) => d === 0 ? ((U[i] <= x && x < U[i + 1]) || (x === U[U.length - 1] && U[i] < U[i + 1] && U[i + 1] === x) ? 1 : 0) : ((U[i + d] - U[i] ? (x - U[i]) / (U[i + d] - U[i]) * N(i, d - 1, x) : 0) + (U[i + d + 1] - U[i + 1] ? (U[i + d + 1] - x) / (U[i + d + 1] - U[i + 1]) * N(i + 1, d - 1, x) : 0));
  return poles.reduce((s, q, i) => [s[0] + N(i, p, u) * q[0], s[1] + N(i, p, u) * q[1]], [0, 0]);
};
let worst = 0;
for (const bz of beziers(poles, U, p, 0.3, 2.6)) { void bz; }
const pieces = beziers(poles, U, p, 0, 3);
const spans = [0, 1, 2, 3];
pieces.forEach((bz, s) => { for (let i = 0; i <= 10; i++) { const t = i / 10, u = spans[s] + t * (spans[s + 1] - spans[s]); const [a, b, c, d] = bz; const q = [0, 1].map((k) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k]); const e = at(Math.min(u, 2.999999999)); worst = Math.max(worst, Math.hypot(q[0] - e[0], q[1] - e[1])); } });
console.log("pieces", pieces.length, "worst difference", worst.toExponential(2));
const sub = beziers(poles, U, p, 0.3, 2.6); console.log("sub-range pieces", sub.length, sub.map((b) => b[0].map((x) => x.toFixed(3)).join(",")).join(" | "), "start should be", at(0.3).map((x) => x.toFixed(3)).join(","));
