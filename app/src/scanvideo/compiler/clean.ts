// The cleanup of a scanned body (`dec_scan_fresh_link`), for any shape: bumps narrower than asked are smoothed away (`fair.ts`), faces the surface all but says are flat are made flat, parts it all but says are
// turned are made round, and no point ends further from the scan than the person allows; how far points did move is answered. Pure: corners and triangles in millimetres in, the same out. The object stands on
// the page (z = 0), but nothing about its shape is taken for granted.
import { evenFacing, fair, lightly, netOf, type Net } from "./fair.ts";

export interface CleanChoice { /** mm no point moves further than, from the scan */ within: number; /** mm: bumps narrower than about this are smoothed away */ width: number; smooth: boolean; flat: boolean; round: boolean }
export interface Cleaned {
  vertices: Float32Array; triangles: Uint32Array;
  /** for each triangle: 0 as scanned or smoothed, 1 made flat, 2 made round */ kind: Uint8Array;
  /** how many faces were made flat, and the share of the surface made round (0 to 1) */ flats: number; round: number;
  /** how far points ended from the scan's surface, mm: the furthest and the one in the middle; and the share held at the limit (0 to 1) */ most: number; typical: number; held: number;
}
export interface Scanned { vertices: Float32Array; triangles: Uint32Array; /** its largest length, mm */ size: number; /** the `within` and the `width` that suit it, mm */ within: number; width: number }

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k], dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: V3): number => Math.hypot(a[0], a[1], a[2]), unit = (a: V3): V3 => mul(a, 1 / (length(a) || 1));
const at = (p: ArrayLike<number>, i: number): V3 => [p[3 * i]!, p[3 * i + 1]!, p[3 * i + 2]!];

/** The corners at the same place made one, and the loose bits dropped (under a fiftieth of the largest piece). */
export function scanned(positions: ArrayLike<number>): Scanned {
  const ids = new Map<string, number>(), verts: number[] = [], all: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const k = `${Math.round(positions[i]! * 1e4)},${Math.round(positions[i + 1]! * 1e4)},${Math.round(positions[i + 2]! * 1e4)}`;
    let v = ids.get(k);
    if (v === undefined) { ids.set(k, (v = verts.length / 3)); verts.push(positions[i]!, positions[i + 1]!, positions[i + 2]!); }
    all.push(v);
  }
  const root = Array.from({ length: verts.length / 3 }, (_, i) => i);
  const find = (v: number): number => { while (root[v] !== v) v = root[v] = root[root[v]!]!; return v; };
  for (let t = 0; t < all.length; t += 3) for (const k of [1, 2]) root[find(all[t + k]!)] = find(all[t]!);
  const area = new Map<number, number>(), of = (t: number): number => length(cross(sub(at(verts, all[t + 1]!), at(verts, all[t]!)), sub(at(verts, all[t + 2]!), at(verts, all[t]!)))) / 2;
  for (let t = 0; t < all.length; t += 3) area.set(find(all[t]!), (area.get(find(all[t]!)) ?? 0) + of(t));
  const most = Math.max(...area.values()), map = new Int32Array(verts.length / 3).fill(-1), vertices: number[] = [], triangles: number[] = [];
  for (let t = 0; t < all.length; t += 3) {
    if (area.get(find(all[t]!))! < most / 50) continue;
    for (let k = 0; k < 3; k++) { const v = all[t + k]!; if (map[v]! < 0) { map[v] = vertices.length / 3; vertices.push(...at(verts, v)); } triangles.push(map[v]!); }
  }
  const out = { vertices: new Float32Array(vertices), triangles: Uint32Array.from(triangles) };
  const size = Math.max(...[0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < vertices.length; i += 3) { lo = Math.min(lo, vertices[i]!); hi = Math.max(hi, vertices[i]!); } return hi - lo; }));
  // (a video scan's lumps are a few millimetres deep and a finger wide; a small object's are less)
  return { ...out, size, within: Math.round(10 * Math.max(0.5, Math.min(4, size / 25))) / 10, width: Math.round(Math.max(10, Math.min(30, size / 3))) };
}

