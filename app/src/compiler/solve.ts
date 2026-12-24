// Solving relations into positions (`dec_clean_engine_design` section 7). For each plane: the drawn corners on it become variables; every other part a
// relation refers to (body corners and lines, world parts, parts on other planes) becomes a fixed virtual part at its projection on this plane.
// The parts of a relation after the first are held softly, so the first moves (a relation lists the part selected first first, `in_229`). The result is a list of movePart commands, so history records it.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, dot, add, scale } from "../math/vec.ts";
import type { Scene, Relation } from "../operation/scene.ts";
import { lookup } from "../operation/scene.ts";
import type { Plane, Lookup } from "../operation/part.ts";
import { planeOfParts, pointOf, roundOf, relationKind, traceOfFace, curveMid } from "../operation/part.ts";
import type { Command } from "../operation/commands.ts";
import { apply } from "../operation/commands.ts";
import { usedBySteps, sketchesOfStep, sketchIdOf } from "../operation/ownership.ts";
import { projectionsOf, projectionOfPart } from "../operation/projection.ts";
import { solve } from "./solver/solver.mjs";
import type { SolverConstraint } from "./solver/solver.mjs";

const SOFT_PIN = 0.9; // (how firmly a dragged point that may not go exactly where the pointer is stays near it)
const REFERENCE_WEIGHT = 0.2; // how firmly the second part of a relation stays where it is (soft: hard relations win)

export interface PlaneReport {
  plane: Ref;
  status: "ok" | "conflict";
  dof: number | null;
  /** Relations that conflict (the solver could not satisfy them together) or are redundant. */
  conflicts: string[];
  redundant: string[];
}
export interface SolveOutcome {
  /** The scene with the solved positions (the original if nothing changed). */
  scene: Scene;
  /** The corner moves, as commands (empty if nothing moved). */
  moves: Command[];
  planes: PlaneReport[];
  /** Relations that could not be placed on any plane (none of their parts lies on one). */
  unplaced: string[];
}

class Frame {
  readonly plane: Plane;
  constructor(plane: Plane) {
    this.plane = plane;
  }
  to2d(p: Vec3): [number, number] {
    const d = sub(p, this.plane.at);
    return [dot(d, this.plane.u), dot(d, this.plane.v)];
  }
  to3d(q: readonly [number, number], like: Vec3): Vec3 {
    // keep the part's offset along the plane normal (a corner stays at its height)
    const onPlane = add(this.plane.at, add(scale(this.plane.u, q[0]), scale(this.plane.v, q[1])));
    const d = sub(like, this.plane.at);
    const along = sub(d, add(scale(this.plane.u, dot(d, this.plane.u)), scale(this.plane.v, dot(d, this.plane.v))));
    return add(onPlane, along);
  }
}

/** The 2D system of one plane being built: the corners that can move, the fixed virtual copies of everything else, and the constraints. */
interface Model {
  frame: Frame;
  get: Lookup;
  points: Record<string, [number, number]>;
  scalars: Record<string, number>;
  cons: SolverConstraint[];
  variable: Set<Ref>;
  cornerId(ref: Ref): string | null;
  lineIds(ref: Ref): [string, string] | null;
  radiusId(ref: Ref): string | null;
  /** the centre of a circle (a corner id): of a drawn circle, or of a circular edge of a body, which is a fixed virtual corner (an anchor, `in_308`) */
  roundCentre(ref: Ref): string | null;
  /** (`in_2816`) the sketch of the figure being edited: the first part of the relation being made. A corner or a circle of ANOTHER sketch is read as a fixed virtual copy in it, never moved or resized by it. Unset: no sketch is told apart (as before). */
  ctx: { sketch: string | undefined };
  /** the drawn parts of other sketches that were read as fixed copies (`in_2816`): if the solve moves one of them, what was made from it is solved again */
  frozen: Set<Ref>;
}

