// What Sculpt's Magic brush reads of a mesh (`dec_sculpt`): how thick the part under each point is, which says whether it is a thin part (a handle), run out as by surface tension, or a thick one, smoothed
// keeping its sharp edges. Pure numbers.
type P3 = [number, number, number];

const add = (a: P3, b: P3, k = 1): P3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The lengths the brush goes by are those that suited a scanned mug about 108 across; a body of another size takes them in proportion. `points`: three numbers a point. */
export function measure(points: readonly number[]): number {
  let most = 0;
  for (let k = 0; k < 3; k++) {
    let lo = Infinity, hi = -Infinity;
    for (let i = k; i < points.length; i += 3) { lo = Math.min(lo, points[i]!); hi = Math.max(hi, points[i]!); }
    most = Math.max(most, hi - lo);
  }
  return most / 108;
}

/**
 * How thick a part is under a point: how far in from `from`, against its facing `out`, the other side is met; Infinity where that is further than a thin part is (20 `u`). The triangles (`T`, three corners each,
 * -1 first for none) are sorted into boxes once; the answer is then asked point by point.
 */
export function thicknessOf(P: readonly number[], T: readonly number[], u: number): (from: P3, out: P3) => number {
  const most = 20 * u, cell = 3 * u, grid = new Map<number, number[]>();
  const key = (x: number, y: number, z: number): number => x + 4096 * (y + 4096 * z);
  const at = (v: number): P3 => [P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!];
  const box = (x: number): number => Math.floor(x / cell);
  for (let t = 0; t < T.length / 3; t++) {
    if (T[3 * t]! < 0) continue;
    const a = at(T[3 * t]!), b = at(T[3 * t + 1]!), c = at(T[3 * t + 2]!);
    const lo = [0, 1, 2].map((k) => box(Math.min(a[k]!, b[k]!, c[k]!))), hi = [0, 1, 2].map((k) => box(Math.max(a[k]!, b[k]!, c[k]!)));
    for (let x = lo[0]!; x <= hi[0]!; x++) for (let y = lo[1]!; y <= hi[1]!; y++) for (let z = lo[2]!; z <= hi[2]!; z++) {
      const k = key(x, y, z), list = grid.get(k);
      if (list) list.push(t); else grid.set(k, [t]);
    }
  }
  return (from, out) => {
    const way: P3 = [-out[0], -out[1], -out[2]], tried = new Set<number>();
    let best = Infinity;
    for (let far = 0; far <= most && best === Infinity; far += cell / 2) {
      const here = add(from, way, far);
      for (const t of grid.get(key(box(here[0]), box(here[1]), box(here[2]))) ?? []) {
        if (tried.has(t)) continue;
        tried.add(t);
        const a = at(T[3 * t]!), e1 = sub(at(T[3 * t + 1]!), a), e2 = sub(at(T[3 * t + 2]!), a), facing = cross(e1, e2);
        if (dot(facing, way) < 0.3 * Math.hypot(...facing)) continue; // (the other side faces onward)
        const p = cross(way, e2), det = dot(e1, p);
        if (Math.abs(det) < 1e-12) continue;
        const to = sub(from, a), s = dot(to, p) / det, q = cross(to, e1), w = dot(way, q) / det, d = dot(e2, q) / det;
        if (s >= -1e-6 && w >= -1e-6 && s + w <= 1 + 1e-6 && d > 0.3 * u && d <= most && d < best) best = d;
      }
    }
    return best;
  };
}
