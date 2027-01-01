// Mesh to CAD (`dec_mesh_to_cad`): the mesh read as a pulled (extruded) part, or as steps pulled along one direction and stacked. The direction and the heights of the flat faces square to it
// come from `global.ts`; between each two heights the mesh is cut several times, the cuts are laid over each other so that the roughness of a scan averages out, and the mean line is made an exact
// outline (`outline.ts`). What is the same in two steps (a hole that goes through, a wall that runs on) is made the very same outline, since the steps are joined to one body afterwards.
// On a scan the outline `outline.ts` gives is not taken as it comes: it is asked for more than once, each answer is put right (shallow arcs made straight sides, the scanner's rounded corners made
// sharp, straight sides set again by their own points) and the simplest that still explains the points is kept (`outlineOf`); and the direction is set finer by all of the walls and faces (`aimed`).
// Pure numbers in, plain data out; no chance in it.
import { isRing, type V2, type V3, type Frame, type Outline, type Loop, type Region, type Recipe, type Knobs, type Fit } from "./types.ts";
import { cross, dot, unit, square, add, mul, sigma0, eigen3 } from "./kit.ts";
import { prepared, fitOf, smoothedNormals, type Prepared } from "./prepare.ts";
import { pullAxis, mainFrame } from "./global.ts";
import { sliceAt, fitOutline, flatten, distToOutline, arcOf } from "./outline.ts";
import { tessellate, faultOf } from "./tessellate.ts";
import { edgeOf } from "./knobs.ts";

type Box = [number, number, number, number];
/** One closed line of a step: the cuts through it that are the same line (`raws`; the first is the one the others were matched to), their mean, and the exact outline made of it. */
interface Item { raws: V2[][]; pts: V2[]; box: Box; area: number; outline: Outline; /** the number of its group: lines of several steps that are one outline */ group: number }
/** What is the same for every step: the knobs (their `within` is what an outline may stand off its points), whether the mesh is rough, and how far apart the points of a mean line are set. */
interface How { k: Knobs; rough: boolean; /** the scanner rounded the edges */ rounded: boolean; step: number }
interface Step { z0: number; z1: number; items: Item[] }

// ---------- closed lines of points ----------
function areaOf(p: V2[]): number {
  let s = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j]![0] * p[i]![1] - p[i]![0] * p[j]![1];
  return s / 2;
}
function boxOf(p: V2[]): Box {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of p) { if (q[0] < b[0]) b[0] = q[0]; if (q[1] < b[1]) b[1] = q[1]; if (q[0] > b[2]) b[2] = q[0]; if (q[1] > b[3]) b[3] = q[1]; }
  return b;
}
function holds(p: V2[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i]!, b = p[j]!;
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) inside = !inside;
  }
  return inside;
}
/** The point of the closed line `l` nearest to (x, y), written into `out`; given back: the number of the piece it lies on. With `about` (a piece) only the 24 pieces either side of it are asked. */
function nearestOf(l: V2[], x: number, y: number, out: V2, about = -1): number {
  const n = l.length, whole = about < 0 || n <= 49, i0 = whole ? 0 : about - 24 + n, count = whole ? n : 49;
  let best = Infinity, at = 0;
  for (let c = 0; c < count; c++) {
    const i = (i0 + c) % n, a = l[i === 0 ? n - 1 : i - 1]!, b = l[i]!, ex = b[0] - a[0], ey = b[1] - a[1], ee = ex * ex + ey * ey;
    let t = ee > 0 ? ((x - a[0]) * ex + (y - a[1]) * ey) / ee : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = a[0] + t * ex, qy = a[1] + t * ey, d = (qx - x) * (qx - x) + (qy - y) * (qy - y);
    if (d < best) { best = d; at = i; out[0] = qx; out[1] = qy; }
  }
  return at;
}
/** Several cuts of the same wall made one line: the corners of `ref` (and points between them no more than `step` apart), each moved to the mean of the points nearest to it on every one of `all`.
 * Roughness that differs from cut to cut averages out; on an exact mesh the cuts are the same line and it comes back as it was, corners and all. */
