// Fairing for the Polish and Rebuild blend brushes (`dec_sculpt`). Polish evens out how the surface bends, which is what zebra stripes show: the mean curvature is taken, its waves shorter than a set length are
// taken out, and the points are moved along their facing until the surface bends that way; sharp edges stay and nothing is read across them. A rebuild throws away what is inside an area and solves for it again from
// what is round it, so that it leaves the surface there with the same slope. Both only say where points go; the mesh that is brushed (`sculptmesh.ts`) moves them.
type P3 = [number, number, number];

/** What is read of a mesh: where a corner is, the triangles round it, their corners, and the corners joined to it. */
export interface Surface {
  at(v: number): P3;
  faces(v: number): readonly number[];
  corners(t: number): P3;
  near(v: number): number[];
}

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const SHARP = Math.cos((40 * Math.PI) / 180);

/** Each corner's weighted neighbours end to end: those of corner i are entries `start[i]` to `start[i + 1]`. */
function flat(rows: readonly (readonly [number, number])[][]) {
  const start = new Int32Array(rows.length + 1);
  rows.forEach((list, i) => { start[i + 1] = start[i]! + list.length; });
  const to = new Int32Array(start[rows.length]!), w = new Float64Array(start[rows.length]!);
  rows.forEach((list, i) => list.forEach(([j, by], k) => { to[start[i]! + k] = j; w[start[i]! + k] = by; }));
  return { start, to, w, sum: (i: number): number => rows[i]!.reduce((s, [, by]) => s + by, 0) };
}

/** Conjugate gradients for a symmetric positive system given as a product, with its diagonal to precondition it; `x` is where it starts from, and the answer. */
function solve(times: (x: Float64Array) => Float64Array, diagonal: Float64Array, b: Float64Array, most: number): Float64Array {
  const n = b.length, x = new Float64Array(n), r = Float64Array.from(b), z = r.map((v, i) => v / diagonal[i]!), p = Float64Array.from(z);
  let rz = 0, first = 0;
  for (let i = 0; i < n; i++) { rz += r[i]! * z[i]!; first += b[i]! * b[i]!; }
  for (let it = 0; it < most && first > 0; it++) {
    const q = times(p);
    let pq = 0;
    for (let i = 0; i < n; i++) pq += p[i]! * q[i]!;
    if (!(pq > 0)) break;
    const a = rz / pq;
    let left = 0, next = 0;
    for (let i = 0; i < n; i++) { x[i] = x[i]! + a * p[i]!; r[i] = r[i]! - a * q[i]!; left += r[i]! * r[i]!; z[i] = r[i]! / diagonal[i]!; next += r[i]! * z[i]!; }
    if (left < 1e-8 * first) break;
    for (let i = 0; i < n; i++) p[i] = z[i]! + (next / rz) * p[i]!;
    rz = next;
  }
  return x;
}

/** `list` and `rings` rings of what is joined to it, `list` first. */
function widened(s: Surface, list: readonly number[], rings: number): number[] {
  const out = [...list], seen = new Set(out);
  for (let ring = 0, from = 0; ring < rings; ring++) {
    const to = out.length;
    for (let i = from; i < to; i++) for (const u of s.near(out[i]!)) if (!seen.has(u)) { seen.add(u); out.push(u); }
    from = to;
  }
  return out;
}

/** The area of each corner of `list`, its facing, its cotangent weights to the others, and whether it lies on a sharp edge. */
function survey(s: Surface, list: readonly number[], edges: boolean | ((v: number) => boolean) = true) {
  const at = new Map(list.map((v, i) => [v, i])), n = list.length;
  const area = new Float64Array(n), sharp = new Uint8Array(n);
  const faces = new Map<number, { v: P3; p: P3[]; twice: number; n: P3 }>();
  const face = (t: number): { v: P3; p: P3[]; twice: number; n: P3 } => {
    let f = faces.get(t);
    if (!f) {
      const v = s.corners(t), p = v.map((u) => s.at(u)), x = cross(sub(p[1]!, p[0]!), sub(p[2]!, p[0]!));
      faces.set(t, (f = { v, p, twice: Math.hypot(...x), n: unit(x) }));
    }
    return f;
  };
  const normal: P3[] = [], all: [number, number][][] = [], near: [number, number][][] = [];
  list.forEach((v, i) => {
    const sum: P3 = [0, 0, 0], round = s.faces(v).map(face), weights = new Map<number, number>();
    for (const f of round) {
      for (let k = 0; k < 3; k++) sum[k]! += f.n[k]! * f.twice;
      area[i] = area[i]! + f.twice / 6;
      const k = f.v.indexOf(v);
      for (const [other, third] of [[(k + 1) % 3, (k + 2) % 3], [(k + 2) % 3, (k + 1) % 3]] as const) {
        const u = f.v[other]!, cot = dot(sub(f.p[k]!, f.p[third]!), sub(f.p[other]!, f.p[third]!)) / Math.max(f.twice, 1e-9);
        weights.set(u, (weights.get(u) ?? 0) + cot / 2);
      }
    }
    normal[i] = unit(sum);
    for (let a = 0; (edges === true || (edges !== false && edges(v))) && a < round.length && !sharp[i]; a++) for (let b = a + 1; b < round.length; b++) {
      if (dot(round[a]!.n, round[b]!.n) < SHARP && round[a]!.v.filter((u) => round[b]!.v.includes(u)).length === 2) { sharp[i] = 1; break; }
    }
    area[i] = Math.max(area[i]!, 1e-6);
    // (clamped: a needle of a triangle gives weights that would upset the solving)
    all[i] = [...weights].map(([u, w]) => [u, Math.min(10, Math.max(0.05, w))]);
    near[i] = all[i]!.flatMap(([u, w]) => { const j = at.get(u); return j === undefined ? [] : [[j, w] as [number, number]]; });
  });
  return { area, normal, sharp, all, near };
}

