// A repeat of a drawn figure that keeps its numbers (`in_257`, `q_repeat_parameters`): the scene holds a record (the parts repeated, the plane, the numbers) and the copies are made from it each time the scene is
// derived, so they follow the original and can be changed by changing the numbers. A copy's name says which copy of which part it is (`d/q_003.c2_e_001_c`), so a step made from copy 2 still finds it when the
// count goes from 4 to 6. The copies are locked (they are the repeat's, not drawn); "break the repeat" frees them as ordinary parts. Pure: scenes in, scenes out.
import type { Ref } from "../shared/ref.ts";
import { drawnRef } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { add, sub, dot, scale } from "../math/vec.ts";
import { about, aboutDir } from "../math/rotation.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Scene } from "./scene.ts";
import { figureRefs } from "./scene.ts";
import type { Part } from "./part.ts";
import { normalOfPlane } from "./part.ts";
import { pathMaps } from "./pathmaps.ts";
import { mirroredExact } from "./exactside.ts";

/** `params` are the numbers of the repeat tool (a mirror: the mirror plane, [x, y, z of a point on it, then its normal]): linear [nX, dX, nY, dY, nZ, dZ] (how many along each axis, how far apart), circular [count, degrees, axis (0 X, 1 Y, 2 Z), x, y, z of the point it turns about]; a repeat made with the mover turned has nine more, the three axes of the mover (`in_440`): the axes the copies run along, or turn about. */
export interface PatternRecord { id: string; kind: "linear" | "circular" | "mirror" | "path"; parts: Ref[]; plane: Ref; params: number[]; /** a path repeat: the lines and arcs the copies follow (`pathmaps.ts`), whose rules are `params` (`pathrepeat.ts`) */ path?: Ref[] }

export const patternsOf = (s: Scene): readonly PatternRecord[] => s.patterns ?? [];
export const MOST = 200;

export interface Placement { /** the number a drawn copy is named by: of its cell in the grid, not of its place in the list, so another count of rows or layers renames none */ key: number; move: Vec3; turn: { axis: 0 | 1 | 2; angle: number; pivot: Vec3; /** the axis as a direction, when the mover is turned (`in_440`) */ dir?: Vec3 } | null }
/** The copies of a repeat as the places they go to: how far each is moved, or turned about the axis through the point (the original, the first, is not in the list). Too many copies make none. */
export function placements(kind: "linear" | "circular", v: readonly number[]): Placement[] {
  if (v.length < 6) return [];
  const out: Placement[] = [];
  const F: [Vec3, Vec3, Vec3] | null = v.length >= 15 ? [[v[6]!, v[7]!, v[8]!], [v[9]!, v[10]!, v[11]!], [v[12]!, v[13]!, v[14]!]] : null; // (the mover's own axes, if it was turned)
  if (kind === "linear") {
    const [nx, ny, nz] = [Math.max(1, Math.round(v[0]!)), Math.max(1, Math.round(v[2]!)), Math.max(1, Math.round(v[4]!))];
    if (nx * ny * nz > MOST) return [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) if (i || j || k) out.push({ key: j || k ? MOST * (MOST * k + j) + i : i - 1, move: F ? add(add(scale(F[0], i * v[1]!), scale(F[1], j * v[3]!)), scale(F[2], k * v[5]!)) : [i * v[1]!, j * v[3]!, k * v[5]!], turn: null });
    return out;
  }
  const count = Math.max(1, Math.round(v[0]!));
  if (count > MOST) return [];
  const angle = v[1]!;
  const step = Math.abs(angle) >= 360 ? angle / count : count > 1 ? angle / (count - 1) : 0;
  const axis = Math.min(2, Math.max(0, Math.round(v[2]!))) as 0 | 1 | 2;
  for (let i = 1; i < count; i++) out.push({ key: i - 1, move: [0, 0, 0], turn: { axis, angle: step * i, pivot: [v[3]!, v[4]!, v[5]!], ...(F ? { dir: F[axis] } : {}) } });
  return out;
}
const turnVec = (v: Vec3, axis: 0 | 1 | 2, angle: number, dir?: Vec3): Vec3 => { const m = dir ? aboutDir(dir, angle) : about(axis, angle); return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]; };

