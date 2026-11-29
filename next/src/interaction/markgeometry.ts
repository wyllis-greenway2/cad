// The geometry of a mark (`in_1650`, `in_1667`, `in_1668`): where a number's dimension line runs and its thin lines, the line an alignment ties, the corner an angle or a right angle stands in; each is a few mm in the sketch's plane, from the
// parts and the system alone. Pure; no state. (`bubbles.ts` says what a constraint or a number is; `marks.ts` puts them together for a selection.)
import { TOL } from "../geometry/tolerance.ts";
import type { System } from "../engine/sketch/solver.ts";

/** Where a point of the sketch is (null: there is none by that id). */
export const pointOf = (S: System, id: string): [number, number] | null => {
  const p = S.points.find((x) => x.id === id);
  return p ? [p.x, p.y] : null;
};

/** a dimension drawn as the people who draw have always drawn it (`in_1650`): a thin dashed line with an arrow tip at each end, the number on it. `a`, `b`: its ends; `ext`: the thin lines from the measured parts to it (the sketch's axes, mm) */
export interface DimLine {
  a: [number, number];
  b: [number, number];
  ext: [[number, number], [number, number]][];
}
/** the direction (a unit vector) from the middle of a circle of radius `r` in which its radius has most room from the lines, lower right when nothing says otherwise */
function roomiestDirection(S: System, r: number, c: [number, number]): [number, number] {
  let best: { s: number; u: [number, number] } | null = null;
  for (let t = 0; t < 360; t += 15) {
    const u: [number, number] = [Math.cos((t * Math.PI) / 180), Math.sin((t * Math.PI) / 180)];
    let room = 1e9;
    for (const l of S.lines) {
      const a = pointOf(S, l.a),
        b = pointOf(S, l.b);
      if (!a || !b) continue;
      for (const f of [0.35, 0.7, 1]) {
        const x = c[0] + u[0] * r * f,
          y = c[1] + u[1] * r * f,
          ab: [number, number] = [b[0] - a[0], b[1] - a[1]],
          tt = Math.max(
            0,
            Math.min(1, ((x - a[0]) * ab[0] + (y - a[1]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1] || 1)),
          );
        room = Math.min(room, Math.hypot(x - (a[0] + ab[0] * tt), y - (a[1] + ab[1] * tt)));
      }
    }
    const score = Math.min(room, r) + (u[0] > 0 && u[1] < 0 ? r * 0.05 : 0);
    if (!best || score > best.s) best = { s: score, u };
  }
  return best!.u;
}
/** the line a measured number is drawn on, `off` mm away from what it measures where it stands off (null: none, as an angle, which has its arc): a circle's size a radial line from the centre in the direction with most room, a length or distance a line beside the two ends, an across or up-and-down distance level or upright, a distance to a line square to it */
export function dimLine(S: System, kind: string, parts: readonly string[], off: number): DimLine | null {
  const pt = (id: string) => pointOf(S, id);
  /** a line from `a` to `b`, standing off the two places `p` and `q` it measures between, with a thin line to each */
  const standOff = (p: [number, number], q: [number, number], a: [number, number], b: [number, number]): DimLine => ({
    a,
    b,
    ext: [
      [p, a],
      [q, b],
    ],
  });
  const beside = (p: [number, number], q: [number, number]): DimLine => {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
      n: [number, number] = [-(q[1] - p[1]) / d, (q[0] - p[0]) / d];
    return standOff(p, q, [p[0] + n[0] * off, p[1] + n[1] * off], [q[0] + n[0] * off, q[1] + n[1] * off]);
  };
  if (kind === "radius") {
    const k = S.circles.find((x) => x.id === parts[0]),
      c = k && pt(k.c);
    if (!k || !c) return null;
    const u = roomiestDirection(S, k.r, c);
    return { a: c, b: [c[0] + u[0] * k.r, c[1] + u[1] * k.r], ext: [] };
  }
  if (kind === "length") {
    const l = S.lines.find((x) => x.id === parts[0]),
      p = l && pt(l.a),
      q = l && pt(l.b);
    return p && q ? beside(p, q) : null;
  }
  if (kind === "distance") {
    const p = pt(parts[0]!),
      q = pt(parts[1]!);
    return p && q ? beside(p, q) : null;
  }
  if (kind === "horizontalDistance" || kind === "verticalDistance") {
    const p = pt(parts[0]!),
      q = pt(parts[1]!);
    if (!p || !q) return null;
    if (kind === "horizontalDistance") {
      const y = Math.max(p[1], q[1]) + off;
      return standOff(p, q, [p[0], y], [q[0], y]);
    }
    const x = Math.max(p[0], q[0]) + off;
    return standOff(p, q, [x, p[1]], [x, q[1]]);
  }
  if (kind === "pointLineDistance") {
    const p = pt(parts[0]!),
      l = S.lines.find((x) => x.id === parts[1]),
      a = l && pt(l.a),
      b = l && pt(l.b);
    if (!p || !a || !b) return null;
    const ab: [number, number] = [b[0] - a[0], b[1] - a[1]],
      t = ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1] || 1);
    return { a: p, b: [a[0] + ab[0] * t, a[1] + ab[1] * t], ext: [] };
  }
  return null;
}

