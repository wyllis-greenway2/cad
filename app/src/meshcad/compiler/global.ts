// Mesh to CAD (`dec_mesh_to_cad`): what is true of a noisy mesh as a whole. Its own main directions, whether it is turned about an axis, pulled along a direction,
// the same on both sides of a plane, or repeats round an axis. Everything is asked of points spread evenly over the surface, so a scan of 50,000 triangles costs no more than a small one.
// Three of the five questions are one question: does the mesh land on itself when it is turned or mirrored? (`meet`), and how must the axis or plane move so that it does? (`nudge`).
import type { Frame, V3 } from "./types.ts";
import { add, sub, mul, dot, cross, unit, len, eigen3, linsolve, square, settle, median, quantile } from "./kit.ts";
import type { Prepared } from "./prepare.ts";
import { nearestOn, samples, smoothedNormals } from "./prepare.ts";

export interface GlobalOpts {
  /** how many points of the surface are tried (more: slower and steadier) */
  samples?: number;
  /** how far, mm, a point may stand off and still count as on (default: 2.5 times the noise, less on a mesh the noise has crumpled, and a little for the facets) */
  within?: number;
  /** the least share for an answer to be given at all (turned 0.8, pulled 0.7, mirrored 0.85) */
  share?: number;
}

const TAU = 2 * Math.PI, RAD = Math.PI / 180;
/** Turns that bring no pattern of up to 36 back onto itself, at least two of the three (each is close to a few counts: the first to 13, 21 and 34, the second to 5, 12 and 29, the third to 4, 11, 15 and 26). */
const TURNS = [0.381966 * TAU, 0.414214 * TAU, 0.732051 * TAU];

// ---------- what is worked out once for a mesh ----------
interface Pick { n: number; /** the points, and the way the surface faces at each (smoothed) */ p: Float64Array; l: Float64Array }
interface Ready {
  /** the triangles' normals with the noise taken out (as they came when the mesh has no noise) */
  sn: Float32Array;
  /** how far, radians, a smoothed normal may still lean off the truth */
  lean: number;
  /** two surfaces whose normals' dot product is below this are not the same surface, however close (45 degrees apart on a clean mesh, up to 75 on a rough one, whose normals are poor) */
  agree: number;
  /** how far, mm, a point of the surface may stand off where it should be */
  tol: number;
  /** the middle of the surface, by area */
  c: V3;
  picks: Map<number, Pick>;
  near: (x: number, y: number, z: number) => { d: number; tri: number; q: V3 };
}
const readies = new WeakMap<Prepared, Ready>();
function ready(m: Prepared): Ready {
  const had = readies.get(m);
  if (had) return had;
  const { nt, ta, tc, adj } = m, edge = Math.sqrt((2.3 * m.area) / Math.max(1, nt)) || 1, turn = (2 * m.noise) / edge; // (the turn the noise gives a triangle)
  // where the noise is as large as the triangles their normals say nothing, and smoothing nothing gives nothing: the corners are first drawn to the middle of their neighbours (each pass leaves
  // well under half of the noise; the shrinking does not matter, only the normals are taken), and the normals of that are smoothed
  const passes = turn > 0.45 ? Math.min(6, Math.ceil(1.5 * turn)) : 0, left = turn * Math.pow(0.45, passes);
  const sn = turn < 0.02 ? Float32Array.from(m.tn) : smoothedNormals(passes ? { ...m, tn: calmed(m, passes) } : m, Math.min(12, Math.max(4, Math.round(4 + 12 * left))), Math.min(0.7, Math.max(0.3, 1.5 * left)));
  const c: V3 = [0, 0, 0];
  for (let t = 0; t < nt; t++) { c[0] += ta[t]! * tc[3 * t]!; c[1] += ta[t]! * tc[3 * t + 1]!; c[2] += ta[t]! * tc[3 * t + 2]!; }
  if (m.area > 0) { c[0] /= m.area; c[1] /= m.area; c[2] /= m.area; }
  // how far the flat triangles stand off the round surface they were cut from: two neighbours that turn by an angle over a width leave about width times angle over 8 (twice that is allowed for)
  const off: number[] = [];
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const o = adj[3 * t + e]!;
    if (o <= t) continue;
    const k = sn[3 * t]! * sn[3 * o]! + sn[3 * t + 1]! * sn[3 * o + 1]! + sn[3 * t + 2]! * sn[3 * o + 2]!;
    if (k < 0.766) continue; // (an edge of the part)
    off.push((Math.hypot(tc[3 * t]! - tc[3 * o]!, tc[3 * t + 1]! - tc[3 * o + 1]!, tc[3 * t + 2]! - tc[3 * o + 2]!) * Math.sqrt(Math.max(0, 1 - k * k))) / 4);
  }
  const facet = Math.min(0.005 * m.size, quantile(off, 0.95));
  // (the tolerance: 2.5 times how far a point of the surface lands from the same surface met again. Measured, that is the noise where the triangles are much larger than it, and less the more
  // the noise crumples them, since a crumpled mesh fills a slab and a point in a slab is never far from a triangle: 0.95 of the noise at a turn of 0.2, 0.78 at 0.6, 0.45 at 1.2, 0.17 at 2)
  // measured on boxes and cylinders of 0.5 and 1 mm triangles with noise 0.05 to 0.6: 95 in 100 smoothed normals of a smooth face lie within 2 + 5 turn degrees of the truth up to a turn of 1.2, 24 at 2.4
  const lean = Math.min(30, 3 + 6 * turn + 15 * Math.max(0, turn - 1.2)) * RAD;
  const r: Ready = { sn, lean, agree: Math.cos(Math.min(75 * RAD, 45 * RAD + 3 * lean)), tol: (2.5 * m.noise) / (1 + 0.8 * turn * turn) + 0.001 * m.size + facet, c, picks: new Map(), near: nearestOn(m) };
  readies.set(m, r);
  return r;
}
/** The triangles' normals after every corner was moved to the middle of its neighbours, `passes` times. */
function calmed(m: Prepared, passes: number): Float64Array {
  const { nv, nt, T, vv, vvAt } = m;
  let now = Float64Array.from(m.P), next = new Float64Array(3 * nv);
  for (let pass = 0; pass < passes; pass++) {
    for (let v = 0; v < nv; v++) {
      const from = vvAt[v]!, to = vvAt[v + 1]!;
      let x = now[3 * v]!, y = now[3 * v + 1]!, z = now[3 * v + 2]!;
      for (let i = from; i < to; i++) { const o = 3 * vv[i]!; x += now[o]!; y += now[o + 1]!; z += now[o + 2]!; }
      next[3 * v] = x / (to - from + 1); next[3 * v + 1] = y / (to - from + 1); next[3 * v + 2] = z / (to - from + 1);
    }
    const swap = now; now = next; next = swap;
  }
  const tn = new Float64Array(3 * nt);
  for (let t = 0; t < nt; t++) {
    const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!, ux = now[b]! - now[a]!, uy = now[b + 1]! - now[a + 1]!, uz = now[b + 2]! - now[a + 2]!, vx = now[c]! - now[a]!, vy = now[c + 1]! - now[a + 1]!, vz = now[c + 2]! - now[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, k = Math.hypot(x, y, z);
    if (k > 0) { tn[3 * t] = x / k; tn[3 * t + 1] = y / k; tn[3 * t + 2] = z / k; } else { tn[3 * t] = m.tn[3 * t]!; tn[3 * t + 1] = m.tn[3 * t + 1]!; tn[3 * t + 2] = m.tn[3 * t + 2]!; }
  }
  return tn;
}
/** `n` points spread evenly over the mesh, each with its smoothed normal. Kept, so that the same question asked twice costs once. */
function pick(m: Prepared, r: Ready, n: number): Pick {
  const had = r.picks.get(n);
  if (had) return had;
  const s = samples(m, n, 7), count = s.tri.length, l = new Float64Array(3 * count);
  for (let i = 0; i < count; i++) { const t = 3 * s.tri[i]!; l[3 * i] = r.sn[t]!; l[3 * i + 1] = r.sn[t + 1]!; l[3 * i + 2] = r.sn[t + 2]!; }
  const made = { n: count, p: s.points, l };
  r.picks.set(n, made);
  return made;
}

// ---------- small things ----------
/** The direction with its largest part made positive: the same for a and -a. */
function steady(a: V3): V3 {
  const x = Math.abs(a[0]), y = Math.abs(a[1]), z = Math.abs(a[2]), k = x >= y && x >= z ? a[0] : y >= z ? a[1] : a[2];
  return k < 0 ? [-a[0], -a[1], -a[2]] : [a[0], a[1], a[2]];
}
/** Which way along `a` is plus, told from the part itself so that it stays when the part is moved: the side its surface tails off to (the bulk sits low, as a thing stands on its base).
 * A part that is the same both ways has no such side: then the world decides (`steady`). */
function facing(s: Pick, c: V3, a: V3): V3 {
  let m2 = 0, m3 = 0;
  for (let i = 0; i < s.n; i++) { const h = (s.p[3 * i]! - c[0]) * a[0] + (s.p[3 * i + 1]! - c[1]) * a[1] + (s.p[3 * i + 2]! - c[2]) * a[2]; m2 += h * h; m3 += h * h * h; }
  const skew = m2 > 0 ? m3 / s.n / Math.pow(m2 / s.n, 1.5) : 0;
  return Math.abs(skew) > 0.05 ? (skew > 0 ? [a[0], a[1], a[2]] : [-a[0], -a[1], -a[2]]) : steady(a);
}
/** The sums of l lᵀ over the directions given. */
function moment(l: Float64Array, n: number): number[][] {
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) for (let b = a; b < 3; b++) M[a]![b]! += l[3 * i + a]! * l[3 * i + b]!;
  M[1]![0] = M[0]![1]!; M[2]![0] = M[0]![2]!; M[2]![1] = M[1]![2]!;
  return M;
}
/** Of three main directions, the one whose weight stands apart from the other two (a turned thing's axis; a plate's normal). */
function oddOne(e: { val: number; vec: V3 }[]): V3 { return e[1]!.val - e[0]!.val > e[2]!.val - e[1]!.val ? e[0]!.vec : e[2]!.vec; }