function meanOf(ref: V2[], all: V2[][], step: number): V2[] {
  const out = dense(ref, step), q: V2 = [0, 0];
  if (all.length < 2) return out;
  const sx = new Float64Array(out.length), sy = new Float64Array(out.length);
  for (const l of all) {
    // (the next point's nearest lies close to the last one's: only the pieces about it are asked, and all of them again when that lands further off than the last did and a step more)
    let at = -1, last = 0;
    for (let i = 0; i < out.length; i++) {
      const p = out[i]!;
      at = nearestOf(l, p[0], p[1], q, at);
      let d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (i > 0 && d > 1.5 * last + Math.hypot(p[0] - out[i - 1]![0], p[1] - out[i - 1]![1])) { at = nearestOf(l, p[0], p[1], q); d = Math.hypot(q[0] - p[0], q[1] - p[1]); }
      last = d; sx[i]! += q[0]; sy[i]! += q[1];
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = [sx[i]! / all.length, sy[i]! / all.length];
  return out;
}

/** Are the mesh's edges rounded off, as a scanner leaves them? They are when hardly any two neighbouring triangles meet at nearly a right angle or sharper: the length of such sides is under
 * 1.5 times the root of the area (measured: 3 to 40 on exports with grain put on, 0.2 to 0.8 on scans of the same parts). */
function roundedOf(m: Prepared): boolean {
  const { nt, adj, tn, P, T } = m;
  let length = 0;
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const o = adj[3 * t + e]!;
    if (o <= t || tn[3 * t]! * tn[3 * o]! + tn[3 * t + 1]! * tn[3 * o + 1]! + tn[3 * t + 2]! * tn[3 * o + 2]! >= 0.1) continue;
    const a = 3 * T[3 * t + e]!, b = 3 * T[3 * t + ((e + 1) % 3)]!;
    length += Math.hypot(P[a]! - P[b]!, P[a + 1]! - P[b + 1]!, P[a + 2]! - P[b + 2]!);
  }
  return length < 1.5 * Math.sqrt(m.area);
}
/** Is the mesh rough (a scan), or exact (an export)? And are its edges rounded off? Both asked once a mesh. A smooth mesh with rounded edges is not taken for a scan: a twisted handle exported
 * is one too (tried: it came back a block, 0.76 mm off). */
const kinds = new WeakMap<Prepared, { rough: boolean; rounded: boolean }>();
function kindOf(m: Prepared): { rough: boolean; rounded: boolean } {
  let k = kinds.get(m);
  if (!k) { const rough = m.noise > 1e-4 * Math.max(m.size, 1e-9); k = { rough, rounded: rough && roundedOf(m) }; kinds.set(m, k); }
  return k;
}
const roughOf = (m: Prepared): boolean => kindOf(m).rough;
/** The knobs as this builder uses them: on a rough mesh `within` is at least three times the roughness and `detail` at least six times it and the side of a triangle (two sides where the edges are
 * rounded off: a scanner rounds them over about that much), whatever was handed in. No outline can be held closer to a line of points than the points are rough (`fitOutline` says the same of its own
 * `within`), and `knobs.ts` gives a mesh whose roughness is under 0.002 of its size the knobs of an exact one: a 90 mm part scanned with 0.1 mm of grain came with `within` 0.09 and `detail` 0.18,
 * and nothing fitted. */
function working(m: Prepared, k: Knobs): Knobs {
  if (!roughOf(m)) return k;
  return { ...k, within: Math.max(k.within, 3 * m.noise), detail: Math.max(k.detail, 6 * m.noise, (kindOf(m).rounded ? 2 : 1) * edgeOf(m)) };
}
/** The closed line with points put in, so that no two lie further apart than `step`. */
function dense(p: V2[], step: number): V2[] {
  const out: V2[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!, b = p[(i + 1) % p.length]!, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}
// ---------- a rough mesh's outline put right ----------
// `fitOutline` follows the points: on a scan it follows the slow waves too (a wall comes as a line and an arc of 300 mm radius, or as a free curve), and the scanner's rounding where that is as large
// as the feature (the 6 mm end of a bar comes as one arc). Nothing of that can be snapped square or round afterwards. So on a rough mesh the outline is asked for more than one way and each answer
// is put right by what is known of such a mesh; the simplest answer that still explains the points is kept.
type Side = Loop["sides"][number];
/** A closed outline as corners and the sides between them: side i runs from corner i to the next. */
interface Gon { p: V2[]; s: Side[] }
const gonOf = (o: Loop): Gon => ({ p: [o.start, ...o.sides.slice(0, -1).map((s) => s.to)], s: o.sides.map((s) => ({ ...s })) });
const loopOf = (g: Gon): Loop => ({ start: g.p[0]!, sides: g.s.map((s, i): Side => { const to = g.p[(i + 1) % g.p.length]!; return s.kind === "line" ? { kind: "line", to } : s.kind === "arc" ? { kind: "arc", to, bulge: s.bulge } : { kind: "curve", to, through: s.through }; }) });
/** The way side i runs where it starts (`end` false) or ends (true), a unit direction. */
function wayOf(g: Gon, i: number, end: boolean): V2 {
  const n = g.p.length, a = g.p[i]!, b = g.p[(i + 1) % n]!, s = g.s[i]!;
  let dx = b[0] - a[0], dy = b[1] - a[1];
  if (s.kind === "arc" && s.bulge !== 0) { const c = arcOf(a, b, s.bulge), q = end ? b : a, k = c.sweep < 0 ? -1 : 1; dx = -k * (q[1] - c.c[1]); dy = k * (q[0] - c.c[0]); }
  else if (s.kind === "curve" && s.through.length) { const t = end ? s.through[s.through.length - 1]! : s.through[0]!; dx = end ? b[0] - t[0] : t[0] - a[0]; dy = end ? b[1] - t[1] : t[1] - a[1]; }
  const l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
}
/** By how much the outline turns at corner i (where side i starts), radians, 0 to a half turn. */
function turnAt(g: Gon, i: number): number {
  const n = g.p.length, u = wayOf(g, (i + n - 1) % n, true), v = wayOf(g, i, false);
  return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
}
/** Where the line through a along u meets the line through b along v; null when they run (nearly) the same way. */
function meet(a: V2, u: V2, b: V2, v: V2): V2 | null {
  const det = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(det) < 0.05) return null;
  const t = ((b[0] - a[0]) * v[1] - (b[1] - a[1]) * v[0]) / det;
  return [a[0] + t * u[0], a[1] + t * u[1]];
}
const apart = (a: V2, b: V2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** How much there is to an outline, for choosing the simplest of several that explain the same points (the one a person would have drawn): a line counts one, an arc two, a free curve six and
 * an eighth for each point it goes through. What is drawn once and used again is cheap: an arc of the radius and turn of one counted before counts one. And corners of about a right angle all
 * treated alike are what a drawing has: where some are sharp, some rounded and some cut off, each that is not of the commonest kind counts two more (a rounded pocket read with one corner
 * sharp is less simple than with all four rounded, though it has a side less). */
function costOf(o: Outline): number {
  if (isRing(o)) return 1;
  const g = gonOf(o), n = g.p.length, seen: { r: number; sweep: number }[] = [], kinds = [0, 0, 0];
  let c = 0;
  for (let i = 0; i < n; i++) {
    const s = g.s[i]!, h = (i + n - 1) % n, j = (i + 1) % n, a = g.p[i]!, b = g.p[j]!;
    if (s.kind === "curve") c += 6 + s.through.length / 8;
    else if (s.kind === "arc") {
      const w = arcOf(a, b, s.bulge), like = seen.some((k) => Math.abs(k.r - w.r) <= 0.25 * k.r && Math.abs(Math.abs(k.sweep) - Math.abs(w.sweep)) <= 0.25 * Math.abs(k.sweep));
      c += like ? 1 : 2;
      if (!like) seen.push({ r: w.r, sweep: w.sweep });
    } else c += 1;
    // (the corner this side starts at, when two straight sides make it; or the corner this side stands for, between two straight sides that turn by about a right angle past it)
    const right = (t: number): boolean => t > 1.05 && t < 2.1;
    if (s.kind === "line" && g.s[h]!.kind === "line" && right(turnAt(g, i))) kinds[0]!++;
    if (n > 3 && h !== j && g.s[h]!.kind === "line" && g.s[j]!.kind === "line" && s.kind !== "curve") {
      const u = wayOf(g, h, true), v = wayOf(g, j, false), t = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
      if (right(t) && (s.kind === "arc" || (!right(turnAt(g, i)) && !right(turnAt(g, j)) && apart(a, b) < 0.5 * Math.min(apart(g.p[h]!, a), apart(b, g.p[(j + 1) % n]!))))) kinds[s.kind === "arc" ? 1 : 2]!++;
    }
  }
  return c + 2 * (kinds[0]! + kinds[1]! + kinds[2]! - Math.max(...kinds));
}
/** How deep the scanner's rounding (its radius is about 1.1 `detail`) cuts a corner where the outline turns by `turn`. */
const cutOf = (detail: number, turn: number): number => 1.1 * detail * (1 / Math.cos(Math.min(turn, 2.6) / 2) - 1);
/** The outline with a scan's doings taken out of it. `tol`: how far the outline may stand off the points; `detail`: the size of what the scanner rounds (0: it rounds nothing); `turn`: lines that
 * turn by less are one line, radians.
 * - An arc that is all but flat is a line: its height is under 1.5 `tol`, and either under a twentieth of its chord or it ends in a corner both ways (the narrow end of a bar between its two rounded
 *   corners is one shallow arc to `fitOutline`). Between two straight sides the line is set where the points of its middle half lie, and the sides run on to it.
 * - A small arc that turns right round between two straight sides running opposite ways (the end of a flange as thick as two roundings) is a straight end through its top.
 * - One or two small sides between two straight sides whose run-on lines cross close by are the scanner's rounding of that corner: the corner is put back.
 * - Two lines in a row that turn by less than `turn` at a corner no further than `tol` from the straight way past it are one.
 * What a mesh this rough cannot tell apart goes the simpler way: a true arc shallower than the waves comes as a line, a true round of under about two `detail` as a corner. */
function tidied(o: Loop, pts: V2[], tol: number, detail: number, turn: number): Loop {
  const g = gonOf(o), round = 2.2 * detail + tol, CORNER = 0.45;
  const line = (i: number): boolean => g.s[i]!.kind === "line";
  for (let again = true, rounds = 0; again && rounds < 6; rounds++) {
    again = false;
    // arcs that are lines, and ends turned round
    for (let i = 0; i < g.p.length && g.p.length > 2; i++) {
      const n = g.p.length, s = g.s[i]!, h = (i + n - 1) % n, j = (i + 1) % n, a = g.p[i]!, b = g.p[j]!;
      if (s.kind !== "arc") continue;
      const chord = apart(a, b), sag = Math.abs(s.bulge) * chord;
      if (chord < 1e-9) continue;
      const between = n > 3 && line(h) && line(j) && h !== j, e: V2 = [(b[0] - a[0]) / chord, (b[1] - a[1]) / chord], left: V2 = [-e[1], e[0]];
      const cornered = turnAt(g, i) > CORNER && turnAt(g, j) > CORNER;
      if (sag <= 1.5 * tol && (Math.abs(s.bulge) <= 0.1 || cornered)) {
        if (between && cornered) {
          // (where the middle half of the side's points lie off the straight way between its ends: the rounded corners are left out of it)
          const off: number[] = [];
          for (const q of pts) { const t = ((q[0] - a[0]) * e[0] + (q[1] - a[1]) * e[1]) / chord, d = (q[0] - a[0]) * left[0] + (q[1] - a[1]) * left[1]; if (t > 0.25 && t < 0.75 && Math.abs(d) <= sag + tol) off.push(d); }
          off.sort((x, y) => x - y);
          const d = off.length > 2 ? off[off.length >> 1]! : 0, o1: V2 = [a[0] + d * left[0], a[1] + d * left[1]];
          const x0 = meet(g.p[h]!, wayOf(g, h, false), o1, e), x1 = meet(o1, e, b, wayOf(g, j, false));
          if (x0 && x1 && apart(x0, a) <= 2 * sag + tol && apart(x1, b) <= 2 * sag + tol && apart(x0, g.p[h]!) > detail && apart(x1, g.p[(j + 1) % n]!) > detail) { g.p[i] = x0; g.p[j] = x1; }
        }
        g.s[i] = { kind: "line", to: b }; again = true;
        continue;
      }
      if (!detail || !between) continue;
      const c = arcOf(a, b, s.bulge), u = wayOf(g, h, true), v = wayOf(g, j, false);
      if (c.r <= 2 * detail && Math.abs(c.sweep) > 2.2 && u[0] * v[0] + u[1] * v[1] < -0.9) {
        // (square to the way the two sides run, not along the arc's own ends: those lie where the waves put them)
        const ax = u[0] - v[0], ay = u[1] - v[1], al = Math.hypot(ax, ay), k = -ay * e[0] + ax * e[1] < 0 ? -1 : 1, across: V2 = [(-ay * k) / al, (ax * k) / al];
        const top: V2 = [c.c[0] + c.r * Math.cos(c.a0 + c.sweep / 2), c.c[1] + c.r * Math.sin(c.a0 + c.sweep / 2)], x0 = meet(g.p[h]!, u, top, across), x1 = meet(top, across, b, v);
        if (x0 && x1 && apart(x0, a) <= 2 * c.r + tol && apart(x1, b) <= 2 * c.r + tol) { g.p[i] = x0; g.p[j] = x1; g.s[i] = { kind: "line", to: x1 }; again = true; }
      }
    }
    // corners the scanner rounded
    if (detail) for (let i = 0; i < g.p.length; i++) for (const count of [1, 2]) {
      // (sides i to i + count - 1 lie between the straight sides h and j)
      const n = g.p.length, h = (i + n - 1) % n, j = (i + count) % n;
      if (n - count < 3 || !line(h) || !line(j) || h === j) continue;
      let small = true, length = 0;
      for (let c = 0; c < count && small; c++) { const k = (i + c) % n, s = g.s[k]!, a = g.p[k]!, b = g.p[(k + 1) % n]!; length += apart(a, b); small = s.kind === "line" ? apart(a, b) <= 1.5 * detail : s.kind === "arc" && arcOf(a, b, s.bulge).r <= round; }
      if (!small || length > 2.5 * round) continue;
      const u = wayOf(g, h, true), v = wayOf(g, j, false), phi = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
      if (phi < CORNER || phi > 2.7) continue;
      const a = g.p[i]!, b = g.p[j]!, x = meet(a, u, b, v), reach = 1.3 * round * Math.tan(phi / 2) + tol;
      // (the crossing lies on past the end of the one side and before the start of the other, and no further than a round of that size would start)
      if (!x || apart(x, a) > reach || apart(x, b) > reach || (x[0] - a[0]) * u[0] + (x[1] - a[1]) * u[1] < -tol || (b[0] - x[0]) * v[0] + (b[1] - x[1]) * v[1] < -tol) continue;
      // (and the points themselves pass the crossing no further off than the scanner's rounding cuts a corner of that turn, and the waves: a round that is meant cuts deeper)
      let depth = Infinity;
      for (const q of pts) depth = Math.min(depth, apart(q, x));
      if (depth > cutOf(detail, phi) + tol) continue;
      g.p[j] = x;
      for (const k of Array.from({ length: count }, (_, c) => (i + c) % n).sort((p, q) => q - p)) { g.p.splice(k, 1); g.s.splice(k, 1); }
      again = true;
      break;
    }
    // lines that are one: the line through the points of both (the rounded ends left out) stays within `tol` of them all
    for (let i = 0; i < g.p.length && g.p.length > 3; i++) {
      const n = g.p.length, h = (i + n - 1) % n, j = (i + 1) % n;
      if (!line(h) || !line(i)) continue;
      const a = g.p[h]!, b = g.p[i]!, c = g.p[j]!, ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], l = apart(a, c);
      if (l < 1e-9 || Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) > turn) continue;
      const e: V2 = [(c[0] - a[0]) / l, (c[1] - a[1]) / l], left: V2 = [-e[1], e[0]], clear = Math.min(0.2 * l, 1.5 * detail), ts: number[] = [], ds: number[] = [];
      if (Math.abs(ux * left[0] + uy * left[1]) > 3 * tol) continue;
      for (const q of pts) { const t = (q[0] - a[0]) * e[0] + (q[1] - a[1]) * e[1], d = (q[0] - a[0]) * left[0] + (q[1] - a[1]) * left[1]; if (t > clear && t < l - clear && Math.abs(d) <= 3 * tol) { ts.push(t); ds.push(d); } }
      if (ts.length < 4) continue;
      let mt = 0, md = 0, tt = 0, td = 0;
      for (let k = 0; k < ts.length; k++) { mt += ts[k]! / ts.length; md += ds[k]! / ts.length; }
      for (let k = 0; k < ts.length; k++) { tt += (ts[k]! - mt) ** 2; td += (ts[k]! - mt) * (ds[k]! - md); }
      const slope = tt > 0 ? td / tt : 0, at = md - slope * mt;
      let far = 0;
      for (let k = 0; k < ts.length; k++) far = Math.max(far, Math.abs(ds[k]! - at - slope * ts[k]!));
      if (far > tol) continue;
      // (the line's two ends: where the sides before and after meet it when they are straight and cross it, else the old ends dropped onto it)
      const o1: V2 = [a[0] + at * left[0], a[1] + at * left[1]], k = Math.hypot(1, slope), w: V2 = [(e[0] + slope * left[0]) / k, (e[1] + slope * left[1]) / k];
      const foot = (q: V2): V2 => { const t = (q[0] - o1[0]) * w[0] + (q[1] - o1[1]) * w[1]; return [o1[0] + t * w[0], o1[1] + t * w[1]]; };
      const g0 = (h + n - 1) % n, x0 = line(g0) && g0 !== i ? meet(g.p[g0]!, wayOf(g, g0, false), o1, w) : null, x1 = line(j) && j !== h ? meet(o1, w, c, wayOf(g, j, false)) : null;
      g.p[h] = x0 && apart(x0, a) <= 3 * tol ? x0 : foot(a);
      g.p[j] = x1 && apart(x1, c) <= 3 * tol ? x1 : foot(c);
      g.p.splice(i, 1); g.s.splice(i, 1); i--; again = true;
    }
  }
  // every straight side set again by the points of its own middle (its ends, as far as the scanner rounds, left out), and the corners where two such sides cross
  const n = g.p.length, lines: ({ o: V2; w: V2 } | null)[] = [];
  for (let i = 0; i < n; i++) {
    lines.push(null);
    if (!line(i)) continue;
    const a = g.p[i]!, b = g.p[(i + 1) % n]!, l = apart(a, b), clear = Math.min(0.25 * l, 1.5 * detail + tol);
    if (l < 1e-9) continue;
    const e: V2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], left: V2 = [-e[1], e[0]], ts: number[] = [], ds: number[] = [];
    // (a short end between two sides running opposite ways is all rounding: nothing in it says which way it runs, and it is set square to the two through its middle)
    const h = (i + n - 1) % n, j = (i + 1) % n;
    if (detail && n > 3 && l <= 2 * (1.5 * detail + tol) && line(h) && line(j)) {
      const u = wayOf(g, h, true), v = wayOf(g, j, false), ax = u[0] - v[0], ay = u[1] - v[1], al = Math.hypot(ax, ay);
      if (u[0] * v[0] + u[1] * v[1] < -0.96 && Math.abs(ax * e[0] + ay * e[1]) < 0.5 * al) { const k = -ay * e[0] + ax * e[1] < 0 ? -1 : 1; lines[i] = { o: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w: [(-ay * k) / al, (ax * k) / al] }; continue; }
    }
    for (const q of pts) { const t = (q[0] - a[0]) * e[0] + (q[1] - a[1]) * e[1], d = (q[0] - a[0]) * left[0] + (q[1] - a[1]) * left[1]; if (t > clear && t < l - clear && Math.abs(d) <= 2 * tol) { ts.push(t); ds.push(d); } }
    if (ts.length < 6) continue;
    let mt = 0, md = 0, tt = 0, td = 0;
    for (let k = 0; k < ts.length; k++) { mt += ts[k]! / ts.length; md += ds[k]! / ts.length; }
    for (let k = 0; k < ts.length; k++) { tt += (ts[k]! - mt) ** 2; td += (ts[k]! - mt) * (ds[k]! - md); }
    const slope = tt > 0 ? td / tt : 0, at = md - slope * mt, k = Math.hypot(1, slope);
    lines[i] = { o: [a[0] + at * left[0], a[1] + at * left[1]], w: [(e[0] + slope * left[0]) / k, (e[1] + slope * left[1]) / k] };
  }
  const next = g.p.map((q, i): V2 => {
    const A = lines[(i + n - 1) % n]!, B = lines[i]!, foot = (L: { o: V2; w: V2 }): V2 => { const t = (q[0] - L.o[0]) * L.w[0] + (q[1] - L.o[1]) * L.w[1]; return [L.o[0] + t * L.w[0], L.o[1] + t * L.w[1]]; };
    const x = A && B ? meet(A.o, A.w, B.o, B.w) : A && !line(i) ? foot(A) : B && !line((i + n - 1) % n) ? foot(B) : null;
    return x && apart(x, q) <= 2 * tol ? x : q;
  });
  for (let i = 0; i < n; i++) g.p[i] = next[i]!;
  return loopOf(g);
}
/** How far the points stand off the outline: the root of the mean square, and the largest. With `detail`, a point nearer than 1.5 `detail` to a corner of the outline counts only by what it
 * stands further off than the scanner's rounding cuts such a corner (the scanner rounded the part there, not the outline; a round that was meant and is gone from the outline still shows). Not at
 * a corner sharper than 80 degrees, where a rounding cuts deep and a spike may as well be the outline's own mistake. */
