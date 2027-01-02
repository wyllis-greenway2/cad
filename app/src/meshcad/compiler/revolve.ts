// Mesh to CAD (`dec_mesh_to_cad`): a turned part found again. The axis (`global.ts`), the half outline about it (`outline.ts`), that outline made lines, arcs and curves:
// a clean mesh's by `fitOutline` and `tidy` (exact input stays exact), a scan's by `scanned` (the fewest lines and arcs its lumps allow, its rounded corners made sharp).
import type { Frame, Knobs, Loop, Outline, Recipe, Side, V2, V3 } from "./types.ts";
import { isRing } from "./types.ts";
import type { Prepared } from "./prepare.ts";
import { samples, nearestOn } from "./prepare.ts";
import { fitLine2, fitCircle2 } from "./kit.ts";
import { edgeOf } from "./knobs.ts";
import { turnAxis } from "./global.ts";
import { profileAbout, fitOutline, arcOf, distToOutline } from "./outline.ts";
import { outlinePoints, faultOf } from "./tessellate.ts";

/** What `turnedOf` found, with its evidence. `share`: the share of the surface that is turned about the axis (`turnAxis`, at the tolerance said under `turnedOf`). `rough`: how far the surface stands
 * off the raw half outline turned (`profileAbout`'s spread: grain, lumps and facets together). `within`, `detail`: the tolerances the outline was fitted with (the knobs', widened by what the mesh
 * itself shows; on a scan: what the lumps leave in the outline, and how far from a corner the scanner's rounding was taken to reach). `rms`, `worst`: how far the raw half outline stands off the
 * fitted one (on a scan `worst` is mostly the rounding of its corners); `free`: the share of the outline's length that is free curve (0: lines and arcs only). */
export interface Turned { recipe: Recipe & { kind: "revolve" }; share: number; rough: number; within: number; detail: number; rms: number; worst: number; free: number }

/** The least share of the surface that must be turned about the axis. */
const SHARE = 0.9;
/** Below this share at the first, tight look the part is not looked at again. */
const LOW = 0.4;
/** Turns no pattern of holes or teeth lands on itself by (the golden angle and two more, as `global.ts` has them). */
const TURNS = [0.381966, 0.414214, 0.732051].map((t) => 2 * Math.PI * t);

const turnAt = (a: V2, b: V2, c: V2): number => Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));

/** How far the straight pieces of a coarse mesh stand off the round outline they were cut from, told from the outline fitted tightly: three or more straight sides in a row that turn a little
 * at each corner (under 0.55: an STL turns 30 degrees at most from piece to piece) are such pieces, and two of length l turning by t stand l t / 8 off the arc through their corners. 0: none. */
function facetsOf(o: Loop, cap: number): number {
  const S = o.sides.length, at = (i: number): V2 => (((i % S) + S) % S === 0 ? o.start : o.sides[(((i % S) + S) % S) - 1]!.to), line = (i: number): boolean => o.sides[((i % S) + S) % S]!.kind === "line";
  // (corner i lies between side i - 1 and side i)
  const kink = (i: number): number => (line(i - 1) && line(i) ? turnAt(at(i - 1), at(i), at(i + 1)) : Infinity);
  let sag = 0;
  for (let i = 0; i < S; i++) {
    const t = kink(i);
    if (t > 0.55 || (kink(i - 1) > 0.55 && kink(i + 1) > 0.55)) continue;
    const a = at(i - 1), b = at(i), c = at(i + 1);
    const here = (Math.min(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])) * t) / 8;
    if (here <= cap) sag = Math.max(sag, here); // (further off than any mesh is cut: corners that are meant)
  }
  return sag;
}

// ---------- the fitted outline put right: what a turned part's outline is known to be, that `fitOutline` cannot know ----------
/** One side at work, from `a` to `b`. */
interface Edge { kind: Side["kind"]; a: V2; b: V2; bulge: number; through: V2[] }
const chord = (e: Edge): number => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
const onAxis = (e: Edge): boolean => e.a[0] === 0 && e.b[0] === 0;
const sideOf = (e: Edge): Side => (e.kind === "arc" ? { kind: "arc", to: e.b, bulge: e.bulge } : e.kind === "curve" ? { kind: "curve", to: e.b, through: e.through } : { kind: "line", to: e.b });
const chainOf = (es: Edge[]): Loop => ({ start: es[0]!.a, sides: es.map(sideOf) });
/** The way a side heads where it starts, or where it ends (a unit vector). */
function heading(e: Edge, end: boolean): V2 {
  if (e.kind === "arc" && e.bulge !== 0) { const c = arcOf(e.a, e.b, e.bulge), p = end ? e.b : e.a, s = c.sweep > 0 ? 1 : -1; return [(-(p[1] - c.c[1]) / c.r) * s, ((p[0] - c.c[0]) / c.r) * s]; }
  const p = e.kind === "curve" && e.through.length && end ? e.through[e.through.length - 1]! : e.a, q = e.kind === "curve" && e.through.length && !end ? e.through[0]! : e.b, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
}
const turnOf = (u: V2, v: V2): number => Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
/** Where the line through p along d meets the line through q along e; null when they run alongside. */
function meetOf(p: V2, d: V2, q: V2, e: V2): V2 | null {
  const k = d[0] * e[1] - d[1] * e[0];
  if (Math.abs(k) < 1e-6) return null;
  const t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / k;
  return [p[0] + t * d[0], p[1] + t * d[1]];
}
/** Points along an arc, its ends left out: so many that none turns more than `step` from the one before. */
function alongArc(e: Edge, step: number): V2[] {
  const c = arcOf(e.a, e.b, e.bulge), n = Math.max(1, Math.ceil(Math.abs(c.sweep) / step)), out: V2[] = [];
  for (let i = 1; i < n; i++) out.push([c.c[0] + c.r * Math.cos(c.a0 + (c.sweep * i) / n), c.c[1] + c.r * Math.sin(c.a0 + (c.sweep * i) / n)]);
  return out;
}

/** The bulge of the arc from `a` to `b` through `m`; 0 when the three lie in a line. */
function bulgeThrough(a: V2, m: V2, b: V2): number {
  const ex = b[0] - a[0], ey = b[1] - a[1], c = Math.hypot(ex, ey), off = ((m[0] - a[0]) * ey - (m[1] - a[1]) * ex) / (c || 1), t = ((m[0] - a[0]) * ex + (m[1] - a[1]) * ey) / (c * c || 1);
  // (`off`: how far m lies to the right of the way from a to b, `t`: how far along it, as a share)
  if (c < 1e-12 || Math.abs(off) < 1e-12 || t <= 0 || t >= 1) return 0;
  const x = t * c, k = (x * (c - x) - off * off) / (2 * off), r = Math.hypot(c / 2, k), sag = r - Math.sign(off) * k; // (the centre lies k to the left of the chord's middle)
  return -Math.sign(off) * Math.abs(sag) / c;
}

interface Tidy { /** nearer the axis than this is on it */ eps: number; /** the tolerance the outline was fitted with, and the knobs' own */ within: number; tight: number; /** what lumps bend a straight side by (0: the mesh has none) */ flat: number; detail: number; /** no coarser than this are the straight pieces a round outline is cut into */ facet: number; /** the line of points the outline was fitted to */ points: V2[] }

/** A short straight side at the end of an arc, whose far end lies on the arc's circle: the arc runs on to there (the first and last straight pieces of an arc in a coarse mesh come out so). */
function stubs(E: Edge[], o: Tidy): void {
  for (let i = 0; i < E.length && E.length > 2; i++) {
    const S = E.length, e = E[i]!, P = E[(i + S - 1) % S]!, N = E[(i + 1) % S]!;
    if (e.kind !== "line" || onAxis(e)) continue;
    for (const [arc, far, before] of [[P, e.b, true], [N, e.a, false]] as const) {
      if (arc.kind !== "arc" || arc === (before ? N : P)) continue;
      const c = arcOf(arc.a, arc.b, arc.bulge);
      if (Math.abs(Math.hypot(far[0] - c.c[0], far[1] - c.c[1]) - c.r) > o.within || chord(e) > 0.5 * Math.abs(c.sweep) * c.r) continue;
      const from = before ? arc.a : far, to = before ? far : arc.b, mid = c.a0 + c.sweep / 2;
      const bulge = bulgeThrough(from, [c.c[0] + c.r * Math.cos(mid), c.c[1] + c.r * Math.sin(mid)], to); // (its ends moved, its middle where it was)
      if (bulge * arc.bulge <= 0 || Math.abs(bulge) > 1.2) continue;
      arc.a = from; arc.b = to; arc.bulge = bulge;
      E.splice(i, 1); i--;
      break;
    }
  }
}