/** The directions most of the given ones crowd about, a and -a taken as one, the most crowded first. `share`: the share within `width` of it; `sharp`: that over the share within three times the width
 * (1 for a flat face's normals, a third for a band such as a cylinder's wall leaves, a ninth where they are spread evenly). */
function modes(l: Float64Array, n: number, width: number, most: number): { a: V3; share: number; sharp: number }[] {
  const out: { a: V3; share: number; sharp: number }[] = [];
  if (!n) return out;
  const stride = Math.max(1, Math.floor(n / 300)), cands: number[] = [], k1 = Math.cos(width), k2 = Math.cos(2 * width), k3 = Math.cos(3 * width);
  for (let i = 0; i < n; i += stride) cands.push(i);
  const dens = cands.map((i) => {
    const x = l[3 * i]!, y = l[3 * i + 1]!, z = l[3 * i + 2]!;
    let s = 0;
    for (let j = 0; j < n; j++) { const d = Math.abs(x * l[3 * j]! + y * l[3 * j + 1]! + z * l[3 * j + 2]!); if (d > k1) { const u = (d - k1) / (1 - k1); s += u * u; } }
    return s;
  });
  const dead = cands.map(() => false);
  while (out.length < most) {
    let best = -1;
    for (let c = 0; c < cands.length; c++) if (!dead[c] && (best < 0 || dens[c]! > dens[best]!)) best = c;
    if (best < 0 || dens[best]! < 0.002 * n) break;
    let a: V3 = [l[3 * cands[best]!]!, l[3 * cands[best]! + 1]!, l[3 * cands[best]! + 2]!], in1 = 0, in2 = 0;
    for (let round = 0; round < 3; round++) { // (the middle of those about it, twice; the third round only counts)
      let sx = 0, sy = 0, sz = 0;
      in1 = 0; in2 = 0;
      for (let j = 0; j < n; j++) {
        const x = l[3 * j]!, y = l[3 * j + 1]!, z = l[3 * j + 2]!, d = a[0] * x + a[1] * y + a[2] * z, ad = Math.abs(d);
        if (ad > k3) in2++;
        if (ad > k1) { in1++; const s = d < 0 ? -1 : 1; sx += s * x; sy += s * y; sz += s * z; }
      }
      if (round < 2 && in1) a = unit([sx, sy, sz]);
    }
    out.push({ a, share: in1 / n, sharp: in2 ? in1 / in2 : 0 });
    for (let c = 0; c < cands.length; c++) { const i = cands[c]!; if (Math.abs(a[0] * l[3 * i]! + a[1] * l[3 * i + 1]! + a[2] * l[3 * i + 2]!) > k2) dead[c] = true; }
  }
  return out;
}

