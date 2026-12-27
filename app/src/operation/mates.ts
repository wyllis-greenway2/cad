// Mates between bodies as relations (`in_314`, `in_315`, `dec_body_mates`): what a mate says (two faces, a kind, a gap), found again when the bodies change, and whether it is still true. Pure; the scene in, facts out.
// A mate relation names the two bodies and keeps how the faces stand when it is true: for each, its direction, a point on it and (a round face) its radius. The faces are found again by those, as anchors are.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, dot, normalize, dist } from "../math/vec.ts";
import { sameSide as samePiece } from "../shared/pieceside.mjs";
import type { Scene, Relation, MateName } from "./scene.ts";
import { lookup } from "./scene.ts";
import type { Part } from "./part.ts";
import { normalOfPlane, roundOf } from "./part.ts";
import { laterMotion, applyPoint, applyDir, madeAt } from "./frames.ts";
import type { Shape } from "./tangent.ts";
import { shapeOf, tangentResiduals } from "./tangent.ts";
import type { AlignPart } from "./alignparts.ts";
import { alignPartOf, partsOfBody } from "./alignparts.ts"; // (the two files read each other, but only when called: nothing of the other is used while a file is loaded)

/**
 * flush: face on face with a gap; coaxial: round face on round face; parallel: only turned until the flat faces are parallel; parallelAxes: the same for the axes of round faces (`in_317`);
 * perpendicular and perpendicularAxes: turned until they are at a right angle; angle and angleAxes: turned until they are at the typed angle (degrees, 0 to 180; kept in `gap`) (`in_318`, `in_326`). Up to 90 the angle is between the faces' planes or the axes, as lines; past 90 it is between the directions themselves (a flat face's outward normal, an axis's own direction), so 100 and 80 are different: 100 leans the two away from each other.
 * axisToFace: the axis of a round face is turned to stand at a right angle to a flat face (along its normal), whichever of the two is first (`in_325`).
 * tangent (`in_976`): a round face against a flat one (the axis parallel to the plane, a radius from it) or against another round one (the axes parallel, the sum of the radii apart, or their difference when one is inside the other); `gap` is +1 or -1: which side of the plane, outside or inside.
 * The angle is the one between the faces' planes, or between the axes, as lines: the faces have no "right way round" for these.
 * The six after `tangent` (`dec_body_alignment` stage 4, `in_2662`) are the locks of the table of alignments (`aligntable.ts`) for a corner, a straight edge and a flat face, each taken as a point, a line or a plane
 * (`alignparts.ts`): pointOnPoint (two corners together), pointOnLine (a corner on an edge's line), pointOnPlane (a corner in a face's plane), lineOnLine (two straight edges in one line), lineInPlane (an edge lying
 * in a face's plane), centred (the middle of a flat face over the middle of another, along the other's normal). They have no number.
 */
export type MateMode = "flush" | "coaxial" | "parallel" | "parallelAxes" | "perpendicular" | "perpendicularAxes" | "angle" | "angleAxes" | "axisToFace" | "tangent" | "pointOnPoint" | "pointOnLine" | "pointOnPlane" | "lineOnLine" | "lineInPlane" | "centred";
// (the place in this list is what a saved file keeps: APPEND ONLY)
const MODES: MateMode[] = ["flush", "coaxial", "parallel", "parallelAxes", "perpendicular", "perpendicularAxes", "angle", "angleAxes", "axisToFace", "tangent", "pointOnPoint", "pointOnLine", "pointOnPlane", "lineOnLine", "lineInPlane", "centred"];
type PartKind = AlignPart["kind"];
/** The mates between a corner, a straight edge or a flat face of the first body and one of the other: the kind of each of the two (the first is of the body that moves). */
const PART_KINDS: Partial<Record<MateMode, readonly [PartKind, PartKind]>> = { pointOnPoint: ["point", "point"], pointOnLine: ["point", "line"], pointOnPlane: ["point", "plane"], lineOnLine: ["line", "line"], lineInPlane: ["line", "plane"], centred: ["plane", "plane"] };
/** Is it one of the mates of corners, straight edges and flat faces as points, lines and planes (else one of faces, flat or round)? */
export const isPartMode = (m: MateMode): boolean => m in PART_KINDS;
const modeOf = (n: number | undefined): MateMode => MODES[n ?? 0] ?? "flush";
/** The kind of mate a recorded relation is (its saved number read back). */
export const mateModeOf = (rel: { params?: Record<string, number> }): MateMode => modeOf(rel.params?.mode);
const numberOfMode = (m: MateMode): number => MODES.indexOf(m);
/** Does the mate join flat faces (else round ones)? */
export const isFlatMode = (m: MateMode): boolean => m === "flush" || m === "parallel" || m === "perpendicular" || m === "angle";
/** A mate that only turns the first body (it moves nothing), and the angle it leaves, in degrees. */
export const turnOnly = (m: MateMode): boolean => m !== "flush" && m !== "coaxial" && m !== "tangent" && !isPartMode(m);
export const angleOfMode = (m: MateMode, amount: number): number => (m === "perpendicular" || m === "perpendicularAxes" ? 90 : m === "angle" || m === "angleAxes" ? amount : 0);
const MATE_KIND = "mate";
/** A face of a body as something to mate: a flat face by a point on it and its outward normal; a round face by a point on its axis, the axis and its radius. */
export interface MateFeature { ref: Ref; body: Ref; bodyId: string; point: Vec3; dir: Vec3; radius: number; /** a straight edge (a mate of points, lines and planes): how long it is, by which it is told from the next edge along the same line */ len?: number; /** a ball (its centre is `point`, `dir` means nothing) or a cone (`point` its apex, `dir` its axis into it, `semi` its half angle, radians); a flat or a round face has none (`in_977`) */ shape?: Shape; semi?: number }