/** What a scan makes of a short flat between two corners: one arc (a washer's rim comes out a half circle), or two that bend opposite ways (a step). Between two straight sides such arcs become the
 * flat again, through the arc's top (or where the two arcs meet) and cut off by the two sides run on, when that moves nothing further than 0.9 of `detail`.
 * A fillet that is meant runs smoothly into both sides and turns less than a third of a circle: it stays. */
function flats(E: Edge[], o: Tidy): void {
  const most = 0.9 * o.detail;
  for (let i = 0; i < E.length; i++) for (const m of [1, 2]) {
    const S = E.length;
    if (S < m + 3) continue;
    const A = E[i]!, B = E[(i + m + 1) % S]!, e1 = E[(i + 1) % S]!, e2 = E[(i + m) % S]!;
    if (A.kind !== "line" || B.kind !== "line" || e1.kind !== "arc" || e2.kind !== "arc" || onAxis(A) || onAxis(B)) continue;
    let M: V2, d: V2;
    if (m === 1) {
      const c = arcOf(e1.a, e1.b, e1.bulge), mid = c.a0 + c.sweep / 2, s = c.sweep > 0 ? 1 : -1;
      if (!(Math.abs(c.sweep) > 2.1 || turnOf(heading(A, true), heading(e1, false)) > 0.26 || turnOf(heading(e1, true), heading(B, false)) > 0.26)) continue;
      M = [c.c[0] + c.r * Math.cos(mid), c.c[1] + c.r * Math.sin(mid)]; d = [-Math.sin(mid) * s, Math.cos(mid) * s];
    } else {
      if (e1.bulge * e2.bulge >= 0) continue;
      const u = heading(e1, true), v = heading(e2, false), l = Math.hypot(u[0] + v[0], u[1] + v[1]);
      if (l < 1e-6) continue;
      M = e1.b; d = [(u[0] + v[0]) / l, (u[1] + v[1]) / l];
    }
    const da = heading(A, false), db = heading(B, false), X0 = meetOf(A.a, da, M, d), X1 = meetOf(B.b, db, M, d);
    if (!X0 || !X1 || X0[0] < 0 || X1[0] < 0) continue;
    if ((X0[0] - A.a[0]) * da[0] + (X0[1] - A.a[1]) * da[1] <= 0 || (B.b[0] - X1[0]) * db[0] + (B.b[1] - X1[1]) * db[1] <= 0 || (X1[0] - X0[0]) * d[0] + (X1[1] - X0[1]) * d[1] <= 0) continue;
    const was = chainOf(m === 1 ? [A, e1, B] : [A, e1, e2, B]), now: Loop = { start: A.a, sides: [{ kind: "line", to: X0 }, { kind: "line", to: X1 }, { kind: "line", to: B.b }] };
    if (distToOutline(was, X0) > most || distToOutline(was, X1) > most) continue;
    const old = m === 1 ? [e1.a, ...alongArc(e1, 0.2), e1.b] : [e1.a, ...alongArc(e1, 0.2), e1.b, ...alongArc(e2, 0.2), e2.b];
    if (old.some((q) => distToOutline(now, q) > most)) continue;
    A.b = X0; B.a = X1;
    e1.kind = "line"; e1.a = X0; e1.b = X1; e1.bulge = 0;
    if (m === 2) { E.splice((i + 2) % S, 1); if ((i + 2) % S < i) i--; }
    break;
  }
}

/** Two straight sides that are one (lumps bend a side; a fit cuts one in two now and then): they turn little where they meet, and the corner between them lies no further than `slack` off the straight way from the start of the first to the end
 * of the second. The one side is laid through the outline's points again, and ends where it meets its neighbours. */
function straight(E: Edge[], o: Tidy, slack: number): void {
  for (let i = 0; i < E.length && E.length > 3; i++) {
    const S = E.length, A = E[i]!, B = E[(i + 1) % S]!, P = E[(i + S - 1) % S]!, N = E[(i + 2) % S]!;
    if (A.kind !== "line" || B.kind !== "line" || onAxis(A) || onAxis(B) || turnOf(heading(A, false), heading(B, false)) > 0.2) continue;
    const way: Loop = { start: A.a, sides: [{ kind: "line", to: B.b }] }, ex = B.b[0] - A.a[0], ey = B.b[1] - A.a[1], ee = ex * ex + ey * ey;
    if (distToOutline(way, A.b) > slack || !(ee > 0)) continue;
    const near: number[] = [];
    for (const q of o.points) { const t = ((q[0] - A.a[0]) * ex + (q[1] - A.a[1]) * ey) / ee; if (t > 0.08 && t < 0.92 && Math.abs((q[0] - A.a[0]) * ey - (q[1] - A.a[1]) * ex) / Math.sqrt(ee) <= 2 * slack) near.push(q[0], q[1]); }
    const f = near.length >= 8 ? fitLine2(near) : null;
    let a = A.a, b = B.b;
    if (f) { // (where it meets a straight neighbour; else the old end, dropped onto it)
      const foot = (q: V2): V2 => { const t = (q[0] - f.o[0]) * f.d[0] + (q[1] - f.o[1]) * f.d[1]; return [f.o[0] + t * f.d[0], f.o[1] + t * f.d[1]]; };
      const end = (q: V2, side: Edge): V2 => { const x = side.kind === "line" ? meetOf(f.o, f.d, side.a, heading(side, false)) : null, g = x && Math.hypot(x[0] - q[0], x[1] - q[1]) <= 3 * slack ? x : foot(q); return [onAxis(side) || g[0] < o.eps ? 0 : g[0], g[1]]; };
      a = end(A.a, P); b = end(B.b, N);
    }
    P.b = a; A.a = a; A.b = b; N.a = b;
    E.splice((i + 1) % S, 1);
    i = Math.max(-1, i - 2);
  }
}

/** A free curve that came as straight pieces and arcs. A coarse mesh cuts a curve into straight pieces; fitted loosely (as it must be, for arcs to come out arcs) such a curve is a row of arcs and
 * short lines, and nothing tells it from a row that is meant but this: somewhere it turns a little at a join, neither smoothly nor by a corner. So: sides in a row, each an arc or a line with such
 * a join at one end, three or more with one such join among them, become one curve, when that curve stays as near them as straight pieces stand off their curve. A long straight side at either
 * end is not of the row (the curve ran on from a straight wall). The curve goes through the corners of the outline fitted tightly (`tight`): those are the mesh's own corners, points of the true curve. */