/** The reflection in the plane through a point with a normal (`params`: the point, then the normal), as the one map a mirror's copy is made by. */
function mirrorMaps(v: readonly number[]): { place: (p: Vec3) => Vec3; vec: (v: Vec3) => Vec3; mirror: true }[] {
  if (v.length < 6) return [];
  const q: Vec3 = [v[0]!, v[1]!, v[2]!];
  const l = Math.hypot(v[3]!, v[4]!, v[5]!);
  if (l < 1e-12) return [];
  const n: Vec3 = [v[3]! / l, v[4]! / l, v[5]! / l];
  const flip = (w: Vec3, o: Vec3): Vec3 => { const d = 2 * dot(sub(w, o), n); return [w[0] - d * n[0], w[1] - d * n[1], w[2] - d * n[2]]; };
  return [{ place: (p) => flip(p, q), vec: (w) => flip(w, [0, 0, 0]), mirror: true }];
}

const nameOf = (id: string, k: number, r: Ref): Ref => drawnRef(`${id}.c${k}_${r.slice(2).replace(/[./]/g, "_")}`);
const planeName = (id: string, k: number): Ref => drawnRef(`${id}.p${k}`);
/** Whether this part is made by the repeat `id` (a copy, or a plane of one). */
const isMade = (id: string, ref: Ref): boolean => ref.startsWith(`d/${id}.c`) || ref.startsWith(`d/${id}.p`);

/** The parts of a repeat's copies: the corners, lines, circles of each copy, and a plane for each copy that does not lie on the original's. Locked. Empty if the original is not there or the numbers make no copy. */
function copiesOf(s: Scene, rec: PatternRecord): Part[] {
  const plane = s.parts[rec.plane];
  if (!plane || plane.kind !== "plane") return [];
  const sources = rec.parts.map((r) => s.parts[r]).filter((p): p is Part => !!p && (p.kind === "corner" || p.kind === "line" || p.kind === "circle") && !(p.kind !== "circle" && p.derived));
  const corners = new Set(sources.filter((p) => p.kind === "corner").map((p) => p.ref));
  const n0 = normalOfPlane(plane);
  const out: Part[] = [];
  // each copy is a map of points and of directions: a move, a turn about a point, or (a mirror) a reflection in a plane (`in_433`)
  const maps: { key?: number; place: (p: Vec3) => Vec3; vec: (v: Vec3) => Vec3; mirror?: boolean }[] = rec.kind === "mirror" ? mirrorMaps(rec.params) : rec.kind === "path" ? pathMaps(s, rec).maps : placements(rec.kind, rec.params).map((c) => ({
    key: c.key,
    place: (p: Vec3): Vec3 => (c.turn ? add(c.turn.pivot, turnVec(sub(p, c.turn.pivot), c.turn.axis, c.turn.angle, c.turn.dir)) : add(p, c.move)),
    vec: (v: Vec3): Vec3 => (c.turn ? turnVec(v, c.turn.axis, c.turn.angle, c.turn.dir) : v),
  }));
  maps.forEach((c, at) => {
    const k = c.key ?? at;
    const place = c.place;
    const at2 = place(plane.at);
    const u2 = c.vec(plane.u);
    const v2 = c.vec(plane.v);
    const n2 = c.mirror ? normalOfPlane({ ...plane, u: u2, v: v2 }) : c.vec(n0);
    const same = Math.abs(Math.abs(dot(n2, n0)) - 1) < 1e-9 && Math.abs(dot(sub(at2, plane.at), n0)) < 1e-9;
    // a reflection across a plane that cuts the figure's own plane turns the drawing over: an arc goes the other way round (`in_433`)
    const turnedOver = !!c.mirror && same && (dot(u2, plane.u) * dot(v2, plane.v) - dot(u2, plane.v) * dot(v2, plane.u)) < 0;
    let target: Ref = plane.ref;
    if (!same) {
      target = planeName(rec.id, k);
      out.push({ ref: target, kind: "plane", origin: "drawn", plane: null, movable: false, at: at2, u: u2, v: v2 });
    }
    const base = { origin: "drawn" as const, plane: target, movable: rec.kind !== "mirror" }; // (a copy of any repeat but a mirror is a part to work with: the first edit breaks the repeat, `in_2655`)
    for (const p of sources) if (p.kind === "corner") out.push({ ...base, ref: nameOf(rec.id, k, p.ref), kind: "corner", at: place(p.at) });
    for (const p of sources) {
      if (p.kind === "line" && corners.has(p.a) && corners.has(p.b) && (!p.center || corners.has(p.center))) out.push({ ...base, ref: nameOf(rec.id, k, p.ref), kind: "line", a: nameOf(rec.id, k, p.a), b: nameOf(rec.id, k, p.b), ...(p.bulge ? { bulge: turnedOver ? -p.bulge : p.bulge } : {}), ...(p.spline ? { spline: p.spline.map(([t, h]): [number, number] => [t, turnedOver ? -h : h]) } : {}), ...(p.exact ? { exact: turnedOver ? mirroredExact(p.exact) : p.exact } : {}), ...(p.around ? { around: { before: [p.around.before[0], turnedOver ? -p.around.before[1] : p.around.before[1]] as [number, number], after: [p.around.after[0], turnedOver ? -p.around.after[1] : p.around.after[1]] as [number, number] } } : {}), ...(p.center ? { center: nameOf(rec.id, k, p.center), ccw: turnedOver ? !p.ccw : p.ccw } : {}), ...(p.construction ? { construction: true as const } : {}) }); // (a copy of a construction line is one, `dec_feature_construction_geometry`)
      else if (p.kind === "circle" && corners.has(p.center)) out.push({ ...base, ref: nameOf(rec.id, k, p.ref), kind: "circle", center: nameOf(rec.id, k, p.center), radius: p.radius, ...(p.construction ? { construction: true as const } : {}) });
    }
  });
  return out;
}

