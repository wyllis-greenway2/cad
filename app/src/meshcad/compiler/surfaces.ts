// Mesh to CAD (`dec_mesh_to_cad`): a general part of exact surfaces (neither one revolve nor one prism) handed to Repair mesh's builder (`compiler/kernel/occt/surfacesolid.mjs`).
// That builder reads only a mesh cut from exact surfaces the way a CAD program cuts one: every corner on its surface to 0.002 mm, every facet of a cylinder or cone with one side along the axis (its fit
// takes the axis from the facets' normals), and few enough triangles to look at each. Moving a scan's corners onto the surfaces gives none of that, so the mesh is not moved but MADE AGAIN:
// 1. `segment` says which surface each triangle lies on; the surfaces are made to agree where they run smoothly into each other (a fillet touches its flats exactly).
// 2. The borders between faces are read off the mesh as chains between the corners where three faces meet. Each chain is put on the exact curve where its two surfaces cross, each corner on the point
//    where its three do. The jagged border of the scan is only the guide for which stretch of the curve is meant.
// 3. Each face is cut into triangles again from its border alone: a flat by its outline, a round in strips between lines along its axis (so a side of every triangle is such a line).
import type { Shape, Recipe, Knobs, V3, V2 } from "./types.ts";
import type { Prepared } from "./prepare.ts";
import { nearestOn } from "./prepare.ts";
import { edgeOf } from "./knobs.ts";
import { segment, sameShape } from "./primitives.ts";
import { add, sub, mul, dot, cross, len, unit, square, lerp, dist, signedTo, normalAt, fitPlane, fitCylinder } from "./kit.ts";

const TAU = 2 * Math.PI;
/** An angle brought to -pi .. pi, and to 0 .. 2 pi. */
const wrap = (x: number): number => { x %= TAU; return x > Math.PI ? x - TAU : x <= -Math.PI ? x + TAU : x; };
const turn = (x: number): number => { x %= TAU; return x < 0 ? x + TAU : x; };

// ---------- points where surfaces meet ----------
/** Something a point is to lie on: how far off it is (with a sign), and the way that grows. */
interface Con { d(p: V3): number; n(p: V3): V3 }
const onShape = (s: Shape): Con => ({ d: (p) => signedTo(s, p), n: (p) => normalAt(s, p) });
const onPlane = (o: V3, a: V3): Con => ({ d: (p) => dot(sub(p, o), a), n: () => a });

/** The point near `p` that lies on all of them (Newton's way on all the distances at once; a direction they do not fix is left alone, so on a curve the point stays abreast of where it was). `miss`: how far it is still off the worst. */
function meet(cons: readonly Con[], p: V3): { p: V3; miss: number } {
  const e = new Array<number>(cons.length).fill(0);
  for (let it = 0; it < 60; it++) {
    let worst = 0;
    for (let i = 0; i < cons.length; i++) { e[i] = cons[i]!.d(p); worst = Math.max(worst, Math.abs(e[i]!)); }
    if (worst < 1e-12) break;
    const m = [[1e-10, 0, 0, 0], [0, 1e-10, 0, 0], [0, 0, 1e-10, 0]];
    for (let i = 0; i < cons.length; i++) { const n = cons[i]!.n(p); for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) m[r]![c]! += n[r]! * n[c]!; m[r]![3]! += n[r]! * e[i]!; } }
    for (let c = 0; c < 3; c++) {
      let best = c; for (let r = c + 1; r < 3; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[best]![c]!)) best = r;
      [m[c], m[best]] = [m[best]!, m[c]!];
      if (m[c]![c] === 0) continue;
      for (let r = 0; r < 3; r++) if (r !== c) { const f = m[r]![c]! / m[c]![c]!; for (let k = c; k < 4; k++) m[r]![k]! -= f * m[c]![k]!; }
    }
    const step: V3 = [m[0]![0] ? m[0]![3]! / m[0]![0]! : 0, m[1]![1] ? m[1]![3]! / m[1]![1]! : 0, m[2]![2] ? m[2]![3]! / m[2]![2]! : 0];
    p = sub(p, step);
    if (len(step) < 1e-14) break;
  }
  let miss = 0;
  for (const c of cons) miss = Math.max(miss, Math.abs(c.d(p)));
  return { p, miss };
}

// ---------- surfaces that run smoothly into each other ----------
const RANK = { plane: 0, cylinder: 1, sphere: 2, torus: 3, cone: 4 } as const;
/** Two surfaces that touch along a line or circle instead of crossing (a fillet and its flat, a ball on the end of a pin, a bend and the pipe it carries on as), to within `tol` (or `rel` of the radius):
 * a third surface that crosses both squarely where they touch, so that a point there is well fixed (between the two alone it is not: they run alongside each other for a long way). Null when they cross or miss. */
function touch(p: Shape, q: Shape, tol: number, rel: number): Con | null {
  if (RANK[p.type] > RANK[q.type]) [p, q] = [q, p];
  const near = (x: number, r: number): boolean => Math.abs(x) <= Math.max(tol, rel * r);
  if (p.type === "plane" && q.type === "cylinder") {
    if (Math.abs(dot(p.a!, q.a!)) > (rel > 0 ? 0.17 : 1e-5)) return null;
    return near(Math.abs(dot(sub(q.o, p.o), p.a!)) - q.r!, q.r!) ? onPlane(q.o, unit(cross(q.a!, p.a!))) : null;
  }
  if (p.type === "cylinder" && q.type === "sphere") {
    const d = sub(q.o, p.o), off = len(sub(d, mul(p.a!, dot(d, p.a!))));
    return near(off, p.r!) && near(p.r! - q.r!, p.r!) ? onPlane(q.o, p.a!) : null;
  }
  if (p.type === "cylinder" && q.type === "torus") {
    // the pipe a bend carries on as: its axis touches the circle the bend's middle runs along
    if (Math.abs(dot(p.a!, q.a!)) > (rel > 0 ? 0.17 : 1e-5)) return null;
    const foot = add(p.o, mul(p.a!, dot(sub(q.o, p.o), p.a!))), w = sub(foot, q.o);
    return near(dot(w, q.a!), q.small!) && near(len(w) - q.r!, q.small!) && near(p.r! - q.small!, q.small!) ? onPlane(foot, p.a!) : null;
  }
  return null;
}

/** The surfaces made to touch exactly where they nearly do (each was fitted alone, so a fillet misses its flats by the grain): a cylinder laid against the flats beside it, fillets of one size given one size,
 * a ball set on the axes of the cylinders it closes, a pipe laid along the bend it runs out of. `pairs`: which surfaces lie next to each other on the mesh. Flats are never moved. */