function missOf(o: Outline, pts: V2[], detail: number): { rms: number; worst: number } {
  const corners: { at: V2; cut: number }[] = [];
  if (detail && !isRing(o)) { const g = gonOf(o); for (let i = 0; i < g.p.length; i++) { const t = turnAt(g, i); if (t > 0.45 && t < 1.75) corners.push({ at: g.p[i]!, cut: cutOf(detail, t) }); } }
  const zone = (1.5 * detail) ** 2;
  let sum = 0, worst = 0;
  for (const q of pts) {
    let d = distToOutline(o, q);
    for (const c of corners) if ((c.at[0] - q[0]) ** 2 + (c.at[1] - q[1]) ** 2 <= zone) { d = Math.max(0, d - c.cut); break; }
    sum += d * d;
    if (d > worst) worst = d;
  }
  return { rms: pts.length ? Math.sqrt(sum / pts.length) : Infinity, worst };
}
/** Sides that run smoothly into each other, four or more arcs among them (three at least truly bent: more than `tol` allows a line to be; and arcs running straight into arcs twice at least,
 * which the rounds between straight sides of a drawn outline never do), or four or more sides with a free curve already among them, are no sides a person drew but a free curve: they are made
 * one curve side. On a
 * rough mesh it goes through points of the sides (they are the points with the roughness taken out); on an exact one through the mesh's own points, which lie on the curve the part was made with.
 * The whole outline is never made one curve (an oval of four arcs stays). Not asked on a scan with rounded edges: its waves bend the straight sides between rounds into such a row of arcs. */