/**
 * Where Polish puts the corners of `share` (each taking that much, 0 to 1): waves in the bending shorter than `wave` mm go. Corners `held` says stay are not moved, nor, with `edges`, those on a sharp edge.
 */
export function polishMoves(s: Surface, share: ReadonlyMap<number, number>, wave: number, held: (v: number) => boolean, edges: boolean | ((v: number) => boolean) = true): [number, P3][] {
  const brushed = [...share.keys()];
  if (!brushed.length) return [];
  const first = s.near(brushed[0]!)[0]!;
  const edge = Math.hypot(...sub(s.at(brushed[0]!), s.at(first))) || 1;
  // (the bending is read a way beyond what is moved, so that the brushed place meets what is round it)
  const context = widened(s, brushed, Math.min(20, Math.ceil(wave / 2 / edge)));
  const { area, normal, sharp, all, near } = survey(s, context, edges), n = context.length;
  const bend = Float64Array.from(context, (v, i) => {
    if (sharp[i]) return 0;
    const sum: P3 = [0, 0, 0], p = s.at(v);
    for (const [u, w] of all[i]!) { const q = s.at(u); for (let k = 0; k < 3; k++) sum[k]! += w * (q[k]! - p[k]!); }
    return dot(sum, normal[i]!) / area[i]!;
  });
  // the bending, evened: twice through (area + t * stiffness) h = area * h, never across a sharp edge
  const t = (wave / (2 * Math.PI)) ** 2;
  const open = flat(near.map((list, i) => (sharp[i] ? [] : list.filter(([j]) => !sharp[j]))));
  const diag = Float64Array.from(area, (a, i) => a + t * open.sum(i));
  // (the two products are worked a great many times: on flat lists, with no call for each row)
  const smooth = (x: Float64Array): Float64Array => {
    const out = new Float64Array(n), { start, to, w } = open;
    for (let i = 0; i < n; i++) {
      const v = x[i]!;
      let y = area[i]! * v;
      for (let e = start[i]!; e < start[i + 1]!; e++) y += t * w[e]! * (v - x[to[e]!]!);
      out[i] = y;
    }
    return out;
  };
  let even: Float64Array = bend;
  for (let k = 0; k < 2; k++) even = solve(smooth, diag, even.map((h, i) => area[i]! * h), 200);
  // the move along the facing that bends the surface that way; `drift` stops it wandering off
  const free = Uint8Array.from(context, (v, i) => (share.has(v) && !sharp[i] && !held(v) ? 1 : 0)), drift = 1 / ((2 * wave) / (2 * Math.PI)) ** 2;
  const round = flat(near);
  const stiff = (x: Float64Array): Float64Array => {
    const out = new Float64Array(n), { start, to, w } = round;
    for (let i = 0; i < n; i++) {
      const v = x[i]!;
      if (!free[i]) { out[i] = v; continue; }
      let y = drift * area[i]! * v;
      for (let e = start[i]!; e < start[i + 1]!; e++) { const j = to[e]!; y += w[e]! * (v - (free[j] ? x[j]! : 0)); }
      out[i] = y;
    }
    return out;
  };
  const own = Float64Array.from(context, (_, i) => (free[i] ? drift * area[i]! + near[i]!.reduce((sum, [, w]) => sum + w, 0) : 1));
  const move = solve(stiff, own, Float64Array.from({ length: n }, (_, i) => (free[i] ? -area[i]! * (even[i]! - bend[i]!) : 0)), 400);
  return context.flatMap((v, i): [number, P3][] => {
    if (!free[i]) return [];
    const p = s.at(v), by = move[i]! * share.get(v)!, way = normal[i]!;
    return [[v, [p[0] + way[0] * by, p[1] + way[1] * by, p[2] + way[2] * by]]];
  });
}

/** Where the corners `free` go when they are solved for again from the two rings round them. None when there is nothing round them to grow from. */
export function rebuildMoves(s: Surface, free: readonly number[]): [number, P3][] {
  const context = widened(s, free, 2), n = context.length, f = free.length;
  if (!f || n === f) return [];
  const places = context.map((v) => s.at(v));
  const { area, near } = survey(s, context);
  const lap = (x: Float64Array): Float64Array => x.map((v, i) => { let y = 0; for (const [j, w] of near[i]!) y += w * (v - x[j]!); return y; });
  const times = (x: Float64Array): Float64Array => lap(lap(x).map((v, i) => v / area[i]!));
  const diag = Float64Array.from({ length: f }, (_, i) => near[i]!.reduce((sum, [, w]) => sum + w, 0) ** 2 / area[i]!);
  const full = new Float64Array(n);
  const inner = (p: Float64Array): Float64Array => { full.set(p); return times(full).subarray(0, f); };
  const out = free.map((_, i): P3 => [...places[i]!]);
  for (let axis = 0; axis < 3; axis++) {
    const rest = times(Float64Array.from(places, (p) => p[axis]!)).subarray(0, f).map((v) => -v);
    const move = solve(inner, diag, rest, 3000);
    for (let i = 0; i < f; i++) out[i]![axis] = out[i]![axis]! + move[i]!;
  }
  return free.map((v, i) => [v, out[i]!]);
}