/** A direction square to z that the part itself gives: the way its walls mostly face, else the way it is longest; for a round part `square(z)`. */
function across(s: Pick, c: V3, z: V3): V3 {
  const u = square(z), v = cross(z, u);
  for (const what of [s.l, s.p]) {
    let xx = 0, xy = 0, yy = 0;
    for (let i = 0; i < s.n; i++) {
      let x = what[3 * i]!, y = what[3 * i + 1]!, w = what[3 * i + 2]!;
      if (what === s.p) { x -= c[0]; y -= c[1]; w -= c[2]; }
      const a = x * u[0] + y * u[1] + w * u[2], b = x * v[0] + y * v[1] + w * v[2];
      xx += a * a; xy += a * b; yy += b * b;
    }
    if (Math.hypot(xx - yy, 2 * xy) > 0.08 * (xx + yy)) { const t = 0.5 * Math.atan2(2 * xy, xx - yy); return unit(add(mul(u, Math.cos(t)), mul(v, Math.sin(t)))); }
  }
  return u;
}

// ---------- the part's own main directions ----------
/** The part's own frame. Its directions are the three, square to each other, that most of the flat area faces along (a box's faces; found as the crowds of the smoothed normals, then set by least
 * squares over all the area that faces within tolerance of one of them). z is the one most flat area is square to, x the next, y = z × x.
 * A direction no flat face gives comes from the shape: for z the odd one out of the normals' three main directions (a turned thing's axis), for x the way the walls mostly face or the part is longest,
 * and `square(z)` for a round part. Plus is the side the surface tails off to (`facing`). The origin is the middle of the surface by area. */
export function mainFrame(m: Prepared): Frame {
  const r = ready(m), s = pick(m, r, 5000), n = s.n, l = s.l, c = r.c;
  if (!n) return { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const flats = modes(l, n, r.lean, 6).filter((k) => k.share >= 0.02 && k.sharp >= 0.6), k1 = Math.cos(r.lean);
  const count = (axes: V3[]): number[] => {
    const got = axes.map(() => 0);
    for (let i = 0; i < n; i++) for (let a = 0; a < axes.length; a++) if (Math.abs(axes[a]![0] * l[3 * i]! + axes[a]![1] * l[3 * i + 1]! + axes[a]![2] * l[3 * i + 2]!) > k1) { got[a]!++; break; }
    return got;
  };
  // the best pair of flat directions square to each other (their cross is the third); else the best one alone
  let axes: V3[] = [], score = 0;
  for (const a of flats) {
    if (a.share * n > score) { axes = [a.a]; score = a.share * n; }
    for (const b of flats) {
      if (a === b || Math.abs(dot(a.a, b.a)) > Math.sin(2 * r.lean)) continue;
      const x = unit(sub(b.a, mul(a.a, dot(a.a, b.a)))), three = [a.a, x, cross(a.a, x)], got = count(three), sum = got[0]! + got[1]! + got[2]!;
      if (sum > score * 1.0001) { axes = three; score = sum; }
    }
  }
  if (axes.length === 0) {
    const e = eigen3(moment(l, n)), spread = e[2]!.val - e[0]!.val;
    let z = oddOne(e);
    if (spread < 0.05 * n) { // (a ball's normals say nothing: then where the surface lies)
      const q = new Float64Array(3 * n);
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) q[3 * i + k] = s.p[3 * i + k]! - c[k]!;
      z = oddOne(eigen3(moment(q, n)));
    }
    z = facing(s, c, z);
    const x = facing(s, c, across(s, c, z));
    return { o: [c[0], c[1], c[2]], x, y: cross(z, x), z };
  }
  // least squares: the small turn that brings the directions nearest the normals that face along them
  for (let round = 0; round < 8; round++) {
    const K = [[1e-9, 0, 0], [0, 1e-9, 0], [0, 0, 1e-9]], rhs = [0, 0, 0], kin = round < 3 ? k1 : Math.cos(0.6 * r.lean); // (then closer in: normals bent by a nearby edge are left out)
    for (let i = 0; i < n; i++) {
      const x = l[3 * i]!, y = l[3 * i + 1]!, z = l[3 * i + 2]!;
      for (const a of axes) {
        const d = a[0] * x + a[1] * y + a[2] * z;
        if (Math.abs(d) <= kin) continue;
        const g = d < 0 ? -1 : 1, ax = g * a[0], ay = g * a[1], az = g * a[2];
        K[0]![0]! += 1 - ax * ax; K[0]![1]! -= ax * ay; K[0]![2]! -= ax * az; K[1]![1]! += 1 - ay * ay; K[1]![2]! -= ay * az; K[2]![2]! += 1 - az * az;
        rhs[0]! += ay * z - az * y; rhs[1]! += az * x - ax * z; rhs[2]! += ax * y - ay * x;
        break;
      }
    }
    K[1]![0] = K[0]![1]!; K[2]![0] = K[0]![2]!; K[2]![1] = K[1]![2]!;
    const w = linsolve(K, rhs);
    if (!w) break;
    const turned = axes.map((a) => unit(add(a, cross(w as V3, a))));
    if (turned.length === 3) { const x = unit(sub(turned[1]!, mul(turned[0]!, dot(turned[0]!, turned[1]!)))); axes = [turned[0]!, x, cross(turned[0]!, x)]; } else axes = turned;
    if (round >= 3 && len(w as V3) < 1e-7) break;
  }
  let z: V3, x: V3;
  if (axes.length === 3) {
    const got = count(axes), order = [0, 1, 2].sort((a, b) => got[b]! - got[a]! || a - b);
    z = facing(s, c, axes[order[0]!]!); x = facing(s, c, axes[order[1]!]!);
  } else { z = facing(s, c, axes[0]!); x = facing(s, c, across(s, c, z)); }
  return { o: [c[0], c[1], c[2]], x, y: cross(z, x), z };
}

