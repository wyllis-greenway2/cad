// The four surfaces the clay of a step is made from (`dec_sculpt`). What was added and what was scraped are differences of the surface before and after; two surfaces lying exactly on each other leave paper-thin shreds in
// such a difference. So they are never left lying on each other: `before` is taken a margin out (for scraping) or in (for adding), and the places of `after` that were never changed twice that margin (a hair where they
// border a changed place), so that nothing is seen of an unchanged place, and every scrape and lump crosses the body's surface instead of lying along it. Pure numbers.

export interface Sheet { vertices: Float32Array; triangles: ArrayLike<number> }

/** How far a tool reaches past the body's surface (mm): beyond it for a scrape, into the body for an addition. Neither is seen. */
export const MARGIN = 0.1;
/** How far an unchanged corner beside a changed one stands off the body's surface (mm), so that the two do not lie on each other there. Not seen. */
const HAIR = 0.002;
/** A corner this near the surface as it was has not been changed. */
const SAME = 0.01;

/** The way out at each corner, each side weighed by its angle there, so that it does not depend on how the side is cut into triangles. */
function ways(m: Sheet): Float32Array {
  const V = m.vertices, T = m.triangles, out = new Float32Array(V.length);
  for (let t = 0; t < T.length; t += 3) {
    const c = [3 * T[t]!, 3 * T[t + 1]!, 3 * T[t + 2]!];
    const e = (a: number, b: number): number[] => [V[b]! - V[a]!, V[b + 1]! - V[a + 1]!, V[b + 2]! - V[a + 2]!];
    const x = e(c[0]!, c[1]!), y = e(c[0]!, c[2]!);
    const n = [x[1]! * y[2]! - x[2]! * y[1]!, x[2]! * y[0]! - x[0]! * y[2]!, x[0]! * y[1]! - x[1]! * y[0]!], l = Math.hypot(...n);
    if (l < 1e-12) continue;
    for (let k = 0; k < 3; k++) {
      const u = e(c[k]!, c[(k + 1) % 3]!), w = e(c[k]!, c[(k + 2) % 3]!);
      const angle = Math.acos(Math.max(-1, Math.min(1, (u[0]! * w[0]! + u[1]! * w[1]! + u[2]! * w[2]!) / (Math.hypot(...u) * Math.hypot(...w) || 1))));
      for (let i = 0; i < 3; i++) out[c[k]! + i]! += (n[i]! / l) * angle;
    }
  }
  for (let v = 0; v < out.length; v += 3) { const l = Math.hypot(out[v]!, out[v + 1]!, out[v + 2]!) || 1; for (let i = 0; i < 3; i++) out[v + i]! /= l; }
  return out;
}

