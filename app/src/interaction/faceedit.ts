// Pulling or pushing a face the body already has (`in_171`, `in_173`, `q_face_edit_model`): instead of adding a prism at that face (which invents new faces where the neighbours do not follow),
// change the step that made the face, so the steps after it are worked out again and nothing new is made: the end of an extrusion changes the extrusion's depth; the wall of an extruded
// circle (a post, or the wall of a hole) changes that circle's radius, so a chamfer on its rim goes with it. Where the step that made the face cannot be told, the old way (a prism) is used.
import { TAU } from "../operation/regions.ts";
import type { Ref } from "../shared/ref.ts";
import { dot, sub, add, scale, cross, normalize, length } from "../math/vec.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene, Figure, Step } from "../operation/scene.ts";
import { figureRefs, figuresOf, figureDepths, isLinked, isSuppressed } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { apply } from "../operation/commands.ts";
import { solveScene, sameSide } from "./engine.ts";
import { nextId } from "../operation/scene.ts";
import { NONE, applyPoint, applyDir, inverse, laterMotion } from "../operation/frames.ts";
import type { Rigid } from "../operation/frames.ts";
import { bodyToSketch } from "../operation/edgesource.ts";
import type { Plane, Curved, Part } from "../operation/part.ts";
import { normalOfPlane } from "../operation/part.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import { keptThrough } from "../operation/throughcut.ts";
import { hostFrame } from "../operation/holehost.ts";
import type { HostRecord, Turn } from "../operation/holehost.ts";

/** What a face is the result of, and what to change to move it. */
export type FaceEdit =
  | { kind: "depth"; step: string; depth: number; /** +1 when pulling the face out lengthens the extrusion */ along: 1 | -1; /** which figure of the step it is the end of, when the step made several together (0 the first, then each of `also`): only its depth changes (`in_351`) */ figure?: number }
  /** the end of an earlier push / pull (a prism step): its depth */
  | { kind: "stepDepth"; step: string; depth: number }
  /** the ball of a sphere solid (`dec_solids`): its step's diameter, the middle staying where it is */
  | { kind: "solidSize"; step: string; diameter: number; at: Vec3; n: Vec3 }
  /** the side of an extruded sketch: the sketch's corners on that side move along the face's outward normal */
  | { kind: "side"; corners: Ref[]; normal: Vec3 }
  /** a fillet or chamfer face: the size of the step that rounded or bevelled the edge (pulling the face out towards the sharp corner makes it smaller) */
  | { kind: "edgeSize"; step: string; value: number; /** the second distance of a chamfer with two (`dec_chamfer_two_distances`) */ d2?: number; /** what the step made */ mode?: "fillet" | "chamfer"; /** a corner patch only: the other rounds and chamfers that meet at it, which change to the same size with it (`dec_corner_rounds_together`) */ also?: { step: string; value: number; d2?: number }[] }
  | { kind: "radius"; circle: Ref; radius: number; convex: boolean; /** a locked diameter on the circle, which has to be the one changed */ diameter?: string; /** the circle was cut into arcs by lines and is gone: `circle` is the arc of the sketch this wall comes from, and its two ends move along the lines they are on */ arc?: true };

const near = (a: number, b: number, tol = 1e-3) => Math.abs(a - b) <= tol;
// A face of a body that has been moved, turned or scaled since a step's sketch made it is compared with that sketch where the sketch is (`dec_normal_cad_sketches` stage 3, `in_1961`): a place and a way on the body, taken
// back through those moves. `NONE` (no moves) leaves them as they are.
const pointBack = (back: Rigid, q: Vec3): Vec3 => (back === NONE ? q : applyPoint(back, q));
const dirBack = (back: Rigid, d: Vec3): Vec3 => (back === NONE ? d : applyDir(back, d));
const curvedBack = (back: Rigid, c: Curved): Curved => back === NONE ? c : { ...c, center: applyPoint(back, c.center), dir: applyDir(back, c.dir ?? (c.axis === 0 ? [1, 0, 0] : c.axis === 1 ? [0, 1, 0] : [0, 0, 1])), radius: c.radius * back.k };

/** The box of the corners and circles of a figure's sides (the sketch as far as its corners and circles say), or null when they say nothing. */
function footprintOf(scene: Scene, fig: Figure): { min: Vec3; max: Vec3 } | null {
  const pts: Vec3[] = [];
  const corner = (r: Ref) => { const q = scene.parts[r]; if (q?.kind === "corner") pts.push(q.at); };
  for (const r of [...fig.outer]) {
    const q = scene.parts[r];
    if (q?.kind === "line") { corner(q.a); corner(q.b); }
    else if (q?.kind === "circle") { const c = scene.parts[q.center]; if (c?.kind === "corner") for (const i of [0, 1, 2]) for (const sg of [-1, 1]) { const p = [...c.at]; p[i] = p[i]! + sg * q.radius; pts.push(p as unknown as Vec3); } }
  }
  if (!pts.length) return null;
  return { min: [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]!))) as unknown as Vec3, max: [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i]!))) as unknown as Vec3 };
}
const centreOf = (face: { mesh?: readonly number[]; at: Vec3 }): Vec3 => {
  const m = face.mesh;
  if (!m || m.length < 3) return face.at;
  const c = [0, 0, 0];
  const n = Math.floor(m.length / 3);
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) c[j] = c[j]! + m[3 * i + j]! / n;
  return c as unknown as Vec3;
};

/** The step a kernel's lasting name (of a face, or of a body: `x_<step>`, `x_<step>.<n>`, `x_<step>:<role or rank>`) is of. */
const stepOfName = (name: string | undefined): string | undefined => /^x_([^:.]+)/.exec(name ?? "")?.[1];
/**
 * Whether a face in the plane where the extrusion `st` ends can be its end at all, by the way it faces (`in_2803`). `dn` is the face's outward normal along the sketch plane's, `depth` the figure's. The end of
 * a piece that is added looks the way the extrusion went; the floor of a cut looks back to where the cut came from. So the bottom of a block is not the end of the hole that was cut down to it, nor is the bottom
 * of a body that stands on the plane the cut ends in. A cut that is kept through (`dec_feature_through_cut`) came out of the body, and what lies in the plane its depth ends in is as a rule not its floor; but it
 * has one where a part of the body further along now stands in its way, which the kernel cuts only to the cut's own depth (`throughCut`), so there the face is its floor when the kernel names it as made by the
 * cut. Where the step does not say whether it adds or cuts (a file from before the mode was written down, where the kernel judges it on every recompute) nothing is ruled out, as before; the first step of all
 * has nothing to cut and adds.
 */
function facesAsEnd(scene: Scene, st: Step, depth: number, dn: number, face: Plane): boolean {
  const mode = st.params.mode;
  const adds = mode === "cut" ? false : mode === "add" || mode === "new" || scene.steps[0] === st ? true : null;
  if (adds === null) return true;
  if (dn > 0 !== (depth > 0 === adds)) return false;
  return adds || !keptThrough(st).fwd || stepOfName(face.stable) === st.id;
}
/**
 * Whether this face is another step's own and so not a face the step `step` made (`in_2803`). A lasting name of a face (`dec_stable_reference_mechanism`) is not proof of who made it: a name whose own face is
 * gone is given to the nearest face left on its plane, on whichever body, and two faces made one keep the older name. So a name is read only where the body says the same and the step cannot have worked on
 * that body: the face is on a body that another step made from a figure (an extrusion, revolve, loft or sweep that says it adds, or the first step of all; the body's name is `x_<that step>`), it bears that step's name, and
 * - that step stands after `step` in the history (the body was not there when `step` was made), or
 * - `step` made a body of its own, which is still there (a step that makes a body of its own joins nothing).
 * Nothing else is read from a name. A step that added to a body an earlier step made, or cut it, is told by where the face lies and the way it looks, as before: a boss pulled flush with an older wall is one
 * face with it under the older name and is still the boss's end; a later step that cuts a face in two names the piece that lost the old name as its own (the half of a block's top beside a slot is
 * `<the slot>:start`); a repeat names the faces of its copies and a turn can name a face again.
 */
const MAKES_BODY: ReadonlySet<Step["type"]> = new Set<Step["type"]>(["extrude", "revolve", "loft", "sweep"]);
function anothersOwn(scene: Scene, face: Plane, step: string): boolean {
  const named = stepOfName(face.stable);
  if (!named || named === step) return false;
  const idOf = (b: Part | undefined): string => (b as { id?: string } | undefined)?.id ?? "";
  const body = bodyOfPart(scene, face.ref);
  if (!body || stepOfName(idOf(scene.parts[body])) !== named) return false;
  const at = scene.steps.findIndex((x) => x.id === named);
  const by = scene.steps[at];
  if (!by || !MAKES_BODY.has(by.type)) return false; // (the copies of a repeat, a Boolean's result and a file brought in are not judged by this)
  if (by.params.mode !== "new" && by.params.mode !== "add" && at !== 0) return false; // (a cut that parts a body in two gives one of the pieces its name too: only a step that says it adds, or the first of all, made the body from its figure)
  return at > scene.steps.findIndex((x) => x.id === step) || Object.values(scene.parts).some((b) => b.kind === "body" && stepOfName(idOf(b)) === step);
}