// ---------- does the mesh land on itself? ----------
/** A turn by `angle` about the line through o along a, as the twelve numbers of p' = A p + t (rows of A, each followed by t's part). */
function spin(o: V3, a: V3, angle: number): Float64Array {
  const k = Math.cos(angle), s = Math.sin(angle), v = 1 - k, [x, y, z] = a, M = new Float64Array(12);
  M[0] = k + v * x * x; M[1] = v * x * y - s * z; M[2] = v * x * z + s * y;
  M[4] = v * x * y + s * z; M[5] = k + v * y * y; M[6] = v * y * z - s * x;
  M[8] = v * x * z - s * y; M[9] = v * y * z + s * x; M[10] = k + v * z * z;
  for (let i = 0; i < 3; i++) M[4 * i + 3] = o[i]! - (M[4 * i]! * o[0] + M[4 * i + 1]! * o[1] + M[4 * i + 2]! * o[2]);
  return M;
}
/** The mirror in the plane n · p = k, the same way. */
function flip(n: V3, k: number): Float64Array {
  const M = new Float64Array(12);
  for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) M[4 * i + j] = (i === j ? 1 : 0) - 2 * n[i]! * n[j]!; M[4 * i + 3] = 2 * k * n[i]!; }
  return M;
}
interface Met { /** how far each moved point lands from the mesh */ d: Float64Array; /** where on the mesh, and how the mesh faces there */ q: Float64Array; g: Float64Array; /** 1: the mesh faces there as the moved point does */ face: Uint8Array }
const met = (n: number): Met => ({ d: new Float64Array(n), q: new Float64Array(3 * n), g: new Float64Array(3 * n), face: new Uint8Array(n) });
/** The points moved by `M` and asked where they land. Written into `out` from place `at` on. Gives how many land within `tol` on a surface that faces their way. */
function meet(r: Ready, s: Pick, M: Float64Array, tol: number, out: Met, at = 0, only?: Int32Array): number {
  const { p, l } = s, { sn, near, agree } = r, count = only ? only.length : s.n;
  let on = 0;
  for (let j = 0; j < count; j++) {
    const i = only ? only[j]! : j, x = p[3 * i]!, y = p[3 * i + 1]!, z = p[3 * i + 2]!, a = l[3 * i]!, b = l[3 * i + 1]!, c = l[3 * i + 2]!;
    const hit = near(M[0]! * x + M[1]! * y + M[2]! * z + M[3]!, M[4]! * x + M[5]! * y + M[6]! * z + M[7]!, M[8]! * x + M[9]! * y + M[10]! * z + M[11]!), t = 3 * hit.tri, k = at + j;
    const gx = hit.tri < 0 ? 0 : sn[t]!, gy = hit.tri < 0 ? 0 : sn[t + 1]!, gz = hit.tri < 0 ? 0 : sn[t + 2]!;
    const same = (M[0]! * a + M[1]! * b + M[2]! * c) * gx + (M[4]! * a + M[5]! * b + M[6]! * c) * gy + (M[8]! * a + M[9]! * b + M[10]! * c) * gz >= agree;
    out.d[k] = hit.d; out.q[3 * k] = hit.q[0]; out.q[3 * k + 1] = hit.q[1]; out.q[3 * k + 2] = hit.q[2]; out.g[3 * k] = gx; out.g[3 * k + 1] = gy; out.g[3 * k + 2] = gz; out.face[k] = same ? 1 : 0;
    if (same && hit.d <= tol) on++;
  }
  return on;
}
/** One round of bringing the mesh onto itself: the points are moved by each of `movesOf(0...)`, the places they land are held, and the numbers k are found that make the moved points lie nearest
 * the surface there (along its normal, so that points may slide along it). Points that land far, or on a surface that faces another way, count little or nothing.
 * `on`: the share that landed within twice the tolerance before the move; `mid`: the middle of how far they landed. */
function nudge(r: Ready, s: Pick, movesOf: (k: number[]) => Float64Array[], dims: number, tol: number): { k: number[]; on: number; mid: number } {
  const zero = new Array<number>(dims).fill(0), first = movesOf(zero), n = s.n, all = met(n * first.length);
  let on = 0;
  first.forEach((M, j) => { on += meet(r, s, M, 2 * tol, all, j * n); });
  on /= all.d.length || 1;
  const seen: number[] = [];
  for (let i = 0; i < all.d.length; i++) if (all.face[i]) seen.push(all.d[i]!);
  if (seen.length < 4 * dims) return { k: zero, on, mid: Infinity };
  const mid = median(seen);
  const scale = Math.max(tol, 2 * mid), w = new Float64Array(all.d.length), { p } = s;
  for (let i = 0; i < w.length; i++) { const u = all.d[i]! / scale; w[i] = all.face[i] ? 1 / (1 + u * u) : 0; } // (the root of a weight that falls off as the fourth power)
  const got = settle((k) => {
    const Ms = movesOf(k), e = new Float64Array(w.length); // (a new one each time: `settle` holds the last to compare)
    for (let j = 0; j < Ms.length; j++) {
      const M = Ms[j]!;
      for (let i = 0; i < n; i++) {
        const o = j * n + i, x = p[3 * i]!, y = p[3 * i + 1]!, z = p[3 * i + 2]!;
        e[o] = w[o]! * ((M[0]! * x + M[1]! * y + M[2]! * z + M[3]! - all.q[3 * o]!) * all.g[3 * o]! + (M[4]! * x + M[5]! * y + M[6]! * z + M[7]! - all.q[3 * o + 1]!) * all.g[3 * o + 1]! + (M[8]! * x + M[9]! * y + M[10]! * z + M[11]! - all.q[3 * o + 2]!) * all.g[3 * o + 2]!);
      }
    }
    return e;
  }, zero, { rounds: 3 }).k;
  return { k: got.map((x) => 1.3 * x), on, mid }; // (a little further than asked: each round finds only part of the way, since the places the points land move with them)
}
/** The spread of distances that should be nothing, by their middle (a few far ones count for nothing). */
function spreadOf(d: Float64Array): number { return 1.4826 * median(d); }

