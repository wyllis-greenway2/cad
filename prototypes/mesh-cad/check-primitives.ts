// A self-check of app/src/meshcad/compiler/primitives.ts on parts made here, whose true surfaces are known. Run: node prototypes/mesh-cad/check-primitives.ts [name] [kind]
// (name: a part's name or a piece of it; kind: exact, fine or rough). It prints what was measured; nothing here is a gate.
// Each part comes three ways: as a coarse mesh with every corner on its surface (a CAD export), as a dense one with grain 0.1 mm, and as a dense one with its sharp edges rounded and grain 0.3 mm (a scan).
import type { Mesh, V3, Shape } from "../../app/src/meshcad/compiler/types.ts";
import * as K from "../../app/src/meshcad/compiler/kit.ts";
import { prepared, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { segment, sameShape } from "../../app/src/meshcad/compiler/primitives.ts";

const deg = 180 / Math.PI, TAU = 2 * Math.PI;
const clock = (): number => Number(process.hrtime.bigint()) / 1e6;
const e = (x: number): string => (x === 0 ? "0" : Math.abs(x) < 1e-3 ? x.toExponential(1) : x.toFixed(3));

// ---------- a part: a closed mesh, the true surface of each triangle ----------
interface Part { v: number[]; t: number[]; lab: number[]; shapes: Shape[]; seen: Map<string, number> }
const part = (): Part => ({ v: [], t: [], lab: [], shapes: [], seen: new Map() });
/** The number of the corner at `p`: corners at one spot are one corner, so that the faces hang together. */
function corner(o: Part, p: V3): number {
  const key = `${Math.round(p[0] * 1e7)},${Math.round(p[1] * 1e7)},${Math.round(p[2] * 1e7)}`, had = o.seen.get(key);
  if (had !== undefined) return had;
  o.v.push(p[0], p[1], p[2]); o.seen.set(key, o.v.length / 3 - 1);
  return o.v.length / 3 - 1;
}
const surface = (o: Part, s: Shape): number => o.shapes.push(s) - 1;
/** A triangle on surface `id`, turned so that it faces the way `out` says at its middle. */
function tri(o: Part, a: V3, b: V3, c: V3, id: number, out: V3 | ((m: V3) => V3)): void {
  const n = K.cross(K.sub(b, a), K.sub(c, a));
  if (K.len(n) < 1e-12) return;
  const mid = K.mul(K.add(K.add(a, b), c), 1 / 3), want = typeof out === "function" ? out(mid) : out;
  const ia = corner(o, a), ib = corner(o, b), ic = corner(o, c);
  if (ia === ib || ib === ic || ia === ic) return;
  if (K.dot(n, want) >= 0) o.t.push(ia, ib, ic); else o.t.push(ia, ic, ib);
  o.lab.push(id);
}
/** A flat face with corners in order round it, seen as a fan from the first. */
function flat(o: Part, pts: V3[], out: V3): number {
  const id = surface(o, { type: "plane", o: pts[0]!, a: out });
  for (let i = 1; i + 1 < pts.length; i++) tri(o, pts[0]!, pts[i]!, pts[i + 1]!, id, out);
  return id;
}
/** A flat four-sided face with a round hole: only the four corners lie on its outside, so its neighbours need no corners in between. `at` gives the point of (u, v) of the face. */
function holed(o: Part, at: (u: number, v: number) => V3, rect: [number, number, number, number], c: [number, number], r: number, n: number, out: V3, turn = 0): number {
  const id = surface(o, { type: "plane", o: at(rect[0], rect[1]), a: out });
  const cs: [number, number][] = [[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]]];
  const A = cs.map((q) => Math.atan2(q[1] - c[1], q[0] - c[0])).map((a, _, all) => a - all[0]!).map((a) => (a < 0 ? a + TAU : a));
  A.push(TAU);
  const a0 = Math.atan2(cs[0]![1] - c[1], cs[0]![0] - c[0]), j0 = Math.round((a0 - turn) / (TAU / n));
  const inner = (j: number): V3 => { const a = turn + ((j0 + j) * TAU) / n; return at(c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)); };
  const B = (j: number): number => turn + ((j0 + j) * TAU) / n - a0;
  let i = 0, j = 0;
  while (i < 4 || j < n) {
    const outer = (k: number): V3 => at(cs[k % 4]![0], cs[k % 4]![1]);
    if (i < 4 && (j === n || A[i + 1]! <= B(j + 1))) { tri(o, outer(i), outer(i + 1), inner(j), id, out); i++; }
    else { tri(o, outer(i), inner(j + 1), inner(j), id, out); j++; }
  }
  return id;
}
/** The wall of a round hole or pin between two circles of n points: `from` and `to` are the middles of the two ends. `inward`: a hole. */
function wall(o: Part, from: V3, to: V3, r: number, n: number, inward: boolean, turn = 0, x0?: V3): number {
  const a = K.unit(K.sub(to, from)), x = x0 ?? K.square(a), y = K.cross(a, x);
  const id = surface(o, { type: "cylinder", o: from, a, r });
  const at = (c: V3, k: number): V3 => { const t = turn + (k * TAU) / n; return K.add(c, K.add(K.mul(x, r * Math.cos(t)), K.mul(y, r * Math.sin(t)))); };
  const out = (m: V3): V3 => { const d = K.sub(m, from), w = K.sub(d, K.mul(a, K.dot(d, a))); return inward ? K.mul(w, -1) : w; };
  for (let k = 0; k < n; k++) { tri(o, at(from, k), at(from, k + 1), at(to, k + 1), id, out); tri(o, at(from, k), at(to, k + 1), at(to, k), id, out); }
  return id;
}
/** A turned part: the outline in (distance from the z axis, height), the stuff on its left, each piece of it one surface. A piece is a straight line to `to`, or an arc about `c` cut into `cut` steps. */
type Piece = { to: [number, number]; c?: [number, number]; cut?: number };
function turned(o: Part, start: [number, number], pieces: Piece[], n: number): void {
  let from = start;
  for (const piece of pieces) {
    const pts: [number, number][] = [from];
    let shape: Shape;
    if (piece.c) {
      const c = piece.c, r = Math.hypot(from[0] - c[0], from[1] - c[1]), a0 = Math.atan2(from[1] - c[1], from[0] - c[0]);
      let a1 = Math.atan2(piece.to[1] - c[1], piece.to[0] - c[0]);
      if (a1 <= a0 + 1e-12) a1 += TAU; // (arcs turn left, as the outline does)
      for (let k = 1; k < piece.cut!; k++) { const a = a0 + ((a1 - a0) * k) / piece.cut!; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
      shape = c[0] === 0 ? { type: "sphere", o: [0, 0, c[1]], r } : { type: "torus", o: [0, 0, c[1]], a: [0, 0, 1], r: c[0], small: r };
    } else {
      const dr = piece.to[0] - from[0], dz = piece.to[1] - from[1];
      if (Math.abs(dz) < 1e-12) shape = { type: "plane", o: [0, 0, from[1]], a: [0, 0, dr > 0 ? -1 : 1] };
      else if (Math.abs(dr) < 1e-12) shape = { type: "cylinder", o: [0, 0, 0], a: [0, 0, 1], r: from[0] };
      else { const z0 = from[1] - (from[0] * dz) / dr, up = dr / dz > 0 ? 1 : -1; shape = { type: "cone", o: [0, 0, z0], a: [0, 0, up], half: Math.atan(Math.abs(dr / dz)) }; }
    }
    pts.push(piece.to);
    const id = surface(o, shape);
    for (let s = 0; s + 1 < pts.length; s++) {
      const a = pts[s]!, b = pts[s + 1]!, side: V3 = [b[1] - a[1], 0, -(b[0] - a[0])]; // (the outward side of the line, at angle 0)
      for (let k = 0; k < n; k++) {
        const t0 = (k * TAU) / n, t1 = ((k + 1) * TAU) / n, at = (q: [number, number], t: number): V3 => [q[0] * Math.cos(t), q[0] * Math.sin(t), q[1]];
        const out = (m: V3): V3 => { const t = Math.atan2(m[1], m[0]); return [side[0] * Math.cos(t), side[0] * Math.sin(t), side[2]]; };
        tri(o, at(a, t0), at(a, t1), at(b, t1), id, out); tri(o, at(a, t0), at(b, t1), at(b, t0), id, out);
      }
    }
    from = piece.to;
  }
}

// ---------- the parts ----------
function block(): Part {
  const o = part(), X = 40, Y = 30, Z = 20, p = (x: number, y: number, z: number): V3 => [x * X, y * Y, z * Z];
  flat(o, [p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0)], [0, 0, -1]); flat(o, [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], [0, 0, 1]);
  flat(o, [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], [0, -1, 0]); flat(o, [p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1)], [0, 1, 0]);
  flat(o, [p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1)], [-1, 0, 0]); flat(o, [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)], [1, 0, 0]);
  return o;
}
function holedBlock(): Part {
  const o = part(), X = 40, Y = 30, Z = 15, n = 24, c: [number, number] = [22, 14], r = 6;
  holed(o, (u, v) => [u, v, 0], [0, 0, X, Y], c, r, n, [0, 0, -1]); holed(o, (u, v) => [u, v, Z], [0, 0, X, Y], c, r, n, [0, 0, 1]);
  wall(o, [c[0], c[1], 0], [c[0], c[1], Z], r, n, true, 0, [1, 0, 0]);
  flat(o, [[0, 0, 0], [X, 0, 0], [X, 0, Z], [0, 0, Z]], [0, -1, 0]); flat(o, [[0, Y, 0], [X, Y, 0], [X, Y, Z], [0, Y, Z]], [0, 1, 0]);
  flat(o, [[0, 0, 0], [0, Y, 0], [0, Y, Z], [0, 0, Z]], [-1, 0, 0]); flat(o, [[X, 0, 0], [X, Y, 0], [X, Y, Z], [X, 0, Z]], [1, 0, 0]);
  return o;
}
/** Three rounds of radius 10, 7 and 4, a slanted step between the last two, flat ends and a flat shoulder. */
function shaft(): Part {
  const o = part();
  turned(o, [0, 0], [{ to: [10, 0] }, { to: [10, 15] }, { to: [7, 15] }, { to: [7, 33] }, { to: [4, 36] }, { to: [4, 50] }, { to: [0, 50] }], 32);
  return o;
}
/** A ball of radius 12 on a stem of radius 5. */
function ballOnStem(): Part {
  const o = part(), zc = 30, r = 12, rs = 5, dz = Math.sqrt(r * r - rs * rs);
  turned(o, [0, 0], [{ to: [rs, 0] }, { to: [rs, zc - dz] }, { to: [0, zc + r], c: [0, zc], cut: 14 }], 32);
  return o;
}
function ring(): Part {
  const o = part();
  turned(o, [26, 0], [{ to: [26, 0], c: [20, 0], cut: 16 }], 40);
  return o;
}
/** A block whose four upright edges are rounded with radius 5. */
function filleted(): Part {
  const o = part(), X = 40, Y = 30, Z = 20, r = 5, cut = 6;
  const cs: [number, number, number][] = [[X - r, Y - r, 0], [r, Y - r, 1], [r, r, 2], [X - r, r, 3]]; // (each round's middle and the quarter it starts at)
  const ringAt = (z: number): V3[] => cs.flatMap(([cx, cy, q]) => Array.from({ length: cut + 1 }, (_, k): V3 => { const a = ((q + k / cut) * TAU) / 4; return [cx + r * Math.cos(a), cy + r * Math.sin(a), z]; }));
  const lo = ringAt(0), hi = ringAt(Z), m = lo.length;
  const bottom = surface(o, { type: "plane", o: [0, 0, 0], a: [0, 0, -1] }), top = surface(o, { type: "plane", o: [0, 0, Z], a: [0, 0, 1] });
  for (let i = 1; i + 1 < m; i++) { tri(o, lo[0]!, lo[i]!, lo[i + 1]!, bottom, [0, 0, -1]); tri(o, hi[0]!, hi[i]!, hi[i + 1]!, top, [0, 0, 1]); }
  cs.forEach(([cx, cy, q], k) => {
    const id = surface(o, { type: "cylinder", o: [cx, cy, 0], a: [0, 0, 1], r }), out = (p: V3): V3 => [p[0] - cx, p[1] - cy, 0];
    for (let s = 0; s < cut; s++) { const i = k * (cut + 1) + s; tri(o, lo[i]!, lo[i + 1]!, hi[i + 1]!, id, out); tri(o, lo[i]!, hi[i + 1]!, hi[i]!, id, out); }
    const i = k * (cut + 1) + cut, j = (i + 1) % m, a = ((q + 1.5) * TAU) / 4, n: V3 = [Math.round(Math.SQRT2 * Math.cos(a - TAU / 8)), Math.round(Math.SQRT2 * Math.sin(a - TAU / 8)), 0];
    const side = surface(o, { type: "plane", o: lo[i]!, a: n });
    tri(o, lo[i]!, lo[j]!, hi[j]!, side, n); tri(o, lo[i]!, hi[j]!, hi[i]!, side, n);
  });
  return o;
}
/** Two plates at a right angle, 6 thick, a hole of radius 5 through each. */
function bracket(): Part {
  const o = part(), L = 60, W = 40, H = 40, t = 6, r = 5, n = 24;
  holed(o, (u, v) => [u, v, 0], [0, 0, L, W], [38, 20], r, n, [0, 0, -1]);
  holed(o, (u, v) => [u, v, t], [t, 0, L, W], [38, 20], r, n, [0, 0, 1]);
  wall(o, [38, 20, 0], [38, 20, t], r, n, true, 0, [1, 0, 0]);
  holed(o, (u, v) => [0, u, v], [0, 0, W, H], [20, 26], r, n, [-1, 0, 0]);
  holed(o, (u, v) => [t, u, v], [0, t, W, H], [20, 26], r, n, [1, 0, 0]);
  wall(o, [0, 20, 26], [t, 20, 26], r, n, true, 0, [0, 1, 0]);
  flat(o, [[0, 0, H], [t, 0, H], [t, W, H], [0, W, H]], [0, 0, 1]);
  flat(o, [[L, 0, 0], [L, W, 0], [L, W, t], [L, 0, t]], [1, 0, 0]);
  for (const y of [0, W]) flat(o, [[0, y, 0], [L, y, 0], [L, y, t], [t, y, t], [t, y, H], [0, y, H]], [0, y ? 1 : -1, 0]);
  return o;
}
const PARTS: [string, () => Part][] = [["block", block], ["holed-block", holedBlock], ["shaft", shaft], ["ball-on-stem", ballOnStem], ["filleted-block", filleted], ["ring", ring], ["bracket", bracket]];

