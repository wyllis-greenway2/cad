// The tube the Magic brush lays a thin part on (`dec_sculpt`): a handle is read as a gently curving centre line with a cross section round it, not as a flat patch, so that spikes and lumps on it count as such
// and the whole way round comes out even. Fitted to a short length at a time. Pure numbers.
type P3 = [number, number, number];

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let x = 0; x < n; x++) {
    let best = x;
    for (let y = x + 1; y < n; y++) if (Math.abs(A[y]![x]!) > Math.abs(A[best]![x]!)) best = y;
    [A[x], A[best]] = [A[best]!, A[x]!]; [b[x], b[best]] = [b[best]!, b[x]!];
    if (Math.abs(A[x]![x]!) < 1e-12) return null;
    for (let y = x + 1; y < n; y++) { const f = A[y]![x]! / A[x]![x]!; for (let k = x; k < n; k++) A[y]![k]! -= f * A[x]![k]!; b[y]! -= f * b[x]!; }
  }
  const out = new Array<number>(n).fill(0);
  for (let x = n - 1; x >= 0; x--) { let s = b[x]!; for (let k = x + 1; k < n; k++) s -= A[x]![k]! * out[k]!; out[x] = s / A[x]![x]!; }
  return out;
}

/** Least squares in which a row further off than `soft` counts for less and less; `stiff` holds each term but the first toward nothing. */
function robust(rows: readonly number[][], values: readonly number[], stiff: (term: number) => number, soft: number): number[] | null {
  let weight = rows.map(() => 1), out: number[] | null = null;
  for (let round = 0; round < 5; round++) {
    const n = rows[0]!.length, A = Array.from({ length: n }, () => new Array<number>(n).fill(0)), r = new Array<number>(n).fill(0);
    rows.forEach((row, i) => { for (let x = 0; x < n; x++) { r[x]! += weight[i]! * row[x]! * values[i]!; for (let y = 0; y < n; y++) A[x]![y]! += weight[i]! * row[x]! * row[y]!; } });
    for (let x = 1; x < n; x++) A[x]![x]! += stiff(x) * rows.length;
    out = solve(A, r);
    if (!out) return null;
    const found = out;
    weight = rows.map((row, i) => { const off = Math.abs(values[i]! - row.reduce((s, a, k) => s + a * found[k]!, 0)); return off < soft ? 1 : soft / off; });
  }
  return out;
}

/** A point as the centre line sees it: how far along (in lengths of the piece), how far out from the line, and which way out. */
export interface Along { s: number; r: number; th: number; out: P3 }

/** The centre line through `middles` (points halfway through the part), over a piece about `half` mm each way. */
export function centreLine(middles: readonly P3[], half: number, soft: number): ((p: P3) => Along) | null {
  const o = middles.reduce((s: P3, p): P3 => [s[0] + p[0] / middles.length, s[1] + p[1] / middles.length, s[2] + p[2] / middles.length], [0, 0, 0]);
  let a: P3 = unit([1, 0.7, 0.4]);
  for (let it = 0; it < 40; it++) a = unit(middles.reduce((s: P3, p): P3 => { const d = sub(p, o), k = dot(d, a); return [s[0] + d[0] * k, s[1] + d[1] * k, s[2] + d[2] * k]; }, [0, 0, 0]));
  const e1 = unit(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), e2 = cross(a, e1);
  const along = (p: P3): number => dot(sub(p, o), a) / half;
  const rows = middles.map((p) => { const s = along(p); return [1, s, s * s]; });
  const u = robust(rows, middles.map((p) => dot(sub(p, o), e1)), () => 1e-3, soft), v = robust(rows, middles.map((p) => dot(sub(p, o), e2)), () => 1e-3, soft);
  if (!u || !v) return null;
  return (p) => {
    const s = along(p), d = sub(p, o), x = dot(d, e1) - (u[0]! + u[1]! * s + u[2]! * s * s), y = dot(d, e2) - (v[0]! + v[1]! * s + v[2]! * s * s), r = Math.hypot(x, y);
    return { s, r, th: Math.atan2(y, x), out: [0, 1, 2].map((k) => (x * e1[k]! + y * e2[k]!) / (r || 1)) as P3 };
  };
}

/** The cross section along the piece: the radius as it goes round (two waves make it oval; a third lets it have flat sides and ridges), changing gently along. */
export function crossSection(points: readonly Along[], soft: number, waves: number): ((p: Along) => number) | null {
  const terms = (p: Along): number[] => {
    const out: number[] = [];
    for (const k of [1, p.s, p.s * p.s]) { out.push(k); for (let h = 1; h <= waves; h++) out.push(k * Math.cos(h * p.th), k * Math.sin(h * p.th)); }
    return out;
  };
  const found = robust(points.map(terms), points.map((p) => p.r), (x) => 2e-4 * (1 + (x % (2 * waves + 1)) ** 2), soft);
  return found && ((p) => terms(p).reduce((s, x, k) => s + x * found[k]!, 0));
}