function agreed(shapes: Shape[], area: number[], pairs: [number, number][], within: number): Shape[] {
  const S = shapes.map((s) => ({ ...s })), beside: number[][] = S.map(() => []);
  for (const [i, j] of pairs) { beside[i]!.push(j); beside[j]!.push(i); }
  const loose = (i: number, j: number): boolean => !!touch(S[i]!, S[j]!, 3 * within, 0.2);
  const flats = S.map((s, i) => (s.type === "cylinder" ? beside[i]!.filter((j) => S[j]!.type === "plane" && loose(i, j)) : []));
  const lay = (i: number): void => {
    const c = S[i]!, f = flats[i]!;
    if (!f.length) return;
    let one = S[f[0]!]!, two: Shape | null = null, best = 0;
    for (let x = 0; x < f.length; x++) for (let y = x + 1; y < f.length; y++) { const k = len(cross(S[f[x]!]!.a!, S[f[y]!]!.a!)); if (k > best) { best = k; one = S[f[x]!]!; two = S[f[y]!]!; } }
    if (two && best > 0.3) {
      // a fillet between two flats: its axis runs along where they would meet, as far from each as its radius
      const a = unit(cross(one.a!, two.a!)), g = dot(one.a!, two.a!), d1 = dot(sub(c.o, one.o), one.a!), d2 = dot(sub(c.o, two.o), two.a!);
      const r1 = Math.sign(d1) * c.r! - d1, r2 = Math.sign(d2) * c.r! - d2, k = 1 - g * g;
      c.o = add(c.o, add(mul(one.a!, (r1 - g * r2) / k), mul(two.a!, (r2 - g * r1) / k)));
      c.a = dot(a, c.a!) < 0 ? mul(a, -1) : a;
      return;
    }
    const other = f.map((j) => S[j]!).find((s) => s !== one && Math.abs(dot(s.a!, one.a!)) > 0.98 && Math.sign(dot(sub(c.o, s.o), one.a!)) !== Math.sign(dot(sub(c.o, one.o), one.a!)));
    const n = one.a!, d = dot(sub(c.o, one.o), n);
    c.a = unit(sub(c.a!, mul(n, dot(c.a!, n))));
    if (other) { // the round end of a slot between two flats that face each other: midway, half their distance
      const e = dot(sub(c.o, other.o), n);
      c.r = Math.abs(d - e) / 2; c.o = sub(c.o, mul(n, (d + e) / 2));
    } else c.o = add(c.o, mul(n, Math.sign(d) * c.r! - d));
  };
  S.forEach((_, i) => lay(i));
  // fillets as good as one size are one size (a ball in a corner touches three of them only then)
  const fillets = S.map((_, i) => i).filter((i) => flats[i]!.length > 0).sort((i, j) => S[i]!.r! - S[j]!.r!);
  for (let from = 0; from < fillets.length;) {
    let to = from + 1;
    while (to < fillets.length && S[fillets[to]!]!.r! - S[fillets[to - 1]!]!.r! <= Math.max(2 * within, 0.05 * S[fillets[from]!]!.r!)) to++;
    const group = fillets.slice(from, to), weight = group.reduce((s, i) => s + area[i]!, 0) || 1, r = group.reduce((s, i) => s + area[i]! * S[i]!.r!, 0) / weight;
    if (group.length > 1) for (const i of group) { if (flats[i]!.length === 1 || len(cross(S[flats[i]![0]!]!.a!, S[flats[i]!.at(-1)!]!.a!)) > 0.3) S[i]!.r = r; lay(i); }
    from = to;
  }
  S.forEach((s, i) => {
    const pins = beside[i]!.filter((j) => S[j]!.type === "cylinder" && loose(i, j));
    if (s.type === "sphere" && pins.length) {
      // the point nearest all the axes (one axis: the point of it nearest the old middle)
      const m = [[1e-9, 0, 0, 1e-9 * s.o[0]], [0, 1e-9, 0, 1e-9 * s.o[1]], [0, 0, 1e-9, 1e-9 * s.o[2]]];
      for (const j of pins) { const a = S[j]!.a!, o = S[j]!.o, h = dot(o, a); for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) m[r]![c]! += (r === c ? 1 : 0) - a[r]! * a[c]!; m[r]![3]! += o[r]! - a[r]! * h; } }
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) if (r !== c) { const f = m[r]![c]! / m[c]![c]!; for (let k = c; k < 4; k++) m[r]![k]! -= f * m[c]![k]!; }
      s.o = [m[0]![3]! / m[0]![0]!, m[1]![3]! / m[1]![1]!, m[2]![3]! / m[2]![2]!];
      s.r = pins.reduce((sum, j) => sum + S[j]!.r!, 0) / pins.length;
    }
    if (s.type === "torus") for (const j of pins) {
      const c = S[j]!;
      if (flats[j]!.length) continue;
      const along = unit(sub(c.a!, mul(s.a!, dot(c.a!, s.a!)))), foot = add(c.o, mul(c.a!, dot(sub(s.o, c.o), c.a!)));
      let out = unit(cross(s.a!, along));
      if (dot(out, sub(foot, s.o)) < 0) out = mul(out, -1);
      c.o = add(s.o, mul(out, s.r!)); c.a = along; c.r = s.small!;
    }
  });
  return S;
}

// ---------- a round surface laid out flat: the way round its axis, and the way along it ----------
/** `u`: the way round the axis, 0 .. 2 pi, counted so that u then v is counterclockwise seen from outside the part. `v`: the height along a cylinder's or cone's axis, a ball's latitude, the way round a ring's tube. */
interface Par { s: Shape; o: V3; x: V3; y: V3; z: V3; flip: number; /** corners this near in u are on one column (a flat a hair off the axis's direction cuts a cylinder in a line a hair off a column: taken for the column, the facets' normals are out by less than the builder minds) */ same: number; /** v comes round again (a ring) */ perV: boolean; /** a ball: the strips run to its two poles */ poles: boolean; du: number; dv: number }
function uvOf(q: Par, p: V3): V2 {
  const d = sub(p, q.o), h = dot(d, q.z), px = dot(d, q.x), py = dot(d, q.y), u = turn(q.flip * Math.atan2(py, px));
  if (q.s.type === "sphere") return [u, Math.asin(Math.max(-1, Math.min(1, h / q.s.r!)))];
  if (q.s.type === "torus") return [u, turn(Math.atan2(h, Math.hypot(px, py) - q.s.r!))];
  return [u, h];
}
const sideAt = (q: Par, u: number): V3 => add(mul(q.x, Math.cos(q.flip * u)), mul(q.y, Math.sin(q.flip * u)));
function atUV(q: Par, u: number, v: number): V3 {
  const side = sideAt(q, u), s = q.s;
  if (s.type === "cylinder") return add(q.o, add(mul(side, s.r!), mul(q.z, v)));
  if (s.type === "cone") return add(q.o, add(mul(side, v * Math.tan(s.half!)), mul(q.z, v)));
  if (s.type === "sphere") return add(q.o, add(mul(side, s.r! * Math.cos(v)), mul(q.z, s.r! * Math.sin(v))));
  return add(q.o, add(mul(side, s.r! + s.small! * Math.cos(v)), mul(q.z, s.small! * Math.sin(v))));
}
/** The line u = `u` of the surface (a plane through the axis; only the half on u's side is meant), and the line v = `v` of a ball or ring. */
const column = (q: Par, u: number): Con => onPlane(q.o, add(mul(q.x, -Math.sin(q.flip * u)), mul(q.y, Math.cos(q.flip * u))));
function row(q: Par, v: number): Con {
  if (q.s.type === "sphere") return onPlane(add(q.o, mul(q.z, q.s.r! * Math.sin(v))), q.z);
  const c = Math.cos(v), sn = Math.sin(v), R = q.s.r!;
  const parts = (p: V3): { h: number; out: number; side: V3 } => { const d = sub(p, q.o), h = dot(d, q.z), w = sub(d, mul(q.z, h)), out = len(w); return { h, out, side: out > 0 ? mul(w, 1 / out) : q.x }; };
  return { d: (p) => { const k = parts(p); return (k.out - R) * -sn + k.h * c; }, n: (p) => add(mul(parts(p).side, -sn), mul(q.z, c)) };
}
/** How many straight steps a full turn of radius `r` is cut into: the flats stand off the round by about `sag`. */
const stepsOf = (r: number, sag: number): number => Math.max(16, Math.min(72, 4 * Math.ceil(Math.PI / (4 * Math.acos(Math.max(0.5, 1 - sag / Math.max(r, 1e-9)))))));

// ---------- a flat outline cut into triangles ----------
/** Triangles (numbers into `at`) filling the outline `loops[0]` (counterclockwise) less the holes `loops[1..]` (clockwise): ears cut off one by one, each hole first joined to the outline by a slit. No corner is added.
 * Null when the outline crosses itself or no ear is left to cut. */
