// The Slash tool's cut (`dec_slash`): a drag across the screen is fitted by a straight line, a circular arc or a smooth curve on the plane facing the eye; the fit is run on past the part and closed round one side of it.
// That closed figure, taken straight through along the eye's way, is what is cut away. Pure numbers.
export type P2 = [number, number];
export type P3 = [number, number, number];
export type SlashKind = "flat" | "arc" | "spline";

/** What a slash is made of, kept in its step so that it can be fitted again: the plane it was drawn on (`o`, `x` to the right, `y` up), the drag on it, the circle `c`, `r` that holds the part, and the choices. */
export interface SlashData { o: P3; x: P3; y: P3; drag: P2[]; c: P2; r: number; kind: SlashKind; other: boolean; /** how far the cut has been pushed or pulled since: more than 0 leaves more of the part */ offset?: number }

/** The figure that is cut away: its corners, the middle of a side that is an arc, and the Bezier pieces of a side that is a smooth curve (from that side's first corner). */
export interface SlashFigure { points: P2[]; mids: (P2 | null)[]; curve: { side: number; pieces: P2[][] } | null; /** the same as short straight sides */ ring: P2[] }

const add = (a: P2, b: P2): P2 => [a[0] + b[0], a[1] + b[1]];
const sub = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const mul = (a: P2, k: number): P2 => [a[0] * k, a[1] * k];
const dot = (a: P2, b: P2): number => a[0] * b[0] + a[1] * b[1];
const len = (a: P2): number => Math.hypot(a[0], a[1]);
const unit = (a: P2): P2 => mul(a, 1 / (len(a) || 1));
const TAU = 2 * Math.PI;
const turn = (a: number): number => ((a % TAU) + TAU) % TAU;

/** The longest run of the drag inside the circle that holds the part: what strays far into empty space says nothing. */
export function inside(drag: readonly P2[], c: P2, r: number): P2[] {
  let best: P2[] = [], run: P2[] = [];
  for (const p of drag) {
    if (len(sub(p, c)) <= r * 0.97) run.push(p);
    else run = [];
    if (run.length > best.length) best = run.slice();
  }
  return best;
}

interface Line { kind: "flat"; from: P2; to: P2 }
interface Arc { kind: "arc"; from: P2; to: P2; centre: P2; radius: number; a0: number; sweep: number }
interface Curve { kind: "spline"; from: P2; to: P2; pieces: [P2, P2, P2, P2][] }
type Fit = Line | Arc | Curve;

/** A line nearer level or upright than this is made so. */
const SNAP = (4 * Math.PI) / 180;

function line(pts: readonly P2[]): Line {
  const n = pts.length, mid = mul(pts.reduce(add, [0, 0]), 1 / n);
  let xx = 0, xy = 0, yy = 0;
  for (const p of pts) { const d = sub(p, mid); xx += d[0] * d[0]; xy += d[0] * d[1]; yy += d[1] * d[1]; }
  let angle = 0.5 * Math.atan2(2 * xy, xx - yy);
  const square = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
  if (Math.abs(angle - square) < SNAP) angle = square;
  let way: P2 = [Math.cos(angle), Math.sin(angle)];
  if (dot(sub(pts[n - 1]!, pts[0]!), way) < 0) way = mul(way, -1);
  const at = (p: P2): P2 => add(mid, mul(way, dot(sub(p, mid), way)));
  return { kind: "flat", from: at(pts[0]!), to: at(pts[n - 1]!) };
}

/** The circle that fits the points best, and how far round it the drag went; null for points that are all but straight. */
function arc(pts: readonly P2[]): Arc | null {
  const n = pts.length, mid = mul(pts.reduce(add, [0, 0]), 1 / n);
  let uu = 0, uv = 0, vv = 0, uw = 0, vw = 0, w = 0;
  for (const p of pts) { const [u, v] = sub(p, mid), s = u * u + v * v; uu += u * u; uv += u * v; vv += v * v; uw += u * s; vw += v * s; w += s; }
  const det = uu * vv - uv * uv;
  if (Math.abs(det) < 1e-9) return null;
  const a = (uw * vv - vw * uv) / (2 * det), b = (vw * uu - uw * uv) / (2 * det);
  const centre = add(mid, [a, b]), radius = Math.sqrt(a * a + b * b + w / n);
  if (radius > 100 * len(sub(pts[n - 1]!, pts[0]!))) return null;
  const angle = (p: P2): number => Math.atan2(p[1] - centre[1], p[0] - centre[0]);
  let sweep = 0, was = angle(pts[0]!);
  for (const p of pts) { const now = angle(p); let d = turn(now - was); if (d > Math.PI) d -= TAU; sweep += d; was = now; }
  const a0 = angle(pts[0]!), at = (t: number): P2 => [centre[0] + radius * Math.cos(t), centre[1] + radius * Math.sin(t)];
  return { kind: "arc", from: at(a0), to: at(a0 + sweep), centre, radius, a0, sweep };
}