/** A world plane (`w/XY`...): the other side of a mate with the world (`in_976`): a face made level or upright is turned against its normal, which stands still. */
export const isWorldPlane = (scene: Scene, ref: Ref): boolean => { const p = scene.parts[ref]; return p?.kind === "plane" && p.origin === "world"; };

/**
 * The name of a body that is the same whether the scene has one body (whose part is `b/body/o`, and whose faces say nothing of the body they are of) or several (`b/<id>/o`): a mate with the world is made in a scene of one body, and must
 * still find it when another body comes (`in_976`).
 */
export const canonBody = (scene: Scene, ref: Ref): Ref => { const p = scene.parts[ref]; return p?.kind === "body" && p.id ? (`b/${p.id}/o` as Ref) : ref; };
/** The part of a body by its name as `canonBody` gives it (or as the scene calls it). */
export const bodyPart = (scene: Scene, ref: Ref): Extract<Part, { kind: "body" }> | undefined => {
  const p = scene.parts[ref];
  if (p?.kind === "body") return p;
  return (Object.values(scene.parts) as Part[]).find((q): q is Extract<Part, { kind: "body" }> => q.kind === "body" && !!q.id && `b/${q.id}/o` === ref);
};
const bodies = (scene: Scene): Extract<Part, { kind: "body" }>[] => (Object.values(scene.parts) as Part[]).filter((q): q is Extract<Part, { kind: "body" }> => q.kind === "body" && !!q.id);
/** The body a face is of: the one it names, or in a scene of one body, that one. */
const ownerOf = (scene: Scene, p: Part): Extract<Part, { kind: "body" }> | undefined => { if (p.kind !== "plane" || p.origin !== "body") return undefined; if (p.of) { const b = scene.parts[p.of]; return b?.kind === "body" ? b : undefined; } const all = bodies(scene); return all.length === 1 ? all[0] : undefined; };

/**
 * A corner, a straight edge or a flat face as what a mate of points, lines and planes keeps of it: a corner by its place; an edge by its middle, its direction and its length; a face by its middle and its outward
 * normal. A part of the world (its origin, an axis, a plane) is the same with no body: only ever the other side. Null for a part of a body that cannot be told, and for the axis of a round face or a rim (they
 * have the coaxial mate).
 */
function featureFrom(scene: Scene, p: AlignPart): MateFeature | null {
  if (p.kind === "line" && p.axis) return null;
  const [dir, len]: [Vec3, number | undefined] = p.kind === "point" ? [[0, 0, 1], undefined] : p.kind === "line" ? [p.dir, p.ends ? dist(p.ends[0], p.ends[1]) : undefined] : [p.normal, undefined];
  if (!p.body) return { ref: p.ref, body: p.ref, bodyId: "", point: p.at, dir, radius: 0 };
  const body = bodyPart(scene, p.body);
  return body?.id ? { ref: p.ref, body: canonBody(scene, body.ref), bodyId: body.id, point: p.at, dir, radius: 0, ...(len !== undefined ? { len } : {}) } : null;
}

/**
 * `side`: which of the mate's two parts is asked for (0: of the body that moves, 1: of the other); only a mate of points, lines and planes, whose two parts may be of two kinds (a corner on a face), reads it.
 * `of`: the body the part is taken as a part of (as a mate or the scene names it), for the same mates: a corner or a straight edge where two bodies meet is one part with one name, which says only one of
 * them (`alignparts.ts` `sharersOf`); without it the part is of the body it names. Not a body (the world's part of a mate with the world): as without.
 */
export function featureOf(scene: Scene, ref: Ref, mode: MateMode, side: 0 | 1 = 0, of?: Ref): MateFeature | null {
  const kinds = PART_KINDS[mode];
  if (kinds) { const part = alignPartOf(scene, ref, of ? bodyPart(scene, of)?.ref : undefined); return part && part.kind === kinds[side] && (side === 1 || !!part.body) ? featureFrom(scene, part) : null; }
  const p = scene.parts[ref];
  if (p?.kind === "plane" && p.origin === "world") return { ref, body: ref, bodyId: "", point: p.at, dir: normalOfPlane(p), radius: 0 };
  if (p?.kind !== "plane" || p.origin !== "body") return null;
  const body = ownerOf(scene, p);
  if (!body?.id) return null;
  if (mode === "tangent" && p.sphere && p.radius) return { ref, body: canonBody(scene, body.ref), bodyId: body.id, point: p.sphere, dir: [0, 0, 1], radius: p.radius, shape: "sphere" }; // (a ball: its centre and radius, `in_977`)
  if (mode === "tangent" && p.cone) return { ref, body: canonBody(scene, body.ref), bodyId: body.id, point: p.cone.apex, dir: normalize(p.cone.axis), radius: 0, shape: "cone", semi: p.cone.semi }; // (a cone: apex, axis, half angle)
  if (mode === "axisToFace" || mode === "tangent") return featureOf(scene, ref, "flush") ?? featureOf(scene, ref, "coaxial"); // (a flat face by its normal, a round one by its axis)
  if (isFlatMode(mode)) return p.curved || p.round || p.rounded ? null : { ref, body: canonBody(scene, body.ref), bodyId: body.id, point: p.at, dir: normalOfPlane(p), radius: 0 };
  const r = roundOf(lookup(scene), ref);
  return r?.normal ? { ref, body: canonBody(scene, body.ref), bodyId: body.id, point: r.center, dir: normalize(r.normal), radius: r.radius } : null;
}

