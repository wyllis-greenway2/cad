// A projection onto a sketch plane that follows the body (`dec_feature_project_edges`, `in_2703`, `in_2704`): the reference kind of the Project tool. The scene holds a record (the plane, what is projected, by the
// names that last through the steps, and the curves the kernel last answered with), and its lines are made from the record each time the scene is derived, as the copies of a repeat are. The compiler asks the kernel
// what the record sees of the body as it is now and writes the answer into the record (`withProjected`), so the lines follow a change upstream. The lines are the projection's, not drawn: they cannot be moved, they
// are construction geometry (they close no profile and are not exported, `dec_feature_construction_geometry`) and they are marked `reference`, which the view draws in its own way.
// The other two kinds, construction and real, are ordinary drawn lines made once (`projectdraw.ts`): no record, nothing follows.
// Pure: scenes in, scenes out.
import type { Ref } from "../shared/ref.ts";
import { drawnRef } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, dot, cross } from "../math/vec.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Scene } from "./scene.ts";
import type { Part, ExactCurve } from "./part.ts";
import { normalOfPlane, circumcentre, splineStored } from "./part.ts";
import { exactStored } from "./exactside.ts";

/** A curve of a projection, lying on the plane, in the world's numbers: a straight piece; an arc of a circle through `m`; a whole circle; an exact curve (an ellipse or a B-spline, `m` a point of it between its ends); or, for a kind a drawing cannot hold, points it goes through (an approximation). */
export type ProjectedCurve = { kind: "line"; a: Vec3; b: Vec3 } | { kind: "arc"; a: Vec3; m: Vec3; b: Vec3 } | { kind: "circle"; centre: Vec3; radius: number } | { kind: "exact"; a: Vec3; m: Vec3; b: Vec3; curve: ExactCurve } | { kind: "points"; pts: Vec3[] };
/** A face to project: the name that lasts through the steps where it has one, and where it was when it was picked (a point of it and, for a flat face, its normal). */
export interface ProjectedFace { name?: string; point: Vec3; n?: Vec3 }
/** An edge to project, likewise: its two ends and a point halfway along it. */
export interface ProjectedEdge { name?: string; a: Vec3; b: Vec3; mid: Vec3 }
/** What is projected: the outline of a body (by the name it keeps through the history; none: the only body there is), or faces and edges. */
export interface ProjectionSource { body?: string; whole?: true; faces?: ProjectedFace[]; edges?: ProjectedEdge[] }
/** One question to the kernel (`KernelGraph.projections`): the plane's frame and the source. */
export interface ProjectionRequest extends ProjectionSource { id: string; at: Vec3; u: Vec3; v: Vec3 }
/** The kernel's answer: the curves, how many are approximations, how many of the faces and edges asked for were not found, or why there is nothing (plain words). */
export interface ProjectionAnswer { id: string; curves: ProjectedCurve[]; approx: number; lost?: number; error?: string }
/**
 * A reference projection as the scene keeps it. `curves` is the kernel's last answer (empty until the first); `lost` says, in plain words, why the last question had no answer (what it was projected from is gone):
 * the lines then stay where they last were, and the record says so.
 */
export interface ProjectionRecord extends ProjectionSource { id: string; plane: Ref; sketch?: string; curves: ProjectedCurve[]; approx?: number; lost?: string }

export const projectionsOf = (s: Scene): readonly ProjectionRecord[] => s.projections ?? [];
/** Whether this part is made by the projection `id`. */
const isMade = (id: string, ref: Ref): boolean => ref.startsWith(`d/${id}.k`);
/** The projection a part is a line (or a corner) of, if it is one. */
export function projectionOfPart(s: Scene, ref: Ref): ProjectionRecord | undefined {
  return projectionsOf(s).find((r) => isMade(r.id, ref));
}
/** Every part a projection made. */
export const partsOfProjection = (s: Scene, id: string): Ref[] => (Object.keys(s.parts) as Ref[]).filter((r) => isMade(id, r));
/** A drawn line, arc or circle that is a reference projection's: it follows the body and is not the drawing's own. */
export const isReference = (p: Part | undefined): boolean => !!p && (p.kind === "line" || p.kind === "circle") && !!p.reference;

/** A curve brought onto the plane through `at` with the normal `n`, along that normal: the curves are kept as the kernel answered, on the plane as it was asked, and a sketch on a face is shown where its face is now. */
function dropped(c: ProjectedCurve, at: Vec3, n: Vec3): ProjectedCurve {
  const d = (p: Vec3): Vec3 => { const k = dot(sub(p, at), n); return Math.abs(k) < 1e-12 ? p : [p[0] - n[0] * k, p[1] - n[1] * k, p[2] - n[2] * k]; };
  if (c.kind === "line") return { ...c, a: d(c.a), b: d(c.b) };
  if (c.kind === "arc") return { ...c, a: d(c.a), m: d(c.m), b: d(c.b) };
  if (c.kind === "circle") return { ...c, centre: d(c.centre) };
  if (c.kind === "points") return { ...c, pts: c.pts.map(d) };
  return { ...c, a: d(c.a), m: d(c.m), b: d(c.b), curve: c.curve.kind === "spline" ? { ...c.curve, poles: c.curve.poles.map(d) } : { ...c.curve, centre: d(c.curve.centre) } };
}

