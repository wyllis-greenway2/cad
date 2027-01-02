// Mesh to CAD (`dec_mesh_to_cad`): a fitted recipe made perfect. What the fitters hand over is close to regular but not exactly so (a side 0.4 degrees off level, two holes 0.06 mm apart in size,
// a fillet that misses its line by a hair); here each such thing is made exact when that moves the surface no further than the person allows, and every one is told as a `Snap` they can turn off.
//
// How it holds together. An outline is not kept as corners but as what a drawing is made of: each straight side is a line (a direction and a distance from the origin), each arc a circle (centre,
// radius), and the corners are where neighbours cross. Every number of the drawing (a line's distance, a centre's x, a radius, a level) is a variable, and a snap is a tie between variables
// (these two are equal, this one is minus that one, this one is 12) or a flag (this side is level, this arc touches its neighbour). Ties are never undone by a later snap: a tie that
// contradicts an earlier one is refused, so rounding a radius after making a fillet touch keeps it touching. After every snap the outline is drawn again from the variables (it closes by
// construction) and laid against the outline as it came: a snap that takes the surface further than `within` from where it was is not made (and told as "far" when it was near).
// The order is from what concerns the whole part to what concerns one number: frame, directions, touching, mirror, datum, equal things, patterns, round numbers.
// Last, the drift guard: the perfected part is laid against the MESH, and snaps are turned off, the largest first, until it stands no worse than allowed.
import type { Recipe, Loop, Side, Outline, Region, Frame, Knobs, Snap, SnapKind, V2, V3, Cut } from "./types.ts";
import { isRing } from "./types.ts";
import type { Prepared } from "./prepare.ts";
import { prepared, fitOf, samples } from "./prepare.ts";
import { edgeOf } from "./knobs.ts";
import { tessellate, outlinePoints, faultOf } from "./tessellate.ts";
import { arcOf, distToOutline, flatten } from "./outline.ts";
import { add, sub, mul, dot, cross, unit, fromFrame, toFrame, fitCircle2, fitLine2, solve } from "./kit.ts";

const TAU = 2 * Math.PI, RAD = Math.PI / 180;
/** An angle brought to within half a `period` of nought. */
const wrap = (a: number, period: number): number => a - period * Math.round(a / period);
const near6 = (x: number): number => Math.round(x * 1e6) / 1e6;

// ---------- numbers tied to one another ----------
/** The numbers of a drawing. `v` as measured, `w` how much stands behind each (the length of its side). Tied numbers form a class (`up` leads to its head, `sg` says whether a number is its
 * head's or minus it); a class takes the weighted mean of its members, or `fix` when it was given a value (NaN: none). */
interface Vars { v: number[]; w: number[]; up: number[]; sg: number[]; fix: number[] }
function newVar(V: Vars, value: number, weight: number): number { V.v.push(value); V.w.push(Math.max(weight, 1e-9)); V.up.push(V.v.length - 1); V.sg.push(1); V.fix.push(NaN); return V.v.length - 1; }
function rootOf(V: Vars, i: number): [number, number] { let s = 1; while (V.up[i] !== i) { s *= V.sg[i]!; i = V.up[i]!; } return [i, s]; }
/** Number i made s times number j (s: 1 or -1). False when that cannot be (both already have values that differ). */
function link(V: Vars, i: number, j: number, s: number): boolean {
  const [a, sa] = rootOf(V, i), [b, sb] = rootOf(V, j), t = sa * s * sb; // (head a = t · head b)
  if (a === b) return t === 1 || fixVar(V, a, 0); // (a number that is minus itself is nought)
  const fa = V.fix[a]!, fb = V.fix[b]!;
  if (fa === fa && fb === fb && Math.abs(fa - t * fb) > 1e-9) return false;
  V.up[b] = a; V.sg[b] = t;
  if (fa !== fa && fb === fb) V.fix[a] = t * fb;
  return true;
}
function fixVar(V: Vars, i: number, value: number): boolean {
  const [a, s] = rootOf(V, i), f = V.fix[a]!;
  if (f === f) return Math.abs(f - s * value) <= 1e-9;
  V.fix[a] = s * value;
  return true;
}
function valuesOf(V: Vars): Float64Array {
  const n = V.v.length, root = new Int32Array(n), sign = new Float64Array(n), sum = new Float64Array(n), wt = new Float64Array(n), out = new Float64Array(n);
  for (let i = 0; i < n; i++) { const [r, s] = rootOf(V, i); root[i] = r; sign[i] = s; sum[r]! += V.w[i]! * s * V.v[i]!; wt[r]! += V.w[i]!; }
  for (let i = 0; i < n; i++) { const r = root[i]!, f = V.fix[r]!; out[i] = sign[i]! * (f === f ? f : sum[r]! / wt[r]!); }
  return out;
}

// ---------- a drawing as lines and circles ----------
/** One side. `t`: 0 a line (`a` the way it runs, `held` once that was made exact, `d` the variable of its distance: left normal · point), 1 an arc or a full circle (`x`, `y`, `r` variables,
 * `turn` 1 counterclockwise, `sweep` the angle it turned through as it came; `t0`, `t1`: whether it is held touching the side before / after: for a line the side of it the centre lies on,
 * for an arc 1 when they touch from outside, -1 from inside; 0 not held), 2 a free curve through `pts`. `w`: its length. */
interface Prim { t: 0 | 1 | 2; a: number; held: boolean; d: number; x: number; y: number; r: number; turn: number; sweep: number; t0: number; t1: number; pts: V2[]; w: number }
/** An outline. `c0`: its corners as they came (corner k is where side k starts): they say which of two crossings is meant, and hold the ends of free curves. */
interface SLoop { key: string; slab: number; /** every slab the outline stands in (the same outline in two slabs is one outline) */ slabs: number[]; hole: boolean; ring: boolean; p: Prim[]; c0: V2[]; raw: Outline }
/** Full circles made one pattern: `kind` 0 round a centre (`x`, `y`; `R` the radius of the circle they sit on, `a` the angle of the first), 1 along a line (`x`, `y` its middle, `R` the pitch, `ang` its direction). */
interface Pattern { kind: 0 | 1; x: number; y: number; R: number; a: number; ang: number; n: number; members: number[] }
interface Pairing { lp: number[]; cs: number[] }
/** `mode` 0: drawn in x y and pulled along z (a prism's slabs, a cut); 1: a profile [distance from the axis, height] turned about z. `z`: the variables of the levels, two to a slab.
 * `mir`: the mirrors found (across x = 0, across y = 0); `datum`: whether nought means something along x, along y (an edge or a centre), so that distances from it are sizes. */
interface State { mode: 0 | 1; slack: number; V: Vars; L: SLoop[]; z: number[]; pats: Pattern[]; f: Frame; mir: [Pairing | null, Pairing | null]; datum: [boolean, boolean] }
/** The drawing drawn: for each outline the thing itself, its corners, each side's numbers (a line: normal x, y, distance; an arc: centre x, y, radius, turn), and points along it to measure from. */
/** `sk`: the side each point of `sam` lies on; `f`: six numbers a side for quick distances (0, ax, ay, bx, by, 0 a straight one; 1, cx, cy, r, the angle it starts at, the angle it turns through;
 * 2 and five noughts a free curve), empty for a full circle. `curved`: the outline has a free curve in it. */
interface GLoop { out: Outline; pts: V2[]; e: number[][]; sam: V2[]; sk: number[]; f: number[]; curved: boolean }
interface Geo { ok: boolean; L: GLoop[]; z: number[] }
/** `levels`: whether the heights are the part's own (a cut's are not: it reaches past the part). `span`: for a cut, the heights between which it meets the part; `home`: the frame its place is read in. */
interface Src { mode: 0 | 1; frame: Frame; loops: { o: Outline; key: string; slab: number; hole: boolean; slabs?: number[] }[]; z: number[]; levels: boolean; span?: [number, number]; home?: Frame }

const blank = (t: 0 | 1 | 2): Prim => ({ t, a: 0, held: false, d: -1, x: -1, y: -1, r: -1, turn: 1, sweep: TAU, t0: 0, t1: 0, pts: [], w: 0 });
const copyFrame = (f: Frame): Frame => ({ o: [f.o[0], f.o[1], f.o[2]], x: [f.x[0], f.x[1], f.x[2]], y: [f.y[0], f.y[1], f.y[2]], z: [f.z[0], f.z[1], f.z[2]] });

function build(src: Src, slack: number): State {
  const V: Vars = { v: [], w: [], up: [], sg: [], fix: [] }, L: SLoop[] = [];
  for (const { o, key, slab, hole, slabs = [slab] } of src.loops) {
    if (isRing(o)) { const q = blank(1); q.w = TAU * o.r; q.x = newVar(V, o.c[0], q.w); q.y = newVar(V, o.c[1], q.w); q.r = newVar(V, o.r, q.w); L.push({ key, slab, slabs, hole, ring: true, p: [q], c0: [], raw: o }); continue; }
    const p: Prim[] = [], c0: V2[] = [];
    let from = o.start;
    for (const s of o.sides) {
      const len = Math.hypot(s.to[0] - from[0], s.to[1] - from[1]);
      if (s.kind === "curve" && s.through.length) {
        const q = blank(2); q.pts = s.through.map((t): V2 => [t[0], t[1]]);
        let at = from; for (const t of [...s.through, s.to]) { q.w += Math.hypot(t[0] - at[0], t[1] - at[1]); at = t; }
        p.push(q); c0.push([from[0], from[1]]);
      } else if (len < 1e-9) continue; // (a side of no length says nothing)
      else if (s.kind === "arc" && Math.abs(s.bulge) > 1e-9) {
        const c = arcOf(from, s.to, s.bulge), q = blank(1);
        q.turn = c.sweep < 0 ? -1 : 1; q.sweep = Math.abs(c.sweep); q.w = c.r * q.sweep; q.x = newVar(V, c.c[0], q.w); q.y = newVar(V, c.c[1], q.w); q.r = newVar(V, c.r, q.w);
        p.push(q); c0.push([from[0], from[1]]);
      } else {
        const q = blank(0); q.a = Math.atan2(s.to[1] - from[1], s.to[0] - from[0]); q.w = len; q.d = newVar(V, -Math.sin(q.a) * from[0] + Math.cos(q.a) * from[1], len);
        p.push(q); c0.push([from[0], from[1]]);
      }
      from = s.to;
    }
    L.push({ key, slab, slabs, hole, ring: false, p, c0, raw: o });
  }
  return { mode: src.mode, slack, V, L, z: src.z.map((z) => newVar(V, z, 1)), pats: [], f: copyFrame(src.frame), mir: [null, null], datum: [false, false] };
}
const clone = (s: State): State => ({
  mode: s.mode, slack: s.slack, V: { v: [...s.V.v], w: [...s.V.w], up: [...s.V.up], sg: [...s.V.sg], fix: [...s.V.fix] },
  L: s.L.map((l) => ({ ...l, p: l.p.map((p) => ({ ...p, pts: p.pts.map((q): V2 => [q[0], q[1]]) })), c0: l.c0.map((q): V2 => [q[0], q[1]]) })),
  z: s.z, pats: s.pats.map((q) => ({ ...q })), f: copyFrame(s.f), mir: [s.mir[0], s.mir[1]], datum: [s.datum[0], s.datum[1]],
});

/** Where two sides meet, the crossing nearest `q` (where they met as they came). `touch`: they are held touching, so they meet in one point. Null when they do not meet (and miss by more than `slack`). */
function meet(A: Prim, ea: number[], B: Prim, eb: number[], q: V2, touch: number, slack: number): V2 | null {
  if (A.t === 2 && B.t === 2) return [q[0], q[1]];
  if (A.t === 2 || B.t === 2) { // the end of a free curve, laid onto the line or circle it runs into
    const P = A.t === 2 ? B : A, e = A.t === 2 ? eb : ea;
    if (P.t === 0) { const s = e[0]! * q[0] + e[1]! * q[1] - e[2]!; return [q[0] - s * e[0]!, q[1] - s * e[1]!]; }
    const dx = q[0] - e[0]!, dy = q[1] - e[1]!, l = Math.hypot(dx, dy) || 1;
    return [e[0]! + (dx / l) * e[2]!, e[1]! + (dy / l) * e[2]!];
  }
  if (A.t === 0 && B.t === 0) {
    const det = ea[0]! * eb[1]! - ea[1]! * eb[0]!;
    if (Math.abs(det) < 1e-9) { const s = ea[0]! * q[0] + ea[1]! * q[1] - ea[2]!; return [q[0] - s * ea[0]!, q[1] - s * ea[1]!]; } // (one line goes on as the next: the corner stays where it was along it)
    return [(ea[2]! * eb[1]! - eb[2]! * ea[1]!) / det, (ea[0]! * eb[2]! - eb[0]! * ea[2]!) / det];
  }
  if (A.t === 0 || B.t === 0) {
    const l = A.t === 0 ? ea : eb, c = A.t === 0 ? eb : ea, s = l[0]! * c[0]! + l[1]! * c[1]! - l[2]!, fx = c[0]! - s * l[0]!, fy = c[1]! - s * l[1]!, h2 = c[2]! * c[2]! - s * s;
    if (touch || h2 <= 0) return touch || Math.abs(s) - c[2]! <= slack + 1e-6 ? [fx, fy] : null; // (a line that just misses its arc, by less than `slack`, meets it where it comes nearest: the outline stays closed)
    const h = Math.sqrt(h2), tx = -l[1]!, ty = l[0]!, ax = fx + h * tx, ay = fy + h * ty, bx = fx - h * tx, by = fy - h * ty;
    return Math.hypot(ax - q[0], ay - q[1]) <= Math.hypot(bx - q[0], by - q[1]) ? [ax, ay] : [bx, by];
  }
  const dx = eb[0]! - ea[0]!, dy = eb[1]! - ea[1]!, d = Math.hypot(dx, dy), r1 = ea[2]!, r2 = eb[2]!;
  if (d < 1e-9) { const ux = q[0] - ea[0]!, uy = q[1] - ea[1]!, l = Math.hypot(ux, uy) || 1; return [ea[0]! + (ux / l) * r1, ea[1]! + (uy / l) * r1]; } // (two arcs of one circle)
  if (touch) { const k = (touch < 0 && r1 < r2 ? -r1 : r1) / d; return [ea[0]! + dx * k, ea[1]! + dy * k]; }
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h2 = r1 * r1 - a * a;
  if (h2 < -2 * Math.min(r1, r2) * slack - 1e-6 * (1 + r1)) return null;
  const h = Math.sqrt(Math.max(0, h2)), mx = ea[0]! + (dx / d) * a, my = ea[1]! + (dy / d) * a, ax = mx - (dy / d) * h, ay = my + (dx / d) * h, bx = mx + (dy / d) * h, by = my - (dx / d) * h;
  return Math.hypot(ax - q[0], ay - q[1]) <= Math.hypot(bx - q[0], by - q[1]) ? [ax, ay] : [bx, by];
}

/** An arc that turns further than this and touches a line at both ends is the end of a slot, not a fillet: a fillet's centre follows from its radius, a slot end's radius from where its centre lies. */
const WIDE = 2.1;
/** Whether an arc held touching both its neighbours is the end of a slot: its radius is then half the slot's width, not a number of its own. */
function slotAt(l: SLoop, i: number): boolean {
  const n = l.p.length, q = l.p[i]!, a = l.p[(i + n - 1) % n]!, b = l.p[(i + 1) % n]!;
  return q.t === 1 && !l.ring && q.t0 !== 0 && q.t1 !== 0 && a !== b && a.t === 0 && b.t === 0 && (q.sweep > WIDE || Math.abs(Math.sin(a.a - b.a)) < 1e-9);
}