function freed(o: Loop, pts: V2[], rough: boolean, tol: number): Loop {
  const g = gonOf(o), n = g.p.length, SMOOTH = 0.35, arc = (i: number): boolean => g.s[i % n]!.kind === "arc";
  if (n < 5) return o;
  let from = -1;
  for (let i = 0; i < n; i++) if (turnAt(g, i) >= SMOOTH) { from = i; break; }
  if (from < 0) return o;
  const out: Gon = { p: [], s: [] }, keep = (i: number): void => { out.p.push(g.p[i % n]!); out.s.push(g.s[i % n]!); };
  for (let c = 0; c < n;) {
    // (sides i0 to i1 - 1, counted on from `from`, run smoothly into each other; of them a0 to a1 - 1 are from the first arc to the last)
    const i0 = from + c;
    let i1 = i0 + 1;
    while (i1 - from < n && turnAt(g, i1 % n) < SMOOTH) i1++;
    c = i1 - from;
    let a0 = i0, a1 = i1, arcs = 0, real = 0, pairs = 0, curve = false, length = 0;
    const long = (i: number): number => apart(g.p[i % n]!, g.p[(i + 1) % n]!);
    for (let i = i0; i < i1; i++) length += long(i);
    // (a long straight side at an end of them stays a straight side on a rough mesh; on an exact one, and when short, it is the curve's nearly straight end)
    if (rough) { while (a0 < a1 && g.s[a0 % n]!.kind === "line" && long(a0) > 0.2 * length) a0++; while (a1 > a0 && g.s[(a1 - 1) % n]!.kind === "line" && long(a1 - 1) > 0.2 * length) a1--; }
    for (let i = a0; i < a1; i++) {
      const s = g.s[i % n]!;
      if (s.kind === "curve") curve = true;
      if (s.kind !== "arc") continue;
      arcs++;
      if (Math.abs(s.bulge) > 0.1 || Math.abs(s.bulge) * long(i) > 1.5 * tol) real++;
      if (i + 1 < a1 && arc(i + 1)) pairs++;
    }
    let a = g.p[a0 % n]!, b = g.p[a1 % n]!;
    const through: V2[] = [];
    if (a1 - a0 < n && ((arcs >= 4 && real >= 3 && pairs >= 2) || (curve && a1 - a0 >= 4))) {
      if (rough) {
        for (let i = a0; i < a1; i++) {
          const q = g.p[i % n]!, e = g.p[(i + 1) % n]!, s = g.s[i % n]!;
          if (i > a0) through.push(q);
          if (s.kind === "curve") { for (const t of s.through) through.push(t); continue; }
          if (s.kind !== "arc") { through.push([(q[0] + e[0]) / 2, (q[1] + e[1]) / 2]); continue; }
          const w = arcOf(q, e, s.bulge), parts = Math.max(2, Math.ceil(Math.abs(w.sweep) / 0.6));
          for (let t = 1; t < parts; t++) through.push([w.c[0] + w.r * Math.cos(w.a0 + (w.sweep * t) / parts), w.c[1] + w.r * Math.sin(w.a0 + (w.sweep * t) / parts)]);
        }
      } else {
        // (the mesh's points between the two ends, in their order: from the one nearest the start on to the one nearest the end)
        let k0 = 0, k1 = 0;
        for (let k = 0; k < pts.length; k++) { if (apart(pts[k]!, a) < apart(pts[k0]!, a)) k0 = k; if (apart(pts[k]!, b) < apart(pts[k1]!, b)) k1 = k; }
        // (only its corners: a cut through a wall of two triangles to the facet has a point in the middle of each facet, which lies on the straight way and not on the curve)
        for (let k = (k0 + 1) % pts.length, count = 0; k !== k1 && count < pts.length; k = (k + 1) % pts.length, count++) {
          const q = pts[k]!, u = pts[(k + pts.length - 1) % pts.length]!, v = pts[(k + 1) % pts.length]!, l = apart(u, v);
          if (l > 0 && Math.abs((q[0] - u[0]) * (v[1] - u[1]) - (q[1] - u[1]) * (v[0] - u[0])) / l > 1e-6 * (l + 1)) through.push(q);
        }
        // (the curve's ends are the mesh's own corners there: the crossing of two sides fitted to a bent stretch is not on the curve)
        if (k0 !== k1 && apart(pts[k0]!, a) <= 2.5 * tol && apart(pts[k1]!, b) <= 2.5 * tol) { g.p[a0 % n] = pts[k0]!; g.p[a1 % n] = pts[k1]!; }
        const gap = through.length ? apart(a, b) / (4 * (through.length + 1)) : 0;
        while (through.length && apart(through[0]!, a) < gap) through.shift();
        while (through.length && apart(through[through.length - 1]!, b) < gap) through.pop();
      }
    }
    if (through.length < 3) { for (let i = i0; i < i1; i++) keep(i); continue; }
    a = g.p[a0 % n]!; b = g.p[a1 % n]!;
    for (let i = i0; i < a0; i++) keep(i);
    out.p.push(a); out.s.push({ kind: "curve", to: b, through });
    for (let i = a1; i < i1; i++) keep(i);
  }
  // (the sides were taken up from `from` on: the outline starts there now)
  return out.p.length < n ? loopOf(out) : o;
}
/** A closed line of points as its corners (those not on the straight way between their neighbours) and one point in the middle between each two. An exact mesh's outline is its corners; how its flat facets are cut into triangles says nothing
 * (a circle of 15 facets cut into 200 000 triangles has 30 points on every facet, and read as a polygon where the same mesh uncut read as a circle). */
