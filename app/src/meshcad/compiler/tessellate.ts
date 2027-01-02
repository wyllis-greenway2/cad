// Mesh to CAD (`dec_mesh_to_cad`): a recipe made triangles again, so that it can be laid against the mesh it was read from (how far apart are they) and shown before the kernel builds it.
// Closed, welded, facing outward. `cuts` are NOT taken away here (the triangles of a recipe with cuts are those of the part before the cuts).
import type { Mesh, Recipe, Outline, Loop, Region, Frame, Sweep, V2, V3 } from "./types.ts";
import { isRing } from "./types.ts";

const TAU = 2 * Math.PI;
/** The sag allowed when none is given, mm, and the most triangles a part gets: the sag is widened until it has no more. */
export const CHORD = 0.02, MOST = 200000;

// ---------- curves in the flat ----------
/** The turn of one straight piece of a circle of radius r that sags `chord` at most; never more than a twelfth of a turn. */
const stepOf = (r: number, chord: number): number => Math.min(TAU / 12, 2 * Math.acos(Math.max(0, 1 - chord / Math.max(r, 1e-12))));

/** How much wider than its circle a polygon of n equal sides must be to hold the same area. Circles are made so: the part then holds what the true part holds, and stands as much outside the true
 * surface as inside (two thirds of the sag less at the worst place than a polygon with its corners on the circle). */
const even = (n: number): number => Math.sqrt(TAU / n / Math.sin(TAU / n));

/** A point of the smooth curve through p1 and p2 (t from 0 to 1 between them) that p0 and p3 steer: Catmull-Rom with centripetal knots, which makes no loops and no overshoot where points lie unevenly. */
function smooth(p0: V2, p1: V2, p2: V2, p3: V2, t: number): V2 {
  const d1 = Math.sqrt(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])), d2 = Math.sqrt(Math.hypot(p2[0] - p1[0], p2[1] - p1[1])), d3 = Math.sqrt(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]));
  if (d2 < 1e-9) return [p1[0], p1[1]];
  const a = d1 < 1e-9 ? d2 : d1, c = d3 < 1e-9 ? d2 : d3; // (a steering point on top of its neighbour: as if it lay one step further on)
  const t0 = 0, t1 = a, t2 = a + d2, t3 = a + d2 + c, u = t1 + t * d2, out: V2 = [0, 0];
  for (let k = 0; k < 2; k++) {
    const q0 = d1 < 1e-9 ? 2 * p1[k]! - p2[k]! : p0[k]!, q3 = d3 < 1e-9 ? 2 * p2[k]! - p1[k]! : p3[k]!;
    const a1 = ((t1 - u) * q0 + (u - t0) * p1[k]!) / (t1 - t0), a2 = ((t2 - u) * p1[k]! + (u - t1) * p2[k]!) / (t2 - t1), a3 = ((t3 - u) * p2[k]! + (u - t2) * q3) / (t3 - t2);
    const b1 = ((t2 - u) * a1 + (u - t0) * a2) / (t2 - t0), b2 = ((t3 - u) * a2 + (u - t1) * a3) / (t3 - t1);
    out[k] = ((t2 - u) * b1 + (u - t1) * b2) / (t2 - t1);
  }
  return out;
}
/** How many straight pieces the curve from p1 to p2 needs to sag `chord` at most. A first guess from how far the curve leaves the straight way (that shrinks with the square of the count),
 * then measured at the middle of every piece and raised until it holds. */
function pieces(p0: V2, p1: V2, p2: V2, p3: V2, chord: number): number {
  let d = 0;
  for (const t of [0.25, 0.5, 0.75]) {
    const q = smooth(p0, p1, p2, p3, t), x = p1[0] + (p2[0] - p1[0]) * t, y = p1[1] + (p2[1] - p1[1]) * t;
    d = Math.max(d, Math.hypot(q[0] - x, q[1] - y) / (4 * t * (1 - t)));
  }
  let n = Math.max(1, Math.ceil(Math.sqrt(d / chord)));
  for (let round = 0; round < 6 && n < 4096; round++) {
    let worst = 0, a = p1;
    for (let i = 1; i <= n; i++) {
      const b = i === n ? p2 : smooth(p0, p1, p2, p3, i / n), m = smooth(p0, p1, p2, p3, (i - 0.5) / n);
      worst = Math.max(worst, Math.hypot(m[0] - (a[0] + b[0]) / 2, m[1] - (a[1] + b[1]) / 2));
      a = b;
    }
    if (worst <= chord) break;
    n = Math.max(n + 1, Math.ceil(n * Math.sqrt(worst / chord) * 1.05));
  }
  return Math.min(4096, n);
}

/** The points of one side after `from`, its end `to` the last. A curve side is the smooth curve through `from`, its `through` points and `to`; past each end it goes on as if mirrored there. */
function sidePoints(from: V2, side: Loop["sides"][number], chord: number, out: V2[]): void {
  const to = side.to, sag = chord;
  if (side.kind === "arc" && Math.abs(side.bulge) > 1e-12) {
    const dx = to[0] - from[0], dy = to[1] - from[1], c = Math.hypot(dx, dy);
    if (c > 1e-12) {
      const s = side.bulge * c, r = (c * c / 4 + s * s) / (2 * Math.abs(s)), k = (s - Math.sign(s) * r) / c; // (the centre lies on the left normal through the middle, the sag less the radius away)
      const cx = (from[0] + to[0]) / 2 - dy * k, cy = (from[1] + to[1]) / 2 + dx * k, a0 = Math.atan2(from[1] - cy, from[0] - cx);
      const turn = -Math.sign(s) * 4 * Math.atan(2 * Math.abs(side.bulge)), n = Math.max(1, Math.ceil(Math.abs(turn) / stepOf(r, chord))); // (an arc to the left of the way runs clockwise)
      // the points between the ends stand a little outside the circle, so that the straight pieces hold the same area as the arc (its ends stay where they are)
      const step = Math.abs(turn) / n, sn = Math.sin(step), far = n < 2 ? r : Math.min(r + sag, n === 2 ? (r * step) / sn : (r * (Math.sqrt(sn * sn + (n - 2) * n * step * sn) - sn)) / ((n - 2) * sn));
      for (let i = 1; i < n; i++) out.push([cx + far * Math.cos(a0 + (turn * i) / n), cy + far * Math.sin(a0 + (turn * i) / n)]);
    }
  } else if (side.kind === "curve" && side.through.length) {
    const q: V2[] = [from, ...side.through, to];
    for (let i = 0; i + 1 < q.length; i++) {
      const p1 = q[i]!, p2 = q[i + 1]!, p0 = q[i - 1] ?? ([2 * p1[0] - p2[0], 2 * p1[1] - p2[1]] as V2), p3 = q[i + 2] ?? ([2 * p2[0] - p1[0], 2 * p2[1] - p1[1]] as V2);
      const n = pieces(p0, p1, p2, p3, chord);
      for (let j = 1; j < n; j++) out.push(smooth(p0, p1, p2, p3, j / n));
      if (i + 2 < q.length) out.push([p2[0], p2[1]]);
    }
  }
  out.push([to[0], to[1]]);
}

/** The outline as a closed row of points (the first is not said again at the end), in the way it is drawn, no straight piece further than `chord` from the true line.
 * The points of a circle or an arc do not lie on it but a little outside (see `even`); the ends of sides are exact.
 * A loop starts at its `start`; a full circle at its rightmost point, counterclockwise. Points that fall on the one before are left out. */