// ---------- turned about an axis ----------
/** The axes all the normals' lines meet (Pottmann and Randrup, as `fitAxis` in kit.ts, here with weights): the best, and the two next best. */
function complex(s: Pick, c: V3, scale: number, w: Float64Array | null): { o: V3; a: V3; b: V3 }[] {
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], { p, l, n } = s;
  for (let i = 0; i < n; i++) {
    const k = w ? w[i]! : 1;
    if (!(k > 0)) continue;
    const x = (p[3 * i]! - c[0]) / scale, y = (p[3 * i + 1]! - c[1]) / scale, z = (p[3 * i + 2]! - c[2]) / scale, d = [l[3 * i]!, l[3 * i + 1]!, l[3 * i + 2]!], mo = [y * d[2]! - z * d[1]!, z * d[0]! - x * d[2]!, x * d[1]! - y * d[0]!];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { A[a]![b]! += k * mo[a]! * mo[b]!; B[a]![b]! += k * mo[a]! * d[b]!; C[a]![b]! += k * d[a]! * d[b]!; }
  }
  const ec = eigen3(C), top = ec[2]!.val;
  if (!(top > 0)) return [];
  const inv = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; // (C has no inverse when the normals all lie in a plane, as a cylinder's do)
  for (const e of ec) if (e.val > 1e-6 * top) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) inv[a]![b]! += (e.vec[a]! * e.vec[b]!) / e.val;
  const times = (x: number[][], y: number[][]): number[][] => x.map((row) => [0, 1, 2].map((k) => row[0]! * y[0]![k]! + row[1]! * y[1]![k]! + row[2]! * y[2]![k]!));
  const Bt = [0, 1, 2].map((a) => [0, 1, 2].map((b) => B[b]![a]!)), CB = times(inv, Bt), BCB = times(B, CB);
  return eigen3(A.map((row, i) => row.map((v, j) => v - (BCB[i]![j]! + BCB[j]![i]!) / 2))).map((e) => {
    const a = e.vec, b = [0, 1, 2].map((k) => -(CB[k]![0]! * a[0] + CB[k]![1]! * a[1] + CB[k]![2]! * a[2])) as V3, q = cross(a, b);
    return { o: [c[0] + q[0] * scale, c[1] + q[1] * scale, c[2] + q[2] * scale] as V3, a, b };
  });
}
/** The share of the points that land on the mesh when turned about the axis by each of the turns, and the spread of how far they land. */
function turnedShare(r: Ready, s: Pick, o: V3, a: V3, tol: number, turns: number[]): { share: number; spread: number } {
  const all = met(s.n * turns.length);
  let on = 0;
  turns.forEach((t, j) => { on += meet(r, s, spin(o, a, t), tol, all, j * s.n); });
  return { share: all.d.length ? on / all.d.length : 0, spread: spreadOf(all.d) };
}

/** Is the part turned (a surface of revolution)? The axis, how closely the surface is turned about it, and how much of it is.
 * First guesses: the line all the normals' lines meet, found with weights that drop what does not fit, from several starts (and the main directions through the middle, for when the normals are poor).
 * The best two are then set by the mesh itself: turned about the right axis by any angle, a turned surface lands on itself, so the axis is moved until the turned points lie on the mesh.
 * (That is the spread of the radius at equal height made least, and needs no outline.)
 * `frame`: z along the axis, the origin the point of the axis nearest the middle of the surface. `spread`: how far, mm, the surface stands off the best turned surface (robust root mean square;
 * 0.7 of the mesh's noise on a truly turned part with noise 0.1 on 1 mm triangles, 0.5 with 0.3, 0.3 with 0.6: points inside a triangle move less than its corners). `share`: the share of the area that lands within tolerance on a surface facing the
 * same way when turned by three odd angles: a handle, a hole across or a flat lowers it. Null below `opts.share` (0.8).
 * A ball has no one axis: any line through its middle comes back. A square plate reaches a share of 0.75 to 0.85 (its two big faces are turned about its middle), the thinner the more: where `pullAxis` gives a higher share, the part is pulled. */
export function turnAxis(m: Prepared, opts: GlobalOpts = {}): { frame: Frame; spread: number; share: number } | null {
  const r = ready(m), c = r.c, tol = opts.within ?? r.tol, s = pick(m, r, 3000), n = s.n;
  if (n < 50) return null;
  let scale = 0;
  for (let i = 0; i < n; i++) scale += (s.p[3 * i]! - c[0]) ** 2 + (s.p[3 * i + 1]! - c[1]) ** 2 + (s.p[3 * i + 2]! - c[2]) ** 2;
  scale = Math.sqrt(scale / n) || 1;
  const starts: { o: V3; a: V3 }[] = [], e = new Float64Array(n), w = new Float64Array(n), abs = new Float64Array(n);
  for (const first of complex(s, c, scale, null)) {
    let now = first;
    for (let round = 0; round < 6; round++) {
      for (let i = 0; i < n; i++) {
        const x = (s.p[3 * i]! - c[0]) / scale, y = (s.p[3 * i + 1]! - c[1]) / scale, z = (s.p[3 * i + 2]! - c[2]) / scale, lx = s.l[3 * i]!, ly = s.l[3 * i + 1]!, lz = s.l[3 * i + 2]!;
        e[i] = now.a[0] * (y * lz - z * ly) + now.a[1] * (z * lx - x * lz) + now.a[2] * (x * ly - y * lx) + now.b[0] * lx + now.b[1] * ly + now.b[2] * lz;
        abs[i] = Math.abs(e[i]!);
      }
      const spread = 2 * 1.4826 * median(abs) + 1e-9;
      for (let i = 0; i < n; i++) { const u = e[i]! / spread, k = 1 / (1 + u * u); w[i] = k * k; }
      const next = complex(s, c, scale, w)[0];
      if (!next) break;
      now = next;
    }
    starts.push({ o: now.o, a: unit(now.a) });
  }
  const own = mainFrame(m);
  for (const a of [own.z, own.x, own.y]) starts.push({ o: c, a });
  const few = pick(m, r, 500), scored = starts.map((k) => ({ ...k, share: turnedShare(r, few, k.o, k.a, Math.max(2 * tol, 0.02 * m.size), [TURNS[0]!]).share })).sort((a, b) => b.share - a.share);
  const tries = scored.filter((k, i) => i < 2 && k.share > 0.5 * scored[0]!.share), some = pick(m, r, 1000), full = pick(m, r, opts.samples ?? 4000);
  let best: { o: V3; a: V3; share: number; spread: number } | null = null;
  if (!scored.length || scored[0]!.share < 0.3) return null; // (nothing like turned, even looked at loosely: the work below is spared)
  for (const start of tries) {
    let o = start.o, a = start.a, lost = false, least = Infinity, idle = 0;
    if (best && best.share > 0.9) break; // (the first start did it)
    for (let round = 0; round < 16 && !lost; round++) {
      const u = square(a), v = cross(a, u), o0 = o, a0 = a;
      const { k, on, mid } = nudge(r, some, (q) => { const a1 = unit([a0[0] + q[0]! * u[0] + q[1]! * v[0], a0[1] + q[0]! * u[1] + q[1]! * v[1], a0[2] + q[0]! * u[2] + q[1]! * v[2]]), o1: V3 = [o0[0] + q[2]! * u[0] + q[3]! * v[0], o0[1] + q[2]! * u[1] + q[3]! * v[1], o0[2] + q[2]! * u[2] + q[3]! * v[2]]; return [spin(o1, a1, TURNS[0]!), spin(o1, a1, TURNS[2]!)]; }, 4, tol);
      a = unit(add(a0, add(mul(u, k[0]!), mul(v, k[1]!)))); o = add(o0, add(mul(u, k[2]!), mul(v, k[3]!)));
      if (round >= 3 && on < 0.45) lost = true; // (this will not become a turned part)
      idle = mid < 0.98 * least ? 0 : idle + 1; least = Math.min(least, mid);
      if ((Math.hypot(k[0]!, k[1]!) < 1e-4 && Math.hypot(k[2]!, k[3]!) < 0.03 * tol) || idle >= 3) break; // (there, or no nearer for three rounds)
    }
    if (lost) continue;
    const got = turnedShare(r, full, o, a, tol, TURNS);
    if (!best || got.share > best.share + 0.01 || (got.share > best.share - 0.01 && got.spread < best.spread)) best = { o, a, ...got };
  }
  if (!best || best.share < (opts.share ?? 0.8)) return null;
  const z = facing(full, c, best.a), o = add(best.o, mul(best.a, dot(sub(c, best.o), best.a))), x = square(z);
  return { frame: { o, x, y: cross(z, x), z }, spread: best.spread / Math.SQRT2, share: best.share };
}