/**
 * The parts of these curves on a plane (through `frame.at`, with the unit normal `frame.n`), named `<stem><k>` for curve `k` (its ends `a` and `b`, a centre `c`), with what every one of them shares in `base`.
 * A curve the plane cannot hold is left out.
 */
export function curveParts(curves0: readonly ProjectedCurve[], stem: string, frame: { at: Vec3; n: Vec3 }, base: { plane: Ref; sketch?: string }, marks: { movable: boolean; construction?: true; reference?: true }): Part[] {
  const out: Part[] = [];
  const normal = frame.n;
  const curves = curves0.map((c) => dropped(c, frame.at, frame.n));
  const common = { origin: "drawn" as const, plane: base.plane, movable: marks.movable, ...(base.sketch ? { sketch: base.sketch } : {}) };
  const flags = { ...(marks.construction ? { construction: true as const } : {}), ...(marks.reference ? { reference: true as const } : {}) };
  curves.forEach((c, k) => {
    const name = (tail: string): Ref => drawnRef(`${stem}${k}${tail}`);
    const corner = (tail: string, at: Vec3): Part => ({ ...common, ref: name(tail), kind: "corner", at });
    if (c.kind === "circle") { out.push(corner("c", c.centre), { ...common, ...flags, ref: name(""), kind: "circle", center: name("c"), radius: c.radius }); return; }
    const [a, b] = c.kind === "points" ? [c.pts[0]!, c.pts[c.pts.length - 1]!] : [c.a, c.b];
    const line = { ...common, ...flags, ref: name(""), kind: "line" as const, a: name("a"), b: name("b") };
    if (c.kind === "line") { out.push(corner("a", a), corner("b", b), line); return; }
    if (c.kind === "arc") {
      const centre = circumcentre(c.a, c.m, c.b);
      if (!centre) { out.push(corner("a", a), corner("b", b), line); return; } // (so nearly straight that it has no centre: the chord)
      out.push(corner("a", a), corner("b", b), corner("c", centre), { ...line, center: name("c"), ccw: dot(cross(sub(c.a, centre), sub(c.m, centre)), normal) > 0 });
      return;
    }
    if (c.kind === "exact") {
      const exact = exactStored(c.curve, c.a, c.b, normal);
      if (exact) out.push(corner("a", a), corner("b", b), { ...line, exact });
      return;
    }
    const spline = splineStored(c.pts, normal);
    if (spline) out.push(corner("a", a), corner("b", b), { ...line, spline });
  });
  return out;
}

/** The scene with the lines of its reference projections made again from their records (the old ones taken out first). */
export function withProjections(s: Scene): Scene {
  const recs = projectionsOf(s);
  if (!recs.length) return s;
  const parts: Record<string, Part> = {};
  for (const p of Object.values(s.parts)) if (!recs.some((r) => isMade(r.id, p.ref))) parts[p.ref] = p;
  for (const r of recs) {
    const plane = s.parts[r.plane];
    if (plane?.kind !== "plane") continue;
    for (const p of curveParts(r.curves, `${r.id}.k`, { at: plane.at, n: normalOfPlane(plane) }, { plane: r.plane, ...(r.sketch ? { sketch: r.sketch } : {}) }, { movable: false, construction: true, reference: true })) parts[p.ref] = p;
  }
  return { ...s, parts };
}

/** What the kernel is asked for the scene's projections: one request each, on the plane as it is now. */
export function projectionRequests(s: Scene): ProjectionRequest[] {
  return projectionsOf(s).flatMap((r): ProjectionRequest[] => {
    const plane = s.parts[r.plane];
    if (plane?.kind !== "plane") return [];
    return [{ id: r.id, at: plane.at, u: plane.u, v: plane.v, ...sourceOf(r) }];
  });
}
/** A record's own source, copied. */
const sourceOf = (r: ProjectionSource): ProjectionSource => ({ ...(r.body !== undefined ? { body: r.body } : {}), ...(r.whole ? { whole: true as const } : {}), ...(r.faces?.length ? { faces: r.faces.map((f) => ({ ...f })) } : {}), ...(r.edges?.length ? { edges: r.edges.map((e) => ({ ...e })) } : {}) });

const sameCurves = (a: readonly ProjectedCurve[], b: readonly ProjectedCurve[]): boolean => a.length === b.length && JSON.stringify(a) === JSON.stringify(b);
/**
 * The scene with the kernel's answers written into its projections' records: the curves as the body is now. An answer with nothing (what it was projected from is gone) leaves the curves as they last were and
 * writes the reason in `lost`; an answer with curves clears it. A record with no answer is left alone. The same scene comes back when nothing changed.
 */