/** One outline drawn from the numbers. Null when it cannot be drawn (two sides no longer meet, a side was turned round or squeezed to nothing). */
function loopOf(l: SLoop, val: Float64Array, at: V2 | undefined, slack: number): GLoop | null {
  const p = l.p, n = p.length;
  if (l.ring) {
    const q = p[0]!, c: V2 = at ?? [val[q.x]!, val[q.y]!], r = val[q.r]!, sam: V2[] = [];
    if (!(r > 1e-6)) return null;
    for (let i = 0; i < 8; i++) sam.push([c[0] + r * Math.cos((TAU * i) / 8), c[1] + r * Math.sin((TAU * i) / 8)]);
    return { out: { c, r }, pts: [], e: [[c[0], c[1], r, 1]], sam, sk: [], f: [], curved: false };
  }
  if (!n) return { out: l.raw, pts: [], e: [], sam: [], sk: [], f: [], curved: false };
  const e: number[][] = p.map((q) => (q.t === 0 ? [-Math.sin(q.a), Math.cos(q.a), val[q.d]!] : q.t === 1 ? [val[q.x]!, val[q.y]!, val[q.r]!, q.turn] : []));
  // arcs held touching are moved to where they touch: the longest first (it has the most behind it), each against the lines and the arcs already placed
  const order: number[] = [], done = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (p[i]!.t === 1) order.push(i);
  order.sort((a, b) => p[b]!.w - p[a]!.w || a - b);
  for (const i of order) {
    const q = p[i]!, E = e[i]!, ia = (i + n - 1) % n, ib = (i + 1) % n, lines: number[][] = [], circs: number[][] = [];
    const take = (j: number, flag: number): void => { if (!flag || j === i) return; const o = p[j]!; if (o.t === 0) lines.push([e[j]![0]!, e[j]![1]!, e[j]![2]!, flag]); else if (o.t === 1 && done[j]) circs.push([e[j]![0]!, e[j]![1]!, flag > 0 ? E[2]! + e[j]![2]! : Math.abs(E[2]! - e[j]![2]!)]); };
    take(ia, q.t0);
    if (ib !== ia || !q.t0) take(ib, q.t1);
    done[i] = 1;
    let cx = E[0]!, cy = E[1]!;
    if (lines.length === 2) {
      const a = lines[0]!, b = lines[1]!, det = a[0]! * b[1]! - a[1]! * b[0]!;
      if (q.sweep > WIDE || Math.abs(det) < 1e-9) { // the end of a slot: its centre stays where it is along the middle line between the two sides, and its radius is what reaches them
        const mx = a[3]! * a[0]! - b[3]! * b[0]!, my = a[3]! * a[1]! - b[3]! * b[1]!, mm = mx * mx + my * my;
        if (mm < 1e-12) return null;
        const off = (a[3]! * a[2]! - b[3]! * b[2]! - (mx * cx + my * cy)) / mm;
        cx += off * mx; cy += off * my; E[2] = a[3]! * (a[0]! * cx + a[1]! * cy - a[2]!);
      } else { const ea = a[2]! + a[3]! * E[2]!, eb = b[2]! + b[3]! * E[2]!; cx = (ea * b[1]! - eb * a[1]!) / det; cy = (a[0]! * eb - b[0]! * ea) / det; }
    } else if (lines.length === 1) {
      const a = lines[0]!, want = a[2]! + a[3]! * E[2]!;
      if (!circs.length) { const off = want - (a[0]! * cx + a[1]! * cy); cx += off * a[0]!; cy += off * a[1]!; }
      else { // on the line a radius off the side, and the right distance from the other arc's centre
        const c = circs[0]!, s = a[0]! * c[0]! + a[1]! * c[1]! - want, h2 = c[2]! * c[2]! - s * s;
        if (h2 < -1e-9) return null;
        const h = Math.sqrt(Math.max(0, h2)), fx = c[0]! - s * a[0]!, fy = c[1]! - s * a[1]!, ax = fx - h * a[1]!, ay = fy + h * a[0]!, bx = fx + h * a[1]!, by = fy - h * a[0]!;
        if (Math.hypot(ax - cx, ay - cy) <= Math.hypot(bx - cx, by - cy)) { cx = ax; cy = ay; } else { cx = bx; cy = by; }
      }
    } else if (circs.length === 2) {
      const a = circs[0]!, b = circs[1]!, dx = b[0]! - a[0]!, dy = b[1]! - a[1]!, d = Math.hypot(dx, dy);
      if (d < 1e-9) return null;
      const u = (a[2]! * a[2]! - b[2]! * b[2]! + d * d) / (2 * d), h2 = a[2]! * a[2]! - u * u;
      if (h2 < -1e-9) return null;
      const h = Math.sqrt(Math.max(0, h2)), mx = a[0]! + (dx / d) * u, my = a[1]! + (dy / d) * u, ax = mx - (dy / d) * h, ay = my + (dx / d) * h, bx = mx + (dy / d) * h, by = my - (dx / d) * h;
      if (Math.hypot(ax - cx, ay - cy) <= Math.hypot(bx - cx, by - cy)) { cx = ax; cy = ay; } else { cx = bx; cy = by; }
    } else if (circs.length === 1) {
      const c = circs[0]!, dx = cx - c[0]!, dy = cy - c[1]!, d = Math.hypot(dx, dy);
      if (d < 1e-12) { if (c[2]! > 1e-9) return null; cx = c[0]!; cy = c[1]!; } else { cx = c[0]! + (dx / d) * c[2]!; cy = c[1]! + (dy / d) * c[2]!; }
    }
    E[0] = cx; E[1] = cy;
    if (!(E[2]! > 1e-6)) return null;
  }
  const pts: V2[] = [];
  for (let k = 0; k < n; k++) {
    const A = p[(k + n - 1) % n]!, B = p[k]!, touch = n > 1 ? (A.t === 1 && A.t1 ? A.t1 : B.t === 1 && B.t0 ? B.t0 : 0) : 0;
    const at2 = meet(A, e[(k + n - 1) % n]!, B, e[k]!, l.c0[k]!, touch, slack);
    if (!at2) return null;
    pts.push(at2);
  }
  const sides: Side[] = [], sam: V2[] = [], sk: number[] = [], f: number[] = [];
  let curved = false;
  for (let k = 0; k < n; k++) {
    const q = p[k]!, from = pts[k]!, to = pts[(k + 1) % n]!, len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    while (sk.length < sam.length) sk.push((k + n - 1) % n);
    sam.push(from);
    if (q.t === 2) { curved = true; sides.push({ kind: "curve", to, through: q.pts }); for (const t of q.pts) sam.push(t); f.push(2, 0, 0, 0, 0, 0); continue; }
    if (len < 1e-7) return null;
    if (q.t === 0) {
      if ((to[0] - from[0]) * Math.cos(q.a) + (to[1] - from[1]) * Math.sin(q.a) <= 0) return null; // (its ends have changed places)
      sides.push({ kind: "line", to }); sam.push([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]); f.push(0, from[0], from[1], to[0], to[1], 0);
      continue;
    }
    const E = e[k]!, a0 = Math.atan2(from[1] - E[1]!, from[0] - E[0]!);
    let sw = q.turn * (Math.atan2(to[1] - E[1]!, to[0] - E[0]!) - a0);
    sw -= TAU * Math.floor(sw / TAU);
    if (Math.abs(sw - q.sweep) > 1.2) return null; // (an arc that shrank through nothing comes back as nearly a full turn)
    sides.push({ kind: "arc", to, bulge: (-q.turn * Math.tan(sw / 4)) / 2 });
    const c = arcOf(from, to, (-q.turn * Math.tan(sw / 4)) / 2); // (the circle through the ends as they are: the very arc that is handed on)
    f.push(1, c.c[0], c.c[1], c.r, c.a0, c.sweep);
    for (let j = 1; j < 4; j++) sam.push([E[0]! + E[2]! * Math.cos(a0 + (q.turn * sw * j) / 4), E[1]! + E[2]! * Math.sin(a0 + (q.turn * sw * j) / 4)]);
  }
  while (sk.length < sam.length) sk.push(n - 1);
  return { out: { start: pts[0]!, sides }, pts, e, sam, sk, f, curved };
}

function rebuild(S: State): Geo {
  const val = valuesOf(S.V), L: GLoop[] = [], at = new Map<number, V2>();
  for (const q of S.pats) for (let i = 0; i < q.n; i++) {
    const cx = val[q.x]!, cy = val[q.y]!, R = val[q.R]!;
    if (q.kind === 0) { const a = val[q.a]! + (TAU * i) / q.n; at.set(q.members[i]!, [cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
    else { const t = (i - (q.n - 1) / 2) * R; at.set(q.members[i]!, [cx + t * Math.cos(q.ang), cy + t * Math.sin(q.ang)]); }
  }
  for (let li = 0; li < S.L.length; li++) {
    const g = loopOf(S.L[li]!, val, at.get(li), S.slack);
    if (!g) return { ok: false, L, z: [] };
    L.push(g);
  }
  return { ok: true, L, z: S.z.map((i) => val[i]!) };
}

/** How far the point lies from side j of an outline (from `f`). */
function sideDist(f: number[], j: number, x: number, y: number): number {
  const k = 6 * j;
  if (f[k] === 0) {
    const ax = f[k + 1]!, ay = f[k + 2]!, ex = f[k + 3]! - ax, ey = f[k + 4]! - ay, ee = ex * ex + ey * ey;
    let t = ee > 0 ? ((x - ax) * ex + (y - ay) * ey) / ee : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(x - ax - t * ex, y - ay - t * ey);
  }
  const cx = f[k + 1]!, cy = f[k + 2]!, r = f[k + 3]!, a0 = f[k + 4]!, sw = f[k + 5]!, dx = x - cx, dy = y - cy;
  let rel = (Math.atan2(dy, dx) - a0) * (sw < 0 ? -1 : 1);
  rel -= TAU * Math.floor(rel / TAU);
  if (rel <= Math.abs(sw)) return Math.abs(Math.hypot(dx, dy) - r);
  return Math.min(Math.hypot(x - cx - r * Math.cos(a0), y - cy - r * Math.sin(a0)), Math.hypot(x - cx - r * Math.cos(a0 + sw), y - cy - r * Math.sin(a0 + sw)));
}
/** How far the surface moved from one drawing to the other: the furthest any point of either outline lies from the other outline, and the most a level moved. A point is measured against
 * the side it lies on and that side's two neighbours in the other outline only (the outlines are side for side the same): never less than the true distance, and quick on outlines of many sides. */
function moveOf(A: Geo, B: Geo): number {
  let worst = 0;
  for (let i = 0; i < A.L.length; i++) {
    const a = A.L[i]!, b = B.L[i]!;
    if (a === b || !a.sam.length) continue;
    if (isRing(a.out) && isRing(b.out)) { worst = Math.max(worst, Math.hypot(a.out.c[0] - b.out.c[0], a.out.c[1] - b.out.c[1]) + Math.abs(a.out.r - b.out.r)); continue; }
    let same = a.sam.length === b.sam.length;
    for (let k = 0; same && k < a.sam.length; k++) same = Math.abs(a.sam[k]![0] - b.sam[k]![0]) < 1e-12 && Math.abs(a.sam[k]![1] - b.sam[k]![1]) < 1e-12;
    if (same) continue;
    const n = a.pts.length;
    if (a.curved || b.curved || !a.f.length || !b.f.length || n < 4) { // (a free curve in it, or too few sides to have neighbours: against the whole outline)
      for (const q of a.sam) worst = Math.max(worst, distToOutline(b.out, q));
      for (const q of b.sam) worst = Math.max(worst, distToOutline(a.out, q));
      continue;
    }
    for (const [from, to] of [[a, b], [b, a]] as const) for (let k = 0; k < from.sam.length; k++) {
      const q = from.sam[k]!, j = from.sk[k]!;
      worst = Math.max(worst, Math.min(sideDist(to.f, j, q[0], q[1]), sideDist(to.f, (j + 1) % n, q[0], q[1]), sideDist(to.f, (j + n - 1) % n, q[0], q[1])));
    }
  }
  for (let i = 0; i < A.z.length; i++) worst = Math.max(worst, Math.abs(A.z[i]! - B.z[i]!));
  return worst;
}

// ---------- the mesh itself, to lay a drawing against ----------
/** Points spread evenly over the mesh (x y z each) and the way its surface faces at each. `rough`: the mesh is rough all over (a scan): its edges are rounded by about `edge`, the length of a
 * triangle's side, and what a fitter made of it is loose. */
interface Cloud { p: Float64Array; n: Float64Array; rough: boolean; edge: number; /** how far from a sharp edge a rough mesh is rounded: taken as two of its triangles' sides (0 on a clean mesh) */ round: number }
/** The cloud given out to the sides of a drawing, once, as the drawing came. `id`: the side each point belongs to (-1: none: it lies on no wall or flat of the drawing, or further from it than
 * `cap`); sides are numbered through all outlines (`at[li]` the first of outline li, side k of it at `at[li] + k`; a full circle is one side), the levels after them (`sides` + the level's number).
 * `loop`, `k`: the same as outline and side. `core`: the point lies on the middle stretch of its side, clear of the corners (a scan rounds them). `d0`: how far it lay from its side. `cnt`: points
 * to each id. */
interface Laid { id: Int32Array; loop: Int32Array; k: Int32Array; core: Uint8Array; d0: Float64Array; at: number[]; sides: number; cnt: Float64Array; cap: number }
/** Point i of the cloud said in the drawing's own numbers: x, y as the drawing has them (a turned part: distance from the axis, height), and its height along z. */
function place(f: Frame, mode: number, P: Float64Array, i: number, out: Float64Array): void {
  const dx = P[3 * i]! - f.o[0], dy = P[3 * i + 1]! - f.o[1], dz = P[3 * i + 2]! - f.o[2], x = dx * f.x[0] + dy * f.x[1] + dz * f.x[2], y = dx * f.y[0] + dy * f.y[1] + dz * f.y[2], z = dx * f.z[0] + dy * f.z[1] + dz * f.z[2];
  if (mode) { out[0] = Math.hypot(x, y); out[1] = z; } else { out[0] = x; out[1] = y; }
  out[2] = z;
}
const segDist = (a: V2, b: V2, x: number, y: number): number => { const ex = b[0] - a[0], ey = b[1] - a[1], ee = ex * ex + ey * ey, t = ee > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / ee)) : 0; return Math.hypot(x - a[0] - t * ex, y - a[1] - t * ey); };
/** Side k of a drawn outline, a free curve, as a row of points the way `tessellate.ts` draws it (which is what the part is judged by). */
const curveRow = (g: GLoop, k: number): V2[] => outlinePoints({ start: g.pts[k]!, sides: [(g.out as Loop).sides[k]!] }, 0.05);
/** The cloud given out to the drawing's sides (see `Laid`). A pulled part: a point on a wall (the surface there faces across z) goes to the nearest side of the outlines of the slab it is as high
 * as; one on a flat (facing along z) to the nearest level. A turned part: every point to the nearest side of the profile (not the sides along the axis). */
function layOn(S: State, G: Geo, cloud: Cloud, cap: number, levels: boolean): Laid {
  const n = cloud.p.length / 3, at: number[] = [], q = new Float64Array(3), f = S.f, polys = new Map<number, V2[]>();
  let sides = 0;
  for (const l of S.L) { at.push(sides); sides += l.ring ? 1 : l.p.length; }
  const L: Laid = { id: new Int32Array(n).fill(-1), loop: new Int32Array(n), k: new Int32Array(n), core: new Uint8Array(n), d0: new Float64Array(n), at, sides, cnt: new Float64Array(sides + S.z.length + 1), cap };
  const sideD = (li: number, k: number, x: number, y: number): number => {
    const g = G.L[li]!;
    if (isRing(g.out)) return Math.abs(Math.hypot(x - g.out.c[0], y - g.out.c[1]) - g.out.r);
    if (g.f[6 * k] !== 2) return sideDist(g.f, k, x, y);
    let pl = polys.get(at[li]! + k), best = Infinity;
    if (!pl) { pl = curveRow(g, k); polys.set(at[li]! + k, pl); }
    for (let j = 0; j + 1 < pl.length; j++) best = Math.min(best, segDist(pl[j]!, pl[j + 1]!, x, y));
    return best;
  };
  const within = (l: SLoop, z: number): number => { // 0: not as high as any of the outline's slabs; 1: in one; 2: and clear of its rims
    let got = 0;
    for (const sl of l.slabs) { if (G.z.length <= 2 * sl + 1) return 2; const a = G.z[2 * sl]!, b = G.z[2 * sl + 1]!, lo = Math.min(a, b), hi = Math.max(a, b); if (z >= lo - cap && z <= hi + cap) got = Math.max(got, hi - lo < 4 * cloud.round || (z > lo + cloud.round && z < hi - cloud.round) ? 2 : 1); }
    return got;
  };
  for (let i = 0; i < n; i++) {
    place(f, S.mode, cloud.p, i, q);
    const nz = S.mode ? 0 : cloud.n[3 * i]! * f.z[0] + cloud.n[3 * i + 1]! * f.z[1] + cloud.n[3 * i + 2]! * f.z[2];
    if (Math.abs(nz) >= 0.87) { // on a flat: the nearest level
      if (!levels) continue;
      let best = -1, least = cap;
      for (let j = 0; j < G.z.length; j++) { const d = Math.abs(q[2]! - G.z[j]!); if (d <= least) { least = d; best = j; } }
      if (best >= 0) { L.id[i] = sides + best; L.d0[i] = least; L.core[i] = 1; L.cnt[sides + best]!++; }
      continue;
    }
    if (Math.abs(nz) > 0.5) continue; // (neither a wall nor a flat: a rounded edge, a slant the drawing does not have)
    let bl = -1, bk = 0, least = cap;
    for (let li = 0; li < S.L.length; li++) {
      const l = S.L[li]!, g = G.L[li]!;
      if (!S.mode && !within(l, q[2]!)) continue;
      const m = l.ring ? 1 : l.p.length;
      for (let k = 0; k < m; k++) {
        if (S.mode && l.p[k]!.t === 0 && Math.abs(g.pts[k]![0]) < 1e-9 && Math.abs(g.pts[(k + 1) % m]![0]) < 1e-9) continue;
        const d = sideD(li, k, q[0]!, q[1]!);
        if (d < least) { least = d; bl = li; bk = k; }
      }
    }
    if (bl < 0) continue;
    const l = S.L[bl]!, g = G.L[bl]!;
    L.id[i] = at[bl]! + bk; L.loop[i] = bl; L.k[i] = bk; L.d0[i] = least; L.cnt[at[bl]! + bk]!++;
    if (!l.ring && l.p[bk]!.t === 0 && cloud.rough) { // (clear of the corners, and of the rounded rims of a slab thick enough to have a middle)
      const a = g.pts[bk]!, b = g.pts[(bk + 1) % l.p.length]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = ((q[0]! - a[0]) * (b[0] - a[0]) + (q[1]! - a[1]) * (b[1] - a[1])) / len, rim = Math.min(cloud.round, 0.3 * len);
      L.core[i] = (S.mode || within(l, q[2]!) === 2) && t >= rim && t <= len - rim ? 1 : 0;
    } else L.core[i] = 1;
  }
  for (let i = 0; i + 1 < L.cnt.length; i++) L.cnt[L.cnt.length - 1]! += L.cnt[i]!;
  return L;
}
/** How far the cloud stands from the drawing as it is now: for each side and level (numbered as in `Laid`) the sum of the squares of its points' distances (none counted beyond `cap`); the last
 * number is the sum of all. A point is measured against its own side and the two on either hand. `f`: the frame the drawing is taken to lie in. */
function laidError(S: State, G: Geo, cloud: Cloud, L: Laid, f: Frame = S.f): Float64Array {
  const n = cloud.p.length / 3, E = new Float64Array(L.cnt.length), q = new Float64Array(3), last = E.length - 1, rows = new Map<number, V2[]>();
  for (let i = 0; i < n; i++) {
    const id = L.id[i]!;
    if (id < 0) continue;
    place(f, S.mode, cloud.p, i, q);
    let d: number;
    if (id >= L.sides) d = Math.abs(q[2]! - G.z[id - L.sides]!);
    else {
      const g = G.L[L.loop[i]!]!, k = L.k[i]!;
      if (isRing(g.out)) d = Math.abs(Math.hypot(q[0]! - g.out.c[0], q[1]! - g.out.c[1]) - g.out.r);
      else if (g.f[6 * k] === 2) { let pl = rows.get(id); if (!pl) { pl = curveRow(g, k); rows.set(id, pl); } d = Infinity; for (let j = 0; j + 1 < pl.length && d > 0; j++) d = Math.min(d, segDist(pl[j]!, pl[j + 1]!, q[0]!, q[1]!)); }
      else {
        const m = g.pts.length, reach = m <= 5 ? m - 1 : 4;
        d = sideDist(g.f, k, q[0]!, q[1]!);
        for (let j = 1; j <= reach; j++) { const o = m <= 5 ? (k + j) % m : (k + (j < 3 ? j : j - 5) + m) % m; if (g.f[6 * o] !== 2) d = Math.min(d, sideDist(g.f, o, q[0]!, q[1]!)); }
      }
    }
    if (d > L.cap) d = L.cap;
    E[id]! += d * d; E[last]! += d * d;
  }
  return E;
}
/** The drawing's numbers taken again from the mesh itself (for a rough mesh, whose fitted outline is loose: a wall a degree off, a corner a millimetre out): each straight side the line through
 * its own points (those clear of the corners), each full circle and each arc of a quarter turn or more the circle through its points, each level the middle height of its flat's points. A side
 * with too few points to say, or whose points say something far from how it came, is left. */
function refitted(S: State, G: Geo, cloud: Cloud, L: Laid, only: ((li: number, k: number) => boolean) | null = null): State {
  const t = clone(S), n = cloud.p.length / 3, q = new Float64Array(3), all: number[][] = [], mid: number[][] = [];
  for (let i = 0; i < L.cnt.length; i++) { all.push([]); mid.push([]); }
  for (let i = 0; i < n; i++) {
    const id = L.id[i]!;
    if (id < 0) continue;
    place(S.f, S.mode, cloud.p, i, q);
    if (id >= L.sides) all[id]!.push(q[2]!); else { all[id]!.push(q[0]!, q[1]!); if (L.core[i]) mid[id]!.push(q[0]!, q[1]!); }
  }
  /** The fit again without the points that lie far off it (2.5 times the spread), when enough are left. */
  const twice = <T extends { rms: number }>(pts: number[], fit: (p: number[]) => T | null, off: (f: T, x: number, y: number) => number, least: number): T | null => {
    const a = fit(pts);
    if (!a || !(a.rms > 0)) return a;
    const kept: number[] = [];
    for (let i = 0; i < pts.length; i += 2) if (Math.abs(off(a, pts[i]!, pts[i + 1]!)) <= 2.5 * a.rms) kept.push(pts[i]!, pts[i + 1]!);
    return kept.length >= 2 * least && kept.length < pts.length ? fit(kept) ?? a : a;
  };
  for (let li = 0; li < t.L.length; li++) {
    const l = t.L[li]!, g = G.L[li]!;
    for (let k = 0; k < l.p.length; k++) {
      const o = l.p[k]!, id = L.at[li]! + k;
      if (only && !only(li, k)) continue;
      if (o.t === 0) {
        const pts = mid[id]!.length >= 16 ? mid[id]! : all[id]!, a = g.pts[k]!, b = g.pts[(k + 1) % l.p.length]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (pts.length < 16 || (S.mode && Math.abs(a[0]) < 1e-9 && Math.abs(b[0]) < 1e-9)) continue;
        const fit = twice(pts, (p) => fitLine2(p), (f, x, y) => (x - f.o[0]) * f.d[1] - (y - f.o[1]) * f.d[0], 8);
        if (!fit) continue;
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < pts.length; i += 2) { const u = pts[i]! * fit.d[0] + pts[i + 1]! * fit.d[1]; lo = Math.min(lo, u); hi = Math.max(hi, u); }
        const turn = wrap(Math.atan2(fit.d[1], fit.d[0]) - o.a, Math.PI);
        if (hi - lo >= Math.max(0.4 * len, 2 * cloud.round) && Math.abs(turn) <= 8 * RAD) o.a += turn; // (a short stretch of points says where the side lies, not which way it runs)
        const d = -Math.sin(o.a) * fit.o[0] + Math.cos(o.a) * fit.o[1];
        if (Math.abs(d - t.V.v[o.d]!) <= L.cap + (len / 2) * Math.abs(Math.sin(turn))) t.V.v[o.d] = d;
      } else if (o.t === 1) {
        const pts = all[id]!;
        if (pts.length < 24 || (!l.ring && o.sweep < Math.PI / 2)) continue;
        const fit = twice(pts, (p) => fitCircle2(p), (f, x, y) => Math.hypot(x - f.c[0], y - f.c[1]) - f.r, 12);
        if (!fit || Math.abs(fit.r - t.V.v[o.r]!) > L.cap || Math.hypot(fit.c[0] - t.V.v[o.x]!, fit.c[1] - t.V.v[o.y]!) > 2 * L.cap) continue;
        t.V.v[o.x] = fit.c[0]; t.V.v[o.y] = fit.c[1]; t.V.v[o.r] = fit.r;
      }
    }
  }
  if (!only) for (let j = 0; j < t.z.length; j++) { const zs = all[L.sides + j]!; if (zs.length >= 8) { zs.sort((a, b) => a - b); t.V.v[t.z[j]!] = zs.length & 1 ? zs[zs.length >> 1]! : (zs[zs.length / 2 - 1]! + zs[zs.length / 2]!) / 2; } }
  return t;
}