function curved(E: Edge[], o: Tidy, tightly: () => Edge[]): void {
  const S = E.length, soft: number[] = []; // (soft[i]: the turn where side i - 1 meets side i, when both may lie in one such row; else -1)
  let first = -1;
  for (let i = 0; i < S; i++) {
    const P = E[(i + S - 1) % S]!, e = E[i]!, t = turnOf(heading(P, true), heading(e, false)), l = Math.min(chord(P), chord(e));
    const ok = t < 0.55 && P.kind !== "curve" && e.kind !== "curve" && !onAxis(P) && !onAxis(e) && (t < 0.03 || (l * t) / 8 <= o.facet);
    soft.push(ok ? t : -1);
    if (!ok && first < 0) first = i;
  }
  if (first < 0 || S < 4 || !soft.some((t) => t >= 0.03)) return;
  const tight = tightly(), order = E.map((_, k) => (first + k) % S), at = (q: number): Edge => E[order[q]!]!, turn = (q: number): number => (q < S ? soft[order[q]!]! : -1), out: Edge[] = [];
  // of the row: an arc; a line that turns a little at one end at least, and at neither end by a corner. A line with a corner at one end, or that runs smoothly on at both, is of it only when
  // it is no longer than straight pieces are there (two and a half times the tight outline's side next to it): else it is a wall the curve ran on from, or a straight side that is meant
  const piece = (q: number, inner: V2, after: boolean): boolean => {
    let best = Infinity, l = -1;
    for (const e of tight) { const c = after ? e.a : e.b, d = Math.hypot(c[0] - inner[0], c[1] - inner[1]); if (d < best) { best = d; l = chord(e); } }
    return l >= 0 && chord(at(q)) <= 2.5 * l;
  };
  const member = (q: number): boolean => {
    const e = at(q), t0 = turn(q), t1 = turn(q + 1);
    if (e.kind === "arc") return true;
    if (e.kind !== "line" || (t0 < 0 && t1 < 0)) return false;
    return t0 >= 0 && t1 >= 0 ? t0 >= 0.03 || t1 >= 0.03 || piece(q, e.b, true) || piece(q, e.a, false) : t1 >= 0 ? piece(q, e.b, true) : piece(q, e.a, false);
  };
  for (let a = 0; a < S; ) {
    if (!member(a)) { out.push(at(a)); a++; continue; }
    let b = a;
    while (b + 1 < S && turn(b + 1) >= 0 && member(b + 1)) b++;
    const i = a, j = b;
    let kinks = 0, sag = 0;
    for (let q = Math.max(i, 1); q <= Math.min(j + 1, S - 1); q++) { const t = turn(q); if (t >= 0.03) { kinks++; if (q > i && q <= j) sag = Math.max(sag, (Math.min(chord(at(q - 1)), chord(at(q))) * t) / 8); } }
    let made: Edge | null = null;
    let arcs = 0;
    for (let q = i; q <= j; q++) if (at(q).kind === "arc") arcs++;
    if (j - i >= 2 && (kinks >= 1 || arcs >= 3)) {
      const run: Edge[] = [];
      for (let q = i; q <= j; q++) run.push(at(q));
      const from = run[0]!.a, to = run[run.length - 1]!.b, tol = Math.max(o.within, 2 * sag), T = tight.length; // (a curve through the corners of straight pieces stands their sag off their middles, and more where the corners are not quite on it)
      let through: V2[] = [];
      // the tight outline's corners from the one at this row's start to the one at its end
      let ia = -1, ib = -1, da = Infinity, db = Infinity, walked = 0, length = 0;
      for (let q = 0; q < T; q++) { const c = tight[q]!.a, u = Math.hypot(c[0] - from[0], c[1] - from[1]), v = Math.hypot(c[0] - to[0], c[1] - to[1]); if (u < da) { da = u; ia = q; } if (v < db) { db = v; ib = q; } }
      const steps = T ? (ib - ia + T) % T : 0;
      for (let q = 0; q < steps; q++) walked += chord(tight[(ia + q) % T]!);
      for (const e of run) length += chord(e);
      if (steps >= 2 && steps < T - 1 && walked > 0.8 * length && walked < 1.25 * length) for (let q = 0; q < steps; q++) { const e = tight[(ia + q) % T]!; if (e.kind === "arc") through.push(...alongArc(e, 0.35)); else if (e.kind === "curve") through.push(...e.through); if (q + 1 < steps) through.push(e.b); }
      else run.forEach((e, q) => { if (e.kind === "arc") through.push(...alongArc(e, 0.35)); if (q + 1 < run.length) through.push(e.b); });
      // (not the ends, and no point close behind another: two close points steer the curve by what little they are off)
      let gap = 0, last = from;
      for (const q of [...through, to]) { gap += Math.hypot(q[0] - last[0], q[1] - last[1]) / (through.length + 1); last = q; }
      last = from;
      through = through.filter((q) => { const keep = Math.hypot(q[0] - last[0], q[1] - last[1]) > 0.3 * gap && Math.hypot(q[0] - to[0], q[1] - to[1]) > 0.3 * gap; if (keep) last = q; return keep; });
      let c: Edge = { kind: "curve", a: from, b: to, bulge: 0, through };
      // an arc after all, when the corners lie on a circle: the one through all the outline's points along the row (the corners alone stand off it a little where the mesh was cut to hold the
      // round's area and not to touch it)
      const was = chainOf(run), dense: number[] = [];
      for (const q of o.points) if (distToOutline(was, q) <= 0.25 * tol) dense.push(q[0], q[1]);
      const round = through.length < 2 ? null : dense.length >= 16 ? fitCircle2(dense) : fitCircle2([from, ...through, to]);
      if (round && [from, ...through, to].every((q) => Math.abs(Math.hypot(q[0] - round.c[0], q[1] - round.c[1]) - round.r) <= 0.5 * tol)) {
        const mid = through[through.length >> 1]!, l = Math.hypot(mid[0] - round.c[0], mid[1] - round.c[1]) || 1, bulge = bulgeThrough(from, [round.c[0] + ((mid[0] - round.c[0]) * round.r) / l, round.c[1] + ((mid[1] - round.c[1]) * round.r) / l], to);
        if (bulge !== 0) c = { kind: "arc", a: from, b: to, bulge, through: [] };
      }
      // (the curve as `tessellate` draws it; the straight side back to its start closes the row of points and adds none)
      const pts = outlinePoints({ start: from, sides: [sideOf(c), { kind: "line", to: from }] }, tol / 4);
      if (through.length && pts.every((q) => distToOutline(was, q) <= tol)) made = c;
    }
    for (let q = a; q <= b; q++) { if (made && q >= i && q <= j) { if (q === i) out.push(made); } else out.push(at(q)); }
    a = b + 1;
  }
  E.length = 0;
  E.push(...out);
}

/** The sides of a fitted outline at work: the points on the axis exactly on it, an arc flatter than `flat` a line. Null for a full circle. */
function edgesOf(o: Outline, eps: number, flat: number): Edge[] | null {
  if (isRing(o)) return null;
  const snap = (p: V2): V2 => [p[0] < eps ? 0 : p[0], p[1]], E: Edge[] = [];
  let from = snap(o.start);
  for (const s of o.sides) {
    const to = snap(s.to), l = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (l <= eps) continue;
    if (s.kind === "curve") E.push({ kind: "curve", a: from, b: to, bulge: 0, through: s.through.map(snap) });
    else if (s.kind === "arc" && Math.abs(s.bulge) * l > flat && Math.abs(s.bulge) > 1e-9) E.push({ kind: "arc", a: from, b: to, bulge: s.bulge, through: [] });
    else E.push({ kind: "line", a: from, b: to, bulge: 0, through: [] });
    from = to;
  }
  if (E.length) E[E.length - 1]!.b = E[0]!.a;
  return E;
}

/** The outline as the turned part's: its points on the axis exactly on it, a full circle as two half circles, and the faults above put right. `tight`: the same line of points fitted tightly (asked for only when needed). */
function tidy(o: Outline, t: Tidy, tight: () => Edge[]): Loop {
  if (isRing(o)) { const a: V2 = [o.c[0], o.c[1] - o.r], b: V2 = [o.c[0], o.c[1] + o.r]; return { start: a, sides: [{ kind: "arc", to: b, bulge: -0.5 }, { kind: "arc", to: a, bulge: -0.5 }] }; }
  const E = edgesOf(o, t.eps, Math.max(t.flat, 0.5 * t.within)); // (an arc that bends less than half the tolerance cannot be told from a line)
  if (!E || E.length < 2) return o;
  stubs(E, t);
  if (t.flat > 0) { flats(E, t); straight(E, t, t.flat); } else { curved(E, t, tight); straight(E, t, 0.25 * t.tight); } // (a scan has no straight pieces to take for a curve's, and lumps that look like them)
  return E.length < 2 ? o : chainOf(E);
}

// ---------- a scan's outline ----------
// A scan is not a clean mesh with noise on it. Its lumps (a third of a millimetre high, a finger wide) do not average out of the half outline, and every corner is rounded by about the grid it was
// made on. `fitOutline` takes both for shape: a step comes out as two arcs, a ball on a stem as one free curve. So a scan's outline is read by what is known of it. Within `tol` (what the lumps
// leave in the outline) the FEWEST lines and arcs are right, found by trying every way to cut the row of points (lumps bend a wall, they do not cut it in two); a wall may bow by `flat` and is
// still a wall; and what lies within `blur` of where two sides meet is the scanner's rounding and says nothing: the corner is where the two sides cross when run on.