/** The scene with the copies of its repeats made again from the originals as they are now (the old copies taken out first). */
export function withPatterns(s: Scene): Scene {
  const recs = patternsOf(s);
  if (!recs.length) return s;
  const parts: Record<string, Part> = {};
  for (const p of Object.values(s.parts)) if (!recs.some((r) => isMade(r.id, p.ref))) parts[p.ref] = p;
  const made = { ...s, parts };
  for (const r of recs) for (const p of copiesOf(made, r)) parts[p.ref] = p;
  return made;
}

/** The repeat a part belongs to, as a copy (or a face made of copies) or as an original, if it does. */
function patternOf(s: Scene, ref: Ref): PatternRecord | undefined {
  return patternsOf(s).find((r) => r.parts.includes(ref) || isMade(r.id, ref) || ref.includes(`@${r.id}.c`));
}
/** The mirror that made a part, if it is one of its copies, with every part it made (`in_1306`: a copy can be deleted, the mirror going with it; the originals stay). */
export function mirrorOfCopy(s: Scene, ref: Ref): { id: string; made: Ref[] } | null {
  const rec = patternsOf(s).find((r) => r.kind === "mirror" && (isMade(r.id, ref) || ref.includes(`@${r.id}.c`)));
  return rec ? { id: rec.id, made: Object.keys(s.parts).filter((r) => isMade(rec.id, r as Ref) || r.includes(`@${rec.id}.c`)) as Ref[] } : null;
}
/** The repeats whose copies any of these parts are: touching a copy (moving it, drawing on it, tying it, deleting it) breaks its repeat first, so it is an ordinary part from then on. */
export function repeatsOfCopies(s: Scene, refs: readonly Ref[]): string[] {
  return patternsOf(s).filter((r) => refs.some((q) => isMade(r.id, q) || q.includes(`@${r.id}.c`))).map((r) => r.id);
}
/** The path repeat a part belongs to: as the figure repeated, a copy of it, or a line of the path it follows. */
export const pathRepeatOf = (s: Scene, ref: Ref): PatternRecord | undefined => patternsOf(s).find((r) => r.kind === "path" && (r.parts.includes(ref) || isMade(r.id, ref) || ref.includes(`@${r.id}.c`) || (r.path ?? []).includes(ref)));
export function addPattern(s: Scene, rec: PatternRecord): Result<Scene> {
  if (patternsOf(s).some((r) => r.id === rec.id)) return err(`repeat ${rec.id} already exists`);
  if (!(rec.plane in s.parts)) return err(`plane ${rec.plane} does not exist`);
  if (!rec.parts.some((r) => s.parts[r]?.kind === "corner" || s.parts[r]?.kind === "circle")) return err("there is nothing to repeat");
  for (const r of rec.parts) { if (!(r in s.parts)) return err(`${r} does not exist`); if (patternOf(s, r)) return err("something selected is already repeated by another repeat or is a copy: a repeat or a mirror of repeated copies is not made yet (repeat or mirror what the copies were made from)"); } // (it named the part by its internal name, "D/e_045.c is already repeated", `in_2689`, `change-no-feature-repeat-or-mirror-and-mirror-of-repeat-refused-with-id`)
  return ok({ ...s, patterns: [...patternsOf(s), { ...rec, parts: [...rec.parts], params: [...rec.params] }] });
}