/** The box round an outline as drawn: x0, y0, x1, y1 (an arc reaches as far as its circle does where it passes east, north, west or south). */
function boxOf(g: GLoop): [number, number, number, number] {
  const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity], put = (x: number, y: number): void => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
  if (isRing(g.out)) { put(g.out.c[0] - g.out.r, g.out.c[1] - g.out.r); put(g.out.c[0] + g.out.r, g.out.c[1] + g.out.r); return b; }
  for (const q of g.sam) put(q[0], q[1]);
  for (let k = 0; k < g.e.length; k++) {
    const E = g.e[k]!, s = g.out.sides[k]!;
    if (s.kind !== "arc" || E.length < 4) continue;
    const from = g.pts[k]!, a0 = Math.atan2(from[1] - E[1]!, from[0] - E[0]!), sw = -4 * Math.atan(2 * s.bulge);
    for (let c = 0; c < 4; c++) { let rel = ((c * Math.PI) / 2 - a0) * (sw < 0 ? -1 : 1); rel -= TAU * Math.floor(rel / TAU); if (rel <= Math.abs(sw)) put(E[0]! + E[2]! * Math.cos((c * Math.PI) / 2), E[1]! + E[2]! * Math.sin((c * Math.PI) / 2)); }
  }
  return b;
}

/** Whether a closed row of points crosses itself. */
function crossing(p: V2[]): boolean {
  const n = p.length;
  if (n < 4 || n > 1600) return false;
  for (let i = 0; i < n; i++) {
    const a = p[i]!, b = p[(i + 1) % n]!;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = p[j]!, d = p[(j + 1) % n]!, d1 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), d2 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      if (d1 * d2 >= 0) continue;
      const d3 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]), d4 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]);
      if (d3 * d4 < 0) return true;
    }
  }
  return false;
}

function bigOf(S: State, G: Geo): number { let at = -1, most = -1; for (let i = 0; i < S.L.length; i++) { if (S.L[i]!.hole || !G.L[i]!.sam.length) continue; const b = boxOf(G.L[i]!), d = Math.hypot(b[2] - b[0], b[3] - b[1]); if (d > most) { most = d; at = i; } } return at;
}
/** The outlines matched to their images across the line `a` along axis `ax` (each to one of the same slab and kind, corner for corner the other way round), when every one has an image within
 * `within`; `a` comes back as the line the matches themselves say. */
function pairingOf(S: State, G: Geo, ax: number, a: number, within: number): (Pairing & { a: number }) | null {
  const n = S.L.length, lp = new Array<number>(n).fill(-1), cs = new Array<number>(n).fill(0), flip = (p: V2): V2 => (ax ? [p[0], 2 * a - p[1]] : [2 * a - p[0], p[1]]);
  let sum = 0, count = 0;
  for (let i = 0; i < n; i++) {
    if (lp[i]! >= 0) continue;
    const li = S.L[i]!, gi = G.L[i]!;
    let best = -1, bc = 0, least = within;
    for (let j = i; j < n; j++) {
      const lj = S.L[j]!, gj = G.L[j]!;
      if (lp[j]! >= 0 || lj.slab !== li.slab || lj.hole !== li.hole || lj.ring !== li.ring || lj.p.length !== li.p.length) continue;
      if (isRing(gi.out) && isRing(gj.out)) { const q = flip(gi.out.c), e = Math.max(Math.hypot(q[0] - gj.out.c[0], q[1] - gj.out.c[1]), Math.abs(gi.out.r - gj.out.r)); if (e <= least) { least = e; best = j; } continue; }
      const m = li.p.length;
      if (!m) continue;
      for (let s = 0; s < m; s++) {
        let e = 0;
        for (let k = 0; k < m && e <= least; k++) {
          const q = flip(gi.pts[k]!), o = gj.pts[(((s - k) % m) + m) % m]!, A = li.p[k]!, B = lj.p[(((s - k - 1) % m) + m) % m]!;
          e = Math.max(e, Math.hypot(q[0] - o[0], q[1] - o[1]));
          if (A.t !== B.t || (A.t === 1 && (A.turn !== B.turn || Math.abs(gi.e[k]![2]! - gj.e[(((s - k - 1) % m) + m) % m]![2]!) > within)) || (A.t === 2 && A.pts.length !== B.pts.length)) e = Infinity;
          if (A.t === 2 && e < Infinity) for (let u = 0; u < A.pts.length; u++) { const f = flip(A.pts[u]!), h = B.pts[A.pts.length - 1 - u]!; e = Math.max(e, Math.hypot(f[0] - h[0], f[1] - h[1])); }
        }
        if (e <= least) { least = e; best = j; bc = s; }
      }
    }
    if (best < 0) return null;
    lp[i] = best; lp[best] = i; cs[i] = bc; cs[best] = bc;
    const gj = G.L[best]!;
    if (isRing(gi.out) && isRing(gj.out)) { sum += (gi.out.c[ax]! + gj.out.c[ax]!) / 2; count++; }
    else for (let k = 0; k < gi.pts.length; k++) { sum += (gi.pts[k]![ax]! + gj.pts[(((bc - k) % gi.pts.length) + gi.pts.length) % gi.pts.length]![ax]!) / 2; count++; }
  }
  return count ? { lp, cs, a: sum / count } : null;
}
/** How many of its two axes the drawing is the same across, as it lies. */
function mirrorsOf(S: State, G: Geo, tol: number): number {
  const at = bigOf(S, G);
  if (at < 0) return 0;
  const b = boxOf(G.L[at]!);
  let n = 0;
  for (const ax of [0, 1]) { const rough = pairingOf(S, G, ax, (b[ax]! + b[ax + 2]!) / 2, 6 * tol + 1e-6); if (rough && pairingOf(S, G, ax, rough.a, 4 * tol + 1e-6)) n++; }
  return n;
}

// ---------- the frame ----------
/** The direction among `refs` (either way along each) nearest to v, and the angle to it. */
function nearAxis(v: V3, refs: V3[]): { to: V3; angle: number } {
  let best = refs[0]!, most = -1;
  for (const r of refs) { const c = Math.abs(dot(v, r)); if (c > most) { most = c; best = r; } }
  const to = dot(v, best) < 0 ? mul(best, -1) : best, s = Math.hypot(...cross(v, to));
  return { to: [to[0], to[1], to[2]], angle: Math.atan2(s, Math.abs(dot(v, to))) };
}
/** The frame turned the shortest way that takes direction `from` onto `to`, about the point `piv` (given in the frame's own numbers): that point stays where it is. */
function turned(f: Frame, piv: V3, from: V3, to: V3): Frame {
  const v = cross(from, to), c = dot(from, to), rot = (u: V3): V3 => add(add(u, cross(v, u)), mul(cross(v, cross(v, u)), 1 / (1 + c)));
  const p = fromFrame(f, piv), x = unit(rot(f.x)), y = unit(rot(f.y)), z = unit(rot(f.z));
  return { o: sub(p, add(add(mul(x, piv[0]), mul(y, piv[1])), mul(z, piv[2]))), x, y, z };
}
/** How far the points (in the frame's own numbers) move when the frame is changed. */
function reach(f0: Frame, f1: Frame, pts: V3[]): number {
  let worst = 0;
  for (const q of pts) { const a = fromFrame(f0, q), b = fromFrame(f1, q); worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
  return worst;
}
const exact = (v: V3): boolean => Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) === 1 && Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])) === 1;
const WORLD: V3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** What a run shares: the knobs, the roughness of the mesh, what is turned off (by the person; by the drift guard), the list being written, and how the mesh judges a recipe (its p95 distance). */
interface Ctx { k: Knobs; noise: number; off: Set<string>; far: Set<string>; snaps: Snap[]; judge: ((r: Recipe) => number) | null; base: () => number; cloud: Cloud | null; /** nothing taken again from the mesh, no side made another kind of side: only snaps */ plain: boolean }

/** A change of frame that moves the whole part, told as `upright`. Further than `within` it is made only when the mesh itself says the part stands no worse for it (a fitted axis a degree
 * off moves the far end of a long part a good way, yet the scan stood straight on its table). */
function frameSnap(c: Ctx, id: string, f0: Frame, f1: Frame, pts: V3[], what: number[], make: ((f: Frame) => Recipe | null) | null, most = c.k.within, hard = Infinity, seen: ((f: Frame, room: number) => boolean) | null = null): Frame {
  const moved = reach(f0, f1, pts);
  if (moved < 1e-9) return f1;
  const snap: Snap = { id, kind: "upright", what: what.map(near6), moved, on: true };
  if (c.off.has(id)) { c.snaps.push({ ...snap, on: false, off: "person" }); return f0; }
  let ok = !c.far.has(id) && moved <= most;
  // (where the drawing can be laid against the mesh, the mesh says whether the part may be moved so: a move within what is allowed that the mesh speaks against is not made, a larger one
  // it does not speak against is)
  if (seen && ok && !(c.cloud && c.cloud.rough)) seen(f1, Infinity); // (a clean mesh: what the person allowed is the rule; the mesh is only told of the move)
  else if (seen) ok = !c.far.has(id) && moved <= Math.min(3 * most, hard) && seen(f1, most);
  else if (!ok && !c.far.has(id) && make && c.judge && moved <= hard) { const r = make(f1); ok = !!r && c.judge(r) <= c.base() + 0.1 * c.k.within; }
  if (!ok) { c.snaps.push({ ...snap, on: false, off: "far" }); return f0; }
  c.snaps.push(snap);
  return f1;
}