function newModel(get: Lookup, plane: Plane, only?: (ref: Ref) => boolean): Model {
  const frame = new Frame(plane);
  const points: Record<string, [number, number]> = {};
  const scalars: Record<string, number> = {};
  const cons: SolverConstraint[] = [];
  const variable = new Set<Ref>();
  const ctx: { sketch: string | undefined } = { sketch: undefined };
  const frozen = new Set<Ref>();
  // (`in_2816`: a relation made from one sketch to a figure of another sketch of the plane is a reference to it: that figure stands still, whether the sketch is drawn or dragged, so the two are never linked through the solver)
  const foreign = (ref: Ref): boolean => { const k = (get(ref) as { sketch?: string } | undefined)?.sketch; return ctx.sketch !== undefined && k !== undefined && k !== ctx.sketch; };
  const cornerId = (ref: Ref): string | null => {
    const p = get(ref);
    if (!p || p.kind !== "corner") return null;
    if (p.movable && p.plane === plane.ref && foreign(ref)) {
      const id = `~x:${ref}`;
      if (!(id in points)) { points[id] = frame.to2d(p.at); frozen.add(ref); cons.push({ id: `~v:${id}`, type: "fixed", p: id, at: points[id]! }); }
      return id;
    }
    if (!(ref in points)) {
      points[ref] = frame.to2d(p.at);
      // a corner of this plane can move; any other (a body corner, a world part, a part on another plane) is a fixed virtual copy at its projection
      if (p.movable && p.plane === plane.ref && (!only || only(ref))) variable.add(ref); // (`only`: the count of one sketch's own freedom, `sketchFreedom`: what is drawn in another sketch of the plane stands still)
      else cons.push({ id: `~v:${ref}`, type: "fixed", p: ref, at: points[ref] });
    }
    return ref;
  };
  const lineIds = (ref: Ref): [string, string] | null => {
    const l = get(ref);
    if (l?.kind === "plane" && l.origin === "body") { // a flat face of the body: the line where it cuts this plane, held fixed (`in_313`)
      const t = traceOfFace(l, plane);
      if (!t) return null;
      const ids: [string, string] = [`~t0:${ref}`, `~t1:${ref}`];
      for (const [i, id] of ids.entries()) if (!(id in points)) { points[id] = frame.to2d(t[i]!); cons.push({ id: `~anchor:${id}`, type: "fixed", p: id, at: points[id]! }); }
      return ids;
    }
    if (!l || l.kind !== "line") return null;
    const a = cornerId(l.a);
    const b = cornerId(l.b);
    return a && b ? [a, b] : null;
  };
  const roundCentre = (ref: Ref): string | null => {
    const c = get(ref);
    if (c?.kind === "circle") return cornerId(c.center);
    if (c?.kind === "line" && c.center && c.origin !== "body") return cornerId(c.center); // (an arc has a centre of its own: concentric with a circle or another arc)
    const a = relationKind(get, ref) === "circle" ? roundOf(get, ref) : null; // (a circular edge of a body: read, never moved)
    if (!a) return null;
    const id = `~c:${ref}`;
    if (!(id in points)) { points[id] = frame.to2d(a.center); cons.push({ id: `~anchor:${id}`, type: "fixed", p: id, at: points[id]! }); }
    return id;
  };
  const radiusId = (ref: Ref): string | null => {
    const c = get(ref);
    if (c?.kind === "circle" && foreign(ref)) { // (`in_2816`: its size is read here, as a body's circle is)
      const id = `~xr:${ref}`;
      if (!(id in scalars)) { scalars[id] = c.radius; frozen.add(ref); cons.push({ id: `~anchor:${id}`, type: "radius", r: id, value: c.radius }); }
      return id;
    }
    if (c?.kind === "circle") {
      cornerId(c.center);
      // (a circle of a reference projection is the body's: its size is read, never set, as its centre is, `dec_feature_project_edges`)
      if (c.reference && !(ref in scalars)) cons.push({ id: `~anchor:r:${ref}`, type: "radius", r: ref, value: c.radius });
      scalars[ref] = c.radius;
      return ref;
    }
    const a = relationKind(get, ref) === "circle" ? roundOf(get, ref) : null;
    if (!a) return null;
    if (!(ref in scalars)) { scalars[ref] = a.radius; cons.push({ id: `~anchor:r:${ref}`, type: "radius", r: ref, value: a.radius }); }
    return ref;
  };
  return { frame, get, points, scalars, cons, variable, cornerId, lineIds, radiusId, roundCentre, ctx, frozen };
}