function cornersOf(pts: V2[]): V2[] {
  const n = pts.length;
  if (n < 4) return pts;
  // (from the point furthest from the middle on: a corner for sure, so that none is judged against a neighbour that is no corner itself at the seam)
  let cx = 0, cy = 0, s = 0;
  for (const q of pts) { cx += q[0] / n; cy += q[1] / n; }
  for (let i = 1; i < n; i++) if ((pts[i]![0] - cx) ** 2 + (pts[i]![1] - cy) ** 2 > (pts[s]![0] - cx) ** 2 + (pts[s]![1] - cy) ** 2) s = i;
  const out: V2[] = [pts[s]!];
  for (let c = 1; c < n; c++) {
    const q = pts[(s + c) % n]!, u = out[out.length - 1]!, v = pts[(s + c + 1) % n]!, l = apart(u, v);
    if (Math.abs((q[0] - u[0]) * (v[1] - u[1]) - (q[1] - u[1]) * (v[0] - u[0])) > 1e-6 * (l + 1) * l || (v[0] - q[0]) * (q[0] - u[0]) + (v[1] - q[1]) * (q[1] - u[1]) < 0) out.push(q);
  }
  // (a mesh cut no finer than a point to the facet is left as it came; of a finer one, the corners and the middle of each facet, which is what the same mesh uncut gives)
  if (out.length < 3 || n <= 2 * out.length) return pts;
  return out.flatMap((q, i): V2[] => { const v = out[(i + 1) % out.length]!; return [q, [(q[0] + v[0]) / 2, (q[1] + v[1]) / 2]]; });
}
/** The exact outline of a closed line of points.
 * - On an exact mesh `fitOutline` is not to be trusted blindly with the few corners of a coarse one (a cross of 12 corners comes back a full circle 13 mm off): what it gives is measured against
 *   the points, and when it stands too far off it is asked again with points put in between, and at last the corners are joined by straight sides.
 * - On a rough mesh it is asked with the distance allowed and with half as much again, and without free curves where it gave one; each answer is put right (`tidied`), and of those that explain the
 *   points (they miss them by no more than the slow waves do: 0.35 of the distance allowed, which is three times the waves; measured, true outlines miss by 0.15 to 0.31 of it) the one of the fewest sides is kept. */
function outlineOf(pts0: V2[], how: How): Outline {
  const k = how.k, turned = areaOf(pts0) < 0 ? [...pts0].reverse() : pts0, pts = how.rough ? turned : cornersOf(turned);
  const opts = { within: k.within, angle: k.angle, detail: k.detail }, allowed = 2.5 * Math.max(k.within, 1e-9), first = fitOutline(pts, opts);
  if (how.rough) {
    if (isRing(first.outline)) return first.outline;
    const tol = k.within, round = how.rounded ? k.detail : 0, turn = ((2 * k.angle + 2) * Math.PI) / 180, found: Outline[] = [first.outline];
    const free = (o: Outline): boolean => !isRing(o) && o.sides.some((s) => s.kind === "curve");
    found.push(fitOutline(pts, { ...opts, within: 1.5 * tol }).outline);
    for (const o of [...found]) if (free(o)) found.push(fitOutline(pts, { ...opts, within: o === first.outline ? tol : 1.5 * tol, curves: false }).outline);
    let best: Outline | null = null, bestCost = Infinity, bestMiss = Infinity, fits = false;
    for (const o of found) {
      const t = isRing(o) ? o : tidied(how.rounded ? o : freed(o, pts, true, tol), pts, tol, round, turn), miss = missOf(t, pts, round), ok = miss.rms <= 0.35 * tol && miss.worst <= allowed, cost = costOf(t);
      if (best && (fits && !ok)) continue;
      if (!best || (ok && !fits) || (ok ? cost < bestCost || (cost === bestCost && miss.rms < bestMiss) : miss.rms < bestMiss)) { best = t; bestCost = cost; bestMiss = miss.rms; fits = ok; }
    }
    return best!;
  }
  const done = (o: Outline): Outline => (isRing(o) ? o : freed(o, pts, false, k.within));
  if (first.worst <= allowed) return done(first.outline);
  let length = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i]!, b = pts[(i + 1) % pts.length]!; length += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const fine = dense(pts, length / 600), second = fitOutline(fine, opts);
  let worst = 0;
  for (const p of fine) worst = Math.max(worst, distToOutline(second.outline, p)); // (all the points: `worst` as given leaves out those about a corner it made sharp)
  if (worst <= allowed) return done(second.outline);
  return { start: pts[0]!, sides: [...pts.slice(1), pts[0]!].map((to) => ({ kind: "line", to })) };
}

// ---------- the heights of the flat faces ----------
/** The triangles that face along the frame's z (caps and steps), by rising height: the heights, the areas, the triangles' numbers. */
interface Caps { h: Float64Array; a: Float64Array; t: Int32Array }
function capsOf(m: Prepared, f: Frame): Caps {
  const { nt, tn, tc, ta } = m, turn = (2 * m.noise) / (edgeOf(m) || 1), k = Math.cos(Math.min(0.6, 0.2 + 1.5 * turn)), z = f.z, at: number[] = [];
  for (let t = 0; t < nt; t++) if (Math.abs(tn[3 * t]! * z[0] + tn[3 * t + 1]! * z[1] + tn[3 * t + 2]! * z[2]) >= k) at.push(t);
  const hs = at.map((t) => (tc[3 * t]! - f.o[0]) * z[0] + (tc[3 * t + 1]! - f.o[1]) * z[1] + (tc[3 * t + 2]! - f.o[2]) * z[2]), order = at.map((_, i) => i).sort((i, j) => hs[i]! - hs[j]!);
  return { h: Float64Array.from(order, (i) => hs[i]!), a: Float64Array.from(order, (i) => ta[at[i]!]!), t: Int32Array.from(order, (i) => at[i]!) };
}
/** The heights the caps heap up at (for a direction `pullAxis` gave no heights for): a heap ends where the next cap triangle lies more than `width` higher; its height is the one half of its area
 * lies under. Heaps of less area than `least` are none. */
function heapsOf(caps: Caps, width: number, least: number): number[] {
  const { h, a } = caps, out: number[] = [];
  for (let i = 0; i < h.length;) {
    let j = i, sum = 0;
    while (j < h.length && (j === i || h[j]! - h[j - 1]! <= width)) sum += a[j++]!;
    if (sum >= least) { let run = 0, k = i; while (k < j - 1 && run + a[k]! < sum / 2) run += a[k++]!; out.push(h[k]!); }
    i = j;
  }
  return out;
}
/** The first cap triangle at `from` or higher. */
function firstAt(caps: Caps, from: number): number {
  let lo = 0, hi = caps.h.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (caps.h[mid]! < from) lo = mid + 1; else hi = mid; }
  return lo;
}
/** Heights closer together than `detail` made one: the one with more flat area at it stays (a thin foot keeps its underside, a small pip on a face is lost). Two are always left. */
function thinned(levels: number[], caps: Caps, detail: number): number[] {
  const lv = [...levels], area = lv.map((l) => { let sum = 0; for (let i = firstAt(caps, l - detail / 2); i < caps.h.length && caps.h[i]! <= l + detail / 2; i++) sum += caps.a[i]!; return sum; });
  while (lv.length > 2) {
    let at = -1, gap = detail;
    for (let i = 0; i + 1 < lv.length; i++) if (lv[i + 1]! - lv[i]! < gap) { gap = lv[i + 1]! - lv[i]!; at = i; }
    if (at < 0) break;
    const drop = area[at]! >= area[at + 1]! ? at + 1 : at;
    area[drop === at ? at + 1 : at]! += area[drop]!;
    lv.splice(drop, 1); area.splice(drop, 1);
  }
  return lv;
}
/** Each height set where half of the flat area within `reach` of it lies under (a scan's rounded edges hang below a face and would pull a mean down). */
function settled(levels: number[], caps: Caps, reach: number): number[] {
  return levels.map((l) => {
    const i0 = firstAt(caps, l - reach);
    let i1 = i0, sum = 0;
    while (i1 < caps.h.length && caps.h[i1]! <= l + reach) sum += caps.a[i1++]!;
    if (!(sum > 0)) return l;
    let run = 0, k = i0;
    while (k < i1 - 1 && run + caps.a[k]! < sum / 2) run += caps.a[k++]!;
    return caps.h[k]!;
  });
}
/** How far the faces that should be flat stand off flat, mm (a robust root mean square over the cap triangles within `reach` of a height): the roughness of the mesh with its slow waves, which
 * the roughness measured from corner to corner (`Prepared.noise`) does not see. */
function wavesOf(levels: number[], caps: Caps, reach: number): number {
  const off: number[] = [];
  for (const l of levels) for (let i = firstAt(caps, l - reach); i < caps.h.length && caps.h[i]! <= l + reach; i++) off.push(caps.h[i]! - l);
  return off.length > 20 ? sigma0(off) : 0;
}

// ---------- one step ----------
/** One closed line of a step as the cuts have it: the same line in each cut (`raws`; the first is the one the others were matched to) and the height of each cut. `steady`: the line is there,
 * going round the same area, in at least half of the step's other cuts. */