/**
 * The extrusion whose end is this flat face of the body, if exactly one is (and, when it made several figures together, which of them: the one whose sketch the face stands over). The step is found by the plane
 * its end lies in and the way the face looks (`facesAsEnd`); a face that is another step's own, by its body and its name, is then not its end (`anothersOwn`), and is no extrusion's.
 */
function endOfExtrusion(scene: Scene, face: Extract<ReturnType<typeof faceOf>, object>): FaceEdit | null {
  const nf0 = normalOfPlane(face);
  const found: FaceEdit[] = [];
  for (const st of scene.steps) {
    if (st.type !== "extrude") continue;
    const back = bodyToSketch(scene, st);
    const nf = dirBack(back, nf0), faceAt = pointBack(back, face.at);
    const part = scene.parts[st.parts[0] ?? ""];
    const pl = part?.plane ? scene.parts[part.plane] : undefined;
    if (!pl || pl.kind !== "plane") continue;
    const n = normalOfPlane(pl);
    const dn = dot(nf, n);
    if (Math.abs(Math.abs(dn) - 1) > 1e-6) continue;
    const figs = figuresOf(st);
    const depths = figureDepths(st);
    if (figs.length < 2) {
      const depth = depths[0]!;
      if (Number.isFinite(depth) && near(dot(n, faceAt), dot(n, pl.at) + depth) && facesAsEnd(scene, st, depth, dn, face)) found.push({ kind: "depth", step: st.id, depth, along: dn > 0 ? 1 : -1 });
      continue;
    }
    // several figures made together: the face is the end of the one it stands over (its middle lies inside that sketch's box, along the plane), at that figure's depth
    const mid = pointBack(back, centreOf(face));
    figs.forEach((fig, i) => {
      const depth = depths[i]!;
      if (!Number.isFinite(depth) || !near(dot(n, faceAt), dot(n, pl.at) + depth) || !facesAsEnd(scene, st, depth, dn, face)) return;
      const box = footprintOf(scene, fig);
      if (box && ![0, 1, 2].every((k) => Math.abs(n[k]!) > 0.5 || (mid[k]! >= box.min[k]! - 1e-3 && mid[k]! <= box.max[k]! + 1e-3))) return;
      found.push({ kind: "depth", step: st.id, depth, along: dn > 0 ? 1 : -1, figure: i });
    });
  }
  const one = found.length === 1 ? found[0]! : null;
  return one && one.kind === "depth" && anothersOwn(scene, face, one.step) ? null : one;
}

/** The extruded circle whose wall this round face is, if exactly one is. */
function wallOfCircle(scene: Scene, c0: Curved, where0?: readonly Vec3[]): FaceEdit | null {
  const found: FaceEdit[] = [];
  const reach = new Map<Ref, (number | null)[] | null>();
  for (const st of scene.steps) {
    if (st.type !== "extrude" || !isLinked(st)) continue; // (an unlinked body is not changed through its sketch, `dec_sketch_body_link`)
    const back = bodyToSketch(scene, st);
    const c = curvedBack(back, c0), where = where0 && back !== NONE ? where0.map((q) => applyPoint(back, q)) : where0;
    for (const r0 of figureRefs(st)) {
      // a circle, or an arc of one that lines have cut into pieces (the wall of a piece is the circle's wall)
      const arc = scene.parts[r0];
      const ref = arc?.kind === "line" && arc.derived && arc.center ? Object.values(scene.parts).find((q) => q.kind === "circle" && q.center === arc.center && near(q.radius, c.radius))?.ref ?? r0 : r0;
      if (found.some((x) => x.kind === "radius" && x.circle === ref)) continue;
      const part = scene.parts[ref];
      if (part?.kind === "line" && part.center && ref === r0) { const a = arcWall(scene, r0, c, where); if (a && !found.some((x) => x.kind === "radius" && x.circle === a.circle)) found.push(a); continue; }
      if (part?.kind !== "circle") continue;
      const pl = part.plane ? scene.parts[part.plane] : undefined;
      const centre = scene.parts[part.center];
      if (!pl || pl.kind !== "plane" || centre?.kind !== "corner") continue;
      const n = normalOfPlane(pl);
      const axis: Vec3 = c.dir ?? (c.axis === 0 ? [1, 0, 0] : c.axis === 1 ? [0, 1, 0] : [0, 0, 1]); // (a turned body's wall has its axis as a direction, `in_209`)
      if (Math.abs(Math.abs(dot(n, axis)) - 1) > 1e-5 || !near(part.radius, c.radius, c.dir ? 2e-3 : undefined)) continue;
      const off = sub(centre.at, c.center);
      if (Math.hypot(...sub(off, scale(axis, dot(off, axis)))) > 2e-3) continue;
      const rel = scene.relations.find((r) => r.kind === "diameter" && r.parts.length === 1 && r.parts[0] === ref && r.locked !== false);
      found.push({ kind: "radius", circle: ref, radius: part.radius, convex: c.convex, ...(rel ? { diameter: rel.id } : {}) });
      // how far along its axis the step's solid reaches (for telling co-cylindrical circles apart, below)
      const d0 = figureDepths(st)[0], p0 = dot(n, pl.at);
      reach.set(ref, Number.isFinite(d0) && figuresOf(st).length === 1 ? [Math.min(p0, p0 + d0!), Math.max(p0, p0 + d0!), 0, c.lo, c.hi] : null);
    }
  }
  if (found.length === 1) return found[0]!;
  // circles of one radius and one axis (the first prism's, and the one drawn on its top that later cuts are bounded by) are all candidates: the wall is the one whose prism reaches over the whole wall (`in_2383`)
  const whole = found.filter((x) => { const r = x.kind === "radius" ? reach.get(x.circle) : null; return !!r && Number.isFinite(r[3]!) && r[3]! >= r[0]! - 1e-3 && r[4]! <= r[1]! + 1e-3; });
  return whole.length === 1 ? whole[0]! : null;
}

/** The sphere of a revolved circle (a ball made by turning a disc about its diameter): the circle whose radius and middle the sphere has, if exactly one is; its radius is the sphere's (`in_2196`). */
function sphereOfRevolve(scene: Scene, f: Extract<ReturnType<typeof faceOf>, object>): FaceEdit | null {
  if (!f.sphere || !f.radius) return null;
  const found: FaceEdit[] = [];
  for (const st of scene.steps) {
    if (st.type !== "revolve") continue;
    const back = bodyToSketch(scene, st);
    const at = pointBack(back, f.sphere);
    for (const r of st.parts) {
      const part = scene.parts[r];
      if (part?.kind !== "circle" || !near(part.radius, f.radius, 2e-3)) continue;
      const centre = scene.parts[part.center];
      if (centre?.kind !== "corner" || Math.hypot(...sub(centre.at, at)) > 2e-3 || found.some((x) => x.kind === "radius" && x.circle === r)) continue;
      const rel = scene.relations.find((q) => q.kind === "diameter" && q.parts.length === 1 && q.parts[0] === r && q.locked !== false);
      found.push({ kind: "radius", circle: r, radius: part.radius, convex: true, ...(rel ? { diameter: rel.id } : {}) });
    }
  }
  return found.length === 1 ? found[0]! : null;
}

/** The wall of an arc of an extruded sketch (its circle was cut into arcs by lines and is gone): the sketch's own arc this derived piece comes from, if it has the face's radius and axis. */
function arcWall(scene: Scene, piece: Ref, c: Curved, where?: readonly Vec3[]): Extract<FaceEdit, { kind: "radius" }> | null {
  const own = scene.parts[piece];
  const src = own?.kind === "line" && !own.derived ? own : scene.parts[`d/${piece.split("@")[1] ?? ""}`]; // (an arc of the sketch itself, or the piece of one that lines cut)
  if (src?.kind !== "line" || !src.center || src.derived) return null;
  const [a, ctr] = [scene.parts[src.a], scene.parts[src.center]];
  const pl = src.plane ? scene.parts[src.plane] : undefined;
  if (a?.kind !== "corner" || ctr?.kind !== "corner" || !pl || pl.kind !== "plane") return null;
  const radius = Math.hypot(...sub(a.at, ctr.at));
  const axis: Vec3 = c.dir ?? (c.axis === 0 ? [1, 0, 0] : c.axis === 1 ? [0, 1, 0] : [0, 0, 1]);
  const off = sub(ctr.at, c.center);
  if (!near(radius, c.radius, 2e-3) || Math.abs(Math.abs(dot(normalOfPlane(pl), axis)) - 1) > 1e-5 || Math.hypot(...sub(off, scale(axis, dot(off, axis)))) > 2e-3) return null;
  // the arcs of one circle (the tips of a gear's teeth) all have this radius and axis: it is the one whose span the face lies in (`in_257`)
  if (where && !where.every((q) => inSpan(src, a.at, ctr.at, normalOfPlane(pl), scene.parts[src.b], q))) return null;
  return { kind: "radius", circle: src.ref, radius, convex: c.convex, arc: true };
}
const wrap = (t: number) => ((t % TAU) + TAU) % TAU;
/** Whether the point `q` lies within the arc from corner `a` to its end, round `ctr` (seen along `n`): the angle it makes about the centre is within the arc's sweep. */
function inSpan(arc: Extract<Part, { kind: "line" }>, a: Vec3, ctr: Vec3, n: Vec3, end: Part | undefined, q: Vec3): boolean {
  if (end?.kind !== "corner") return true;
  const angle = (p: Vec3) => { const u = sub(a, ctr); const d = sub(p, ctr); return Math.atan2(dot(n, cross(u, d)), dot(u, d)); };
  const ccw = arc.ccw !== false;
  const sweep = ccw ? wrap(angle(end.at)) : wrap(-angle(end.at));
  if (sweep < 1e-9) return true; // (a whole circle)
  const t = ccw ? wrap(angle(q)) : wrap(-angle(q));
  return t <= sweep + 2e-3 || t >= TAU - 2e-3;
}

