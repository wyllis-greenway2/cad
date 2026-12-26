// The surfaces of a recognised part made to agree (`dec_doctor_agree`). Each surface was fitted to its own facets, so on a real file two of them miss each other where they should meet, by a few thousandths of a millimetre,
// and no exact edge can be drawn there. Here all the surfaces and the corners between them are solved together: every corner comes to lie on every surface that meets at it, two surfaces that run smoothly into each other
// are made to touch exactly, and everything stays as near the mesh as that allows. Pure numbers in, numbers out.
import { add, sub, mul, dot, cross, len, unit, type V } from "./fit.ts";

export interface Shape { type: "plane" | "cylinder" | "cone" | "sphere" | "torus"; o: V; a?: V; r?: number; small?: number; half?: number }

/** How far `p` is off the surface, to one side positive. */
function off(s: Shape, p: V): number {
  const d = sub(p, s.o);
  if (s.type === "plane") return dot(d, s.a!);
  if (s.type === "sphere") return len(d) - s.r!;
  const h = dot(d, s.a!), out = len(sub(d, mul(s.a!, h)));
  if (s.type === "cylinder") return out - s.r!;
  if (s.type === "torus") return Math.hypot(out - s.r!, h) - s.small!;
  return out * Math.cos(s.half!) - h * Math.sin(s.half!);
}

/** The way the surface faces at `p`. */
function facingAt(s: Shape, p: V): V {
  if (s.type === "plane") return s.a!;
  const d = sub(p, s.o);
  if (s.type === "sphere") return unit(d);
  const h = dot(d, s.a!), side = unit(sub(d, mul(s.a!, h)));
  if (s.type === "cylinder") return side;
  if (s.type === "torus") return unit(sub(p, add(s.o, mul(side, s.r!))));
  return sub(mul(side, Math.cos(s.half!)), mul(s.a!, Math.sin(s.half!)));
}

const square = (a: V): [V, V] => { const u = unit(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); return [u, cross(a, u)]; };

/** How many numbers move a surface, and the surface moved by them. */
const freedom = { plane: 3, cylinder: 5, cone: 6, sphere: 4, torus: 7 } as const;
function moved(s: Shape, d: number[]): Shape {
  if (s.type === "sphere") return { ...s, o: add(s.o, [d[0]!, d[1]!, d[2]!]), r: s.r! + d[3]! };
  const [u, w] = square(s.a!);
  const tilt = (i: number): V => unit(add(s.a!, add(mul(u, d[i]!), mul(w, d[i + 1]!))));
  if (s.type === "plane") return { ...s, a: tilt(1), o: add(s.o, mul(s.a!, d[0]!)) };
  if (s.type === "cylinder") return { ...s, o: add(s.o, add(mul(u, d[0]!), mul(w, d[1]!))), a: tilt(2), r: s.r! + d[4]! };
  const o = add(s.o, [d[0]!, d[1]!, d[2]!]), a = tilt(3);
  if (s.type === "cone") return { ...s, o, a, half: s.half! + d[5]! };
  return { ...s, o, a, r: s.r! + d[5]!, small: s.small! + d[6]! };
}

/** The step that takes the misses `e` away along the ways `N`: the least of least squares (a direction the ways do not fix is left alone). */
function leastStep(N: readonly V[], e: readonly number[]): V {
  const m = [0, 1, 2].map((i) => [0, 1, 2, 3].map((j) => (j < 3 ? N.reduce((s, n) => s + n[i]! * n[j]!, i === j ? 1e-9 : 0) : N.reduce((s, n, k) => s + n[i]! * e[k]!, 0))));
  for (let c = 0; c < 3; c++) {
    let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let r = 0; r < 3; r++) if (r !== c && m[c]![c] !== 0) { const f = m[r]![c]! / m[c]![c]!; for (let k = c; k < 4; k++) m[r]![k]! -= f * m[c]![k]!; }
  }
  return [0, 1, 2].map((i) => (m[i]![i] ? m[i]![3]! / m[i]![i]! : 0)) as V;
}

/** The point near `p` that lies on all the surfaces, or as near to all as there is. */
export function meeting(surfaces: readonly Shape[], p: V): V {
  for (let it = 0; it < 40; it++) {
    const e = surfaces.map((s) => off(s, p));
    if (Math.max(...e.map(Math.abs)) < 1e-10) break;
    p = sub(p, leastStep(surfaces.map((s) => facingAt(s, p)), e));
  }
  return p;
}

export interface Agreed { vertices: V[]; surfaces: Shape[]; /** the farthest a corner is still off a surface it lies on */ worst: number }

/**
 * `points`: the corners of the mesh. `surfaces`: the true surface of each face. `on[v]`: the faces that meet at corner v (their numbers in `surfaces`). `reach`: how far a corner may be moved.
 */