export function outlinePoints(o: Outline, chord: number): V2[] {
  const sag = chord > 0 ? chord : CHORD;
  if (isRing(o)) {
    const n = Math.max(12, Math.ceil(TAU / stepOf(o.r, sag))), out: V2[] = [], r = o.r * even(n);
    for (let i = 0; i < n; i++) out.push([o.c[0] + r * Math.cos((TAU * i) / n), o.c[1] + r * Math.sin((TAU * i) / n)]);
    return out;
  }
  const raw: V2[] = [[o.start[0], o.start[1]]];
  let at = o.start;
  for (const s of o.sides) { sidePoints(at, s, sag, raw); at = s.to; }
  const out: V2[] = [];
  for (const p of raw) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) out.push(p); }
  while (out.length > 1 && Math.hypot(out[0]![0] - out[out.length - 1]![0], out[0]![1] - out[out.length - 1]![1]) <= 1e-9) out.pop();
  return out;
}

/** The area a row of points goes round: plus when counterclockwise. */
function areaOfPoints(p: V2[]): number {
  let s = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j]![0] * p[i]![1] - p[i]![0] * p[j]![1];
  return s / 2;
}

/** The area inside an outline (plus for a counterclockwise one). Exact for lines, arcs and circles; a curve side is measured along a very fine row of points. */
export function areaOf(o: Outline): number {
  if (isRing(o)) return Math.PI * o.r * o.r;
  const pts: V2[] = [[o.start[0], o.start[1]]];
  let at = o.start, extra = 0;
  for (const s of o.sides) {
    if (s.kind === "curve") sidePoints(at, s, 1e-6, pts);
    else {
      if (s.kind === "arc" && Math.abs(s.bulge) > 1e-12) {
        const c = Math.hypot(s.to[0] - at[0], s.to[1] - at[1]), sag = Math.abs(s.bulge) * c, r = c > 0 ? (c * c / 4 + sag * sag) / (2 * sag) : 0, turn = 4 * Math.atan(2 * Math.abs(s.bulge));
        extra -= Math.sign(s.bulge) * (r * r * (turn - Math.sin(turn))) / 2; // (left of the way is inside a counterclockwise outline: the arc bites in)
      }
      pts.push([s.to[0], s.to[1]]);
    }
    at = s.to;
  }
  return areaOfPoints(pts) + extra;
}

// ---------- whether a recipe is a drawing at all ----------
/** Whether every number in a value is one (no NaN, nothing infinite), however deep. */
function numbers(v: unknown, depth = 0): boolean {
  if (typeof v === "number") return Number.isFinite(v);
  if (v === null || typeof v !== "object" || depth > 12) return true;
  if (Array.isArray(v) || ArrayBuffer.isView(v)) { const a = v as unknown as ArrayLike<unknown>; for (let i = 0; i < a.length; i++) { const x = a[i]; if (typeof x === "number" ? !Number.isFinite(x) : !numbers(x, depth + 1)) return false; } return true; }
  for (const k in v) if (!numbers((v as Record<string, unknown>)[k], depth + 1)) return false;
  return true;
}
/** Whether any two straight pieces of the rows (closed rows of points) cross: a real crossing, further than `eps` through each other; pieces that only touch, or end on one another, do not count. */
function crossed(rows: V2[][], eps: number): boolean {
  const seg: { ax: number; ay: number; bx: number; by: number; lo: number; hi: number; row: number; i: number; n: number }[] = [];
  rows.forEach((p, row) => { for (let i = 0; i < p.length; i++) { const a = p[i]!, b = p[(i + 1) % p.length]!; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > eps) seg.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], lo: Math.min(a[0], b[0]), hi: Math.max(a[0], b[0]), row, i, n: p.length }); } });
  seg.sort((p, q) => p.lo - q.lo);
  for (let a = 0; a < seg.length; a++) {
    const s = seg[a]!, ux = s.bx - s.ax, uy = s.by - s.ay, ul = Math.hypot(ux, uy), ly = Math.min(s.ay, s.by), hy = Math.max(s.ay, s.by);
    for (let b = a + 1; b < seg.length && seg[b]!.lo <= s.hi; b++) {
      const t = seg[b]!;
      if (Math.max(t.ay, t.by) < ly || Math.min(t.ay, t.by) > hy) continue;
      if (t.row === s.row && (Math.abs(t.i - s.i) <= 1 || Math.abs(t.i - s.i) >= s.n - 1)) continue; // (neighbours share an end)
      const vx = t.bx - t.ax, vy = t.by - t.ay, vl = Math.hypot(vx, vy);
      const s1 = (ux * (t.ay - s.ay) - uy * (t.ax - s.ax)) / ul, s2 = (ux * (t.by - s.ay) - uy * (t.bx - s.ax)) / ul;
      if (!((s1 > eps && s2 < -eps) || (s1 < -eps && s2 > eps))) continue;
      const s3 = (vx * (s.ay - t.ay) - vy * (s.ax - t.ax)) / vl, s4 = (vx * (s.by - t.ay) - vy * (s.bx - t.ax)) / vl;
      if ((s3 > eps && s4 < -eps) || (s3 < -eps && s4 > eps)) return true;
    }
  }
  return false;
}
const insideRow = (p: V2[], x: number, y: number): boolean => { let inside = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const yi = p[i]![1], yj = p[j]![1]; if (yi > y !== yj > y && x < p[i]![0] + ((y - yi) * (p[j]![0] - p[i]![0])) / (yj - yi)) inside = !inside; } return inside; };
/** How far a point lies from a closed row of points. */
function offRow(p: V2[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[j]!, b = p[i]!, ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1))); best = Math.min(best, Math.hypot(a[0] + t * ux - x, a[1] + t * uy - y)); }
  return best;
}
/** The size of what a recipe draws: the diagonal of the box about the numbers of its outlines and heights. */
function extentOf(r: Recipe): number {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = 0, z1 = 0;
  const pt = (p: V2): void => { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; };
  const line = (o: Outline): void => { if (isRing(o)) { pt([o.c[0] - o.r, o.c[1] - o.r]); pt([o.c[0] + o.r, o.c[1] + o.r]); } else { pt(o.start); for (const s of o.sides) { pt(s.to); if (s.kind === "curve") for (const q of s.through) pt(q); } } };
  if (r.kind === "revolve") { line(r.profile); x0 = Math.min(x0, -x1); }
  else if (r.kind === "prism") { z0 = Infinity; z1 = -Infinity; for (const s of r.slabs) { z0 = Math.min(z0, s.z0, s.z1); z1 = Math.max(z1, s.z0, s.z1); for (const g of s.regions) { line(g.outer); for (const h of g.holes) line(h); } } }
  else if (r.kind === "loft") { z0 = Infinity; z1 = -Infinity; for (const s of r.sections) { z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); for (const p of s.points) pt(p); } }
  const d = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  return Number.isFinite(d) ? d : 0;
}
/** One outline: a word for what is wrong with it (null: nothing), and its points. */
function lineFault(o: Outline, scale: number, out: V2[][]): string | null {
  const tiny = 1e-9 * scale;
  if (isRing(o)) { if (!(o.r > tiny)) return "radius"; out.push(outlinePoints(o, 2e-4 * scale)); return null; }
  if (!o || !o.start || !Array.isArray(o.sides) || !o.sides.length) return "sides";
  let at = o.start;
  for (const s of o.sides) {
    const l = Math.hypot(s.to[0] - at[0], s.to[1] - at[1]);
    if (s.kind === "curve" ? l <= tiny && s.through.length < 2 : l <= tiny) return "short";
    if (s.kind === "arc" && Math.abs(s.bulge) > 50) return "bulge";
    at = s.to;
  }
  if (Math.hypot(at[0] - o.start[0], at[1] - o.start[1]) > tiny) return "open";
  if (o.sides.length < 2 && o.sides[0]!.kind !== "curve") return "sides";
  const p = outlinePoints(o, 2e-4 * scale);
  if (p.length < 3 || !(Math.abs(areaOfPoints(p)) > 1e-10 * scale * scale)) return "flat";
  out.push(p);
  return null;
}
function regionsFault(regions: Region[], scale: number): string | null {
  if (!Array.isArray(regions) || !regions.length) return "regions";
  const rows: V2[][] = [], outers: { p: V2[]; holes: V2[][] }[] = [], tol = 1e-6 * scale;
  for (const g of regions) {
    const at = rows.length;
    for (const o of [g.outer, ...g.holes]) { const f = lineFault(o, scale, rows); if (f) return f; }
    outers.push({ p: rows[at]!, holes: rows.slice(at + 1) });
  }
  if (crossed(rows, tol)) return "crossed";
  // (nothing crosses: a hole lies inside its outer when one of its points does, clear of the line; two holes, or two areas, lie apart when neither holds a point of the other)
  const clear = (row: V2[], of: V2[]): V2 | null => { for (const q of row) if (offRow(of, q[0], q[1]) > tol) return q; return null; };
  for (const g of outers) {
    for (let i = 0; i < g.holes.length; i++) {
      const h = g.holes[i]!, q = clear(h, g.p);
      if (!q || !insideRow(g.p, q[0], q[1])) return "hole";
      for (let j = 0; j < i; j++) { const o = g.holes[j]!, a = clear(h, o), b = clear(o, h); if (!a || !b || insideRow(o, a[0], a[1]) || insideRow(h, b[0], b[1])) return "hole"; }
    }
  }
  for (let i = 0; i < outers.length; i++) for (let j = 0; j < outers.length; j++) {
    if (i === j) continue;
    const a = outers[i]!, b = outers[j]!, q = clear(a.p, b.p);
    if (!q) return "regions";
    if (insideRow(b.p, q[0], q[1]) && !b.holes.some((h) => insideRow(h, q[0], q[1]))) return "regions";
  }
  return null;
}
function frameFault(f: Frame): boolean {
  if (!f || !f.o || !f.x || !f.y || !f.z) return true;
  const d = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], { x, y, z } = f;
  if (Math.abs(d(x, x) - 1) > 1e-6 || Math.abs(d(y, y) - 1) > 1e-6 || Math.abs(d(z, z) - 1) > 1e-6 || Math.abs(d(x, y)) > 1e-6 || Math.abs(d(y, z)) > 1e-6 || Math.abs(d(x, z)) > 1e-6) return true;
  return (x[1] * y[2] - x[2] * y[1]) * z[0] + (x[2] * y[0] - x[0] * y[2]) * z[1] + (x[0] * y[1] - x[1] * y[0]) * z[2] < 0.999;
}
/** What is wrong with a recipe as a drawing: a word for the first fault found, or null when it is one that can be built. The builders hand over nothing that has a fault, and `perfect` nothing
 * that got one from a snap.
 * - `numbers`: a number that is none. `frame`: the frame is not three unit directions square to each other, right-handed.
 * - of an outline: `sides` (none, or one straight side), `short` (a side without length), `open` (the last side does not end at the start), `flat` (it goes round no area), `radius`, `bulge`;
 *   `crossed`: an outline crosses itself or another of the same slab; `hole`: a hole not inside its outer, or two holes that overlap; `regions`: two areas of one slab that overlap.
 * - `height`: a slab or a cut of no or negative height. `axis`: a turned part's outline reaches across the axis.
 * - of a skin: `sections` (under two, or under three points), `count` (sections of unequal numbers of points), `order` (not rising along z), `flat` (a section round no area, or clockwise),
 *   `short` (two points in one place), `crossed`.
 * - of exact faces: `count` (triangles that name no corner, labels that name no shape or are not one per triangle). */