/** The points a set way apart along the drag. */
function resampled(pts: readonly P2[], count: number): P2[] {
  const along = [0];
  for (let i = 1; i < pts.length; i++) along.push(along[i - 1]! + len(sub(pts[i]!, pts[i - 1]!)));
  const all = along[along.length - 1]!;
  let i = 1;
  return Array.from({ length: count }, (_, k) => {
    const s = (all * k) / (count - 1);
    while (i < pts.length - 1 && along[i]! < s) i++;
    const t = (s - along[i - 1]!) / (along[i]! - along[i - 1]! || 1);
    return add(pts[i - 1]!, mul(sub(pts[i]!, pts[i - 1]!), Math.max(0, Math.min(1, t))));
  });
}

/** A smooth curve through a few points of the drag, its wobble taken out first. */
function curve(pts: readonly P2[]): Curve {
  let fine = resampled(pts, 48);
  for (let pass = 0; pass < 8; pass++) fine = fine.map((p, i) => (i === 0 || i === fine.length - 1 ? p : mul(add(add(fine[i - 1]!, fine[i + 1]!), mul(p, 2)), 0.25)));
  const knots = resampled(fine, 6), n = knots.length;
  const at = (i: number): P2 => (i < 0 ? sub(mul(knots[0]!, 2), knots[1]!) : i >= n ? sub(mul(knots[n - 1]!, 2), knots[n - 2]!) : knots[i]!);
  const pieces = Array.from({ length: n - 1 }, (_, i): [P2, P2, P2, P2] => [at(i), add(at(i), mul(sub(at(i + 1), at(i - 1)), 1 / 6)), sub(at(i + 1), mul(sub(at(i + 2), at(i)), 1 / 6)), at(i + 1)]);
  return { kind: "spline", from: knots[0]!, to: knots[n - 1]!, pieces };
}

const bezier = (p: [P2, P2, P2, P2], t: number): P2 => {
  const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [0, 1].map((i) => p.reduce((s, q, j) => s + q[i]! * k[j]!, 0)) as P2;
};

/** The furthest a point of the drag lies from a fit. */
function off(pts: readonly P2[], f: Line | Arc): number {
  if (f.kind === "arc") return Math.max(...pts.map((p) => Math.abs(len(sub(p, f.centre)) - f.radius)));
  const way = unit(sub(f.to, f.from));
  return Math.max(...pts.map((p) => { const d = sub(p, f.from); return Math.abs(d[0] * way[1] - d[1] * way[0]); }));
}

/** The simplest of the three that follows the drag about as closely as a hand draws (a share of its length). */
export function bestKind(pts: readonly P2[]): SlashKind {
  let long = 0;
  for (let i = 1; i < pts.length; i++) long += len(sub(pts[i]!, pts[i - 1]!));
  const near = 0.035 * long, flat = off(pts, line(pts));
  if (flat <= near) return "flat";
  const round = arc(pts);
  return round && Math.abs(round.sweep) < 1.9 * Math.PI && off(pts, round) <= near ? "arc" : "spline";
}

/** The fit moved `by` to the side `toward` of its middle: a line moved over, a circle made bigger or smaller about its own centre, a curve moved along its normals. Null when a circle would be gone. */
function moved(f: Fit, by: number, toward: 1 | -1): Fit | null {
  const left = (w: P2): P2 => mul(unit([-w[1], w[0]]), toward * by);
  if (f.kind === "flat") { const s = left(sub(f.to, f.from)); return { kind: "flat", from: add(f.from, s), to: add(f.to, s) }; }
  if (f.kind === "arc") {
    const radius = f.radius - toward * by * (Math.sign(f.sweep) || 1), at = (t: number): P2 => [f.centre[0] + radius * Math.cos(t), f.centre[1] + radius * Math.sin(t)];
    return radius > 0.05 ? { ...f, radius, from: at(f.a0), to: at(f.a0 + f.sweep) } : null;
  }
  const pieces = f.pieces.map((p): [P2, P2, P2, P2] => {
    const start = left(sub(p[1], p[0])), end = left(sub(p[3], p[2]));
    return [add(p[0], start), add(p[1], start), add(p[2], end), add(p[3], end)];
  });
  return { kind: "spline", pieces, from: pieces[0]![0], to: pieces[pieces.length - 1]![3] };
}

/** Which side of the fit's middle the figure lies on: 1 to the left of the way it goes. */
function sideOf(f: Fit, ring: readonly P2[], r: number): 1 | -1 {
  let at: P2, way: P2;
  if (f.kind === "flat") { at = mul(add(f.from, f.to), 0.5); way = sub(f.to, f.from); }
  else if (f.kind === "arc") { const t = f.a0 + f.sweep / 2, s = Math.sign(f.sweep) || 1; at = [f.centre[0] + f.radius * Math.cos(t), f.centre[1] + f.radius * Math.sin(t)]; way = [-s * Math.sin(t), s * Math.cos(t)]; }
  else { const p = f.pieces[Math.floor(f.pieces.length / 2)]!; at = p[0]; way = sub(p[1], p[0]); }
  return within(add(at, mul(unit([-way[1], way[0]]), r * 1e-4)), ring) ? 1 : -1;
}