/** The roundest number near v: the nearest multiple of `step`, or of a rounder step that `step` divides (1, 5, 10, 50, 100: what a person would call rounder; not 2.5 for a step of 0.5) when that
 * is nearly as near (no further than the step's own, or a third of what is allowed). Null when none lies within twice `tol`. */
function roundTo(v: number, step: number, tol: number): number | null {
  const m = Math.abs(v);
  let best = Math.round(m / step) * step;
  const e = Math.abs(best - m);
  if (e > 2 * tol) return null;
  for (const g of [0.1, 0.5, 1, 5, 10, 50, 100, 500, 1000]) {
    if (g <= step * (1 + 1e-9) || Math.abs(g / step - Math.round(g / step)) > 1e-9) continue;
    const c = Math.round(m / g) * g;
    if (c > 0 && Math.abs(c - m) <= Math.max(e, 0.35 * tol) + 1e-12) best = c;
  }
  return (v < 0 ? -1 : 1) * best;
}

// ---------- a drawing made perfect ----------
/** Clusters of numbers that lie within `span` of one another, from a sorted walk: each starts at the lowest number not yet taken. */
function clusters<T>(items: T[], value: (t: T) => number, span: number): T[][] {
  const s = items.map((t, i) => ({ t, v: value(t), i })).sort((a, b) => a.v - b.v || a.i - b.i), out: T[][] = [];
  for (let i = 0; i < s.length; ) { let j = i + 1; while (j < s.length && s[j]!.v - s[i]!.v <= span) j++; out.push(s.slice(i, j).sort((a, b) => a.i - b.i).map((q) => q.t)); i = j; }
  return out;
}