const KEYS = ["x", "y", "z"] as const;
const CODE: Record<string, number> = { sphere: 2, cone: 3 };
const put = (o: Record<string, number>, prefix: string, f: { point: Vec3; dir: Vec3; radius: number; len?: number; shape?: Shape; semi?: number }) => { KEYS.forEach((k, i) => { o[`${prefix}d${k}`] = f.dir[i]!; o[`${prefix}p${k}`] = f.point[i]!; }); o[`${prefix}r`] = f.radius; if (f.len !== undefined) o[`${prefix}l`] = f.len; if (f.shape && CODE[f.shape]) { o[`${prefix}k`] = CODE[f.shape]!; o[`${prefix}s`] = f.semi ?? 0; } };
const get = (p: Record<string, number>, prefix: string): { point: Vec3; dir: Vec3; radius: number; len?: number; shape?: Shape; semi?: number } => ({ dir: KEYS.map((k) => p[`${prefix}d${k}`] ?? 0) as unknown as Vec3, point: KEYS.map((k) => p[`${prefix}p${k}`] ?? 0) as unknown as Vec3, radius: p[`${prefix}r`] ?? 0, ...(p[`${prefix}l`] !== undefined ? { len: p[`${prefix}l`]! } : {}), ...(p[`${prefix}k`] === 2 ? { shape: "sphere" as const } : p[`${prefix}k`] === 3 ? { shape: "cone" as const, semi: p[`${prefix}s`] ?? 0 } : {}) });

/** The relation that records a mate, with the faces as they stand when it is true. */
export function mateRelation(id: string, mode: MateMode, gap: number, mover: MateFeature, other: MateFeature, whenTrue: { mover: { point: Vec3; dir: Vec3 }; other: { point: Vec3; dir: Vec3 } }, counts = true, standing = false, /** how the two are found again: their names and the last step made (absent: by likeness, as a mate made before) */ by?: { faces: [MateName, MateName]; after: string }): Relation {
  // `fix`: the number counts (a parallel mate that was given a distance; for the others it always does, `in_319`)
  // `after`: the last step when the mate was true: the faces are kept as they stood then, and the body's own moves and turns since are followed exactly (`in_343`), not looked for
  const params: Record<string, number> = { mode: numberOfMode(mode), gap, fix: counts ? 1 : 0, stand: standing ? 1 : 0 };
  put(params, "m", { ...whenTrue.mover, radius: mover.radius, ...(mover.len !== undefined ? { len: mover.len } : {}), ...(mover.shape ? { shape: mover.shape } : {}), ...(mover.semi !== undefined ? { semi: mover.semi } : {}) });
  put(params, "o", { ...whenTrue.other, radius: other.radius, ...(other.len !== undefined ? { len: other.len } : {}), ...(other.shape ? { shape: other.shape } : {}), ...(other.semi !== undefined ? { semi: other.semi } : {}) });
  return { id, kind: MATE_KIND, parts: [mover.body, other.body], params, locked: true, ...(by ? { faces: by.faces, after: by.after } : {}) };
}

/**
 * Where a face the mate remembers is now (`in_343`): the faces were kept as they stood when the mate was true, and the body has been moved and turned since only by the steps made after it (`after`; a mate
 * made before kept how many steps there were, `steps`), so they are where those steps put them. The step named is used, not a count: taking away an earlier step must not skip a later move.
 * A mate that kept neither is looked for where it was.
 */