// ---------- the same part made dense, rounded, rough, tilted ----------
/** Every side longer than `h` cut in two, again and again, each new corner put onto its true surface (or onto both, on an edge). */
function dense(o: Part, h: number): Part {
  let v = o.v.slice(), t = o.t.slice(), lab = o.lab.slice();
  const BIG = 2 ** 26, key = (a: number, b: number): number => (a < b ? a * BIG + b : b * BIG + a);
  const d2 = (a: number, b: number): number => (v[3 * a]! - v[3 * b]!) ** 2 + (v[3 * a + 1]! - v[3 * b + 1]!) ** 2 + (v[3 * a + 2]! - v[3 * b + 2]!) ** 2;
  for (let pass = 0; pass < 60; pass++) {
    // a side is cut when it is too long and the longest of one of its triangles: that keeps the triangles from getting thin
    const cut = new Map<number, number[]>();
    for (let i = 0; i < t.length; i += 3) {
      let long = 0, at = -1;
      for (let k = 0; k < 3; k++) { const l = d2(t[i + k]!, t[i + ((k + 1) % 3)]!); if (l > long) { long = l; at = k; } }
      if (long > h * h) cut.set(key(t[i + at]!, t[i + ((at + 1) % 3)]!), []);
    }
    if (!cut.size) break;
    for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) cut.get(key(t[i + k]!, t[i + ((k + 1) % 3)]!))?.push(lab[i / 3]!);
    const mid = new Map<number, number>();
    for (const [k, ids] of cut) {
      const a = Math.floor(k / BIG), b = k % BIG;
      let p: V3 = [(v[3 * a]! + v[3 * b]!) / 2, (v[3 * a + 1]! + v[3 * b + 1]!) / 2, (v[3 * a + 2]! + v[3 * b + 2]!) / 2];
      const on = [...new Set(ids)];
      for (let round = 0; round < (on.length > 1 ? 12 : 1); round++) for (const id of on) p = K.projectTo(o.shapes[id]!, p);
      mid.set(k, v.length / 3); v.push(p[0], p[1], p[2]);
    }
    const nt: number[] = [], nl: number[] = [];
    const put = (a: number, b: number, c: number, l: number): void => { nt.push(a, b, c); nl.push(l); };
    for (let i = 0; i < t.length; i += 3) {
      const l = lab[i / 3]!, c = [t[i]!, t[i + 1]!, t[i + 2]!], m = [0, 1, 2].map((k) => mid.get(key(c[k]!, c[(k + 1) % 3]!)) ?? -1), count = m.filter((x) => x >= 0).length;
      if (count === 0) put(c[0]!, c[1]!, c[2]!, l);
      else if (count === 3) { put(c[0]!, m[0]!, m[2]!, l); put(m[0]!, c[1]!, m[1]!, l); put(m[2]!, m[1]!, c[2]!, l); put(m[0]!, m[1]!, m[2]!, l); }
      else if (count === 1) { const k = m.findIndex((x) => x >= 0); put(c[k]!, m[k]!, c[(k + 2) % 3]!, l); put(m[k]!, c[(k + 1) % 3]!, c[(k + 2) % 3]!, l); }
      else {
        const k = m.findIndex((x) => x < 0), a = c[k]!, b = c[(k + 1) % 3]!, far = c[(k + 2) % 3]!, mb = m[(k + 1) % 3]!, ma = m[(k + 2) % 3]!; // (the side a b is whole; mb lies on b far, ma on far a)
        put(ma, mb, far, l);
        if (d2(a, mb) < d2(b, ma)) { put(a, b, mb, l); put(a, mb, ma, l); } else { put(a, b, ma, l); put(b, mb, ma, l); }
      }
    }
    t = nt; lab = nl;
  }
  return { v, t, lab, shapes: o.shapes, seen: new Map() };
}
/** The corners near a sharp edge smoothed (each moved half way to the middle of its neighbours, `rounds` times), as a scanner rounds them. Corners further than `rings` sides from a sharp edge stay. */
function rounded(o: Part, rounds: number, rings: number): { part: Part; moved: number } {
  const nv = o.v.length / 3, ids: Set<number>[] = Array.from({ length: nv }, () => new Set()), near: Set<number>[] = Array.from({ length: nv }, () => new Set());
  for (let i = 0; i < o.t.length; i += 3) for (let k = 0; k < 3; k++) { const a = o.t[i + k]!; ids[a]!.add(o.lab[i / 3]!); near[a]!.add(o.t[i + ((k + 1) % 3)]!); near[a]!.add(o.t[i + ((k + 2) % 3)]!); }
  const ring = new Int32Array(nv).fill(-1);
  let front: number[] = [];
  for (let a = 0; a < nv; a++) {
    if (ids[a]!.size < 2) continue;
    const p: V3 = [o.v[3 * a]!, o.v[3 * a + 1]!, o.v[3 * a + 2]!], ns = [...ids[a]!].map((id) => K.normalAt(o.shapes[id]!, p));
    if (ns.some((n) => Math.abs(K.dot(n, ns[0]!)) < Math.cos(0.5))) { ring[a] = 0; front.push(a); }
  }
  for (let r = 1; r <= rings; r++) { const next: number[] = []; for (const a of front) for (const b of near[a]!) if (ring[b] < 0) { ring[b] = r; next.push(b); } front = next; }
  let v = Float64Array.from(o.v);
  for (let round = 0; round < rounds; round++) {
    const w = v.slice();
    for (let a = 0; a < nv; a++) {
      if (ring[a]! < 0) continue;
      let x = 0, y = 0, z = 0;
      for (const b of near[a]!) { x += v[3 * b]!; y += v[3 * b + 1]!; z += v[3 * b + 2]!; }
      const k = near[a]!.size;
      w[3 * a] = (v[3 * a]! + x / k) / 2; w[3 * a + 1] = (v[3 * a + 1]! + y / k) / 2; w[3 * a + 2] = (v[3 * a + 2]! + z / k) / 2;
    }
    v = w;
  }
  let moved = 0;
  for (let a = 0; a < nv; a++) moved = Math.max(moved, Math.hypot(v[3 * a]! - o.v[3 * a]!, v[3 * a + 1]! - o.v[3 * a + 1]!, v[3 * a + 2]! - o.v[3 * a + 2]!));
  return { part: { ...o, v: Array.from(v) }, moved };
}
/** Each corner shaken along the way its surface faces, spread `s`. */
function rough(o: Part, s: number, seed: number): Part {
  const m = prepared({ vertices: o.v, triangles: o.t }), bell = K.bell(K.rng(seed)), v = o.v.slice();
  if (m.nv !== o.v.length / 3) throw new Error("corners were welded"); // i18n:ok not shown to people
  for (let a = 0; a < m.nv; a++) { const g = s * bell(), at = 3 * m.vertexOf[a]!; for (let k = 0; k < 3; k++) v[3 * a + k] = v[3 * a + k]! + g * m.vn[at + k]!; } // (`prepared` numbers the corners its own way)
  return { ...o, v };
}
/** The part turned about a slanted axis and moved, its true surfaces with it. */
function tilted(o: Part): Part {
  const ax = K.unit([1, 2, 3]), ang = 0.7, c = Math.cos(ang), s = Math.sin(ang), shift: V3 = [5, -3, 7];
  const turn = (p: V3): V3 => K.add(K.add(K.mul(p, c), K.mul(K.cross(ax, p), s)), K.mul(ax, K.dot(ax, p) * (1 - c)));
  const v: number[] = [];
  for (let i = 0; i < o.v.length; i += 3) v.push(...K.add(turn([o.v[i]!, o.v[i + 1]!, o.v[i + 2]!]), shift));
  return { ...o, v, shapes: o.shapes.map((sh) => ({ ...sh, o: K.add(turn(sh.o), shift), ...(sh.a ? { a: turn(sh.a) } : {}) })) };
}