interface Line { raws: V2[][]; zs: number[]; steady: boolean; area: number }
/** The closed lines of the part between two heights. It is cut at several heights, clear of the two ends (a scan rounds the edges there); the cut with the number of lines most cuts have, nearest the
 * middle, is taken, and each of its lines is matched to the same line of the other cuts. */
function cutsOf(m: Prepared, f: Frame, z0: number, z1: number, k: Knobs, edge: number): Line[] {
  const thick = z1 - z0, rough = roughOf(m), margin = rough ? Math.min(0.3 * thick, 1.2 * edge) : 0.3 * thick, room = thick - 2 * margin;
  const n = rough ? Math.max(3, Math.min(9, Math.round(room / (0.5 * edge)) + 1)) : 3, speck = k.detail * k.detail, cuts: { l: V2[]; a: number; b: Box }[][] = [], zs: number[] = [];
  for (let i = 0; i < n; i++) { zs.push(z0 + margin + (room * (i + 0.5)) / n); cuts.push(sliceAt(m, f, zs[i]!).map((l) => ({ l, a: areaOf(l), b: boxOf(l) })).filter((c) => Math.abs(c.a) > speck)); }
  const votes = new Map<number, number>();
  for (const c of cuts) votes.set(c.length, (votes.get(c.length) ?? 0) + 1);
  let count = 0, most = 0;
  for (const [c, v] of votes) if (c > 0 && (v > most || (v === most && c < count))) { most = v; count = c; }
  if (!count) return [];
  let ref = -1;
  for (let i = 0; i < n; i++) if (cuts[i]!.length === count && (ref < 0 || Math.abs(i - (n - 1) / 2) < Math.abs(ref - (n - 1) / 2))) ref = i;
  const reach = Math.max(k.detail, 4 * k.within), out: Line[] = [];
  for (const r of cuts[ref]!) {
    const line: Line = { raws: [r.l], zs: [zs[ref]!], steady: false, area: Math.abs(r.a) }, size = Math.sqrt(Math.abs(r.a));
    for (let i = 0; i < n; i++) {
      if (i === ref) continue;
      let best: V2[] | null = null, near = reach;
      for (const c of cuts[i]!) {
        if (c.a > 0 !== r.a > 0 || Math.abs(c.a - r.a) > 0.15 * Math.abs(r.a) + 4 * size * reach) continue;
        const d = Math.hypot((c.b[0] + c.b[2] - r.b[0] - r.b[2]) / 2, (c.b[1] + c.b[3] - r.b[1] - r.b[3]) / 2);
        if (d < near) { near = d; best = c.l; }
      }
      if (best) { line.raws.push(best); line.zs.push(zs[i]!); }
    }
    // (steady: found in half of the other cuts at least, and the lowest and the highest of them go round the same area, but for what `within` along all of the line and a twentieth make)
    let low = 0, high = 0;
    for (let i = 1; i < line.zs.length; i++) { if (line.zs[i]! < line.zs[low]!) low = i; if (line.zs[i]! > line.zs[high]!) high = i; }
    const a0 = Math.abs(areaOf(line.raws[low]!)), a1 = Math.abs(areaOf(line.raws[high]!));
    line.steady = 2 * (line.raws.length - 1) >= n - 1 && Math.abs(a1 - a0) <= 0.05 * line.area + middleOf(r.l).length * k.within;
    out.push(line);
  }
  return out;
}

// ---------- the direction set finer ----------
/** The middle of a closed line (of the line itself, each piece by its length: the middle of the area it goes round wanders far too much when a thin wall's two sides move a little), and its length. */
function middleOf(p: V2[]): { c: V2; length: number } {
  let x = 0, y = 0, length = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const u = p[j]!, v = p[i]!, l = Math.hypot(v[0] - u[0], v[1] - u[1]); x += (u[0] + v[0]) * l / 2; y += (u[1] + v[1]) * l / 2; length += l; }
  return { c: length > 0 ? [x / length, y / length] : [p[0]![0], p[0]![1]], length };
}
/** How the pull direction should lean to suit the mesh better: the frame's z is to become z + t[0] x + t[1] y. Two witnesses, each weighed by what it has to go on: the flat faces (a plane through
 * the cap triangles about each height; a plate says all it knows here) and the walls (how the middle of each closed line wanders from cut to cut; a long bar says all it knows here). */
function leanOf(m: Prepared, f: Frame, levels: number[], caps: Caps, reach: number, lines: Line[][]): V2 {
  const { tc } = m;
  let xx = 0, xy = 0, yy = 0, xh = 0, yh = 0;
  for (const l of levels) {
    const i0 = firstAt(caps, l - reach);
    let i1 = i0, w = 0, mx = 0, my = 0, mh = 0;
    for (let pass = 0; pass < 2; pass++) for (let i = i0; pass ? i < i1 : i < caps.h.length && caps.h[i]! <= l + reach; i++) {
      const t = caps.t[i]!, a = caps.a[i]!, dx = tc[3 * t]! - f.o[0], dy = tc[3 * t + 1]! - f.o[1], dz = tc[3 * t + 2]! - f.o[2], x = dx * f.x[0] + dy * f.x[1] + dz * f.x[2], y = dx * f.y[0] + dy * f.y[1] + dz * f.y[2];
      if (!pass) { w += a; mx += a * x; my += a * y; mh += a * caps.h[i]!; i1 = i + 1; } else { const u = x - mx / w, v = y - my / w, h = caps.h[i]! - mh / w; xx += a * u * u; xy += a * u * v; yy += a * v * v; xh += a * u * h; yh += a * v * h; }
    }
  }
  // (a cap that rises along x leans z back against x)
  let ax = xx, axy = xy, ay = yy, bx = -xh, by = -yh;
  for (const step of lines) for (const line of step) {
    const n = line.raws.length;
    if (n < 2) continue;
    const mids = line.raws.map(middleOf), span = (Math.max(...line.zs) - Math.min(...line.zs)) / (n - 1);
    let mz = 0, cx = 0, cy = 0;
    for (let i = 0; i < n; i++) { mz += line.zs[i]! / n; cx += mids[i]!.c[0] / n; cy += mids[i]!.c[1] / n; }
    for (let i = 0; i < n; i++) { const w = mids[i]!.length * span, dz = line.zs[i]! - mz; ax += w * dz * dz; ay += w * dz * dz; bx += w * dz * (mids[i]!.c[0] - cx); by += w * dz * (mids[i]!.c[1] - cy); }
  }
  const det = ax * ay - axy * axy;
  return det > 1e-12 * (ax + ay) * (ax + ay) && det > 0 ? [(bx * ay - by * axy) / det, (by * ax - bx * axy) / det] : [0, 0];
}

// ---------- the same outline in several steps ----------
function boxOfOutline(o: Outline): Box { return isRing(o) ? [o.c[0] - o.r, o.c[1] - o.r, o.c[0] + o.r, o.c[1] + o.r] : boxOf(flatten(o, 0.05 * Math.max(1e-6, Math.hypot(o.start[0], o.start[1])) + 0.01)); }
/** Are the two closed lines one within `tol`? Nearly every point of each (19 in 20) lies that near the other, and none three times as far. The lines of points are asked, not the outlines made of
 * them: two outlines of the same wall may differ in how they are made up. */
function same(a: Item, b: Item, tol: number): boolean {
  for (let i = 0; i < 4; i++) if (Math.abs(a.box[i]! - b.box[i]!) > 3 * tol) return false;
  const q: V2 = [0, 0];
  for (const [from, to] of [[a.pts, b.pts], [b.pts, a.pts]] as const) {
    const stride = Math.max(1, Math.floor(from.length / 400));
    let far = 0, count = 0;
    for (let i = 0; i < from.length; i += stride) {
      const p = from[i]!;
      nearestOf(to, p[0], p[1], q);
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d > 3 * tol) return false;
      if (d > tol) far++;
      count++;
    }
    if (far > 0.05 * count) return false;
  }
  return true;
}
/** Lines of different steps that are the same outline are given one outline, made again from the cuts of all of them together: a hole that goes through two steps gets one centre and one radius,
 * and a wall that runs on stays one wall (the steps must meet in the very same line to be joined into one skin). */