function fit(pts: readonly P2[], kind: SlashKind): Fit {
  if (kind === "flat") return line(pts);
  if (kind === "spline") return curve(pts);
  return arc(pts) ?? line(pts);
}

/** Where the ray from `p` along `way` leaves the circle. */
function leaves(p: P2, way: P2, c: P2, r: number): P2 {
  const d = sub(p, c), b = dot(d, way), k = dot(d, d) - r * r, s = -b + Math.sqrt(Math.max(0, b * b - k));
  return add(p, mul(way, Math.max(s, r * 0.01)));
}

/** Whether a point is inside the ring of straight sides. */
export function within(p: P2, ring: readonly P2[]): boolean {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!, b = ring[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) odd = !odd;
  }
  return odd;
}

function crosses(ring: readonly P2[]): boolean {
  const side = (a: P2, b: P2, p: P2): number => Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
  const n = ring.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = ring[i]!, b = ring[(i + 1) % n]!, c = ring[j]!, d = ring[(j + 1) % n]!;
    if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
  }
  return false;
}

/** The figure cut away by a slash: the side of the fitted line that the part's middle is not on (`other`: the side it is on). Null for a drag too short to say anything, or one that crosses itself. */
export function slashFigure(d: SlashData): SlashFigure | null {
  const made = figure(d, null);
  return made && d.offset ? figure(d, made) : made;
}

/** The figure of the drag as fitted; `first`, the figure with no offset, says which side is cut away, so that a cut pulled past the part's middle stays on its side. */
function figure(d: SlashData, first: { side: 1 | -1 } | null): (SlashFigure & { side: 1 | -1 }) | null {
  const pts = inside(d.drag, d.c, d.r);
  if (pts.length < 2 || len(sub(pts[pts.length - 1]!, pts[0]!)) < d.r * 0.01) return null;
  const fitted = fit(pts, d.kind), f = first ? moved(fitted, d.offset!, first.side) : fitted;
  if (!f) return null;
  // (run on past the part along the way the curve is going at each end)
  let before: P2, after: P2;
  if (f.kind === "arc") {
    const way = (t: number): P2 => mul([-Math.sin(t), Math.cos(t)], Math.sign(f.sweep) || 1);
    before = mul(way(f.a0), -1); after = way(f.a0 + f.sweep);
  } else if (f.kind === "spline") {
    before = unit(sub(f.from, f.pieces[0]![1])); after = unit(sub(f.to, f.pieces[f.pieces.length - 1]![2]));
  } else { after = unit(sub(f.to, f.from)); before = mul(after, -1); }
  const far = d.r * 1.05, A = leaves(f.from, before, d.c, far), B = leaves(f.to, after, d.c, far);
  const along: P2[] = f.kind === "flat" ? [] : f.kind === "arc"
    ? Array.from({ length: 65 }, (_, i) => { const t = f.a0 + (f.sweep * i) / 64; return [f.centre[0] + f.radius * Math.cos(t), f.centre[1] + f.radius * Math.sin(t)] as P2; })
    : f.pieces.flatMap((p, i) => Array.from({ length: 16 }, (_, k) => bezier(p, k / 16)).concat(i === f.pieces.length - 1 ? [p[3]] : []));
  // (back from B to A round the circle, one way or the other: each closes off one side)
  const angle = (p: P2): number => Math.atan2(p[1] - d.c[1], p[0] - d.c[0]);
  const round = (ccw: boolean): P2[] => {
    const a = angle(B), sweep = ccw ? turn(angle(A) - a) : -turn(a - angle(A));
    return Array.from({ length: 49 }, (_, i) => { const t = a + (sweep * i) / 48, m = len(sub(B, d.c)); return [d.c[0] + m * Math.cos(t), d.c[1] + m * Math.sin(t)] as P2; });
  };
  const ringOf = (closing: P2[]): P2[] => [A, ...along, B, ...closing.slice(1, -1)];
  const ccw = ringOf(round(true)), takeCcw = first ? sideOf(f, ccw, d.r) === first.side : within(d.c, ccw) === d.other;
  const closing = round(takeCcw), ring = takeCcw ? ccw : ringOf(closing);
  if (crosses(ring)) return null;
  const mid = closing[24]!, side = first ? first.side : sideOf(f, ring, d.r);
  if (f.kind === "flat") return { points: [A, B], mids: [null, mid], curve: null, ring, side };
  if (f.kind === "arc") {
    const t = f.a0 + f.sweep / 2, m: P2 = [f.centre[0] + f.radius * Math.cos(t), f.centre[1] + f.radius * Math.sin(t)];
    return { points: [A, f.from, f.to, B], mids: [null, m, null, mid], curve: null, ring, side };
  }
  return { points: [A, f.from, f.to, B], mids: [null, null, null, mid], curve: { side: 1, pieces: f.pieces.map((p) => [sub(p[1], f.from), sub(p[2], f.from), sub(p[3], f.from)]) }, ring, side };
}