export function faultOf(recipe: Recipe): string | null {
  if (!recipe || !numbers(recipe)) return "numbers";
  if (recipe.kind === "surfaces") {
    const nv = recipe.vertices.length / 3, nt = recipe.triangles.length / 3;
    if (nt < 4 || nt !== Math.floor(nt) || nv !== Math.floor(nv) || recipe.label.length !== nt) return "count";
    for (let i = 0; i < recipe.triangles.length; i++) { const v = recipe.triangles[i]!; if (!(v >= 0 && v < nv) || v !== Math.floor(v)) return "count"; }
    for (let i = 0; i < nt; i++) { const l = recipe.label[i]!; if (!(l >= -1 && l < recipe.shapes.length) || l !== Math.floor(l)) return "count"; }
    return null;
  }
  if (frameFault(recipe.frame)) return "frame";
  const scale = extentOf(recipe), tiny = 1e-9 * scale;
  if (!(scale > 0)) return "flat";
  if (recipe.kind === "revolve") {
    const rows: V2[][] = [], f = isRing(recipe.profile as Outline) ? "sides" : lineFault(recipe.profile, scale, rows);
    if (f) return f;
    for (const q of rows[0]!) if (q[0] < -1e-7 * scale) return "axis";
    if (crossed(rows, 1e-6 * scale)) return "crossed";
  } else if (recipe.kind === "prism") {
    if (!Array.isArray(recipe.slabs) || !recipe.slabs.length) return "height";
    for (const s of recipe.slabs) { if (!(s.z1 - s.z0 > tiny)) return "height"; const f = regionsFault(s.regions, scale); if (f) return f; }
  } else {
    const n = recipe.sections[0]?.points.length ?? 0;
    if (recipe.sections.length < 2 || n < 3) return "sections";
    for (let i = 0; i < recipe.sections.length; i++) {
      const s = recipe.sections[i]!;
      if (s.points.length !== n) return "count";
      if (i && !(s.z - recipe.sections[i - 1]!.z > tiny)) return "order";
      if (!(areaOfPoints(s.points) > 1e-10 * scale * scale)) return "flat";
      for (let a = 0, b = n - 1; a < n; b = a++) if (Math.hypot(s.points[a]![0] - s.points[b]![0], s.points[a]![1] - s.points[b]![1]) <= tiny) return "short";
      if (crossed([s.points], 1e-6 * scale)) return "crossed";
    }
  }
  if (recipe.kind !== "loft") for (const c of recipe.cuts ?? []) {
    if (frameFault(c.frame)) return "frame";
    if (!(c.z1 - c.z0 > tiny)) return "height";
    const f = regionsFault(c.regions, Math.max(scale, 1e-9));
    if (f) return f;
  }
  return null;
}