const faceOf = (scene: Scene, ref: Ref): Plane | null => { const p = scene.parts[ref]; return p?.kind === "plane" ? p : null; };

/** The end of a push / pull step that made this flat face (a prism that was added at an earlier face), if exactly one did. */
function endOfPrism(scene: Scene, face: Plane): FaceEdit | null {
  const nf = normalOfPlane(face);
  const found: FaceEdit[] = [];
  const owner = bodyOfPart(scene, face.ref), here = owner ? (scene.parts[owner] as { id?: string } | undefined)?.id : undefined; // (the body this face is of: a pull that says it was made on another body is not this face's, two bodies with tops level, `in_3037`, item 11)
  for (const st of scene.steps) {
    if (st.type !== "pushPull") continue;
    if (here && st.params.fbody !== undefined && String(st.params.fbody) !== here) continue;
    const n: Vec3 = [Number(st.params.nx), Number(st.params.ny), Number(st.params.nz)];
    const depth = Number(st.params.depth);
    const fd = Number(st.params.fd);
    if (![...n, depth, fd].every(Number.isFinite) || dot(n, nf) < 1 - 1e-6) continue;
    // (this face has been divided since that step's face was picked, so the step pulls every piece: a pull of this one piece is a step of its own, `dec_split_face_both_pieces`)
    const kept = st.params.fcuts;
    if (kept !== undefined && face.cuts?.some((op) => !String(kept).split(" ").includes(op))) continue;
    // (the pull says whose face it pulled: another face level with where it ended is not its end. Only where another face of this body still answers to that name: a pull on one of two bodies that stood in the same
    // place may hold the other body's name, `fbody`, and a name no face has says nothing)
    // (a moved cut may have given the step's name to another piece: what bounds the piece says which the step is on)
    const side = st.params.fside === undefined ? null : sameSide(String(st.params.fside), face.beside, String(st.params.fcuts ?? "").split(" ").filter(Boolean));
    if (side === "other") continue;
    if (side === null && st.params.fname !== undefined && face.stable) {
      const pulled = [String(st.params.fname), ...String(st.params.fothers ?? "").split(" ")];
      const answers = (p: Plane) => [p.stable, ...(p.stableOthers ?? []), ...(p.stableAlso ?? [])].some((x) => x !== undefined && pulled.includes(x));
      if (!answers(face) && Object.values(scene.parts).some((p) => p.kind === "plane" && p.origin === "body" && answers(p) && bodyOfPart(scene, p.ref) === owner)) continue;
    }
    if (near(dot(nf, face.at), fd + depth)) found.push({ kind: "stepDepth", step: st.id, depth });
  }
  return found.length === 1 ? found[0]! : null;
}

/** The step and the sketch line a flat face is the side of, as the kernel names it (`x_<step>:side:<line>`), or null for a face with another name or none. */
const SIDE_NAME = /^x_(s_\d+):side:(.+)$/;
/**
 * The side of an extruded sketch: its lines that lie in this face's plane, if they all belong to one extrusion. A face the kernel names is the side of the step in its own name and of no other
 * (`dec_sketch_body_link` rule 2: the face of a body that is not linked, or of another linked body, that merely lies in the same plane is not this sketch's side; a typed size on it changed the other body's
 * locked length, review of `in_3017`), and of the line in that name when the step has it. Only a face with no name at all is told by its plane alone.
 */
function sideOfSketch(scene: Scene, face: Plane): FaceEdit | null {
  const nf0 = normalOfPlane(face);
  let normal = nf0; // (the way the corners go, where the sketch is)
  const owners = new Set<string>();
  const corners = new Set<Ref>();
  const named = face.stable ? SIDE_NAME.exec(face.stable) : null;
  if (face.stable && !named) return null; // (a face another step made: the end of a pull, a cut's wall)
  for (const st of scene.steps) {
    if (st.type !== "extrude" || !isLinked(st)) continue; // (an unlinked body is not changed through its sketch, `dec_sketch_body_link`)
    if (named && st.id !== named[1]) continue;
    const back = bodyToSketch(scene, st);
    const nf = dirBack(back, nf0), d = dot(nf, pointBack(back, face.at));
    const refs = figureRefs(st);
    for (const ref of named && refs.includes(named[2] as Ref) ? [named[2] as Ref] : refs) {
      const l = scene.parts[ref];
      if (l?.kind !== "line" || l.center || l.bulge || l.spline || l.exact) continue;
      const [a, b] = [scene.parts[l.a], scene.parts[l.b]];
      if (a?.kind !== "corner" || b?.kind !== "corner" || !a.movable || !b.movable) continue;
      const pl = l.plane ? scene.parts[l.plane] : undefined;
      if (!pl || pl.kind !== "plane" || Math.abs(dot(normalOfPlane(pl), nf)) > 1e-6) continue; // the face stands on the sketch's plane
      if (near(dot(nf, a.at), d) && near(dot(nf, b.at), d)) { owners.add(st.id); corners.add(l.a); corners.add(l.b); normal = nf; }
    }
  }
  return owners.size === 1 ? { kind: "side", corners: [...corners], normal } : null;
}

/**
 * The locked lengths a side of a sketch is measured by: of each straight line that has one end on the side and runs along the side's normal (the two sides of a rectangle that meet it), the locked `length`
 * relation, with the way it changes when the side goes out (`grows`: 1 when the line's other end is behind the side, as it is for a figure the side bounds).
 */
function sideLengths(scene: Scene, edit: Extract<FaceEdit, { kind: "side" }>): { rel: Scene["relations"][number]; grows: 1 | -1 }[] {
  const on = new Set(edit.corners);
  const out: { rel: Scene["relations"][number]; grows: 1 | -1 }[] = [];
  for (const l of Object.values(scene.parts)) {
    if (l.kind !== "line" || l.origin !== "drawn" || l.center || l.bulge || l.spline || l.exact || on.has(l.a) === on.has(l.b)) continue;
    const [here, far] = [scene.parts[on.has(l.a) ? l.a : l.b], scene.parts[on.has(l.a) ? l.b : l.a]];
    if (here?.kind !== "corner" || far?.kind !== "corner") continue;
    const dir = sub(here.at, far.at), len = Math.hypot(...dir), along = dot(edit.normal, dir);
    if (len < 1e-9 || !near(Math.abs(along), len)) continue; // (a line that meets the side at a slant changes by another amount: it is left to the solver)
    const rel = scene.relations.find((r) => r.kind === "length" && r.parts.length === 1 && r.parts[0] === l.ref && r.value !== undefined && r.locked !== false);
    if (rel) out.push({ rel, grows: along > 0 ? 1 : -1 });
  }
  return out;
}
/**
 * A flat side of an extrusion linked to its sketch that the sketch cannot take a pull of: the kernel names the face as the side the extrusion made of one of its lines (`x_<step>:side:<line>`), the step is
 * linked, and there is no single straight line of one figure to move (`sideOfSketch`: an arc or a curve, corners that are not free; a line two linked extrusions share is moved for both, `sharedSideOf`, `in_3035`). The step, so that it can be said and
 * Unlink offered in place of a pull stacked on a body that is its sketch's output (`dec_sketch_body_link` rules 6 and 9, `in_3017`). Null for any other face.
 */
export function linkedSideHeld(scene: Scene, ref: Ref): string | null {
  const f = faceOf(scene, ref);
  if (!f || f.origin !== "body" || f.curved || f.rounded || !f.mesh) return null;
  const named = SIDE_NAME.exec(f.stable ?? "");
  const st = named ? scene.steps.find((x) => x.id === named[1]) : undefined;
  if (!st || st.type !== "extrude" || !isLinked(st) || isCopyBody(scene, ref)) return null;
  return faceEdit(scene, ref) ? null : st.id; // (a side its sketch takes, or the end of a pull that already stands on it, has its own edit)
}