/** A straight line (a point `ox oy` and its unit direction `dx dy`) or a circle (its middle `ox oy` and radius `r`) through points `i` to `j` of a row. `bow`: a circle that stands for a wall
 * lumps have bent (it says where the wall's ends are; the side made of it is straight). */
interface Prim { /** made up where all was rounding */ rim?: boolean; arc: boolean; bow: boolean; ox: number; oy: number; dx: number; dy: number; r: number; i: number; j: number }
const offPrim = (p: Prim, x: number, y: number): number => (p.arc ? Math.abs(Math.hypot(x - p.ox, y - p.oy) - p.r) : Math.abs((x - p.ox) * p.dy - (y - p.oy) * p.dx));
/** The point of a side nearest `q`. */
function footOn(p: Prim, q: V2): V2 {
  if (p.arc) { const l = Math.hypot(q[0] - p.ox, q[1] - p.oy) || 1; return [p.ox + ((q[0] - p.ox) * p.r) / l, p.oy + ((q[1] - p.oy) * p.r) / l]; }
  const t = (q[0] - p.ox) * p.dx + (q[1] - p.oy) * p.dy;
  return [p.ox + t * p.dx, p.oy + t * p.dy];
}
/** Where two sides cross, nearest `at`; where they only come within `gap` of each other (a line that runs into an arc smoothly, fitted a little off), the middle of where they come nearest. */
function crossing(a: Prim, b: Prim, at: V2, gap: number): V2 | null {
  const near = (c: V2[]): V2 | null => { let best: V2 | null = null, d = Infinity; for (const q of c) { const e = Math.hypot(q[0] - at[0], q[1] - at[1]); if (e < d) { d = e; best = q; } } return best; };
  if (!a.arc && !b.arc) return Math.abs(a.dx * b.dy - a.dy * b.dx) < 0.05 ? null : meetOf([a.ox, a.oy], [a.dx, a.dy], [b.ox, b.oy], [b.dx, b.dy]);
  if (a.arc && b.arc) {
    const ex = b.ox - a.ox, ey = b.oy - a.oy, d = Math.hypot(ex, ey);
    if (d < 1e-9) return null;
    const ux = ex / d, uy = ey / d;
    if (d > a.r + b.r || d < Math.abs(a.r - b.r)) { // (apart, or one inside the other: along the line of their middles, a's rim at pa and b's at pb)
      const pa = d > a.r + b.r || a.r > b.r ? a.r : -a.r, pb = d > a.r + b.r ? d - b.r : a.r > b.r ? d + b.r : d - b.r;
      return Math.abs(pa - pb) <= gap ? [a.ox + (ux * (pa + pb)) / 2, a.oy + (uy * (pa + pb)) / 2] : null;
    }
    const t = (d * d + a.r * a.r - b.r * b.r) / (2 * d), h = Math.sqrt(Math.max(0, a.r * a.r - t * t));
    return near([[a.ox + t * ux - h * uy, a.oy + t * uy + h * ux], [a.ox + t * ux + h * uy, a.oy + t * uy - h * ux]]);
  }
  const l = a.arc ? b : a, c = a.arc ? a : b, t = (c.ox - l.ox) * l.dx + (c.oy - l.oy) * l.dy, fx = l.ox + t * l.dx, fy = l.oy + t * l.dy, h = Math.hypot(c.ox - fx, c.oy - fy);
  if (h > c.r) return h - c.r <= gap ? [fx + ((c.ox - fx) * (h - c.r)) / (2 * h), fy + ((c.oy - fy) * (h - c.r)) / (2 * h)] : null;
  const w = Math.sqrt(Math.max(0, c.r * c.r - h * h));
  return near([[fx + w * l.dx, fy + w * l.dy], [fx - w * l.dx, fy - w * l.dy]]);
}

/** A row of points at work. `lay(i, j, arc, slack)`: the line or circle through points i..j, set in `P`; what it gives back is the sum of the squared misses, or -1 when a point misses by more
 * than `slack` times what is allowed there. The `trim` points next to a cut are left out of the fit, and may miss by what a rounded corner does (`env`, by how many points from the cut); at the
 * row's own ends (where it is not closed) nothing is rounded. */
interface Row { X: Float64Array; Y: Float64Array; N: number; /** what is allowed at each point */ tolAt: Float64Array; P: Prim; lay: (i: number, j: number, arc: boolean, slack: number) => number }
function rowOf(X: Float64Array, Y: Float64Array, tolAt: Float64Array, trim: number, env: Float64Array, closed: boolean): Row {
  const N = X.length;
  // running sums about the row's middle: x y xx xy yy xz yz z (z = xx + yy), for a line's and a circle's fit in no time
  let mx = 0, my = 0;
  for (let i = 0; i < N; i++) { mx += X[i]! / N; my += Y[i]! / N; }
  const S = new Float64Array(8 * (N + 1));
  for (let i = 0; i < N; i++) { const x = X[i]! - mx, y = Y[i]! - my, z = x * x + y * y, a = 8 * i, b = a + 8; S[b] = S[a]! + x; S[b + 1] = S[a + 1]! + y; S[b + 2] = S[a + 2]! + x * x; S[b + 3] = S[a + 3]! + x * y; S[b + 4] = S[a + 4]! + y * y; S[b + 5] = S[a + 5]! + x * z; S[b + 6] = S[a + 6]! + y * z; S[b + 7] = S[a + 7]! + z; }
  const P: Prim = { arc: false, bow: false, ox: 0, oy: 0, dx: 1, dy: 0, r: 0, i: 0, j: 0 }, R = env.length;
  const lay = (i: number, j: number, arc: boolean, slack: number): number => {
    let a = i + (i === 0 && !closed ? 0 : trim), b = j - (j === N - 1 && !closed ? 0 : trim);
    if (b - a < 2) { const mid = (i + j) >> 1; a = Math.max(i, Math.min(a, mid - 1)); b = Math.min(j, Math.max(b, mid + 1)); }
    const n = b - a + 1, u = 8 * a, v = 8 * (b + 1), sx = S[v]! - S[u]!, sy = S[v + 1]! - S[u + 1]!, sxx = S[v + 2]! - S[u + 2]!, sxy = S[v + 3]! - S[u + 3]!, syy = S[v + 4]! - S[u + 4]!;
    P.i = i; P.j = j; P.bow = false;
    if (!arc) {
      const cx = sx / n, cy = sy / n, th = 0.5 * Math.atan2(2 * (sxy - sx * cy), sxx - sx * cx - (syy - sy * cy));
      P.arc = false; P.ox = cx + mx; P.oy = cy + my; P.dx = Math.cos(th); P.dy = Math.sin(th); P.r = 0;
    } else {
      if (n < 6) return -1;
      const sxz = S[v + 5]! - S[u + 5]!, syz = S[v + 6]! - S[u + 6]!, sz = S[v + 7]! - S[u + 7]!;
      // sxx A + sxy B + sx C = sxz; sxy A + syy B + sy C = syz; sx A + sy B + n C = sz (the circle xx + yy = A x + B y + C)
      const det = sxx * (syy * n - sy * sy) - sxy * (sxy * n - sy * sx) + sx * (sxy * sy - syy * sx);
      if (!(Math.abs(det) > 1e-13 * (sxx + syy) * (sxx + syy) * n)) return -1;
      const A = (sxz * (syy * n - sy * sy) - sxy * (syz * n - sy * sz) + sx * (syz * sy - syy * sz)) / det, B = (sxx * (syz * n - sy * sz) - sxz * (sxy * n - sy * sx) + sx * (sxy * sz - syz * sx)) / det, C = (sz - sx * A - sy * B) / n;
      const r2 = C + (A * A + B * B) / 4;
      if (!(r2 > 0)) return -1;
      P.arc = true; P.ox = A / 2 + mx; P.oy = B / 2 + my; P.r = Math.sqrt(r2); P.dx = 1; P.dy = 0;
    }
    let sse = 0;
    const i1 = i === 0 && !closed ? i : Math.min(j, i + R), j0 = j === N - 1 && !closed ? j : Math.max(i, j - R);
    if (slack === Infinity) return 0;
    for (let q = a; q <= b; q++) { const e = offPrim(P, X[q]!, Y[q]!), t = slack * tolAt[q]!; if (e > t && (q >= i1 || e > t + env[q - i]!) && (q <= j0 || e > t + env[j - q]!)) return -1; sse += e * e; }
    for (let q = i; q < a; q++) if (offPrim(P, X[q]!, Y[q]!) > slack * tolAt[q]! + (q < i1 ? env[q - i]! : 0)) return -1;
    for (let q = b + 1; q <= j; q++) if (offPrim(P, X[q]!, Y[q]!) > slack * tolAt[q]! + (q > j0 ? env[j - q]! : 0)) return -1;
    return sse;
  };
  return { X, Y, N, tolAt, P, lay };
}
const N0 = (w: Row): number => w.N; // (the place in `tolAt` that holds what is allowed far from the axis)
/** The side through points i..j of a row, when one fits: a line; else a circle, which is a wall that bows when it rises no more than `flat` over its length, and an arc when it is no line that
 * missed (a circle many times the row's size) and does not go most of the way round. `P` holds it; what comes back is its misses (as `lay`), or -1. */