function unify(steps: Step[], how: How): void {
  const all: Item[] = [], tol = Math.max(how.k.within, 1e-6);
  for (const s of steps) for (const it of s.items) all.push(it);
  let groups = 0;
  for (let i = 0; i < all.length; i++) {
    const a = all[i]!;
    if (a.group >= 0) continue;
    a.group = groups++;
    const members = [a];
    for (let j = i + 1; j < all.length; j++) { const b = all[j]!; if (b.group < 0 && members.every((c) => !steps.some((s) => s.items.includes(c) && s.items.includes(b))) && same(a, b, tol)) { b.group = a.group; members.push(b); } }
    if (members.length < 2) continue;
    let lead = a;
    const raws: V2[][] = [];
    for (const c of members) { if (c.raws.length > lead.raws.length) lead = c; for (const l of c.raws) raws.push(l); }
    const outline = outlineOf(meanOf(lead.raws[0]!, raws, how.step), how);
    for (const c of members) c.outline = outline;
  }
}

// ---------- the recipe ----------
/** The areas of a step: each line that lies in an even number of others is an outer line, the others are holes of the smallest line round them. */
function regionsOf(items: Item[]): Region[] {
  const order = [...items].sort((a, b) => b.area - a.area), depth = order.map(() => 0), parent = order.map(() => -1), out: Region[] = [], slot = order.map(() => -1);
  for (let i = 0; i < order.length; i++) {
    const p = order[i]!.pts[0]!;
    for (let j = i - 1; j >= 0; j--) if (holds(order[j]!.pts, p[0], p[1])) { parent[i] = j; depth[i] = depth[j]! + 1; break; }
  }
  for (let i = 0; i < order.length; i++) if (depth[i]! % 2 === 0) { slot[i] = out.length; out.push({ outer: order[i]!.outline, holes: [] }); }
  for (let i = 0; i < order.length; i++) if (depth[i]! % 2 === 1) out[slot[parent[i]!]!]!.holes.push(order[i]!.outline);
  return out;
}
/** The way most of the straight sides run, as an angle from x in 0 to a quarter turn (a side square to it counts with it); null when there are none. */
function grainOf(steps: Step[]): number | null {
  const bins = new Float64Array(90), sides: { t: number; l: number }[] = [], Q = Math.PI / 2;
  for (const s of steps) for (const it of s.items) {
    const o = it.outline;
    if (isRing(o)) continue;
    let from = o.start;
    for (const side of o.sides) {
      if (side.kind === "line") { const l = Math.hypot(side.to[0] - from[0], side.to[1] - from[1]), a = Math.atan2(side.to[1] - from[1], side.to[0] - from[0]), t = a - Q * Math.floor(a / Q), w = l * (s.z1 - s.z0); if (l > 0) { sides.push({ t, l: w }); bins[Math.min(89, Math.floor((t / Q) * 90))]! += w; } }
      from = side.to;
    }
  }
  if (!sides.length) return null;
  let top = 0, best = -1;
  for (let i = 0; i < 90; i++) { const v = bins[(i + 89) % 90]! + bins[i]! + bins[(i + 1) % 90]!; if (v > best) { best = v; top = i; } }
  const mid = ((top + 0.5) / 90) * Q;
  let sum = 0, weight = 0;
  for (const s of sides) { let d = s.t - mid; d -= Q * Math.round(d / Q); if (Math.abs(d) < (2.5 / 90) * Q) { sum += d * s.l; weight += s.l; } }
  return mid + (weight > 0 ? sum / weight : 0);
}
/** The outline turned back by the angle (its cosine and sine given) about (cx, cy), which becomes the origin. */
function moved(o: Outline, cx: number, cy: number, c: number, s: number): Outline {
  const at = (p: V2): V2 => [(p[0] - cx) * c + (p[1] - cy) * s, -(p[0] - cx) * s + (p[1] - cy) * c];
  if (isRing(o)) return { c: at(o.c), r: o.r };
  return { start: at(o.start), sides: o.sides.map((side) => (side.kind === "curve" ? { kind: side.kind, to: at(side.to), through: side.through.map(at) } : side.kind === "arc" ? { kind: side.kind, to: at(side.to), bulge: side.bulge } : { kind: side.kind, to: at(side.to) })) };
}

/** The frame with its z set finer on a rough mesh: the direction the walls' normals are square to and the flat faces' normals run along, by least squares over all the triangles, their normals
 * smoothed (`pullAxis` does the same over some thousands of points and from its own starts; the part's own main directions, which are asked where it gave the length of a plate, are coarser:
 * measured on scans, 0.55 to 0.83 degrees off became 0.34 to 0.36, and `pullAxis`'s own 0.03 to 0.3 mostly a little less). The frame as it came when the mesh is exact or the direction would
 * turn by more than 3 degrees. */
const smooth = new WeakMap<Prepared, Float32Array>();
function aimed(m: Prepared, f: Frame): Frame {
  if (!roughOf(m)) return f;
  let tn = smooth.get(m);
  if (!tn) { tn = smoothedNormals(m, 6, 0.45); smooth.set(m, tn); }
  const { nt, ta } = m, wide = 0.31;
  let d = f.z;
  for (let round = 0; round < 4; round++) {
    // (walls pull d square to their normals, flat faces pull it along theirs: the least main direction of walls minus faces; what faces neither way, the rounded edges, is left out)
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let t = 0; t < nt; t++) {
      const x = tn[3 * t]!, y = tn[3 * t + 1]!, z = tn[3 * t + 2]!, c = Math.abs(d[0] * x + d[1] * y + d[2] * z), g = c < wide ? ta[t]! : c * c > 1 - wide * wide ? -ta[t]! : 0;
      if (!g) continue;
      M[0]![0]! += g * x * x; M[0]![1]! += g * x * y; M[0]![2]! += g * x * z; M[1]![1]! += g * y * y; M[1]![2]! += g * y * z; M[2]![2]! += g * z * z;
    }
    M[1]![0] = M[0]![1]!; M[2]![0] = M[0]![2]!; M[2]![1] = M[1]![2]!;
    const e = eigen3(M)[0]!.vec;
    d = dot(e, d) < 0 ? mul(e, -1) : e;
  }
  if (!(dot(d, f.z) > 0.9986)) return f;
  const x = unit(add(f.x, mul(d, -dot(f.x, d))));
  return { o: f.o, x, y: cross(d, x), z: d };
}