/** The solver constraint a relation means, or null if it cannot be made (a part is missing, a number is not set). */
function constraintFor(m: Model, rel: Relation): Omit<SolverConstraint, "id"> | null {
  const kindOf = (r: Ref) => (m.get(r) ? relationKind(m.get, r, m.frame.plane) : undefined); // (a circular edge of a body is a circle: an anchor)
  const ofKind = (k: "corner" | "line" | "circle") => rel.parts.filter((p) => kindOf(p) === k);
  const [c1, c2] = ofKind("corner");
  const [l1, l2] = ofKind("line");
  const [k1] = ofKind("circle");
  const L1 = l1 ? m.lineIds(l1) : null;
  const L2 = l2 ? m.lineIds(l2) : null;
  const v = rel.value;
  const side = rel.params?.side ?? 1;
  switch (rel.kind) {
    case "horizontal": case "vertical":
      return L1 ? { type: rel.kind, a: L1[0], b: L1[1] } : null;
    case "length":
      return L1 && v !== undefined ? { type: "distance", a: L1[0], b: L1[1], d: v } : null;
    case "diameter": {
      const r = k1 ? m.radiusId(k1) : null;
      return r && v !== undefined ? { type: "radius", r, value: v / 2 } : null;
    }
    case "fixed": {
      const c = c1 ? m.cornerId(c1) : null;
      return c ? { type: "fixed", p: c, at: m.points[c] } : null;
    }
    case "coincident": case "sameHeight": case "sameAcross": {
      const a = c1 ? m.cornerId(c1) : null;
      const b = c2 ? m.cornerId(c2) : null;
      return a && b ? { type: rel.kind === "coincident" ? "coincident" : rel.kind === "sameHeight" ? "horizontal" : "vertical", a, b } : null;
    }
    case "distance": {
      if (v === undefined) return null;
      if (c1 && c2) return { type: "distance", a: m.cornerId(c1)!, b: m.cornerId(c2)!, d: v };
      if (c1 && L1) return { type: "ptLineDist", p: m.cornerId(c1)!, a: L1[0], b: L1[1], d: v, side };
      if (L1 && L2) return { type: "lineGap", a: L1[0], b: L1[1], c: L2[0], d: L2[1], dist: v, side };
      return null;
    }
    case "hdistance": case "vdistance": {
      // how far apart two corners are along the plane's own across or up (`in_1903`): the second stays on the side of the first it was on when the number was set
      const a = c1 ? m.cornerId(c1) : null;
      const b = c2 ? m.cornerId(c2) : null;
      return a && b && v !== undefined ? { type: rel.kind === "hdistance" ? "hdist" : "vdist", a, b, d: side * v } : null;
    }
    case "midpoint": {
      const p = c1 ? m.cornerId(c1) : null;
      return p && L1 ? { type: "midpoint", p, a: L1[0], b: L1[1] } : null;
    }
    case "symmetric": {
      const p = c1 ? m.cornerId(c1) : null;
      const q = c2 ? m.cornerId(c2) : null;
      return p && q && L1 ? { type: "symmetric", p, q, a: L1[0], b: L1[1] } : null;
    }
    case "equalLength": case "parallel": case "perpendicular":
      return L1 && L2 ? { type: rel.kind, a: L1[0], b: L1[1], c: L2[0], d: L2[1] } : null;
    case "angle": {
      if (!L1 || !L2 || v === undefined) return null;
      const shared = L1.find((p) => L2.includes(p));
      if (!shared) return null;
      return { type: "angle", a: shared, b: L1.find((x) => x !== shared)!, c: shared, d: L2.find((x) => x !== shared)!, value: (side * v * Math.PI) / 180 };
    }
    case "arcEnds": {
      // the two ends of an arc are the same distance from its centre
      const ar = l1 ? m.get(l1) : null;
      const cen = c1 ? m.cornerId(c1) : null;
      return ar && cen && L1 ? { type: "equalLength", a: L1[0], b: cen, c: L1[1], d: cen } : null;
    }
    case "arcAngle": {
      // how far round an arc goes: the angle from the line (centre, start) to the line (centre, end), taken the way the arc goes from where it is now (`in_463`)
      const ar = l1 ? m.get(l1) : null;
      const cen = ar && ar.kind === "line" && ar.center ? m.cornerId(ar.center) : null;
      if (!ar || ar.kind !== "line" || !cen || !L1 || v === undefined) return null;
      const mid = curveMid(m.get, ar);
      const [o, a, b, q] = [m.points[cen], m.points[L1[0]], m.points[L1[1]], mid ? m.frame.to2d(mid) : null];
      if (!o || !a || !b || !q) return null;
      const turn = (p: [number, number], r: [number, number]): number => Math.atan2((p[0] - o[0]) * (r[1] - o[1]) - (p[1] - o[1]) * (r[0] - o[0]), (p[0] - o[0]) * (r[0] - o[0]) + (p[1] - o[1]) * (r[1] - o[1]));
      const way = turn(a, q) + turn(q, b) >= 0 ? 1 : -1;
      return { type: "angle", a: cen, b: L1[0], c: cen, d: L1[1], value: (way * v * Math.PI) / 180 };
    }
    case "radius": {
      // the radius of an arc: the distance from its centre to its start
      const ar = l1 ? m.get(l1) : null;
      const cen = ar && ar.kind === "line" && ar.center ? m.cornerId(ar.center) : null;
      return L1 && cen && v !== undefined ? { type: "distance", a: L1[0], b: cen, d: v } : null;
    }
    case "onLine": {
      const p = c1 ? m.cornerId(c1) : null;
      return p && L1 ? { type: "ptOnLine", p, a: L1[0], b: L1[1] } : null;
    }
    case "onCircle": {
      const p = c1 ? m.cornerId(c1) : null;
      if (!p) return null;
      if (k1) { const r = m.radiusId(k1); const cen = m.roundCentre(k1); return r && cen ? { type: "ptOnCircle", p, c: cen, r } : null; }
      const ar = l1 ? m.get(l1) : null;
      const cen = ar && ar.kind === "line" && ar.center ? m.cornerId(ar.center) : null;
      const e = ar && ar.kind === "line" && cen ? m.cornerId(ar.a) : null;
      return cen && e ? { type: "ptOnCircle", p, c: cen, e } : null;
    }
    case "tangent": {
      // two circles or arcs that touch (`in_292`, `in_369`): the distance between their centres is the sum of their radii (outside each other) or their difference (one inside the other), as they are now. An arc's radius is
      // the distance from its centre to its start, so this holds wherever the arcs end: nothing about the touching point is asked of an end (a trim or a dragged end cannot make it impossible)
      const round = (ref: Ref): { c: string; r?: string; e?: string } | null => {
        const k = kindOf(ref);
        if (k === "circle") { const [c, r] = [m.roundCentre(ref), m.radiusId(ref)]; return c && r ? { c, r } : null; }
        const p = k === "line" ? m.get(ref) : undefined;
        if (p?.kind === "line" && p.center) { const [c, e] = [m.cornerId(p.center), m.cornerId(p.a)]; return c && e ? { c, e } : null; }
        return null;
      };
      const [x, y] = rel.parts.length === 2 ? [round(rel.parts[0]!), round(rel.parts[1]!)] : [null, null];
      if (x && y) {
        const size = (q: { c: string; r?: string; e?: string }): number => (q.r ? m.scalars[q.r]! : Math.hypot(m.points[q.e!]![0] - m.points[q.c]![0], m.points[q.e!]![1] - m.points[q.c]![1]));
        const d = Math.hypot(m.points[x.c]![0] - m.points[y.c]![0], m.points[x.c]![1] - m.points[y.c]![1]);
        const [s1, s2] = [size(x), size(y)];
        return { type: "tangentCircles", a: x.c, b: y.c, ...(x.r ? { r: x.r } : { ea: x.e }), ...(y.r ? { s: y.r } : { eb: y.e }), mode: Math.abs(d - (s1 + s2)) <= Math.abs(d - Math.abs(s1 - s2)) ? 1 : -1 } as Omit<SolverConstraint, "id">;
      }
      // a line touches an exact curve (`dec_sketch_exact_curve` stage 5): the line is tangent where the curve runs along it
      const exactPart = (r: Ref | undefined) => { const q = r ? m.get(r) : undefined; return q?.kind === "line" && q.exact ? q : null; };
      const [e1, e2] = [exactPart(l1), exactPart(l2)];
      if ((e1 || e2) && !(e1 && e2)) {
        const ex = (e1 ?? e2)!, straight = e1 ? L2 : L1;
        const [pa, pb] = [m.cornerId(ex.a), m.cornerId(ex.b)];
        return straight && pa && pb ? { type: "tangentCurve", a: straight[0], b: straight[1], p: pa, q: pb, side: ex.exact } as Omit<SolverConstraint, "id"> : null;
      }
      // a line touches a circle, or an arc
      if (L1 && k1) { const r = m.radiusId(k1); const cen = m.roundCentre(k1); return r && cen ? { type: "tangentCircle", a: L1[0], b: L1[1], c: cen, r } : null; }
      const [x1, x2] = [l1 ? m.get(l1) : null, l2 ? m.get(l2) : null];
      const arc = x1?.kind === "line" && x1.center ? x1 : x2?.kind === "line" && x2.center ? x2 : null;
      const straight = arc && arc === x1 ? L2 : L1;
      const cen = arc ? m.cornerId(arc.center!) : null;
      const arcEnd = arc ? m.cornerId(arc.a) : null;
      return straight && cen && arcEnd ? { type: "tangentArc", a: straight[0], b: straight[1], c: cen, p: arcEnd } : null;
    }
    case "concentric": {
      const [r1, r2] = rel.parts.filter((x) => kindOf(x) === "circle" || (m.get(x)?.kind === "line" && !!(m.get(x) as { center?: Ref }).center)); // (circles, and arcs about a centre)
      const a = r1 ? m.roundCentre(r1) : null;
      const b = r2 ? m.roundCentre(r2) : null;
      return a && b ? { type: "coincident", a, b } : null;
    }
    case "equalRadius": {
      // circles and arcs in any mix (`dec_equal_radius_arcs`): a circle's radius is a number of its own, an arc's is the distance from its centre to its start
      const sized = (ref: Ref): { r: string } | { c: string; e: string } | null => {
        const k = kindOf(ref);
        if (k === "circle") { const r = m.radiusId(ref); return r ? { r } : null; }
        const p = k === "line" ? m.get(ref) : undefined;
        if (p?.kind !== "line" || !p.center) return null;
        const [c, e] = [m.cornerId(p.center), m.cornerId(p.a)];
        return c && e ? { c, e } : null;
      };
      const [x, y] = rel.parts.length === 2 ? [sized(rel.parts[0]!), sized(rel.parts[1]!)] : [null, null];
      if (!x || !y) return null;
      if ("r" in x && "r" in y) return { type: "equalRadius", r: x.r, s: y.r };
      if ("e" in x && "e" in y) return { type: "equalLength", a: x.e, b: x.c, c: y.e, d: y.c };
      const [arc, circle] = "e" in x ? [x, y as { r: string }] : [y as { c: string; e: string }, x as { r: string }];
      return { type: "ptOnCircle", p: arc.e, c: arc.c, r: circle.r };
    }
    default:
      return null;
  }
}