function predicted<W extends { point: Vec3; dir: Vec3; radius: number }>(scene: Scene, body: Ref, want: W, rel: Relation): W {
  const b = bodyPart(scene, body);
  const from = rel.params?.steps;
  if (!b?.id || (rel.after === undefined && from === undefined)) return want;
  let later = scene.steps.slice(from ?? 0);
  if (rel.after !== undefined) {
    const i = scene.steps.findIndex((st) => st.id === rel.after), made = madeAt(rel.after);
    later = rel.after === "" ? [...scene.steps] : i >= 0 ? scene.steps.slice(i + 1) : scene.steps.filter((st) => made !== null && (madeAt(st.id) ?? -1) > made); // (the step named was taken away: those made after it)
  }
  const rigid = laterMotion(later, -1, (id) => id === b.id, true, b.id);
  return { ...want, point: applyPoint(rigid, want.point), dir: applyDir(rigid, want.dir) };
}
const angle = (a: Vec3, b: Vec3) => Math.acos(Math.max(-1, Math.min(1, dot(normalize(a), normalize(b)))));
/** The face of a body that looks most like the one the mate remembers (the same way round, nearest to it), or null if none is near enough. */
function findFace(scene: Scene, body: Ref, mode: MateMode, want: { point: Vec3; dir: Vec3; radius: number; shape?: Shape; semi?: number }): MateFeature | null {
  const found: { f: MateFeature; score: number }[] = [];
  let candidates = 0; // (the faces of the body that face the way the mate remembers)
  let ofKind = 0; // (the faces of the body of the kind the mate joins: round for a coaxial mate, flat for a flush one)
  let only: MateFeature | null = null;
  for (const p of Object.values(scene.parts) as Part[]) {
    if (p.kind !== "plane" || p.origin !== "body") continue;
    const own = ownerOf(scene, p);
    if (!own || canonBody(scene, own.ref) !== body) continue;
    const f = featureOf(scene, p.ref, mode);
    if (!f || (mode === "axisToFace" && (f.radius > 0) !== (want.radius > 0)) || (mode === "tangent" && shapeOf(f) !== shapeOf(want))) continue; // (the kind of face it was: flat or round; a tangent mate's: flat, round, a ball or a cone)
    ofKind++;
    only = f;
    const ball = mode === "tangent" && want.shape === "sphere"; // (a ball has no axis to have turned)
    const turn = ball ? 0 : mode === "flush" ? angle(f.dir, want.dir) : Math.min(angle(f.dir, want.dir), Math.PI - angle(f.dir, want.dir)); // (a flush face has its way round; a round face's axis, and a face that is only parallel, have none)
    const loose = turnOnly(mode); // (a mate that is about a turn: the face may have been turned a good way since, and is still the one)
    if (turn > (loose ? 0.8 : 0.14)) continue; // (more than eight degrees from it, or forty-five for a mate that turns)
    candidates++;
    const d = sub(f.point, want.point);
    const along = dot(d, want.dir);
    const score = ball ? Math.hypot(d[0], d[1], d[2]) : (isFlatMode(mode) || ((mode === "axisToFace" || mode === "tangent") && want.radius === 0) ? Math.abs(along) : Math.hypot(d[0] - want.dir[0] * along, d[1] - want.dir[1] * along, d[2] - want.dir[2] * along) + Math.abs(f.radius - want.radius)) + (loose ? 5 : 30) * turn;
    found.push({ f, score });
  }
  found.sort((x, y) => x.score - y.score); // (a stable order: of equals the first in the scene stays first)
  const best = found[0] ?? null;
  // the face is the one that faces that way, however far the body has been pulled from it: only when several face that way is the nearest taken, and only if it is near (a body pulled off its mate was 'lost' and nothing held it, `in_338`)
  // a body with one face of the kind the mate joins (the one round face of a pin, of a hole) has it, however it has been turned or pulled (`in_339`, `in_342`: a cylinder turned 50 degrees was 'lost' and nothing held it)
  if (!isFlatMode(mode) && mode !== "axisToFace" && mode !== "tangent" && ofKind === 1) return only;
  if (!best || (best.score > 10 && candidates > 1)) return null;
  // (faces in one plane, or walls of one radius on one axis, read the same to the mate and are no rival; any other not half as far again as the best cannot be told from it: `lost`, not guessed, as `findFeature`, `in_3487`)
  const flat = isFlatMode(mode) || ((mode === "axisToFace" || mode === "tangent") && want.radius === 0);
  const alike = (g: MateFeature): boolean => {
    const d = sub(g.point, best.f.point), along = dot(d, best.f.dir);
    if (mode === "tangent" && want.shape === "sphere") return Math.hypot(...d) <= CLEAR && Math.abs(g.radius - best.f.radius) <= CLEAR;
    if (Math.min(angle(g.dir, best.f.dir), mode === "flush" ? Infinity : Math.PI - angle(g.dir, best.f.dir)) > 1e-4) return false;
    return flat ? Math.abs(along) <= CLEAR : Math.hypot(d[0] - best.f.dir[0] * along, d[1] - best.f.dir[1] * along, d[2] - best.f.dir[2] * along) <= CLEAR && Math.abs(g.radius - best.f.radius) <= CLEAR;
  };
  const rival = found.slice(1).find((x) => !alike(x.f));
  return rival && rival.score <= Math.max(best.score * 1.5, CLEAR) ? null : best.f;
}

const REACH = 10, CLEAR = 1e-3; // (how unlike what the mate remembers a part may be and still be the one, as `findFace`; and how near two parts must score to be one place)
/**
 * The corner, straight edge or flat face of a body that looks most like the one a mate of points, lines and planes remembers (`dec_body_alignment` stage 4; `dec_anchor_geometry`: found again by what it is,
 * as a face is by `findFace`): of the right kind; an edge along the remembered direction, either way round, a face facing the remembered way (within the same eight degrees); the nearest by how far its middle
 * is from the remembered one (a face: how far its plane is, and a hundredth of how far its middle is in that plane; an edge: how far its line is, and a hundredth of how far its middle went along it and of how much longer or shorter it is), plus the turn (weighed as `findFace` weighs it); and no further than the same reach. A hidden body's parts count: hiding
 * a body does not undo its mates. So does a corner or an edge where the body meets another, which the scene has as one part of one of them (`alignparts.ts` `sharersOf`): two corners that a mate keeps
 * together ARE one part while it is true, and each body's corner is found in it.
 * THE CLEAR WINNER: when the second nearest scores within a fifth of the nearest (two corners the same distance from where the corner was, after an edit), neither is taken: the mate is `lost` and says so,
 * it is not guessed at. A body that only moved or turned by its own steps is followed exactly (`predicted`), so the part it had scores nothing and is always the clear one.
 */
function findFeature(scene: Scene, body: Ref, kind: PartKind, want: { point: Vec3; dir: Vec3; len?: number }): MateFeature | null {
  const own = bodyPart(scene, body);
  if (!own) return null;
  const lenOf = (p: AlignPart): number => (p.kind === "line" && p.ends ? dist(p.ends[0], p.ends[1]) : 0);
  const wayOf = (p: AlignPart): Vec3 | null => (p.kind === "point" ? null : p.kind === "line" ? p.dir : p.normal);
  const found: { p: AlignPart; score: number }[] = [];
  for (const p of partsOfBody(scene, own.ref, true)) {
    if (p.kind !== kind || (p.kind === "line" && p.axis)) continue;
    const turn = p.kind === "point" ? 0 : p.kind === "line" ? Math.min(angle(p.dir, want.dir), Math.PI - angle(p.dir, want.dir)) : angle(p.normal, want.dir);
    if (turn > 0.14) continue;
    const d = sub(p.at, want.point), along = dot(d, want.dir);
    // (a face is where its plane is, as `findFace` has it: a face of the other body that grew sideways is the same face, its middle only tells it from another in the same plane. An edge is where its LINE is,
    // which is what its mate is about: an edge made longer along its own line is the same edge (one pulled from 10 to 17 mm was `lost` when its middle and its length counted in full); where its middle is
    // along the line and how long it is only tell it from another edge on the same line. A corner is where it is)
    const across = Math.hypot(d[0] - want.dir[0] * along, d[1] - want.dir[1] * along, d[2] - want.dir[2] * along);
    const far = p.kind === "plane" ? Math.abs(along) + 1e-2 * across : p.kind === "line" ? across + 1e-2 * (Math.abs(along) + Math.abs(lenOf(p) - (want.len ?? 0))) : dist(p.at, want.point);
    found.push({ p, score: far + 30 * turn });
  }
  found.sort((x, y) => x.score - y.score);
  const best = found[0];
  if (!best || best.score > REACH) return null;
  // (a part that stands exactly as the best does, two faces of the body with one middle and one plane, is no rival: the mate reads the same of either)
  const alike = (q: AlignPart): boolean => { const [d, e] = [wayOf(q), wayOf(best.p)]; return dist(q.at, best.p.at) <= CLEAR && Math.abs(lenOf(q) - lenOf(best.p)) <= CLEAR && (!d || !e || Math.min(angle(d, e), q.kind === "line" ? Math.PI - angle(d, e) : Infinity) <= 1e-4); };
  const rival = found.slice(1).find((x) => !alike(x.p));
  if (rival && rival.score <= Math.max(best.score * 1.2, CLEAR)) return null; // (no clear winner: lost, not guessed)
  return featureFrom(scene, best.p);
}