/**
 * A flat side of a linked body whose sketch line other linked bodies are made from too (`in_3035`, the owner on row 8: "okay to move both bodies if they are linked, it just needs a message saying its linked and
 * offers to unlink"). The pull writes the line, so every body made from it follows. Gives the step the face is of (the one its name says, else the first that shares the line: Unlink is offered for it) and how many
 * other linked bodies change with it. Null when the face is no side of a sketch (`edit`) or nothing else shares the line.
 */
export function sharedSideOf(scene: Scene, edit: FaceEdit | null | undefined, stable: string | undefined): { step: string; others: number } | null {
  if (edit?.kind !== "side") return null;
  const on = new Set<Ref>(edit.corners);
  const sharing = scene.steps.filter((x) => x.type === "extrude" && isLinked(x) && figureRefs(x).some((r) => { const l = scene.parts[r]; return l?.kind === "line" && on.has(l.a) && on.has(l.b); }));
  if (sharing.length < 2) return null;
  const named = stable ? SIDE_NAME.exec(stable) : null;
  return { step: named && sharing.some((x) => x.id === named[1]) ? named[1]! : sharing[0]!.id, others: sharing.length - 1 };
}

/** The step that rounded or bevelled the edge this face is the fillet or chamfer of: the one whose size is the smallest extent of the face, if exactly one is. */
function edgeStep(scene: Scene, face: Plane): FaceEdit | null {
  const m = face.mesh;
  if (!m || m.length < 9) return null;
  const found: FaceEdit[] = [];
  const owner = bodyOfPart(scene, face.ref), onBody = owner ? (scene.parts[owner] as { id?: string } | undefined)?.id : undefined;
  const over: FaceEdit[] = []; // (steps that asked for more than the face is: a chamfer pulled past what the body has, which the kernel made as large as it could, `in_2014`)
  for (const st of scene.steps) {
    if (st.type !== "edgeMod") continue;
    // the face is measured where the step made it: the body may have been moved or turned since (`in_207`), which would otherwise stretch its box
    const back = inverse(laterMotion(scene.steps, scene.steps.indexOf(st), undefined, true, onBody)); // (not through a step of the whole model that leaves this face's body as it is, `leftAlone`, `in_3017` row 11)
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 2 < m.length; i += 3) { const q = applyPoint(back, [m[i]!, m[i + 1]!, m[i + 2]!]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, q[k]!); hi[k] = Math.max(hi[k]!, q[k]!); } }
    const size = Math.min(...[0, 1, 2].map((k) => hi[k]! - lo[k]!));
    const value = Number(st.params.value);
    const d2 = st.params.d2 !== undefined && String(st.params.face ?? "").split(",").length === 7 ? Number(st.params.d2) : NaN; // (a chamfer with two distances: the face is as narrow as the smaller, `in_2138`)
    const mode: "fillet" | "chamfer" = st.params.mode === "chamfer" ? "chamfer" : "fillet";
    const reach = Number.isFinite(d2) && d2 > 0 ? Math.min(value, d2) : value;
    const made: FaceEdit = { kind: "edgeSize", step: st.id, value, ...(Number.isFinite(d2) ? { d2 } : {}), mode };
    if (Number.isFinite(value) && face.stable?.startsWith(`x_${st.id}:`)) return made; // (a face the step itself made, flat or round, carries its name, `x_<step>:round:...` or `x_<step>:<rank>`: found by that, not by its extent, which is its distance only where the walls stand square to the axes, `in_2226`; two rounds of one size had none found, and a pull of the fillet made a ring about its axis, `in_3047`, item 12)
    // A wall that is a cylinder is found by its size only where it can be that round: a fillet's round along a straight edge has the fillet's own radius (less where it was asked for more than fits), and a chamfer makes no cylinder.
    // Without this a wall as tall as some fillet's size (a band of a hollow body's inner wall between two rounds) was taken for that fillet: its arrow and its choices showed up on the wall.
    const radius = /^CYL/i.test(face.rounded ?? "") && face.radius !== undefined ? face.radius * Math.hypot(...sub(applyPoint(back, [1, 0, 0]), applyPoint(back, [0, 0, 0]))) : null;
    if (radius !== null && (mode === "chamfer" || radius > value + 2e-3)) continue;
    if (Number.isFinite(value) && near(reach, size, 2e-3) && (radius === null || near(radius, value, 2e-3))) found.push(made);
    else if (Number.isFinite(value) && reach > size && size > 1e-6) over.push({ ...made, value: Number.isFinite(d2) && d2 > 0 ? value * (size / reach) : size, ...(Number.isFinite(d2) ? { d2: d2 * (size / reach) } : {}) });
  }
  // (a face no step fits by its size, and one step that asked for more: it is that step's, at the size it has, so it keeps its arrow)
  return found.length === 1 ? found[0]! : !found.length && over.length === 1 && !!face.rounded ? over[0]! : null;
}

const cornerMemo = new WeakMap<Plane, FaceEdit | null>();
/**
 * A corner patch, the face where rounds meet (a sphere, a torus or another surface that is neither flat nor a cylinder), is the corner of every round that touches it, not of one step alone
 * (`dec_corner_rounds_together`, `in_2367`, `in_2369`, `in_2375`): one number changes them all to the same size, which is also the corner the kernel makes best (equal rounds meeting). The rounds are the steps that
 * made the faces that touch the patch (they share a point of their meshes; each face is told its step as it is on its own, `edgeStep`), and, when the patch's own step is known, the steps its edges name a round of or
 * that name a round of it. The patch is found without its own size: a round saturated at a size its faces cannot take no longer has a face of that size. A step whose size is locked stays as it is. A cylinder (the
 * round of one straight edge) is not a corner: it changes its own step only.
 */
function cornerRounds(scene: Scene, face: Plane, own: FaceEdit | null): FaceEdit | null {
  if (!face.mesh || face.mesh.length < 9 || typeof face.rounded !== "string" || /^CYL/i.test(face.rounded)) return own;
  if (own && own.kind !== "edgeSize") return own;
  const memo = cornerMemo.get(face);
  if (memo !== undefined) return memo;
  const box = (m: readonly number[]) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i + 2 < m.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, m[i + k]!); hi[k] = Math.max(hi[k]!, m[i + k]!); } return { lo, hi }; };
  const tol = 1e-3;
  const mine = face.mesh, myBox = box(mine);
  const touches = (m: readonly number[]): boolean => {
    const b = box(m);
    if ([0, 1, 2].some((k) => b.lo[k]! > myBox.hi[k]! + tol || b.hi[k]! < myBox.lo[k]! - tol)) return false;
    for (let i = 0; i + 2 < m.length; i += 3) for (let j = 0; j + 2 < mine.length; j += 3) if (Math.abs(m[i]! - mine[j]!) < tol && Math.abs(m[i + 1]! - mine[j + 1]!) < tol && Math.abs(m[i + 2]! - mine[j + 2]!) < tol) return true;
    return false;
  };
  const steps = new Map<string, { value: number; d2?: number; mode?: "fillet" | "chamfer" }>();
  const take = (id: string | undefined): void => {
    if (!id || steps.has(id)) return;
    const st = scene.steps.find((x) => x.id === id && x.type === "edgeMod");
    const value = Number(st?.params.value);
    if (!st || !(value > 0) || Number(st.params.locked) === 1) return;
    const d2 = st.params.d2 !== undefined ? Number(st.params.d2) : NaN;
    steps.set(id, { value, ...(Number.isFinite(d2) ? { d2 } : {}), mode: st.params.mode === "chamfer" ? "chamfer" : "fillet" });
  };
  if (own?.kind === "edgeSize") {
    take(own.step);
    // what the patch's own step says: an edge along another round, and the steps that run along a round of this one
    const named = (text: unknown): string[] => [...String(text ?? "").matchAll(/x_(s_\d+):round/g)].map((m) => m[1]!);
    for (const id of named(scene.steps.find((x) => x.id === own.step)?.params.enames)) take(id);
    for (const st of scene.steps) if (st.type === "edgeMod" && named(st.params.enames).includes(own.step)) take(st.id);
  }
  // the steps of the faces that touch the patch
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "plane" || p.origin !== "body" || p === face || !p.mesh || p.curved || !(p.rounded || p.stable?.includes(":round"))) {
      if (!(p.kind === "plane" && p.origin === "body" && p !== face && p.mesh && !p.curved && !p.rounded)) continue; // (a flat face: a chamfer's, found by its size below)
    }
    if (!touches(p.mesh!)) continue;
    const made = /^x_(s_\d+):/.exec(p.stable ?? ""); // a face the round step itself made (a flat piece of a corner made in regions)
    if (made && scene.steps.find((x) => x.id === made[1])?.type === "edgeMod") take(made[1]);
    const e = p.rounded || p.stable?.includes(":round") || normalOfPlane(p).every((v) => Math.abs(v) < 0.9999) ? edgeStep(scene, p) : null;
    if (e?.kind === "edgeSize") take(e.step);
  }
  if (!steps.size) { cornerMemo.set(face, own); return own; }
  const ids = [...steps.keys()];
  const primary = own?.kind === "edgeSize" && steps.has(own.step) ? own.step : ids.reduce((b, id) => (steps.get(id)!.value > steps.get(b)!.value ? id : b), ids[0]!);
  const p0 = steps.get(primary)!;
  const also = ids.filter((id) => id !== primary).map((id) => ({ step: id, value: steps.get(id)!.value, ...(steps.get(id)!.d2 !== undefined ? { d2: steps.get(id)!.d2! } : {}) }));
  const made: FaceEdit = { kind: "edgeSize", step: primary, value: p0.value, ...(p0.d2 !== undefined ? { d2: p0.d2 } : {}), mode: p0.mode ?? "fillet", ...(also.length ? { also } : {}) };
  cornerMemo.set(face, made);
  return made;
}