// ---------- the measure ----------
interface Score { found: string; truth: string; explained: number; wrong: number; missed: number; lost: string[]; plane: [number, number]; radius: number; axisAngle: number; axisAt: number; other: string[]; ms: number; noise: number; tris: number }
const TYPES = ["plane", "cylinder", "cone", "sphere", "torus"] as const;
const counts = (list: Shape[]): string => TYPES.map((t) => list.filter((s) => s.type === t).length).join("/");
const between = (a: V3, b: V3, signed = false): number => { const c = K.dot(K.unit(a), K.unit(b)); return Math.acos(Math.min(1, signed ? c : Math.abs(c))); };
/** How far a point stands from a line. */
const offLine = (p: V3, o: V3, a: V3): number => { const d = K.sub(p, o), u = K.unit(a); return K.len(K.sub(d, K.mul(u, K.dot(d, u)))); };

const truth = (s: Shape): string => `${s.type}${s.r !== undefined ? " r" + s.r.toFixed(2) : ""}${s.small !== undefined ? "/" + s.small.toFixed(2) : ""}${s.half !== undefined ? " " + (s.half * deg).toFixed(1) + "deg" : ""}`;
function measure(o: Part, within: number, detail: number, angle: number, bigOnly: number): Score {
  const mesh: Mesh = { vertices: o.v, triangles: o.t }, m: Prepared = prepared(mesh);
  if (m.nt !== o.lab.length) throw new Error("triangles were dropped"); // i18n:ok not shown to people
  const t1 = clock(), seg = segment(m, { within, detail, angle }), ms = clock() - t1;
  const ns = o.shapes.length, np = seg.patches.length, share = Array.from({ length: ns }, () => new Float64Array(np + 1)), areaOf = new Float64Array(ns), mid: V3[] = Array.from({ length: ns }, () => [0, 0, 0]);
  let total = 0;
  for (let t = 0; t < m.nt; t++) {
    const l = o.lab[t]!, a = m.ta[t]!, p = seg.label[t]!;
    share[l]![p < 0 ? np : p]! += a; areaOf[l]! += a; total += a;
    for (let k = 0; k < 3; k++) mid[l]![k]! += a * m.tc[3 * t + k]!;
  }
  // each true surface goes with the patch that holds most of it
  const match = new Int32Array(ns).fill(-1);
  for (let l = 0; l < ns; l++) { let best = 0; for (let p = 0; p < np; p++) if (share[l]![p]! > best) { best = share[l]![p]!; match[l] = p; } }
  let wrong = 0, missed = 0;
  const lost: string[] = [], other: string[] = [], sc: Score = { found: counts(seg.patches.map((p) => p.shape)), truth: "", explained: seg.explained, wrong: 0, missed: 0, lost, plane: [0, 0], radius: 0, axisAngle: 0, axisAt: 0, other, ms, noise: m.noise, tris: m.nt };
  // true surfaces of one shape (a plate's top on both sides of a slot) count once
  const one: Shape[] = [];
  for (const s of o.shapes) if (!one.some((q) => sameShape(q, s, 1e-6, 1e-6))) one.push(s);
  sc.truth = counts(one);
  for (let l = 0; l < ns; l++) {
    const truth = o.shapes[l]!, p = match[l]!, c = K.mul(mid[l]!, 1 / (areaOf[l] || 1)), big = areaOf[l]! >= bigOnly;
    for (let q = 0; q < np; q++) if (q !== p) wrong += share[l]![q]!;
    missed += share[l]![np]!;
    const got = p >= 0 ? seg.patches[p]!.shape : null;
    if (!got || got.type !== truth.type || share[l]![p]! < 0.5 * areaOf[l]!) { if (big) lost.push(`${truth.type}#${l}${got ? ":" + got.type : ""}`); continue; }
    if (!big) continue;
    if (process.argv.includes("-t") && got.a && truth.a) console.log(`      ${truth.type}#${l}: direction off by ${e(between(got.a, truth.a, truth.type === "cone") * deg)} deg${got.r !== undefined && truth.r !== undefined ? ", radius by " + e(got.r - truth.r) : ""}`);
    if (truth.type === "plane") { sc.plane[0] = Math.max(sc.plane[0], Math.abs(K.signedTo(got, K.projectTo(truth, c)))); sc.plane[1] = Math.max(sc.plane[1], between(got.a!, truth.a!)); }
    else if (truth.type === "sphere") { sc.radius = Math.max(sc.radius, Math.abs(got.r! - truth.r!)); sc.axisAt = Math.max(sc.axisAt, K.dist(got.o, truth.o)); }
    else {
      sc.axisAngle = Math.max(sc.axisAngle, between(got.a!, truth.a!, truth.type === "cone"));
      const on = K.add(truth.o, K.mul(truth.a!, K.dot(K.sub(c, truth.o), truth.a!))); // (the point of the true axis level with the middle of the face)
      sc.axisAt = Math.max(sc.axisAt, offLine(on, got.o, got.a!));
      if (truth.type === "cylinder") sc.radius = Math.max(sc.radius, Math.abs(got.r! - truth.r!));
      if (truth.type === "cone") other.push(`cone half ${e((got.half! - truth.half!) * deg)} deg, apex ${e(K.dist(got.o, truth.o))}`);
      if (truth.type === "torus") { sc.radius = Math.max(sc.radius, Math.abs(got.r! - truth.r!), Math.abs(got.small! - truth.small!)); sc.axisAt = Math.max(sc.axisAt, K.dist(got.o, truth.o)); }
    }
  }
  sc.wrong = wrong / total; sc.missed = missed / total;
  if (process.argv.includes("-t")) for (let l = 0; l < ns; l++) {
    const parts = Array.from(share[l]!, (a, p) => ({ a, p })).filter((q) => q.a > 0.02 * areaOf[l]!).sort((x, y) => y.a - x.a);
    console.log(`   true ${truth(o.shapes[l]!)} area ${areaOf[l]!.toFixed(0)}: ` + parts.map((q) => `${q.p === np ? "none" : "#" + q.p + " " + truth(seg.patches[q.p]!.shape)} ${(100 * q.a / areaOf[l]!).toFixed(0)}%`).join(", "));
  }
  return sc;
}