/** The nearest point of a triangle to `p`. */
function nearest(p: number[], V: Float32Array, a: number, b: number, c: number): number[] {
  const ab = [V[b]! - V[a]!, V[b + 1]! - V[a + 1]!, V[b + 2]! - V[a + 2]!], ac = [V[c]! - V[a]!, V[c + 1]! - V[a + 1]!, V[c + 2]! - V[a + 2]!];
  const dot = (x: number[], y: number[]): number => x[0]! * y[0]! + x[1]! * y[1]! + x[2]! * y[2]!;
  const from = (i: number): number[] => [p[0]! - V[i]!, p[1]! - V[i + 1]!, p[2]! - V[i + 2]!];
  const along = (i: number, e: number[], s: number): number[] => [V[i]! + e[0]! * s, V[i + 1]! + e[1]! * s, V[i + 2]! + e[2]! * s];
  const ap = from(a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return along(a, ab, 0);
  const bp = from(b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return along(b, ab, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return along(a, ab, d1 / (d1 - d3));
  const cp = from(c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return along(c, ac, 0);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return along(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return along(b, [ac[0]! - ab[0]!, ac[1]! - ab[1]!, ac[2]! - ab[2]!], (d4 - d3) / (d4 - d3 + (d5 - d6)));
  const all = va + vb + vc, s = vb / all, t = vc / all;
  return [V[a]! + ab[0]! * s + ac[0]! * t, V[a + 1]! + ab[1]! * s + ac[1]! * t, V[a + 2]! + ab[2]! * s + ac[2]! * t];
}

/** Which corners of `after` lie within `near` of the surface `before` (they are put exactly on it). */
export function unchanged(before: Sheet, after: Sheet, near = SAME): Uint8Array {
  const V = before.vertices, T = before.triangles;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < V.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k]!, V[i]!); hi[k] = Math.max(hi[k]!, V[i]!); }
  // (the triangles of `before` by the cubes of space they reach into)
  const side = Math.max(4 * near, Math.max(1, ...[0, 1, 2].map((k) => hi[k]! - lo[k]!)) / 32);
  const cell = (x: number, k: number): number => Math.floor((x - lo[k]!) / side);
  const cubes = new Map<number, number[]>(), key = (i: number, j: number, k: number): number => ((i + 2) * 64 + (j + 2)) * 64 + (k + 2);
  for (let t = 0; t < T.length; t += 3) {
    const at = [0, 1, 2].map((k) => { const v = [V[3 * T[t]! + k]!, V[3 * T[t + 1]! + k]!, V[3 * T[t + 2]! + k]!]; return [cell(Math.min(...v) - near, k), cell(Math.max(...v) + near, k)] as const; });
    for (let i = at[0]![0]; i <= at[0]![1]; i++) for (let j = at[1]![0]; j <= at[1]![1]; j++) for (let k = at[2]![0]; k <= at[2]![1]; k++) {
      const id = key(i, j, k);
      let list = cubes.get(id);
      if (!list) cubes.set(id, (list = []));
      list.push(t);
    }
  }
  const out = new Uint8Array(after.vertices.length / 3);
  for (let v = 0; v < out.length; v++) {
    const p = [after.vertices[3 * v]!, after.vertices[3 * v + 1]!, after.vertices[3 * v + 2]!];
    if (p.some((x, k) => x < lo[k]! - near || x > hi[k]! + near)) continue;
    for (const t of cubes.get(key(cell(p[0]!, 0), cell(p[1]!, 1), cell(p[2]!, 2))) ?? []) {
      const q = nearest(p, V, 3 * T[t]!, 3 * T[t + 1]!, 3 * T[t + 2]!);
      if (Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!, q[2]! - p[2]!) >= near) continue;
      after.vertices.set(q, 3 * v);
      out[v] = 1;
      break;
    }
  }
  return out;
}

export interface Sheath { scrape: { from: Sheet; to: Sheet }; add: { from: Sheet; to: Sheet } }

/** `scrape.from - scrape.to` is what was scraped away, `add.to - add.from` what was added. */
export function sheath(before: Sheet, after: Sheet): Sheath {
  const own: Sheet = { vertices: Float32Array.from(after.vertices), triangles: after.triangles };
  const on = unchanged(before, own), nb = ways(before), na = ways(own);
  // (only well inside an unchanged place is a corner taken the whole way: beside a changed corner it stays at the surface, or the tool would slope down from the clay to it and the face would show through as a pit)
  const beside = new Uint8Array(on.length);
  for (let t = 0; t < own.triangles.length; t += 3) {
    const c = [own.triangles[t]!, own.triangles[t + 1]!, own.triangles[t + 2]!];
    if (c.some((v) => !on[v])) for (const v of c) beside[v] = 1;
  }
  const off = (v: number): number => (!on[v] ? 0 : beside[v] ? HAIR : 2 * MARGIN);
  const moved = (m: Sheet, n: Float32Array, by: (v: number) => number): Sheet => ({ vertices: m.vertices.map((x, i) => x + n[i]! * by(Math.floor(i / 3))), triangles: m.triangles });
  return {
    scrape: { from: moved(before, nb, () => MARGIN), to: moved(own, na, off) },
    add: { from: moved(before, nb, () => -MARGIN), to: moved(own, na, (v) => -off(v)) },
  };
}