/** What editing this face of the body would change, or null when the step that made it cannot be told (then a prism is added, as before). */
/** The sphere solid whose ball this is: the one step with this middle and size. */
function ballOfSolid(scene: Scene, centre: Vec3, radius: number): FaceEdit | null {
  const found: FaceEdit[] = [];
  for (const st of scene.steps) {
    if (st.type !== "solid" || st.params.shape !== "sphere" || isSuppressed(st)) continue;
    const p = st.params, d = Number(p.base), n: Vec3 = [Number(p.nx), Number(p.ny), Number(p.nz)], at: Vec3 = [Number(p.ox), Number(p.oy), Number(p.oz)];
    if (Math.abs(d / 2 - radius) < 1e-3 && Math.hypot(at[0] + n[0] * radius - centre[0], at[1] + n[1] * radius - centre[1], at[2] + n[2] * radius - centre[2]) < 1e-3) found.push({ kind: "solidSize", step: st.id, diameter: d, at, n });
  }
  return found.length === 1 ? found[0]! : null;
}
export function faceEdit(scene: Scene, ref: Ref): FaceEdit | null {
  const f = faceOf(scene, ref);
  if (!f || f.origin !== "body") return null;
  const pts = (): Vec3[] => { const m = f.mesh ?? []; const out: Vec3[] = []; for (let i = 0; i + 2 < m.length; i += 3) out.push([m[i]!, m[i + 1]!, m[i + 2]!]); return out; };
  // A body that is a copy of its own (pasted, or a repeat made independent: an import step holds its shape, `in_2685`) has no extrusion, prism or sketch behind its faces. Its faces lie where the original's do, so the
  // original's step was found by the geometry alone and a size typed on the copy changed the original (`in_2689`, `multi-copy-face-edit-changes-original`): the pull is a step of its own on the copy instead. A fillet
  // or chamfer made on the copy afterwards is its own step and is still found.
  const copy = isCopyBody(scene, ref);
  if (f.rounded === "SPHERE" && f.sphere && f.radius) { const ball = ballOfSolid(scene, f.sphere, f.radius); if (ball) return ball; }
  if (f.curved) return copy ? null : wallOfCircle(scene, f.curved, f.mesh ? pts() : undefined);
  // (a round face that a fillet or chamfer made, by its lasting name, is that step's whatever its radius and axis are: a post of the same size on the same line is not it, `in_3047`, item 12)
  const roundOf = f.rounded && f.stable ? /^x_(s_\d+):/.exec(f.stable) : null;
  const madeByRound = !!roundOf && scene.steps.some((x) => x.id === roundOf[1] && x.type === "edgeMod");
  if (f.rounded && madeByRound) return cornerRounds(scene, f, edgeStep(scene, f));
  if (f.rounded) return (!copy && f.round && f.radius ? wallOfCircle(scene, { ...f.round, radius: f.radius, lo: 0, hi: 0 }, f.mesh ? pts() : undefined) : null) ?? (!copy && f.rounded === "SPHERE" ? sphereOfRevolve(scene, f) : null) ?? cornerRounds(scene, f, edgeStep(scene, f)); // (a piece of a round wall, else a fillet or chamfer, with the rounds that meet at it when it is a corner patch)
  if (!f.mesh) return null;
  const n = normalOfPlane(f);
  const diagonal = n.every((v) => Math.abs(v) < 0.9999);
  return (copy ? null : endOfExtrusion(scene, f) ?? endOfPrism(scene, f) ?? sideOfSketch(scene, f)) ?? (diagonal ? edgeStep(scene, f) : null);
}
/**
 * The face a hole of the Fastener tool is about to be cut into, as a record the hole keeps so that it stays on it (`dec_fastener_holes_follow_face`): the end of an extrusion or of a push / pull, the face in an
 * extrusion's sketch plane, or a side standing on a sketch line. Null when the step behind the face cannot be told, and the hole then stays where it is cut.
 */
export function hostOfFace(scene: Scene, ref: Ref): HostRecord | null {
  const f = faceOf(scene, ref);
  if (!f || f.origin !== "body" || f.curved || f.rounded || !f.mesh || isCopyBody(scene, ref)) return null;
  const edit = faceEdit(scene, ref);
  const body = bodyOfPart(scene, ref), id = body ? (scene.parts[body] as { id?: string } | undefined)?.id : undefined;
  const nf = normalOfPlane(f);
  let rec: HostRecord | null = null;
  if (edit?.kind === "depth") rec = { id: edit.step, kind: "end", fig: edit.figure ?? 0, s: edit.along };
  else if (edit?.kind === "stepDepth") rec = { id: edit.step, kind: "prism" };
  else if (edit?.kind === "side") rec = edit.corners.length >= 2 ? { id: "", kind: "side", c: [edit.corners[0]!, edit.corners[1]!], n: edit.normal } : null;
  const holds = (r: HostRecord): HostRecord | null => {
    const at = hostFrame(scene, r);
    return at && dot(at.n, nf) > 1 - 1e-6 && near(dot(at.n, sub(f.at, at.o)), 0) ? { ...r, ...(id ? { body: id } : {}), f: at } : null;
  };
  const first = rec && rec.kind !== "side" ? holds({ ...rec, ...(id ? { body: id } : {}) }) : null;
  // (of a push / pull's end its name is kept too: the face it stands on may move, which its own numbers do not say)
  if (first) return first.kind === "prism" && f.stable ? { ...first, face: f.stable, ...sideRecord(f) } : first;
  // a side is the side of the extrusion whose sketch has the line; the face in a sketch plane is found by the plane and the sketch it stands over. Where two extrusions could equally have made the face (two pieces
  // of one height), its name says which; the ends are looked for only in a step the name says
  const named = /^x_(s_\d+):/.exec(f.stable ?? "")?.[1];
  const made = scene.steps.some((x) => x.id === named && x.type === "extrude") ? named : undefined;
  const found: HostRecord[] = [];
  for (const st of scene.steps) {
    if (st.type !== "extrude" || (made && st.id !== made)) continue;
    if (rec?.kind === "side") { const refs = figureRefs(st); if (refs.some((r) => { const l = scene.parts[r]; return l?.kind === "line" && rec!.c!.includes(l.a) && rec!.c!.includes(l.b); })) found.push({ ...rec, id: st.id }); continue; }
    figuresOf(st).forEach((fig, i) => {
      const pl = scene.parts[scene.parts[fig.outer[0] ?? ("" as Ref)]?.plane ?? ("" as Ref)];
      const depth = figureDepths(st)[i]!;
      if (pl?.kind !== "plane" || !(Math.abs(depth) > 0)) return;
      const back = bodyToSketch(scene, st), np = normalOfPlane(pl), mid = pointBack(back, centreOf(f));
      const out = dot(dirBack(back, nf), np);
      if (Math.abs(out) < 1 - 1e-6) return;
      const box = footprintOf(scene, fig);
      if (box && ![0, 1, 2].every((k) => Math.abs(np[k]!) > 0.5 || (mid[k]! >= box.min[k]! - 1e-3 && mid[k]! <= box.max[k]! + 1e-3))) return;
      const side = out > 0 ? 1 : -1, at = dot(np, sub(mid, pl.at)), both = Number(st.params.both ?? 0) === 1;
      if (!both && near(at, 0) && side === (depth > 0 ? -1 : 1)) found.push({ id: st.id, kind: "start", s: side });
      else if (made && near(at, depth)) found.push({ id: st.id, kind: "end", fig: i, s: side });
      else if (made && both && near(at, -depth)) found.push({ id: st.id, kind: "end", fig: i, s: side, back: 1 });
    });
  }
  const ok = found.flatMap((r) => holds({ ...r, ...(id ? { body: id } : {}) }) ?? []);
  return ok.length === 1 ? ok[0]! : null;
}

/** What a record that keeps a face's name keeps of which piece of a divided face it is (`dec_split_face_both_pieces`). */
const sideRecord = (f: Plane): { side?: string; cuts?: string[] } => (f.beside ? { side: f.beside, cuts: f.cuts ?? [] } : {});