const NO_RELEASE: ReadonlySet<string> = new Set();
/** Build and solve the system of one plane. Returns the solver's result and which corners were free to move. */
function solvePlane(get: Lookup, plane: Plane, rels: Relation[], used: ReadonlySet<Ref>, release: ReadonlySet<string> = NO_RELEASE, only?: { is: (ref: Ref) => boolean; parts: readonly Ref[] }) {
  const m = newModel(get, plane, only?.is);
  let soft = 0;
  let hold = 0;
  const owner: Record<string, string> = {}; // (which relation each hold on a built part is for: a conflict among holds names that relation, never nothing)
  for (const rel of rels) {
    if (rel.locked === false) continue; // an unlocked number is a measurement only (`dec_relations_standard`: measure, then lock)
    m.ctx.sketch = (get(rel.parts[0]!) as { sketch?: string } | undefined)?.sketch; // (`in_2816`: the figure being edited is the first part; none with no sketch id: everything free as it was)
    const c = constraintFor(m, rel);
    // a point dragged where the constraints do not let it go (a circle's centre between two tangent lines) goes to the nearest place they do: its pin is firm, not absolute (`drag_soft`, `settledWith`)
    if (c) m.cons.push({ id: rel.id, ...c, ...(rel.id.startsWith("drag_soft") && c.type === "fixed" ? { w: SOFT_PIN } : {}) } as SolverConstraint);
    // a constraint between what built the body and something else (a free drawing, the world, the body) is a constraint of the whole body to that thing: the body's sketch is held where it is, so a move of the body
    // that would break it is refused and the constraint flashes, instead of the sketch being pulled back out of the body (`in_205`)
    if (!release.has(rel.id) && rel.parts.some((q) => used.has(q)) && rel.parts.some((q) => !used.has(q))) { // (not for a relation whose edge of the body was moved to another by a change of the body: the built part follows its edge, `gaps-01`)
      for (const part of rel.parts.filter((q) => used.has(q))) {
        const kind = get(part)?.kind;
        const line = kind === "line" ? m.get(part) : null;
        const centre = line?.kind === "line" && line.center ? m.cornerId(line.center) : null;
        const pts = kind === "corner" ? [m.cornerId(part)] : kind === "line" ? [...(m.lineIds(part) ?? []), ...(centre ? [centre] : [])] : kind === "circle" ? [m.roundCentre(part)] : [];
        for (const p of pts) if (p && m.variable.has(p as Ref)) { owner[`~hold${hold}`] = rel.id; m.cons.push({ id: `~hold${hold++}`, type: "fixed", p, at: m.points[p]! }); }
        if (kind === "circle" && part in m.scalars) { owner[`~hold${hold}`] = rel.id; m.cons.push({ id: `~hold${hold++}`, type: "radius", r: part, value: m.scalars[part]! }); }
      }
    }
    // the parts after the first are the references: held softly where they are, so the first part (the one selected last) moves
    for (const refPart of rel.parts.slice(1)) {
      const kind = get(refPart)?.kind;
      const refLine = kind === "line" ? m.get(refPart) : null;
      const arcCentre = refLine?.kind === "line" && refLine.center ? m.cornerId(refLine.center) : null; // (an arc held softly holds its centre too)
      const pts = kind === "corner" ? [m.cornerId(refPart)] : kind === "line" ? [...(m.lineIds(refPart) ?? []), ...(arcCentre ? [arcCentre] : [])] : kind === "circle" ? [m.roundCentre(refPart)] : [];
      for (const p of pts) if (p && m.variable.has(p as Ref)) m.cons.push({ id: `~soft${soft++}`, type: "fixed", p, at: m.points[p]!, w: REFERENCE_WEIGHT });
    }
  }
  m.ctx.sketch = undefined;
  if (only) {
    // one sketch counted by itself: every corner and circle of it is in the count, also those no relation names; a circle of another sketch that a relation of this one names keeps its size
    for (const r of only.parts) { const p = get(r); if (p?.kind === "corner") m.cornerId(r); else if (p?.kind === "circle") m.radiusId(r); }
    for (const [id, radius] of Object.entries(m.scalars)) if (!only.is(id as Ref) && get(id as Ref)?.kind === "circle") m.cons.push({ id: `~other:r:${id}`, type: "radius", r: id, value: radius });
  }
  // a circle keeps its size unless a relation says otherwise (a weak hold: any relation that sets or ties a radius wins)
  for (const [id, radius] of Object.entries(m.scalars)) m.cons.push({ id: `~size:${id}`, type: "radius", r: id, value: radius, w: 0.3 });
  return { f: m.frame, result: solve({ points: m.points, scalars: m.scalars }, m.cons), variable: m.variable, owner, frozen: m.frozen };
}

