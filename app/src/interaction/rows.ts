// The relations table: one row per relation or measure (`dec_relations_standard`): which kinds of parts it applies to, when it is unavailable, how to measure it, where its bubble goes.
// Geometry is read in 3D from the scene, so no plane or sketch is involved in measuring. `actions.ts` turns a selection into the rows that apply.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, dot, cross, length, dist, mid, normalize } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import type { Kind, Lookup } from "../operation/part.ts";
import { pointOf, segmentOf, roundOf, normalOfPlane, planeOfParts, relationKind, curveMid, localOf } from "../operation/part.ts";

const PARALLEL_SIN = 0.02; // two lines count as parallel for a distance when the sine of the angle between them is below this (about 1 degree)

/** Why a relation is off when every part is a reference (body or world): nothing can move. */
export const REFERENCES_ONLY = "all of these are references: nothing here can move";

export interface Ctx { scene: Scene; get: Lookup; parts: Ref[] }
export interface Row {
  id: string;
  label: string;
  pair: Kind[];
  anyOrder?: boolean;
  unit?: "mm" | "deg";
  /** the row is not offered at all for these parts (it only makes sense for some of the parts of its kind, an arc among lines) */
  hidden?: (c: Ctx, r: Ref[]) => boolean;
  unavailable?: (c: Ctx, r: Ref[]) => string | null;
  measure?: (c: Ctx, r: Ref[]) => number | null;
  params?: (c: Ctx, r: Ref[]) => Record<string, number>;
  spot?: (c: Ctx, r: Ref[]) => Vec3 | null;
}

/** An arc about a centre: its centre and its start, or null for a straight line. */
function arcOf(c: Ctx, ref: Ref): { centre: Vec3; start: Vec3 } | null {
  const l = c.get(ref);
  if (!l || l.kind !== "line" || !l.center) return null;
  const [centre, start] = [pointOf(c.get, l.center), pointOf(c.get, l.a)];
  return centre && start ? { centre, start } : null;
}
/** How far round the arc goes, in degrees (`in_463`): from its start through its middle to its end about its centre, either way; null for a straight line. */
export function arcSweepDeg(c: Ctx, ref: Ref): number | null {
  const l = c.get(ref);
  if (!l || l.kind !== "line" || !l.center) return null;
  const [o, a, b, m] = [pointOf(c.get, l.center), pointOf(c.get, l.a), pointOf(c.get, l.b), curveMid(c.get, l)];
  if (!o || !a || !b || !m) return null;
  const n = normalOfPlane(planeOfParts(c.get, [ref]) ?? { kind: "plane", at: o, u: [1, 0, 0], v: [0, 1, 0] } as never);
  const turn = (p: Vec3, q: Vec3): number => { const [u, v] = [sub(p, o), sub(q, o)]; return Math.atan2(dot(n, cross(u, v)), dot(u, v)); };
  return Math.round((Math.abs(turn(a, m) + turn(m, b)) * 180 / Math.PI) * 1e4) / 1e4;
}
const segs = (c: Ctx, r: Ref[]): [Vec3, Vec3][] => { const pl = planeOfParts(c.get, r); return r.map((x) => segmentOf(c.get, x, pl)).filter((s): s is [Vec3, Vec3] => !!s); }; // (a face of the body is the line where it cuts the plane, `in_313`)
const dir = (s: [Vec3, Vec3]): Vec3 => normalize(sub(s[1], s[0]));
const normalFor = (c: Ctx, r: Ref[]): Vec3 => {
  const pl = planeOfParts(c.get, r);
  return pl ? normalOfPlane(pl) : [0, 0, 1];
};
/** Perpendicular distance of q from the infinite line through s, signed by the plane normal (positive on the left of the line's direction). */
const signedFromLine = (s: [Vec3, Vec3], q: Vec3, n: Vec3): number => dot(n, cross(dir(s), sub(q, s[0])));
const sideOf = (v: number) => (v >= 0 ? 1 : -1);
/** How far the second corner is from the first along the plane's own across (0) or up (1), signed; null off a plane. */
const alongPlane = (c: Ctx, r: Ref[], axis: 0 | 1): number | null => {
  const pl = planeOfParts(c.get, r);
  const [a, b] = [pointOf(c.get, r[0]!), pointOf(c.get, r[1]!)];
  return pl && a && b ? localOf(pl, b)[axis] - localOf(pl, a)[axis] : null;
};
/** The distance of two corners across or up their plane, as a number that can be locked (`in_1903`; the solver's `hdist` and `vdist`). */
const axisDistance = (id: string, label: string, axis: 0 | 1): Row => ({
  id, label, pair: ["corner", "corner"], unit: "mm",
  unavailable: (c, r) => (alongPlane(c, r, axis) === null ? "two points of one sketch" : null),
  measure: (c, r) => { const d = alongPlane(c, r, axis); return d === null ? null : Math.abs(d); },
  params: (c, r) => ({ side: sideOf(alongPlane(c, r, axis) ?? 1) }),
  spot: (c, r) => { const [a, b] = [pointOf(c.get, r[0]!), pointOf(c.get, r[1]!)]; return a && b ? mid(a, b) : null; },
});
/** Two corners that are each other's mirror image in a straight line (`in_1903`): whichever order they were picked in. */
const symmetric = (pair: Kind[], anyOrder: boolean): Row => ({
  id: "symmetric", label: "Symmetric", pair, anyOrder,
  unavailable: (c, r) => (r.some((x) => !!arcOf(c, x)) ? "the line to mirror in must be straight" : null),
});