function filled(at: readonly V2[], loops: number[][]): number[] | null {
  const X = (i: number): number => at[i]![0], Y = (i: number): number => at[i]![1];
  const area2 = (a: number, b: number, c: number): number => (X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a));
  let scale = 0;
  for (const l of loops) for (const i of l) scale = Math.max(scale, Math.abs(X(i) - X(loops[0]![0]!)), Math.abs(Y(i) - Y(loops[0]![0]!)));
  const eps = 1e-11 * scale * scale;
  /** Whether the stretch a-b crosses c-d (touching at an end they share does not count). */
  const crosses = (a: number, b: number, c: number, d: number): boolean => {
    if (a === c || a === d || b === c || b === d) return false;
    const p = area2(a, b, c), q = area2(a, b, d), r = area2(c, d, a), s = area2(c, d, b);
    return ((p > eps && q < -eps) || (p < -eps && q > eps)) && ((r > eps && s < -eps) || (r < -eps && s > eps)) || (Math.abs(p) <= eps && between(a, b, c)) || (Math.abs(q) <= eps && between(a, b, d));
  };
  const between = (a: number, b: number, c: number): boolean => { const t = (X(c) - X(a)) * (X(b) - X(a)) + (Y(c) - Y(a)) * (Y(b) - Y(a)), l = (X(b) - X(a)) ** 2 + (Y(b) - Y(a)) ** 2; return t > 1e-9 * l && t < (1 - 1e-9) * l; };
  let poly = [...loops[0]!];
  const holes = loops.slice(1).sort((a, b) => Math.max(...b.map(X)) - Math.max(...a.map(X)));
  for (let h = 0; h < holes.length; h++) {
    const hole = holes[h]!, k = hole.reduce((m, v, i) => (X(v) > X(hole[m]!) ? i : m), 0), from = hole[k]!;
    // the nearest corner of the outline that sees the hole's rightmost corner
    const seen = poly.map((v, i) => ({ v, i, d: (X(v) - X(from)) ** 2 + (Y(v) - Y(from)) ** 2 })).sort((a, b) => a.d - b.d).find(({ v }) => {
      if (v === from) return false;
      for (let i = 0; i < poly.length; i++) if (crosses(from, v, poly[i]!, poly[(i + 1) % poly.length]!)) return false;
      for (let g = h; g < holes.length; g++) for (let i = 0; i < holes[g]!.length; i++) if (crosses(from, v, holes[g]![i]!, holes[g]![(i + 1) % holes[g]!.length]!)) return false;
      return true;
    });
    if (!seen) return null;
    poly = [...poly.slice(0, seen.i + 1), ...hole.slice(k), ...hole.slice(0, k + 1), ...poly.slice(seen.i)];
  }
  const out: number[] = [];
  const inside = (a: number, b: number, c: number, p: number): boolean => area2(a, b, p) >= -eps && area2(b, c, p) >= -eps && area2(c, a, p) >= -eps;
  while (poly.length > 3) {
    const n = poly.length;
    let cut = -1, fine = -1;
    for (let i = 0; i < n; i++) {
      const a = poly[(i + n - 1) % n]!, b = poly[i]!, c = poly[(i + 1) % n]!, twice = area2(a, b, c);
      if (twice <= eps) continue;
      let free = true;
      for (let j = 0; j < n && free; j++) { const p = poly[j]!; if (p !== a && p !== b && p !== c && inside(a, b, c, p) && (at[p]![0] !== at[a]![0] || at[p]![1] !== at[a]![1]) && (at[p]![0] !== at[c]![0] || at[p]![1] !== at[c]![1]) && (at[p]![0] !== at[b]![0] || at[p]![1] !== at[b]![1])) free = false; }
      if (!free) continue;
      // (the squarest ear first: long thin triangles only where the outline leaves no other)
      const l = Math.max((X(b) - X(a)) ** 2 + (Y(b) - Y(a)) ** 2, (X(c) - X(b)) ** 2 + (Y(c) - Y(b)) ** 2, (X(a) - X(c)) ** 2 + (Y(a) - Y(c)) ** 2), q = twice / l;
      if (q > fine) { fine = q; cut = i; if (q > 0.5) break; }
    }
    if (cut < 0) return null;
    out.push(poly[(cut + n - 1) % n]!, poly[cut]!, poly[(cut + 1) % n]!);
    poly.splice(cut, 1);
  }
  if (area2(poly[0]!, poly[1]!, poly[2]!) <= eps) return null;
  out.push(poly[0]!, poly[1]!, poly[2]!);
  return out;
}

// ---------- the whole ----------
/** Why no recipe was made (one word), or "ok"; and what was measured on the way. */
export interface SurfacesRead {
  recipe: Extract<Recipe, { kind: "surfaces" }> | null;
  why: "ok" | "open" | "unexplained" | "border" | "meet" | "strips" | "outline" | "leaks" | "volume" | "far";
  /** the share of the mesh's area `segment` explained; the surfaces and faces read; the knobs `segment` was asked with */
  explained: number; shapes: number; faces: number; within: number; detail: number;
  /** how far at most a corner of the new mesh is off a surface it lies on, mm (where two surfaces that should touch still miss) */
  miss: number;
  /** the share of the old mesh's area further than three times `within` from the surface it was given to */
  far: number;
  /** when it failed at one place: the place, and the numbers in `read` of the surfaces that were to meet there */
  where: V3 | null; which: number[];
  /** the surfaces as read (after they were made to agree), also when no recipe came of them */
  read: Shape[];
}

interface Pt { id: number; s: number }
/** A border between two faces: `a` lies to its left seen from outside, `b` to its right. `guide`: points on the exact curve in order, its ends included. `pts`: the corners put on it, by their place along the guide. */
interface Chain { a: number; b: number; from: number; to: number; closed: boolean; mesh: number[]; guide: V3[]; pts: Pt[]; cons: Con[]; dead: boolean; done: Set<string> }
interface Face { shape: number; sign: number; area: number; loops: { c: number; rev: boolean }[][]; par: Par | null; cols: number[] }