/** what an alignment ties together, as a dashed line (`in_1668`): level or upright between two points a line through both, a little beyond each; parallel between two lines a line between their middles; none for the rest (`ext`: how far past the points it goes, mm) */
export function alignLine(
  S: System,
  kind: string,
  parts: readonly string[],
  ext: number,
): { a: [number, number]; b: [number, number] } | null {
  const pt = (id: string) => pointOf(S, id);
  if ((kind === "horizontal" || kind === "vertical") && parts.length === 2) {
    const p = pt(parts[0]!),
      q = pt(parts[1]!);
    if (!p || !q) return null;
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < TOL.tight) return null;
    const u: [number, number] = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
    return { a: [p[0] - u[0] * ext, p[1] - u[1] * ext], b: [q[0] + u[0] * ext, q[1] + u[1] * ext] };
  }
  if (kind === "parallel" && parts.length === 2) {
    const mid = (id: string): [number, number] | null => {
      const l = S.lines.find((x) => x.id === id),
        a = l && pt(l.a),
        b = l && pt(l.b);
      return a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : null;
    };
    const m = mid(parts[0]!),
      n = mid(parts[1]!);
    return m && n ? { a: m, b: n } : null;
  }
  return null;
}
/** an angle's mark stands in its corner (`in_1650`, `in_1667`): the arc of an angle (the number on it), or the small square of a right angle; `from`, `sweep`: where the arc starts and how far round it goes (radians); `r`: its radius (mm); `square`: a right angle drawn as a small square */
export interface Corner {
  centre: [number, number];
  from: number;
  sweep: number;
  r: number;
  square: boolean;
}
/** a corner as points in the plane: the arc, or the three points of the small square (`in_1675`) */
export function cornerPts(cn: Corner): [number, number][] {
  const at = (t: number): [number, number] => [cn.centre[0] + cn.r * Math.cos(t), cn.centre[1] + cn.r * Math.sin(t)];
  if (cn.square) {
    const p0 = at(cn.from),
      p1 = at(cn.from + cn.sweep);
    return [p0, [p0[0] + p1[0] - cn.centre[0], p0[1] + p1[1] - cn.centre[1]], p1];
  }
  const n = Math.max(6, Math.ceil(Math.abs(cn.sweep) / 0.1));
  return Array.from({ length: n + 1 }, (_, i) => at(cn.from + (cn.sweep * i) / n));
}
/** where an angle or a square stands: at the corner of the two lines, in the middle of the angle; `mmPx`: how long a pixel is in mm (the sizes are in pixels) */
export function cornerOf(
  S: System,
  kind: string,
  parts: readonly string[],
  mmPx: number,
): { corner: Corner; at: [number, number] } | null {
  if ((kind !== "angle" && kind !== "perpendicular") || parts.length !== 2) return null;
  const m = angleMark(S, parts);
  if (!m) return null;
  const square = kind === "perpendicular",
    r = square ? 12 * mmPx : Math.min(34 * mmPx, m.reach * 0.8),
    mid = m.from + m.sweep / 2,
    rr = square ? r * 3.2 : r + 26 * mmPx; // (the bubble stands just beyond its square or arc, so that can be seen)
  return {
    corner: {
      centre: m.centre,
      from: m.from,
      sweep: square ? Math.sign(m.sweep || 1) * (Math.PI / 2) : m.sweep,
      r,
      square,
    },
    at: [m.centre[0] + rr * Math.cos(mid), m.centre[1] + rr * Math.sin(mid)],
  };
}

/** The angle between two lines as the old app draws it and shows it: the angle inside the corner, between the two rays that run from where the lines cross toward the longer part of each (a thin arc at the corner, the number on it). `from`, `sweep`: where the arc starts and how far round it goes (radians, the shorter way); `offset`: 180 when the rays are not both the lines' own directions (a corner where one line ends and the next begins), which turns what is shown into the directed angle the solver reads. None for lines that never cross. */
export function angleMark(
  S: System,
  parts: readonly string[],
): { centre: [number, number]; from: number; sweep: number; reach: number; offset: 0 | 180 } | null {
  if (parts.length !== 2) return null;
  const line = (id: string) => {
    const l = S.lines.find((x) => x.id === id);
    if (!l) return null;
    const a = pointOf(S, l.a),
      b = pointOf(S, l.b);
    return a && b ? { a, b } : null;
  };
  const u = line(parts[0]!),
    w = line(parts[1]!);
  if (!u || !w) return null;
  const du: [number, number] = [u.b[0] - u.a[0], u.b[1] - u.a[1]],
    dw: [number, number] = [w.b[0] - w.a[0], w.b[1] - w.a[1]],
    den = du[0] * dw[1] - du[1] * dw[0];
  if (Math.abs(den) < TOL.noise) return null;
  const t = ((w.a[0] - u.a[0]) * dw[1] - (w.a[1] - u.a[1]) * dw[0]) / den,
    centre: [number, number] = [u.a[0] + du[0] * t, u.a[1] + du[1] * t];
  const dist = (p: [number, number]) => Math.hypot(p[0] - centre[0], p[1] - centre[1]),
    far = (l: { a: [number, number]; b: [number, number] }) => Math.max(dist(l.a), dist(l.b));
  const side = (l: { a: [number, number]; b: [number, number] }): 1 | -1 => (dist(l.b) >= dist(l.a) ? 1 : -1); // (+1: the longer part is toward the line's end)
  const su = side(u),
    sw = side(w),
    ru: [number, number] = [su * du[0], su * du[1]],
    rw: [number, number] = [sw * dw[0], sw * dw[1]];
  return {
    centre,
    from: Math.atan2(ru[1], ru[0]),
    sweep: Math.atan2(ru[0] * rw[1] - ru[1] * rw[0], ru[0] * rw[0] + ru[1] * rw[1]),
    reach: Math.min(far(u), far(w)),
    offset: su === sw ? 0 : 180,
  };
}