/**
 * The relations that tie what a step was built from to a part of a body that was there before that step (a pocket's sketch dimensioned from the block's edges, then cut): references (`dec_normal_cad_sketches` stage 4,
 * `in_1963`: the sketch follows the body, the body is never held by it), so they do not hold the built parts where they are, or the sketch's own numbers could not be changed once the cut was made
 * (`in_2689`, `precise-sketch-dims-locked-after-cut`, `gaps-03`). Told from the edge itself, by its lasting name (`dec_stable_reference_mechanism`: a face is named by the step that first made it, an edge by its two faces,
 * a corner here by the edges that end at it): every step in the name comes before the sketch's first step, whenever the relation was written (a dimension added in Edit sketch after the cut is released like one added
 * before it). Where the name does not say (a curved edge with no name), by the description kept with the relation (`EdgeAnchor.after`: the last step there was when it was written).
 * An edge of the body the sketch itself made, a free drawing and the world still hold (`in_205`).
 */
/** The latest step that made a face a lasting name speaks of (`<op id>:<role>`, an edge `<face>|<face>`; the op of a step is `x_<step id>`): its place in the steps, or null when a part of the name is of no step known. */
function madeAt(scene: Scene, name: string): number | null {
  let last = -1;
  for (const face of name.split("|")) {
    const op = face.slice(0, Math.max(0, face.indexOf(":")));
    let at = -1;
    scene.steps.forEach((st, i) => { if (op === `x_${st.id}` || op.startsWith(`x_${st.id}_in`)) at = i; });
    if (at < 0) return null;
    last = Math.max(last, at);
  }
  return last;
}
function bodyReferences(scene: Scene, used: ReadonlySet<Ref>): string[] {
  if (!scene.relations.some((r) => r.anchors)) return [];
  let first: Map<string, number> | null = null; // (the first step made from each sketch)
  const firstUse = (k: string): number | undefined => {
    if (!first) { first = new Map(); for (const [i, st] of scene.steps.entries()) for (const id of sketchesOfStep(scene, st)) if (!first.has(id)) first.set(id, i); }
    return first.get(k);
  };
  let ends: Map<Ref, (string | undefined)[]> | null = null; // (for each corner of a body, the lasting names of the edges that end at it; undefined for an edge with none)
  const endingAt = (c: Ref): (string | undefined)[] => {
    if (!ends) { ends = new Map(); for (const p of Object.values(scene.parts)) if (p.kind === "line" && p.origin === "body") for (const e of [p.a, p.b]) ends.set(e, [...(ends.get(e) ?? []), p.stable]); }
    return ends.get(c) ?? [];
  };
  const out: string[] = [];
  for (const rel of scene.relations) {
    if (!rel.anchors) continue;
    const mine = rel.parts.filter((q) => used.has(q)), rest = rel.parts.filter((q) => !used.has(q));
    if (!mine.length || !rest.length) continue;
    let from = Infinity;
    for (const q of mine) { const k = sketchIdOf(scene, q); const i = k === undefined ? undefined : firstUse(k); from = i === undefined ? -1 : Math.min(from, i); if (from < 0) break; }
    if (from < 0 || from === Infinity) continue;
    const before = (q: Ref): boolean => {
      const a = rel.anchors![q];
      if (!a) return false;
      // (when the edge came to be, not when the relation was written: the block's old edge dimensioned from in Edit sketch after the cut is as much a reference as one dimensioned before it)
      const p = scene.parts[q];
      const names: (string | undefined)[] = p?.origin === "body" && p.kind === "corner" ? endingAt(q) : [(p?.origin === "body" && (p.kind === "line" || p.kind === "plane") ? p.stable : undefined) ?? a.name];
      const made = names.length ? names.map((n) => (n ? madeAt(scene, n) : null)) : [null];
      if (made.every((i): i is number => i !== null)) return Math.max(...made) < from;
      if (a.after === undefined) return false;
      const at = a.after === "" ? -1 : scene.steps.findIndex((st) => st.id === a.after);
      return (a.after === "" || at >= 0) && at < from;
    };
    if (rest.every(before)) out.push(rel.id);
  }
  return out;
}