/** Rows in the order of the table (the prototype's order). */
export const ROWS: Row[] = [
  // (a side cannot be level and upright at once: it would have no length, `in_254`)
  { id: "horizontal", label: "Horizontal", pair: ["line"], unavailable: (c, r) => (c.scene.relations.some((x) => x.kind === "vertical" && x.parts.includes(r[0]!)) ? "it is held upright already: it would have no length" : null) },
  { id: "vertical", label: "Vertical", pair: ["line"], unavailable: (c, r) => (c.scene.relations.some((x) => x.kind === "horizontal" && x.parts.includes(r[0]!)) ? "it is held level already: it would have no length" : null) },
  {
    // the length of a line (the distance between its two corners)
    id: "length", label: "Length", pair: ["line"], unit: "mm",
    hidden: (c, r) => { const l = c.get(r[0]!); return l?.kind === "line" && !!l.circle; }, // (the rim of a post or a hole has no length between its ends: they are one point, or the two halves' chords)
    measure: (c, r) => {
      const [s] = segs(c, r);
      return s ? dist(s[0], s[1]) : null;
    },
    spot: (c, r) => {
      const [s] = segs(c, r);
      return s ? mid(s[0], s[1]) : null;
    },
  },
  {
    // the radius of an arc (the distance from its centre to its start)
    id: "radius", label: "Radius", pair: ["line"], unit: "mm",
    hidden: (c, r) => !arcOf(c, r[0]!),
    measure: (c, r) => { const a = arcOf(c, r[0]!); return a ? dist(a.centre, a.start) : null; },
    spot: (c, r) => { const a = arcOf(c, r[0]!); return a ? a.centre : null; },
  },
  {
    // how far round an arc goes (`in_463`): the angle between the lines from its centre to its two ends
    id: "arcAngle", label: "Arc angle", pair: ["line"], unit: "deg",
    hidden: (c, r) => !arcOf(c, r[0]!),
    measure: (c, r) => arcSweepDeg(c, r[0]!),
    spot: (c, r) => { const a = arcOf(c, r[0]!); return a ? a.centre : null; },
  },
  { id: "fixed", label: "Fix in place", pair: ["corner"] },
  {
    // a corner slides on a line (the line goes on past its ends): it stays on it wherever it is moved to
    id: "onLine", label: "On line", pair: ["corner", "line"], anyOrder: true,
    hidden: (c, r) => r.some((x) => !!arcOf(c, x)), // (on an arc it is "on circle")
    unavailable: (c, r) => { const pl = planeOfParts(c.get, r); return c.get(r[0]!)?.kind === "corner" && segmentOf(c.get, r[1]!, pl) ? null : c.get(r[1]!)?.kind === "corner" && segmentOf(c.get, r[0]!, pl) ? null : "a corner and a line"; },
  },
  {
    // a corner stays at the middle of a straight line (`in_1903`)
    id: "midpoint", label: "At the middle", pair: ["corner", "line"], anyOrder: true,
    hidden: (c, r) => r.some((x) => !!arcOf(c, x)),
    unavailable: (c, r) => { const pl = planeOfParts(c.get, r); const [p, l] = c.get(r[0]!)?.kind === "corner" ? [r[0]!, r[1]!] : [r[1]!, r[0]!]; const line = c.get(l); return !segmentOf(c.get, l, pl) ? "a corner and a line" : line?.kind === "line" && (line.a === p || line.b === p) ? "the corner is an end of that line" : null; },
  },
  { id: "onCircle", label: "Coincident with circle", pair: ["corner", "circle"], anyOrder: true }, // a corner slides round a circle
  {
    // a corner slides round an arc (its whole circle)
    id: "onCircle", label: "Coincident with circle", pair: ["corner", "line"], anyOrder: true,
    hidden: (c, r) => !r.some((x) => !!arcOf(c, x)),
  },
  {
    // the diameter of a circle
    id: "diameter", label: "Diameter", pair: ["circle"], unit: "mm",
    measure: (c, r) => {
      const k = roundOf(c.get, r[0]!);
      return k ? k.radius * 2 : null;
    },
    spot: (c, r) => roundOf(c.get, r[0]!)?.center ?? null,
  },

  { id: "coincident", label: "Coincident", pair: ["corner", "corner"] },
  { id: "sameHeight", label: "Same height", pair: ["corner", "corner"] },
  { id: "sameAcross", label: "Same position across", pair: ["corner", "corner"] },
  {
    id: "distance", label: "Distance", pair: ["corner", "corner"], unit: "mm",
    measure: (c, r) => {
      const [a, b] = [pointOf(c.get, r[0]!), pointOf(c.get, r[1]!)];
      return a && b ? dist(a, b) : null;
    },
    spot: (c, r) => {
      const [a, b] = [pointOf(c.get, r[0]!), pointOf(c.get, r[1]!)];
      return a && b ? mid(a, b) : null;
    },
  },

  axisDistance("hdistance", "Horizontal distance", 0),
  axisDistance("vdistance", "Vertical distance", 1),
  symmetric(["corner", "corner", "line"], true),
  symmetric(["corner", "line", "corner"], false),

  { id: "tangent", label: "Tangent", pair: ["line", "circle"], anyOrder: true },
  { id: "tangent", label: "Tangent", pair: ["circle", "circle"] }, // (two circle edges that touch, `in_292`)
  {
    // a straight line touches an arc
    id: "tangent", label: "Tangent", pair: ["line", "line"],
    hidden: (c, r) => !r.some((x) => !!arcOf(c, x)),
    unavailable: (c, r) => { const arcs = r.filter((x) => !!arcOf(c, x)).length; return arcs === 1 ? null : arcs === 0 ? "one of the lines must be an arc" : "one line must be straight, the other an arc"; },
  },
  { id: "equalLength", label: "Equal length", pair: ["line", "line"], hidden: (c, r) => r.every((x) => !!arcOf(c, x)) }, // (of two arcs "equal" means the radius, `dec_equal_radius_arcs`)
  { id: "parallel", label: "Parallel", pair: ["line", "line"] },
  { id: "perpendicular", label: "Perpendicular", pair: ["line", "line"] },
  {
    // the perpendicular gap between two parallel lines (between the infinite lines they lie on); the lines must be parallel already, so they are made parallel first
    id: "distance", label: "Distance", pair: ["line", "line"], unit: "mm",
    unavailable: (c, r) => {
      const [s1, s2] = segs(c, r);
      if (!s1 || !s2) return "a line is missing";
      return Math.abs(length(cross(dir(s1), dir(s2)))) > PARALLEL_SIN ? "the lines are not parallel: make them parallel first" : null;
    },
    measure: (c, r) => {
      const [s1, s2] = segs(c, r);
      if (!s1 || !s2) return null;
      return Math.abs(signedFromLine(s1, mid(s2[0], s2[1]), normalFor(c, r)));
    },
    params: (c, r) => {
      const [s1, s2] = segs(c, r);
      return s1 && s2 ? { side: sideOf(signedFromLine(s1, mid(s2[0], s2[1]), normalFor(c, r))) } : ({} as Record<string, number>);
    },
    spot: (c, r) => {
      const [s1, s2] = segs(c, r);
      return s1 && s2 ? mid(mid(s1[0], s1[1]), mid(s2[0], s2[1])) : null;
    },
  },
  {
    // the angle between two lines that share a corner, both measured away from it
    id: "angle", label: "Angle", pair: ["line", "line"], unit: "deg",
    unavailable: (c, r) => (shared(c, r) ? null : "the lines do not share a corner"),
    measure: (c, r) => {
      const sh = shared(c, r);
      if (!sh) return null;
      return Math.abs(signedAngle(sh, normalFor(c, r)));
    },
    params: (c, r) => {
      const sh = shared(c, r);
      return sh ? { side: sideOf(signedAngle(sh, normalFor(c, r))) } : ({} as Record<string, number>);
    },
    spot: (c, r) => {
      const sh = shared(c, r);
      return sh ? sh.v : null;
    },
  },

  { id: "equalRadius", label: "Equal radius", pair: ["circle", "circle"] },
  // an arc has a radius too (`dec_equal_radius_arcs`): equal to a circle's, or to another arc's
  { id: "equalRadius", label: "Equal radius", pair: ["line", "circle"], anyOrder: true, hidden: (c, r) => !r.some((x) => !!arcOf(c, x)), unavailable: (c, r) => (r.some((x) => !!arcOf(c, x)) ? null : "the line must be an arc") },
  { id: "equalRadius", label: "Equal radius", pair: ["line", "line"], hidden: (c, r) => !r.every((x) => !!arcOf(c, x)), unavailable: (c, r) => (r.every((x) => !!arcOf(c, x)) ? null : "both must be arcs") },
  { id: "concentric", label: "Concentric", pair: ["circle", "circle"] }, // the two centres are one point
  // an arc has a centre of its own: concentric with a circle, or with another arc
  { id: "concentric", label: "Concentric", pair: ["line", "circle"], anyOrder: true, hidden: (c, r) => !r.some((x) => !!arcOf(c, x)), unavailable: (c, r) => (r.some((x) => !!arcOf(c, x)) ? null : "the line must be an arc") },
  { id: "concentric", label: "Concentric", pair: ["line", "line"], hidden: (c, r) => !r.every((x) => !!arcOf(c, x)), unavailable: (c, r) => (r.every((x) => !!arcOf(c, x)) ? null : "both must be arcs") },

  {
    // the perpendicular distance from a corner to the infinite line a segment lies on
    id: "distance", label: "Distance", pair: ["corner", "line"], anyOrder: true, unit: "mm",
    measure: (c, r) => {
      const [p, s] = pointAndLine(c, r);
      return p && s ? Math.abs(signedFromLine(s, p, normalFor(c, r))) : null;
    },
    params: (c, r) => {
      const [p, s] = pointAndLine(c, r);
      return p && s ? { side: sideOf(signedFromLine(s, p, normalFor(c, r))) } : ({} as Record<string, number>);
    },
    spot: (c, r) => {
      const [p, s] = pointAndLine(c, r);
      if (!p || !s) return null;
      const f = dot(dir(s), sub(p, s[0]));
      const foot: Vec3 = [s[0][0] + dir(s)[0] * f, s[0][1] + dir(s)[1] * f, s[0][2] + dir(s)[2] * f];
      return mid(p, foot);
    },
  },
];