// ---------- filling a flat area ----------
/** Ear clipping of a simple polygon: `ring` holds numbers into X and Y, counterclockwise; a number may come twice (where a bridge to a hole starts and ends). Triangles (the same numbers) go to `out`. */
function clip(X: ArrayLike<number>, Y: ArrayLike<number>, ring: number[], out: number[]): void {
  const n = ring.length;
  if (n < 3) return;
  const prev = new Int32Array(n), next = new Int32Array(n), reflex = new Uint8Array(n);
  for (let i = 0; i < n; i++) { prev[i] = (i + n - 1) % n; next[i] = (i + 1) % n; }
  const turn = (a: number, b: number, c: number): number => (X[b]! - X[a]!) * (Y[c]! - Y[a]!) - (Y[b]! - Y[a]!) * (X[c]! - X[a]!);
  let scale = 0;
  for (let i = 0; i < n; i++) scale = Math.max(scale, Math.abs(X[ring[i]!]!), Math.abs(Y[ring[i]!]!));
  const eps = 1e-12 * (scale * scale || 1);
  const mark = (i: number): void => { reflex[i] = turn(ring[prev[i]!]!, ring[i]!, ring[next[i]!]!) <= eps ? 1 : 0; };
  for (let i = 0; i < n; i++) mark(i);
  const blocked = (i: number): boolean => {
    const a = ring[prev[i]!]!, b = ring[i]!, c = ring[next[i]!]!;
    const x0 = Math.min(X[a]!, X[b]!, X[c]!), x1 = Math.max(X[a]!, X[b]!, X[c]!), y0 = Math.min(Y[a]!, Y[b]!, Y[c]!), y1 = Math.max(Y[a]!, Y[b]!, Y[c]!);
    for (let j = next[next[i]!]!; j !== prev[i]!; j = next[j]!) {
      if (!reflex[j]) continue; // (only a corner that turns inward can poke into an ear)
      const p = ring[j]!;
      if (p === a || p === b || p === c) continue; // (the other end of a bridge is not in its own way)
      const x = X[p]!, y = Y[p]!;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      if (turn(a, b, p) >= -eps && turn(b, c, p) >= -eps && turn(c, a, p) >= -eps) return true;
    }
    return false;
  };
  let left = n, i = 0, idle = 0, force = false;
  while (left > 3) {
    const ear = !reflex[i] && (force || !blocked(i));
    if (ear || (force && idle > left)) { // (nothing is an ear when the outline crosses itself: cut anyway so that it ends)
      const a = prev[i]!, c = next[i]!;
      out.push(ring[a]!, ring[i]!, ring[c]!);
      next[a] = c; prev[c] = a; left--;
      mark(a); mark(c);
      i = a; idle = 0; force = false;
    } else {
      i = next[i]!;
      if (++idle > left && !force) { force = true; idle = 0; }
    }
  }
  out.push(ring[prev[i]!]!, ring[i]!, ring[next[i]!]!);
}

/** One polygon out of an outline and its holes (rows of numbers into X and Y, all counterclockwise, none touching another): each hole is hung on the outline by a bridge walked there and back.
 * From the hole's rightmost point the bridge goes to the corner of the outline that can be seen from it (the way `earcut` and Eberly find it). */
function bridged(X: ArrayLike<number>, Y: ArrayLike<number>, outer: number[], holes: number[][]): number[] {
  if (!holes.length) return outer;
  let ring = outer.slice();
  const right = (h: number[]): number => { let m = 0; for (let i = 1; i < h.length; i++) if (X[h[i]!]! > X[h[m]!]!) m = i; return m; };
  const order = holes.map((h) => ({ h, m: right(h) })).sort((a, b) => X[b.h[b.m]!]! - X[a.h[a.m]!]! || Y[b.h[b.m]!]! - Y[a.h[a.m]!]!);
  const turn = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  for (const { h, m } of order) {
    const hx = X[h[m]!]!, hy = Y[h[m]!]!, n = ring.length;
    // the corner at place j of the ring looks toward the hole's point (a corner a bridge already used is there twice, and only one of the two does)
    const faces = (j: number): boolean => {
      const a = ring[(j + n - 1) % n]!, b = ring[j]!, c = ring[(j + 1) % n]!;
      const l1 = turn(X[a]!, Y[a]!, X[b]!, Y[b]!, hx, hy), l2 = turn(X[b]!, Y[b]!, X[c]!, Y[c]!, hx, hy);
      return turn(X[a]!, Y[a]!, X[b]!, Y[b]!, X[c]!, Y[c]!) >= 0 ? l1 >= 0 && l2 >= 0 : l1 >= 0 || l2 >= 0;
    };
    // the nearest side of the ring straight to the right
    let hit = Infinity, at = -1;
    for (let j = 0; j < n; j++) {
      const a = ring[j]!, b = ring[(j + 1) % n]!, ay = Y[a]!, by = Y[b]!;
      if (ay > hy || by < hy || ay === by) continue; // (seen from inside, the wall to the right runs upward)
      const x = X[a]! + ((hy - ay) * (X[b]! - X[a]!)) / (by - ay);
      if (x >= hx - 1e-12 && x < hit) { hit = x; at = X[a]! > X[b]! ? j : (j + 1) % n; }
    }
    if (at < 0) { // (no wall to the right: the hole is not inside; hang it on the nearest corner so that nothing is lost)
      let best = Infinity;
      for (let j = 0; j < n; j++) { const d = Math.hypot(X[ring[j]!]! - hx, Y[ring[j]!]! - hy); if (d < best) { best = d; at = j; } }
    } else {
      // a corner inside the triangle (hole point, hit, that end) hides the end: take the one nearest the ray's direction
      const px = X[ring[at]!]!, py = Y[ring[at]!]!;
      let bestTan = Infinity, bestX = Infinity, pick = faces(at) ? at : -1;
      if (pick >= 0) { bestTan = Math.abs(py - hy) / Math.max(px - hx, 1e-300); bestX = px; }
      const up = py >= hy;
      for (let j = 0; j < n; j++) {
        const v = ring[j]!, x = X[v]!, y = Y[v]!;
        if (x < hx || (j === at && pick === at)) continue;
        const same = v === ring[at]!;
        if (!same) {
          const s1 = turn(hx, hy, hit, hy, x, y), s2 = turn(hit, hy, px, py, x, y), s3 = turn(px, py, hx, hy, x, y);
          if (up ? s1 < 0 || s2 < 0 || s3 < 0 : s1 > 0 || s2 > 0 || s3 > 0) continue;
        }
        if (!faces(j)) continue;
        const tan = Math.abs(y - hy) / Math.max(x - hx, 1e-300);
        if (tan < bestTan - 1e-15 || (Math.abs(tan - bestTan) <= 1e-15 && x < bestX)) { bestTan = tan; bestX = x; pick = j; }
      }
      if (pick >= 0) at = pick;
    }
    const walk: number[] = [];
    for (let k = 0; k <= h.length; k++) walk.push(h[(m + h.length - (k % h.length)) % h.length]!); // (round the hole clockwise, back to where it began)
    ring = [...ring.slice(0, at + 1), ...walk, ...ring.slice(at)];
  }
  return ring;
}

/** The triangles that fill an outline with holes; numbers into X and Y, counterclockwise. */
function fill(X: ArrayLike<number>, Y: ArrayLike<number>, outer: number[], holes: number[][]): number[] {
  const out: number[] = [];
  clip(X, Y, bridged(X, Y, outer, holes), out);
  return out;
}

// ---------- the builder all kinds share ----------
interface Build { v: number[]; t: number[] }
const place = (f: Frame, b: Build, x: number, y: number, z: number): number => {
  b.v.push(f.o[0] + f.x[0] * x + f.y[0] * y + f.z[0] * z, f.o[1] + f.x[1] * x + f.y[1] * y + f.z[1] * z, f.o[2] + f.x[2] * x + f.y[2] * y + f.z[2] * z);
  return b.v.length / 3 - 1;
};
const finish = (b: Build): Mesh => ({ vertices: Float64Array.from(b.v), triangles: Uint32Array.from(b.t) });