export function withProjected(s: Scene, answers: readonly ProjectionAnswer[] | undefined): Scene {
  const recs = projectionsOf(s);
  if (!recs.length || !answers?.length) return s;
  let changed = false;
  const next = recs.map((r): ProjectionRecord => {
    const a = answers.find((x) => x.id === r.id);
    if (!a) return r;
    if (a.error || !a.curves.length) {
      const why = a.error ?? "nothing of it shows on this plane";
      if (r.lost === why) return r;
      changed = true;
      return { ...r, lost: why };
    }
    const lost = a.lost ? `${a.lost} of the faces and edges it was projected from ${a.lost === 1 ? "is" : "are"} not there any more` : undefined;
    if (sameCurves(r.curves, a.curves) && r.lost === lost && (r.approx ?? 0) === a.approx) return r;
    changed = true;
    const { lost: _was, approx: _n, ...rest } = r;
    return { ...rest, curves: a.curves, ...(a.approx ? { approx: a.approx } : {}), ...(lost ? { lost } : {}) };
  });
  return changed ? { ...s, projections: next } : s;
}

/** A new reference projection. Its lines appear when the kernel has answered (`withProjected`); a record that comes with curves (a file, a preview that knows them) has them at once. */
export function addProjection(s: Scene, rec: ProjectionRecord): Result<Scene> {
  if (projectionsOf(s).some((r) => r.id === rec.id)) return err(`projection ${rec.id} already exists`);
  if (s.parts[rec.plane]?.kind !== "plane") return err("the plane to project onto does not exist");
  if (rec.body === undefined && !rec.whole && !rec.faces?.length && !rec.edges?.length) return err("there is nothing to project: pick a body, a face or an edge");
  return ok({ ...s, projections: [...projectionsOf(s), { ...rec, ...sourceOf(rec), curves: [...rec.curves] }] });
}
/**
 * A reference projection taken away, with its lines. Refused, in plain words, while something is made from them (a constraint or a dimension to one of its lines or corners, a line drawn from one of its corners):
 * that is deleted first, as for a copy of a repeat.
 */
export function deleteProjection(s: Scene, id: string): Result<Scene> {
  if (!projectionsOf(s).some((r) => r.id === id)) return err(`projection ${id} does not exist`);
  const gone = new Set(partsOfProjection(s, id));
  if (s.relations.some((r) => r.parts.some((q) => gone.has(q)))) return err("a constraint or a dimension is to this projection: delete that first");
  if (Object.values(s.parts).some((p) => !gone.has(p.ref) && ((p.kind === "line" && !p.derived && (gone.has(p.a) || gone.has(p.b) || (!!p.center && gone.has(p.center)))) || (p.kind === "circle" && gone.has(p.center))))) return err("a line of the drawing starts from a corner of this projection: delete that first");
  const parts: Record<string, Part> = {};
  for (const p of Object.values(s.parts)) if (!gone.has(p.ref)) parts[p.ref] = p;
  const rest = projectionsOf(s).filter((r) => r.id !== id);
  const { projections: _all, ...bare } = s;
  return ok({ ...bare, parts, ...(rest.length ? { projections: rest } : {}) });
}
/**
 * The scene without these projections, whatever is made from them (a sketch deleted whole takes its projections with it): their lines go, and the constraints to them. A corner of one that a line of the
 * drawing still starts from stays, as an ordinary corner of the drawing.
 */
export function withoutProjections(s: Scene, ids: ReadonlySet<string>): Scene {
  const recs = projectionsOf(s);
  if (!recs.some((r) => ids.has(r.id))) return s;
  const made = new Set((Object.keys(s.parts) as Ref[]).filter((r) => [...ids].some((id) => isMade(id, r))));
  const held = new Set<Ref>();
  for (const p of Object.values(s.parts)) {
    if (made.has(p.ref)) continue;
    if (p.kind === "line" && !p.derived) for (const q of [p.a, p.b, ...(p.center ? [p.center] : [])]) if (made.has(q)) held.add(q);
    if (p.kind === "circle" && made.has(p.center)) held.add(p.center);
  }
  const parts: Record<string, Part> = {};
  for (const p of Object.values(s.parts)) {
    if (!made.has(p.ref)) parts[p.ref] = p;
    else if (held.has(p.ref)) parts[p.ref] = { ...p, movable: true };
  }
  const rest = recs.filter((r) => !ids.has(r.id));
  const { projections: _all, ...bare } = s;
  return { ...bare, parts, relations: s.relations.filter((r) => r.parts.every((q) => q in parts)), ...(rest.length ? { projections: rest } : {}) };
}
/** After a plane is gone: the projections onto it go with it. */
export function projectionsWithout(s: Scene): Scene {
  const recs = projectionsOf(s);
  if (recs.every((r) => s.parts[r.plane]?.kind === "plane")) return s;
  const rest = recs.filter((r) => s.parts[r.plane]?.kind === "plane");
  const dead = recs.filter((r) => !rest.includes(r));
  const parts: Record<string, Part> = {};
  for (const p of Object.values(s.parts)) if (!dead.some((r) => isMade(r.id, p.ref))) parts[p.ref] = p;
  const { projections: _all, ...bare } = s;
  return { ...bare, parts, ...(rest.length ? { projections: rest } : {}) };
}