/**
 * The same for a face the steps behind it say nothing of (of a revolve, a loft, a sweep, a shell, a round wall): the record keeps the face's lasting name, which is read and never made here, and the point of the
 * face the hole is at (`mouth`, `out` the way out of the body there). Null for a face with no name.
 */
export function namedHost(scene: Scene, ref: Ref, mouth: Vec3, out: Vec3): HostRecord | null {
  const f = scene.parts[ref];
  if (f?.kind === "plane" && f.origin === "body" && f.rounded) return filletHost(scene, ref, mouth, out);
  if (f?.kind !== "plane" || f.origin !== "body" || !f.stable) return null;
  const body = bodyOfPart(scene, ref), id = body ? (scene.parts[body] as { id?: string } | undefined)?.id : undefined;
  const of = { id: "", kind: "face" as const, face: f.stable, ...sideRecord(f), ...(id ? { body: id } : {}) };
  const n = normalize(out);
  if (f.curved) {
    const axis: Vec3 = f.curved.dir ? normalize(f.curved.dir) : [0, 1, 2].map((k) => (k === f.curved!.axis ? 1 : 0)) as unknown as Vec3;
    const along = dot(sub(mouth, f.curved.center), axis);
    const foot = [0, 1, 2].map((k) => f.curved!.center[k]! + axis[k]! * along) as unknown as Vec3;
    const radial = sub(mouth, foot), r = length(radial);
    if (Math.abs(r - f.curved.radius) > 1e-3 || Math.abs(Math.abs(dot(radial, n)) - r) > 1e-6 * r) return null;
    return { ...of, f: { o: foot, u: axis, n, k: 1, r: dot(radial, n) > 0 ? f.curved.radius : -f.curved.radius } };
  }
  if (dot(normalOfPlane(f), n) < 1 - 1e-6 || Math.abs(dot(n, sub(mouth, f.at))) > 1e-3) return null;
  const t = turnOf(scene, f.stable, n, mouth);
  return { ...of, f: { o: mouth, u: normalize(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), n, k: 1, ...(t ? { t } : {}) } };
}
/** What turns this flat face when a number of its step changes: the angle of the revolve it ends, or the section's sketch plane of the loft it ends. The name is only read. */
function turnOf(scene: Scene, name: string, n: Vec3, at: Vec3): Turn | undefined {
  const st = scene.steps.find((x) => name.startsWith(`x_${x.id}:`));
  if (st?.type === "revolve") {
    const p: Vec3 = [Number(st.params.ax), Number(st.params.ay), Number(st.params.az)], d = normalize([Number(st.params.dx), Number(st.params.dy), Number(st.params.dz)]);
    // (an end of a part turn: a flat face with the axis lying in it; the step's numbers are as it was made, so no move of the body since is allowed)
    const moved = scene.steps.slice(scene.steps.indexOf(st) + 1).some((x) => x.type === "move" || x.type === "rotate" || x.type === "scale");
    return !moved && Math.abs(Number(st.params.angle)) < 360 && near(dot(n, d), 0) && near(dot(n, sub(p, at)), 0) ? { rev: st.id, a: Number(st.params.angle) } : undefined;
  }
  if (st?.type !== "loft") return undefined;
  for (const ref of figureRefs(st)) { // (the one section whose plane the face lies in)
    const drawn = scene.parts[ref], pl = drawn?.plane ? scene.parts[drawn.plane] : undefined;
    if (pl?.kind === "plane" && Math.abs(dot(normalOfPlane(pl), n)) > 1 - 1e-6 && near(dot(n, sub(pl.at, at)), 0)) return { pl: ref, at: pl.at, u: pl.u, n: normalOfPlane(pl) };
  }
  return undefined;
}
/** The record of a hole on a fillet: the step that made it and the two flat faces it is rounded between, each found the way a hole on it would be. Null when those cannot be told. */
function filletHost(scene: Scene, ref: Ref, mouth: Vec3, out: Vec3): HostRecord | null {
  const f = scene.parts[ref];
  if (f?.kind !== "plane" || !f.mesh || !f.round || !f.radius) return null;
  const edit = faceEdit(scene, ref);
  if (edit?.kind !== "edgeSize" || (edit.mode ?? "fillet") !== "fillet" || edit.also?.length || edit.d2 !== undefined) return null;
  const c = f.round.center, axis: Vec3 = f.round.dir ? normalize(f.round.dir) : [0, 1, 2].map((k) => (k === f.round!.axis ? 1 : 0)) as unknown as Vec3;
  const radialAt = (p: Vec3): Vec3 => { const d = sub(p, c); return sub(d, scale(axis, dot(d, axis))); };
  const radial = radialAt(mouth), n = normalize(out), r = f.radius, way = f.round.convex ? 1 : -1;
  if (Math.abs(length(radial) - r) > 1e-3 || Math.abs(Math.abs(dot(radial, n)) - length(radial)) > 1e-4) return null;
  const m = f.mesh, ends: Vec3[] = [];
  for (let i = 0; i + 2 < m.length; i += 3) ends.push(normalize(radialAt([m[i]!, m[i + 1]!, m[i + 2]!])));
  const body = bodyOfPart(scene, ref), id = body ? (scene.parts[body] as { id?: string } | undefined)?.id : undefined;
  const walls: HostRecord[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "plane" || p.origin !== "body" || p.curved || p.rounded || p.round || !p.mesh || bodyOfPart(scene, p.ref) !== body) continue;
    const pn = normalOfPlane(p);
    if (!near(dot(pn, axis), 0) || Math.abs(dot(pn, sub(p.at, c)) - way * r) > 1e-3 || !ends.some((e) => dot(e, scale(pn, way)) > 1 - 1e-4) || walls.some((w) => dot(w.f!.n, pn) > 1 - 1e-6)) continue;
    const rec = hostOfFace(scene, p.ref);
    if (rec) walls.push(rec);
  }
  if (walls.length !== 2) return null;
  const foot = add(c, scale(axis, dot(sub(mouth, c), axis)));
  return { id: edit.step, kind: "fillet", walls: [walls[0]!, walls[1]!], ...(id ? { body: id } : {}), f: { o: foot, u: axis, n, k: 1, r: dot(radial, n) > 0 ? r : -r } };
}

/** Whether the body this part is of was brought in whole by an import step (a file, a pasted copy, the copies of a repeat made independent): no step of the history made its faces one by one. */
function isCopyBody(scene: Scene, ref: Ref): boolean {
  const b = bodyOfPart(scene, ref);
  const id = (b ? (scene.parts[b] as { id?: string } | undefined)?.id : undefined) ?? "";
  const step = id.replace(/^x_/, "").replace(/\.\d+$/, "");
  const st = id.startsWith("x_") ? scene.steps.find((x) => x.id === step) : undefined;
  return st?.type === "solid" || st?.type === "import" || st?.type === "importMesh";
}