// ---------- revolve ----------
function revolve(frame: Frame, profile: Loop, chord: number): Mesh {
  const b: Build = { v: [], t: [] };
  let pts = outlinePoints(profile, chord);
  if (areaOfPoints(pts) < 0) pts = pts.reverse(); // (drawn clockwise: the same part)
  let far = 0, tall = 0;
  for (const p of pts) { far = Math.max(far, p[0]); tall = Math.max(tall, Math.abs(p[1])); }
  const on = 1e-9 * Math.max(far, tall, 1), n = Math.max(12, Math.ceil(TAU / stepOf(far, chord))), cos = new Float64Array(n), sin = new Float64Array(n), wide = even(n);
  for (let k = 0; k < n; k++) { cos[k] = Math.cos((TAU * k) / n); sin[k] = Math.sin((TAU * k) / n); }
  // a point on the axis is one corner; any other a ring of n
  const first = new Int32Array(pts.length), axis = new Uint8Array(pts.length);
  for (let i = 0; i < pts.length; i++) {
    const [r, z] = pts[i]!;
    if (r <= on) { axis[i] = 1; first[i] = place(frame, b, 0, 0, z); } else { first[i] = b.v.length / 3; for (let k = 0; k < n; k++) place(frame, b, r * wide * cos[k]!, r * wide * sin[k]!, z); }
  }
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    if (axis[i] && axis[j]) continue; // (a side on the axis makes no surface)
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n, a0 = first[i]! + (axis[i] ? 0 : k), a1 = first[i]! + (axis[i] ? 0 : k1), b0 = first[j]! + (axis[j] ? 0 : k), b1 = first[j]! + (axis[j] ? 0 : k1);
      if (!axis[i]) b.t.push(a0, a1, b0);
      if (!axis[j]) b.t.push(b0, a1, b1);
    }
  }
  return finish(b);
}

// ---------- prism ----------
interface Row { pts: V2[]; base: number; area: number; x0: number; x1: number; y0: number; y1: number }
/** Whether the point lies inside the row of points (a ray to the right crosses it an odd number of times). */
function within(r: Row, x: number, y: number): boolean {
  if (x < r.x0 || x > r.x1 || y < r.y0 || y > r.y1) return false;
  let inside = false;
  const p = r.pts;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const yi = p[i]![1], yj = p[j]![1];
    if (yi > y !== yj > y && x < p[i]![0] + ((y - yi) * (p[j]![0] - p[i]![0])) / (yj - yi)) inside = !inside;
  }
  return inside;
}
/** Whether two rows of points touch or cross anywhere. */
function meet(a: Row, b: Row, eps: number): boolean {
  if (a.x1 < b.x0 - eps || b.x1 < a.x0 - eps || a.y1 < b.y0 - eps || b.y1 < a.y0 - eps) return false;
  const P = a.pts, Q = b.pts;
  for (let i = 0, i0 = P.length - 1; i < P.length; i0 = i++) {
    const ax = P[i0]![0], ay = P[i0]![1], bx = P[i]![0], by = P[i]![1], lx = Math.min(ax, bx) - eps, hx = Math.max(ax, bx) + eps, ly = Math.min(ay, by) - eps, hy = Math.max(ay, by) + eps;
    if (hx < b.x0 || lx > b.x1 || hy < b.y0 || ly > b.y1) continue;
    const ux = bx - ax, uy = by - ay, ul = Math.hypot(ux, uy) || 1;
    for (let j = 0, j0 = Q.length - 1; j < Q.length; j0 = j++) {
      const cx = Q[j0]![0], cy = Q[j0]![1], dx = Q[j]![0], dy = Q[j]![1];
      if (Math.max(cx, dx) < lx || Math.min(cx, dx) > hx || Math.max(cy, dy) < ly || Math.min(cy, dy) > hy) continue;
      const vx = dx - cx, vy = dy - cy, vl = Math.hypot(vx, vy) || 1;
      // how far each end stands off the other side's line, with a sign
      const s1 = (ux * (cy - ay) - uy * (cx - ax)) / ul, s2 = (ux * (dy - ay) - uy * (dx - ax)) / ul, s3 = (vx * (ay - cy) - vy * (ax - cx)) / vl, s4 = (vx * (by - cy) - vy * (bx - cx)) / vl;
      if ((s1 > eps && s2 > eps) || (s1 < -eps && s2 < -eps) || (s3 > eps && s4 > eps) || (s3 < -eps && s4 < -eps)) continue;
      if (Math.abs(s1) <= eps && Math.abs(s2) <= eps) { // (on one line: they touch when their spans along it overlap)
        const t0 = ((cx - ax) * ux + (cy - ay) * uy) / ul, t1 = ((dx - ax) * ux + (dy - ay) * uy) / ul;
        if (Math.max(t0, t1) < -eps || Math.min(t0, t1) > ul + eps) continue;
      }
      return true;
    }
  }
  return false;
}