/** Why a part's removal from the scene is refused: something is made from it. */
const useOf = (s: Scene, gone: ReadonlySet<Ref>): string | null => {
  const rel = s.relations.find((r) => r.parts.some((q) => gone.has(q)));
  if (rel) return `a constraint (${rel.kind}) uses a copy that would go`;
  const st = s.steps.find((x) => [...x.parts, ...figureRefs(x)].some((q) => gone.has(q)));
  return st ? `step ${st.id} is made from a copy that would go` : null;
};
/** New numbers for a repeat. Refused if a copy that is used (by a constraint or a step) would be gone, naming what uses it: the copies that stay keep their names. */
export function setPattern(s: Scene, id: string, params: readonly number[]): Result<Scene> {
  const rec = patternsOf(s).find((r) => r.id === id);
  if (!rec) return err(`repeat ${id} does not exist`);
  const next = { ...rec, params: [...params] };
  const after = new Set(copiesOf(s, next).map((p) => p.ref));
  const lost = new Set(Object.keys(s.parts).filter((r) => isMade(id, r as Ref) && !after.has(r as Ref)) as Ref[]);
  const why = useOf(s, lost);
  if (why) return err(`that would take away copies: ${why}`);
  return ok({ ...s, patterns: patternsOf(s).map((r) => (r === rec ? next : r)) });
}
/** Break a repeat: the copies stay, as ordinary parts that can be moved and drawn on. */
export function breakPattern(s: Scene, id: string): Result<Scene> {
  if (!patternsOf(s).some((r) => r.id === id)) return err(`repeat ${id} does not exist`);
  const parts: Record<string, Part> = {};
  for (const p of Object.values(s.parts)) parts[p.ref] = isMade(id, p.ref) && p.origin === "drawn" && p.kind !== "plane" ? { ...p, movable: true } : p;
  return ok({ ...s, parts, patterns: patternsOf(s).filter((r) => r.id !== id) });
}
/** After parts are deleted: they leave the repeats that had them as originals; a repeat with nothing left to repeat goes, and the constraints on its copies with it. */
export function patternsWithout(s: Scene, gone: ReadonlySet<Ref>): Scene {
  const recs = patternsOf(s);
  if (!recs.some((r) => r.parts.some((q) => gone.has(q)))) return s;
  const next = recs.map((r) => ({ ...r, parts: r.parts.filter((q) => !gone.has(q)) })).filter((r) => r.parts.some((q) => s.parts[q]?.kind === "corner" || s.parts[q]?.kind === "circle"));
  const alive = (ref: Ref) => !recs.some((r) => isMade(r.id, ref)) || next.some((r) => isMade(r.id, ref));
  return { ...s, patterns: next, parts: Object.fromEntries(Object.entries(s.parts).filter(([k]) => alive(k as Ref))), relations: s.relations.filter((rel) => rel.parts.every(alive)) };
}