/**
 * The relations that tie what a step was built from to a line of a reference projection (`dec_feature_project_edges`, `in_2703` "reference lines"): references too. The line is the body's outline, or a face or
 * an edge of it, laid on the sketch's plane, and it goes where the body goes; a sketch dimensioned from it follows it, as it follows an edge of the body it is dimensioned from (`bodyReferences`), and is not held
 * where it is, or the hold and the dimension would be at odds every time the body moved the line.
 * Not released: a projection of a face or an edge that a step made from this very sketch made (told by the lasting name, as above): the sketch would be following what it makes itself. The outline of a body
 * has no such name to tell by, and is always a reference.
 */
function projectionReferences(scene: Scene, used: ReadonlySet<Ref>): string[] {
  if (!projectionsOf(scene).length) return [];
  let first: Map<string, number> | null = null; // (the first step made from each sketch)
  const firstUse = (k: string): number | undefined => {
    if (!first) { first = new Map(); for (const [i, st] of scene.steps.entries()) for (const id of sketchesOfStep(scene, st)) if (!first.has(id)) first.set(id, i); }
    return first.get(k);
  };
  const out: string[] = [];
  for (const rel of scene.relations) {
    const mine = rel.parts.filter((q) => used.has(q)), rest = rel.parts.filter((q) => !used.has(q));
    if (!mine.length || !rest.length) continue;
    const of = rest.map((q) => projectionOfPart(scene, q));
    if (of.some((r) => !r)) continue;
    let from = Infinity; // (the first step made from the sketches of the built parts; where it cannot be told, nothing is known to be the sketch's own making)
    for (const q of mine) { const k = sketchIdOf(scene, q); const i = k === undefined ? undefined : firstUse(k); if (i !== undefined) from = Math.min(from, i); }
    const own = of.some((r) => [...(r!.faces ?? []), ...(r!.edges ?? [])].some((x) => { const at = x.name ? madeAt(scene, x.name) : null; return at !== null && at >= from; }));
    if (!own) out.push(rel.id);
  }
  return out;
}