export function agree(points: readonly V[], surfaces: readonly Shape[], on: readonly ReadonlySet<number>[], reach: number): Agreed {
  const S = surfaces.map((s) => ({ ...s, ...(s.a ? { a: unit(s.a) } : {}) }));
  const P = points.map((p) => [...p] as V);
  const meet = on.flatMap((faces, v) => (faces.size > 1 ? [v] : []));
  const inner = S.map(() => [] as number[]);
  on.forEach((faces, v) => { if (faces.size === 1) inner[[...faces][0]!]!.push(v); });
  for (const list of inner) if (list.length > 24) { const step = list.length / 24; list.splice(0, list.length, ...Array.from({ length: 24 }, (_, i) => list[Math.floor(i * step)]!)); }
  // (two that meet at a slant of a few degrees at most run smoothly into each other: they are to touch there)
  const smooth = meet.map((v) => { const f = [...on[v]!], out: [number, number][] = []; for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if ((S[f[i]!]!.type !== "plane" || S[f[j]!]!.type !== "plane") && Math.abs(dot(facingAt(S[f[i]!]!, P[v]!), facingAt(S[f[j]!]!, P[v]!))) > Math.cos(0.07)) out.push([f[i]!, f[j]!]); return out; });
  // (directions as good as square or parallel to each other, or to the world, are to be so: an axis square to a flat meets it in a circle, which can be pulled and measured, and a hair off it does not)
  const dirs: [number, number, 0 | 1][] = [], world: [number, number][] = [], pairs = new Set<string>();
  for (const v of meet) for (const i of on[v]!) for (const j of on[v]!) {
    const a = S[i]!.a, b = S[j]!.a;
    if (i >= j || !a || !b || pairs.has(`${i},${j}`)) continue;
    pairs.add(`${i},${j}`);
    const c = Math.abs(dot(a, b));
    if (c > Math.cos(0.003)) dirs.push([i, j, 1]); else if (c < Math.sin(0.003)) dirs.push([i, j, 0]);
  }
  S.forEach((s, i) => { const k = s.a?.findIndex((x) => Math.abs(x) > Math.cos(0.0005)) ?? -1; if (k >= 0) world.push([i, k]); });

  const at: number[] = [];
  let n = 0;
  for (const s of S) { at.push(n); n += freedom[s.type]; }
  const where = new Map(meet.map((v, k) => [v, n + 3 * k]));
  n += 3 * meet.length;

  // one miss of the whole: its value, and how it changes with each number it depends on
  interface Row { e: number; i: number[]; g: number[] }
  const H = 1e-7;
  const rows = (firm: number): Row[] => {
    const out: Row[] = [];
    const faceSlopes = (f: number, value: (s: Shape) => number[]): { base: number[]; slopes: number[][] } => {
      const s = S[f]!, base = value(s), m = freedom[s.type];
      const slopes = Array.from({ length: m }, (_, k) => { const d = new Array<number>(m).fill(0); d[k] = H; return value(moved(s, d)).map((x, t) => (x - base[t]!) / H); });
      return { base, slopes };
    };
    const idx = (f: number) => Array.from({ length: freedom[S[f]!.type] }, (_, k) => at[f]! + k);
    meet.forEach((v, k) => {
      const p = P[v]!, iv = where.get(v)!;
      for (const f of on[v]!) {
        const { base, slopes } = faceSlopes(f, (s) => [off(s, p)]), normal = facingAt(S[f]!, p);
        out.push({ e: base[0]! * firm, i: [...idx(f), iv, iv + 1, iv + 2], g: [...slopes.map((x) => x[0]! * firm), normal[0] * firm, normal[1] * firm, normal[2] * firm] });
      }
      const stay = 0.03;
      for (let c = 0; c < 3; c++) out.push({ e: (p[c]! - points[v]![c]!) * stay, i: [iv + c], g: [stay] });
      for (const [a, b] of smooth[k]!) {
        const sign = Math.sign(dot(facingAt(S[a]!, p), facingAt(S[b]!, p))) || 1, w = 0.3 * Math.sqrt(firm);
        const miss = (s: Shape, t: Shape) => sub(facingAt(s, p), mul(facingAt(t, p), sign)) as number[];
        const A = faceSlopes(a, (s) => miss(s, S[b]!)), B = faceSlopes(b, (t) => miss(S[a]!, t));
        for (let c = 0; c < 3; c++) out.push({ e: A.base[c]! * w, i: [...idx(a), ...idx(b)], g: [...A.slopes.map((x) => x[c]! * w), ...B.slopes.map((x) => x[c]! * w)] });
      }
    });
    inner.forEach((list, f) => { for (const v of list) { const { base, slopes } = faceSlopes(f, (s) => [off(s, points[v]!)]); out.push({ e: base[0]! * 0.2, i: idx(f), g: slopes.map((x) => x[0]! * 0.2) }); } });
    for (const [i, j, same] of dirs) {
      const w = 0.3 * firm;
      const miss = (s: Shape, t: Shape) => (same ? cross(s.a!, t.a!) as number[] : [dot(s.a!, t.a!)]);
      const A = faceSlopes(i, (s) => miss(s, S[j]!)), B = faceSlopes(j, (t) => miss(S[i]!, t));
      A.base.forEach((e, c) => out.push({ e: e * w, i: [...idx(i), ...idx(j)], g: [...A.slopes.map((x) => x[c]! * w), ...B.slopes.map((x) => x[c]! * w)] }));
    }
    for (const [f, k] of world) {
      const w = 0.3 * firm;
      const { base, slopes } = faceSlopes(f, (s) => [s.a![(k + 1) % 3]!, s.a![(k + 2) % 3]!]);
      base.forEach((e, c) => out.push({ e: e * w, i: idx(f), g: slopes.map((x) => x[c]! * w) }));
    }
    return out;
  };

  const worst = () => { let m = 0; for (const v of meet) for (const f of on[v]!) m = Math.max(m, Math.abs(off(S[f]!, P[v]!))); return m; };
  // (the misses that must come to nothing are weighed harder round by round; what only holds the part near the mesh keeps its weight, and so gives way)
  let firm = 1, damp = 1e-6;
  let best = Infinity, since = 0;
  for (let round = 0; round < 120; round++) {
    // (surfaces that cannot be made to agree stop getting nearer: the rest of the rounds would only be waited for)
    const now = worst();
    if (now < best / 2) { best = now; since = 0; } else if (++since > 25) break;
    const R = rows(firm);
    const cost = R.reduce((s, r) => s + r.e * r.e, 0);
    const grad = new Float64Array(n), diag = new Float64Array(n);
    for (const r of R) r.i.forEach((i, k) => { grad[i]! -= r.g[k]! * r.e; diag[i]! += r.g[k]! * r.g[k]!; });
    // the step: (J'J + damp) x = -J'e, by conjugate gradients
    const x = new Float64Array(n), res = Float64Array.from(grad), pre = diag.map((d) => 1 / (d * (1 + damp) + 1e-12));
    const z = res.map((v, i) => v * pre[i]!), dir = Float64Array.from(z);
    let rz = res.reduce((s, v, i) => s + v * z[i]!, 0);
    const first = rz;
    for (let it = 0; it < 250 && rz > first * 1e-14; it++) {
      const q = new Float64Array(n);
      for (const r of R) { let t = 0; for (let k = 0; k < r.i.length; k++) t += r.g[k]! * dir[r.i[k]!]!; for (let k = 0; k < r.i.length; k++) q[r.i[k]!]! += r.g[k]! * t; }
      for (let i = 0; i < n; i++) q[i]! += (damp * diag[i]! + 1e-12) * dir[i]!;
      const along = dir.reduce((s, v, i) => s + v * q[i]!, 0);
      if (!(along > 0)) break;
      const step = rz / along;
      for (let i = 0; i < n; i++) { x[i]! += step * dir[i]!; res[i]! -= step * q[i]!; }
      const next = res.map((v, i) => v * pre[i]!), now = res.reduce((s, v, i) => s + v * next[i]!, 0);
      for (let i = 0; i < n; i++) dir[i] = next[i]! + (now / rz) * dir[i]!;
      rz = now;
    }
    const keptS = S.map((s) => s), keptP = meet.map((v) => P[v]!);
    S.forEach((s, f) => { S[f] = moved(s, Array.from({ length: freedom[s.type] }, (_, k) => x[at[f]! + k]!)) as typeof s; });
    meet.forEach((v) => { const iv = where.get(v)!; P[v] = add(P[v]!, [x[iv]!, x[iv + 1]!, x[iv + 2]!]); });
    if (rows(firm).reduce((s, r) => s + r.e * r.e, 0) > cost) { keptS.forEach((s, f) => { S[f] = s; }); meet.forEach((v, k) => { P[v] = keptP[k]!; }); damp *= 30; if (damp > 1e3) { firm *= 10; damp = 1e-6; } continue; }
    damp = Math.max(1e-9, damp / 10);
    if (worst() < 1e-9) break;
    if (round % 4 === 3 && firm < 1e8) firm *= 10;
  }
  // the last of it: each corner onto its own surfaces, which now meet there (all at once, by Newton's way: taking them one after another crawls where two meet at a small angle)
  for (const v of meet) {
    let p = P[v]!;
    const list = [...on[v]!];
    for (let it = 0; it < 30; it++) {
      const e = list.map((f) => off(S[f]!, p));
      if (Math.max(...e.map(Math.abs)) < 1e-11) break;
      const N = list.map((f) => facingAt(S[f]!, p));
      p = sub(p, leastStep(N, e));
    }
    if (len(sub(p, points[v]!)) < reach) P[v] = p;
  }
  on.forEach((faces, v) => { if (faces.size === 1) { const s = S[[...faces][0]!]!; P[v] = sub(P[v]!, mul(facingAt(s, P[v]!), off(s, P[v]!))); } });
  return { vertices: P, surfaces: S, worst: worst() };
}