// ---------- pulled along a direction ----------
/** The values the numbers heap up about, rising: the tops of their count smoothed over `width` (a bell curve), two tops being two heaps when the count between them falls below half the lower top.
 * A heap of fewer than `least` numbers is none. Each heap's value is the mean of its numbers within 1.5 widths of the top. */
function heaps(values: number[], width: number, least: number): number[] {
  if (!values.length) return [];
  const v = Float64Array.from(values).sort(), lo = v[0]!, step = width / 3, bins = Math.min(200000, Math.ceil((v[v.length - 1]! - lo) / step) + 1), raw = new Float64Array(bins), soft = new Float64Array(bins), bell: number[] = [];
  for (let i = 0; i < v.length; i++) raw[Math.min(bins - 1, Math.floor((v[i]! - lo) / step))]!++;
  for (let k = -9; k <= 9; k++) bell.push(Math.exp(-(k * k) / 18));
  for (let i = 0; i < bins; i++) if (raw[i]) for (let k = -9; k <= 9; k++) if (i + k >= 0 && i + k < bins) soft[i + k]! += raw[i]! * bell[k + 9]!;
  // tops, and between two tops the lowest place: the two are one heap when that is not low enough
  const tops: number[] = [];
  for (let i = 0; i < bins; i++) {
    if (!(soft[i]! > (i ? soft[i - 1]! : 0) && soft[i]! >= (i + 1 < bins ? soft[i + 1]! : 0))) continue;
    const last = tops[tops.length - 1];
    if (last === undefined) { tops.push(i); continue; }
    let dip = Infinity;
    for (let j = last; j <= i; j++) dip = Math.min(dip, soft[j]!);
    if (dip < 0.5 * Math.min(soft[last]!, soft[i]!)) tops.push(i); else if (soft[i]! > soft[last]!) tops[tops.length - 1] = i;
  }
  const out: number[] = [];
  let from = 0;
  for (const top of tops) {
    const at = lo + (top + 0.5) * step;
    let sum = 0, count = 0;
    while (from < v.length && v[from]! < at - 1.5 * width) from++;
    for (let i = from; i < v.length && v[i]! <= at + 1.5 * width; i++) { sum += v[i]!; count++; }
    if (count >= least) out.push(sum / count);
  }
  return out;
}

/** Is the part pulled (extruded) along a direction, perhaps in steps? The direction d that nearly all the area is a wall to (its normal square to d) or a flat cap or step of (its normal along d).
 * Starts: the crowds of the normals and their three main directions; each is set by least squares over the walls and caps it has. `share`: the share of the area whose smoothed normal is square to d
 * or along it within the tolerance the noise leaves (6 degrees on a clean mesh, 13 at noise 0.3 on 1 mm triangles: twice what a smooth face's normals stray, since the smoothing rounds the edges).
 * `levels`: the heights along z, from the frame's origin (the middle of the surface), of the flat faces square to d, rising. Null below `opts.share` (0.7).
 * Where several directions do as well (a box: all three; as well: within 0.05, or within what the best one lacks to 1), the one with the fewest levels wins, then the one with the most cap
 * (a plate is pulled through its thickness).
 * `frame`: z along d, x the way the walls mostly face. */
