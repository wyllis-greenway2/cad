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
export interface ProjectedFace { name?: string; point: Vec3; n?: Vec3; /** what had divided it when it was picked (`dec_split_face_both_pieces`); absent in a file made before */ cuts?: string[]; /** the face's outline when it was picked (`compiler/kernel/faceoutline.mjs`) */ outline?: string; /** what bounded it then, where it was one piece of a divided face (`sidesSaid`) */ side?: string }
/** An edge to project, likewise: its two ends and a point halfway along it. */
export interface ProjectedEdge { name?: string; a: Vec3; b: Vec3; mid: Vec3; /** as a face's */ cuts?: string[]; /** where the pieces of its faces cannot be told by name, what lies within its own stretch is taken (absent in a file made before: it is then lost) */ stretch?: true; /** how many pieces the line of a ranked name was in when it was picked */ ranked?: number; /** what bounded the pieces of the faces beside it (`edgeSidesSaid`) */ beside?: string }
/** What is projected: the outline of a body (by the name it keeps through the history; none: the only body there is), or faces and edges. */
export interface ProjectionSource { body?: string; whole?: true; faces?: ProjectedFace[]; edges?: ProjectedEdge[] }
/** One question to the kernel (`KernelGraph.projections`): the plane's frame and the source. */
export interface ProjectionRequest extends ProjectionSource { id: string; at: Vec3; u: Vec3; v: Vec3 }
/** The kernel's answer: the curves, how many are approximations, how many of the faces and edges asked for were not found, or why there is nothing (plain words). */
export interface ProjectionAnswer { id: string; curves: ProjectedCurve[]; approx: number; lost?: number; error?: string; /** faces and edges taken without the name being able to say which (a divided face): their names */ guessed?: string }
/**
 * A reference projection as the scene keeps it. `curves` is the kernel's last answer (empty until the first); `lost` says, in plain words, why the last question had no answer (what it was projected from is gone):
 * the lines then stay where they last were, and the record says so.
 */
/**
 * `names`: the name of each curve, a number that it keeps for as long as the body shows it (`carried`), so that a constraint, a dimension or a drawn line made from one of its lines stays with that line when a change of
 * the body adds or takes away others; left out while the names are the curves' places (0, 1, 2 ...), as in a record written before there were names. `gone`: the names of the curves the body does not show any more
 * that are kept all the same, where they last were, because something is made from them; nothing made from a line of a projection is taken away without being asked for.
 */
export interface ProjectionRecord extends ProjectionSource { id: string; plane: Ref; sketch?: string; curves: ProjectedCurve[]; names?: number[]; gone?: number[]; approx?: number; lost?: string; /** the names of curves in use that were told only by likeness, with no clear winner or far from where they were (`in_3487`) */ unsure?: number[]; /** the last answer's `guessed`, and the one the person said to keep */ guess?: string; agreed?: string }

export const projectionsOf = (s: Scene): readonly ProjectionRecord[] => s.projections ?? [];
/** Whether this part is made by the projection `id`. */
const isMade = (id: string, ref: Ref): boolean => ref.startsWith(`d/${id}.k`);
/** The names of a record's curves, one for each (their places, in a record that has none written). */
export const curveNames = (r: Pick<ProjectionRecord, "curves" | "names">): number[] => (r.names && r.names.length === r.curves.length ? r.names : r.curves.map((_, i) => i));
/** The name of the curve of projection `id` that a part is of (the line itself, an end or a centre of it), or null. */
function curveNameOf(id: string, ref: Ref): number | null {
  const stem = `d/${id}.k`;
  if (!ref.startsWith(stem)) return null;
  const n = parseInt(ref.slice(stem.length), 10);
  return Number.isFinite(n) ? n : null;
}
/** The names of the curves of projection `id` that something is made from: a constraint or a dimension to the line or to a corner of it, or a line or circle of the drawing that starts from one of its corners. */
export function curvesInUse(s: Scene, id: string): Set<number> {
  const out = new Set<number>();
  const note = (ref: Ref | undefined): void => { const n = ref ? curveNameOf(id, ref) : null; if (n !== null) out.add(n); };
  for (const r of s.relations) r.parts.forEach(note);
  for (const p of Object.values(s.parts)) {
    if (isMade(id, p.ref)) continue;
    if (p.kind === "line" && !p.derived) { note(p.a); note(p.b); note(p.center); }
    else if (p.kind === "circle") note(p.center);
  }
  return out;
}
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
 * The parts of these curves on a plane (through `frame.at`, with the unit normal `frame.n`), named `<stem><k>` for the curve named `k` (`names`; its place where there are none; its ends `a` and `b`, a centre
 * `c`), with what every one of them shares in `base`. A curve the plane cannot hold is left out.
 */