function sideOn(w: Row, i: number, j: number, flat: number, slack: number): number {
  let sse = w.lay(i, j, false, slack);
  if (sse >= 0) return sse;
  sse = w.lay(i, j, true, slack);
  if (sse < 0) return -1;
  // (how far round it goes, by the way along the points; how far it rises over its ends)
  let along = 0;
  for (let q = i; q < j; q++) along += Math.hypot(w.X[q + 1]! - w.X[q]!, w.Y[q + 1]! - w.Y[q]!);
  const P = w.P, c = Math.hypot(w.X[j]! - w.X[i]!, w.Y[j]! - w.Y[i]!), h = along < Math.PI * P.r ? P.r * (1 - Math.cos(along / (2 * P.r))) : 2 * P.r;
  // (a wall that bows: by no more than `flat` where it is, or by three times that when it is no twentieth of a circle: lumps bend a long thin stem or bore that far)
  const f = (flat * w.tolAt[(i + j) >> 1]!) / w.tolAt[N0(w)]!;
  if (c < P.r && (h <= f || (h <= 3 * f && c < 0.3 * P.r && w.tolAt[(i + j) >> 1]! > 1.3 * w.tolAt[N0(w)]!))) { w.lay(i, j, false, Infinity); P.bow = true; return sse; } // (the side is the straight line through them)
  if (P.r > 40 * c) return -1;
  return along > 5.5 * P.r ? -1 : sse;
}

/** The fewest lines and arcs that stay within what is allowed of a row of points. Every way to cut the row is tried (each cut's best is known from the cuts before it); a line counts 1, a wall
 * that bows a little more and an arc 1.5, so an arc goes where two lines would, and of two ways as short the nearer wins. */
function fewest(w: Row, flat: number, patience: number): Prim[] {
  const N = w.N, best = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), how: (Prim | null)[] = new Array<Prim | null>(N).fill(null);
  let unit = 0;
  best[0] = 0;
  for (let j = 1; j < N; j++) {
    let failed = 0;
    for (let i = j - 1; i >= 0; i--) {
      if (best[i] === Infinity) continue;
      const sse = sideOn(w, i, j, flat, 1);
      if (sse < 0) { if (++failed > patience) break; continue; }
      failed = 0;
      if (!unit) unit = 1; // (set below: the misses count for less than a whole side all together)
      const total = best[i]! + (w.P.bow ? 1.15 : w.P.arc ? 1.5 : 1) + sse / (N * flat * flat + 1e-300);
      if (total < best[j]!) { best[j] = total; from[j] = i; how[j] = { ...w.P }; }
    }
  }
  const out: Prim[] = [];
  for (let j = N - 1; j > 0; j = from[j]!) { const p = how[j]; if (!p) return []; out.push(p); }
  return out.reverse();
}

interface Scan { /** what the lumps leave in the outline at a distance of `wide` from the axis, mm; nearer the axis fewer lumps go into a point of the outline and more is left */ tol: number; /** a lump's width, mm */ wide: number; /** what a wall may bow by, mm */ flat: number; /** how much the scanner rounds a corner (a radius), mm */ blur: number; eps: number; /** directions nearer than this are one, degrees */ angle: number }
/** A scan's half outline (the row of points `profileAbout` gives) as lines, arcs and free curves; null when it cannot be read so (the caller falls back on `fitOutline`).
 * `blur`: how much the scanner rounds a corner, as the square corners found show it (-1: too few to tell). */