function prism(frame: Frame, slabs: { z0: number; z1: number; regions: Region[] }[], chord: number): Mesh {
  const b: Build = { v: [], t: [] };
  const rows: Row[] = [], byKey = new Map<string, number>();
  let total = 0, span = 0;
  // every outline as a row of points, counterclockwise, starting at its lowest leftmost point: the same outline in two slabs is then the same row, whichever way and from wherever it was drawn
  const rowOf = (o: Outline): number => {
    let pts = outlinePoints(o, chord);
    if (areaOfPoints(pts) < 0) pts = pts.reverse();
    let m = 0;
    for (let i = 1; i < pts.length; i++) if (pts[i]![0] < pts[m]![0] - 1e-9 || (Math.abs(pts[i]![0] - pts[m]![0]) <= 1e-9 && pts[i]![1] < pts[m]![1])) m = i;
    pts = [...pts.slice(m), ...pts.slice(0, m)];
    const key = pts.map((p) => `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`).join(";");
    const known = byKey.get(key);
    if (known !== undefined) return known;
    const r: Row = { pts, base: total, area: areaOfPoints(pts), x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const p of pts) { r.x0 = Math.min(r.x0, p[0]); r.x1 = Math.max(r.x1, p[0]); r.y0 = Math.min(r.y0, p[1]); r.y1 = Math.max(r.y1, p[1]); span = Math.max(span, Math.abs(p[0]), Math.abs(p[1])); }
    total += pts.length;
    rows.push(r); byKey.set(key, rows.length - 1);
    return rows.length - 1;
  };
  const made = slabs.filter((s) => Math.abs(s.z1 - s.z0) > 1e-9).map((s) => ({ z0: Math.min(s.z0, s.z1), z1: Math.max(s.z0, s.z1), regions: s.regions.map((r) => ({ outer: rowOf(r.outer), holes: r.holes.map(rowOf) })).filter((r) => rows[r.outer]!.pts.length >= 3) }));
  const X = new Float64Array(total), Y = new Float64Array(total);
  for (const r of rows) for (let i = 0; i < r.pts.length; i++) { X[r.base + i] = r.pts[i]![0]; Y[r.base + i] = r.pts[i]![1]; }
  const numbers = (g: number): number[] => rows[g]!.pts.map((_, i) => rows[g]!.base + i);
  const eps = 1e-7 * Math.max(span, 1);
  let apart = true;
  for (let i = 0; i < rows.length && apart; i++) for (let j = i + 1; j < rows.length; j++) if (meet(rows[i]!, rows[j]!, eps)) { apart = false; break; }

  type Reg = { outer: number; holes: number[] };
  const wall = (g: number, lo: (i: number) => number, hi: (i: number) => number, solidInside: boolean): void => {
    const n = rows[g]!.pts.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = lo(i), c = lo(j), d = hi(j), e = hi(i);
      if (solidInside) b.t.push(a, c, d, a, d, e); else b.t.push(a, d, c, a, e, d); // (walking counterclockwise, outside is to the right)
    }
  };

  if (!apart) {
    // outlines touch or cross (a step flush with the slab below, say): each slab is made closed on its own. The slabs then lie against each other with their caps left in between:
    // what the part holds is still right, but it is several closed skins, not one.
    for (const s of made) for (const r of s.regions) {
      const lo = new Map<number, number>(), hi = new Map<number, number>();
      for (const g of [r.outer, ...r.holes]) for (const i of numbers(g)) { lo.set(i, place(frame, b, X[i]!, Y[i]!, s.z0)); hi.set(i, place(frame, b, X[i]!, Y[i]!, s.z1)); }
      const tris = fill(X, Y, numbers(r.outer), r.holes.map(numbers));
      for (let k = 0; k < tris.length; k += 3) { b.t.push(lo.get(tris[k]!)!, lo.get(tris[k + 2]!)!, lo.get(tris[k + 1]!)!); b.t.push(hi.get(tris[k]!)!, hi.get(tris[k + 1]!)!, hi.get(tris[k + 2]!)!); }
      wall(r.outer, (i) => lo.get(rows[r.outer]!.base + i)!, (i) => hi.get(rows[r.outer]!.base + i)!, true);
      for (const g of r.holes) wall(g, (i) => lo.get(rows[g]!.base + i)!, (i) => hi.get(rows[g]!.base + i)!, false);
    }
    return finish(b);
  }

  // no two outlines touch: they nest. Between two heights the part is the same all the way up, so the flat is cut into fields by the outlines there, and each field is solid or not.
  const zs: number[] = [];
  for (const z of made.flatMap((s) => [s.z0, s.z1]).sort((p, q) => p - q)) if (!zs.length || z - zs[zs.length - 1]! > 1e-9) zs.push(z);
  const layers: Reg[][] = [];
  for (let k = 0; k + 1 < zs.length; k++) { const mid = (zs[k]! + zs[k + 1]!) / 2; layers.push(made.filter((s) => s.z0 < mid && s.z1 > mid).flatMap((s) => s.regions)); }
  const solid = (k: number, x: number, y: number): boolean => k >= 0 && k < layers.length && layers[k]!.some((r) => within(rows[r.outer]!, x, y) && !r.holes.some((h) => within(rows[h]!, x, y)));
  const used = (regs: Reg[]): number[] => [...new Set(regs.flatMap((r) => [r.outer, ...r.holes]))];
  /** The fields a set of outlines cuts the flat into: for each outline the field just inside it (its triangles, and a point of it), and the outline it lies in (-1: none). */
  const fields = (set: number[]): { g: number; parent: number; tris: number[]; x: number; y: number }[] => {
    const parent = set.map((g) => {
      let best = -1;
      const p = rows[g]!.pts[0]!;
      for (const h of set) if (h !== g && rows[h]!.area > rows[g]!.area && within(rows[h]!, p[0], p[1]) && (best < 0 || rows[h]!.area < rows[best]!.area)) best = h;
      return best;
    });
    return set.map((g, n) => {
      const tris = fill(X, Y, numbers(g), set.filter((_, m) => parent[m] === g).map(numbers));
      let big = -1, x = 0, y = 0;
      for (let k = 0; k < tris.length; k += 3) {
        const a = tris[k]!, c = tris[k + 1]!, d = tris[k + 2]!, area = (X[c]! - X[a]!) * (Y[d]! - Y[a]!) - (Y[c]! - Y[a]!) * (X[d]! - X[a]!);
        if (area > big) { big = area; x = (X[a]! + X[c]! + X[d]!) / 3; y = (Y[a]! + Y[c]! + Y[d]!) / 3; }
      }
      return { g, parent: parent[n]!, tris, x, y };
    });
  };
  const ids = new Int32Array(zs.length * total).fill(-1);
  const id = (level: number, i: number): number => { const k = level * total + i; if (ids[k]! < 0) ids[k] = place(frame, b, X[i]!, Y[i]!, zs[level]!); return ids[k]!; };
  // flats: at each height, a field that is solid below and not above faces up; the other way round it faces down
  for (let level = 0; level < zs.length; level++) {
    for (const f of fields(used([...(layers[level - 1] ?? []), ...(layers[level] ?? [])]))) {
      const below = solid(level - 1, f.x, f.y), above = solid(level, f.x, f.y);
      if (below === above) continue;
      for (let k = 0; k < f.tris.length; k += 3) b.t.push(id(level, f.tris[k]!), id(level, f.tris[k + (below ? 1 : 2)]!), id(level, f.tris[k + (below ? 2 : 1)]!));
    }
  }
  // walls: an outline stands as a wall where the field inside it is solid and the one outside is not, or the other way round
  for (let k = 0; k < layers.length; k++) {
    const fs = fields(used(layers[k]!)), state = new Map<number, boolean>();
    for (const f of fs) state.set(f.g, solid(k, f.x, f.y));
    for (const f of fs) {
      const inside = state.get(f.g)!, outside = f.parent >= 0 && state.get(f.parent)!;
      if (inside !== outside) wall(f.g, (i) => id(k, rows[f.g]!.base + i), (i) => id(k + 1, rows[f.g]!.base + i), inside);
    }
  }
  return finish(b);
}