function pointAndLine(c: Ctx, r: Ref[]): [Vec3 | null, [Vec3, Vec3] | null] {
  const corner = r.find((x) => c.get(x)?.kind === "corner");
  const pl = planeOfParts(c.get, r);
  const line = r.find((x) => relationKind(c.get, x, pl) === "line");
  return [corner ? pointOf(c.get, corner) : null, line ? segmentOf(c.get, line, planeOfParts(c.get, r)) : null];
}
/** Two lines that share a corner: the shared corner and the far ends. */
function shared(c: Ctx, r: Ref[]): { v: Vec3; p: Vec3; q: Vec3 } | null {
  const [la, lb] = r.map((x) => c.get(x));
  if (!la || !lb || la.kind !== "line" || lb.kind !== "line" || la.ref === lb.ref) return null;
  for (const [i, ca] of [la.a, la.b].entries()) {
    for (const [j, cb] of [lb.a, lb.b].entries()) {
      if (ca !== cb) continue;
      const [v, p, q] = [pointOf(c.get, ca), pointOf(c.get, i === 0 ? la.b : la.a), pointOf(c.get, j === 0 ? lb.b : lb.a)];
      return v && p && q ? { v, p, q } : null;
    }
  }
  return null;
}
const signedAngle = (sh: { v: Vec3; p: Vec3; q: Vec3 }, n: Vec3): number => {
  const u = sub(sh.p, sh.v);
  const w = sub(sh.q, sh.v);
  return (Math.atan2(dot(n, cross(u, w)), dot(u, w)) * 180) / Math.PI;
};

export const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((k, i) => k === b[i]);