/** The part as steps along the frame's z, with the heights given (from the frame's origin, rising). Null when nothing is there to cut. */
function build(m: Prepared, f0: Frame, heights: number[], k: Knobs): Recipe | null {
  const edge = edgeOf(m), rough = roughOf(m), reach = k.detail / 2;
  let f = f0, caps = capsOf(m, f), levels = thinned(heights, caps, k.detail);
  if (levels.length < 2) return null;
  const cut = (): Line[][] => { const out: Line[][] = []; for (let i = 0; i + 1 < levels.length; i++) out.push(cutsOf(m, f, levels[i]!, levels[i + 1]!, k, edge)); return out; };
  let lines = cut();
  // the direction is set finer by the mesh's own faces and walls, and everything is cut again square to it. Not where the faces stand off flat by more than the grain of the mesh (slow waves, as a
  // scan has them): waves do not average out over a face, and what `pullAxis` made of the way the surface faces is then the better word (measured: 0.03 to 0.3 degrees against 0.15 to 1)
  if (rough && wavesOf(levels, caps, reach) < 1.5 * m.noise) {
    const t = leanOf(m, f, levels, caps, reach, lines), size = Math.hypot(t[0], t[1]);
    if (size > 1e-6 && size < 0.05) {
      const z = unit(add(f.z, add(mul(f.x, t[0]), mul(f.y, t[1])))), x = unit(add(f.x, mul(z, -dot(f.x, z))));
      // (each height goes with its own cap triangles: where half of their area lies under, along the new direction)
      levels = levels.map((l) => {
        const at: { h: number; a: number }[] = [];
        let sum = 0;
        for (let i = firstAt(caps, l - reach); i < caps.h.length && caps.h[i]! <= l + reach; i++) { const t = caps.t[i]!; at.push({ h: (m.tc[3 * t]! - f.o[0]) * z[0] + (m.tc[3 * t + 1]! - f.o[1]) * z[1] + (m.tc[3 * t + 2]! - f.o[2]) * z[2], a: caps.a[i]! }); sum += caps.a[i]!; }
        if (!at.length) return l;
        at.sort((p, q) => p.h - q.h);
        let run = 0, j = 0;
        while (j < at.length - 1 && run + at[j]!.a < sum / 2) run += at[j++]!.a;
        return at[j]!.h;
      }).sort((p, q) => p - q);
      f = { o: f.o, x, y: cross(z, x), z };
      caps = capsOf(m, f); lines = cut();
    }
  }
  // a pulled part is the same all the way through a step. Where the largest line of the lowest or the highest step is not (the round end of a link seen from its end: every cut wider than the
  // last), the part is not pulled along this direction, whatever heaps of cap triangles passed for its end faces
  for (const end of [lines[0]!, lines[lines.length - 1]!]) { let big: Line | null = null; for (const l of end) if (!big || l.area > big.area) big = l; if (!big || !big.steady) return null; }
  levels = settled(levels, caps, reach);
  // an outline may stand off its points by what the knob allows, and by what the faces that should be flat stand off flat (a scan's slow waves: they would be followed with arcs)
  const how: How = { k: { ...k, within: Math.max(k.within, 3 * wavesOf(levels, caps, reach)) }, rough, rounded: kindOf(m).rounded, step: rough ? Math.max(0.5 * edge, m.size / 2000) : Infinity }, steps: Step[] = [];
  for (let i = 0; i + 1 < levels.length; i++) {
    const items = lines[i]!.map((line): Item => { const pts = meanOf(line.raws[0]!, line.raws, how.step); return { raws: line.raws, pts, box: boxOf(pts), area: Math.abs(areaOf(pts)), outline: outlineOf(pts, how), group: -1 }; });
    if (items.length) steps.push({ z0: levels[i]!, z1: levels[i + 1]!, items });
  }
  if (!steps.length) return null;
  unify(steps, how);
  // neighbours that are the same step are one step (a height with a flat face at it that changes nothing: a through hole's rim, a stray heap of noise)
  for (let i = 0; i + 1 < steps.length;) {
    const a = steps[i]!, b = steps[i + 1]!;
    if (b.z0 - a.z1 < k.detail && a.items.length === b.items.length && a.items.every((x) => b.items.some((y) => y.group === x.group))) { steps.splice(i, 2, { z0: a.z0, z1: b.z1, items: a.z1 - a.z0 >= b.z1 - b.z0 ? a.items : b.items }); } else i++;
  }
  // the frame: x along the straight sides, the long way of the lowest step's box; the origin in the middle of that box, at the lowest height
  const turn = grainOf(steps) ?? 0, base = steps[0]!;
  let c = Math.cos(turn), s = Math.sin(turn), box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  const boxes = (): void => { box = [Infinity, Infinity, -Infinity, -Infinity]; for (const it of base.items) { const b = boxOfOutline(moved(it.outline, 0, 0, c, s)); box = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])]; } };
  boxes();
  if (box[3] - box[1] > (box[2] - box[0]) * 1.0001) { const t = c; c = -s; s = t; boxes(); } // (a quarter turn on: the long way becomes x)
  if (c < 0) { c = -c; s = -s; box = [-box[2], -box[3], -box[0], -box[1]]; } // (of the two ways along the sides, the one nearer the x it had)
  const mx = (box[0] + box[2]) / 2, my = (box[1] + box[3]) / 2, cx = mx * c - my * s, cy = mx * s + my * c, zl = base.z0;
  const x: V3 = unit(add(mul(f.x, c), mul(f.y, s))), frame: Frame = { o: add(add(add(f.o, mul(f.x, cx)), mul(f.y, cy)), mul(f.z, zl)), x, y: cross(f.z, x), z: f.z };
  const done = new Map<Outline, Outline>(), at = (o: Outline): Outline => { let g = done.get(o); if (!g) { g = moved(o, cx, cy, c, s); done.set(o, g); } return g; };
  for (const st of steps) for (const it of st.items) it.outline = at(it.outline);
  return { kind: "prism", frame, slabs: steps.map((st) => ({ z0: st.z0 - zl, z1: st.z1 - zl, regions: regionsOf(st.items) })) };
}

/** The mesh as a pulled part, or steps pulled along one direction and stacked, and how well that fits; null when it is not one. `k`: the knobs with their defaults filled in (`knobs.ts`).
 * The direction `pullAxis` gives is tried first; when its recipe leaves too much of the mesh unexplained, the part's own main directions are tried too and the best is kept. It is refused when less
 * than 0.8 of the mesh's area lies within twice `within` of it, or when some of it lies further off than a twentieth of its size (and than three times that distance, and twice `detail`).
 * `fit` is measured against the mesh given, with twice `within` as the distance allowed (`within` as this builder uses it: see `working`). */
export function prismFit(m: Prepared, knobs: Knobs): { recipe: Recipe; fit: Fit } | null {
  if (m.nt < 4 || !(m.size > 0)) return null;
  const k = working(m, knobs);
  const pull = pullAxis(m, { share: 0.5 });
  if (!pull) return null;
  const allowed = 2 * Math.max(k.within, 1e-6), chord = Math.max(0.02, Math.min(0.5, k.within / 2)), width = Math.max(0.4 * k.within, 0.001 * m.size), least = Math.max(k.detail * k.detail, 0.002 * m.area), slack = Math.max(k.detail, 4 * k.within);
  let best: { recipe: Recipe; fit: Fit } | null = null;
  const tried: V3[] = [], slabs = (r: Recipe): number => (r.kind === "prism" ? r.slabs.length : 0);
  /** One direction tried; true when its recipe explains the mesh well enough to look no further. */
  const attempt = (f: Frame, heights: number[]): boolean => {
    if (tried.some((t) => Math.abs(dot(t, f.z)) > 0.9986)) return false; // (within 3 degrees of one tried)
    tried.push(f.z);
    f = aimed(m, f);
    // a pulled part ends in a flat face both ways: a direction whose lowest and highest heights are not where the mesh ends is none (a plate scanned, its edges rounded, is as much wall and cap
    // seen along its length as through its thickness, and `pullAxis` gave the length for four scanned plates of the corpus: no flat face ends a link there). Where it gave one height or none, or a
    // direction has none yet, the cap triangles' own heaps are asked
    let lo = Infinity, hi = -Infinity;
    for (let v = 0; v < m.nv; v++) { const h = (m.P[3 * v]! - f.o[0]) * f.z[0] + (m.P[3 * v + 1]! - f.o[1]) * f.z[1] + (m.P[3 * v + 2]! - f.o[2]) * f.z[2]; if (h < lo) lo = h; if (h > hi) hi = h; }
    const ends = (l: number[]): boolean => l.length > 1 && Math.abs(l[0]! - lo) <= slack && Math.abs(l[l.length - 1]! - hi) <= slack;
    const levels = ends(heights) ? heights : heapsOf(capsOf(m, f), width, least);
    if (!ends(levels)) return false;
    const recipe = build(m, f, levels, k);
    if (!recipe || faultOf(recipe)) return false; // (no steps; or steps that cannot be drawn: an outline crossing itself, a hole outside its plate)
    const fit = fitOf(m, prepared(tessellate(recipe, chord)), allowed), d = best ? fit.share - best.fit.share : 1;
    // (the better: more of the mesh explained; when about as much, fewer steps, then nearer. A block can be pulled any of three ways)
    if (d > 0.02 || (d >= -0.02 && (slabs(recipe) < slabs(best!.recipe) || (slabs(recipe) === slabs(best!.recipe) && fit.mean < best!.fit.mean)))) best = { recipe, fit };
    return fit.share >= 0.9;
  };
  // `pullAxis` first where it is sure (its bar is 0.7; it is asked down to 0.5 since a small part scanned is rounded all over: a 12 mm nut read 0.65). Where it is not, the part's own main
  // directions go first, the one most flat area is square to at their head. The first that explains nine tenths of the mesh ends the search.
  const main = (): Frame[] => { const f = mainFrame(m); return [f.z, f.x, f.y].map((z) => { const x = square(z); return { o: pull.frame.o, x, y: cross(z, x), z }; }); };
  if (pull.share >= 0.7) { if (!attempt(pull.frame, pull.levels)) for (const f of main()) if (attempt(f, [])) break; }
  else { let done = false; for (const f of main()) if ((done = attempt(f, []))) break; if (!done) attempt(pull.frame, pull.levels); }
  // refused: too little of the mesh explained, or something of it left out altogether (a mug's handle is a few hundredths of its area, and 19 mm from the cup that is left)
  const got = best as { recipe: Recipe; fit: Fit } | null;
  return got && got.fit.share >= 0.8 && got.fit.worst <= Math.max(3 * allowed, 2 * k.detail, 0.05 * m.size) ? got : null;
}

/** The recipe of `prismFit` alone. */
export function prismOf(m: Prepared, k: Knobs): Recipe | null {
  return prismFit(m, k)?.recipe ?? null;
}