function runSketch(src: Src, refs: V3[], c: Ctx, pre: string, make: ((f: Frame, o: Outline[], z: number[]) => Recipe) | null): { frame: Frame; out: Outline[]; z: number[] } {
  const asCame = { frame: src.frame, out: src.loops.map((l) => l.o), z: src.z };
  // the same outline in several slabs (a hole through two of them, a pocket's plate and its rim) is one outline: drawn once, it stays the same in all of them whatever is made of it
  const alike = (a: Outline, b: Outline): boolean => {
    if (isRing(a) || isRing(b)) return isRing(a) && isRing(b) && a.r === b.r && a.c[0] === b.c[0] && a.c[1] === b.c[1];
    return a.sides.length === b.sides.length && a.start[0] === b.start[0] && a.start[1] === b.start[1] && a.sides.every((p, i) => { const q = b.sides[i]!; return p.kind === q.kind && p.to[0] === q.to[0] && p.to[1] === q.to[1] && (p.kind !== "arc" || p.bulge === (q as { bulge: number }).bulge) && (p.kind !== "curve" || JSON.stringify(p.through) === JSON.stringify((q as { through: V2[] }).through)); });
  };
  const one: Src["loops"] = [], which = src.loops.map((l) => { let at = one.findIndex((o) => o.hole === l.hole && alike(o.o, l.o)); if (at < 0) { at = one.length; one.push({ ...l, slabs: [] }); } one[at]!.slabs!.push(l.slab); return at; });
  const given = src, spread = (o: Outline[]): Outline[] => which.map((u) => o[u]!);
  src = { ...given, loops: one };
  let S = build(src, 0.25 * c.k.within), R0 = clone(S), G = rebuild(S), REF = G;
  if (!G.ok) return asCame;
  const tol = c.k.within, ang = c.k.angle * RAD, free = 0.5 * c.noise, mode = src.mode, first = c.snaps.length;
  const names = mode ? ["x", "z"] : ["x", "y"];
  // --- the mesh laid against the drawing (not for a cut: what it cuts away is seen only as the walls it leaves). On a rough mesh the drawing's numbers are first taken again from the mesh, and
  // that is kept when the mesh then stands nearer: it is the drawing everything after is measured from.
  const cloud = src.span || !(tol > 0) ? null : c.cloud, cap = cloud ? Math.max(3 * tol, cloud.round) : 0;
  let laid = cloud ? layOn(S, G, cloud, cap, src.levels) : null;
  if (cloud && laid && cloud.rough && !c.plain) {
    const t = refitted(S, G, cloud, laid), g = rebuild(t);
    if (g.ok && laidError(t, g, cloud, laid)[laid.cnt.length - 1]! <= laidError(S, G, cloud, laid)[laid.cnt.length - 1]!) { S = t; R0 = clone(S); G = g; REF = G; laid = layOn(S, G, cloud, cap, src.levels); }
  }
  if (laid && laid.cnt[laid.cnt.length - 1]! < 40) laid = null; // (too little of the mesh lies on this drawing to say anything)
  // --- sides made simpler, where the mesh does not speak against it: a free curve that is a straight line or an arc made one, two straight sides that run on as one made one, and on a rough mesh
  // an arc that is a straight side bent by a lump or the rounded end of a flat tip made straight, and an arc rounding a corner taken out (a scan rounds every edge). The mesh is asked through
  // the points of the sides concerned that lie clear of sharp corners: they may not stand further from the new outline than from the old by more than half of what is allowed (a corner made
  // sharp: not further at all).
  if (cloud && laid && !c.plain) {
    const rough = cloud.rough, told = new Set<string>(), rows = new WeakMap<GLoop, Map<number, V2[]>>(), n = cloud.p.length / 3;
    const loopD = (g: GLoop, x: number, y: number): number => {
      let d = Infinity;
      for (let k = 0; k < g.pts.length; k++) {
        if (g.f[6 * k] !== 2) { d = Math.min(d, sideDist(g.f, k, x, y)); continue; }
        let m = rows.get(g); if (!m) { m = new Map(); rows.set(g, m); }
        let pl = m.get(k); if (!pl) { pl = curveRow(g, k); m.set(k, pl); }
        for (let j = 0; j + 1 < pl.length; j++) d = Math.min(d, segDist(pl[j]!, pl[j + 1]!, x, y));
      }
      return d;
    };
    /** The way side k runs where it starts (`end`: where it ends). */
    const heading = (l: SLoop, g: GLoop, k: number, end: boolean): V2 => {
      const q = l.p[k]!, m = l.p.length, P = g.pts[end ? (k + 1) % m : k]!;
      if (q.t === 0) return [Math.cos(q.a), Math.sin(q.a)];
      if (q.t === 1) { const E = g.e[k]!, rx = P[0] - E[0]!, ry = P[1] - E[1]!, r = Math.hypot(rx, ry) || 1; return [(-q.turn * ry) / r, (q.turn * rx) / r]; }
      const o = end ? q.pts[q.pts.length - 1] ?? g.pts[k]! : q.pts[0] ?? g.pts[(k + 1) % m]!, dx = end ? P[0] - o[0] : o[0] - P[0], dy = end ? P[1] - o[1] : o[1] - P[1], d = Math.hypot(dx, dy) || 1;
      return [dx / d, dy / d];
    };
    const sharp = (l: SLoop, g: GLoop): V2[] => { const out: V2[] = [], m = l.p.length; for (let k = 0; k < m; k++) { const u = heading(l, g, (k + m - 1) % m, true), v = heading(l, g, k, false); if (u[0] * v[0] + u[1] * v[1] < 0.9) out.push(g.pts[k]!); } return out; };
    /** One change tried on outline li: `ks` the sides it does away with or changes, `make` the change (on a copy), `fresh` the side to take again from the mesh after it (-1: none). */
    const trial = (kind: SnapKind, li: number, ks: number[], rest: string, what: number[], room: number, fresh: number, make: (t: State) => boolean): boolean => {
      const base = kind + ":" + pre + S.L[li]!.key + ":" + rest;
      let id = base, t = clone(S);
      for (let i = 2; told.has(id); i++) id = base + "." + i;
      if (!make(t)) return false;
      let g = rebuild(t);
      if (!g.ok) return false;
      if (rough && fresh >= 0) { const t2 = refitted(t, g, cloud, layOn(t, g, cloud, cap, src.levels), (a, b) => a === li && b === fresh), g2 = rebuild(t2); if (g2.ok) { t = t2; g = g2; } }
      const old = G.L[li]!, now = g.L[li]!, cs = rough ? [...sharp(S.L[li]!, old), ...sharp(t.L[li]!, now)] : [], q = new Float64Array(3);
      let before = 0, after = 0, count = 0, moved = 0;
      for (let i = 0; i < n; i++) {
        if (laid!.id[i]! < 0 || laid!.id[i]! >= laid!.sides || laid!.loop[i] !== li || !ks.includes(laid!.k[i]!)) continue;
        place(S.f, mode, cloud.p, i, q);
        if (cs.some((p) => Math.hypot(p[0] - q[0]!, p[1] - q[1]!) < cloud.round)) continue;
        const a = Math.min(cap, loopD(old, q[0]!, q[1]!)), b = Math.min(cap, loopD(now, q[0]!, q[1]!));
        before += a * a; after += b * b; count++;
      }
      if (after - before > room * room * count + 1e-12) return false;
      for (const p of old.sam) moved = Math.max(moved, loopD(now, p[0], p[1]));
      for (const p of now.sam) moved = Math.max(moved, loopD(old, p[0], p[1]));
      if (moved > Math.max(3 * tol, 2 * cloud.round)) return false;
      told.add(id);
      const snap: Snap = { id, kind, what: what.map(near6), moved, on: true };
      if (c.off.has(id)) { c.snaps.push({ ...snap, on: false, off: "person" }); return false; }
      if (c.far.has(id)) { c.snaps.push({ ...snap, on: false, off: "far" }); return false; }
      S = t; G = g; laid = layOn(S, G, cloud, cap, src.levels); c.snaps.push(snap);
      return true;
    };
    const lineAt = (t: State, a: number, P: V2, w: number): Prim => { const q = blank(0); q.a = a; q.w = w; q.d = newVar(t.V, -Math.sin(a) * P[0] + Math.cos(a) * P[1], w); return q; };
    const failed = new Set<string>();
    for (let li = 0; li < S.L.length; li++) {
      if (S.L[li]!.ring) continue;
      for (let guard = 0, k = 0; k < S.L[li]!.p.length && guard < 200; guard++) {
        const l = S.L[li]!, g = G.L[li]!, m = l.p.length, q = l.p[k]!, A = g.pts[k]!, B = g.pts[(k + 1) % m]!, kb = (k + m - 1) % m, ka = (k + 1) % m, prev = l.p[kb]!, next = l.p[ka]!;
        const chord = Math.hypot(B[0] - A[0], B[1] - A[1]), way = Math.atan2(B[1] - A[1], B[0] - A[0]), mark = q.t + ":" + near6(A[0]) + ":" + near6(A[1]) + ":" + near6(B[0]) + ":" + near6(B[1]);
        let done = false;
        if (failed.has(mark)) { k++; continue; } // (this very side was tried and left as it is)
        if (q.t === 2 && m > 1 && chord > 1e-6) {
          const row = curveRow(g, k), lim = 3 * tol;
          let off = 0;
          for (const p of row) off = Math.max(off, segDist(A, B, p[0], p[1]));
          if (off <= lim) done = trial("straight", li, [k], "s" + k, [chord], 0.5 * tol, k, (t) => { t.L[li]!.p[k] = lineAt(t, way, A, chord); return true; });
          if (!done && row.length >= 5) {
            const flat: number[] = [];
            for (const p of row) flat.push(p[0], p[1]);
            const fit = fitCircle2(flat), mid = row[row.length >> 1]!;
            if (fit && fit.r < 20 * chord && row.every((p) => Math.abs(Math.hypot(p[0] - fit.c[0], p[1] - fit.c[1]) - fit.r) <= lim)) {
              const turn = (mid[0] - A[0]) * (B[1] - mid[1]) - (mid[1] - A[1]) * (B[0] - mid[0]) > 0 ? 1 : -1;
              let sw = turn * (Math.atan2(B[1] - fit.c[1], B[0] - fit.c[0]) - Math.atan2(A[1] - fit.c[1], A[0] - fit.c[0]));
              sw -= TAU * Math.floor(sw / TAU);
              done = trial("round", li, [k], "s" + k, [fit.r], 0.5 * tol, k, (t) => { const o = blank(1); o.turn = turn; o.sweep = sw; o.w = fit.r * sw; o.x = newVar(t.V, fit.c[0], o.w); o.y = newVar(t.V, fit.c[1], o.w); o.r = newVar(t.V, fit.r, o.w); t.L[li]!.p[k] = o; return true; });
            }
          }
        } else if (q.t === 1 && rough && m >= 3 && chord > 1e-6) {
          const E = g.e[k]!, r = E[2]!, a0 = Math.atan2(A[1] - E[1]!, A[0] - E[0]!);
          let sw = q.turn * (Math.atan2(B[1] - E[1]!, B[0] - E[0]!) - a0);
          sw -= TAU * Math.floor(sw / TAU);
          const sag = r * (1 - Math.cos(sw / 2)), lines = prev.t === 0 && next.t === 0 && prev !== next, across = lines ? Math.abs(Math.sin(prev.a - next.a)) : 0;
          const lean = (o: Prim): number => Math.abs(Math.sin(o.a - way));
          if (lines && m >= 4 && across > 0.3 && sw < 2.6 && lean(prev) > 0.34 && lean(next) > 0.34 && r <= 2 * cloud.round) // an arc rounding a corner no wider than a scan rounds one: the corner
            done = trial("straight", li, [k], "c" + k, [r], 0, -1, (t) => { const o = t.L[li]!; o.p.splice(k, 1); o.c0.splice(k, 1); return true; });
          else if (!(lines && across > 0.3) && sw < 3.6 && (sag <= 3 * tol || chord <= 3 * cloud.round)) { // (never an arc in a corner: that would be a chamfer nobody drew) // a side bent by a lump, or the rounded end of a tip: straight, through the top of the arc where its neighbours can be drawn on to meet it
            const top: V2 = [E[0]! + r * Math.cos(a0 + (q.turn * sw) / 2), E[1]! + r * Math.sin(a0 + (q.turn * sw) / 2)], on = lines && lean(prev) > 0.34 && lean(next) > 0.34 ? top : A;
            done = trial("straight", li, [k], "s" + k, [chord], 0.5 * tol, k, (t) => { t.L[li]!.p[k] = lineAt(t, way, on, chord); return true; });
          }
        } else if (q.t === 0 && next.t === 0 && next !== q && m >= 4) {
          const C = g.pts[(k + 2) % m]!, turn = Math.abs(wrap(next.a - q.a, TAU)), far = segDist(A, C, B[0], B[1]), len = Math.hypot(C[0] - A[0], C[1] - A[1]);
          const axis = mode === 1 && Math.abs(A[0]) < 1e-9 !== Math.abs(C[0]) < 1e-9 && Math.abs(B[0]) < 1e-9; // (a side along the axis and one leaving it are never one side)
          if (!axis && len > 1e-6 && turn <= (rough ? 2 * ang + 2 * RAD : ang) && far <= (rough ? 2 : 1) * tol)
            done = trial("straight", li, [k, ka], "s" + k + ":on", [len], 0.5 * tol, ka < k ? k - 1 : k, (t) => { const o = t.L[li]!; o.p[k] = lineAt(t, Math.atan2(C[1] - A[1], C[0] - A[0]), A, len); o.p.splice(ka, 1); o.c0.splice(ka, 1); return true; });
        }
        if (done) k = Math.max(0, k - 1); else { failed.add(mark); k++; }
      }
    }
    if (told.size) { R0 = clone(S); REF = G; }
  }
  const eRef = cloud && laid ? laidError(S, G, cloud, laid) : null, rough = !!cloud && cloud.rough;
  let eNow = eRef;
  /** Whether the mesh allows the drawing as `e` measures it: no side stands further from its points than it did as it came by more than `room` (root mean square), nor the whole by more than
   * 0.7 of that. */
  const allowed = (e: Float64Array, room: number): boolean => {
    if (!laid || !eRef || !eNow) return true;
    // (on a rough mesh the room is no more than the mesh leaves: where the drawing as it came lies in the mesh as near as its grain, a finely grained true part, a side is not moved off its
    // points by several times that grain because the person's allowance is wide; on a scan, lumpy and swollen, the drawing lies a good way off as it is and the allowance stands)
    const last = e.length - 1, rr = rough ? Math.min(room * room, Math.max((4 * eRef[last]!) / laid.cnt[last]!, (room * room) / 9)) : room * room;
    for (let i = 0; i < last; i++) if (laid.cnt[i]! >= 4 && e[i]! > eNow[i]! + 1e-12 && e[i]! - eRef[i]! > rr * laid.cnt[i]!) return false;
    return e[last]! <= eNow[last]! + 1e-12 || e[last]! - eRef[last]! <= 0.49 * rr * laid.cnt[last]!;
  };
  /** Whether a side the mesh shows too little of to judge was changed from drawing a to drawing b. */
  const blind = (a: Geo, b: Geo): boolean => {
    if (!laid) return false;
    for (let li = 0; li < S.L.length; li++) {
      const ga = a.L[li]!, gb = b.L[li]!, at = laid.at[li]!;
      if (isRing(ga.out) && isRing(gb.out)) { if (laid.cnt[at]! < 4 && (Math.abs(ga.out.c[0] - gb.out.c[0]) > 1e-9 || Math.abs(ga.out.c[1] - gb.out.c[1]) > 1e-9 || Math.abs(ga.out.r - gb.out.r) > 1e-9)) return true; continue; }
      for (let k = 0; k < ga.pts.length; k++) if (laid.cnt[at + k]! < 4) for (let j = 1; j < 6; j++) if (Math.abs(ga.f[6 * k + j]! - gb.f[6 * k + j]!) > 1e-9) return true;
    }
    for (let j = 0; j < a.z.length; j++) if (laid.cnt[laid.sides + j]! < 4 && Math.abs(a.z[j]! - b.z[j]!) > 1e-9) return true;
    return false;
  };
  const seen = cloud && laid ? (f: Frame, room: number): boolean => { const e = laidError(S, G, cloud, laid!, f), ok = allowed(e, room); if (ok) eNow = e; return ok; } : null;
  /** Whether a direction is exactly one of the main ones (either way along it). */
  const aligned = (v: V3): boolean => refs.some((r) => (v[0] === r[0] && v[1] === r[1] && v[2] === r[2]) || (v[0] === -r[0] && v[1] === -r[1] && v[2] === -r[2]));
  /** A change of numbers that moves nothing (the same part said from another origin or turned another way): made to the drawing and to the drawing as it came alike. */
  const both = (fn: (s: State) => void): void => { fn(S); fn(R0); G = rebuild(S); REF = rebuild(R0); };
  const mirrored = (t: State, g: Geo): boolean => {
    for (const ax of [0, 1]) {
      const pr = t.mir[ax];
      if (!pr) continue;
      for (let i = 0; i < t.L.length; i++) {
        const a = g.L[i]!, b = g.L[pr.lp[i]!]!;
        if (isRing(a.out) && isRing(b.out)) { if (Math.abs(a.out.c[ax]! + b.out.c[ax]!) > 1e-7 || Math.abs(a.out.c[1 - ax]! - b.out.c[1 - ax]!) > 1e-7 || Math.abs(a.out.r - b.out.r) > 1e-7) return false; continue; }
        const n = a.pts.length;
        for (let k = 0; k < n; k++) { const p = a.pts[k]!, q = b.pts[(((pr.cs[i]! - k) % n) + n) % n]!; if (Math.abs(p[ax]! + q[ax]!) > 1e-7 || Math.abs(p[1 - ax]! - q[1 - ax]!) > 1e-7) return false; }
      }
    }
    return true;
  };
  /** One snap tried: made on a copy, drawn, measured. It is kept when the outline can still be drawn, the mirrors made before still hold, and the surface stands within `within` of where it came. */
  const attempt = (kind: SnapKind, rest: string, fn: (t: State) => boolean, what: (t: State, g: Geo, val: Float64Array) => number[], holds?: (t: State, g: Geo) => boolean): boolean => {
    const id = kind + ":" + pre + rest, t = clone(S);
    if (!fn(t)) return false;
    const g = rebuild(t);
    if (!g.ok || !mirrored(t, g) || (holds && !holds(t, g))) return false;
    const own = moveOf(G, g), tot = moveOf(REF, g);
    if (own < 1e-9) { S = t; G = g; return true; } // (it was so already: the tie is kept, there is nothing to tell)
    const snap: Snap = { id, kind, what: what(t, g, valuesOf(t.V)).map(near6), moved: own, on: true };
    if (tot > (laid ? 3 : 2) * tol) return false;
    if (c.off.has(id)) { c.snaps.push({ ...snap, on: false, off: "person" }); return false; }
    // (with the mesh laid against the drawing it is the mesh that says how far is too far: a side may move three times what is allowed from where the fitter had it, as long as it then stands
    // no further than allowed from where the mesh has it; a side the mesh shows nothing of is held by how far it moved, as without a mesh)
    const e = cloud && laid ? laidError(t, g, cloud, laid) : null;
    // (on a clean mesh what the person allowed is the rule, as it was: a snap is made when it moves the drawing no further than that, and only then; a rough mesh is asked instead, and may allow a larger one or forbid a smaller)
    if (c.far.has(id) || (e && rough ? !allowed(e, tol) || (tot > tol * (1 + 1e-9) && blind(REF, g)) : tot > tol * (1 + 1e-9))) { c.snaps.push({ ...snap, on: false, off: "far" }); return false; }
    S = t; G = g; c.snaps.push(snap);
    if (e) eNow = e;
    return true;
  };
  const sideKey = (li: number, k: number): string => S.L[li]!.key + ":s" + k;
  const emit = (f: Frame): Recipe | null => (make ? make(f, spread(G.L.map((g) => g.out)), G.z) : null);

  // --- the frame: z made one of the main directions
  const box = (): { pts: V3[]; piv: V3 } => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const g of REF.L) { if (!g.sam.length) continue; const q = boxOf(g); b[0] = Math.min(b[0]!, q[0]); b[1] = Math.min(b[1]!, q[1]); b[2] = Math.max(b[2]!, q[2]); b[3] = Math.max(b[3]!, q[3]); }
    const pts: V3[] = [];
    if (mode) { for (const x of [-b[2]!, b[2]!]) for (const y of [-b[2]!, b[2]!]) for (const z of [b[1]!, b[3]!]) pts.push([x, y, z]); return { pts, piv: [0, 0, (b[1]! + b[3]!) / 2] }; }
    const z0 = src.span ? src.span[0] : REF.z.length ? Math.min(...REF.z) : 0, z1 = src.span ? src.span[1] : REF.z.length ? Math.max(...REF.z) : 0;
    for (const x of [b[0]!, b[2]!]) for (const y of [b[1]!, b[3]!]) for (const z of [z0, z1]) pts.push([x, y, z]);
    return { pts, piv: [(b[0]! + b[2]!) / 2, (b[1]! + b[3]!) / 2, (z0 + z1) / 2] };
  };
  {
    const t = nearAxis(S.f.z, refs);
    if (t.angle <= ang && !aligned(S.f.z)) {
      const { pts, piv } = box(), f1 = turned(S.f, piv, S.f.z, t.to);
      f1.z = t.to; f1.x = unit(sub(f1.x, mul(f1.z, dot(f1.x, f1.z)))); f1.y = cross(f1.z, f1.x);
      S.f = frameSnap(c, "upright:" + pre + "frame:z", S.f, f1, pts, [t.angle / RAD], emit, tol, Infinity, seen);
    }
  }
  // --- the drawing turned so that its longest family of lines runs along x (nothing moves: the frame turns with it), then x made a main direction if it is near one
  let led = false;
  if (!mode) {
    // which way the drawing is best read: along one of its families of lines, or halfway between the two longest (a key, a diamond), or as it came. The way that shows the most mirrors wins, then
    // the one with the most line along the axes, then the first of these.
    const lines: { a: number; w: number }[] = [], ways: number[] = [];
    for (const l of S.L) for (const q of l.p) if (q.t === 0) lines.push({ a: wrap(q.a, Math.PI / 2), w: q.w });
    const total = lines.reduce((s, q) => s + q.w, 0), share = (phi: number): number => lines.reduce((s, q) => s + (Math.abs(wrap(q.a - phi, Math.PI / 2)) <= ang ? q.w : 0), 0) / (total || 1);
    const fams = lines.map((q) => { let sum = 0, wt = 0; for (const o of lines) { const d = wrap(o.a - q.a, Math.PI / 2); if (Math.abs(d) <= ang) { sum += o.w * d; wt += o.w; } } return { a: wrap(q.a + sum / wt, Math.PI / 2), w: wt }; }).sort((a, b) => b.w - a.w || Math.abs(a.a) - Math.abs(b.a));
    const put = (a: number): void => { if (!ways.some((o) => Math.abs(wrap(o - a, Math.PI / 2)) < Math.max(ang / 2, 1e-6))) ways.push(a); };
    for (const q of fams) if (ways.length < 4) put(q.a);
    if (ways.length > 1) { const mid = ways[0]! + wrap(ways[1]! - ways[0]!, Math.PI / 2) / 2; put(wrap(mid, Math.PI / 2)); put(wrap(mid + Math.PI / 4, Math.PI / 2)); }
    if (!ways.some((o) => Math.abs(o) < 1e-9)) ways.push(0);
    let phi = 0, most = -1;
    for (const a of ways) { const t = clone(S); turnDrawing(t, a); const g = rebuild(t), sc = g.ok ? (c.k.mirror ? mirrorsOf(t, g, tol) : 0) + share(a) : -1; if (sc > most + 0.15 || (sc > most - 0.15 && Math.abs(a) < Math.abs(phi) - 1e-9)) { most = Math.max(sc, most); phi = a; } } // (of ways about as good, the one nearest how it came)
    led = lines.length > 0 || most >= 1;
    if (Math.abs(phi) > 1e-12) both((s) => turnDrawing(s, phi));
    if (aligned(S.f.z)) {
      const t = nearAxis(S.f.x, refs);
      if (!aligned(S.f.x)) {
        if (!led) { const phi = Math.atan2(dot(cross(S.f.x, t.to), S.f.z), dot(S.f.x, t.to)); both((s) => turnDrawing(s, phi)); S.f.x = t.to; S.f.y = cross(S.f.z, t.to); } // (all circles: any x says the same part)
        else if (t.angle <= ang) { const { pts, piv } = box(), f1 = turned(S.f, piv, S.f.x, t.to); f1.x = t.to; f1.z = S.f.z; f1.y = cross(f1.z, f1.x); S.f = frameSnap(c, "upright:" + pre + "frame:x", S.f, f1, pts, [t.angle / RAD], emit, tol, Infinity, seen); }
      }
    }
  } else if (aligned(S.f.z) && !(aligned(S.f.x) && aligned(S.f.y))) { const i = refs.findIndex((r) => Math.abs(dot(r, S.f.z)) > 0.5), x = refs[(i + 1) % 3]!; S.f.x = [x[0], x[1], x[2]]; S.f.y = cross(S.f.z, S.f.x); } // (a turned part looks the same from every side)

  // --- touching: a line that runs into an arc, or an arc into an arc, nearly smoothly, made to do so exactly (and kept so through everything after)
  const touchAt = (t: State, g: Geo, li: number, k: number): number => { // sets the flags at corner k; gives back the angle of the corner there
    const l = t.L[li]!, n = l.p.length, ia = (k + n - 1) % n, A = l.p[ia]!, B = l.p[k]!, ea = g.L[li]!.e[ia]!, eb = g.L[li]!.e[k]!, P = g.L[li]!.pts[k]!;
    const way = (q: Prim, e: number[]): V2 => { if (q.t === 0) return [Math.cos(q.a), Math.sin(q.a)]; const rx = P[0] - e[0]!, ry = P[1] - e[1]!, r = Math.hypot(rx, ry) || 1; return [(-q.turn * ry) / r, (q.turn * rx) / r]; };
    const u = way(A, ea), v = way(B, eb), turn = Math.atan2(Math.abs(u[0] * v[1] - u[1] * v[0]), u[0] * v[0] + u[1] * v[1]);
    if (A.t === 1 && B.t === 1) { const d = Math.hypot(eb[0]! - ea[0]!, eb[1]! - ea[1]!), out = Math.abs(d - ea[2]! - eb[2]!) <= Math.abs(d - Math.abs(ea[2]! - eb[2]!)) ? 1 : -1; A.t1 = out; B.t0 = out; }
    else if (A.t === 1) A.t1 = eb[0]! * ea[0]! + eb[1]! * ea[1]! - eb[2]! < 0 ? -1 : 1;
    else B.t0 = ea[0]! * eb[0]! + ea[1]! * eb[1]! - ea[2]! < 0 ? -1 : 1;
    return turn;
  };
  for (let li = 0; li < S.L.length; li++) {
    const l = S.L[li]!, n = l.p.length;
    if (l.ring || n < 2) continue;
    for (let k = 0; k < n; k++) {
      const A = l.p[(k + n - 1) % n]!, B = l.p[k]!;
      if (A.t === 2 || B.t === 2 || (A.t === 0 && B.t === 0) || (B.t === 1 && B.t0) || (n === 2 && k === 1 && A.t === 1 && B.t === 1)) continue;
      const turn = touchAt(clone(S), G, li, k);
      if (turn > ang + 1e-12) continue;
      attempt("tangent", l.key + ":c" + k, (t) => { touchAt(t, G, li, k); return true; }, () => [turn / RAD]);
    }
  }

  // --- directions: along the drawing's axes, at round angles, alike
  /** Side k of outline li made to run the way `a`, turned about its middle. */
  const aim = (t: State, li: number, k: number, a: number): void => {
    const q = t.L[li]!.p[k]!, P = G.L[li]!.pts, A = P[k]!, B = P[(k + 1) % P.length]!;
    q.a = a; q.held = true; t.V.v[q.d] = (-Math.sin(a) * (A[0] + B[0])) / 2 + (Math.cos(a) * (A[1] + B[1])) / 2;
  };
  const eachLine = (fn: (li: number, k: number, q: Prim, len: number) => void): void => {
    for (let li = 0; li < S.L.length; li++) for (let k = 0; k < S.L[li]!.p.length; k++) {
      const q = S.L[li]!.p[k]!, P = G.L[li]!.pts;
      if (q.t === 0 && !S.L[li]!.ring) fn(li, k, q, Math.hypot(P[(k + 1) % P.length]![0] - P[k]![0], P[(k + 1) % P.length]![1] - P[k]![1]));
    }
  };
  /** Whether a line may be turned by `d`: the angle knob allows it, or its ends move less than the mesh's own roughness (a short side's direction is not known better than that). */
  const mayTurn = (d: number, len: number): boolean => Math.abs(d) <= ang + 1e-12 || (len / 2) * Math.abs(Math.sin(d)) <= free;
  if (mode) eachLine((li, k, q) => { // a side along the axis is on it
    const P = G.L[li]!.pts, A = P[k]!, B = P[(k + 1) % P.length]!, off = Math.max(Math.abs(A[0]), Math.abs(B[0]));
    if (off > 2 * tol + 1e-6) return;
    attempt("coaxial", sideKey(li, k), (t) => { const a = Math.sin(q.a) < 0 ? -Math.PI / 2 : Math.PI / 2, o = t.L[li]!.p[k]!; o.a = a; o.held = true; return fixVar(t.V, o.d, 0); }, () => [0]);
  });
  if (mode) for (let li = 0; li < S.L.length; li++) for (let k = 0; k < S.L[li]!.p.length; k++) { // an arc about a point next to the axis is a ball's: its centre is on the axis
    const q = S.L[li]!.p[k]!;
    if (q.t === 1 && Math.abs(valuesOf(S.V)[q.x]!) <= 2 * tol + 1e-6 && Math.abs(valuesOf(S.V)[q.x]!) > 0) attempt("coaxial", sideKey(li, k) + ":x", (t) => {
      if (!fixVar(t.V, q.x, 0)) return false;
      if (cloud && laid && cloud.rough) { // (the radius was fitted with the centre off the axis: taken again from the mesh about the new centre)
        const id = laid.at[li]! + k, y = valuesOf(t.V)[q.y]!, p = new Float64Array(3), [root, sg] = rootOf(t.V, q.r);
        let sum = 0, cnt = 0;
        for (let i = 0; i < laid.id.length; i++) if (laid.id[i] === id && laid.core[i]) { place(S.f, mode, cloud.p, i, p); sum += Math.hypot(p[0]!, p[1]! - y); cnt++; }
        if (cnt >= 12 && !(t.V.fix[root]! === t.V.fix[root]!)) t.V.v[root] = (sg * sum) / cnt;
      }
      return true;
    }, () => [0]);
  }
  eachLine((li, k, q, len) => {
    if (q.held) return;
    const d = wrap(q.a, Math.PI / 2), to = q.a - d, level = Math.abs(Math.cos(to)) > 0.5;
    if (!mayTurn(d, len)) return;
    attempt(level === !mode ? "parallel" : "square", sideKey(li, k), (t) => { aim(t, li, k, to); return true; }, () => [Math.abs(d) / RAD]);
  });
  { // round angles (steps of 15 degrees) are a weaker guess than level and upright: two sides in five lie within 3 degrees of one by chance. They are taken only when the sides that are left
    // nearly all lie on one (a hexagon does, the flanks of a gear do not), and no looser than 2.5 degrees.
    const lax = Math.min(ang, 2.5 * RAD);
    let all = 0, fits = 0;
    eachLine((_li, _k, q, len) => { if (!q.held) { all += len; if (Math.abs(wrap(q.a, Math.PI / 12)) <= lax) fits += len; } });
    if (fits >= 0.75 * all) eachLine((li, k, q) => {
      if (q.held) return;
      const d = wrap(q.a, Math.PI / 12), to = q.a - d;
      if (Math.abs(d) <= lax && Math.abs(wrap(to, Math.PI / 2)) > 1e-9) attempt("round-number", sideKey(li, k) + ":a", (t) => { aim(t, li, k, to); return true; }, () => [((wrap(to, Math.PI) / RAD) + 180) % 180]);
    });
  }
  {
    const loose: { li: number; k: number; a: number; w: number }[] = [];
    eachLine((li, k, q, len) => { if (!q.held) loose.push({ li, k, a: wrap(q.a, Math.PI / 2), w: len }); });
    for (const cl of clusters(loose, (q) => q.a, ang)) {
      if (cl.length < 2) continue;
      let sum = 0, wt = 0;
      for (const q of cl) { sum += q.w * q.a; wt += q.w; }
      const to = sum / wt, h = cl[0]!, odd = cl.some((q) => Math.abs(Math.cos(S.L[q.li]!.p[q.k]!.a - S.L[h.li]!.p[h.k]!.a)) < 0.5);
      attempt(odd ? "square" : "parallel", sideKey(h.li, h.k) + ":with", (t) => { for (const q of cl) { const o = t.L[q.li]!.p[q.k]!; aim(t, q.li, q.k, o.a + (to - q.a)); } return true; }, () => [cl.length]);
    }
  }

  // --- mirror: the drawing (all its outlines) the same on both sides of a line along one of its axes
  const mirror = (t: State, ax: number, pr: Pairing): boolean => {
    const V = t.V, sx = ax ? 1 : -1, sy = ax ? -1 : 1, mir = (a: number): number => (ax ? Math.PI - a : -a);
    for (let i = 0; i < t.L.length; i++) {
      const j = pr.lp[i]!, li = t.L[i]!, lj = t.L[j]!, m = li.p.length;
      if (j < i) continue;
      if (li.ring) { const A = li.p[0]!, B = lj.p[0]!; if (!link(V, A.x, B.x, sx) || !link(V, A.y, B.y, sy) || !link(V, A.r, B.r, 1)) return false; continue; }
      for (let k = 0; k < m; k++) {
        const k2 = (((pr.cs[i]! - k - 1) % m) + m) % m, A = li.p[k]!, B = lj.p[k2]!;
        if (i === j && k2 < k) continue;
        if (A.t === 0) {
          if (A.held && B.held) { if (Math.abs(Math.sin(B.a - mir(A.a))) > 1e-9 || Math.cos(B.a - mir(A.a)) < 0) return false; }
          else if (A === B) aim(t, i, k, ax ? (Math.sin(A.a) < 0 ? -Math.PI / 2 : Math.PI / 2) : Math.cos(A.a) < 0 ? Math.PI : 0); // (a side across the mirror line is square to it)
          else if (A.held) aim(t, j, k2, mir(A.a));
          else if (B.held) aim(t, i, k, mir(B.a));
          else { const a = A.a + wrap(mir(B.a) - A.a, TAU) / 2; aim(t, i, k, a); aim(t, j, k2, mir(a)); }
          if (A === B) continue;
          const s = Math.sin(A.a) * sx * Math.sin(B.a) + Math.cos(A.a) * sy * Math.cos(B.a) < 0 ? -1 : 1;
          if (!link(V, A.d, B.d, s)) return false;
        } else if (A.t === 1) {
          if (!link(V, A.x, B.x, sx) || !link(V, A.y, B.y, sy) || !link(V, A.r, B.r, 1)) return false;
          if (A !== B && (!!A.t0 !== !!B.t1 || !!A.t1 !== !!B.t0)) { // held touching on one side only: on both
            const n = m;
            if (A.t0 || B.t1) { touchAt(t, G, i, k); touchAt(t, G, j, (k2 + 1) % n); }
            if (A.t1 || B.t0) { touchAt(t, G, i, (k + 1) % n); touchAt(t, G, j, k2); }
          }
        } else for (let u = 0; u < A.pts.length; u++) {
          const a = A.pts[u]!, b = B.pts[A.pts.length - 1 - u]!, x = (a[0] + sx * b[0]) / 2, y = (a[1] + sy * b[1]) / 2;
          A.pts[u] = [x, y]; B.pts[A.pts.length - 1 - u] = [sx * x, sy * y];
        }
      }
      for (let k = 0; k < m; k++) { const k2 = (((pr.cs[i]! - k) % m) + m) % m, a = li.c0[k]!, b = lj.c0[k2]!, x = (a[0] + sx * b[0]) / 2, y = (a[1] + sy * b[1]) / 2; li.c0[k] = [x, y]; lj.c0[k2] = [sx * x, sy * y]; }
    }
    t.mir[ax] = pr;
    return true;
  };
  if (c.k.mirror) for (const ax of mode ? [1] : [0, 1]) {
    const at = bigOf(S, G);
    if (at < 0) break;
    const b = boxOf(G.L[at]!), rough = pairingOf(S, G, ax, (b[ax]! + b[ax + 2]!) / 2, 6 * tol + 1e-6), fine = rough && pairingOf(S, G, ax, rough.a, 4 * tol + 1e-6);
    if (!fine) continue;
    const kept = clone(R0), was = clone(S);
    both((s) => shiftDrawing(s, ax, fine.a));
    if (attempt("mirror", names[ax]!, (t) => mirror(t, ax, fine), () => [S.L.length])) S.datum[ax] = true;
    else { R0 = kept; S = was; G = rebuild(S); REF = rebuild(R0); } // (not made: the origin stays where it was)
  }

  // --- the datum: nought put where sizes are read from (the mirror line; else the centre of a round outline; else the lowest straight edge), so that a distance from it is a size of the part
  for (const ax of mode ? [1] : [0, 1]) {
    if (S.datum[ax]) continue;
    const at = bigOf(S, G);
    if (at < 0) break;
    const g = G.L[at]!, l = S.L[at]!;
    let a = NaN;
    if (isRing(g.out)) a = g.out.c[ax]!;
    else {
      const b = boxOf(g);
      for (let k = 0; k < l.p.length; k++) { const q = l.p[k]!; if (q.t === 0 && q.held && Math.abs(ax ? Math.sin(q.a) : Math.cos(q.a)) < 1e-12) { const v = g.pts[k]![ax]!; if (v <= b[ax]! + 1e-6 && !(v >= a)) a = v; } }
    }
    if (a !== a && mode) a = boxOf(g)[1]; // (a turned part with no flat end: heights are read from its lowest point)
    if (a !== a) continue;
    both((s) => { shiftDrawing(s, ax, a); s.datum[ax] = true; });
  }
  if (mode) S.datum[0] = true;
  if (S.z.length && src.levels) { const low = Math.min(...G.z); if (Math.abs(low) > 0) both((s) => { for (const i of s.z) s.V.v[i]! -= low; s.f.o = add(s.f.o, mul(s.f.z, low)); }); }

  // --- things that are alike made the same: sides on one line, levels, centres, radii
  const rootNow = (i: number): number => rootOf(S.V, i)[0];
  const fresh = <T>(items: T[], v: (t: T) => number): T[] => { const seen = new Set<number>(); return items.filter((t) => { const r = rootNow(v(t)); if (seen.has(r) || S.V.fix[r]! === S.V.fix[r]!) return false; seen.add(r); return true; }); };
  {
    const lines: { li: number; k: number; a: number; u: number; d: number; s: number }[] = [], val = valuesOf(S.V);
    eachLine((li, k, q) => { const a = wrap(q.a + 0.25, Math.PI) - 0.25, s = Math.cos(q.a - a) < 0 ? -1 : 1; lines.push({ li, k, a, u: s * val[q.d]!, d: q.d, s }); });
    for (const fam of clusters(lines, (q) => q.a, 1e-9)) for (const cl of clusters(fam, (q) => q.u, tol)) {
      const f = fresh(cl, (q) => q.d);
      if (f.length > 1) attempt("level", sideKey(f[0]!.li, f[0]!.k), (t) => f.every((q) => link(t.V, f[0]!.d, q.d, f[0]!.s * q.s)), () => [f.length]);
    }
  }
  if (src.levels) for (const cl of clusters(S.z.map((v, i) => ({ v, i })), (q) => G.z[q.i]!, tol)) {
    const f = fresh(cl, (q) => q.v);
    if (f.length > 1) attempt("level", "slab" + (f[0]!.i >> 1) + ":z" + (f[0]!.i & 1), (t) => f.every((q) => link(t.V, f[0]!.v, q.v, 1)), (_t, g) => [g.z[f[0]!.i]!, f.length]);
  }
  interface Round { li: number; k: number; key: string; q: Prim; ring: boolean }
  const rounds = (all = false): Round[] => {
    const out: Round[] = [], inPat = new Set<number>();
    for (const q of S.pats) for (const m of q.members) inPat.add(m);
    for (let li = 0; li < S.L.length; li++) for (let k = 0; k < S.L[li]!.p.length; k++) { const q = S.L[li]!.p[k]!, l = S.L[li]!; if (q.t === 1 && (all || !inPat.has(li))) out.push({ li, k, key: l.ring ? l.key : sideKey(li, k), q, ring: l.ring }); }
    return out;
  };
  /** Whether a round's centre has a place of its own to give: always when nothing holds it; along the slot for the end of a slot; along the line for an arc held touching one line only.
   * (An arc held touching on both sides, a fillet, has its centre from its neighbours.) */
  const loose = (o: Round): boolean => {
    if (!o.q.t0 && !o.q.t1) return true;
    const l = S.L[o.li]!, n = l.p.length;
    return slotAt(l, o.k) || (!o.q.t0 !== !o.q.t1 && l.p[(o.k + (o.q.t0 ? n - 1 : 1)) % n]!.t === 0);
  };
  /** Whether the held arcs among these sit where their numbers say, along the axes given: a held arc is kept touching, so a tie that asks it off its line would be told but not true. */
  const seated = (items: Round[], axes: number[]) => (t: State, g: Geo): boolean => { const val = valuesOf(t.V); return items.every((o) => (!o.q.t0 && !o.q.t1) || axes.every((ax) => Math.abs(g.L[o.li]!.e[o.k]![ax]! - val[ax ? o.q.y : o.q.x]!) < 1e-7)); };
  {
    const val = valuesOf(S.V), items = rounds().filter(loose).sort((a, b) => b.q.w - a.q.w), used = new Set<Round>();
    for (const h of items) {
      if (used.has(h)) continue;
      const cl = items.filter((o) => !used.has(o) && Math.hypot(val[o.q.x]! - val[h.q.x]!, val[o.q.y]! - val[h.q.y]!) <= tol);
      for (const o of cl) used.add(o);
      if (cl.length > 1 && cl.some((o) => rootNow(o.q.x) !== rootNow(h.q.x) || rootNow(o.q.y) !== rootNow(h.q.y))) attempt("coaxial", cl.map((o) => o.key).sort()[0]!, (t) => cl.every((o) => link(t.V, h.q.x, o.q.x, 1) && link(t.V, h.q.y, o.q.y, 1)), () => [cl.length], seated(cl, [0, 1]));
    }
  }
  for (const ax of [0, 1]) { // centres lined up along x or along y; on the datum when nearly there
    const v = (o: Round): number => (ax ? o.q.y : o.q.x), val = valuesOf(S.V);
    for (const cl of clusters(fresh(rounds().filter(loose), v), (o) => val[v(o)]! * rootOf(S.V, v(o))[1], tol)) {
      const h = cl[0]!, zero = S.datum[ax] && cl.some((o) => Math.abs(val[v(o)]!) <= tol);
      if (cl.length < 2 && !zero) continue;
      const sg = (o: Round): number => rootOf(S.V, v(o))[1];
      attempt("level", h.key + ":" + names[ax], (t) => cl.every((o) => link(t.V, v(h), v(o), sg(h) * sg(o))) && (!zero || fixVar(t.V, v(h), 0)), () => [cl.length], seated(cl, [ax]));
    }
  }
  {
    // (like with like: holes with holes, bosses with bosses, arcs with arcs: a rounded corner as wide as a hole says nothing about either)
    const val = valuesOf(S.V), items = fresh(rounds().filter((o) => !slotAt(S.L[o.li]!, o.k)), (o) => o.q.r), sort = (o: Round): number => (o.ring ? (S.L[o.li]!.hole ? 2 : 1) : 0);
    for (const cl of [0, 1, 2].flatMap((w) => clusters(items.filter((o) => sort(o) === w), (o) => val[o.q.r]!, tol))) {
      if (cl.length < 2) continue;
      const h = cl[0]!;
      attempt("same-size", h.key + ":r", (t) => cl.every((o) => link(t.V, h.q.r, o.q.r, 1)), (_t, _g, v) => [(h.ring ? 2 : 1) * v[h.q.r]!, cl.length]);
    }
  }

  // --- patterns: like holes evenly round a centre, or evenly along a line
  if (c.k.repeat) {
    const groups = new Map<string, number[]>();
    for (let li = 0; li < S.L.length; li++) { const l = S.L[li]!; if (!l.ring) continue; const key = l.slab + ":" + rootNow(l.p[0]!.r), g = groups.get(key); if (g) g.push(li); else groups.set(key, [li]); }
    for (const all of groups.values()) {
      if (all.length < 3 || all.length > 120) continue;
      const left = new Set(all), at = (li: number): V2 => (G.L[li]!.out as { c: V2 }).c, wOf = (m: number[]): number => m.reduce((s, li) => s + S.L[li]!.p[0]!.w, 0);
      // round a centre: nought (when it is a centre), the centres of other rounds, the middle of the holes themselves
      const centres: { x: number; y: number; c: V2 }[] = [];
      if (S.datum[0] && S.datum[1]) centres.push({ x: -1, y: -1, c: [0, 0] });
      for (const o of rounds()) if (!left.has(o.li) && loose(o) && centres.length < 12) { const e = G.L[o.li]!.e[o.k]!; if (!centres.some((q) => Math.hypot(q.c[0] - e[0]!, q.c[1] - e[1]!) < 1e-9)) centres.push({ x: o.q.x, y: o.q.y, c: [e[0]!, e[1]!] }); }
      centres.push({ x: -2, y: -2, c: [0, 0] });
      for (const ce of centres) {
        const own = ce.x === -2, mem = [...left];
        if (mem.length < 3) break;
        if (own) { ce.c = [mem.reduce((s, li) => s + at(li)[0], 0) / mem.length, mem.reduce((s, li) => s + at(li)[1], 0) / mem.length]; }
        for (const ringOf of clusters(mem, (li) => Math.hypot(at(li)[0] - ce.c[0], at(li)[1] - ce.c[1]), 2 * tol)) {
          const n = ringOf.length;
          if (n < 3 || (own && n !== mem.length)) continue;
          const pol = ringOf.map((li) => ({ li, rho: Math.hypot(at(li)[0] - ce.c[0], at(li)[1] - ce.c[1]), phi: Math.atan2(at(li)[1] - ce.c[1], at(li)[0] - ce.c[0]) })).sort((a, b) => a.phi - b.phi);
          const R = pol.reduce((s, q) => s + q.rho, 0) / n, a0 = pol[0]!.phi + pol.reduce((s, q, i) => s + wrap(q.phi - pol[0]!.phi - (TAU * i) / n, TAU), 0) / n;
          if (R < 2 * tol || pol.some((q, i) => Math.hypot(at(q.li)[0] - ce.c[0] - R * Math.cos(a0 + (TAU * i) / n), at(q.li)[1] - ce.c[1] - R * Math.sin(a0 + (TAU * i) / n)) > 2 * tol)) continue;
          const members = pol.map((q) => q.li), w = wOf(members), key = S.L[Math.min(...members)]!.key;
          const done = attempt("repeat-round", key, (t) => {
            const x = ce.x >= 0 ? ce.x : newVar(t.V, ce.c[0], w), y = ce.y >= 0 ? ce.y : newVar(t.V, ce.c[1], w);
            if (ce.x === -1) { fixVar(t.V, x, 0); fixVar(t.V, y, 0); }
            const a = newVar(t.V, a0, w), step = Math.PI / n, on = Math.abs(ce.c[0]) + Math.abs(ce.c[1]) < 1e-7;
            if (on && t.mir[1]) fixVar(t.V, a, a0 - wrap(a0, step)); else if (on && t.mir[0]) fixVar(t.V, a, a0 - wrap(a0 - Math.PI / 2, step)); // (a pattern on the mirror line sits evenly across it)
            t.pats.push({ kind: 0, x, y, R: newVar(t.V, R, w), a, ang: 0, n, members });
            return true;
          }, (t, _g, v) => [n, 2 * v[t.pats[t.pats.length - 1]!.R]!]);
          if (done) for (const li of members) left.delete(li);
        }
      }
      // along a line: the longest run of holes one pitch apart, again and again
      for (let round = 0; round < 8 && left.size >= 3; round++) {
        const mem = [...left];
        let run: number[] = [];
        for (const i of mem) for (const j of mem) {
          const px = at(j)[0] - at(i)[0], py = at(j)[1] - at(i)[1];
          if (i === j || Math.hypot(px, py) < 4 * tol + 1e-6) continue;
          const chain = [i, j];
          for (const dir of [1, -1]) for (;;) {
            const end = at(dir > 0 ? chain[chain.length - 1]! : chain[0]!), next = mem.find((o) => !chain.includes(o) && Math.hypot(at(o)[0] - end[0] - dir * px, at(o)[1] - end[1] - dir * py) <= 2 * tol);
            if (next === undefined) break;
            if (dir > 0) chain.push(next); else chain.unshift(next);
          }
          if (chain.length > run.length) run = chain;
        }
        const n = run.length;
        if (n < 3) break;
        let mx = 0, my = 0, ux = 0, uy = 0, den = 0;
        for (const li of run) { mx += at(li)[0] / n; my += at(li)[1] / n; }
        run.forEach((li, i) => { const t = i - (n - 1) / 2; ux += t * (at(li)[0] - mx); uy += t * (at(li)[1] - my); den += t * t; });
        const pitch = Math.hypot(ux, uy) / den, way = Math.atan2(uy, ux), w = wOf(run), key = S.L[Math.min(...run)]!.key;
        const lay = (angle: number) => (t: State): boolean => {
          const x = newVar(t.V, mx, w), y = newVar(t.V, my, w);
          if (t.mir[0] && Math.abs(mx) <= 2 * tol) fixVar(t.V, x, 0);
          if (t.mir[1] && Math.abs(my) <= 2 * tol) fixVar(t.V, y, 0);
          t.pats.push({ kind: 1, x, y, R: newVar(t.V, pitch, w), a: -1, ang: angle, n, members: run });
          return true;
        };
        const what = (t: State, _g: Geo, v: Float64Array): number[] => [n, v[t.pats[t.pats.length - 1]!.R]!];
        const square = way - wrap(way, Math.PI / 2);
        if ((Math.abs(way - square) <= ang && attempt("repeat-row", key, lay(square), what)) || attempt("repeat-row", key, lay(way), what)) for (const li of run) left.delete(li); else break;
      }
    }
  }

  // --- round numbers: diameters of holes and of turned steps, radii of arcs, distances from the datum (whole widths where the drawing is mirrored), levels, pitches
  const step = c.k.size;
  if (step > 0) {
    /** The number behind variable v made round, read `times` over (a diameter for a radius, a whole width for a half). */
    // (sizes that are one, four holes of one radius, share a number, and each of them would ask to round it under its own name: what the person turned off under the first name stays off for
    // that number, or the second would round all four, the first with them, and turning it off would change nothing)
    const refused = new Set<number>();
    const roundVar = (rest: string, v: number, times: number, size = false, holds?: (t: State, g: Geo) => boolean): void => {
      const [r] = rootOf(S.V, v);
      if (S.V.fix[r]! === S.V.fix[r]! || refused.has(r)) return;
      const now = valuesOf(S.V)[v]!, to = roundTo(times * now, step, times * tol);
      if (to === null || (size && to <= 0)) return;
      if (c.off.has("round-number:" + pre + rest)) refused.add(r);
      attempt("round-number", rest, (t) => fixVar(t.V, v, to / times), () => [Math.abs(to)], holds);
    };
    for (const o of rounds(true)) if (!slotAt(S.L[o.li]!, o.k)) roundVar(o.key + ":r", o.q.r, o.ring || o.q.sweep > 0.9 * Math.PI ? 2 : 1, true);
    eachLine((li, k, q) => {
      if (!q.held) return;
      const up = Math.abs(Math.cos(q.a)) < 1e-12, flat = Math.abs(Math.sin(q.a)) < 1e-12, ax = up ? 0 : 1;
      if (up || flat) { if (S.datum[ax]) roundVar(sideKey(li, k) + ":d", q.d, S.mir[ax] || (mode && !ax) ? 2 : 1); }
      else if (S.mir[0] && S.mir[1]) roundVar(sideKey(li, k) + ":d", q.d, 2); // (a slanted side of a drawing with a centre: the width across)
    });
    for (const o of rounds()) if (loose(o) && (o.ring || o.q.sweep > Math.PI / 2)) for (const ax of [0, 1]) if (S.datum[ax] && !(mode && !ax && Math.abs(valuesOf(S.V)[o.q.x]!) <= 2 * tol)) roundVar(o.key + ":" + names[ax], ax ? o.q.y : o.q.x, S.mir[ax] || (mode && !ax) ? 2 : 1, false, seated([o], [ax])); // (the centre of a shallow arc is too loosely known to read a size from)
    if (src.levels) S.z.forEach((v, i) => roundVar("slab" + (i >> 1) + ":z" + (i & 1), v, 1));
    S.pats.forEach((q) => {
      const key = S.L[Math.min(...q.members)]!.key;
      if (q.kind === 0) {
        roundVar(key + ":circle", q.R, 2, true);
        const [r] = rootOf(S.V, q.a);
        if (S.V.fix[r]! !== S.V.fix[r]!) { const now = valuesOf(S.V)[q.a]!; for (const unit of [Math.PI / q.n, Math.PI / 12]) if (attempt("round-number", key + ":turn", (t) => fixVar(t.V, q.a, now - wrap(now, unit)), () => [(now - wrap(now, unit)) / RAD])) break; }
      } else roundVar(key + ":pitch", q.R, 1, true);
      for (const ax of [0, 1]) if (S.datum[ax] && rootOf(S.V, ax ? q.y : q.x)[0] === (ax ? q.y : q.x)) roundVar(key + ":" + names[ax], ax ? q.y : q.x, q.kind === 1 || S.mir[ax] ? 2 : 1);
    });
  }

  // --- the origin on round numbers, when the frame stands straight: by half of what is allowed at most (a part moved as a whole gains nothing but a rounder place), by all of it when the mesh
  // itself stands no worse for it
  if (step > 0 && aligned(S.f.x) && aligned(S.f.y) && aligned(S.f.z)) {
    const { pts } = box(), home: Frame = { o: src.home ? src.home.o : [0, 0, 0], x: refs[0]!, y: refs[1]!, z: refs[2]! };
    for (let i = 0; i < 3; i++) {
      if (src.span && Math.abs(dot(refs[i]!, S.f.z)) > 0.5) continue; // (where along its own axis a cut's origin lies says nothing)
      const o = toFrame(home, S.f.o), to = roundTo(o[i]!, step, tol / 2);
      if (to === null) continue;
      const f1 = copyFrame(S.f); o[i] = to; f1.o = fromFrame(home, o);
      S.f = frameSnap(c, "upright:" + pre + "origin:" + "xyz"[i], S.f, f1, pts, [to], emit, tol / 2, tol, seen);
    }
  }

  // the outlines must still be outlines: none that crosses itself where it did not before, none turned inside out
  for (let i = 0; i < S.L.length; i++) {
    const a = REF.L[i]!.out, b = G.L[i]!.out;
    if (isRing(b) || isRing(a) || !G.L[i]!.pts.length) continue;
    const pa = flatten(a, 0.1), pb = flatten(b, 0.1), area = (p: V2[]): number => { let s = 0; for (let k = 0, j = p.length - 1; k < p.length; j = k++) s += p[j]![0] * p[k]![1] - p[k]![0] * p[j]![1]; return s / 2; };
    if ((crossing(pb) && !crossing(pa)) || area(pa) * area(pb) <= 0) { for (let k = first; k < c.snaps.length; k++) if (c.snaps[k]!.on) c.snaps[k] = { ...c.snaps[k]!, on: false, off: "far" }; return asCame; }
  }
  return { frame: S.f, out: spread(G.L.map((g) => g.out)), z: G.z };
}