type Want = { point: Vec3; dir: Vec3; radius: number; len?: number; shape?: Shape; semi?: number };
/** Does the part stand exactly where the mate has it: the same plane, the same axis and radius; for a mate of points, lines and planes the same place (and way, and length)? */
function standsAt(f: MateFeature, want: Want, mode: MateMode, kind?: PartKind): boolean {
  const d = sub(f.point, want.point);
  if (kind) return Math.hypot(...d) <= CLEAR && (kind === "point" || (kind === "plane" ? angle(f.dir, want.dir) : Math.min(angle(f.dir, want.dir), Math.PI - angle(f.dir, want.dir))) <= 1e-4) && Math.abs((f.len ?? 0) - (want.len ?? 0)) <= CLEAR;
  if (mode === "tangent" && want.shape && shapeOf(f) !== shapeOf(want)) return false;
  if (want.shape === "sphere") return Math.hypot(...d) <= CLEAR && Math.abs(f.radius - want.radius) <= CLEAR;
  if (want.shape === "cone") return Math.hypot(...d) <= CLEAR && angle(f.dir, want.dir) <= 1e-4 && Math.abs((f.semi ?? 0) - (want.semi ?? 0)) <= 1e-4;
  if ((f.radius === 0) !== (want.radius === 0)) return false;
  const along = dot(d, want.dir);
  if (want.radius === 0) return angle(f.dir, want.dir) <= 1e-4 && Math.abs(along) <= CLEAR;
  return Math.min(angle(f.dir, want.dir), Math.PI - angle(f.dir, want.dir)) <= 1e-4 && Math.hypot(d[0] - want.dir[0] * along, d[1] - want.dir[1] * along, d[2] - want.dir[2] * along) <= CLEAR && Math.abs(f.radius - want.radius) <= CLEAR;
}