/** The same, with the reason when it fails: what `surfacesOf` answers is `recipe`. */
export function surfacesRead(m: Prepared, k: Knobs): SurfacesRead {
  const R: SurfacesRead = { recipe: null, why: "ok", explained: 0, shapes: 0, faces: 0, within: 0, detail: 0, miss: 0, far: 0, where: null, which: [], read: [] };
  const fail = (why: SurfacesRead["why"], where: V3 | null = null, which: number[] = []): SurfacesRead => ({ ...R, recipe: null, why, where, which });
  const { nt, nv, P, T, adj, ta, tn, tc } = m;
  if (m.open || m.crowded || m.comps !== 1 || !(m.volume > 0) || nt < 4) return fail("open");

  // ---------- 1. which surface each triangle lies on ----------
  // A mesh of many small triangles is a scan or a mesher's work, whatever its grain reads (surface nets read 0 and still round every edge): its corners are not on the surfaces, and `segment` is asked as for a scan.
  const edge = edgeOf(m), dense = nt >= 2000 && edge < 0.03 * m.size;
  const within = dense ? Math.max(k.within, 7 * m.noise, 0.25 * edge) : Math.min(k.within, Math.max(0.002, 2e-5 * m.size));
  const detail = dense ? Math.max(k.detail, 28 * m.noise, 2 * edge) : Math.min(k.detail, 0.002 * m.size);
  R.within = within; R.detail = detail;
  // (`few`: a skin that is not made of few large surfaces is given up early, see `primitives.ts` `FEW`; the person who asks for level 1 has it read through)
  const seg = segment(dense && m.noise <= 0.02 * within ? { ...m, noise: 0.03 * within } : m, { within, detail, angle: Math.max((k.angle * Math.PI) / 180, 0.4), few: k.level !== 1 });
  R.explained = seg.explained;
  if (seg.explained < 0.9 || !seg.patches.length) return fail("unexplained");
  let shapes: Shape[] = seg.patches.map((p) => ({ ...p.shape }));
  const label = Int32Array.from(seg.label);
  // (a round many times the size of the part is a flat that the lumps of a scan bent)
  seg.patches.forEach((p, i) => {
    const s = shapes[i]!;
    if (!((s.type === "cylinder" || s.type === "sphere") && s.r! > 2 * m.size)) return;
    const pts: number[] = [], every = Math.max(1, Math.floor(p.triangles.length / 1500));
    for (let n = 0; n < p.triangles.length; n += every) { const v = 3 * T[3 * p.triangles[n]!]!; pts.push(P[v]!, P[v + 1]!, P[v + 2]!); }
    const flat = fitPlane(pts);
    if (flat) shapes[i] = flat.shape;
  });
  { // flats face outward; surfaces `sameShape` calls one are one
    const facing = new Float64Array(shapes.length);
    for (let t = 0; t < nt; t++) { const s = label[t]!; if (s >= 0 && shapes[s]!.type === "plane") facing[s]! += ta[t]! * (tn[3 * t]! * shapes[s]!.a![0] + tn[3 * t + 1]! * shapes[s]!.a![1] + tn[3 * t + 2]! * shapes[s]!.a![2]); }
    shapes.forEach((s, i) => { if (s.type === "plane" && facing[i]! < 0) s.a = mul(s.a!, -1); });
    const as = shapes.map((_, i) => i);
    for (let i = 0; i < shapes.length; i++) for (let j = 0; j < i; j++) if (as[j] === j && sameShape(shapes[i]!, shapes[j]!, within, dense ? 0.02 : 1e-3) && (shapes[i]!.type !== "plane" || dot(shapes[i]!.a!, shapes[j]!.a!) > 0)) { as[i] = j; break; }
    const kept = as.filter((j, i) => j === i), at = new Map(kept.map((j, n) => [j, n]));
    for (let t = 0; t < nt; t++) if (label[t]! >= 0) label[t] = at.get(as[label[t]!]!)!;
    shapes = kept.map((j) => shapes[j]!);
  }

  // ---------- 2. faces: the pieces of one surface that hang together ----------
  const face = new Int32Array(nt);
  let nf = 0;
  /** What has no surface takes its neighbour's, from the rim inward. */
  const flood = (): void => {
    const queue: number[] = [];
    for (let t = 0; t < nt; t++) if (label[t]! >= 0) queue.push(t);
    for (let h = 0; h < queue.length; h++) { const t = queue[h]!; for (let e = 0; e < 3; e++) { const u = adj[3 * t + e]!; if (label[u]! < 0) { label[u] = label[t]!; queue.push(u); } } }
  };
  const pieces = (): Float64Array => {
    face.fill(-1); nf = 0;
    const areas: number[] = [];
    for (let t0 = 0; t0 < nt; t0++) {
      if (face[t0]! >= 0) continue;
      const stack = [t0]; face[t0] = nf; let a = 0;
      while (stack.length) { const t = stack.pop()!; a += ta[t]!; for (let e = 0; e < 3; e++) { const u = adj[3 * t + e]!; if (face[u]! < 0 && label[u] === label[t0]) { face[u] = nf; stack.push(u); } } }
      areas.push(a); nf++;
    }
    return Float64Array.from(areas);
  };
  /** The corners of some triangles, each once, and the way the mesh faces at each. */
  const cornersOf = (list: ArrayLike<number>): { pts: number[]; ways: number[] } => {
    const seen = new Set<number>(), pts: number[] = [], ways: number[] = [];
    for (let n = 0; n < list.length; n++) for (let e = 0; e < 3; e++) { const v = T[3 * list[n]! + e]!; if (!seen.has(v)) { seen.add(v); pts.push(P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!); ways.push(m.vn[3 * v]!, m.vn[3 * v + 1]!, m.vn[3 * v + 2]!); } }
    return { pts, ways };
  };
  // what `segment` left out in one piece may still be one cylinder (a short hole through a plate, cut into long thin triangles, is below what it believes): asked once more, on all of the piece
  if (dense) {
    const seen = new Uint8Array(nt);
    for (let t0 = 0; t0 < nt; t0++) {
      if (label[t0]! >= 0 || seen[t0]) continue;
      const whole = [t0]; seen[t0] = 1;
      for (let h = 0; h < whole.length; h++) for (let e = 0; e < 3; e++) { const u = adj[3 * whole[h]! + e]!; if (label[u]! < 0 && !seen[u]) { seen[u] = 1; whole.push(u); } }
      // (the way each triangle faces, not the corners' own: every corner of a short hole is on its rim, where the flat beside it has its say; and fitted twice more without the triangles
      // that stand off it: the fringe `segment` leaves round a hole's mouth is flat)
      const level = whole.length >= 40 ? fitPlane(cornersOf(whole).pts) : null;
      if (level && level.rms <= 0.6 * within) {
        let way = 0;
        for (const t of whole) way += m.ta[t]! * (m.tn[3 * t]! * level.shape.a![0] + m.tn[3 * t + 1]! * level.shape.a![1] + m.tn[3 * t + 2]! * level.shape.a![2]);
        for (const t of whole) label[t] = shapes.length;
        shapes.push(way < 0 ? { ...level.shape, a: mul(level.shape.a!, -1) } : level.shape);
        continue;
      }
      let piece = whole, round: ReturnType<typeof fitCylinder> = null;
      for (let again = 0; again < 3 && piece.length >= 40; again++) {
        const at: number[] = [], ways: number[] = [];
        for (const t of piece) for (let e = 0; e < 3; e++) { const v = 3 * T[3 * t + e]!; at.push(P[v]!, P[v + 1]!, P[v + 2]!); ways.push(m.tn[3 * t]!, m.tn[3 * t + 1]!, m.tn[3 * t + 2]!); }
        const got = fitCylinder(at, ways, round?.shape);
        if (!got) { round = null; break; }
        round = got;
        const reach = Math.max(within, 1.5 * got.rms), kept = piece.filter((t) => [0, 1, 2].every((e) => { const v = 3 * T[3 * t + e]!; return Math.abs(signedTo(got.shape, [P[v]!, P[v + 1]!, P[v + 2]!])) <= reach; }));
        if (kept.length === piece.length) break;
        piece = kept;
      }
      if (piece.length < 40) round = null;
      if (!round || round.rms > 0.6 * within || round.shape.r! > m.size) continue;
      for (const t of piece) label[t] = shapes.length;
      shapes.push(round.shape);
    }
  }
  flood();
  let areas = pieces();
  // (a speck of one surface in the middle of another is the scan's grain, not a face)
  for (let round = 0; dense && round < 3; round++) {
    let specks = 0;
    for (let t = 0; t < nt; t++) if (areas[face[t]!]! < detail * detail) { label[t] = -1; specks++; }
    if (!specks) break;
    if (specks === nt) return fail("unexplained");
    flood(); areas = pieces();
  }
  // a face that lies on its neighbours' surfaces as well as on its own is no face: the band a scanner or a mesher rounds a sharp edge with reads as a cone or a ball of its own, a lump on a flat as a second flat.
  // (A true fillet stands off the flats beside it by a good part of its radius.) The smallest first; what it was goes to the neighbour each triangle lies nearest.
  const soft = dense ? Math.max(2 * within, 0.6 * detail) : 0;
  for (let round = 0; dense && round < 3; round++) {
    const of: number[][] = Array.from({ length: nf }, () => []);
    for (let t = 0; t < nt; t++) of[face[t]!]!.push(t);
    const order = of.map((_, i) => i).sort((a, b) => areas[a]! - areas[b]!);
    let gone = 0;
    for (const fi of order.slice(0, -1)) {
      const list = of[fi]!, own = label[list[0]!]!, beside = new Set<number>();
      for (const t of list) for (let e = 0; e < 3; e++) { const l = label[adj[3 * t + e]!]!; if (l >= 0 && l !== own) beside.add(l); }
      if (!beside.size) continue;
      const to = new Int32Array(list.length).fill(-1);
      let lies = 0;
      list.forEach((t, n) => {
        let best = soft;
        for (const l of beside) {
          let d = 0;
          for (let e = 0; e < 3 && d <= best; e++) { const v = 3 * T[3 * t + e]!; d = Math.max(d, Math.abs(signedTo(shapes[l]!, [P[v]!, P[v + 1]!, P[v + 2]!]))); }
          if (d <= best) { best = d; to[n] = l; }
        }
        if (to[n]! >= 0) lies += ta[t]!;
      });
      if (lies < 0.85 * areas[fi]!) continue;
      list.forEach((t, n) => { label[t] = to[n]!; });
      gone++;
    }
    if (!gone) break;
    flood(); areas = pieces();
  }
  // two faces side by side on cylinders (or flats) as good as the same are one face read twice (a short hole on a scan comes as two halves, each with its own radius): made one, fitted to all of it
  for (let round = 0; dense && round < 3; round++) {
    const as = shapes.map((_, i) => i), top = (i: number): number => { while (as[i] !== i) i = as[i] = as[as[i]!]!; return i; };
    let joined = 0;
    for (let h = 0; h < 3 * nt; h++) {
      const i = top(label[(h / 3) | 0]!), j = top(label[adj[h]!]!);
      if (i === j || shapes[i]!.type !== shapes[j]!.type || (shapes[i]!.type !== "cylinder" && shapes[i]!.type !== "plane")) continue;
      if (shapes[i]!.type === "plane" && dot(shapes[i]!.a!, shapes[j]!.a!) < 0) continue;
      if (sameShape(shapes[i]!, shapes[j]!, 2 * within, 0.2)) { as[Math.max(i, j)] = Math.min(i, j); joined++; }
    }
    if (!joined) break;
    const lists = new Map<number, number[]>();
    for (let t = 0; t < nt; t++) { const i = top(label[t]!); if (i !== label[t] || as.some((x, y) => x === i && y !== i)) (lists.get(i) ?? lists.set(i, []).get(i)!).push(t); label[t] = i; }
    for (const [i, list] of lists) {
      const { pts, ways } = cornersOf(list), was = shapes[i]!, got = was.type === "plane" ? fitPlane(pts) : fitCylinder(pts, ways);
      if (got) shapes[i] = was.type === "plane" && dot(got.shape.a!, was.a!) < 0 ? { ...got.shape, a: mul(got.shape.a!, -1) } : got.shape;
    }
    areas = pieces();
  }
  // a band of a wide cylinder reads as well as a band of a ball or a cone or a ring (`segment` takes whichever it tried on the seed): the cylinder is the likelier, and the one the builder can make
  for (let i = 0; dense && i < shapes.length; i++) {
    const s = shapes[i]!;
    if (s.type === "plane" || s.type === "cylinder") continue;
    const list: number[] = [];
    for (let t = 0; t < nt; t++) if (label[t] === i) list.push(t);
    const { pts, ways } = cornersOf(list), round = pts.length >= 60 ? fitCylinder(pts, ways) : null;
    if (!round) continue;
    let own = 0;
    for (let n = 0; n < pts.length; n += 3) own += signedTo(s, [pts[n]!, pts[n + 1]!, pts[n + 2]!]) ** 2;
    // (a low band: the rounded rims of a scan lean it towards the ball, which bulges where they give way)
    let lo = Infinity, hi = -Infinity;
    for (let n = 0; n < pts.length; n += 3) { const h = (pts[n]! - round.shape.o[0]) * round.shape.a![0] + (pts[n + 1]! - round.shape.o[1]) * round.shape.a![1] + (pts[n + 2]! - round.shape.o[2]) * round.shape.a![2]; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (round.rms <= (hi - lo < 0.5 * round.shape.r! ? 1.3 : 1.1) * Math.sqrt(own / (pts.length / 3)) && round.shape.r! < 2 * m.size) shapes[i] = round.shape;
  }
  const faces: Face[] = Array.from({ length: nf }, () => ({ shape: -1, sign: 0, area: 0, loops: [], par: null, cols: [] }));
  const shapeArea = new Array<number>(shapes.length).fill(0);
  for (let t = 0; t < nt; t++) {
    const f = faces[face[t]!]!, s = shapes[label[t]!]!, n = normalAt(s, [tc[3 * t]!, tc[3 * t + 1]!, tc[3 * t + 2]!]);
    f.shape = label[t]!; f.area += ta[t]!; shapeArea[label[t]!]! += ta[t]!;
    f.sign += ta[t]! * (n[0] * tn[3 * t]! + n[1] * tn[3 * t + 1]! + n[2] * tn[3 * t + 2]!);
  }
  for (const f of faces) f.sign = f.sign < 0 ? -1 : 1;
  R.shapes = shapes.length; R.faces = nf;

  // ---------- 3. borders: chains of the mesh's sides between corners where three faces meet ----------
  const border = (h: number): boolean => face[adj[h]!] !== face[(h / 3) | 0];
  const headOf = (h: number): number => T[3 * ((h / 3) | 0) + ((h % 3) + 1) % 3]!;
  /** The same side seen from the triangle across it. */
  const twin = (h: number): number => { const u = adj[h]!, b = headOf(h); for (let j = 0; j < 3; j++) if (T[3 * u + j] === b) return 3 * u + j; return -1; };
  /** The next side of the face's rim after `h`, going round its head corner through the face's own triangles. */
  const nextRim = (h: number): number => {
    let g = 3 * ((h / 3) | 0) + ((h % 3) + 1) % 3;
    for (let guard = 0; guard < 10000 && !border(g); guard++) { const w = twin(g); g = 3 * ((w / 3) | 0) + ((w % 3) + 1) % 3; }
    return g;
  };
  const leaving = new Int32Array(nv);
  for (let h = 0; h < 3 * nt; h++) if (border(h)) leaving[T[h]!]!++;
  const nodeOf = new Map<number, number>(), nodes: { v: number; shapes: number[]; pos: V3; up: number }[] = [];
  const chains: Chain[] = [], chainAt = new Map<number, number>(), walked = new Uint8Array(3 * nt);
  for (let h0 = 0; h0 < 3 * nt; h0++) {
    if (!border(h0) || walked[h0]) continue;
    const f = face[(h0 / 3) | 0]!, ring: number[] = [];
    for (let h = h0; !walked[h]; h = nextRim(h)) { walked[h] = 1; ring.push(h); if (ring.length > 3 * nt) return fail("border"); }
    const start = ring.findIndex((h) => leaving[T[h]!] !== 2), loop: { c: number; rev: boolean }[] = [];
    const take = (part: number[], closed: boolean): void => {
      let key = Infinity;
      for (const h of part) key = Math.min(key, h, twin(h));
      const known = chainAt.get(key);
      if (known !== undefined) { loop.push({ c: known, rev: true }); return; }
      const mesh = part.map((h) => T[h]!);
      if (!closed) mesh.push(headOf(part.at(-1)!));
      const node = (v: number): number => nodeOf.get(v) ?? (nodeOf.set(v, nodes.length), nodes.push({ v, shapes: [], pos: [P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!], up: nodes.length }) - 1);
      chainAt.set(key, chains.length); loop.push({ c: chains.length, rev: false });
      chains.push({ a: f, b: face[adj[part[0]!]!]!, from: closed ? -1 : node(mesh[0]!), to: closed ? -1 : node(mesh.at(-1)!), closed, mesh, guide: [], pts: [], cons: [], dead: false, done: new Set() });
    };
    if (start < 0) take(ring, true);
    else {
      const turned = [...ring.slice(start), ...ring.slice(0, start)];
      for (let i = 0, from = 0; i < turned.length; i++) if (i === turned.length - 1 || leaving[headOf(turned[i]!)] !== 2) { take(turned.slice(from, i + 1), false); from = i + 1; }
    }
    faces[f]!.loops.push(loop);
  }
  for (const n of nodes) { const set = new Set<number>(); for (let i = m.vtAt[n.v]!; i < m.vtAt[n.v + 1]!; i++) set.add(label[m.vt[i]!]!); n.shapes = [...set]; }

  // ---------- the surfaces made to touch where they should; every corner and chain put where its surfaces meet ----------
  const pairs = new Map<string, [number, number]>();
  for (const c of chains) { const i = faces[c.a]!.shape, j = faces[c.b]!.shape; pairs.set(i < j ? `${i},${j}` : `${j},${i}`, [i, j]); }
  shapes = agreed(shapes, shapeArea, [...pairs.values()], within);
  R.read = shapes;
  const cons = shapes.map(onShape), tight = 1e-6 * (1 + m.size);
  /** The surfaces, and for each two of them that touch the one that crosses both there. */
  const consOf = (list: number[]): Con[] => {
    const out = list.map((i) => cons[i]!);
    for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) { const t = touch(shapes[list[x]!]!, shapes[list[y]!]!, tight, 0); if (t) out.push(t); }
    return out;
  };
  const root = (n: number): number => { while (nodes[n]!.up !== n) n = nodes[n]!.up = nodes[nodes[n]!.up]!.up; return n; };
  const place = (n: number): number => { const got = meet(consOf(nodes[n]!.shapes), nodes[n]!.pos); nodes[n]!.pos = got.p; return got.miss; };
  const reach = Math.max(4 * within, 3 * edge, 1e-3 * m.size); // (how far a corner of the mesh may be from where its surfaces meet and still be meant for there)
  for (const n of nodes) {
    const was = n.pos;
    const miss = place(nodes.indexOf(n));
    if (dist(was, n.pos) > (dense ? 4 : 1) * reach || miss > Math.max(tight, 0.5 * within)) return fail("meet", was, n.shapes);
    R.miss = Math.max(R.miss, miss);
  }
  const lengthOf = (c: Chain): number => { let l = 0; for (let i = 1; i < c.guide.length; i++) l += dist(c.guide[i - 1]!, c.guide[i]!); return l; };
  const drawn = (c: Chain): void => {
    // each corner of the mesh's border onto the curve; then only those kept that go forward along it (the border of a scan steps back and forth)
    const at = (i: number): V3 => { const v = c.mesh[(i + c.mesh.length) % c.mesh.length]!; return [P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!]; };
    const n = c.mesh.length, ends = c.closed ? null : [nodes[root(c.from)]!.pos, nodes[root(c.to)]!.pos] as const;
    const raw: V3[] = [], way: V3[] = [];
    for (let i = 0; i < n; i++) {
      if (ends && (i === 0 || i === n - 1)) { raw.push(ends[i ? 1 : 0]); way.push(sub(at(Math.min(n - 1, i + 2)), at(Math.max(0, i - 2)))); continue; }
      const got = meet(c.cons, at(i));
      R.miss = Math.max(R.miss, Math.min(got.miss, 1)); // (a corner of the scan's border may have no curve near it; the ones kept are asked again below)
      raw.push(got.p); way.push(c.closed ? sub(at(i + 2), at(i - 2)) : sub(at(Math.min(n - 1, i + 2)), at(Math.max(0, i - 2))));
    }
    const guide: V3[] = [raw[0]!], step = 1e-4 * edge;
    for (let i = 1; i < n; i++) {
      const last = guide.at(-1)!;
      if (dist(raw[i]!, at(i)) > (dense ? 4 : 1) * reach) continue;
      if (ends && i === n - 1) { while (guide.length > 1 && dot(sub(raw[i]!, guide.at(-1)!), way[i]!) <= step * len(way[i]!)) guide.pop(); guide.push(raw[i]!); }
      else if (dot(sub(raw[i]!, last), way[i]!) > step * len(way[i]!)) guide.push(raw[i]!);
    }
    if (c.closed) { while (guide.length > 3 && dot(sub(guide[0]!, guide.at(-1)!), way[0]!) <= step * len(way[0]!)) guide.pop(); guide.push(guide[0]!); }
    c.guide = guide;
  };
  for (const c of chains) { c.cons = consOf([faces[c.a]!.shape, faces[c.b]!.shape]); drawn(c); }
  // a chain with no length is two corners that are one (where four faces meet the mesh has two corners of three and a short border between them); a short one too, when all its faces do meet in one point
  const short = dense ? 0.5 * detail : 1e-6 * m.size;
  for (let again = true, round = 0; again && round < 6; round++) {
    again = false;
    for (const c of chains) {
      if (c.dead || c.closed) continue;
      const a = root(c.from), b = root(c.to), l = lengthOf(c);
      if (a === b) { if (l < short) { c.dead = true; again = true; } continue; }
      if (l >= short && dist(nodes[a]!.pos, nodes[b]!.pos) >= tight) continue;
      const both = [...new Set([...nodes[a]!.shapes, ...nodes[b]!.shapes])], got = meet(consOf(both), lerp(nodes[a]!.pos, nodes[b]!.pos, 0.5));
      if (got.miss > tight) continue;
      nodes[b]!.up = a; nodes[a]!.shapes = both; nodes[a]!.pos = got.p; c.dead = true; again = true;
    }
    if (again) for (const c of chains) if (!c.dead) drawn(c);
  }
  for (const c of chains) if (!c.dead && (c.closed ? c.guide.length < 4 : c.guide.length < 2)) return fail("border");

  // ---------- 4. the corners of the new mesh: the ends of the chains, and where the strips of the round faces cross them ----------
  const V: V3[] = [], nodeAt = new Map<number, number>();
  const corner = (p: V3): number => V.push(p) - 1;
  for (const c of chains) {
    if (c.dead || c.closed) continue;
    const ends = [root(c.from), root(c.to)].map((n) => nodeAt.get(n) ?? (nodeAt.set(n, corner(nodes[n]!.pos)), nodeAt.get(n)!));
    c.pts = [{ id: ends[0]!, s: 0 }, { id: ends[1]!, s: c.guide.length - 1 }];
  }
  /** A corner on the chain where it crosses `with` between guide points i and i + 1 (at `t` of the way): found on the curve, and put in its place in the row unless it is there already. False when nothing was added. */
  const ensure = (c: Chain, withCon: Con, i: number, t: number): boolean | null => {
    const from = lerp(c.guide[i]!, c.guide[i + 1]!, t), got = meet([...c.cons, withCon], from);
    if (got.miss > Math.max(tight, 0.5 * within) || dist(got.p, from) > dist(c.guide[i]!, c.guide[i + 1]!) + reach) return null;
    R.miss = Math.max(R.miss, got.miss);
    // (a corner is there: one a hair beside it would make a triangle with no area. Written out, not through `dist`: this row is asked millions of times on a mug, and the shared little vector
    // helpers stop being fast once other builders have called them with other kinds of arrays: the same mug took 20 s for 5 after fifteen scanned turned parts in the same thread)
    const gx = got.p[0], gy = got.p[1], gz = got.p[2];
    for (let j = 0; j < c.pts.length; j++) { const v = V[c.pts[j]!.id]!, dx = v[0] - gx, dy = v[1] - gy, dz = v[2] - gz; if (dx * dx + dy * dy + dz * dz < 25e-8) return false; }
    const s = i + t;
    let at = 0; while (at < c.pts.length && c.pts[at]!.s < s) at++;
    c.pts.splice(at, 0, { id: corner(got.p), s });
    return true;
  };
  const chainsOf = (f: Face): Chain[] => [...new Set(f.loops.flat().map((x) => chains[x.c]!).filter((c) => !c.dead))];
  let broken = false;
  /** The columns of a round face: one through every corner on its rim, and more between them where they stand wider apart than a step; its chains given a corner where each column crosses them. */
  const strips = (f: Face): boolean => {
    const q = f.par!, mine = chainsOf(f);
    let added = false;
    for (let round = 0; round < 12; round++) {
      let more = false;
      const us = [...f.cols];
      for (const c of mine) for (const p of c.pts) us.push(uvOf(q, V[p.id]!)[0]);
      us.sort((a, b) => a - b);
      let cols: number[] = [];
      for (const u of us) if (!cols.length || u - cols.at(-1)! > q.same) cols.push(u);
      if (cols.length > 1 && cols[0]! + TAU - cols.at(-1)! <= q.same) cols.pop();
      if (!cols.length) cols = Array.from({ length: Math.round(TAU / q.du) }, (_, i) => i * q.du);
      else {
        const extra: number[] = [];
        cols.forEach((u, i) => { const gap = i + 1 < cols.length ? cols[i + 1]! - u : cols[0]! + TAU - u, n = Math.ceil(gap / q.du - 0.02); for (let j = 1; j < n; j++) extra.push(turn(u + (gap * j) / n)); });
        cols = [...cols, ...extra].sort((a, b) => a - b);
      }
      f.cols = cols;
      for (const c of mine) {
        for (const u of cols) {
          const key = `${faces.indexOf(f)}:${Math.round(u * 1e8)}`;
          if (c.done.has(key)) continue;
          c.done.add(key);
          const col = column(q, u), side = sideAt(q, u);
          let d0 = col.d(c.guide[0]!);
          for (let i = 0; i + 1 < c.guide.length; i++) {
            const d1 = col.d(c.guide[i + 1]!);
            if ((Math.abs(d0) > 2e-4 || Math.abs(d1) > 2e-4) && ((d0 < 0 && d1 >= 0) || (d0 >= 0 && d1 < 0))) {
              const t = d0 / (d0 - d1);
              if (dot(sub(lerp(c.guide[i]!, c.guide[i + 1]!, t), q.o), side) > 0) { const got = ensure(c, col, i, t); if (got === null) broken = true; else if (got) more = true; }
            }
            d0 = d1;
          }
        }
        // (on a ball or ring a stretch of rim that climbs more than a step between two corners is cut where it crosses the levels between)
        if (Number.isFinite(q.dv)) for (let i = 0; i + 1 < c.pts.length + (c.closed ? 1 : 0); i++) {
          const a = c.pts[i]!, b = c.pts[(i + 1) % c.pts.length]!, va = uvOf(q, V[a.id]!)[1], rise = q.perV ? wrap(uvOf(q, V[b.id]!)[1] - va) : uvOf(q, V[b.id]!)[1] - va, n = Math.ceil(Math.abs(rise) / q.dv - 0.02);
          const sb = b.s > a.s ? b.s : b.s + c.guide.length - 1;
          for (let j = 1; j < n; j++) {
            const level = row(q, va + (rise * j) / n);
            for (let g = Math.floor(a.s); g < Math.ceil(sb) && g + 1 < c.guide.length; g++) {
              const d0 = level.d(c.guide[g]!), d1 = level.d(c.guide[g + 1]!);
              if (!((d0 < 0 && d1 >= 0) || (d0 >= 0 && d1 < 0))) continue;
              const t = d0 / (d0 - d1);
              if (g + t <= a.s || g + t >= sb) continue;
              const got = ensure(c, level, g, t); if (got === null) broken = true; else if (got) more = true;
              break;
            }
          }
        }
      }
      if (!more) break;
      added = true;
    }
    return added;
  };
  const sag = Math.max(0.02, 4e-4 * m.size);
  faces.forEach((f, fi) => {
    const s = shapes[f.shape]!;
    if (s.type === "plane" || !chainsOf(f).length && s.type !== "sphere" && s.type !== "torus") return;
    let z = s.a ?? ([0, 0, 1] as V3);
    if (s.type === "sphere") {
      // a ball's poles are put on the axis of the widest circle of its rim, so that the circle is a level line
      let best = 0;
      for (const c of chainsOf(f)) { const o = shapes[faces[c.a === fi ? c.b : c.a]!.shape]!, l = lengthOf(c); if (o.a && l > best) { best = l; z = o.a; } }
    }
    const x = square(z), big = s.type === "torus" ? s.r! + s.small! : s.type === "cone" ? 0 : s.r!;
    f.par = { s, o: s.o, x, y: cross(z, x), z, flip: f.sign, same: 1e-3 / Math.max(1, big), perV: s.type === "torus", poles: s.type === "sphere", du: TAU / stepsOf(big, sag), dv: s.type === "sphere" ? TAU / stepsOf(s.r!, sag) : s.type === "torus" ? TAU / stepsOf(s.small!, sag) : Infinity };
    if (s.type === "cone") { let far = 0; for (const c of chainsOf(f)) for (const g of c.guide) far = Math.max(far, Math.abs(dot(sub(g, s.o), z)) * Math.tan(s.half!)); f.par.du = TAU / stepsOf(far, sag); f.par.same = 1e-3 / Math.max(1, far); }
  });
  for (let round = 0, more = true; more; round++) {
    more = false;
    for (const f of faces) if (f.par && strips(f)) more = true;
    if (broken) return fail("meet");
    if (round > 16 || V.length > 30000) return fail("strips", null, [1]); // (two rounds that cross can hand each other new columns without end)
  }

  // ---------- 5. every face cut into triangles again ----------
  const tris: number[] = [], triLabel: number[] = [];
  const near = nearestOn(m);
  /** The corners round each rim of a face, the face to their left. */
  const ringsOf = (f: Face): number[][] => f.loops.map((loop) => {
    const ring: number[] = [];
    for (const { c: ci, rev } of loop) {
      const c = chains[ci]!;
      if (c.dead) continue;
      const ids = c.pts.map((p) => p.id);
      if (rev) ids.reverse();
      if (!c.closed) ids.pop(); // (its last corner is the first of the next chain)
      ring.push(...ids);
    }
    return ring.filter((v, i) => v !== ring[(i + ring.length - 1) % ring.length]);
  }).filter((r) => r.length > 0);
  for (let fi = 0; fi < nf; fi++) {
    const f = faces[fi]!, s = shapes[f.shape]!, rings = ringsOf(f);
    if (rings.some((r) => r.length < 3)) return fail("border");
    if (s.type === "plane") {
      if (!rings.length) return fail("border");
      const z = mul(s.a!, f.sign), x = square(z), y = cross(z, x), ids = [...new Set(rings.flat())], at = new Map(ids.map((v, i) => [v, i]));
      const flat = ids.map((v): V2 => [dot(sub(V[v]!, s.o), x), dot(sub(V[v]!, s.o), y)]);
      const loops = rings.map((r) => r.map((v) => at.get(v)!)), twice = loops.map((l) => l.reduce((sum, v, i) => { const w = l[(i + 1) % l.length]!; return sum + flat[v]![0] * flat[w]![1] - flat[w]![0] * flat[v]![1]; }, 0));
      const outer = twice.map((a, i) => (a > 0 ? i : -1)).filter((i) => i >= 0);
      if (outer.length !== 1) return fail("outline");
      const got = filled(flat, [loops[outer[0]!]!, ...loops.filter((_, i) => i !== outer[0])]);
      if (!got) return fail("outline");
      for (const v of got) tris.push(ids[v]!);
      for (let i = 0; i < got.length; i += 3) triLabel.push(f.shape);
      continue;
    }
    const q = f.par;
    if (!q) return fail("border");
    const cols = f.cols, nc = cols.length, uv = new Map<number, V2>();
    const uvAt = (v: number): V2 => uv.get(v) ?? (uv.set(v, uvOf(q, V[v]!)), uv.get(v)!);
    const colOf = (v: number): number => { const u = uvAt(v)[0]; let lo = 0, hi = nc - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (cols[mid]! < u) lo = mid + 1; else hi = mid; } const under = (lo + nc - 1) % nc, k = Math.abs(wrap(cols[under]! - u)) <= Math.abs(wrap(cols[lo]! - u)) ? under : lo, first = Math.abs(wrap(cols[0]! - u)) < Math.abs(wrap(cols[k]! - u)) ? 0 : k; return Math.abs(wrap(cols[first]! - u)) <= 2 * q.same ? first : -1; };
    // the corners on each column from the bottom up, and the rim's sides that cross each strip
    const onCol: { v: number; id: number }[][] = cols.map(() => []), held = new Set<number>();
    /** A side of the rim across a strip: its corner on the strip's left column and on its right one; `up`: it runs the way u grows, so the face lies above it. */
    interface Side { up: boolean; l: number; r: number; mid: number }
    const crossing: Side[][] = cols.map(() => []), upright = cols.map(() => 0); // (`upright`: the rim's sides that run along a column: plus when they climb it, and the face then lies before the column)
    for (const ring of rings) for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!, b = ring[(i + 1) % ring.length]!, ca = colOf(a), cb = colOf(b);
      if (ca < 0 || cb < 0) return fail("strips", V[ca < 0 ? a : b]!, [2, f.shape]);
      if (!held.has(a)) { held.add(a); onCol[ca]!.push({ v: uvAt(a)[1], id: a }); }
      if (ca === cb) { upright[ca]! += Math.sign(q.perV ? wrap(uvAt(b)[1] - uvAt(a)[1]) : uvAt(b)[1] - uvAt(a)[1]); continue; }
      const up = wrap(uvAt(b)[0] - uvAt(a)[0]) > 0, strip = up ? ca : cb;
      if ((strip + 1) % nc !== (up ? cb : ca)) return fail("strips", V[a]!, [3, f.shape]);
      const va = uvAt(a)[1], vb = q.perV ? va + wrap(uvAt(b)[1] - va) : uvAt(b)[1];
      crossing[strip]!.push({ up, l: up ? a : b, r: up ? b : a, mid: q.perV ? turn((va + vb) / 2) : (va + vb) / 2 });
    }
    let south = -1, north = -1;
    const pole = (top: boolean): number => (top ? (north = north >= 0 ? north : corner(add(q.o, mul(q.z, q.s.r!)))) : (south = south >= 0 ? south : corner(sub(q.o, mul(q.z, q.s.r!)))));
    const owns = (u: number, v: number): boolean => { const p = atUV(q, u, v), hit = near(p[0], p[1], p[2]); return hit.tri >= 0 && face[hit.tri] === fi; };
    /** The stretch of a column from corner `lo` up to corner `hi` (-1: from the pole, -2: all the way round a ring), more corners put in where two stand further apart than a step. */
    const stretch = (k: number, lo: number, hi: number): number[] => {
      const list = onCol[k]!.sort((a, b) => a.v - b.v), u = cols[k]!;
      const fill = (from: number, to: number): number[] => { // corners strictly between two heights
        const n = Math.ceil((to - from) / q.dv - 0.05), out: number[] = [];
        for (let j = 1; j < n; j++) { const v = from + ((to - from) * j) / n, id = corner(atUV(q, u, v)); list.push({ v: q.perV ? turn(v) : v, id }); out.push(id); }
        return out;
      };
      if (lo === -2) {
        if (!list.length) { const id = corner(atUV(q, u, 0)); list.push({ v: 0, id }); }
        const base = [...list], out: number[] = [];
        base.forEach((p, i) => { const next = base[(i + 1) % base.length]!; out.push(p.id, ...fill(p.v, i + 1 < base.length ? next.v : next.v + TAU)); });
        out.push(out[0]!);
        return out;
      }
      const i0 = lo < 0 ? -1 : list.findIndex((p) => p.id === lo), i1 = hi < 0 ? -1 : list.findIndex((p) => p.id === hi);
      const v0 = lo < 0 ? -Math.PI / 2 : list[i0]!.v, v1raw = hi < 0 ? Math.PI / 2 : list[i1]!.v, v1 = q.perV && (v1raw < v0 || (v1raw === v0 && lo !== hi)) ? v1raw + TAU : v1raw;
      const span = list.map((p) => ({ id: p.id, v: q.perV && p.v < v0 ? p.v + TAU : p.v })).filter((p) => p.v > v0 && p.v < v1 && p.id !== lo && p.id !== hi).sort((a, b) => a.v - b.v);
      const row = [{ id: lo < 0 ? pole(false) : lo, v: v0 }, ...span, ...(lo === hi && lo >= 0 ? [] : [{ id: hi < 0 ? pole(true) : hi, v: v1 }])], out: number[] = [];
      row.forEach((p, i) => { out.push(p.id); if (i + 1 < row.length && Number.isFinite(q.dv)) out.push(...fill(p.v, row[i + 1]!.v)); });
      return out;
    };
    /** Whether the strip after column k, which no side of the rim crosses, is of the ring: it is when the rim runs down column k or up the next one, and else what the strip before it is.
     * (Asking the mesh there fails next to the rim: the scan's border is a triangle or two off the true one.) */
    const whole = (k: number): boolean => {
      for (let n = 0, at = k; n < nc; n++, at = (at + nc - 1) % nc) {
        if (upright[at]! < 0) return true;
        if (upright[(at + 1) % nc]! > 0) return n > 0 ? false : true;
        if (upright[at]! > 0) return false;
        if (crossing[(at + nc - 1) % nc]!.length) break;
      }
      return owns(cols[k]! + (k + 1 < nc ? cols[k + 1]! - cols[k]! : cols[0]! + TAU - cols[k]!) / 2, 0);
    };
    const bands: { k: number; lo: Side | null; hi: Side | null; all: boolean }[] = [];
    for (let k = 0; k < nc; k++) {
      const list = crossing[k]!.sort((a, b) => a.mid - b.mid), width = k + 1 < nc ? cols[k + 1]! - cols[k]! : cols[0]! + TAU - cols[k]!, mid = cols[k]! + width / 2;
      if (!list.length) {
        if (q.perV && whole(k)) bands.push({ k, lo: null, hi: null, all: true });
        else if (q.poles && owns(mid, 0)) bands.push({ k, lo: null, hi: null, all: false });
        continue;
      }
      if (q.perV) { let spin = 0; while (!list[0]!.up && spin++ < list.length) list.push(list.shift()!); }
      let i = 0;
      if (!list[0]!.up) { if (!q.poles) return fail("strips", V[list[0]!.l]!, [4, f.shape]); bands.push({ k, lo: null, hi: list[0]!, all: false }); i = 1; }
      for (; i < list.length; i += 2) {
        const lo = list[i]!, hi = list[i + 1];
        if (!lo.up || (hi ? hi.up : !q.poles)) return fail("strips", V[lo.l]!, [5, f.shape]);
        bands.push({ k, lo, hi: hi ?? null, all: false });
      }
    }
    // each band between two columns: the corners up its left side and up its right side, joined in a zigzag (every triangle has two corners on one column)
    const sides = bands.map((b) => { const kr = (b.k + 1) % nc; return b.all ? [stretch(b.k, -2, -2), stretch(kr, -2, -2)] : [stretch(b.k, b.lo ? b.lo.l : -1, b.hi ? b.hi.l : -1), stretch(kr, b.lo ? b.lo.r : -1, b.hi ? b.hi.r : -1)]; });
    for (let n = 0; n < bands.length; n++) {
      // (asked again: the other band on a column may have put corners on it since)
      const b = bands[n]!, kr = (b.k + 1) % nc, L = b.all ? sides[n]![0]! : stretch(b.k, b.lo ? b.lo.l : -1, b.hi ? b.hi.l : -1), Rt = b.all ? sides[n]![1]! : stretch(kr, b.lo ? b.lo.r : -1, b.hi ? b.hi.r : -1);
      let i = 0, j = 0;
      while (i + 1 < L.length || j + 1 < Rt.length) {
        const left = j + 1 >= Rt.length || (i + 1 < L.length && dist(V[L[i + 1]!]!, V[Rt[j]!]!) <= dist(V[L[i]!]!, V[Rt[j + 1]!]!));
        const t = left ? [L[i]!, Rt[j]!, L[i + 1]!] : [L[i]!, Rt[j]!, Rt[j + 1]!];
        if (left) i++; else j++;
        if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) { tris.push(t[0]!, t[1]!, t[2]!); triLabel.push(f.shape); }
      }
    }
  }

  // ---------- 6. held to what a solid's mesh must be, and to the mesh that came in ----------
  const used = new Int32Array(V.length).fill(-1), vertices: number[] = [];
  for (let i = 0; i < tris.length; i++) { const v = tris[i]!; if (used[v]! < 0) { used[v] = vertices.length / 3; vertices.push(V[v]![0], V[v]![1], V[v]![2]); } tris[i] = used[v]!; }
  const sidesSeen = new Map<number, number>(), n = vertices.length / 3;
  let volume = 0;
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i]!, tris[i + 1]!, tris[i + 2]!], pa: V3 = [vertices[3 * a]!, vertices[3 * a + 1]!, vertices[3 * a + 2]!], pb: V3 = [vertices[3 * b]!, vertices[3 * b + 1]!, vertices[3 * b + 2]!], pc: V3 = [vertices[3 * c]!, vertices[3 * c + 1]!, vertices[3 * c + 2]!];
    if (len(cross(sub(pb, pa), sub(pc, pa))) < 1e-9 * m.size * m.size) return fail("leaks", pa, [1, triLabel[i / 3]!]);
    volume += dot(pa, cross(pb, pc)) / 6;
    for (const [x, y] of [[a, b], [b, c], [c, a]] as const) { const key = x * n + y; if (sidesSeen.has(key)) return fail("leaks", pa, [2, triLabel[i / 3]!]); sidesSeen.set(key, i / 3); }
  }
  for (const [key, t] of sidesSeen) if (!sidesSeen.has((key % n) * n + Math.floor(key / n))) { const v = Math.floor(key / n); return fail("leaks", [vertices[3 * v]!, vertices[3 * v + 1]!, vertices[3 * v + 2]!], [3, triLabel[t]!]); }
  if (!(volume > 0) || Math.abs(volume - m.volume) > 0.08 * m.volume) return fail("volume");
  let far = 0;
  for (let t = 0; t < nt; t++) { // (asked at the corners: the middle of a coarse facet of a round is off it by the facet's own depth)
    let d = 0;
    for (let e = 0; e < 3; e++) { const v = 3 * T[3 * t + e]!; d = Math.max(d, Math.abs(signedTo(shapes[label[t]!]!, [P[v]!, P[v + 1]!, P[v + 2]!]))); }
    if (d > 3 * within) far += ta[t]!;
  }
  R.far = far / m.area;
  if (R.far > 0.1) return fail("far");
  // only the surfaces a face lies on go out, numbered anew
  const as = new Map<number, number>(), kept: Shape[] = [];
  const out = triLabel.map((l) => as.get(l) ?? (as.set(l, kept.length), kept.push(shapes[l]!), kept.length - 1));
  return { ...R, recipe: { kind: "surfaces", vertices, triangles: tris, shapes: kept, label: out } };
}

/** The part as a closed mesh cut again from the exact surfaces `segment` reads in it, for Repair mesh's builder to sew a face per surface. `k`: the knobs as `resolved` gives them.
 * Null when under nine tenths of the mesh lies on such surfaces, or the borders between them do not make a sound solid; and, unless `k.level` is 1, as soon as the first seeds show that the
 * mesh is not made of few large surfaces (a scanned skin: about a second in place of five to thirteen). */
export function surfacesOf(m: Prepared, k: Knobs): Recipe | null {
  return surfacesRead(m, k).recipe;
}