/** The drawing said in axes turned by `phi` (the frame turns with it: nothing moves). Only before anything is tied. */
function turnDrawing(s: State, phi: number): void {
  const c = Math.cos(phi), n = Math.sin(phi), rot = (p: V2): V2 => [c * p[0] + n * p[1], -n * p[0] + c * p[1]];
  for (const l of s.L) {
    for (const q of l.p) {
      if (q.t === 0) q.a -= phi;
      else if (q.t === 1) { const p = rot([s.V.v[q.x]!, s.V.v[q.y]!]); s.V.v[q.x] = p[0]; s.V.v[q.y] = p[1]; }
      else q.pts = q.pts.map(rot);
    }
    l.c0 = l.c0.map(rot);
  }
  const x = s.f.x, y = s.f.y;
  s.f.x = add(mul(x, c), mul(y, n)); s.f.y = sub(mul(y, c), mul(x, n));
}
/** The drawing said from an origin `a` further along axis `ax` (the frame's origin moves there: nothing moves). */
function shiftDrawing(s: State, ax: number, a: number): void {
  const V = s.V, delta = new Float64Array(V.v.length);
  for (const l of s.L) {
    for (const q of l.p) {
      if (q.t === 0) delta[q.d] = -(ax ? Math.cos(q.a) : -Math.sin(q.a)) * a;
      else if (q.t === 1) delta[ax ? q.y : q.x] = -a;
      else for (const p of q.pts) p[ax]! -= a;
    }
    for (const p of l.c0) p[ax]! -= a;
  }
  for (let i = 0; i < delta.length; i++) { V.v[i]! += delta[i]!; if (V.up[i] === i && V.fix[i]! === V.fix[i]!) V.fix[i]! += delta[i]!; }
  s.f.o = add(s.f.o, mul(s.mode ? s.f.z : ax ? s.f.y : s.f.x, a));
}