// ---------- loft ----------
function loft(frame: Frame, given: { z: number; points: V2[] }[], chord: number): Mesh {
  const b: Build = { v: [], t: [] };
  const sections = given.filter((s) => s.points.length >= 3).slice().sort((p, q) => p.z - q.z);
  const count = sections.length, n = count ? Math.min(...sections.map((s) => s.points.length)) : 0;
  if (count < 2 || n < 3) return finish(b);
  // along z: each point's track is a cubic through its places in the sections, its slope at a section taken from the sections on both sides
  const slope: Float64Array[] = sections.map(() => new Float64Array(2 * n));
  const rise = (k: number, i: number, c: number): number => (sections[k + 1]!.points[i]![c]! - sections[k]!.points[i]![c]!) / Math.max(sections[k + 1]!.z - sections[k]!.z, 1e-12);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
    for (let k = 1; k + 1 < count; k++) {
      const h0 = sections[k]!.z - sections[k - 1]!.z, h1 = sections[k + 1]!.z - sections[k]!.z;
      slope[k]![2 * i + c] = (h1 * rise(k - 1, i, c) + h0 * rise(k, i, c)) / Math.max(h0 + h1, 1e-12);
    }
    slope[0]![2 * i + c] = count > 2 ? (3 * rise(0, i, c) - slope[1]![2 * i + c]!) / 2 : rise(0, i, c); // (at the ends the track runs out without bending)
    slope[count - 1]![2 * i + c] = count > 2 ? (3 * rise(count - 2, i, c) - slope[count - 2]![2 * i + c]!) / 2 : rise(count - 2, i, c);
  }
  const rings: { z: number; p: V2[] }[] = [];
  for (let k = 0; k + 1 < count; k++) {
    const h = sections[k + 1]!.z - sections[k]!.z;
    let bend = 0;
    for (let i = 0; i < 2 * n; i++) bend = Math.max(bend, (Math.abs(slope[k]![i]! - slope[k + 1]![i]!) * h) / 8);
    const steps = Math.max(1, Math.min(400, Math.ceil(Math.sqrt(bend / chord))));
    for (let s = 0; s < steps + (k + 2 === count ? 1 : 0); s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t, w0 = 2 * t3 - 3 * t2 + 1, w1 = (t3 - 2 * t2 + t) * h, w2 = -2 * t3 + 3 * t2, w3 = (t3 - t2) * h, p: V2[] = [];
      for (let i = 0; i < n; i++) p.push([
        w0 * sections[k]!.points[i]![0] + w1 * slope[k]![2 * i]! + w2 * sections[k + 1]!.points[i]![0] + w3 * slope[k + 1]![2 * i]!,
        w0 * sections[k]!.points[i]![1] + w1 * slope[k]![2 * i + 1]! + w2 * sections[k + 1]!.points[i]![1] + w3 * slope[k + 1]![2 * i + 1]!,
      ]);
      rings.push({ z: sections[k]!.z + t * h, p });
    }
  }
  // around: the same smooth closed curve through each ring's points, cut into the same number of pieces everywhere so that the rings stay matched
  let m = 1;
  for (const s of sections) for (let i = 0; i < n; i++) m = Math.max(m, pieces(s.points[(i + n - 1) % n]!, s.points[i]!, s.points[(i + 1) % n]!, s.points[(i + 2) % n]!, chord));
  m = Math.min(m, 256);
  const per = n * m, flip = areaOfPoints(sections[0]!.points.slice(0, n)) < 0;
  const X = new Float64Array(rings.length * per), Y = new Float64Array(rings.length * per);
  for (let r = 0; r < rings.length; r++) {
    const p = rings[r]!.p;
    for (let i = 0; i < n; i++) for (let s = 0; s < m; s++) {
      const q = s === 0 ? p[i]! : smooth(p[(i + n - 1) % n]!, p[i]!, p[(i + 1) % n]!, p[(i + 2) % n]!, s / m), at = r * per + i * m + s;
      X[at] = q[0]; Y[at] = q[1];
      place(frame, b, q[0], q[1], rings[r]!.z);
    }
  }
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < per; i++) {
    const j = (i + 1) % per, a = r * per + i, c = r * per + j, d = (r + 1) * per + j, e = (r + 1) * per + i;
    if (flip) b.t.push(a, d, c, a, e, d); else b.t.push(a, c, d, a, d, e);
  }
  // flat ends
  for (const r of [0, rings.length - 1]) {
    const ring: number[] = [];
    for (let i = 0; i < per; i++) ring.push(r * per + (flip ? per - 1 - i : i));
    const tris: number[] = [];
    clip(X, Y, ring, tris);
    for (let k = 0; k < tris.length; k += 3) b.t.push(tris[k]!, tris[k + (r === 0 ? 2 : 1)]!, tris[k + (r === 0 ? 1 : 2)]!);
  }
  return finish(b);
}

// ---------- all kinds ----------
function made(recipe: Recipe, chord: number, cull: boolean): Mesh {
  if (recipe.kind === "revolve") return recipe.sweeps?.length || recipe.turns?.length ? withSweeps(revolve(recipe.frame, recipe.profile, chord), recipe, chord, cull) : revolve(recipe.frame, recipe.profile, chord);
  if (recipe.kind === "prism") return recipe.sweeps?.length || recipe.turns?.length ? withSweeps(prism(recipe.frame, recipe.slabs, chord), recipe, chord, cull) : prism(recipe.frame, recipe.slabs, chord);
  if (recipe.kind === "loft") return loft(recipe.frame, recipe.sections, chord);
  return { vertices: recipe.vertices, triangles: recipe.triangles };
}

/** The surface of a swept piece: its section set down at points along the path, `n` points a ring, one ring after another. */
export function sweepRings({ section, path }: Sweep, chord: number): { points: V3[]; n: number; stations: number } {
    const ring = outlinePoints(section.outline, chord), n = ring.length, F = path.frame, at: { p: V2; d: V2 }[] = [];
    let from = path.start;
    for (const side of path.sides) {
      const dx = side.to[0] - from[0], dy = side.to[1] - from[1], chordLen = Math.hypot(dx, dy), half = side.kind === "arc" ? -2 * Math.atan(2 * side.bulge) : 0; // (half the angle turned, as `pieces.ts` wrote it)
      const steps = Math.max(2, Math.ceil(chordLen / Math.max(1, 20 * chord)));
      const cx = dx / (chordLen || 1), cy = dy / (chordLen || 1);
      for (let i = at.length ? 1 : 0; i <= steps; i++) {
        const s = i / steps;
        if (Math.abs(half) < 1e-6) at.push({ p: [from[0] + s * dx, from[1] + s * dy], d: [cx, cy] });
        else {
          const R = chordLen / (2 * Math.sin(half)), a0 = Math.atan2(cy, cx) - half, a = a0 + s * 2 * half;
          at.push({ p: [from[0] + R * (Math.sin(a) - Math.sin(a0)), from[1] - R * (Math.cos(a) - Math.cos(a0))], d: [Math.cos(a), Math.sin(a)] });
        }
      }
      from = side.to;
    }
    const points: V3[] = [];
    for (const { p, d } of at) {
      const o = [0, 1, 2].map((q) => F.o[q]! + p[0] * F.x[q]! + p[1] * F.y[q]!), z = [0, 1, 2].map((q) => d[0] * F.x[q]! + d[1] * F.y[q]!), x = F.z;
      const y = [z[1]! * x[2] - z[2]! * x[1], z[2]! * x[0] - z[0]! * x[2], z[0]! * x[1] - z[1]! * x[0]];
      for (const s of ring) points.push([0, 1, 2].map((q) => o[q]! + s[0] * x[q]! + s[1] * y[q]!) as V3);
    }
    return { points, n, stations: at.length };
}