// ---------- the run ----------
export { PARTS, dense, rounded, rough, tilted, measure, type Part };
if (process.argv[1]?.endsWith("check-primitives.ts")) main();
function main(): void {
const words = process.argv.slice(2).filter((w) => !w.startsWith("-")), want = words[0] ?? "", kind = words[1] ?? "", showAll = process.argv.includes("-v");
console.log("surfaces are counted as plane/cylinder/cone/sphere/torus; lengths mm, angles degrees; 'wrong' is the share of the area given to another surface than its own, 'none' the share left without one");
const rows: string[] = [];
for (const [name, make] of PARTS) {
  if (want && want !== "all" && !name.includes(want)) continue;
  for (const tilt of [false, true]) {
    const coarse = tilt ? tilted(make()) : make();
    const cases: [string, () => Part, number, number, number][] = [
      ["exact", () => coarse, 1e-5 * 80, 0.5, 0.4],
      ["fine", () => rough(dense(coarse, 1.1), 0.1, 7), 0.25, 2, 0.4],
      ["rough", () => { const r = rounded(dense(coarse, 1.1), 6, 3); if (process.argv.includes("-m")) console.log("   rounding moved corners by up to", r.moved.toFixed(2)); return rough(r.part, 0.3, 11); }, 0.75, 3, 0.4],
    ];
    for (const [label, build, within, detail, angle] of cases) {
      if (kind && kind !== label) continue;
      const tb = clock(), p = build(), built = clock() - tb, s = measure(p, within, detail, angle, label === "rough" ? 150 : 0);
      const row = `${(name + (tilt ? " tilted" : "")).padEnd(22)} ${label.padEnd(5)} tris ${String(s.tris).padStart(6)} noise ${e(s.noise).padStart(7)} | found ${s.found.padEnd(11)} true ${s.truth.padEnd(11)} | explained ${(100 * s.explained).toFixed(1).padStart(5)}% wrong ${(100 * s.wrong).toFixed(2)}% none ${(100 * s.missed).toFixed(2)}% | plane off ${e(s.plane[0])} ang ${e(s.plane[1] * deg)} | radius ${e(s.radius)} axis ang ${e(s.axisAngle * deg)} at ${e(s.axisAt)} | ${s.ms.toFixed(0)} ms (made in ${built.toFixed(0)})${s.lost.length ? " | LOST " + s.lost.join(" ") : ""}${s.other.length ? " | " + s.other.join("; ") : ""}`;
      console.log(row); rows.push(row);
      if (showAll) { const seg = segment(prepared({ vertices: p.v, triangles: p.t }), { within, detail, angle }); for (const q of seg.patches) console.log("    ", q.shape.type, "area", q.area.toFixed(1), "rms", e(q.rms), "worst", e(q.worst), "r", q.shape.r?.toFixed(3) ?? "", q.shape.small?.toFixed(3) ?? "", q.shape.half !== undefined ? (q.shape.half * deg).toFixed(2) : ""); }
    }
  }
}
}