/** The nearest point of the scan's surface to a point, if it is within `far`. */
function nearest(scan: Scanned, far: number): (p: V3) => V3 | null {
  const cell = Math.max(2, far), cells = new Map<number, number[]>(), { vertices: P, triangles: T } = scan;
  const key = (x: number, y: number, z: number): number => ((x + 4096) * 8192 + y + 4096) * 8192 + z + 4096;
  for (let t = 0; t < T.length; t += 3) {
    const c = [at(P, T[t]!), at(P, T[t + 1]!), at(P, T[t + 2]!)];
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(c[0]![k]!, c[1]![k]!, c[2]![k]!) / cell)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(c[0]![k]!, c[1]![k]!, c[2]![k]!) / cell));
    for (let x = lo[0]!; x <= hi[0]!; x++) for (let y = lo[1]!; y <= hi[1]!; y++) for (let z = lo[2]!; z <= hi[2]!; z++) { const k = key(x, y, z), list = cells.get(k); if (list) list.push(t); else cells.set(k, [t]); }
  }
  const onto = (p: V3, a: V3, b: V3, c: V3): V3 => {
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a;
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, mul(ab, d1 / (d1 - d3)));
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, mul(ac, d2 / (d2 - d6)));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, mul(sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6)));
    const s = 1 / (va + vb + vc);
    return add(a, add(mul(ab, vb * s), mul(ac, vc * s)));
  };
  return (p) => {
    const x = Math.floor(p[0] / cell), y = Math.floor(p[1] / cell), z = Math.floor(p[2] / cell);
    let best: V3 | null = null, far2 = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const t of cells.get(key(x + i, y + j, z + k)) ?? []) {
      const q = onto(p, at(P, T[t]!), at(P, T[t + 1]!), at(P, T[t + 2]!)), d = sub(q, p), d2 = dot(d, d);
      if (d2 < far2) { far2 = d2; best = q; }
    }
    return best;
  };
}

interface Shape { P: Float64Array; T: Uint32Array; normals: V3[]; areas: number[]; round: number[][] }
function shapeOf(vertices: ArrayLike<number>, T: Uint32Array): Shape {
  const P = Float64Array.from(vertices), n = P.length / 3, sums: V3[] = Array.from({ length: n }, () => [0, 0, 0]), areas = new Array<number>(n).fill(0), round: Set<number>[] = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < T.length; t += 3) {
    const a = at(P, T[t]!), x = cross(sub(at(P, T[t + 1]!), a), sub(at(P, T[t + 2]!), a));
    for (let k = 0; k < 3; k++) { const v = T[t + k]!, o = T[t + ((k + 1) % 3)]!; sums[v] = add(sums[v]!, x); areas[v]! += length(x) / 6; round[v]!.add(o); round[o]!.add(v); }
  }
  return { P, T, normals: sums.map(unit), areas, round: round.map((s) => [...s]) };
}

function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[p]![c]!)) p = r;
    [A[c], A[p]] = [A[p]!, A[c]!]; [b[c], b[p]] = [b[p]!, b[c]!];
    if (Math.abs(A[c]![c]!) < 1e-12) return null;
    for (let r = c + 1; r < n; r++) { const k = A[r]![c]! / A[c]![c]!; for (let j = c; j < n; j++) A[r]![j]! -= k * A[c]![j]!; b[r]! -= k * b[c]!; }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]!; for (let j = r + 1; j < n; j++) s -= A[r]![j]! * x[j]!; x[r] = s / A[r]![r]!; }
  return x;
}
const least = (rows: number[][], values: number[], weights: number[]): number[] | null => {
  const n = rows[0]!.length, A = Array.from({ length: n }, () => new Array<number>(n).fill(0)), b = new Array<number>(n).fill(0);
  rows.forEach((row, i) => { for (let r = 0; r < n; r++) { b[r]! += weights[i]! * row[r]! * values[i]!; for (let s = 0; s < n; s++) A[r]![s]! += weights[i]! * row[r]! * row[s]!; } });
  for (let r = 0; r < n; r++) A[r]![r]! += 1e-9;
  return solve(A, b);
};