const rankless = (n: string): string => n.replace(/#\d+$/, "");
/** The names of the faces of each body and of the corners' names, worked out once for a scene. */
const bodyNames = new WeakMap<Scene, { faces: Map<string, Set<string>>; corners: Map<string, string | undefined> }>();
function namesKept(scene: Scene) {
  let kept = bodyNames.get(scene);
  if (kept) return kept;
  const faces = new Map<string, Set<string>>();
  for (const p of Object.values(scene.parts) as Part[]) {
    if (p.kind !== "plane" || !p.stable) continue;
    const own = ownerOf(scene, p);
    if (!own) continue;
    const k = canonBody(scene, own.ref), set = faces.get(k) ?? new Set<string>();
    set.add(rankless(p.stable));
    faces.set(k, set);
  }
  kept = { faces, corners: new Map() };
  bodyNames.set(scene, kept);
  return kept;
}
/** The faces of this body that an edge's name is made of. Where two bodies meet, one edge of the scene carries the names of both: this tells them apart. */
const facesIn = (scene: Scene, body: Ref, edge: string): string[] => rankless(edge).split("|").filter((n) => namesKept(scene).faces.get(body)?.has(rankless(n)));
/** A corner's name: the lasting names of the faces of the body whose edges meet there (a corner has none of its own). The same while another body touches it there. */
function cornerName(scene: Scene, body: Ref, corner: Ref): string | undefined {
  const kept = namesKept(scene).corners, key = `${body} ${corner}`;
  if (kept.has(key)) return kept.get(key);
  const set = new Set<string>();
  for (const p of Object.values(scene.parts) as Part[]) {
    if (p.kind !== "line" || p.origin !== "body" || (p.a !== corner && p.b !== corner)) continue;
    for (const name of [p.stable, ...(p.stableOthers ?? [])]) if (name) for (const n of facesIn(scene, body, name)) set.add(n);
  }
  const name = set.size > 1 ? [...set].sort().join("&") : undefined;
  kept.set(key, name);
  return name;
}
type Named = { stable?: string; stableOthers?: string[]; stableAlso?: string[]; cuts?: string[] };
/** The names a side of a body answers to. */
function namesOf(scene: Scene, f: MateFeature): string[] {
  const p = scene.parts[f.ref];
  if (p?.kind === "corner") { const n = cornerName(scene, f.body, f.ref); return n ? [n] : []; }
  const q = p as Named | undefined;
  return [q?.stable, ...(q?.stableOthers ?? []), ...(q?.stableAlso ?? [])].filter((n): n is string => !!n);
}
/** What a mate keeps of a side now: nothing for a part of the world or one that has no name. An edge where two bodies meet has a name of each: the one made of this body's faces. */
export function mateName(scene: Scene, f: MateFeature): MateName {
  if (!f.bodyId) return {};
  const p = scene.parts[f.ref] as (Named & { kind: string }) | undefined;
  if (p?.kind === "corner") { const name = cornerName(scene, f.body, f.ref); return name ? { name } : {}; }
  let name = p?.stable;
  if (name && p!.stableOthers?.length) {
    const own = p!.kind === "line" ? [name, ...p!.stableOthers].filter((n) => facesIn(scene, f.body, n).length === rankless(n).split("|").length) : [];
    name = own.length === 1 ? own[0] : undefined;
  }
  const side = p!.kind === "plane" ? (p as { beside?: string }).beside : undefined;
  return name ? { name, ...(p!.cuts?.length ? { cuts: [...p!.cuts] } : {}), ...(side ? { side } : {}) } : {};
}

/** Every side of a body of the kind this side of the mate joins. */
function sidesOf(scene: Scene, body: Ref, mode: MateMode, side: 0 | 1, want: Want): MateFeature[] {
  const kind = PART_KINDS[mode]?.[side];
  if (kind) { const own = bodyPart(scene, body); return !own ? [] : partsOfBody(scene, own.ref, true).filter((p) => p.kind === kind && !(p.kind === "line" && p.axis)).map((p) => featureFrom(scene, p)).filter((f): f is MateFeature => !!f).map((f) => ({ ...f, body })); }
  const out: MateFeature[] = [];
  for (const p of Object.values(scene.parts) as Part[]) {
    if (p.kind !== "plane" || p.origin !== "body") continue;
    const own = ownerOf(scene, p);
    if (!own || canonBody(scene, own.ref) !== body) continue;
    const f = featureOf(scene, p.ref, mode);
    if (!f || (mode === "axisToFace" && (f.radius > 0) !== (want.radius > 0)) || (mode === "tangent" && shapeOf(f) !== shapeOf(want))) continue; // (the kind of face it was)
    out.push(f);
  }
  return out;
}
interface Found { f: MateFeature | null; /** shown with "?" */ unsure?: boolean; /** the side is not where the mate had it and was taken by its likeness only */ likeness?: boolean; why?: "gone" | "body" }
/**
 * A side of a mate that kept names (`dec_stable_references`): the part of its body with that name, wherever it went. No likeness. A name now on another body is not followed. A name that is nowhere: the
 * part that stands exactly where the mate has it, shown with "?"; else it is lost, and the person picks again.
 */
function byName(scene: Scene, body: Ref, mode: MateMode, side: 0 | 1, want: Want, was: MateName): Found {
  const kind = PART_KINDS[mode]?.[side];
  const all = sidesOf(scene, body, mode, side, want);
  const at = (f: MateFeature) => standsAt(f, want, mode, kind);
  const there = all.filter(at);
  if (!was.name) return there[0] ? { f: there[0] } : { f: null, why: "gone" };
  const own = all.filter((f) => mateName(scene, f).name === was.name);
  let hit = own.length ? own : all.filter((f) => namesOf(scene, f).includes(was.name!));
  if (was.side) { // (the face was one piece of a divided one: the piece that is bounded as it was, whatever name that has now, `dec_split_face_both_pieces`)
    const said = (f: MateFeature): "same" | "other" | null => samePiece(was.side, (scene.parts[f.ref] as { beside?: string } | undefined)?.beside, was.cuts);
    if (!hit.length || (hit.some((f) => said(f) === "other") && !hit.some((f) => said(f) === "same"))) {
      const same = all.filter((f) => said(f) === "same");
      if (same.length) hit = same.some(at) ? same.filter(at) : same;
      else if (bodies(scene).some((b) => { const ref = canonBody(scene, b.ref); return ref !== body && sidesOf(scene, ref, mode, side, want).some((f) => said(f) === "same"); })) return { f: null, why: "body" }; // (the piece is on another body now: not followed, as a name is not)
      else if (hit.length) return { f: hit.find(at) ?? hit[0]!, unsure: true };
    }
  }
  if (!hit.length) {
    const elsewhere = bodies(scene).some((b) => { const ref = canonBody(scene, b.ref); return ref !== body && sidesOf(scene, ref, mode, side, want).some((f) => namesOf(scene, f).includes(was.name!)); });
    if (elsewhere) return { f: null, why: "body" };
    return there[0] ? { f: there[0], unsure: true } : { f: null, why: "gone" };
  }
  const best = hit.find(at) ?? hit[0]!;
  if (!hit.every((f) => standsAt(f, best, mode, kind))) return hit.some(at) ? { f: best, unsure: true } : { f: null, why: "gone" }; // (several of the name, not one place: only the one that has not moved, and said)
  if (at(best)) return { f: best };
  // the name is kept by one piece of a face that was divided, or is a rank among like ones: when that one is not where it was, which piece was meant is not sure
  const divided = ((scene.parts[best.ref] as Named | undefined)?.cuts ?? []).some((c) => !was.cuts?.includes(c));
  const base = was.name.replace(/#\d+$/, "");
  const ranked = base !== was.name && all.some((f) => f.ref !== best.ref && namesOf(scene, f).some((n) => n.replace(/#\d+$/, "") === base));
  return { f: best, ...(divided || ranked ? { unsure: true } : {}) };
}
/** A side of a mate made before names were kept: by likeness, as it was. Where that takes a part that is not where the mate had it, it is told (`likeness`). */
function byLikeness(scene: Scene, body: Ref, mode: MateMode, side: 0 | 1, want: Want): Found {
  const kind = PART_KINDS[mode]?.[side];
  const f = (kind ? findFeature(scene, body, kind, want) : findFace(scene, body, mode, want)) ?? sidesOf(scene, body, mode, side, want).find((g) => standsAt(g, want, mode, kind)) ?? null;
  return !f ? { f: null, why: "gone" } : { f, ...(standsAt(f, want, mode, kind) ? {} : { likeness: true }) };
}

export interface MateState {
  id: string;
  mode: MateMode;
  gap: number;
  /** whether `gap` counts (always, except for a parallel mate that was not given a distance) */
  counts?: boolean;
  /** a standing mate puts itself back after a change (`in_321`) */
  standing?: boolean;
  /** ok: still true; off: the faces are there but no longer as mated; lost: a body or a face is gone */
  state: "ok" | "off" | "lost";
  /** which face it is on is not sure: shown with "?", and "Keep it" says it is right */
  unsure?: true;
  /** not moved until the person keeps it: the faces were taken by likeness only (a mate made before names were kept) */
  guess?: true;
  /** of a lost mate: the face is gone, or it is on another body now */
  why?: "gone" | "body";
  /** the sides (0: the body that moves, 1: the other) to be picked again: lost or unsure */
  pick?: (0 | 1)[];
  /** the faces now (when found) */
  mover?: MateFeature;
  other?: MateFeature;
  /** how far from true: mm along the faces' normal or across the axes; degrees for a parallel mate */
  residual?: number;
  unit?: "mm" | "deg";
}

/** Whether each mate of the scene is still true. */
export function mateStatus(scene: Scene): MateState[] {
  const out: MateState[] = [];
  for (const rel of scene.relations) {
    if (rel.kind !== MATE_KIND || !rel.params) continue;
    const mode = modeOf(rel.params.mode);
    const gap = rel.params.gap ?? 0;
    const base = { id: rel.id, mode, gap, standing: (rel.params.stand ?? 0) === 1 };
    const [mb, ob] = rel.parts;
    const kinds = PART_KINDS[mode]; // (a mate of points, lines and planes: the kinds of its two parts)
    const world = !!ob && (kinds ? scene.parts[ob]?.origin === "world" : isWorldPlane(scene, ob)); // (a mate with the world: the other side is a world plane that stands still, `in_976`; for a mate of points, lines and planes the world's origin or an axis too)
    if (!mb || !ob || !bodyPart(scene, mb) || (!bodyPart(scene, ob) && !world)) { out.push({ ...base, state: "lost" }); continue; }
    const find = (body: Ref, side: 0 | 1): Found => {
      if (side === 1 && world) return { f: featureOf(scene, body, mode, 1) };
      const want = predicted(scene, body, get(rel.params!, side ? "o" : "m"), rel);
      return rel.faces ? byName(scene, body, mode, side, want, rel.faces[side]) : byLikeness(scene, body, mode, side, want);
    };
    const sides = [find(mb, 0), find(ob, 1)] as const;
    const [mover, other] = [sides[0].f, sides[1].f];
    if (!mover || !other) {
      const pick = ([0, 1] as const).filter((i) => !sides[i].f || sides[i].unsure);
      out.push({ ...base, state: "lost", why: sides[0].why ?? sides[1].why ?? "gone", pick, ...(mover ? { mover } : {}), ...(other ? { other } : {}) });
      continue;
    }
    let residual: number;
    let ok: boolean;
    let unit: "mm" | "deg" = "mm";
    const fixed = (rel.params.fix ?? 1) === 1; // (an older record, or one that has a number: it counts)
    const turned = Math.min(angle(mover.dir, other.dir), Math.PI - angle(mover.dir, other.dir)); // (the angle between the two as lines)
    const w = sub(mover.point, other.point);
    const along = dot(w, other.dir);
    const across = Math.hypot(w[0] - other.dir[0] * along, w[1] - other.dir[1] * along, w[2] - other.dir[2] * along); // (how far the mover's point is from the other's axis)
    if (kinds) { // a point, a line or a plane on another (`dec_body_alignment`): how far the first is from the other, and for two lines, or a line in a plane, that they are still parallel
      residual = mode === "pointOnPoint" ? Math.hypot(w[0], w[1], w[2]) : mode === "pointOnPlane" || mode === "lineInPlane" ? Math.abs(along) : across; // (onto a point: all of it; into a plane: along its normal; onto a line, and centred over a face: across the line or the normal)
      ok = residual < 1e-3 && (mode === "lineOnLine" ? turned <= 1e-4 : mode === "lineInPlane" ? Math.abs(Math.PI / 2 - turned) <= 1e-4 : true);
    } else if (mode === "tangent") { // a round face on a flat one, on another round one, a ball or a cone (`in_976`, `in_977`)
      residual = Math.max(...tangentResiduals(mover, other, gap).map(Math.abs));
      ok = residual < 1e-3;
    } else if (mode === "flush") {
      residual = Math.abs(dot(w, other.dir) - gap);
      ok = residual < 1e-3 && angle(mover.dir, [-other.dir[0], -other.dir[1], -other.dir[2]]) <= 1e-4;
    } else if (mode === "coaxial") { // axes parallel and `gap` apart (0: on one axis, `in_319`)
      residual = Math.abs(across - gap);
      ok = residual < 1e-3 && turned <= 1e-4;
    } else if (mode === "parallel" && fixed && turned <= 1e-4) { // parallel faces with a distance: the planes `gap` apart
      residual = Math.abs(Math.abs(along) - gap);
      ok = residual < 1e-3;
    } else { // only turned: the angle between the two as lines, against the one it is to be
      const want = angleOfMode(mode, mode === "parallel" ? 0 : gap);
      const between = want > 90 ? angle(mover.dir, other.dir) : turned; // (past 90 the directions themselves, `in_326`)
      residual = Math.abs((between * 180) / Math.PI - want);
      unit = "deg";
      ok = residual <= 0.006;
    }
    const guess = !ok && sides.some((x) => x.likeness);
    const pick = ([0, 1] as const).filter((i) => sides[i].unsure || (guess && sides[i].likeness));
    out.push({ ...base, counts: mode !== "parallel" || (rel.params.fix ?? 1) === 1, standing: (rel.params.stand ?? 0) === 1, state: ok ? "ok" : "off", mover, other, residual, unit, ...(pick.length ? { unsure: true as const, pick } : {}), ...(guess ? { guess: true as const } : {}) });
  }
  return out;
}

const JOINT_PARAMS = ["turn", "slide", "turnMin", "turnMax", "slideMin", "slideMax", "turnRest", "slideRest"];
/** The record of a mate made again from the faces it shows now: their names, where they stand and the last step. Null when a face is not found. */
export function recordedAgain(scene: Scene, id: string, state?: MateState): Relation | null {
  const rel = scene.relations.find((r) => r.id === id);
  const m = state ?? mateStatus(scene).find((x) => x.id === id);
  if (!rel?.params || !m?.mover || !m.other) return null;
  const named = (f: MateFeature, side: 0 | 1): MateName => { const now = mateName(scene, f), was = rel.faces?.[side]; return now.name || !was?.name || !namesOf(scene, f).includes(was.name) ? now : was; }; // (a name the part still answers to is not dropped)
  const made = mateRelation(id, m.mode, m.gap, m.mover, m.other, { mover: m.mover, other: m.other }, (rel.params.fix ?? 1) === 1, !!m.standing, { faces: [named(m.mover, 0), named(m.other, 1)], after: scene.steps[scene.steps.length - 1]?.id ?? "" });
  for (const k of JOINT_PARAMS) if (k in rel.params) made.params![k] = rel.params[k]!;
  return { ...made, parts: [...rel.parts] };
}
/**
 * The names a mate made before is to keep, taken before a change (`dec_stable_references`): only of a mate that is true with both faces exactly where it has them, so what is named is what was meant.
 * It then follows them through the change as before. The records to put in place of the old ones.
 */
export function mateNamesDue(scene: Scene): Relation[] {
  if (!scene.relations.some((r) => r.kind === MATE_KIND && !r.faces)) return [];
  const out: Relation[] = [];
  for (const m of mateStatus(scene)) {
    const rel = scene.relations.find((r) => r.id === m.id);
    if (!rel?.params || rel.faces || m.state !== "ok" || !m.mover || !m.other) continue;
    const sides = [m.mover, m.other];
    if (!sides.every((f, i) => !f.bodyId || (standsAt(f, predicted(scene, rel.parts[i]!, get(rel.params!, i ? "o" : "m"), rel), m.mode, PART_KINDS[m.mode]?.[i as 0 | 1]) && !!mateName(scene, f).name))) continue;
    const made = recordedAgain(scene, m.id, m);
    if (made) out.push(made);
  }
  return out;
}

/** The middle of a face of the body (the middle of its triangles), or where its plane is when it has none: where a mark for a mate goes. */
export function faceMiddle(scene: Scene, ref: Ref): Vec3 | null {
  const p = scene.parts[ref];
  if (p?.kind !== "plane") return null;
  const m = p.mesh;
  if (!m || m.length < 9) return p.at;
  let [x, y, z, n] = [0, 0, 0, 0];
  for (let i = 0; i + 2 < m.length; i += 3) { x += m[i]!; y += m[i + 1]!; z += m[i + 2]!; n++; }
  return [x / n, y / n, z / n];
}

/** Whether two sides of one body are one to a mate: the same part, the same name, or (without names) the same exact place. */
function sameSide(scene: Scene, mode: MateMode, side: 0 | 1, f: MateFeature, g: MateFeature): boolean {
  if (f.ref === g.ref) return true;
  const [a, b] = [mateName(scene, f).name, mateName(scene, g).name];
  return a && b ? a === b : standsAt(f, g, mode, PART_KINDS[mode]?.[side]);
}
/** The mates of which one side can be on two faces at once, when those are not parallel: a second one is another mate. */
const HOLDS_BOTH: readonly MateMode[] = ["tangent", "perpendicular", "perpendicularAxes", "angle", "angleAxes", "pointOnLine", "pointOnPlane", "lineInPlane"];
/**
 * The mate already recorded between these two bodies of this kind, if any: making it again with another gap replaces it. `faces`: the two faces it is asked for (the mover's, the other's): then only a mate
 * between those very faces counts; one between other faces of the same two bodies (a second pin in its hole, a box touching both the floor and the wall of one body) is another mate
 * (`dec_body_alignment` section 4, rule 2: several alignments kept at once). `replacing`: asked in order to make it: a mate of the same face of the body that moves is replaced too, wherever on the other
 * body it goes now, unless both can hold. A lost mate is not replaced: it is picked again or taken away by the person.
 */
export function existingMate(scene: Scene, mode: MateMode, mover: Ref, other: Ref, faces?: readonly [MateFeature, MateFeature], replacing = false): string | null {
  const all = scene.relations.filter((r) => r.kind === MATE_KIND && r.parts[0] === mover && r.parts[1] === other && modeOf(r.params?.mode) === mode);
  if (!faces || !all.length) return all[0]?.id ?? null;
  const states = mateStatus(scene);
  const found = all.flatMap((r) => { const m = states.find((x) => x.id === r.id); return m?.mover && m.other && sameSide(scene, mode, 0, m.mover, faces[0]) ? [{ id: r.id, other: m.other }] : []; });
  const same = found.find((m) => sameSide(scene, mode, 1, m.other, faces[1]));
  if (same || !replacing) return same?.id ?? null;
  return found.find((m) => !HOLDS_BOTH.includes(mode) || Math.min(angle(m.other.dir, faces[1].dir), Math.PI - angle(m.other.dir, faces[1].dir)) <= 1e-4)?.id ?? null;
}