const freedomMemo = new WeakMap<Scene, Map<string, { status: "ok" | "conflict"; dof: number | null } | null>>();
/**
 * How free one sketch is by itself (`in_2689`, `sw-free-count-includes-other-sketch`): the plane's own report counts every sketch drawn on that plane together, so a fully dimensioned sketch on a face said "2 ways left to move"
 * for the free rectangle of another sketch on the same face. Here only the relations that name something of this sketch are solved, what is drawn in other sketches stands still, the points and circles of the sketch
 * that no relation names are counted, and nothing is held for the steps made from it (a hold is not a constraint of the sketch). Null when the sketch has no plane. Worked out once for a scene.
 */
export function sketchFreedom(scene: Scene, sketch: string): { status: "ok" | "conflict"; dof: number | null } | null {
  let memo = freedomMemo.get(scene);
  if (!memo) { memo = new Map(); freedomMemo.set(scene, memo); }
  if (memo.has(sketch)) return memo.get(sketch)!;
  const get = lookup(scene);
  const mine = Object.values(scene.parts).filter((p) => p.origin === "drawn" && p.sketch === sketch && (p.kind === "corner" || p.kind === "circle" || p.kind === "line") && !p.derived);
  const planeRef = mine.find((p) => "plane" in p && p.plane)?.plane as Ref | undefined;
  const plane = planeRef ? get(planeRef) : undefined;
  let out: { status: "ok" | "conflict"; dof: number | null } | null = null;
  if (plane?.kind === "plane") {
    const is = (r: Ref): boolean => { const p = scene.parts[r]; return !!p && p.origin === "drawn" && p.sketch === sketch; };
    const firstSketch = (rel: Relation): string | undefined => (scene.parts[rel.parts[0]!] as { sketch?: string } | undefined)?.sketch;
    // (`in_2816`: a relation made from another sketch is that sketch's, not a constraint of this one)
    const rels = scene.relations.filter((rel) => rel.parts.some(is) && planeOfParts(get, rel.parts)?.ref === plane.ref && (firstSketch(rel) === undefined || firstSketch(rel) === sketch));
    const { result } = solvePlane(get, plane, rels, new Set(), NO_RELEASE, { is, parts: mine.filter((p) => p.kind !== "line").map((p) => p.ref) });
    out = { status: result.status, dof: result.status === "ok" ? result.dof : null };
  }
  memo.set(sketch, out);
  return out;
}