interface Plane { n: V3; o: V3 }
const planeFit = (s: Shape, ids: readonly number[]): Plane => {
  let n: V3 = [0, 0, 0], o: V3 = [0, 0, 0], sum = 0;
  for (const v of ids) { const a = s.areas[v]!; n = add(n, mul(s.normals[v]!, a)); o = add(o, mul(at(s.P, v), a)); sum += a; }
  n = unit(n); o = mul(o, 1 / (sum || 1));
  // (tipped to fit the points themselves, not only the way they face)
  const e = unit(cross(n, Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), f = cross(n, e);
  const d = ids.map((v) => sub(at(s.P, v), o)), w = least(d.map((p) => [1, dot(p, e), dot(p, f)]), d.map((p) => dot(p, n)), ids.map((v) => s.areas[v]!));
  return w ? { n: unit(sub(sub(n, mul(e, w[1]!)), mul(f, w[2]!))), o: add(o, mul(n, w[0]!)) } : { n, o };
};
/** How far a face stands from flat over its own width (its second order part), and the most it curves, one over mm. */
function curve(s: Shape, ids: readonly number[], { n, o }: Plane): { bow: number; bend: number } {
  const e = unit(cross(n, Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), f = cross(n, e);
  const d = ids.map((v) => sub(at(s.P, v), o)), rows = d.map((p) => { const x = dot(p, e), y = dot(p, f); return [1, x, y, x * x, x * y, y * y]; });
  const w = least(rows, d.map((p) => dot(p, n)), ids.map((v) => s.areas[v]!));
  if (!w) return { bow: Infinity, bend: Infinity };
  const second = rows.map((r) => w[3]! * r[3]! + w[4]! * r[4]! + w[5]! * r[5]!).sort((a, b) => a - b);
  const mid = w[3]! + w[5]!, apart = Math.hypot(w[3]! - w[5]!, w[4]!);
  return { bow: second[Math.floor(0.98 * (second.length - 1))]! - second[Math.floor(0.02 * (second.length - 1))]!, bend: Math.abs(mid) + apart };
}

/** The corners of each face that is flat to within `tol`, with its plane; `s` carries facings evened among those that agree (`evenFacing`). */
function flatFaces(s: Shape, tol: number, plain: readonly V3[]): { ids: number[]; plane: Plane }[] {
  const n = s.P.length / 3, total = s.areas.reduce((a, b) => a + b, 0), taken = new Uint8Array(n), out: { ids: number[]; plane: Plane }[] = [];
  const span = Math.max(...[0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (let v = 0; v < n; v++) { lo = Math.min(lo, s.P[3 * v + k]!); hi = Math.max(hi, s.P[3 * v + k]!); } return hi - lo; }));
  // (seeds where the faces round about agree best first: the middle of a flat place, not its rim)
  const even = s.round.map((list, v) => list.reduce((w, o) => Math.min(w, dot(s.normals[v]!, s.normals[o]!)), 1));
  const order = Array.from({ length: n }, (_, v) => v).sort((a, b) => even[b]! - even[a]!);
  const tried = new Uint8Array(n);
  for (const seed of order) {
    if (taken[seed] || tried[seed] || even[seed]! < 0.97) continue;
    let plane: Plane = { n: s.normals[seed]!, o: at(s.P, seed) };
    const ids = [seed], mine = new Set(ids);
    let fitted = 1;
    for (let h = 0; h < ids.length; h++) {
      for (const o of s.round[ids[h]!]!) {
        if (mine.has(o) || taken[o] || dot(s.normals[o]!, plane.n) < 0.9 || Math.abs(dot(sub(at(s.P, o), plane.o), plane.n)) > tol) continue;
        mine.add(o); ids.push(o);
      }
      if (ids.length >= 2 * fitted && ids.length > 12) { plane = planeFit(s, ids); fitted = ids.length; }
    }
    for (const v of ids) tried[v] = 1;
    if (ids.reduce((a, v) => a + s.areas[v]!, 0) < Math.max(80, 0.02 * total)) continue;
    plane = planeFit(s, ids);
    const { bow, bend } = curve(s, ids, plane);
    // (a face that is really curved bows from its plane: a ring's side, a mug's wall)
    if (bow > 0.85 * tol || (bend * span > 0.45 && bow > 0.7 * tol)) continue;
    // (and a flat face's corners face all but one way; a ring's band does not, which its bow cannot see)
    let turned = 0, all = 0;
    for (const v of ids) { turned += s.areas[v]! * Math.acos(Math.max(-1, Math.min(1, dot(plain[v]!, plane.n)))); all += s.areas[v]!; }
    if (turned / all > 0.22) continue;
    for (const v of ids) taken[v] = 1;
    out.push({ ids, plane });
  }
  // (parts of one face found apart are made one: touching, facing alike and in one plane, or it comes out stepped)
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < out.length && !again; i++) for (let j = i + 1; j < out.length && !again; j++) {
      const a = out[i]!, b = out[j]!;
      if (dot(a.plane.n, b.plane.n) < 0.98 || Math.abs(dot(sub(b.plane.o, a.plane.o), a.plane.n)) > 2 * tol) continue;
      const near = new Set<number>(a.ids);
      for (let ring = 0; ring < 6; ring++) for (const v of [...near]) for (const o of s.round[v]!) near.add(o);
      if (!b.ids.some((v) => near.has(v))) continue;
      const ids = [...a.ids, ...b.ids];
      out[i] = { ids, plane: planeFit(s, ids) };
      out.splice(j, 1);
      again = true;
    }
  }
  // (each face grown out to its real edge, a point of the edge being on both faces; then its own holes filled)
  return out.map(({ ids, plane }) => {
    const on = new Uint8Array(n);
    for (const v of ids) on[v] = 1;
    const grow = (rounds: number, takes: (v: number) => boolean): void => {
      for (let pass = 0; pass < rounds; pass++) {
        const more: number[] = [];
        for (let v = 0; v < n; v++) if (!on[v] && takes(v)) more.push(v);
        for (const v of more) on[v] = 1;
      }
    };
    grow(8, (v) => Math.abs(dot(sub(at(s.P, v), plane.o), plane.n)) < tol && dot(s.normals[v]!, plane.n) > 0.5 && s.round[v]!.some((o) => on[o]));
    grow(8, (v) => Math.abs(dot(sub(at(s.P, v), plane.o), plane.n)) < 2 * tol && s.round[v]!.filter((o) => on[o]).length >= 0.55 * s.round[v]!.length);
    // (a dent or a lump with nothing but this face all round it is part of the face, if it is small beside it)
    const count = on.reduce((a, b) => a + b, 0), seen = new Uint8Array(n);
    for (let v = 0; v < n; v++) {
      if (on[v] || seen[v]) continue;
      const hole = [v];
      seen[v] = 1;
      for (let h = 0; h < hole.length; h++) for (const o of s.round[hole[h]!]!) if (!on[o] && !seen[o]) { seen[o] = 1; hole.push(o); }
      if (hole.length < 0.2 * count) for (const u of hole) on[u] = 1;
    }
    return { ids: Array.from({ length: n }, (_, v) => v).filter((v) => on[v]), plane };
  });
}