/** The command that moves the face by `v` along its outward normal (a negative `v` pushes it in), or null when that is no size at all. */
export function editCommand(scene: Scene, edit: FaceEdit, v: number, mode?: "fillet" | "chamfer", typed = false): Command | null {
  if (edit.kind === "stepDepth") {
    const depth = edit.depth + v;
    // pulled all the way back to nothing: it is a sketch again, the step that extruded it goes and the drawing stays (`in_387`)
    return Math.abs(depth) < 1e-6 ? { type: "removeStep", id: edit.step } : { type: "setStepParams", id: edit.step, params: { depth: Math.round(depth * 1e6) / 1e6 } };
  }
  if (edit.kind === "solidSize") {
    const d = Math.round((edit.diameter + 2 * v) * 1e6) / 1e6, back = (edit.diameter - d) / 2, r = (x: number): number => Math.round(x * 1e9) / 1e9 + 0;
    if (!(d > 1e-6)) return null;
    return { type: "setStepParams", id: edit.step, params: { base: d, ox: r(edit.at[0] + edit.n[0] * back), oy: r(edit.at[1] + edit.n[1] * back), oz: r(edit.at[2] + edit.n[2] * back) } };
  }
  if (edit.kind === "edgeSize") {
    const value = Math.round((edit.value - v) * 1e6) / 1e6;
    // pulled all the way back to nothing: there is no fillet or chamfer any more, the step that made it goes
    if (!(value > 1e-6)) return edit.also?.length ? { type: "batch", commands: [edit.step, ...edit.also.map((o) => o.step)].map((id): Command => ({ type: "removeStep", id })) } : { type: "removeStep", id: edit.step };
    // (a chamfer of two distances keeps the way its two relate: both change together; the kind can be swapped, `in_2138`: a fillet has no second distance, so the face that said it is let go)
    const was = edit.mode ?? "fillet", now = mode ?? was;
    const params: Record<string, number | string> = { value };
    if (edit.d2 !== undefined && edit.value > 0) params.d2 = Math.round(edit.d2 * (value / edit.value) * 1e6) / 1e6;
    if (now !== was) params.mode = now;
    if (now === "fillet" && edit.d2 !== undefined) params.face = "";
    const first: Command = { type: "setStepParams", id: edit.step, params };
    if (!edit.also?.length) return first;
    // the rounds that meet at a corner patch change with it, to the same size (`dec_corner_rounds_together`)
    const rest = edit.also.map((o): Command => {
      const p: Record<string, number | string> = { value };
      if (o.d2 !== undefined && o.value > 0) p.d2 = Math.round(o.d2 * (value / o.value) * 1e6) / 1e6;
      if (now !== was) p.mode = now;
      return { type: "setStepParams", id: o.step, params: p };
    });
    return { type: "batch", commands: [first, ...rest] };
  }
  if (edit.kind === "side") {
    const nf = edit.normal;
    const moved = new Set(edit.corners);
    // A number typed on the side of a body linked to its sketch is an edit of the sketch's own number (`dec_sketch_body_link` rule 6: one dimension, two bubbles; typing it is no violation of its lock): the locked
    // lengths of the lines that run from this side straight back into the figure take the new size in the same command, and the corners are moved as well, so it is this side that goes and not the one across.
    // Pulled by its arrow the lengths are left alone, and a locked one puts the corners back: refused, the constraint flashing (`in_208`). Before, the side of a linked box with typed sizes stacked a pull and the
    // sketch kept its length (`in_2991` row 8, `in_3017`).
    const numbers: Command[] = typed ? sideLengths(scene, edit).map(({ rel, grows }): Command => ({ type: "setRelationValue", id: rel.id, value: Math.round((rel.value! + grows * v) * 1e6) / 1e6, locked: true })) : [];
    if (numbers.some((c) => c.type === "setRelationValue" && !(c.value > 1e-6))) return null;
    const moves = edit.corners.flatMap((ref): Command[] => {
      const c = scene.parts[ref];
      if (c?.kind !== "corner") return [];
      // the side keeps the sides next to it and they are extended or cut to meet it (a hexagon stays a hexagon, only bigger): the new corner is where the next side's line meets the moved side. If there is no single straight
      // side to go along (an arc, a corner of three lines) the corner just moves along the face's normal
      const others = Object.values(scene.parts).filter((p): p is Extract<typeof p, { kind: "line" }> => p.kind === "line" && p.origin === "drawn" && (p.a === ref || p.b === ref) && !(moved.has(p.a) && moved.has(p.b)));
      const o = others.length === 1 && !others[0]!.center && !others[0]!.bulge && !others[0]!.spline && !others[0]!.exact ? others[0]! : null;
      const far = o ? scene.parts[o.a === ref ? o.b : o.a] : null;
      if (o && far?.kind === "corner") {
        const dir: Vec3 = [far.at[0] - c.at[0], far.at[1] - c.at[1], far.at[2] - c.at[2]];
        const along = dot(nf, dir);
        const len = Math.hypot(...dir);
        if (len > 1e-9 && Math.abs(along) / len > 1e-3) {
          const t = v / along; // c + t * dir is where the line from this corner to the next one is cut by the moved side
          return [{ type: "movePart", ref, to: [c.at[0] + dir[0] * t, c.at[1] + dir[1] * t, c.at[2] + dir[2] * t] }];
        }
      }
      return [{ type: "movePart", ref, to: [c.at[0] + nf[0] * v, c.at[1] + nf[1] * v, c.at[2] + nf[2] * v] }];
    });
    // an arc next to the moved side keeps its two ends the same distance from its middle (that is what an arc is): its middle goes to the nearest point on the middle line of its new chord, so the arc just
    // changes size and span instead of the sketch pushing the corner back (`in_227`)
    // the corners that sit on the same spot as a moved one (the end of an arc, of another line, that meets it there: nothing joins them but where they are) go with it, or the sketch would come apart (`in_229`)
    for (const m of [...moves]) {
      if (m.type !== "movePart") continue;
      const here = scene.parts[m.ref];
      if (here?.kind !== "corner") continue;
      for (const q of Object.values(scene.parts)) if (q.kind === "corner" && q.origin === "drawn" && q.movable && q.ref !== m.ref && q.plane === here.plane && !moved.has(q.ref) && Math.hypot(q.at[0] - here.at[0], q.at[1] - here.at[1], q.at[2] - here.at[2]) < 1e-4 && !moves.some((x) => x.type === "movePart" && x.ref === q.ref)) moves.push({ type: "movePart", ref: q.ref, to: m.to });
    }
    const to = new Map<Ref, Vec3>(moves.flatMap((m) => (m.type === "movePart" ? [[m.ref, m.to] as const] : [])));
    const centres = new Map<Ref, Vec3>();
    for (const l of Object.values(scene.parts)) {
      if (l.kind !== "line" || l.origin !== "drawn" || !l.center || l.bulge || (!to.has(l.a) && !to.has(l.b)) || to.has(l.center) || centres.has(l.center)) continue;
      const [ca, cb, cc, pl] = [scene.parts[l.a], scene.parts[l.b], scene.parts[l.center], l.plane ? scene.parts[l.plane] : undefined];
      if (ca?.kind !== "corner" || cb?.kind !== "corner" || cc?.kind !== "corner" || pl?.kind !== "plane" || !cc.movable) continue;
      const [a, b] = [to.get(l.a) ?? ca.at, to.get(l.b) ?? cb.at];
      const chord = sub(b, a);
      if (Math.hypot(...chord) < 1e-9) continue;
      const bis = normalize(cross(normalOfPlane(pl), chord)); // (across the chord, in the sketch's plane)
      const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const t = dot(sub(cc.at, mid), bis);
      const at: Vec3 = [mid[0] + bis[0] * t, mid[1] + bis[1] * t, mid[2] + bis[2] * t];
      if (Math.hypot(...sub(at, cc.at)) > 1e-9) centres.set(l.center, at);
    }
    for (const [ref, at] of centres) moves.push({ type: "movePart", ref, to: at });
    // the face's normal is the kernel's, a few digits only: what it moves a corner by must not take it off the sketch's plane (a corner a micrometre off it is not in the drawing any more, and a step made from it
    // loses its shape: "select lines to extrude", `in_231`)
    for (const m of moves) {
      if (m.type !== "movePart") continue;
      const c = scene.parts[m.ref];
      const pl = c?.kind === "corner" && c.plane ? scene.parts[c.plane] : undefined;
      if (pl?.kind !== "plane") continue;
      const n = normalOfPlane(pl);
      const off = dot(sub(m.to, pl.at), n);
      m.to = [m.to[0] - n[0] * off, m.to[1] - n[1] * off, m.to[2] - n[2] * off];
    }
    // lines tangent to arcs: the arcs' sizes follow the side, as the solver finds them, and the figure is left exactly closed (it is the solver's answer, not the guess above, which stays when the solver finds none)
    if (moves.length && scene.relations.some((r) => r.kind === "tangent")) {
      const first = apply(scene, { type: "batch", commands: moves });
      const settled = first.ok ? solvedMoves(scene, first.value) : null;
      if (settled?.length) return { type: "batch", commands: [...numbers, ...settled] };
    }
    return moves.length ? { type: "batch", commands: [...numbers, ...moves] } : null;
  }
  if (edit.kind === "depth") {
    const depth = Math.round((edit.depth + v * edit.along) * 1e6) / 1e6;
    const st = scene.steps.find((x) => x.id === edit.step);
    if (Math.abs(depth) < 1e-6) return edit.figure === undefined && st ? { type: "removeStep", id: edit.step } : null; // (a lone extrusion taken back to nothing is a sketch again, `in_387`; one of several made together is not removed)
    if (edit.figure === undefined || !st) return { type: "setStepParams", id: edit.step, params: { depth } };
    // one of several figures made together: its depth changes and the others keep theirs, each written down for itself (`in_351`)
    const depths = figureDepths(st);
    depths[edit.figure] = depth;
    return { type: "setStepParams", id: edit.step, params: { depth: depths[0]!, alsoDepth: depths.slice(1).join("|") } };
  }
  const radius = Math.round((edit.radius + (edit.convex ? v : -v)) * 1e6) / 1e6;
  if (!(radius > 1e-6)) return null;
  if (edit.arc) return arcRadiusCommand(scene, edit.circle, radius);
  return edit.diameter ? { type: "setRelationValue", id: edit.diameter, value: 2 * radius, locked: true } : { type: "setRadius", ref: edit.circle, radius };
}

/**
 * The corners of drawn figures that sit on the same spot (the end of a line and the end of an arc that meet there: nothing but where they are joins them). A line tangent to an arc touches it at one point, and
 * "on the line" and "on the circle" at once is a double root for the solver: it leaves such a pair a hair apart (2e-5), which is enough for a step made from the sketch to lose its shape. They are put back on
 * one spot after solving (`in_231`).
 */