export function pullAxis(m: Prepared, opts: GlobalOpts = {}): { frame: Frame; share: number; levels: number[] } | null {
  const r = ready(m), c = r.c, s = pick(m, r, opts.samples ?? 6000), n = s.n, l = s.l, tol = opts.within ?? r.tol;
  if (n < 50) return null;
  const starts = [...modes(l, n, r.lean, 6).map((k) => k.a), ...eigen3(moment(l, n)).map((k) => k.vec)], wide = Math.sin(Math.min(0.7, 4 * r.lean)), kw = Math.sin(2 * r.lean), kc = Math.cos(2 * r.lean), kcap = Math.cos(Math.min(0.5, 3 * r.lean));
  const found: { d: V3; share: number; cap: number; levels: number[] }[] = [];
  for (const start of starts) {
    let d = start;
    for (let round = 0; round < 4; round++) {
      // walls pull d square to their normals, caps pull it along theirs: the least main direction of walls minus caps
      const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (let i = 0; i < n; i++) {
        const x = l[3 * i]!, y = l[3 * i + 1]!, z = l[3 * i + 2]!, k = Math.abs(d[0] * x + d[1] * y + d[2] * z), g = k < wide ? 1 : k * k > 1 - wide * wide ? -1 : 0;
        if (!g) continue;
        M[0]![0]! += g * x * x; M[0]![1]! += g * x * y; M[0]![2]! += g * x * z; M[1]![1]! += g * y * y; M[1]![2]! += g * y * z; M[2]![2]! += g * z * z;
      }
      M[1]![0] = M[0]![1]!; M[2]![0] = M[0]![2]!; M[2]![1] = M[1]![2]!;
      d = eigen3(M)[0]!.vec;
    }
    if (found.some((f) => Math.abs(dot(f.d, d)) > 0.9995)) continue;
    let on = 0, cap = 0;
    const heights: number[] = [];
    for (let i = 0; i < n; i++) {
      const k = Math.abs(d[0] * l[3 * i]! + d[1] * l[3 * i + 1]! + d[2] * l[3 * i + 2]!);
      if (k <= kw) on++; else if (k >= kc) { on++; cap++; }
      if (k >= kcap) heights.push((s.p[3 * i]! - c[0]) * d[0] + (s.p[3 * i + 1]! - c[1]) * d[1] + (s.p[3 * i + 2]! - c[2]) * d[2]);
    }
    found.push({ d, share: on / n, cap: cap / n, levels: heaps(heights, Math.max(0.4 * tol, 0.001 * m.size), Math.max(6, 0.004 * n)) });
  }
  found.sort((a, b) => b.share - a.share);
  const top = found[0];
  if (!top || top.share < (opts.share ?? 0.7)) return null;
  const best = found.filter((f) => f.share >= top.share - Math.max(0.05, 1 - top.share)).sort((a, b) => a.levels.length - b.levels.length || b.cap - a.cap)[0]!;
  const z = facing(s, c, best.d), flipped = dot(z, best.d) < 0, x = facing(s, c, across(s, c, z));
  return { frame: { o: [c[0], c[1], c[2]], x, y: cross(z, x), z }, share: best.share, levels: flipped ? best.levels.map((h) => -h).reverse() : best.levels };
}

// ---------- the same on both sides of a plane ----------
/** The planes the part is the same on both sides of, the best first, three at most. A mirror plane passes through the middle of the surface, so a guess is a direction: the main directions of where
 * the surface lies, the part's own frame, and the directions many pairs of like points agree on (two points as far from the middle, facing as mirror images would, vote for the line between them).
 * Each guess is tried by mirroring points of the surface and asking where they land; the better ones are then set by moving the plane until the mirrored points lie on the mesh, and tried again
 * with more points. `share`: the share of the points that land within tolerance on a surface facing the same way; `spread`: how far they land, mm (robust root mean square; the noise or somewhat less).
 * Given: those with a share of `opts.share` (0.85) or more, of which no more than 2 in 100 points land further than twice the tolerance (so a mug is mirrored only in the plane through its handle),
 * and whose spread is no more than the noise leaves (0.42 of the tolerance; a lumpy part that is only nearly the same about a plane is not mirrored). `o` is the point of the plane nearest the middle, `n` its normal (largest part positive).
 * A turned part has no end of such planes: three of them come back, which three is chance. */
export function mirrors(m: Prepared, opts: GlobalOpts = {}): { o: V3; n: V3; spread: number; share: number }[] {
  const r = ready(m), c = r.c, tol = opts.within ?? r.tol, s = pick(m, r, 700), n = s.n;
  if (n < 50) return [];
  const q = new Float64Array(3 * n), far = new Float64Array(n);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) q[3 * i + k] = s.p[3 * i + k]! - c[k]!; far[i] = Math.hypot(q[3 * i]!, q[3 * i + 1]!, q[3 * i + 2]!); }
  const own = mainFrame(m), guesses: V3[] = [...eigen3(moment(q, n)).map((e) => e.vec), own.x, own.y, own.z];
  // votes of pairs
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => far[a]! - far[b]!), votes: number[] = [], near = Math.max(2 * tol, 0.004 * m.size), apart = 0.05 * m.size;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const i = order[a]!, j = order[b]!;
    if (far[j]! - far[i]! > near) break;
    const ux = q[3 * i]! - q[3 * j]!, uy = q[3 * i + 1]! - q[3 * j + 1]!, uz = q[3 * i + 2]! - q[3 * j + 2]!, d = Math.hypot(ux, uy, uz);
    if (d < apart) continue;
    const x = ux / d, y = uy / d, z = uz / d, k = 2 * (s.l[3 * i]! * x + s.l[3 * i + 1]! * y + s.l[3 * i + 2]! * z);
    if ((s.l[3 * i]! - k * x) * s.l[3 * j]! + (s.l[3 * i + 1]! - k * y) * s.l[3 * j + 1]! + (s.l[3 * i + 2]! - k * z) * s.l[3 * j + 2]! > 0.85) votes.push(x, y, z);
  }
  const ballots = votes.length > 3 * 12000 ? Float64Array.from({ length: 3 * 12000 }, (_, i) => votes[3 * Math.floor((Math.floor(i / 3) * (votes.length / 3)) / 12000) + (i % 3)]!) : Float64Array.from(votes);
  for (const k of modes(ballots, ballots.length / 3, 6 * RAD, 6)) guesses.push(k.a);
  // a first look with few points, the best set right and looked at again
  const few = pick(m, r, 300), some = pick(m, r, 600), full = pick(m, r, opts.samples ?? 3000), scratch = met(full.n);
  const tried = guesses.map((g) => ({ g, share: meet(r, few, flip(g, dot(g, c)), Math.max(2 * tol, 0.02 * m.size), scratch) / few.n })).sort((a, b) => b.share - a.share).filter((k, i) => i < 6 && k.share >= 0.3);
  const out: { o: V3; n: V3; spread: number; share: number; k: number }[] = [], found: { n: V3; k: number }[] = [];
  for (const start of tried) {
    let g = start.g, k = dot(g, c), lost = false, least = Infinity, idle = 0;
    if (out.length >= 3) break; // (three are all that is given)
    const known = (): boolean => found.some((f) => Math.abs(dot(f.n, g)) > 0.9998 && Math.abs(Math.abs(f.k) - Math.abs(k)) < 0.5 * tol && Math.abs(dot(f.n, g) * f.k - k) < 0.5 * tol); // (already found from another start)
    for (let round = 0; round < 24 && !lost; round++) {
      if (known()) lost = true;
      const u = square(g), v = cross(g, u), g0 = g, k0 = k;
      const { k: step, on, mid } = lost ? { k: [0, 0, 0], on: 0, mid: 0 } : nudge(r, some, (w) => [flip(unit([g0[0] + w[0]! * u[0] + w[1]! * v[0], g0[1] + w[0]! * u[1] + w[1]! * v[1], g0[2] + w[0]! * u[2] + w[1]! * v[2]]), k0 + w[2]!)], 3, tol);
      g = unit(add(g0, add(mul(u, step[0]!), mul(v, step[1]!)))); k = k0 + step[2]!;
      if (round >= 4 && on < 0.5) lost = true; // (this will not become a mirror)
      idle = mid < 0.98 * least ? 0 : idle + 1; least = Math.min(least, mid);
      if ((Math.hypot(step[0]!, step[1]!) < 1e-4 && Math.abs(step[2]!) < 0.03 * tol) || idle >= 3) break;
    }
    if (lost) continue;
    const on = meet(r, full, flip(g, k), tol, scratch), nn = steady(g), kk = dot(nn, g) * k;
    const made = { o: add(c, mul(nn, kk - dot(nn, c))), n: nn, spread: spreadOf(scratch.d.subarray(0, full.n)), share: on / full.n, k: kk };
    let clear = 0;
    for (let i = 0; i < full.n; i++) if (scratch.d[i]! > 2 * tol) clear++;
    found.push(made);
    // a handle on one side only is little area, but it lands nowhere: not a mirror. Nor is a plane a lumpy part is nearly the same about: the points then land further than the noise alone leaves
    if (made.share < (opts.share ?? 0.85) || clear > 0.02 * full.n || made.spread > 0.42 * tol) continue;
    const twin = out.findIndex((f) => Math.abs(dot(f.n, nn)) > Math.cos(3 * RAD) && Math.abs(dot(f.n, sub(made.o, f.o))) < 2 * tol);
    if (twin < 0) out.push(made); else if (made.share > out[twin]!.share) out[twin] = made;
  }
  return out.sort((a, b) => Math.round(50 * b.share) - Math.round(50 * a.share) || a.spread - b.spread).slice(0, 3).map(({ o, n: nn, spread, share }) => ({ o, n: nn, spread, share }));
}