export function curveParts(curves0: readonly ProjectedCurve[], stem: string, frame: { at: Vec3; n: Vec3 }, base: { plane: Ref; sketch?: string }, marks: { movable: boolean; construction?: true; reference?: true }, names?: readonly number[]): Part[] {
  const out: Part[] = [];
  const normal = frame.n;
  const curves = curves0.map((c) => dropped(c, frame.at, frame.n));
  const common = { origin: "drawn" as const, plane: base.plane, movable: marks.movable, ...(base.sketch ? { sketch: base.sketch } : {}) };
  const flags = { ...(marks.construction ? { construction: true as const } : {}), ...(marks.reference ? { reference: true as const } : {}) };
  curves.forEach((c, k) => {
    const name = (tail: string): Ref => drawnRef(`${stem}${names?.[k] ?? k}${tail}`);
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
    for (const p of curveParts(r.curves, `${r.id}.k`, { at: plane.at, n: normalOfPlane(plane) }, { plane: r.plane, ...(r.sketch ? { sketch: r.sketch } : {}) }, { movable: false, construction: true, reference: true }, r.names && r.names.length === r.curves.length ? r.names : undefined)) parts[p.ref] = p;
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
const sameNumbers = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const apart = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/**
 * How unlike two curves are (mm: how far the ends, and the place between them or the centre and radius, have to go from one to the other), and whether the second is the first read the other way round (`flip`).
 * Null for two curves of different kinds, which are never one curve.
 */
function unlike(o: ProjectedCurve, n: ProjectedCurve): { cost: number; flip: boolean } | null {
  if (o.kind === "circle") return n.kind === "circle" ? { cost: apart(o.centre, n.centre) + Math.abs(o.radius - n.radius), flip: false } : null;
  if (o.kind === "exact") return n.kind === "exact" && o.curve.kind === n.curve.kind ? { cost: apart(o.a, n.a) + apart(o.b, n.b) + apart(o.m, n.m), flip: false } : null; // (an exact curve is kept the way round its numbers say)
  if (o.kind === "points") {
    if (n.kind !== "points") return null;
    const [a, b, c, d] = [o.pts[0]!, o.pts[o.pts.length - 1]!, n.pts[0]!, n.pts[n.pts.length - 1]!];
    const [straight, turned] = [apart(a, c) + apart(b, d), apart(a, d) + apart(b, c)];
    return turned < straight - 1e-9 ? { cost: turned, flip: true } : { cost: straight, flip: false };
  }
  if (n.kind !== o.kind) return null;
  const between = o.kind === "arc" && n.kind === "arc" ? apart(o.m, n.m) : 0;
  const [straight, turned] = [apart(o.a, n.a) + apart(o.b, n.b), apart(o.a, n.b) + apart(o.b, n.a)];
  return turned < straight - 1e-9 ? { cost: turned + between, flip: true } : { cost: straight + between, flip: false };
}
/** A curve read the other way round (the same curve: its ends change places). */
const turnedRound = (c: ProjectedCurve): ProjectedCurve => (c.kind === "line" || c.kind === "arc" ? { ...c, a: c.b, b: c.a } : c.kind === "points" ? { ...c, pts: [...c.pts].reverse() } : c);
/** A curve moved by `d` (only what `unlike` looks at is moved). */
const shifted = (c: ProjectedCurve, d: Vec3): ProjectedCurve => {
  const go = (p: Vec3): Vec3 => [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
  if (c.kind === "circle") return { ...c, centre: go(c.centre) };
  if (c.kind === "points") return { ...c, pts: c.pts.map(go) };
  return c.kind === "line" ? { ...c, a: go(c.a), b: go(c.b) } : { ...c, a: go(c.a), b: go(c.b), m: go(c.m) };
};
const middleOf = (c: ProjectedCurve): Vec3 => (c.kind === "circle" ? c.centre : c.kind === "points" ? c.pts.reduce((m, p) => [m[0] + p[0] / c.pts.length, m[1] + p[1] / c.pts.length, m[2] + p[2] / c.pts.length] as Vec3, [0, 0, 0] as Vec3) : [(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2, (c.a[2] + c.b[2]) / 2]);
const MOST_SHIFTED = 2500; // (more pairs than this are not tried for a move in common: every such move is tried against every pair)
/**
 * The pairs of the one move that takes the most of the old curves exactly onto new ones, when it takes two or more: two equal holes moved together by more than half their spacing were each nearest to the other's old
 * place, and swapped names.
 */
function movedTogether(old: readonly ProjectedCurve[], fresh: readonly ProjectedCurve[], restOld: readonly number[], restNew: readonly number[]): { i: number; j: number; flip: boolean }[] {
  let best: { i: number; j: number; flip: boolean }[] = [], far = Infinity;
  if (restOld.length * restNew.length > MOST_SHIFTED) return best;
  for (const i of restOld) for (const j of restNew) {
    if (!unlike(old[i]!, fresh[j]!)) continue;
    const a = middleOf(old[i]!), b = middleOf(fresh[j]!), d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], length = Math.hypot(...d);
    const taken = new Set<number>(), pairs: typeof best = [];
    for (const m of restOld) {
      const moved = shifted(old[m]!, d);
      const n = restNew.find((x) => { if (taken.has(x)) return false; const u = unlike(moved, fresh[x]!); return !!u && u.cost < 1e-3; });
      if (n !== undefined) { taken.add(n); pairs.push({ i: m, j: n, flip: unlike(moved, fresh[n]!)!.flip }); }
    }
    if (pairs.length > best.length || (pairs.length === best.length && length < far)) { best = pairs; far = length; }
  }
  return best.length > 1 ? best : [];
}
const MOST_PAIRS = 1_000_000; // (two answers of more curves than this many pairs are not compared one with another: the curves that are exactly as they were keep their names, the others are new)
/**
 * Which of the curves of a new answer are which of the curves there were (`dec_feature_project_edges`): a curve keeps its name through a change of the body, so what is made from its line stays with that line.
 * The kernel's hidden-line projection does not say which edge of the body a piece of the outline came from, so the curves are told by what they look like: a curve exactly as it was is itself; of the rest,
 * curves that all moved alike go together (`movedTogether`), then the
 * pair of one kind that is least unlike is taken first, then the next, each curve once (as a relation to an edge of the body that a change took away goes to the edge that looks most like it, `in_309`).
 * `to[i]`: the place in `fresh` of old curve `i`, or -1; `curves`: the new curves, each turned the way round its old one was read, so an end keeps its name too.
 */
export function carried(old: readonly ProjectedCurve[], fresh: readonly ProjectedCurve[]): { to: number[]; curves: ProjectedCurve[]; /** places in `old` whose new curve is a guess */ unsure: Set<number> } {
  const unsure = new Set<number>();
  const to = old.map(() => -1);
  const taken = fresh.map(() => false);
  const curves = [...fresh];
  const exact = new Map<string, number[]>();
  fresh.forEach((c, j) => { const k = JSON.stringify(c); exact.set(k, [...(exact.get(k) ?? []), j]); });
  old.forEach((c, i) => { const j = exact.get(JSON.stringify(c))?.shift(); if (j !== undefined) { to[i] = j; taken[j] = true; } });
  const [restOld, restNew] = [old.map((_, i) => i).filter((i) => to[i] === -1), fresh.map((_, j) => j).filter((j) => !taken[j])];
  if (!restOld.length || !restNew.length || restOld.length * restNew.length > MOST_PAIRS) return { to, curves, unsure };
  const pairs: { i: number; j: number; cost: number; flip: boolean }[] = [];
  for (const i of restOld) for (const j of restNew) { const u = unlike(old[i]!, fresh[j]!); if (u) pairs.push({ i, j, ...u }); }
  pairs.sort((p, q) => p.cost - q.cost || p.i - q.i || p.j - q.j);
  const together = movedTogether(old, fresh, restOld, restNew);
  const stayed = to.map((j) => j !== -1); // (the curves that are exactly as they were)
  for (const p of [...together, ...pairs]) {
    if (to[p.i] !== -1 || taken[p.j]) continue;
    if (!together.includes(p as (typeof together)[number])) {
      const o = old[p.i]!, n = fresh[p.j]!, near = o.kind === "circle" ? 1.5 : 1.2; // (holes are alike more often than lines are)
      const rival = pairs.some((q) => (q.i === p.i) !== (q.j === p.j) && q.cost <= (p as (typeof pairs)[number]).cost * near + 1e-6);
      // (far off, of another size and sharing no end: nothing but its kind says it is the one. A curve only moved, or only made longer from one end, is not said)
      if (rival || (apart(middleOf(o), middleOf(n)) > 0.5 * sizeOf(o) && Math.abs(sizeOf(o) - sizeOf(n)) > 1e-3 && !sharesEnd(o, n))) unsure.add(p.i);
    }
    to[p.i] = p.j;
    taken[p.j] = true;
    if (p.flip) curves[p.j] = turnedRound(fresh[p.j]!);
  }
  for (const i of alikeShifted(old, fresh, stayed)) if (to[i] !== -1) unsure.add(i);
  return { to, curves, unsure };
}
const endsOf = (c: ProjectedCurve): Vec3[] => (c.kind === "circle" ? [] : c.kind === "points" ? [c.pts[0]!, c.pts[c.pts.length - 1]!] : [c.a, c.b]);
const sharesEnd = (o: ProjectedCurve, n: ProjectedCurve): boolean => endsOf(o).some((p) => endsOf(n).some((q) => apart(p, q) <= 1e-3));
const MOST_ALIKE = 50;
/**
 * Curves of one kind and size, some where they were and some not, that one move would all have taken onto new ones: equal holes shifted by their spacing read the same as one hole moved past the others, so none
 * of them is sure (`in_3487`).
 */
function alikeShifted(old: readonly ProjectedCurve[], fresh: readonly ProjectedCurve[], stayed: readonly boolean[]): Set<number> {
  const out = new Set<number>();
  const alike = (a: ProjectedCurve, b: ProjectedCurve): boolean => a.kind === b.kind && Math.abs(sizeOf(a) - sizeOf(b)) <= 1e-3;
  old.forEach((c, i) => {
    if (stayed[i] || out.has(i)) return;
    const group = old.flatMap((q, k) => (alike(c, q) ? [k] : []));
    if (group.length < 2 || group.length > MOST_ALIKE || !group.some((k) => stayed[k])) return;
    for (const x of fresh) {
      if (!alike(c, x)) continue;
      const a = middleOf(c), b = middleOf(x), d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      if (Math.hypot(...d) <= 1e-3) continue;
      const taken = new Set<number>();
      const all = group.every((k) => { const moved = shifted(old[k]!, d), n = fresh.findIndex((q, j) => !taken.has(j) && (unlike(moved, q)?.cost ?? 1) < 1e-3); if (n >= 0) taken.add(n); return n >= 0; });
      if (all) { for (const k of group) out.add(k); return; }
    }
  });
  return out;
}
/** About how large a curve is: a circle's width, else how far its ends stand apart. */
const sizeOf = (c: ProjectedCurve): number => (c.kind === "circle" ? 2 * c.radius : c.kind === "points" ? Math.max(...c.pts.map((p) => apart(p, c.pts[0]!))) : Math.max(apart(c.a, c.b), c.kind === "arc" ? apart(c.a, c.m) : 0));
const goneWords = (n: number): string => (n === 1
  ? "1 of its lines is not in what the body shows now: it stays where it was, because a constraint, a dimension or a drawn line is made from it"
  : `${n} of its lines are not in what the body shows now: they stay where they were, because constraints, dimensions or drawn lines are made from them`);
/**
 * The scene with the kernel's answers written into its projections' records: the curves as the body is now. An answer with nothing (what it was projected from is gone) leaves the curves as they last were and
 * writes the reason in `lost`; an answer with curves clears it. A record with no answer is left alone. The same scene comes back when nothing changed.
 * Each curve keeps its name from the answer before (`carried`); a curve that is new takes a number none had. A curve the body does not show any more goes, unless something is made from it (`curvesInUse`): then
 * it stays where it last was, is listed in `gone`, and `lost` says so; when the body shows such a curve again it is that curve again.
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
    const was = curveNames(r);
    const match = carried(r.curves, a.curves);
    const curves: ProjectedCurve[] = [], names: number[] = [], gone: number[] = [];
    let used: Set<number> | null = null;
    const unsure = new Set((r.unsure ?? []).filter((n) => was.includes(n))); // (kept once said: nothing later says the curve is the right one)
    r.curves.forEach((c, i) => {
      const j = match.to[i]!;
      if (j >= 0) {
        curves.push(match.curves[j]!); names.push(was[i]!);
        if (match.unsure.has(i) && (used ??= curvesInUse(s, r.id)).has(was[i]!)) unsure.add(was[i]!);
        // (it was gone from the body, and what comes back under its name is not as it was: another one, made since, would read the same)
        if (r.gone?.includes(was[i]!) && (unlike(c, match.curves[j]!)?.cost ?? 1) > 1e-3) unsure.add(was[i]!);
        return;
      }
      used ??= curvesInUse(s, r.id);
      if (used.has(was[i]!)) { curves.push(c); names.push(was[i]!); gone.push(was[i]!); }
    });
    let fresh = was.reduce((m, n) => Math.max(m, n + 1), 0);
    const kept = new Set(match.to);
    match.curves.forEach((c, j) => { if (!kept.has(j)) { curves.push(c); names.push(fresh++); } });
    const said = [a.lost ? (a.lost === 1 ? "1 of the faces and edges it was projected from is not there any more" : `${a.lost} of the faces and edges it was projected from are not there any more`) : null, gone.length ? goneWords(gone.length) : null].filter((x): x is string => !!x);
    const lost = said.length ? said.join("; ") : undefined;
    if (sameCurves(r.curves, curves) && sameNumbers(was, names) && sameNumbers(r.gone ?? [], gone) && sameNumbers(r.unsure ?? [], [...unsure]) && r.lost === lost && (r.approx ?? 0) === a.approx && r.guess === a.guessed) return r;
    changed = true;
    const { lost: _was, approx: _n, names: _names, gone: _gone, unsure: _unsure, guess: _guess, ...rest } = r;
    return { ...rest, ...(a.guessed ? { guess: a.guessed } : {}), curves, ...(names.every((n, i) => n === i) ? {} : { names }), ...(gone.length ? { gone } : {}), ...(unsure.size ? { unsure: [...unsure] } : {}), ...(a.approx ? { approx: a.approx } : {}), ...(lost ? { lost } : {}) };
  });
  return changed ? { ...s, projections: next } : s;
}

/** A new reference projection. Its lines appear when the kernel has answered (`withProjected`); a record that comes with curves (a file, a preview that knows them) has them at once. */
export function addProjection(s: Scene, rec: ProjectionRecord): Result<Scene> {
  if (projectionsOf(s).some((r) => r.id === rec.id)) return err(`projection ${rec.id} already exists`);
  if (s.parts[rec.plane]?.kind !== "plane") return err("the plane to project onto does not exist");
  if (rec.body === undefined && !rec.whole && !rec.faces?.length && !rec.edges?.length) return err("there is nothing to project: pick a body, a face or an edge");
  return ok({ ...s, projections: [...projectionsOf(s), { ...rec, ...sourceOf(rec), curves: [...rec.curves], ...(rec.names ? { names: [...rec.names] } : {}), ...(rec.gone ? { gone: [...rec.gone] } : {}) }] });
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