// ---------- recipes ----------
function slabsRun(frame: Frame, slabs: { z0: number; z1: number; regions: Region[] }[], levels: boolean, refs: V3[], c: Ctx, pre: string, whole: ((f: Frame, s: { z0: number; z1: number; regions: Region[] }[]) => Recipe) | null, span?: [number, number], home?: Frame): { frame: Frame; slabs: { z0: number; z1: number; regions: Region[] }[] } {
  const loops: Src["loops"] = [], z: number[] = [];
  slabs.forEach((s, i) => { z.push(s.z0, s.z1); s.regions.forEach((r, j) => { loops.push({ o: r.outer, key: "slab" + i + ":r" + j + ":o", slab: i, hole: false }); r.holes.forEach((h, n) => loops.push({ o: h, key: "slab" + i + ":r" + j + ":h" + n, slab: i, hole: true })); }); });
  const back = (o: Outline[], zs: number[]): { z0: number; z1: number; regions: Region[] }[] => { let at = 0; return slabs.map((s, i) => ({ z0: zs[2 * i]!, z1: zs[2 * i + 1]!, regions: s.regions.map((r) => ({ outer: o[at++]!, holes: r.holes.map(() => o[at++]!) })) })); };
  const got = runSketch({ mode: 0, frame, loops, z, levels, span, home }, refs, c, pre, whole && ((f, o, zs) => whole(f, back(o, zs))));
  return { frame: got.frame, slabs: back(got.out, got.z) };
}
function cutsRun(cuts: Cut[] | undefined, frame: Frame, size: number, c: Ctx): Cut[] | undefined {
  // a cut is drawn in its own frame: made straight against the part's frame (square or parallel to it) and placed on round numbers in it, its drawing perfected like any other; its ends (it
  // reaches past the part) are left. How far a turn of its frame moves it is judged only where it can meet the part: within the part's size of the part's origin.
  return cuts && cuts.map((cut, i) => { const at = dot(sub(frame.o, cut.frame.o), cut.frame.z), got = slabsRun(cut.frame, [{ z0: cut.z0, z1: cut.z1, regions: cut.regions }], false, [frame.x, frame.y, frame.z], c, "cut" + i + ":", null, [Math.max(Math.min(cut.z0, cut.z1), at - size), Math.min(Math.max(cut.z0, cut.z1), at + size)], frame); return { frame: got.frame, regions: got.slabs[0]!.regions, z0: got.slabs[0]!.z0, z1: got.slabs[0]!.z1 }; });
}