interface Axis { o: V3; d: V3 }
/** The line the most of the surface is turned about: every way a turned surface faces passes through it. */
function axisOf(s: Shape): Axis | null {
  const n = s.P.length / 3, total = s.areas.reduce((a, b) => a + b, 0);
  let mid: V3 = [0, 0, 0];
  for (let v = 0; v < n; v++) mid = add(mid, mul(at(s.P, v), s.areas[v]! / total));
  const step = Math.max(1, Math.floor(n / 4000));
  const picks = Array.from({ length: Math.ceil(n / step) }, (_, i) => i * step).filter((v) => v < n);
  const residual = (o: V3, d: V3, v: number): number => { const r = cross(d, sub(at(s.P, v), o)), l = length(r); return l < 1 ? 0 : dot(r, s.normals[v]!) / l; };
  let best: Axis | null = null, score = 0;
  for (const start of [[0, 0, 1], [1, 0, 0], [0, 1, 0]] as V3[]) {
    let o = mid, d = start;
    for (let turn = 0; turn < 40; turn++) {
      const e = unit(cross(d, Math.abs(d[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), f = cross(d, e);
      // (what is far off the axis' word, a handle, is listened to less and less)
      const sure = Math.max(0.05, 0.4 * 0.85 ** turn);
      const rows: number[][] = [], values: number[] = [], weights: number[] = [];
      for (const v of picks) {
        const r = residual(o, d, v), w = s.areas[v]! / (1 + (r / sure) ** 2) ** 2;
        rows.push([[add(o, mul(e, 0.1)), d], [add(o, mul(f, 0.1)), d], [o, unit(add(d, mul(e, 1e-3)))], [o, unit(add(d, mul(f, 1e-3)))]].map(([oo, dd], k) => (residual(oo!, dd!, v) - r) / (k < 2 ? 0.1 : 1e-3)));
        values.push(-r); weights.push(w);
      }
      const x = least(rows, values, weights);
      if (!x) break;
      o = add(o, add(mul(e, Math.max(-5, Math.min(5, x[0]!))), mul(f, Math.max(-5, Math.min(5, x[1]!)))));
      d = unit(add(d, add(mul(e, Math.max(-0.2, Math.min(0.2, x[2]!))), mul(f, Math.max(-0.2, Math.min(0.2, x[3]!))))));
    }
    const fits = picks.reduce((a, v) => a + (Math.abs(residual(o, d, v)) < 0.15 ? s.areas[v]! : 0), 0);
    if (fits > score) { score = fits; best = { o, d }; }
  }
  return best;
}

/** Corners that lie on the one profile turned about `axis`, moved onto it. Answers which were, or nothing where too little of the body is round. */
function makeRound(s: Shape, axis: Axis, within: number, size: number): Uint8Array | null {
  const n = s.P.length / 3, TURNS = 18, NEEDED = 12, wide = Math.max(2, size / 50);
  const h: number[] = [], r: number[] = [], nr: number[] = [], nh: number[] = [], turn: number[] = [], out: V3[] = [], aside: number[] = [];
  const e = unit(cross(axis.d, Math.abs(axis.d[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), f = cross(axis.d, e);
  for (let v = 0; v < n; v++) {
    const p = sub(at(s.P, v), axis.o), up = dot(p, axis.d), x = sub(p, mul(axis.d, up)), far = length(x), way = far > 1e-6 ? mul(x, 1 / far) : e;
    h[v] = up; r[v] = far; out[v] = way;
    const flat = dot(s.normals[v]!, way), high = dot(s.normals[v]!, axis.d), l = Math.hypot(flat, high) || 1;
    nr[v] = flat / l; nh[v] = high / l;
    aside[v] = Math.abs(dot(s.normals[v]!, cross(axis.d, way))); // (a turned surface never faces round the way it is turned)
    turn[v] = Math.min(TURNS - 1, Math.floor(((Math.atan2(dot(x, f), dot(x, e)) + Math.PI) / (2 * Math.PI)) * TURNS));
  }
  const key = (i: number, j: number): number => (i + 4096) * 8192 + j + 4096;
  const cells = new Map<number, number[]>();
  for (let v = 0; v < n; v++) { const k = key(Math.floor(r[v]! / wide), Math.floor(h[v]! / wide)), list = cells.get(k); if (list) list.push(v); else cells.set(k, [v]); }
  const by = new Float64Array(n), on = new Uint8Array(n), close = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    const i = Math.floor(r[v]! / wide), j = Math.floor(h[v]! / wide), gaps: number[] = [], turns = new Set<number>();
    // (those of the same profile near by: close in distance from the axis and height, and facing the same way there)
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = cells.get(key(i + a, j + b));
      if (!list) continue;
      for (let k = 0; k < list.length; k += Math.max(1, Math.floor(list.length / 60))) {
        const u = list[k]!, dr = r[u]! - r[v]!, dh = h[u]! - h[v]!;
        if (dr * dr + dh * dh > wide * wide || nr[u]! * nr[v]! + nh[u]! * nh[v]! < 0.85) continue;
        gaps.push(dr * (nr[u]! + nr[v]!) / 2 + dh * (nh[u]! + nh[v]!) / 2); turns.add(turn[u]!);
      }
    }
    // (only where it goes most of the way round: a handle does not)
    if (turns.size < (r[v]! < 3 * wide ? NEEDED / 2 : NEEDED)) continue;
    gaps.sort((a, b) => a - b);
    const gap = gaps[gaps.length >> 1]!;
    // (what stands further off than may move is something else's surface, a handle's root: left alone)
    if (Math.abs(gap) > within || aside[v]! > 0.35) continue;
    by[v] = gap; on[v] = 1;
    if (Math.abs(gap) <= Math.min(within / 2, size / 80) && aside[v]! < 0.2) close[v] = 1;
  }
  // (round only if it all but is: half or more of its sides very near the profile. Its ends lie on any profile and say nothing)
  let sides = 0, near = 0;
  for (let v = 0; v < n; v++) if (Math.abs(nh[v]!) < 0.9) { sides += s.areas[v]!; if (close[v]) near += s.areas[v]!; }
  if (near < 0.5 * sides) return null;
  // (eased in across the neighbours: a corner moved beside one left was a spike)
  let weight = Float64Array.from(on), move: V3[] = Array.from({ length: n }, (_, v) => mul(add(mul(out[v]!, nr[v]!), mul(axis.d, nh[v]!)), by[v]!));
  for (let step = 0; step < 40; step++) {
    const w = weight.slice(), m = move.slice();
    for (let v = 0; v < n; v++) {
      let sum = weight[v]!, to = move[v]!;
      for (const o of s.round[v]!) { sum += weight[o]!; to = add(to, move[o]!); }
      w[v] = sum / (s.round[v]!.length + 1); m[v] = mul(to, 1 / (s.round[v]!.length + 1));
    }
    weight = w; move = m;
  }
  for (let v = 0; v < n; v++) if (move[v]![0] || move[v]![1] || move[v]![2]) {
    const p = add(at(s.P, v), move[v]!);
    s.P[3 * v] = p[0]; s.P[3 * v + 1] = p[1]; s.P[3 * v + 2] = p[2];
  }
  return on;
}

/** The scan cleaned as chosen. Always worked from the scan, so nothing wears away as the choices are changed. */
export function cleaned(scan: Scanned, choice: CleanChoice): Cleaned {
  const within = Math.max(0, choice.within), width = Math.max(4, choice.width);
  const net: Net = netOf(scan.vertices, scan.triangles), n = net.n, T = scan.triangles, held = new Uint8Array(n);
  let flats = 0, round = 0;
  const light = within > 0 ? lightly(net, Math.min(8, width), Math.min(1.5, within)) : net.P;
  // (flat faces are read from a surface with the grain and the small lumps off, facings evened up to the edges)
  let faces: { ids: number[]; plane: Plane }[] = [];
  if (choice.flat && within > 0) {
    const base = lightly(net, Math.min(10, width), Math.min(2, within)), read = shapeOf(base, T), N = evenFacing(net, base);
    const plain = read.normals;
    read.normals = plain.map((_, v) => at(N, v));
    faces = flatFaces(read, Math.min(1.1, scan.size / 30), plain);
  }
  let P: Float64Array;
  if (choice.smooth && within > 0) P = fair(net, light, { width, within }, faces);
  else {
    P = Float64Array.from(net.P);
    for (const { ids, plane } of faces) for (const v of ids) {
      const p = at(P, v), q = sub(p, mul(plane.n, dot(sub(p, plane.o), plane.n)));
      P[3 * v] = q[0]; P[3 * v + 1] = q[1]; P[3 * v + 2] = q[2];
    }
  }
  const s = shapeOf(P, T);
  flats = faces.length;
  for (const { ids } of faces) for (const v of ids) held[v] = 1;
  if (choice.round && within > 0) {
    const axis = axisOf(s), before = s.P.slice(), on = axis && makeRound(s, axis, within, scan.size);
    // (a flat face stays as it is)
    if (on) for (let v = 0; v < n; v++) if (held[v] === 1) { for (let k = 0; k < 3; k++) s.P[3 * v + k] = before[3 * v + k]!; } else if (on[v]) held[v] = 2;
  }
  // (nothing ends further from the scan than asked; how far things did end is told)
  const near = nearest(scan, within + 2), off: number[] = [];
  let atLimit = 0;
  for (let v = 0; v < n; v++) {
    const p = at(s.P, v), q = near(p);
    let far = q ? length(sub(p, q)) : Infinity;
    if (far > within) {
      // (none of the scan near: back along the way it came)
      const from = q ?? at(net.P, v), d = sub(p, from), to = add(from, mul(d, within / (length(d) || 1)));
      s.P[3 * v] = to[0]; s.P[3 * v + 1] = to[1]; s.P[3 * v + 2] = to[2];
      far = within;
    }
    off.push(far);
    if (within > 0 && far >= 0.98 * within) atLimit++;
  }
  off.sort((a, b) => a - b);
  const kind = new Uint8Array(s.T.length / 3);
  let all = 0, made = 0;
  for (let t = 0; t < kind.length; t++) {
    const ids = [s.T[3 * t]!, s.T[3 * t + 1]!, s.T[3 * t + 2]!];
    const k = ids.every((v) => held[v] === 1) ? 1 : ids.every((v) => held[v]) ? 2 : 0;
    const a = at(s.P, ids[0]!), area = length(cross(sub(at(s.P, ids[1]!), a), sub(at(s.P, ids[2]!), a)));
    kind[t] = k; all += area;
    if (k === 2) made += area;
  }
  round = made / (all || 1);
  return { vertices: Float32Array.from(s.P), triangles: s.T, kind, flats, round, most: off[n - 1] ?? 0, typical: off[n >> 1] ?? 0, held: atLimit / (n || 1) };
}