/** Whether a point lies inside one of the pieces of a recipe: the body's surface there is under the piece and is none of the part's (the triangles of this module keep it, as they are not a union). */
export function covered(recipe: Recipe, chord: number): (p: readonly [number, number, number]) => boolean {
  if (recipe.kind !== "revolve" && recipe.kind !== "prism") return () => false;
  chord = Math.max(chord, 1e-5 * extentOf(recipe)); // (as `tessellate` has it)
  const turns = (recipe.turns ?? []).map((t) => ({ f: t.frame, loop: outlinePoints(t.profile, chord) }));
  const balls = (recipe.sweeps ?? []).flatMap((s) => {
    const { points, n, stations } = sweepRings(s, chord);
    return Array.from({ length: stations }, (_, i) => {
      const ring = points.slice(i * n, i * n + n), c = [0, 1, 2].map((j) => ring.reduce((a, p) => a + p[j]!, 0) / n);
      return { c, r: Math.min(...ring.map((p) => Math.hypot(p[0] - c[0]!, p[1] - c[1]!, p[2] - c[2]!))) };
    });
  });
  return (p) => balls.some((b) => Math.hypot(p[0] - b.c[0]!, p[1] - b.c[1]!, p[2] - b.c[2]!) < b.r) || turns.some(({ f, loop }) => {
    const d = [p[0] - f.o[0], p[1] - f.o[1], p[2] - f.o[2]] as const, h = d[0] * f.z[0] + d[1] * f.z[1] + d[2] * f.z[2], r = Math.sqrt(Math.max(0, d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - h * h));
    let on = false;
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const a = loop[i]!, b = loop[j]!; if (a[1] > h !== b[1] > h && r < a[0] + ((h - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) on = !on; }
    return on;
  });
}

/** The skins of the pieces swept along paths, added to the body's mesh. What lies inside the body is left out (the ends, which run into it), so the answer is to look at and to measure, not closed. */
function withSweeps(body: Mesh, recipe: Extract<Recipe, { kind: "revolve" | "prism" }>, chord: number, cull: boolean): Mesh {
  const v = Array.from(body.vertices), t = Array.from(body.triangles), f = recipe.frame;
  const within = (loop: V2[], x: number, y: number): boolean => { let on = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const a = loop[i]!, b = loop[j]!; if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) on = !on; } return on; };
  const profile = recipe.kind === "revolve" ? outlinePoints(recipe.profile, chord) : [];
  const slabs = recipe.kind === "prism" ? recipe.slabs.map((s) => ({ z0: s.z0, z1: s.z1, regions: s.regions.map((g) => ({ outer: outlinePoints(g.outer, chord), holes: g.holes.map((h) => outlinePoints(h, chord)) })) })) : [];
  const buried = (p: V3): boolean => {
    if (!cull) return false;
    const d = [p[0] - f.o[0], p[1] - f.o[1], p[2] - f.o[2]] as const, dot = (a: readonly number[]): number => d[0] * a[0]! + d[1] * a[1]! + d[2] * a[2]!, h = dot(f.z);
    if (recipe.kind === "revolve") return within(profile, Math.sqrt(Math.max(0, d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - h * h)), h);
    const x = dot(f.x), y = dot(f.y);
    return slabs.some((s) => h > s.z0 && h < s.z1 && s.regions.some((g) => within(g.outer, x, y) && !g.holes.some((o) => within(o, x, y))));
  };
  for (const sweep of recipe.sweeps ?? []) {
    const { points, n, stations } = sweepRings(sweep, chord), first = v.length / 3;
    for (const p of points) v.push(...p);
    const put = (a: number, b: number, c: number): void => { if (!buried([0, 1, 2].map((q) => (points[a]![q]! + points[b]![q]! + points[c]![q]!) / 3) as V3)) t.push(first + a, first + b, first + c); };
    for (let i = 0; i + 1 < stations; i++) for (let k = 0; k < n; k++) { const l = (k + 1) % n; put(i * n + k, i * n + l, (i + 1) * n + l); put(i * n + k, (i + 1) * n + l, (i + 1) * n + k); }
    // (the two ends closed: a fan from each end ring's middle)
    for (const [ring, last] of [[0, false], [stations - 1, true]] as const) {
      const at = points.slice(ring * n, (ring + 1) * n), middle = [0, 1, 2].map((q) => at.reduce((a, p) => a + p[q]!, 0) / n) as V3;
      if (buried(middle)) continue;
      const c = v.length / 3;
      v.push(...middle);
      for (let k = 0; k < n; k++) { const a = first + ring * n + k, b = first + ring * n + ((k + 1) % n); if (last) t.push(c, a, b); else t.push(c, b, a); }
    }
  }
  for (const turn of recipe.turns ?? []) {
    const skin = revolve(turn.frame, turn.profile, chord), first = v.length / 3, at = (i: number): V3 => [skin.vertices[3 * i]!, skin.vertices[3 * i + 1]!, skin.vertices[3 * i + 2]!];
    for (let i = 0; i < skin.vertices.length; i++) v.push(skin.vertices[i]!);
    for (let i = 0; i < skin.triangles.length; i += 3) { const [a, b, c] = [skin.triangles[i]!, skin.triangles[i + 1]!, skin.triangles[i + 2]!], p = at(a), q = at(b), s = at(c); if (!buried([0, 1, 2].map((j) => (p[j]! + q[j]! + s[j]!) / 3) as V3)) t.push(first + a, first + b, first + c); }
  }
  return { vertices: v, triangles: t };
}

/** The recipe as a closed triangle mesh facing outward, corners shared, no triangle further than `chord` (the sag, mm; 0.02 when not given) from the true surface. The sag is widened where the part
 * would get more than about 200,000 triangles, and is never under a hundred-thousandth of the part's size.
 * - `cuts` are not taken away.
 * - A prism whose outlines do not touch one another (each inside or outside the others, or the very same) comes out as one skin: the flats between stacked slabs are only where one covers the other not.
 *   Where outlines touch or cross (a step flush with the slab under it), each slab is closed on its own and they lie against each other: right in what it holds, but with flats left inside.
 * - A loft's skin is smooth both ways: along z a cubic through each point's places, around a Catmull-Rom curve (centripetal) through the points of a section. */
export function tessellate(recipe: Recipe, chord: number = CHORD, /** of a body with pieces, leave out what is buried inside the body (for measuring; the skin is then open there) */ cull = false): Mesh {
  if (recipe.kind === "surfaces") return made(recipe, chord, cull);
  // (never finer than a hundred-thousandth of the part: a part of a kilometre asked for at 0.2 mm was made five times over, seconds each, before the widening below had it small enough)
  let sag = Math.max(chord > 0 ? chord : CHORD, 1e-5 * extentOf(recipe)), mesh = made(recipe, sag, cull);
  for (let round = 0; round < 8 && mesh.triangles.length / 3 > MOST; round++) {
    sag *= Math.max(1.5, Math.pow(mesh.triangles.length / 3 / MOST, 1.3));
    mesh = made(recipe, sag, cull);
  }
  return mesh;
}

/** What a closed mesh holds (negative when it faces inward). */
export function volumeOfMesh(mesh: Mesh): number {
  const V = mesh.vertices, T = mesh.triangles;
  let s = 0;
  for (let t = 0; t + 2 < T.length; t += 3) {
    const a = 3 * T[t]!, b = 3 * T[t + 1]!, c = 3 * T[t + 2]!;
    s += V[a]! * (V[b + 1]! * V[c + 2]! - V[b + 2]! * V[c + 1]!) + V[a + 1]! * (V[b + 2]! * V[c]! - V[b]! * V[c + 2]!) + V[a + 2]! * (V[b]! * V[c + 1]! - V[b + 1]! * V[c]!);
  }
  return s / 6;
}

/** What the part holds, mm³, before its cuts. A revolve: exact for lines and arcs (the area of the profile times the way its middle travels). A prism: the slabs' areas times their heights, right when
 * no two slabs share a height. A loft and `surfaces`: measured on their triangles (a loft's at a fine sag). */
export function volumeOf(recipe: Recipe): number {
  if (recipe.kind === "revolve") {
    const p = outlinePoints(recipe.profile, 1e-7);
    let s = 0;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = Math.max(0, p[j]![0]), c = Math.max(0, p[i]![0]); s += (a * p[i]![1] - c * p[j]![1]) * (a + c); } // (area times the distance of its middle from the axis, side by side)
    return Math.abs((TAU * s) / 6);
  }
  if (recipe.kind === "prism") return recipe.slabs.reduce((v, s) => v + Math.abs(s.z1 - s.z0) * s.regions.reduce((a, r) => a + Math.abs(areaOf(r.outer)) - r.holes.reduce((h, o) => h + Math.abs(areaOf(o)), 0), 0), 0);
  if (recipe.kind === "loft") return Math.abs(volumeOfMesh(tessellate(recipe, 0.002)));
  return volumeOfMesh(recipe);
}