// ---------- a loft ----------
interface Sections { f: Frame; z: number[]; P: V2[][]; round: ({ c: V2; r: number } | null)[] }
function loftRun(rec: { kind: "loft"; frame: Frame; sections: { z: number; points: V2[] }[] }, c: Ctx): Recipe {
  const copy = (s: Sections): Sections => ({ f: copyFrame(s.f), z: [...s.z], P: s.P.map((p) => p.map((q): V2 => [q[0], q[1]])), round: s.round.map((q) => q && { c: [q.c[0], q.c[1]], r: q.r }) });
  let S: Sections = copy({ f: rec.frame, z: rec.sections.map((s) => s.z), P: rec.sections.map((s) => s.points), round: rec.sections.map(() => null) }), R0 = copy(S);
  const m = S.z.length, n = m ? S.P[0]!.length : 0, tol = c.k.within, ang = c.k.angle * RAD, step = c.k.size;
  const recipe = (s: Sections): Recipe => ({ kind: "loft", frame: s.f, sections: s.z.map((z, i) => ({ z, points: s.P[i]! })) });
  if (m < 2 || n < 3 || S.P.some((p) => p.length !== n)) return rec;
  const moved = (a: Sections, b: Sections): number => { let w = 0; for (let i = 0; i < m; i++) { w = Math.max(w, Math.abs(a.z[i]! - b.z[i]!)); for (let k = 0; k < n; k++) w = Math.max(w, Math.hypot(a.P[i]![k]![0] - b.P[i]![k]![0], a.P[i]![k]![1] - b.P[i]![k]![1])); } return w; };
  const both = (fn: (s: Sections) => void): void => { fn(S); fn(R0); };
  const attempt = (kind: SnapKind, rest: string, fn: (t: Sections) => number[] | null): boolean => {
    const id = kind + ":" + rest, t = copy(S), what = fn(t);
    if (!what) return false;
    const own = moved(S, t), tot = moved(R0, t);
    if (own < 1e-9) { S = t; return true; }
    const snap: Snap = { id, kind, what: what.map(near6), moved: own, on: true };
    if (tot > 2 * tol) return false;
    if (c.off.has(id)) { c.snaps.push({ ...snap, on: false, off: "person" }); return false; }
    if (tot > tol * (1 + 1e-9) || c.far.has(id)) { c.snaps.push({ ...snap, on: false, off: "far" }); return false; }
    S = t; c.snaps.push(snap);
    return true;
  };
  const turn = (s: Sections, phi: number): void => { const co = Math.cos(phi), si = Math.sin(phi), rot = (p: V2): V2 => [co * p[0] + si * p[1], -si * p[0] + co * p[1]]; s.P = s.P.map((p) => p.map(rot)); for (const q of s.round) if (q) q.c = rot(q.c); const x = s.f.x, y = s.f.y; s.f.x = add(mul(x, co), mul(y, si)); s.f.y = sub(mul(y, co), mul(x, si)); };
  const shift = (s: Sections, ax: number, a: number): void => { for (const p of s.P) for (const q of p) q[ax]! -= a; for (const q of s.round) if (q) q.c[ax]! -= a; s.f.o = add(s.f.o, mul(ax ? s.f.y : s.f.x, a)); };
  const cloud = (): { pts: V3[]; piv: V3 } => { const pts: V3[] = []; let x = 0, y = 0; for (let i = 0; i < m; i++) for (const q of R0.P[i]!) { pts.push([q[0], q[1], R0.z[i]!]); x += q[0] / (m * n); y += q[1] / (m * n); } return { pts, piv: [x, y, (R0.z[0]! + R0.z[m - 1]!) / 2] }; };
  // the frame
  {
    const t = nearAxis(S.f.z, WORLD);
    if (t.angle <= ang && !exact(S.f.z)) { const { pts, piv } = cloud(), f1 = turned(S.f, piv, S.f.z, t.to); f1.z = t.to; f1.x = unit(sub(f1.x, mul(f1.z, dot(f1.x, f1.z)))); f1.y = cross(f1.z, f1.x); S.f = frameSnap(c, "upright:frame:z", S.f, f1, pts, [t.angle / RAD], (f) => recipe({ ...S, f })); }
  }
  // mirror: point i of every section against point s - i, across one line for all sections
  const sym: [number, number] = [-1, -1];
  const pairs = (s: number, nu: V2 | null): { e: number; nu: V2; c: number } => {
    let nx = 0, ny = 0;
    if (nu) { nx = nu[0]; ny = nu[1]; }
    else { let sxx = 0, sxy = 0, syy = 0; for (const p of S.P) for (let i = 0; i < n; i++) { const q = p[(((s - i) % n) + n) % n]!, dx = p[i]![0] - q[0], dy = p[i]![1] - q[1]; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; } const th = 0.5 * Math.atan2(2 * sxy, sxx - syy); nx = Math.cos(th); ny = Math.sin(th); }
    let at = 0, e = 0;
    for (const p of S.P) for (let i = 0; i < n; i++) { const q = p[(((s - i) % n) + n) % n]!; at += (nx * (p[i]![0] + q[0]) + ny * (p[i]![1] + q[1])) / 2 / (m * n); }
    for (const p of S.P) for (let i = 0; i < n; i++) { const q = p[(((s - i) % n) + n) % n]!, k = 2 * (nx * q[0] + ny * q[1] - at); e = Math.max(e, Math.hypot(p[i]![0] - q[0] + k * nx, p[i]![1] - q[1] + k * ny) / 2); }
    return { e, nu: [nx, ny], c: at };
  };
  const fold = (t: Sections, ax: number, s: number): void => { for (const p of t.P) for (let i = 0; i < n; i++) { const j = (((s - i) % n) + n) % n; if (j < i) continue; const a = p[i]!, b = p[j]!, u = (a[ax]! - b[ax]!) / 2, v = (a[1 - ax]! + b[1 - ax]!) / 2; a[ax] = u; b[ax] = -u; a[1 - ax] = v; b[1 - ax] = v; } };
  if (c.k.mirror) {
    let best = -1, found = { e: Infinity, nu: [1, 0] as V2, c: 0 };
    const all = Array.from({ length: n }, (_, s) => pairs(s, null)), least = Math.min(...all.map((q) => q.e)), lean = (q: { nu: V2 }): number => Math.abs(wrap(Math.atan2(q.nu[1], q.nu[0]), Math.PI / 2));
    all.forEach((q, s) => { if (q.e <= Math.max(1.5 * least, 0.1 * tol) && (best < 0 || lean(q) < lean(found) - 1e-9)) { found = q; best = s; } }); // (of those as good as the best, the line nearest the frame's own axes: a round section is the same across any line)
    if (best >= 0 && found.e <= 2 * tol) {
      const th = Math.atan2(found.nu[1], found.nu[0]), phi = wrap(th, Math.PI / 2), ax = Math.abs(Math.cos(th - phi)) > 0.5 ? 0 : 1, kept = copy(R0), was = copy(S);
      both((s) => turn(s, phi));
      const at = pairs(best, ax ? [0, 1] : [1, 0]).c;
      both((s) => shift(s, ax, at));
      if (attempt("mirror", "xy"[ax]!, (t) => { fold(t, ax, best); return [m]; })) {
        sym[ax] = best;
        const bx = 1 - ax;
        let b2 = -1, f2 = Infinity, c2 = 0;
        for (let s = 0; s < n; s++) { const q = pairs(s, bx ? [0, 1] : [1, 0]); if (q.e < f2 - 1e-12) { f2 = q.e; b2 = s; c2 = q.c; } }
        if (b2 >= 0 && f2 <= 2 * tol) {
          const k2 = copy(R0), w2 = copy(S);
          both((s) => shift(s, bx, c2));
          if (attempt("mirror", "xy"[bx]!, (t) => { fold(t, bx, b2); const o = S; S = t; const still = pairs(best, ax ? [0, 1] : [1, 0]); S = o; return still.e < 1e-9 && Math.abs(still.c) < 1e-9 ? [m] : null; })) sym[bx] = b2; else { R0 = k2; S = w2; }
        }
      } else { R0 = kept; S = was; }
    }
  }
  if (exact(S.f.z) && !exact(S.f.x)) {
    const t = nearAxis(S.f.x, WORLD);
    if (sym[0] < 0 && sym[1] < 0) { const phi = Math.atan2(dot(cross(S.f.x, t.to), S.f.z), dot(S.f.x, t.to)); both((s) => turn(s, phi)); S.f.x = t.to; S.f.y = cross(S.f.z, t.to); }
    else if (t.angle <= ang) { const { pts, piv } = cloud(), f1 = turned(S.f, piv, S.f.x, t.to); f1.x = t.to; f1.z = S.f.z; f1.y = cross(f1.z, f1.x); S.f = frameSnap(c, "upright:frame:x", S.f, f1, pts, [t.angle / RAD], (f) => recipe({ ...S, f })); }
  }
  // a section that is nearly a circle, or an ellipse, made one (its points on it)
  for (let i = 0; i < m; i++) {
    const p = S.P[i]!, fit = fitCircle2(p);
    if (!fit) continue;
    const cc: V2 = [sym[0] >= 0 ? 0 : fit.c[0], sym[1] >= 0 ? 0 : fit.c[1]], r = p.reduce((s, q) => s + Math.hypot(q[0] - cc[0], q[1] - cc[1]), 0) / n;
    if (p.every((q) => Math.abs(Math.hypot(q[0] - cc[0], q[1] - cc[1]) - r) <= 2 * tol) && attempt("round", "section" + i, (t) => { t.P[i] = t.P[i]!.map((q): V2 => { const d = Math.hypot(q[0] - cc[0], q[1] - cc[1]) || 1; return [cc[0] + ((q[0] - cc[0]) / d) * r, cc[1] + ((q[1] - cc[1]) / d) * r]; }); t.round[i] = { c: cc, r }; return [2 * r]; })) { if (!S.round[i]) S.round[i] = { c: cc, r }; continue; }
    // an ellipse: A x² + B x y + C y² + D x + E y = 1 about the middle of the points; on a mirror line its centre is on it and it lies along it
    const mx = sym[0] >= 0 ? 0 : p.reduce((s, q) => s + q[0], 0) / n, my = sym[1] >= 0 ? 0 : p.reduce((s, q) => s + q[1], 0) / n, on = sym[0] >= 0 || sym[1] >= 0;
    const cols = (x: number, y: number): number[] => (on ? [x * x, y * y, ...(sym[0] >= 0 ? [] : [x]), ...(sym[1] >= 0 ? [] : [y])] : [x * x, x * y, y * y, x, y]);
    const k = solve(p.map((q) => cols(q[0] - mx, q[1] - my)), p.map(() => 1));
    if (!k) continue;
    const A = k[0]!, B = on ? 0 : k[1]!, C = on ? k[1]! : k[2]!, D = on ? (sym[0] >= 0 ? 0 : k[2]!) : k[3]!, E = on ? (sym[1] >= 0 ? 0 : k[k.length - 1]!) : k[4]!, det = 4 * A * C - B * B;
    if (!(det > 1e-12) || !(A > 0)) continue;
    const ex = (B * E - 2 * C * D) / det, ey = (B * D - 2 * A * E) / det, F = 1 - (A * ex * ex + B * ex * ey + C * ey * ey + D * ex + E * ey); // (the form about its centre equals F on the ellipse)
    if (!(F > 0)) continue;
    const onto = (q: V2): V2 => { const x = q[0] - mx - ex, y = q[1] - my - ey, v = Math.sqrt((A * x * x + B * x * y + C * y * y) / F) || 1; return [mx + ex + x / v, my + ey + y / v]; };
    if (p.some((q) => { const o = onto(q); return Math.hypot(o[0] - q[0], o[1] - q[1]) > 2 * tol; })) continue;
    const mid = (A + C) / 2, dif = Math.hypot((A - C) / 2, B / 2);
    attempt("round", "section" + i + ":oval", (t) => { t.P[i] = t.P[i]!.map(onto); return [2 * Math.sqrt(F / (mid - dif)), 2 * Math.sqrt(F / (mid + dif))]; }); // (an id of its own: the circle tried above may have left its own in the list, off)
  }
  // round sections about one axis, and the origin on it
  {
    const rs = S.round.map((q, i) => ({ q, i })).filter((o) => o.q), wt = rs.reduce((s, o) => s + o.q!.r, 0), cx = rs.reduce((s, o) => s + o.q!.c[0] * o.q!.r, 0) / (wt || 1), cy = rs.reduce((s, o) => s + o.q!.c[1] * o.q!.r, 0) / (wt || 1);
    if (rs.length > 1 && rs.every((o) => Math.hypot(o.q!.c[0] - cx, o.q!.c[1] - cy) <= tol)) attempt("coaxial", "sections", (t) => { for (const o of rs) { const q = t.round[o.i]!; t.P[o.i] = t.P[o.i]!.map((p): V2 => [p[0] + cx - q.c[0], p[1] + cy - q.c[1]]); q.c = [cx, cy]; } return [rs.length]; });
    if (rs.length && rs.every((o) => Math.hypot(S.round[o.i]!.c[0] - S.round[rs[0]!.i]!.c[0], S.round[o.i]!.c[1] - S.round[rs[0]!.i]!.c[1]) < 1e-9)) { const at = S.round[rs[0]!.i]!.c, ax0 = at[0], ay0 = at[1]; both((s) => { shift(s, 0, ax0); shift(s, 1, ay0); }); }
    if (step > 0) for (const o of rs) { const q = S.round[o.i]!, to = roundTo(2 * q.r, step, 2 * tol); if (to !== null && to > 0) attempt("round-number", "section" + o.i + ":d", (t) => { const g = t.round[o.i]!; t.P[o.i] = t.P[o.i]!.map((p): V2 => [g.c[0] + ((p[0] - g.c[0]) * to) / 2 / g.r, g.c[1] + ((p[1] - g.c[1]) * to) / 2 / g.r]); g.r = to / 2; return [to]; }); }
  }
  // heights: evenly apart, the first at nought, the length a round number
  {
    const low = S.z[0]!;
    if (low !== 0) both((s) => { s.z = s.z.map((z) => z - low); s.f.o = add(s.f.o, mul(s.f.z, low)); });
    let even = m > 2 && S.z.every((z, i) => Math.abs(z - (S.z[m - 1]! * i) / (m - 1)) < 1e-9);
    if (m > 2 && !even) { // the best even spacing through them
      let st = 0, sz = 0, stt = 0, stz = 0;
      S.z.forEach((z, i) => { st += i; sz += z; stt += i * i; stz += i * z; });
      const h = (m * stz - st * sz) / (m * stt - st * st), z0 = (sz - h * st) / m;
      even = attempt("level", "sections", (t) => { t.z = t.z.map((_z, i) => z0 + h * i); return [h, m]; });
      const l2 = S.z[0]!;
      if (even && l2 !== 0) both((s) => { s.z = s.z.map((z) => z - l2); s.f.o = add(s.f.o, mul(s.f.z, l2)); });
    }
    if (step > 0) {
      if (even) { const to = roundTo(S.z[m - 1]!, step, tol); if (to !== null && to !== 0) attempt("round-number", "sections:length", (t) => { t.z = t.z.map((_z, i) => (to * i) / (m - 1)); return [Math.abs(to)]; }); }
      else for (let i = 1; i < m; i++) { const to = roundTo(S.z[i]!, step, tol); if (to !== null) attempt("round-number", "section" + i + ":z", (t) => { t.z[i] = to; return [Math.abs(to)]; }); }
    }
    if (S.z.some((z, i) => i > 0 && z <= S.z[i - 1]!) !== R0.z.some((z, i) => i > 0 && z <= R0.z[i - 1]!)) return rec;
  }
  if (step > 0 && exact(S.f.x) && exact(S.f.y) && exact(S.f.z)) {
    const { pts } = cloud();
    for (let i = 0; i < 3; i++) { const to = roundTo(S.f.o[i]!, step, tol / 2); if (to === null) continue; const f1 = copyFrame(S.f); f1.o[i] = to; S.f = frameSnap(c, "upright:origin:" + "xyz"[i], S.f, f1, pts, [to], (f) => recipe({ ...S, f }), tol / 2, tol); }
  }
  return recipe(S);
}

// ---------- the whole ----------
function run(recipe: Recipe, c: Ctx): Recipe {
  if (recipe.kind === "revolve") {
    const got = runSketch({ mode: 1, frame: recipe.frame, loops: [{ o: recipe.profile, key: "profile", slab: 0, hole: false }], z: [], levels: false }, WORLD, c, "", (f, o) => ({ kind: "revolve", frame: f, profile: o[0] as Loop }));
    const out: Recipe = { kind: "revolve", frame: got.frame, profile: got.out[0] as Loop, ...(recipe.sweeps ? { sweeps: recipe.sweeps } : {}), ...(recipe.turns ? { turns: recipe.turns } : {}) }, far = flatten(got.out[0]!, 0.5).reduce((m, p) => Math.max(m, Math.hypot(p[0], p[1])), 0), cuts = cutsRun(recipe.cuts, got.frame, far, c);
    if (cuts) out.cuts = cuts;
    return out;
  }
  if (recipe.kind === "prism") {
    const got = slabsRun(recipe.frame, recipe.slabs, true, WORLD, c, "", (f, s) => ({ kind: "prism", frame: f, slabs: s }));
    let far = 0;
    for (const s of got.slabs) for (const g of s.regions) for (const p of flatten(g.outer, 0.5)) far = Math.max(far, Math.hypot(p[0], p[1], s.z0), Math.hypot(p[0], p[1], s.z1));
    const out: Recipe = { kind: "prism", frame: got.frame, slabs: got.slabs, ...(recipe.sweeps ? { sweeps: recipe.sweeps } : {}), ...(recipe.turns ? { turns: recipe.turns } : {}) }, cuts = cutsRun(recipe.cuts, got.frame, far, c);
    if (cuts) out.cuts = cuts;
    return out;
  }
  if (recipe.kind === "loft") return loftRun(recipe, c);
  return recipe;
}

/** The recipe made perfect within what the knobs (as `resolved` gives them) allow, and the list of what was made so. A snap the person turned off (`k.off`) comes back `on: false, off: "person"`
 * and is not made; one that was near but would move the surface further than `k.within`, or that the mesh itself speaks against (the drift guard), comes back `off: "far"`.
 * `surfaces` recipes are handed back as they came. The result never stands further from the mesh than max(the raw recipe's p95 + half of `within`, `within`) at its p95. */
export function perfect(recipe: Recipe, m: Prepared, k: Knobs): { recipe: Recipe; snaps: Snap[] } {
  if (recipe.kind === "surfaces") return { recipe, snaps: [] };
  // (whatever the snaps made of it, what is handed back is a drawing: a recipe that got a fault here, an outline crossing itself, a hole moved out of its plate, a side snapped to no length,
  // goes back as it came, its snaps off. With a distance allowed as large as the part nothing else holds them.)
  let out: { recipe: Recipe; snaps: Snap[] } | null = null;
  try { out = perfected(recipe, m, k); } catch { out = null; }
  if (out && (out.recipe === recipe || !faultOf(out.recipe))) return out;
  return { recipe, snaps: (out?.snaps ?? []).map((s) => (s.on ? { ...s, on: false, off: "far" as const } : s)) };
}
function perfected(recipe: Recipe, m: Prepared, k: Knobs): { recipe: Recipe; snaps: Snap[] } {
  const chord = Math.min(0.2, Math.max(0.02, k.within / 4));
  const judge = (r: Recipe): number => { const mesh = tessellate(r, chord); if (mesh.triangles.length < 12) return Infinity; const p = fitOf(m, prepared(mesh), k.within, 3000).p95; return p >= 0 ? p : Infinity; };
  let known = -1;
  const base = (): number => (known < 0 ? (known = m.nt ? judge(recipe) : Infinity) : known), off = new Set(k.off), far = new Set<string>();
  let cloud: Cloud | null = null;
  if (m.nt >= 4 && m.area > 0 && recipe.kind !== "loft") { // (the mesh as points to lay drawings against; rough all over as `convert.ts` has it)
    const sm = samples(m, 6000, 5), n = new Float64Array(sm.points.length), edge = edgeOf(m);
    for (let i = 0; i < sm.tri.length; i++) { const t = 3 * sm.tri[i]!; n[3 * i] = m.tn[t]!; n[3 * i + 1] = m.tn[t + 1]!; n[3 * i + 2] = m.tn[t + 2]!; }
    const rough = m.noise > 1e-4 * m.size && (m.noise > 0.002 * m.size || (m.nt >= 2000 && edge < 0.03 * m.size));
    cloud = { p: sm.points, n, edge, rough, round: rough ? Math.min(2 * edge, 16 * m.noise) : 0 }; // (a mesh of long triangles with a little grain is no scan: its edges are as sharp as its grain)
  }
  let plain = false;
  const once = (): { recipe: Recipe; snaps: Snap[] } => { const c: Ctx = { k, noise: m.noise, off, far, snaps: [], judge: m.nt ? judge : null, base, cloud, plain }; return { recipe: run(recipe, c), snaps: c.snaps }; };
  const holds = (r: Recipe): boolean => !(base() < Infinity) || judge(r) <= Math.max(base() + 0.5 * k.within, k.within);
  // the drift guard: against the mesh itself, the perfected part may not stand worse than allowed; snaps are turned off, the largest movers first (one, then two, then four at a time), until it
  // holds. Should it not hold with every snap off (what was taken again from a rough mesh is itself at fault), the same once more with the drawing's numbers as they came; and failing that, the
  // recipe as it came.
  let out = once();
  for (let pass = 0; pass < 2; pass++) {
    let ok = holds(out.recipe);
    for (let round = 0, take = 1; !ok && round < 10; round++, take *= 2) {
      const on = out.snaps.filter((s) => s.on && s.moved > 1e-9).sort((a, b) => b.moved - a.moved || (a.id < b.id ? -1 : 1));
      if (!on.length) break;
      if (round === 9) for (const s of on) far.add(s.id); else for (const s of on.slice(0, take)) far.add(s.id);
      out = once();
      ok = holds(out.recipe);
    }
    if (ok) return out;
    if (plain || !cloud || !cloud.rough) break;
    plain = true; far.clear();
    out = once();
  }
  return { recipe, snaps: out.snaps.map((s) => (s.on ? { ...s, on: false, off: "far" as const } : s)) };
}