/** Solve every relation in the scene, plane by plane. A conflict leaves that plane unchanged and names the relations involved. */
/** `release`: relations that do not hold the parts a step was built from where they are (their body edge was reshaped: the parts follow it). */
export function solveScene(scene: Scene, released: ReadonlySet<string> = NO_RELEASE, pass = 0): SolveOutcome {
  const get = lookup(scene);
  const byPlane = new Map<Ref, Relation[]>();
  const unplaced: string[] = [];
  for (const rel of scene.relations) {
    const pl = planeOfParts(get, rel.parts);
    if (!pl) unplaced.push(rel.id);
    else byPlane.set(pl.ref, [...(byPlane.get(pl.ref) ?? []), rel]);
  }
  const reports: PlaneReport[] = [];
  const moves: Command[] = [];
  const used = usedBySteps(scene);
  const refs = [...bodyReferences(scene, used), ...projectionReferences(scene, used)];
  const release: ReadonlySet<string> = refs.length ? new Set([...released, ...refs]) : released;
  let cur = scene;
  let followed = false; // (`in_2816`: a figure that was read as a fixed reference moved in this pass: what was made from it follows in the next)
  for (const [planeRef, rels] of byPlane) {
    const plane = get(planeRef) as Plane;
    const { f, result, variable, owner, frozen } = solvePlane(get, plane, rels, used, release);
    // (what held the sketch is named by the relations that made it: a hold on a built part, or a constraint to an edge of a body, which the solver knows as `~anchor:` + the edge)
    const named = (i: string): string[] => {
      if (!i.startsWith("~")) return [i];
      if (owner[i]) return [owner[i]!];
      const edge = i.startsWith("~anchor:") ? i.slice(8).replace(/^(~c:|r:)/, "") : null;
      return edge ? rels.filter((r) => r.parts.includes(edge as Ref)).map((r) => r.id) : [];
    };
    const clean = (ids: string[]) => [...new Set(ids.flatMap(named))];
    // a side that the constraints would shrink to nothing (a side held level and upright at once, or two sides held parallel and square: "solved" by a side of no length) is a conflict, not an answer: the
    // sketch stays as it is and the relations that meet at that side are named (`in_254`: it left a rectangle whose extrusion the kernel reported as "this object has been deleted")
    const collapsed = result.status === "ok" ? Object.values(scene.parts).filter((l): l is Extract<typeof l, { kind: "line" }> => {
      if (l.kind !== "line" || l.origin !== "drawn" || l.derived || l.center || l.bulge || l.spline || l.exact || l.plane !== planeRef) return false;
      const [a, b, a0, b0] = [result.points[l.a], result.points[l.b], pointOf(get, l.a), pointOf(get, l.b)];
      if (!a || !b || !a0 || !b0) return false;
      const [p0, q0] = [f.to2d(a0), f.to2d(b0)];
      return Math.hypot(p0[0] - q0[0], p0[1] - q0[1]) > 1e-6 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
    }) : [];
    if (collapsed.length) {
      const involved = rels.filter((r) => collapsed.some((l) => r.parts.includes(l.ref) || r.parts.includes(l.a) || r.parts.includes(l.b))).map((r) => r.id);
      reports.push({ plane: planeRef, status: "conflict", dof: null, conflicts: involved, redundant: [] });
      continue;
    }
    let conflicts = clean(result.conflicts);
    // a conflict the solver gave no names for (it did not settle): the relations whose removal lets it settle are named, else every relation that holds, so a refusal always says what would be broken (`in_1045`)
    if (result.status === "conflict" && !conflicts.length) {
      const live = rels.filter((r) => r.locked !== false);
      const fixers = live.filter((r) => solvePlane(get, plane, rels.filter((x) => x !== r), used, release).result.status !== "conflict").map((r) => r.id);
      const holds = [...new Set(Object.values(owner))]; // (the constraints that tie what built a body to what did not: the first to blame when the body is moved)
      conflicts = fixers.length ? fixers : holds.length ? holds : live.map((r) => r.id);
    }
    reports.push({ plane: planeRef, status: result.status, dof: result.dof, conflicts, redundant: clean(result.redundant) });
    if (result.status !== "ok") continue;
    for (const ref of variable) {
      const old = pointOf(get, ref)!;
      const to = f.to3d(result.points[ref]!, old);
      if (Math.hypot(to[0] - old[0], to[1] - old[1], to[2] - old[2]) < 1e-9) continue;
      const cmd: Command = { type: "movePart", ref, to };
      const r = apply(cur, cmd);
      if (r.ok) {
        cur = r.value;
        moves.push(cmd);
        if (frozen.has(ref)) followed = true;
      }
    }
    // a circle's radius follows an equalRadius relation
    for (const [id, radius] of Object.entries(result.scalars)) {
      const c = cur.parts[id];
      if (c && c.kind === "circle" && Math.abs(c.radius - radius) > 1e-9) cur = { ...cur, parts: { ...cur.parts, [id]: { ...c, radius } } };
    }
  }
  if (followed && pass < 3) {
    const next = solveScene(cur, released, pass + 1);
    return { scene: next.scene, moves: [...moves, ...next.moves], planes: next.planes, unplaced };
  }
  return { scene: cur, moves, planes: reports, unplaced };
}