// ---------- repeats round an axis ----------
/** How many times the part comes back onto itself in one turn about the axis (its z through its origin): the largest count from 2 to 36 that holds (a ring of six holes: 6), else 1.
 * Only what is not turned can tell: the points that land clear of the mesh for two of three odd turns (holes, teeth, corners). Those are turned by k / n of a turn, for two k that share
 * no factor with n (if one such turn brings the part back, so does 1 / n), and n holds when 80 in 100 of them land within the tolerance on a surface that faces their way.
 * A count whose turns differ from the true one's by less than the tolerance at the features cannot be told from it (teeth of 4 mm with noise 0.6).
 * A part that is turned all through (nothing tells, and 90 in 100 of it lands for odd turns) gives 36: ask `turnAxis` first. */
export function turnsOf(m: Prepared, axis: Frame): number {
  const r = ready(m), s = pick(m, r, 4000), n = s.n;
  if (n < 50) return 1;
  const out = met(n), miss = new Uint8Array(n), spins = TURNS.map((t) => spin(axis.o, axis.z, t));
  // first wide (1.6 times the tolerance, two of three turns): the noise cannot tell then. If nothing tells, at the tolerance itself and all three turns: then enough must tell to drown the noise
  let tol = 0, all: number[] = [];
  for (const [wide, need, least] of [[1.6, 2, 0.015], [1, 3, 0.03]] as const) {
    tol = wide * r.tol; all = []; miss.fill(0);
    for (const M of spins) { meet(r, s, M, tol, out); for (let i = 0; i < n; i++) if (out.d[i]! > tol) miss[i]!++; }
    for (let i = 0; i < n; i++) if (miss[i]! >= need) all.push(i);
    if (all.length >= Math.max(12, least * n)) break;
    all = [];
  }
  let holds: (M: Float64Array) => boolean;
  if (all.length) {
    const stride = Math.max(1, Math.floor(all.length / 400)), tell = Int32Array.from(all.filter((_, i) => i % stride === 0)), quick = tell.filter((_, i) => i % 5 === 0), fine = r.tol;
    // (a first look at a fifth of them spares most of the work)
    holds = (M) => (quick.length < 12 || meet(r, s, M, fine, out, 0, quick) >= 0.55 * quick.length) && meet(r, s, M, fine, out, 0, tell) >= 0.8 * tell.length;
  } else {
    // nothing tells clearly (all turned, or teeth not much larger than the noise): then the whole surface is asked. Turned as the part repeats nearly all of it lands (97 in 100 on a rough mesh),
    // turned otherwise no more than for an odd turn: the bar lies half way
    const some = pick(m, r, 1500), few = pick(m, r, 300);
    let odd = 0;
    for (const M of spins) odd += meet(r, some, M, r.tol, out) / (3 * some.n);
    if (odd >= 0.9) return 36;
    const bar = (odd + 0.97) / 2;
    holds = (M) => meet(r, few, M, r.tol, out) >= (bar - 0.05) * few.n && meet(r, some, M, r.tol, out) >= bar * some.n;
  }
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  for (let count = 36; count >= 2; count--) {
    // the two turns nearest 0.38 and 0.21 of a whole one that share no factor with the count
    const ks: number[] = [];
    for (const want of [0.38, 0.21]) {
      let best = 1;
      for (let k = 1; k < count; k++) if (gcd(k, count) === 1 && Math.abs(k / count - want) < Math.abs(best / count - want)) best = k;
      if (!ks.includes(best)) ks.push(best);
    }
    if (ks.every((k) => holds(spin(axis.o, axis.z, (TAU * k) / count)))) return count;
  }
  return 1;
}