function scanned(loop: V2[], o: Scan): { edges: Edge[]; blur: number } | null {
  const n = loop.length;
  if (n < 8) return null;
  let length = 0;
  for (let i = 0; i < n; i++) { const a = loop[i]!, b = loop[(i + 1) % n]!; length += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const step = Math.max(o.blur / 6, length / 900), trim = Math.max(1, Math.round((0.75 * o.blur) / step + 0.1));
  // (what a corner rounded by `blur` stands off its two sides, by how far along them from the corner; a third more is let pass)
  const env = new Float64Array(Math.max(1, Math.ceil(o.blur / step)));
  for (let q = 0; q < env.length; q++) { const s = q * step; env[q] = 1.3 * (o.blur - Math.sqrt(Math.max(0, o.blur * o.blur - (o.blur - s) * (o.blur - s)))); }
  const rho: number[] = [];
  // the rows clear of the axis, each from the axis point before it to the one after (a part with a bore right through: one row, closed)
  const on = loop.map((p) => p[0] <= o.eps), rows: { pts: V2[]; closed: boolean }[] = [];
  const first = on.indexOf(true);
  if (first < 0) {
    // (cut where it turns most sharply: a corner, when it has one)
    const w = Math.max(1, Math.round((1.5 * o.blur * n) / length));
    let cut = 0, most = -1;
    for (let i = 0; i < n; i++) { const t = turnAt(loop[(i - w + n) % n]!, loop[i]!, loop[(i + w) % n]!); if (t > most) { most = t; cut = i; } }
    rows.push({ pts: [...loop.slice(cut), ...loop.slice(0, cut), loop[cut]!], closed: true });
  } else {
    for (let q = 0; q < n; q++) {
      const i = (first + q) % n, nx = (i + 1) % n;
      if (!on[i] || on[nx]) continue;
      const pts: V2[] = [[0, loop[i]![1]]];
      let k = nx;
      while (!on[k]) { pts.push(loop[k]!); k = (k + 1) % n; }
      pts.push([0, loop[k]![1]]);
      rows.push({ pts, closed: false });
    }
  }
  const E: Edge[] = [];
  for (const row of rows) {
    // the row's points set evenly
    const even: V2[] = [row.pts[0]!];
    let carry = 0;
    for (let i = 0; i + 1 < row.pts.length; i++) {
      const a = row.pts[i]!, b = row.pts[i + 1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let t = step - carry;
      for (; t <= l; t += step) even.push([a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l]);
      carry = l - (t - step);
    }
    const end = row.pts[row.pts.length - 1]!, last = even[even.length - 1]!;
    if (Math.hypot(end[0] - last[0], end[1] - last[1]) < 0.5 * step && even.length > 1) even[even.length - 1] = end; else even.push(end);
    const N = even.length;
    if (N < 4) return null;
    let X = Float64Array.from(even, (p) => p[0]), Y = Float64Array.from(even, (p) => p[1]);
    // (a point of the outline is the mean of the surface round the axis at its distance r: of 1 + 2 pi r / `wide` lumps)
    const allowed = (): Float64Array => Float64Array.from([...X, o.wide], (r) => o.tol * Math.min(2.5, Math.max(0.6, Math.sqrt((1 + 2 * Math.PI) / (1 + (2 * Math.PI * r) / o.wide)))));
    let w = rowOf(X, Y, allowed(), trim, env, row.closed), prims = fewest(w, o.flat, 2 * env.length + 6);
    if (row.closed && prims.length > 1) {
      // (a closed row was cut where it turns most, which may be the middle of a rounded rim: it is cut again at the corner found between its two longest straight sides, and read again)
      let at = 0, most = -1;
      for (let k = 0; k + 1 < prims.length; k++) {
        const p = prims[k]!, q = prims[k + 1]!, l = Math.min(p.j - p.i, q.j - q.i);
        if (l > most && !p.arc && !q.arc && Math.abs(p.dx * q.dy - p.dy * q.dx) > 0.5) { most = l; at = p.j; }
      }
      if (at > 0) {
        const turned = [...even.slice(at), ...even.slice(1, at + 1)];
        for (let q = 0; q < N; q++) even[q] = turned[q]!;
        X = Float64Array.from(even, (p) => p[0]); Y = Float64Array.from(even, (p) => p[1]);
        w = rowOf(X, Y, allowed(), trim, env, true); prims = fewest(w, o.flat, 2 * env.length + 6);
      }
    }
    if (!prims.length) return null;
    // (one arc nearly all the way round is a ring: the plain reading knows those)
    if (row.closed && prims.some((p) => p.arc && !p.bow && p.j - p.i > 0.8 * N)) return null;
    // two sides next to each other that are one with half as much again allowed (two arcs of one circle, a wall cut in two)
    for (let k = 0; k + 1 < prims.length; k++) {
      const p = prims[k]!, q = prims[k + 1]!;
      if (p.arc !== q.arc) continue;
      // (two arcs of nearly one circle are one, however far lumps have pushed them apart: nobody draws two arcs a tenth apart that run into each other)
      const one = p.arc && Math.abs(p.r - q.r) < 0.15 * Math.max(p.r, q.r) && Math.hypot(p.ox - q.ox, p.oy - q.oy) < 0.15 * Math.max(p.r, q.r);
      // (and two lines that turn less than the angle taken for none, and do not step: one wall)
      const straight = !p.arc && Math.abs(p.dx * q.dy - p.dy * q.dx) < Math.sin((o.angle * Math.PI) / 180) && offPrim(p, X[q.i]!, Y[q.i]!) <= 2 * o.tol && offPrim(q, X[q.i]!, Y[q.i]!) <= 2 * o.tol && Math.min(p.j - p.i, q.j - q.i) * step > 3 * o.blur;
      if ((one ? w.lay(p.i, q.j, true, Infinity) : straight ? w.lay(p.i, q.j, false, Infinity) : sideOn(w, p.i, q.j, o.flat, 1.5)) < 0 || w.P.arc !== p.arc) continue;
      prims.splice(k, 2, { ...w.P }); k--;
    }
    // The way a side heads (along the row) where it starts or ends.
    const heads = (p: Prim, end: boolean): V2 => {
      if (!p.arc) { const a = even[Math.max(0, p.i)]!, b = even[Math.min(N - 1, p.j)]!; return (b[0] - a[0]) * p.dx + (b[1] - a[1]) * p.dy < 0 ? [-p.dx, -p.dy] : [p.dx, p.dy]; }
      const at = end ? p.j : p.i, u = even[Math.min(p.j, at + 3)]!, v = even[Math.max(p.i, at - 3)]!, f = footOn(p, even[at]!), dx = -(f[1] - p.oy) / p.r, dy = (f[0] - p.ox) / p.r;
      return (u[0] - v[0]) * dx + (u[1] - v[1]) * dy < 0 ? [-dx, -dy] : [dx, dy];
    };
    // A side shorter than the scanner rounds at its two ends has no way of its own: all of it is rounding. Where the sides before and after it head opposite ways (a rim: the end of a wall,
    // the edge of a flange) it is the flat across their end, through the furthest point of the rounding; where they head the same way (a small step) it is square to them, unless it clearly
    // is not. Two sides heading opposite ways with nothing between them (the rim all rounding) get such a flat between them.
    const rim = (h1: V2, h2: V2, i: number, j: number): Prim | null => {
      const ux = h1[0] - h2[0], uy = h1[1] - h2[1], l = Math.hypot(ux, uy);
      if (l < 1e-9) return null;
      let top = -Infinity, at = even[Math.max(0, Math.min(N - 1, i))]!;
      for (let q = Math.max(0, i); q <= Math.min(N - 1, j); q++) { const d = (X[q]! * ux + Y[q]! * uy) / l; if (d > top) { top = d; at = even[q]!; } }
      return { rim: true, arc: false, bow: false, ox: at[0], oy: at[1], dx: -uy / l, dy: ux / l, r: 0, i, j };
    };
    // an arc no wider than the scanner rounds is a corner it rounded (the two sides beside it cross there), or, going half round and more, a short flat between two corners: a rim, or through its top
    for (let k = 0; k < prims.length && prims.length > 2; k++) {
      const K = prims.length, p = prims[k]!;
      if (!p.arc || p.r > 1.3 * o.blur) continue;
      if (((p.j - p.i) * step) / p.r < 2.1) { prims.splice(k, 1); k--; continue; }
      const edge = !row.closed && (k === 0 || k === K - 1), h1 = edge ? null : heads(prims[(k + K - 1) % K]!, true), h2 = edge ? null : heads(prims[(k + 1) % K]!, false), r = h1 && h2 && turnOf(h1, h2) > 2.8 ? rim(h1, h2, p.i - env.length, p.j + env.length) : null;
      const m = footOn(p, even[(p.i + p.j) >> 1]!), l = Math.hypot(m[0] - p.ox, m[1] - p.oy) || 1;
      prims[k] = r ? { ...r, i: p.i, j: p.j } : { rim: true, arc: false, bow: false, ox: m[0], oy: m[1], dx: -(m[1] - p.oy) / l, dy: (m[0] - p.ox) / l, r: 0, i: p.i, j: p.j };
    }
    for (let k = 0; k < prims.length && prims.length > 1; k++) {
      const K = prims.length, p = prims[k]!, q = prims[(k + 1) % K]!;
      if (k === K - 1 && !row.closed) break;
      if (!p.arc && !q.arc && turnOf(heads(p, true), heads(q, false)) > 2.8) { const r = rim(heads(p, true), heads(q, false), p.j - 2 * env.length, p.j + 2 * env.length); if (r) { r.i = r.j = p.j; prims.splice(k + 1, 0, r); k++; } }
    }
    for (let k = 0; k < prims.length && prims.length > 2; k++) {
      const K = prims.length, s = prims[k]!;
      if (s.arc || (s.j - s.i) * step > 3 * o.blur || (!row.closed && (k === 0 || k === K - 1)) || s.i === s.j) continue;
      const h1 = heads(prims[(k + K - 1) % K]!, true), h2 = heads(prims[(k + 1) % K]!, false), t = turnOf(h1, h2), own = heads(s, false);
      if (t > 2.8) { const r = rim(h1, h2, s.i - env.length, s.j + env.length); if (r) { r.i = s.i; r.j = s.j; prims[k] = r; } }
      else if (t < 0.2 && Math.abs(own[0] * (h1[0] + h2[0]) + own[1] * (h1[1] + h2[1])) < 0.7) { const l = Math.hypot(h1[0] + h2[0], h1[1] + h2[1]); s.dx = -(h1[1] + h2[1]) / l; s.dy = (h1[0] + h2[0]) / l; }
    }
    // where each side ends: where it crosses the next (the corner made sharp); else both are left where they are and a short side joins them
    const K = prims.length, reach = 3 * o.blur + 2 * o.tol, ends: { a: V2; b: V2 }[] = prims.map(() => ({ a: [0, 0], b: [0, 0] })), joins: (V2[] | null)[] = prims.map(() => null);
    for (let k = 0; k < K; k++) {
      const p = prims[k]!;
      if (k === K - 1 && !row.closed) break;
      const q = prims[(k + 1) % K]!, at = even[p.j]!, x = K > 1 ? crossing(p, q, at, 2 * o.tol) : null;
      if (x && Math.hypot(x[0] - at[0], x[1] - at[1]) <= reach) {
        ends[k]!.b = x; ends[(k + 1) % K]!.a = x;
        if (!p.arc && !q.arc && !p.rim && !q.rim) { // (how much the scanner rounded this corner: by how far the points pass it)
          const turn = Math.acos(Math.min(1, Math.abs(p.dx * q.dx + p.dy * q.dy)));
          if (turn > 1.2) { let d = Infinity; for (let u = Math.max(0, p.j - 3 * env.length); u < Math.min(N, p.j + 3 * env.length); u++) d = Math.min(d, Math.hypot(X[u]! - x[0], Y[u]! - x[1])); rho.push(d / (1 / Math.cos(turn / 2) - 1)); }
        }
      } else {
        const u = footOn(p, at), v = footOn(q, at);
        if (Math.hypot(u[0] - v[0], u[1] - v[1]) <= 3 * o.tol || turnOf(heads(p, true), heads(q, false)) < 0.5) { /* (or they run on into each other: they meet between where each was laid) */ const mid: V2 = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; ends[k]!.b = mid; ends[(k + 1) % K]!.a = mid; }
        else { ends[k]!.b = u; ends[(k + 1) % K]!.a = v; joins[k] = [u, v]; }
      }
    }
    if (!row.closed) {
      // on the axis: where the first and the last side reach it
      for (const [k, at, key] of [[0, even[0]!, "a"], [K - 1, even[N - 1]!, "b"]] as const) {
        const p = prims[k]!, axis: Prim = { arc: false, bow: false, ox: 0, oy: at[1], dx: 0, dy: 1, r: 0, i: 0, j: 0 }, x = crossing(p, axis, at, 2 * o.tol);
        ends[k]![key] = x && Math.abs(x[1] - at[1]) <= reach ? [0, x[1]] : [0, footOn(p, at)[1]];
      }
    }
    const made: Edge[] = [];
    for (let k = 0; k < K; k++) {
      const p = prims[k]!, { a, b } = ends[k]!;
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9) {
        let bulge = 0;
        if (p.arc) {
          // (the way round is the points' own: by the one in the middle of the side)
          const m = even[(p.i + p.j) >> 1]!, a0 = Math.atan2(a[1] - p.oy, a[0] - p.ox), am = Math.atan2(m[1] - p.oy, m[0] - p.ox), a1 = Math.atan2(b[1] - p.oy, b[0] - p.ox), TAU = 2 * Math.PI;
          const ccw = (am - a0 + 2 * TAU) % TAU < (a1 - a0 + 2 * TAU) % TAU, sweep = ccw ? (a1 - a0 + 2 * TAU) % TAU : -((a0 - a1 + 2 * TAU) % TAU), mid = a0 + sweep / 2;
          bulge = bulgeThrough(a, [p.ox + p.r * Math.cos(mid), p.oy + p.r * Math.sin(mid)], b);
        }
        made.push({ kind: bulge !== 0 ? "arc" : "line", a, b, bulge, through: [] });
      }
      const jn = joins[k];
      if (jn && Math.hypot(jn[1]![0] - jn[0]![0], jn[1]![1] - jn[0]![1]) > 1e-9) made.push({ kind: "line", a: jn[0]!, b: jn[1]!, bulge: 0, through: [] });
    }
    // A free curve: two arcs of different circles that run into each other smoothly (nothing drawn is made so but an S bend; what was drawn freely comes out so at once). The row of sides that
    // run on smoothly from them, arcs and lines shorter than the arcs together (a long line is a wall the curve ran on from), becomes one curve through points of those sides, as few as keep
    // it (as `tessellate` draws it) within half of what is allowed.
    for (let k = 1; k < made.length; k++) {
      const smooth = (q: number): boolean => q > 0 && q < made.length && turnOf(heading(made[q - 1]!, true), heading(made[q]!, false)) < 0.3;
      if (made[k - 1]!.kind !== "arc" || made[k]!.kind !== "arc" || !smooth(k)) continue;
      const lengthOf = (e: Edge): number => (e.kind === "arc" ? Math.abs(arcOf(e.a, e.b, e.bulge).sweep) * arcOf(e.a, e.b, e.bulge).r : chord(e));
      let a = k - 1, b = k;
      const arcs = lengthOf(made[a]!) + lengthOf(made[b]!), of = (e: Edge): boolean => e.kind === "arc" || (e.kind === "line" && chord(e) < 0.3 * arcs);
      while (smooth(a) && of(made[a - 1]!)) a--;
      while (smooth(b + 1) && of(made[b + 1]!)) b++;
      const run = made.slice(a, b + 1), was = chainOf(run), from = run[0]!.a, to = run[run.length - 1]!.b, dense: V2[] = [];
      for (const e of run) { dense.push(e.a); if (e.kind === "arc") dense.push(...alongArc(e, 0.05)); else { const c = Math.ceil(chord(e) / step); for (let q = 1; q < c; q++) dense.push([e.a[0] + ((e.b[0] - e.a[0]) * q) / c, e.a[1] + ((e.b[1] - e.a[1]) * q) / c]); } }
      dense.push(to);
      const run0 = [0];
      for (let q = 1; q < dense.length; q++) run0.push(run0[q - 1]! + Math.hypot(dense[q]![0] - dense[q - 1]![0], dense[q]![1] - dense[q - 1]![1]));
      const all = run0[run0.length - 1]!;
      let curve: Edge | null = null;
      for (let c = 2; c <= 16 && !curve; c++) {
        const through: V2[] = [];
        for (let t = 1, q = 0; t <= c; t++) { while (q + 1 < dense.length && run0[q]! < (all * t) / (c + 1)) q++; through.push(dense[q]!); }
        const e: Edge = { kind: "curve", a: from, b: to, bulge: 0, through }, pts = outlinePoints({ start: from, sides: [sideOf(e), { kind: "line", to: from }] }, o.tol / 4);
        if (pts.every((q) => distToOutline(was, q) <= 0.75 * o.tol)) curve = e;
      }
      if (curve) { made.splice(a, b - a + 1, curve); k = a; }
    }
    E.push(...made);
  }
  if (!E.length) return null;
  // closed: each side starts where the one before ended (along the axis between two rows, and back to the start)
  const out: Edge[] = [];
  for (let k = 0; k < E.length; k++) {
    const e = E[k]!, nx = E[(k + 1) % E.length]!;
    out.push(e);
    if (Math.hypot(nx.a[0] - e.b[0], nx.a[1] - e.b[1]) > 1e-9) out.push({ kind: "line", a: e.b, b: nx.a, bulge: 0, through: [] });
  }
  if (out.length < 2) return null;
  for (const e of out) for (const p of [e.a, e.b]) { if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null; if (p[0] < o.eps) p[0] = 0; }
  rho.sort((a, b) => a - b);
  return { edges: out, blur: rho.length >= 2 ? rho[(rho.length - 1) >> 2]! : -1 };
}

/** The share of an outline's length that is free curve. */
function freeOf(o: Loop): number {
  let all = 0, free = 0, from = o.start;
  for (const s of o.sides) {
    let l = 0;
    if (s.kind === "arc" && s.bulge !== 0) { const c = arcOf(from, s.to, s.bulge); l = Math.abs(c.sweep) * c.r; }
    else { let p = from; for (const q of s.kind === "curve" ? [...s.through, s.to] : [s.to]) { l += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } }
    all += l;
    if (s.kind === "curve") free += l;
    from = s.to;
  }
  return all > 0 ? free / all : 0;
}

/** The share of the surface that lands on the mesh again, facing the same way (within 60 degrees), when turned about the frame's z by three odd angles: `turnAxis`'s share, at a tolerance of one's own
 * and a known axis (a twentieth of the work of asking `turnAxis` again). */
function shareAbout(m: Prepared, f: Frame, tol: number): number {
  const s = samples(m, 2000, 5), p = s.points, n = p.length / 3, near = nearestOn(m), { o, z } = f, { tn } = m;
  let on = 0;
  for (const a of TURNS) {
    const c = Math.cos(a), sn = Math.sin(a);
    const spun = (x: number, y: number, w: number): V3 => { const d = (x * z[0] + y * z[1] + w * z[2]) * (1 - c); return [x * c + (z[1] * w - z[2] * y) * sn + z[0] * d, y * c + (z[2] * x - z[0] * w) * sn + z[1] * d, w * c + (z[0] * y - z[1] * x) * sn + z[2] * d]; };
    for (let i = 0; i < n; i++) {
      const q = spun(p[3 * i]! - o[0], p[3 * i + 1]! - o[1], p[3 * i + 2]! - o[2]), t = s.tri[i]!, g = spun(tn[3 * t]!, tn[3 * t + 1]!, tn[3 * t + 2]!), hit = near(q[0] + o[0], q[1] + o[1], q[2] + o[2]);
      if (hit.d <= tol && tn[3 * hit.tri]! * g[0] + tn[3 * hit.tri + 1]! * g[1] + tn[3 * hit.tri + 2]! * g[2] > 0.5) on++;
    }
  }
  return n ? on / (3 * n) : 0;
}

/** The part as a turned one, with the evidence for it; null when it is not turned (under nine tenths of its surface is), or no outline could be made.
 * The axis is `turnAxis`'s. Its share is taken at a tolerance made for grain; a scan's lumps (a third of a millimetre high, a finger wide) fail it on a truly turned part. So where that share is
 * short, how far the surface stands off the turned outline (`rough`) is measured and the share taken again at three times that: lumps pass, a hexagon, a gear or a square plate do not.
 * The outline is fitted with the knobs' tolerances widened by what the mesh shows, then put right by `tidy`. A scan (many small triangles, and the surface standing further off its turned
 * outline than its grain explains, by a tenth of a triangle's side and a thousandth of the part's size and more: lumps) is read by `scanned` instead; should that lose a feature at every rounding tried, it is fitted as a clean mesh is.
 * Nothing here is a length in millimetres: the same mesh three times the size gives the same outline three times the size. */
export function turnedOf(m: Prepared, k: Knobs): Turned | null {
  // (an outline that cannot be drawn, one that crosses itself or reaches across the axis, as a distance allowed near the part's own size makes them, is no answer)
  const t = turnedRaw(m, k);
  return t && !faultOf(t.recipe) ? t : null;
}
function turnedRaw(m: Prepared, k: Knobs): Turned | null {
  // (the axis is looked for with a tolerance made from the mesh's grain; a scan drawn with many small triangles, or smoothed, has little grain and lumps all the same, and comes short: where
  // a fifth of the surface and more was turned it is looked for once more with a two-hundredth of the part's size allowed (a second look costs as much as the first, so not for every part
  // that is not turned). What is turned is still said by the share below, measured against the spread found.)
  const first = turnAxis(m, { share: 0 }), t = first && first.share >= LOW ? first : first && first.share >= 0.2 ? turnAxis(m, { share: LOW, within: 0.005 * m.size }) : null, prof = t ? profileAbout(m, t.frame) : null;
  if (!t || !prof) return null;
  const share = t.share >= SHARE ? t.share : shareAbout(m, t.frame, 3 * prof.spread + 0.001 * m.size);
  if (share < SHARE) return null;
  // (the grain: a coarse exact mesh with small rounds reads as rough in `m.noise`, but lies on its turned outline. `lumpy`: a scan, as said above; the bounds keep out a coarse exact mesh, whose
  // flat pieces stand off the round outline as lumps would, and a mesh with grain only, whose spread is under its grain.)
  const frame: Frame = t.frame, noise = Math.min(m.noise, prof.spread), low = Math.sqrt(Math.max(0, prof.spread * prof.spread - noise * noise)), edge = edgeOf(m), lumpy = m.nt >= 2000 && edge < 0.03 * m.size && prof.spread > 1.02 * noise && prof.spread > 0.1 * edge && prof.spread > 0.001 * m.size;
  // the tolerances: the knobs', widened by what the mesh shows (lumps do not average out of the outline as grain does; a scan's edges are rounded by about its triangles' size)
  let within = Math.max(k.within, 0.75 * low);
  const detail = Math.max(k.detail, 6 * noise, lumpy ? 1.4 * edge : 0), eps = 1e-6 * m.size, facet = 0.005 * m.size;
  const loop = prof.loop;
  if (lumpy) {
    // (what the lumps are taken to be: what the grain does not explain of the spread, and no less than 0.6 of it, since grain as large as the spread leaves that difference to chance)
    const lump = Math.max(low, 0.6 * prof.spread);
    // `blur`: how far from a corner the rounding may reach. A grid rounds by a little more than its cell; the triangles are a cell long, or half of one where the mesh was cut finer, so 2.5
    // sides covers both (and the reading below then measures the rounding on the square corners it finds, and takes less). A mesh of very small triangles says nothing: a sixty-fifth of the part.
    const blur = Math.max(2.5 * edge, 0.015 * m.size), tol = Math.max(k.within, 0.75 * lump), flat = Math.max(2.5 * lump, 1.5 * tol);
    // How far the loop stands off an answer at most: a corner the scanner rounded stands 0.4 of its radius off the sharp one, so more than 0.7 of the blur allowed is a feature lost under it
    // (a flange thinner than the blur, a groove read as one arc): read again with less, and keep the answer that loses least.
    // (both ways: the loop off the answer, and the answer off the loop, which is where a corner that is not there shows)
    const lost = (E: Edge[]): number => {
      const pr = chainOf(E), n = loop.length;
      let d = 0;
      for (const q of loop) d = Math.max(d, distToOutline(pr, q));
      for (const q of outlinePoints(pr, 0.25 * blur)) {
        let near = Infinity;
        for (let i = 0; i < n && near > d * d; i++) {
          const a = loop[i]!, b = loop[(i + 1) % n]!, ux = b[0] - a[0], uy = b[1] - a[1], l2 = ux * ux + uy * uy, t = l2 > 0 ? Math.min(1, Math.max(0, ((q[0] - a[0]) * ux + (q[1] - a[1]) * uy) / l2)) : 0;
          near = Math.min(near, (q[0] - a[0] - t * ux) ** 2 + (q[1] - a[1] - t * uy) ** 2);
        }
        if (q[0] > eps && near > d * d) d = Math.sqrt(near);
      }
      return d;
    };
    let best: { profile: Loop; used: number; miss: number } | null = null;
    for (let b = blur, n = 0; n < 3; n++, b *= 0.6) {
      let got = scanned(loop, { tol, wide: 8 * blur, flat, blur: b, eps, angle: k.angle }), used = b;
      if (got && got.blur > 0) { const b2 = Math.max(0.4 * b, 1.1 * got.blur); if (b2 < 0.85 * b) { const again = scanned(loop, { tol, wide: 8 * blur, flat, blur: b2, eps, angle: k.angle }); if (again && (again.edges.length <= got.edges.length || lost(again.edges) < lost(got.edges))) { got = again; used = b2; } } }
      if (!got) continue;
      const miss = lost(got.edges);
      if (!best || miss < best.miss - 1e-9) best = { profile: chainOf(got.edges), used, miss };
      if (miss <= Math.max(0.7 * b, 3 * tol)) break;
    }
    if (best && best.miss <= Math.max(blur, 6 * tol)) {
      let sum = 0, worst = 0;
      for (const q of loop) { const d = distToOutline(best.profile, q); sum += d * d; worst = Math.max(worst, d); }
      return { recipe: { kind: "revolve", frame, profile: best.profile }, share, rough: prof.spread, within: tol, detail: best.used, rms: Math.sqrt(sum / Math.max(1, loop.length)), worst, free: freeOf(best.profile) };
    }
  }
  let fit = fitOutline(loop, { within, angle: k.angle, detail });
  if (!isRing(fit.outline)) {
    const sag = facetsOf(fit.outline, facet);
    if (sag > 0.25 * within) { // (straight pieces there are: fitted loosely enough for an arc to pass through them, when that takes sides away)
      const wide = fitOutline(loop, { within: Math.max(within, 1.5 * sag), angle: k.angle, detail });
      if (isRing(wide.outline) || wide.outline.sides.length <= fit.outline.sides.length - 2) { fit = wide; within = Math.max(within, 1.5 * sag); }
    }
  }
  const profile = tidy(fit.outline, { eps, within, tight: k.within, flat: lumpy ? 2 * low : 0, detail, facet, points: prof.loop }, () => edgesOf(fitOutline(loop, { within: Math.min(k.within, Math.max(0.02, 0.0005 * m.size)), angle: k.angle, detail: k.detail }).outline, eps, 0) ?? []);
  return { recipe: { kind: "revolve", frame, profile }, share, rough: prof.spread, within, detail, rms: fit.rms, worst: fit.worst, free: freeOf(profile) };
}

/** The part as a turned one: the recipe, or null when it is not turned. */
export function revolveOf(m: Prepared, k: Knobs): Recipe | null {
  return turnedOf(m, k)?.recipe ?? null;
}