function partnerGroups(scene: Scene): Ref[][] {
  const cs = Object.values(scene.parts).filter((p): p is Extract<typeof p, { kind: "corner" }> => p.kind === "corner" && p.origin === "drawn" && p.movable && !!p.plane);
  const out: Ref[][] = [];
  const seen = new Set<Ref>();
  for (const c of cs) {
    if (seen.has(c.ref)) continue;
    const g = cs.filter((q) => !seen.has(q.ref) && q.plane === c.plane && Math.hypot(...sub(q.at, c.at)) < 1e-4).map((q) => q.ref);
    for (const r of g) seen.add(r);
    if (g.length > 1) out.push(g);
  }
  return out;
}
/** The moves that take `scene` to what the solver makes of `start` (a scene with the edit made): the partners kept together, and settled by solving again. Null if the solver finds a conflict. */
function solvedMoves(scene: Scene, start: Scene): Command[] | null {
  const groups = partnerGroups(scene);
  let cur = start;
  for (let i = 0; i < 3; i++) {
    const sv = solveScene(cur);
    if (sv.planes.some((p) => p.status === "conflict")) return null;
    cur = sv.scene;
    for (const g of groups) {
      const first = cur.parts[g[0]!];
      if (first?.kind !== "corner") continue;
      for (const r of g.slice(1)) { const q = cur.parts[r]; if (q?.kind === "corner" && Math.hypot(...sub(q.at, first.at)) > 0) { const m = apply(cur, { type: "movePart", ref: r, to: first.at }); if (m.ok) cur = m.value; } }
    }
  }
  const moves: Command[] = [];
  for (const q of Object.values(scene.parts)) {
    if (q.origin !== "drawn" || !q.movable) continue;
    const w = cur.parts[q.ref];
    if (q.kind === "corner" && w?.kind === "corner" && Math.hypot(...sub(w.at, q.at)) > 1e-12) moves.push({ type: "movePart", ref: q.ref, to: w.at });
    else if (q.kind === "circle" && w?.kind === "circle" && Math.abs(w.radius - q.radius) > 1e-12) moves.push({ type: "setRadius", ref: q.ref, radius: w.radius });
  }
  return moves;
}

/** A new radius for an arc whose circle is gone: both ends slide along the lines they are on to the new radius about the same middle (the arc keeps its lines, `in_209`). Null if a line does not reach that radius. */
function arcCommand(scene: Scene, arc: Ref, radius: number): Command | null {
  const l = scene.parts[arc];
  if (l?.kind !== "line" || !l.center) return null;
  const ctr = scene.parts[l.center];
  if (ctr?.kind !== "corner") return null;
  const moves: Command[] = [];
  for (const endRef of [l.a, l.b]) {
    const end = scene.parts[endRef];
    const rel = scene.relations.find((r) => r.kind === "onLine" && r.parts[0] === endRef);
    // the line the end slides along: the one it is put on, or a straight side of the sketch that ends there
    const line = rel ? scene.parts[rel.parts[1]!] : Object.values(scene.parts).find((q) => q.kind === "line" && q.origin === "drawn" && !q.center && !q.bulge && !q.spline && (q.a === endRef || q.b === endRef));
    const [p, q] = line?.kind === "line" ? [scene.parts[line.a], scene.parts[line.b]] : [];
    if (end?.kind !== "corner" || p?.kind !== "corner" || q?.kind !== "corner") return null;
    const d = sub(q.at, p.at);
    const f = sub(p.at, ctr.at);
    const A = dot(d, d), B = 2 * dot(f, d), C = dot(f, f) - radius * radius;
    const disc = B * B - 4 * A * C;
    if (A < 1e-12 || disc < 0) return null;
    const ts = [(-B - Math.sqrt(disc)) / (2 * A), (-B + Math.sqrt(disc)) / (2 * A)];
    const at = ts.map((t): Vec3 => [p.at[0] + d[0] * t, p.at[1] + d[1] * t, p.at[2] + d[2] * t]);
    const best = at.reduce((x, y) => (Math.hypot(...sub(y, end.at)) < Math.hypot(...sub(x, end.at)) ? y : x));
    // the corners that sit on the same spot (the ends of the lines that meet the arc there) go with it, or the sketch would come apart
    for (const q of Object.values(scene.parts)) if (q.kind === "corner" && q.origin === "drawn" && q.movable && Math.hypot(...sub(q.at, end.at)) < 1e-4) moves.push({ type: "movePart", ref: q.ref, to: best });
  }
  return { type: "batch", commands: moves };
}

/**
 * A new radius for an arc whose circle is gone (`in_229`). If lines are tangent to the arc the radius is asked of the solver (with a radius that is not kept afterwards), and what it moves is moved: the
 * lines turn to stay tangent and the other arcs and circles they touch change size, as when a tangent line is moved. Else, or if the solver cannot, the ends slide along their lines (`arcCommand`).
 */
export function arcRadiusCommand(scene: Scene, arc: Ref, radius: number): Command | null {
  if (isTangentArc(scene, arc)) {
    const added = apply(scene, { type: "addRelation", relation: { id: nextId(scene, "r"), kind: "radius", parts: [arc], value: radius, locked: true } });
    if (added.ok) {
      const moves = solvedMoves(scene, added.value);
      if (moves?.length) return { type: "batch", commands: moves };
    }
    return null; // (the lines cannot stay tangent at that radius: the arc is not changed in a way that lets go of them)
  }
  return arcCommand(scene, arc, radius);
}

/** Whether a line is tangent to this arc (or circle): its radius is then changed by the solver, so the lines stay tangent (`in_229`). */
export const isTangentArc = (scene: Scene, arc: Ref): boolean => scene.relations.some((r) => r.kind === "tangent" && r.parts.includes(arc));

/**
 * The figure a face of the body comes from, when moving or turning that figure is what moving or turning the face means (`in_405`): the wall of a hole or a post is its circle. The circle is moved (along the axis
 * of the hole, which sweeps it through the part; across it, which slides it; turned, which tilts it) and the steps after it are worked out again, so the hole is wherever it is put and nothing is refused for being
 * valid geometry. Null for any other face.
 */
export function figureBehindFace(scene: Scene, selection: readonly Ref[]): Ref[] | null {
  if (selection.length !== 1) return null;
  const f = scene.parts[selection[0]!];
  if (f?.kind !== "plane" || f.origin !== "body") return null;
  const e = faceEdit(scene, f.ref);
  if (e?.kind !== "radius") return f.curved ? bulgeFigureBehind(scene, f.curved) : null;
  const c = scene.parts[e.circle];
  return c?.kind === "circle" && c.origin === "drawn" ? [c.ref] : null;
}

/**
 * The figure (or figures, cut each way from one plane) whose wall this round face is when the figure was drawn as arcs of a given bulge (a circle that a face's edge cut, so no circle is left, `in_2376`): the parts of the one extruded figure that has such an
 * arc with the face's radius, its axis along the sketch's normal and its middle on the face's axis. Moving that figure moves the wall. None is not found.
 */
function bulgeFigureBehind(scene: Scene, c: Curved): Ref[] | null {
  const found: Ref[][] = [];
  for (const st of scene.steps) {
    if (st.type !== "extrude" || !isLinked(st)) continue; // (an unlinked body is not changed through its sketch, `dec_sketch_body_link`)
    const back = bodyToSketch(scene, st);
    const cb = curvedBack(back, c);
    const refs = figureRefs(st);
    const hit = refs.some((r) => {
      const l = scene.parts[r];
      if (l?.kind !== "line" || !l.bulge || l.center || l.spline || l.exact) return false;
      const [a, b] = [scene.parts[l.a], scene.parts[l.b]];
      const pl = l.plane ? scene.parts[l.plane] : undefined;
      if (a?.kind !== "corner" || b?.kind !== "corner" || !pl || pl.kind !== "plane") return false;
      const n = normalOfPlane(pl);
      const ax: Vec3 = cb.dir ?? (cb.axis === 0 ? [1, 0, 0] : cb.axis === 1 ? [0, 1, 0] : [0, 0, 1]);
      if (Math.abs(Math.abs(dot(n, ax)) - 1) > 1e-5) return false;
      const beta = Math.abs(l.bulge), chord = Math.hypot(...sub(b.at, a.at));
      const sag = beta * chord, radius = ((chord / 2) ** 2 + sag * sag) / (2 * sag); // (the bulge is the arc's height over its chord)
      if (!near(radius, cb.radius, 2e-3)) return false;
      const m = scale(add(a.at, b.at), 0.5), off = sub(cb.center, m);
      const along = dot(off, sub(b.at, a.at)) / (chord || 1), across = Math.hypot(...sub(off, scale(ax, dot(off, ax)))); // (the middle lies on the chord's bisector, the right distance from its middle)
      return Math.abs(along) < 2e-3 && Math.abs(across - Math.abs(radius - sag)) < 2e-3;
    });
    if (hit) found.push(refs.filter((r) => scene.parts[r]?.origin === "drawn"));
  }
  // a wall cut from both sides of one sketch plane (two steps, one each way) is one wall: both figures move together
  return found.length ? [...new Set(found.flat())] : null;
}
