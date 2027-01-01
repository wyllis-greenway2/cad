// The one part interface (`dec_clean_engine_design` section 2). Everything you can select is a Part: a plain record that saves as JSON,
// plus a registry of pure functions per kind. Drawn, body and world parts share the same accessors, so picking, drawing and relations
// never ask where a part came from.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { length, add, scale, sub, dot, cross, normalize } from "../math/vec.ts";
import type { Ends } from "./spline.ts";
import { splinePoints, splinePieces, reversedEnds } from "./spline.ts";
import { exactSamples } from "./exactside.ts";
import { chunksFor, onRay, type Chunks } from "./raychunks.ts";

export type Kind = "corner" | "line" | "circle" | "face" | "plane" | "axis" | "body";
export type Origin = "drawn" | "body" | "world";

interface Base {
  ref: Ref;
  origin: Origin;
  /** The plane a drawn part lies on (null for parts that are not on one). A sketch is not a thing: it is only this field. */
  plane: Ref | null;
  /** True for drawn parts only: body and world parts are always references. */
  movable: boolean;
  /** the sketch a drawn part belongs to (`dec_normal_cad_sketches`, `in_1960`): everything drawn in a plane from when drawing began there until a step was made or the plane was left. Hidden and shown as one. */
  sketch?: string;
  /** a face or an edge of a body: the body it is in, when there are several (`dec_independent_bodies`) */
  of?: Ref;
}
export interface Corner extends Base { kind: "corner"; at: Vec3; /** a place where drawn curves cross (made when the faces are, never saved, not picked) */ derived?: boolean }
/** A curve as the kernel has it: an ellipse or a hyperbola (centre, unit directions of its two axes and its normal, the two radii, the parameters of its ends), or a spline (degree, poles, the knots and how many times each, weights when rational, the parameters of its ends). */
/** An exact side (`dec_sketch_exact_curve`): the curve's own numbers along and out from the chord of its line (`t` along it, `u` out to the left, both as a fraction of the chord's length): an arc of an ellipse (centre, angle of its major axis from the chord, the two radii, the parameters of its ends, `first` may be more than `last`), or a (rational) B-spline (degree, poles, weights, knots and their multiplicities, the parameters of its ends). */
export type ExactSide = { kind: "ellipse"; centre: [number, number]; angle: number; major: number; minor: number; first: number; last: number } | { kind: "spline"; degree: number; poles: [number, number][]; weights?: number[]; knots: number[]; mults: number[]; first: number; last: number };
export type ExactCurve = { kind: "ellipse" | "hyperbola"; centre: Vec3; x: Vec3; y: Vec3; n: Vec3; major: number; minor: number; first: number; last: number } | { kind: "spline"; degree: number; poles: Vec3[]; weights?: number[]; knots: number[]; mults: number[]; first: number; last: number };
export interface Line extends Base { kind: "line"; a: Ref; b: Ref; /** of an edge of the body beside a piece of a divided face: what bounds the pieces, in the order of the faces in its name (`edgeSidesSaid`) */ beside?: string; /** construction geometry (`dec_feature_construction_geometry`, `in_2704`): a drawn line, arc or spline that is there to lean the drawing on. It is drawn dashed and takes snaps, constraints and dimensions as any line does, but it never closes or cuts a profile, so nothing is extruded or exported from it. Saved; a file made before has none */ construction?: true; /** a line of a reference projection (`dec_feature_project_edges`, `projection.ts`): made from the projection's record, it follows the body, cannot be moved and is construction geometry too; the view draws it in its own way */ reference?: true; /** an edge of a cross section's cut face: the section is a view, so it is not an edge of the body to count or measure (`inspect-section-corrupts-measure`) */ cut?: true; /** the name of an edge of the body between two flat faces that lasts through the steps (`dec_stable_reference_mechanism`) */ stable?: string; /** with a ranked name `A|B#k`: how many pieces that line is in */ ranked?: number; /** the ops that had divided the faces beside this edge, as the body is (`dec_split_face_both_pieces`): a step made on it keeps them */ cuts?: string[]; /** the lasting names of the other edges that lie in exactly the same place (two bodies in the same place: this one part stands for the edge of each, `in_2803`) */ stableOthers?: string[]; /** other names the face or edge answers to */ stableAlso?: string[]; /** a point halfway along a curved edge (body edges only; straight lines omit it) */ mid?: Vec3; /** body edges, as the kernel has them (`in_2255`): the surfaces beside the edge (direction at its middle, flat or not), and whether the two run into each other smoothly */ sides?: { n: Vec3; plane: boolean; cyl?: { o: Vec3; d: Vec3; r: number } }[]; smooth?: boolean;
  /** the curve itself, for a body edge that is neither a straight line nor part of a circle (an ellipse, a curve where two round faces cross): the points along it, from `a` to `b`. A circle through the ends and the middle is not the curve for these (`in_372`) */ path?: Vec3[];
  /** a drawn arc: how far its middle is out from the chord, as a fraction of the chord's length (positive towards the plane's normal crossed with the chord's direction); a straight line omits it */ bulge?: number;
  /** a drawn spline (`dec_spline_and_cams`): the points it passes through between its two ends, each as how far along the chord from `a` to `b` (0 to 1) and how far out from it to the left, both as a fraction of the chord's length, so the curve goes with its ends when they are moved, turned or stretched */ spline?: [number, number][];
  /** an exact side (`dec_sketch_exact_curve`): this line is that curve between its ends, not its chord; `bulge`, `spline` and `center` are not set with it */ exact?: ExactSide;
  /** a spline that is half of a closed one (`dec_spline_and_cams`): the points of the closed curve just before its start and just after its end, in the same terms as `spline`, so the two halves meet smoothly */ around?: { before: [number, number]; after: [number, number] };
  /** a drawn arc about a centre point (a corner, so it can be positioned with constraints): the arc runs from `a` to `b` round `center`, counter-clockwise (seen from the plane's normal) or not; its radius is the distance from the centre to `a` */
  center?: Ref; ccw?: boolean;
  /** an arc of a circle that lines drawn across it cut into pieces (made when the faces are, never saved, not picked) */ derived?: boolean;
  /** a body edge that is (part of) a circle: the circle it lies on; the rim of a post or a hole */
  circle?: { center: Vec3; normal: Vec3; radius: number; /** the circle's numbers as the kernel has them, unrounded (`dec_exact_rim_numbers`) */ exact?: { center: Vec3; radius: number; /** the two points of the circle where the kernel's halves of a rim meet (the seam); absent on an arc a cut made */ seam?: Vec3[] } };
  /** a rim made of two half circles: the other half (picking one picks both) */
  twin?: Ref;
  /** a body edge that is a curve with numbers the kernel has (`dec_exact_curve_edges`): the part that stands for the whole curve, with `path` for the picture; the chords it is made of (`piece`) are kept for figures only */ curve?: ExactCurve;
  /** a short straight edge that is a chord of the curve with this name: kept for the figures that are made of it, never picked and no line to lean a drawing on */ piece?: Ref }
export interface Circle extends Base { kind: "circle"; center: Ref; radius: number; /** construction geometry, as `Line.construction`: the circle is no disk and cuts nothing */ construction?: true; /** a circle of a reference projection, as `Line.reference` */ reference?: true; /** a round edge of the body that a drawn figure goes round, as a circle of the drawing (made when the faces are, never saved, not picked: its face is, `in_2088`) */ derived?: boolean }
/** A derived face of drawn lines: a closed loop (its lines and, in order, its corners), or a disk (a circle). Rebuilt from the lines; never saved. */
export interface Face extends Base { kind: "face"; loop: Ref[]; corners: Ref[]; disk?: Ref; /** closed figures drawn inside this one (the nearest ones): the region is this figure without them, so each figure and each ring between them is picked and extruded by itself */ holes?: Ref[]; /** one of the pieces a circle is cut into by lines drawn across it */ pieces?: boolean }
/** A plane you can look at, select and draw on. `infinite`: a world plane, hit anywhere on it (`in_116`). `extent`: a square pane from `at` to `at + extent` along u and v. `mesh`: a flat face of the body, as triangles (flat xyz). */
export interface Plane extends Base { kind: "plane"; /** the Part cutter's line over a surface with no flat plane (`dec_part_cutter`): the way it goes over the surface and the way out at each point; this plane holds its two ends */ surface?: { path: Vec3[]; normals: Vec3[] }; /** the Part cutter's sheet once moved or turned by its handles: its cut goes right through the body wherever it now stands */ through?: true; /** a plane made from another drawn plane, which it moves and turns with when that plane is moved: an offset of a plane (`in_2212`), or the plane a sketch on a cross section plane is drawn on (`in_2704`, `sketchPlaneOnSection`). When the plane it names is deleted it stays where it is and the name is taken off */ from?: Ref; /** a plane drawn on a face of the body: the lasting name of that face (`dec_stable_reference_mechanism`), by which the sketch finds its face again after the body changes underneath it (`dec_normal_cad_sketches` stage 6) */ face?: string; /** of a round wall that is one of several pieces: its place among them along the axis, `<from 0>/<how many>` (`wallPlace`) */ nth?: string; /** the names of faces that were pulled level with this one and made one with it: a pull keeps them (`joins`), and says when there is one it did not have */ joins?: string[]; /** the cut face of a sheet that is cutting (`in_681`): a face of the cut view, named by where it is; it is looked at, picked and sketched on, and nothing else is made of it */ /** a sphere's centre (its radius is `radius`) and a cone's apex, axis direction and half angle, for a tangent mate (`in_977`) */ sphere?: Vec3; cone?: { apex: Vec3; axis: Vec3; semi: number }; cap?: true; at: Vec3; /** the name of a flat face of the body that lasts through the steps (`dec_stable_reference_mechanism`) */ stable?: string; /** the ops that had divided this face of the body, as it is (`dec_split_face_both_pieces`): a step made on it keeps them */ cuts?: string[]; /** of a flat face that is one of several pieces: what bounds it (`sidesSaid`), by which a step on it finds it again after the cut is moved */ beside?: string; /** a plane drawn on a face: the ops that had divided the face when the plane was made (`cuts` of the face); absent in a file made before */ faceCuts?: string[]; /** and the face's outline then (`compiler/kernel/faceoutline.mjs`) */ faceOutline?: string; /** and what bounded it then, where it was one piece of a divided face (`beside`): the piece the sketch was drawn on */ faceSide?: string; /** a named flat face of the body: its plane as the kernel has it, the unit normal outward and how far along it the plane stands. `at`, `u` and `v` are made from numbers rounded for the face's name and the triangles are single precision: a thickness read off those is a millionth out, and a typed 26 was kept as 25.999999 (`in_3017`, row 30 of `docs/reviews/modelling_session_2026-12-17.md`) */ kernelPlane?: { n: Vec3; d: number }; /** the lasting names of the other flat faces that lie in exactly the same place (two bodies in the same place: this one part stands for the face of each, `in_2803`) */ stableOthers?: string[]; /** other names the face or edge answers to */ stableAlso?: string[]; /** the kernel's names of a curved face that has no `stable`, for a clearance's group only */ fitNames?: string[]; u: Vec3; v: Vec3; /** a cross section plane (`in_396`): a plane inserted in the part that cuts the view while it is selected; its normal (u crossed with v) points to the half that is cut away; `at` is a corner and `extent` the side of its square */ section?: true; /** whether it is cutting the view now (`in_416`): a click on the plane switches it, selected or not */ cut?: boolean; /** the bodies a cross section cuts (`in_2816`): their names (`Body.id`); with it absent (a file made before) the plane cuts every body. A body that is not in it is neither cut nor clipped nor given a cut face */ bodies?: string[]; /** a sheet (`dec_sheet_planes`): with the cut on, it is the half the normal points AWAY from that is cut away instead of the half it points to */ flip?: boolean; /** a sheet in its invisible mode (`in_459`): fainter still and no pointer pick, only its icon answers */ hidden?: boolean; /** a plane made from a face of the body when something was drawn on it (`in_234`): what is drawn on it belongs to the body and goes with it when the whole body is moved, turned or scaled */ onBody?: true; /** with several bodies, the one it was made from the face of (its name): the sketch drawn on it goes with that body when it is moved alone (`in_277`) */ body?: string; extent?: number; infinite?: boolean; mesh?: readonly number[]; curved?: Curved; /** a curved face of the body that is not a full round post or hole (a cone, a sphere, a fillet, a turned post): it can be selected and looked at, nothing more yet; the name of its surface type */ rounded?: string; /** its radius, when it is part of a cylinder or a sphere */ radius?: number; /** a piece of a cylinder along a world axis (a wall cut from a circle): where its axis is, and whether it is a post (convex) or a hole */ round?: { axis: 0 | 1 | 2; center: Vec3; convex: boolean; /** the axis as a direction, when it is not along a world axis (a turned body); `axis` is then the nearest world axis */ dir?: Vec3 } }
/** A full round face of the body (a post or a hole) that stands along a world axis: it is selected and pushed / pulled like a face, which changes its radius. Its `at` is where its axis starts, `u` and `v` the other two directions. */
export interface Curved { axis: 0 | 1 | 2; /** the axis as a direction, when it is not along a world axis (a turned body) */ dir?: Vec3; center: Vec3; radius: number; lo: number; hi: number; /** the circle's numbers as the kernel has them, unrounded (`dec_exact_rim_numbers`) */ exact?: { center: Vec3; radius: number }; /** a post (the surface faces away from its axis) or a hole */ convex: boolean }
export interface Axis extends Base { kind: "axis"; at: Vec3; dir: Vec3 }
export interface Body extends Base { kind: "body"; /** the name the body keeps through the history (the operation that made it) */ id?: string; /** how much room it takes, mm cubed */ volume?: number; /** the box round the whole body, as the kernel measures it (the middle of it is what a turn or a scale is about) */ bbox?: { min: Vec3; max: Vec3 } }
export type Part = Corner | Line | Circle | Face | Plane | Axis | Body;

/** A drawn line, arc, spline or circle that is construction geometry (`dec_feature_construction_geometry`): the one question every reader of profiles asks. */
export const isConstruction = (p: Part | undefined): boolean => !!p && (p.kind === "line" || p.kind === "circle") && !!p.construction;

/** Finds a part by name (the scene provides it). */
export type Lookup = (ref: Ref) => Part | undefined;

// ---- the same accessors for every kind ----
export const pointOf = (get: Lookup, ref: Ref): Vec3 | null => {
  const p = get(ref);
  return p && p.kind === "corner" ? p.at : null;
};
/**
 * The line where a flat face of the body cuts a plane (`in_313`), as its two ends: the triangles of the face are cut by the plane and the ends are the farthest crossings along the line. Null for a curved face, a face that runs
 * alongside the plane, or one the plane does not reach.
 */
export function traceOfFace(face: Part | undefined, pl: Plane): [Vec3, Vec3] | null {
  if (!face || face.kind !== "plane" || face.origin !== "body" || !face.mesh || face.mesh.length < 9 || face.curved || face.round || face.rounded) return null;
  const [nf, np] = [normalOfPlane(face), normalOfPlane(pl)];
  const d: Vec3 = [nf[1] * np[2] - nf[2] * np[1], nf[2] * np[0] - nf[0] * np[2], nf[0] * np[1] - nf[1] * np[0]];
  const dl = Math.hypot(d[0], d[1], d[2]);
  if (dl < 1e-4) return null; // (alongside the plane: no line)
  const u: Vec3 = [d[0] / dl, d[1] / dl, d[2] / dl];
  const m = face.mesh;
  const side = (i: number) => (m[i]! - pl.at[0]) * np[0] + (m[i + 1]! - pl.at[1]) * np[1] + (m[i + 2]! - pl.at[2]) * np[2];
  let lo: Vec3 | null = null, hi: Vec3 | null = null, tlo = Infinity, thi = -Infinity;
  const take = (q: Vec3) => { const t = q[0] * u[0] + q[1] * u[1] + q[2] * u[2]; if (t < tlo) { tlo = t; lo = q; } if (t > thi) { thi = t; hi = q; } };
  for (let i = 0; i + 8 < m.length; i += 9) {
    const v = [i, i + 3, i + 6];
    const sd = v.map(side);
    for (let k = 0; k < 3; k++) {
      const [a, b] = [v[k]!, v[(k + 1) % 3]!];
      const [sa, sb] = [sd[k]!, sd[(k + 1) % 3]!];
      if (Math.abs(sa) < 1e-9) take([m[a]!, m[a + 1]!, m[a + 2]!]);
      if ((sa < -1e-9 && sb > 1e-9) || (sa > 1e-9 && sb < -1e-9)) { const f = sa / (sa - sb); take([m[a]! + (m[b]! - m[a]!) * f, m[a + 1]! + (m[b + 1]! - m[a + 1]!) * f, m[a + 2]! + (m[b + 2]! - m[a + 2]!) * f]); }
    }
  }
  return lo && hi && thi - tlo > 1e-6 ? [lo, hi] : null;
}

/** The two end points of a line, or null. With the plane being worked in, a flat face of the body is the line where it cuts that plane (`in_313`). */
export const segmentOf = (get: Lookup, ref: Ref, pl?: Plane | null): [Vec3, Vec3] | null => {
  const p = get(ref);
  if (p?.kind === "plane" && pl) return traceOfFace(p, pl);
  if (!p || p.kind !== "line") return null;
  const a = pointOf(get, p.a);
  const b = pointOf(get, p.b);
  return a && b ? [a, b] : null;
};
export const circleOf = (get: Lookup, ref: Ref): { center: Vec3; radius: number } | null => {
  const p = get(ref);
  if (!p || p.kind !== "circle") return null;
  const c = pointOf(get, p.center);
  return c ? { center: c, radius: p.radius } : null;
};
/**
 * A round the constraint system can use (`in_308`): a drawn circle, or a circular edge of a body: the circle the kernel says it is part of. An edge of a body that is some other curve (an ellipse, a curve where two round faces cross) is no round: no circle is made of it from three of its points (`in_375`). An edge of a body is an **anchor**: read, never moved,
 * but a drawn part can be held to it (concentric, equal radius, tangent, on it) as to any other round.
 */
export const roundOf = (get: Lookup, ref: Ref): { center: Vec3; radius: number; anchor: boolean; /** which way it faces (a body edge; a drawn circle has the normal of its plane, not stored here) */ normal?: Vec3 } | null => {
  const p = get(ref);
  if (!p) return null;
  if (p.kind === "circle") { const c = pointOf(get, p.center); return c ? { center: c, radius: p.radius, anchor: false } : null; }
  if (p.kind === "plane" && p.origin === "body") { // a round face of the body (a post or a hole, a piece of one): the circle it cuts across its axis (`in_313`)
    const c = p.curved ?? (p.round && p.radius ? { axis: p.round.axis, dir: p.round.dir, center: p.round.center, radius: p.radius } : null);
    if (!c) return null;
    const axis: Vec3 = c.dir ?? (c.axis === 0 ? [1, 0, 0] : c.axis === 1 ? [0, 1, 0] : [0, 0, 1]);
    const ex = p.curved?.exact; // (the same, for a round face)
    return { center: ex?.center ?? c.center, radius: ex?.radius ?? c.radius, anchor: true, normal: axis };
  }
  if (p.kind !== "line" || p.origin !== "body") return null;
  if (p.circle) return { center: p.circle.exact?.center ?? p.circle.center, radius: p.circle.exact?.radius ?? p.circle.radius, anchor: true, normal: p.circle.normal }; // (a sketch is held to the circle as it is, not to the rounded numbers that name the edge, `dec_exact_rim_numbers`)
  return null; // (a body edge that is not a circle of the kernel's: a straight line, or another curve)
};
/** What a part counts as when relations are chosen for a selection: a circular edge of a body is a circle (an anchor), the rest are what they are. */
export const relationKind = (get: Lookup, ref: Ref, pl?: Plane | null): Kind => {
  const p = get(ref)!;
  if (p.kind === "line" && p.origin === "body" && p.circle && roundOf(get, ref)) return "circle";
  if (p.kind === "plane" && p.origin === "body") return roundOf(get, ref) ? "circle" : pl && traceOfFace(p, pl) ? "line" : p.kind; // (a face of the body: a circle if it is round; with the plane being worked in, a line if it cuts it, `in_313`)
  return p.kind;
};
export const normalOfPlane = (p: Plane): Vec3 => {
  const [u, v] = [p.u, p.v];
  const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = length(n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};

// ---- per-kind functions ----
/** The pointer for a hit test: screen position (pixels) and a projection from 3D to the screen. */
export interface PointerView {
  x: number;
  y: number;
  project: (p: Vec3) => [number, number];
  /** The ray under the pointer (origin and unit direction), for surfaces. */
  ray?: { o: Vec3; d: Vec3 };
  /** looking straight at a plane (orthographic): a world plane is then hit anywhere on it */
  straight?: boolean;
  /** The ray under any other pixel (to ask whether a point is hidden behind a surface). */
  rayAt?: (x: number, y: number) => { o: Vec3; d: Vec3 };
}
/** What to draw for a part (the view reads this and knows no kinds). */
export type Outline =
  | { shape: "point"; at: Vec3 }
  | { shape: "segment"; a: Vec3; b: Vec3 }
  | { shape: "polyline"; pts: Vec3[] }
  | { shape: "circle"; center: Vec3; radius: number; normal: Vec3 }
  | { shape: "none" };

export interface KindOps<P extends Part> {
  /** Distance in pixels from the pointer to the part, or null if it cannot be hit (missing geometry). */
  hit(get: Lookup, part: P, pointer: PointerView): number | null;
  /** For surfaces: how far along the pointer's ray the part is hit (nearer is smaller), or null if the ray misses it. */
  depth?(get: Lookup, part: P, pointer: PointerView): number | null;
  outline(get: Lookup, part: P): Outline;
  /** The corners the part contains or is made of (so a relation on a line also touches its corners). */
  anchors(part: P): Ref[];
}

const px = (pv: PointerView, p: Vec3): [number, number] => pv.project(p);
function distToSegment2d(p: [number, number], a: [number, number], b: [number, number]): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

const cornerOps: KindOps<Corner> = {
  hit: (_g, part, pv) => {
    const [x, y] = px(pv, part.at);
    return Math.hypot(pv.x - x, pv.y - y);
  },
  outline: (_g, part) => ({ shape: "point", at: part.at }),
  anchors: (part) => [part.ref],
};
/** Points along the circular arc from `a` through `m` to `b` (a curved edge of the body), or just the two ends if they are in a line. */
/** The centre of the circle through three points (an arc's two ends and a point on it). Null if they are in a line. */
export function circumcentre(a: Vec3, m: Vec3, b: Vec3): Vec3 | null {
  const [ab, ac] = [sub(b, a), sub(m, a)];
  const n = cross(ab, ac);
  const nn = dot(n, n);
  if (nn < 1e-12) return null;
  return add(a, scale(add(scale(cross(n, ab), dot(ac, ac)), scale(cross(ac, n), dot(ab, ab))), 1 / (2 * nn)));
}
export function arcPoints(a: Vec3, m: Vec3, b: Vec3, steps = 120): Vec3[] {
  const [ab, ac] = [sub(b, a), sub(m, a)];
  const n = cross(ab, ac);
  const nn = dot(n, n);
  if (nn < 1e-12) return [a, b];
  // the centre of the circle through the three points
  const c = add(a, scale(add(scale(cross(n, ab), dot(ac, ac)), scale(cross(ac, n), dot(ab, ab))), 1 / (2 * nn)));
  const u = sub(a, c);
  const r = Math.hypot(...u);
  const e1 = scale(u, 1 / r);
  const nu = scale(n, 1 / Math.sqrt(nn));
  const e2 = cross(nu, e1);
  const ang = (p: Vec3) => Math.atan2(dot(sub(p, c), e2), dot(sub(p, c), e1));
  const tm = ang(m);
  let tb = ang(b);
  if (tm > 0) { while (tb <= tm) tb += 2 * Math.PI; } else { while (tb >= tm) tb -= 2 * Math.PI; }
  const out: Vec3[] = [];
  // `steps` is for a whole circle: an arc of a few degrees (the side of a gear's tooth is a chain of them) is drawn in as few pieces as keep that angle between its points, so a gear of a hundred teeth is a few
  // thousand points and not tens of thousands (the fill of a ring round a gear did not come back, `in_686`)
  const pieces = Math.max(2, Math.min(steps, Math.ceil(Math.abs(tb) / ((2 * Math.PI) / steps))));
  for (let i = 0; i <= pieces; i++) {
    const t = (tb * i) / pieces;
    out.push(add(c, add(scale(e1, Math.cos(t) * r), scale(e2, Math.sin(t) * r))));
  }
  return out;
}
/** The points a drawn spline passes through, in the world, from `a` to `b` (its stored points are along the chord and out from it, `Line.spline`); null when it has no chord or is not a spline. */
export function splineWorld(get: Lookup, part: Line): Vec3[] | null {
  if (!part.spline) return null;
  const f = chordFrame(get, part);
  return f ? [f.a, ...part.spline.map(f.at), f.b] : null;
}
/** The points of an exact side in the world, from `a` to `b` (one function for every consumer: drawing, picking, the regions; `dec_sketch_exact_curve`); null when the line has none or no chord. */
export function curveOf(get: Lookup, part: Line): Vec3[] | null {
  if (!part.exact) return null;
  const f = chordFrame(get, part);
  if (!f) return null;
  const pts = exactSamples(part.exact).map(f.at);
  pts[0] = f.a; pts[pts.length - 1] = f.b;
  return pts;
}
/** The points just outside the ends of a spline that is half of a closed one, in the world (`Line.around`); null for any other. */
export function splineEnds(get: Lookup, part: Line): Ends | undefined {
  if (!part.around) return undefined;
  const f = chordFrame(get, part);
  return f ? { before: f.at(part.around.before), after: f.at(part.around.after) } : undefined;
}
/** The frame of a spline's chord: its two ends, and how a point stored along and out from the chord is in the world. */
function chordFrame(get: Lookup, part: Line): { a: Vec3; b: Vec3; at: (q: readonly [number, number]) => Vec3 } | null {
  const s = segmentOf(get, part.ref);
  const pl = part.plane ? get(part.plane) : undefined;
  if (!s || !pl || pl.kind !== "plane") return null;
  const chord = sub(s[1], s[0]);
  const len = length(chord);
  if (len < 1e-9) return null;
  const along = scale(chord, 1 / len);
  const perp = cross(normalOfPlane(pl), along);
  return { a: s[0], b: s[1], at: ([t, h]) => add(s[0], add(scale(along, t * len), scale(perp, h * len))) };
}
/** The stored form of a spline through these points (the first and the last are its ends): `Line.spline`. Null when the ends are one point. */
export function splineStored(pts: readonly Vec3[], normal: Vec3): [number, number][] | null {
  if (pts.length < 2) return null;
  const chord = sub(pts[pts.length - 1]!, pts[0]!);
  const len = length(chord);
  if (len < 1e-9) return null;
  const along = scale(chord, 1 / len);
  const perp = cross(normal, along);
  return pts.slice(1, -1).map((q): [number, number] => { const d = sub(q, pts[0]!); return [dot(d, along) / len, dot(d, perp) / len]; });
}
/**
 * The curve of a line, as points along it, for drawing it and picking it: the kernel's own curve for a body edge that is not a circle (`Line.path`), the ring (or the arc of it) for a circle, and an arc through its ends and
 * middle for a drawn curve. Null for a straight line. One place for the geometry of a curved line (`in_375`): nothing else makes a circle from an edge's three points.
 */
export function curvePoints(get: Lookup, part: Line): Vec3[] | null {
  if (part.origin === "body") {
    if (part.circle && part.a === part.b) return ringPoints(part.circle);
    if (part.path && part.path.length > 1) return part.path;
    if (!part.mid) return null;
    const [a, b] = [pointOf(get, part.a), pointOf(get, part.b)];
    return part.circle && a && b ? arcPoints(a, part.mid, b) : [a, part.mid, b].filter((x): x is Vec3 => !!x); // (a circle's arc is the circle through its ends and middle: exact; a curve with no path is the chords)
  }
  if (part.exact) return curveOf(get, part);
  if (part.spline) { const w = splineWorld(get, part); return w ? splinePoints(w, 16, splineEnds(get, part)) : null; }
  const s = segmentOf(get, part.ref);
  const cm = curveMid(get, part);
  return s && cm ? arcPoints(s[0], cm, s[1]) : null;
}
/** The point halfway along a curved line (a body's curved edge, or a drawn arc), or null for a straight one. */
export function curveMid(get: Lookup, part: Line): Vec3 | null {
  if (part.mid) return part.mid;
  if (part.center) {
    // an arc about a centre: from a to b round it, the way `ccw` says; its middle is half way round
    const [c, a, b] = [pointOf(get, part.center), pointOf(get, part.a), pointOf(get, part.b)];
    const pl = part.plane ? get(part.plane) : undefined;
    if (!c || !a || !b || !pl || pl.kind !== "plane") return null;
    const n = normalOfPlane(pl);
    const [ra, rb] = [sub(a, c), sub(b, c)];
    const theta = Math.atan2(dot(cross(ra, rb), n), dot(ra, rb)); // from a to b, counter-clockwise, in (-pi, pi]
    const sweep = part.ccw === false ? (theta > 0 ? theta - 2 * Math.PI : theta) : theta > 0 ? theta : theta + 2 * Math.PI;
    const h = sweep / 2;
    const [cs, sn] = [Math.cos(h), Math.sin(h)];
    return add(c, add(add(scale(ra, cs), scale(cross(n, ra), sn)), scale(n, dot(n, ra) * (1 - cs))));
  }
  if (!part.bulge) return null;
  const s = segmentOf(get, part.ref);
  const pl = part.plane ? get(part.plane) : undefined;
  if (!s || !pl || pl.kind !== "plane") return null;
  const chord = sub(s[1], s[0]);
  const len = length(chord);
  if (len < 1e-12) return null;
  const perp = cross(normalOfPlane(pl), scale(chord, 1 / len));
  return add(scale(add(s[0], s[1]), 0.5), scale(perp, part.bulge * len));
}
/**
 * What is worked out of a loop of lines is kept while the parts it was made from are the very same objects (`in_727`): a scene is changed one part at a time, and the loop of a gear that was not touched (400 sides, an arc
 * each, 64 points to the arc) was worked out again for every gear on every change. The parts it read are noted as it is worked out; a part that is another object now, or gone, makes it work again.
 */
const loopKept = new Map<string, { deps: [Ref, Part | undefined][]; value: unknown; weight: number }>();
let loopWeight = 0; // (how many points and steps are kept in all: a gear's loop is 25 thousand points, so the kept ones are bounded by that and not by how many)
const LOOP_WEIGHT_MAX = 600_000;
function keptFor<T>(kind: string, loop: readonly Ref[], corners: readonly Ref[], get: Lookup, make: (g: Lookup) => T): T {
  const key = `${kind}|${loop.join(",")}|${corners.join(",")}`;
  const hit = loopKept.get(key);
  if (hit && hit.deps.every(([r, p]) => get(r) === p)) return hit.value as T;
  const deps: [Ref, Part | undefined][] = [];
  const seen = new Set<Ref>();
  const noting: Lookup = (r) => { const p = get(r); if (!seen.has(r)) { seen.add(r); deps.push([r, p]); } return p; };
  const value = make(noting);
  const weight = Array.isArray(value) ? value.length : 1;
  const old = loopKept.get(key);
  if (old) loopWeight -= old.weight;
  if (loopWeight + weight > LOOP_WEIGHT_MAX) { loopKept.clear(); loopWeight = 0; }
  loopKept.set(key, { deps, value, weight });
  loopWeight += weight;
  return value;
}

/** The corners of a closed drawn shape in order, each with the middle point of the arc that runs from it to the next corner (null for a straight side). */
export function loopSteps(get: Lookup, loop: readonly Ref[], corners: readonly Ref[]): { at: Vec3; mid: Vec3 | null; /** the line that runs from this corner to the next */ line?: Ref; /** a spline side is several arcs: which one of them this is (not the first) */ piece?: number }[] {
  return keptFor("steps", loop, corners, get, (g) => stepsOf(g, loop, corners));
}
function stepsOf(get: Lookup, loop: readonly Ref[], corners: readonly Ref[]): { at: Vec3; mid: Vec3 | null; line?: Ref; piece?: number }[] {
  const out: { at: Vec3; mid: Vec3 | null; line?: Ref; piece?: number }[] = [];
  const lines = loop.map((r) => get(r)).filter((p): p is Line => p?.kind === "line");
  // the lines that join each two corners, in their order (a side is found by its ends, not by looking through all the lines for each corner)
  const between = new Map<string, Line[]>();
  for (const l of lines) { const k = l.a < l.b ? `${l.a}|${l.b}` : `${l.b}|${l.a}`; const list = between.get(k); if (list) list.push(l); else between.set(k, [l]); }
  const used = new Set<Ref>(); // (an arc and its chord join the same two corners: each line is walked once)
  corners.forEach((c, i) => {
    const here = pointOf(get, c);
    if (!here) return;
    const next = corners[(i + 1) % corners.length]!;
    const line = between.get(c < next ? `${c}|${next}` : `${next}|${c}`)?.find((l) => !used.has(l.ref));
    if (line) used.add(line.ref);
    const sw = line?.spline ? splineWorld(get, line) : line?.exact ? curveOf(get, line) : null; // (an exact side is the arcs that stand for its points until the kernel is given the curve itself, `dec_sketch_exact_curve` stage 4)
    if (line && sw) { // a spline side: the arcs that stand for it, in the way the loop goes (`dec_spline_and_cams`)
      const ends = line.exact ? undefined : splineEnds(get, line);
      const pieces = line.a === c ? splinePieces(sw, undefined, ends) : splinePieces([...sw].reverse(), undefined, reversedEnds(ends));
      pieces.forEach((pc, k) => out.push({ at: k ? pc.a : here, mid: pc.mid, line: line.ref, ...(k ? { piece: k } : {}) }));
      return;
    }
    out.push({ at: here, mid: line ? curveMid(get, line) : null, ...(line ? { line: line.ref } : {}) });
  });
  return out;
}
/** The corners of a closed drawn shape in order, with the points of any arcs between them (so the outline and the fill follow the curves). */
export function loopPoints(get: Lookup, loop: readonly Ref[], corners: readonly Ref[]): Vec3[] {
  return keptFor("points", loop, corners, get, (g) => pointsOf(g, loop, corners)).slice(); // (a copy of the list: the points in it are shared)
}
function pointsOf(get: Lookup, loop: readonly Ref[], corners: readonly Ref[]): Vec3[] {
  const steps = stepsOf(get, loop, corners);
  const out: Vec3[] = [];
  steps.forEach((st, i) => {
    out.push(st.at);
    const next = steps[(i + 1) % steps.length]!.at;
    if (st.mid) out.push(...arcPoints(st.at, st.mid, next, 64).slice(1, -1));
  });
  return out;
}
/** The points round a circle of a body edge. */
const ringPoints = (c: NonNullable<Line["circle"]>, n = 96): Vec3[] => {
  const nu = normalize(c.normal);
  const u = normalize(cross(nu, Math.abs(nu[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const v = cross(nu, u);
  return Array.from({ length: n + 1 }, (_, i): Vec3 => { const t = (i / n) * Math.PI * 2; return add(c.center, add(scale(u, Math.cos(t) * c.radius), scale(v, Math.sin(t) * c.radius))); });
};
const lineOps: KindOps<Line> = {
  hit: (get, part, pv) => {
    // a curved line (a rim, a drawn arc, an edge that is another curve): the nearest of the pieces of its curve; a straight one: its segment (`in_375`)
    const curve = curvePoints(get, part);
    if (curve) {
      const q = curve.map((p) => px(pv, p));
      let best = Infinity;
      for (let i = 0; i + 1 < q.length; i++) best = Math.min(best, distToSegment2d([pv.x, pv.y], q[i]!, q[i + 1]!));
      return best;
    }
    const s = segmentOf(get, part.ref);
    return s ? distToSegment2d([pv.x, pv.y], px(pv, s[0]), px(pv, s[1])) : null;
  },
  outline: (get, part) => {
    const curve = curvePoints(get, part);
    if (curve) return { shape: "polyline", pts: curve };
    const s = segmentOf(get, part.ref);
    return s ? { shape: "segment", a: s[0], b: s[1] } : { shape: "none" };
  },
  anchors: (part) => (part.center ? [part.a, part.b, part.center] : [part.a, part.b]),
};
const circleOps: KindOps<Circle> = {
  hit: (get, part, pv) => {
    const c = circleOf(get, part.ref);
    const pl = part.plane ? get(part.plane) : undefined;
    if (!c || !pl || pl.kind !== "plane") return null;
    // sample the ring and take the nearest of the pieces between the samples, as a body's round edge is measured (to the nearest sample it was up to half a piece off, so the edge under a drawn circle always won the click, `in_4151`)
    let best = Infinity;
    const N = 96;
    const q = Array.from({ length: N + 1 }, (_, i) => { const t = (i / N) * Math.PI * 2; return px(pv, add(c.center, add(scale(pl.u, Math.cos(t) * c.radius), scale(pl.v, Math.sin(t) * c.radius)))); });
    for (let i = 0; i < N; i++) best = Math.min(best, distToSegment2d([pv.x, pv.y], q[i]!, q[i + 1]!));
    return best;
  },
  outline: (get, part) => {
    const c = circleOf(get, part.ref);
    const pl = part.plane ? get(part.plane) : undefined;
    return c && pl && pl.kind === "plane" ? { shape: "circle", center: c.center, radius: c.radius, normal: normalOfPlane(pl) } : { shape: "none" };
  },
  anchors: (part) => [part.center],
};

// ---- surfaces ----
const rayPlane = (pv: PointerView, at: Vec3, n: Vec3): number | null => {
  if (!pv.ray) return null;
  const den = dot(n, pv.ray.d);
  if (Math.abs(den) < 1e-9) return null;
  const t = dot(n, sub(at, pv.ray.o)) / den;
  return t > 0 ? t : null;
};
const pointAt = (pv: PointerView, t: number): Vec3 => add(pv.ray!.o, scale(pv.ray!.d, t));
export const inPolygon = (q: [number, number], poly: [number, number][]): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i]!, poly[j]!];
    if (a[1] > q[1] !== b[1] > q[1] && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};
/** The box round the triangles of a mesh (flat xyz, nine to a triangle), found once for the mesh. */
const meshBoxes = new WeakMap<readonly number[], [number, number, number, number, number, number]>();
function boxOfMesh(m: readonly number[]): [number, number, number, number, number, number] {
  let box = meshBoxes.get(m);
  if (box) return box;
  box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < m.length; i += 3) for (let k = 0; k < 3; k++) { const v = m[i + k]!; if (v < box[k]!) box[k] = v; if (v > box[k + 3]!) box[k + 3] = v; }
  meshBoxes.set(m, box);
  return box;
}
const BIG_MESH = 2000; // (triangles: under this every one is asked, which costs less than a millisecond)
const meshChunks = new WeakMap<readonly number[], Chunks>();
/**
 * The distance along a ray to the nearest triangle of a mesh, or null: the ray is first asked of the mesh's box (found once), and the triangles are worked with plain numbers (a face of a gear is thousands of them, and every move of the
 * pointer asks, `in_784`; the same answer as `rayTriangle` for each triangle).
 */
function rayMesh(m: readonly number[], o: Vec3, d: Vec3): number | null {
  const b = boxOfMesh(m);
  // the slab test: the ray meets the box between where it enters and where it leaves
  let [t0, t1] = [0, Infinity];
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]!) < 1e-12) { if (o[k]! < b[k]! - 1e-9 || o[k]! > b[k + 3]! + 1e-9) return null; continue; }
    let [a, c] = [(b[k]! - 1e-9 - o[k]!) / d[k]!, (b[k + 3]! + 1e-9 - o[k]!) / d[k]!];
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
    if (t0 > t1) return null;
  }
  const [ox, oy, oz, dx, dy, dz] = [o[0], o[1], o[2], d[0], d[1], d[2]];
  let best: number | null = null;
  const one = (i: number): void => {
    const [ax, ay, az] = [m[i]!, m[i + 1]!, m[i + 2]!];
    const [e1x, e1y, e1z, e2x, e2y, e2z] = [m[i + 3]! - ax, m[i + 4]! - ay, m[i + 5]! - az, m[i + 6]! - ax, m[i + 7]! - ay, m[i + 8]! - az];
    const [hx, hy, hz] = [dy * e2z - dz * e2y, dz * e2x - dx * e2z, dx * e2y - dy * e2x];
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-12) return;
    const f = 1 / det;
    const [sx, sy, sz] = [ox - ax, oy - ay, oz - az];
    const u = f * (sx * hx + sy * hy + sz * hz);
    if (u < 0 || u > 1) return;
    const [qx, qy, qz] = [sy * e1z - sz * e1y, sz * e1x - sx * e1z, sx * e1y - sy * e1x];
    const v = f * (dx * qx + dy * qy + dz * qz);
    if (v < 0 || u + v > 1) return;
    const t = f * (e2x * qx + e2y * qy + e2z * qz);
    if (t > 1e-9 && (best === null || t < best)) best = t;
  };
  if (m.length < 9 * BIG_MESH) for (let i = 0; i + 8 < m.length; i += 9) one(i);
  else {
    let chunks = meshChunks.get(m);
    if (!chunks) meshChunks.set(m, (chunks = chunksFor(m, b)));
    onRay(chunks, o, d, (j) => one(9 * j));
  }
  return best;
}
const planeOps: KindOps<Plane> = {
  hit: (get, part, pv) => (planeOps.depth!(get, part, pv) === null ? null : 0),
  depth: (_g, part, pv) => {
    if (!pv.ray) return null;
    if (part.mesh) {
      return rayMesh(part.mesh, pv.ray.o, pv.ray.d);
    }
    if (part.infinite) {
      // a world plane: all of it, from either side (the picking leaves out the two that are not on, `in_190`)
      return rayPlane(pv, part.at, normalOfPlane(part));
    }
    if (part.extent === undefined) return null;
    const t = rayPlane(pv, part.at, normalOfPlane(part));
    if (t === null) return null;
    const d = sub(pointAt(pv, t), part.at);
    const [x, y] = [dot(d, part.u), dot(d, part.v)];
    return x >= 0 && x <= part.extent && y >= 0 && y <= part.extent ? t : null;
  },
  outline: () => ({ shape: "none" }),
  anchors: () => [],
};
const faceOps: KindOps<Face> = {
  hit: (get, part, pv) => (faceOps.depth!(get, part, pv) === null ? null : 0),
  depth: (get, part, pv) => {
    const pl = part.plane ? get(part.plane) : undefined;
    if (!pl || pl.kind !== "plane") return null;
    const t = rayPlane(pv, pl.at, normalOfPlane(pl));
    if (t === null) return null;
    const d = sub(pointAt(pv, t), pl.at);
    const q: [number, number] = [dot(d, pl.u), dot(d, pl.v)];
    const within = (f: Face): boolean => {
      if (f.disk) {
        const c = circleOf(get, f.disk);
        if (!c) return false;
        const cd = sub(c.center, pl.at);
        return Math.hypot(q[0] - dot(cd, pl.u), q[1] - dot(cd, pl.v)) <= c.radius;
      }
      const poly = loopPoints(get, f.loop, f.corners).map((p): [number, number] => [dot(sub(p, pl.at), pl.u), dot(sub(p, pl.at), pl.v)]);
      return poly.length >= 3 && inPolygon(q, poly);
    };
    if (!within(part)) return null;
    // a figure drawn inside this one is not part of its region: the point must not be in any of them
    for (const h of part.holes ?? []) { const hf = get(h); if (hf?.kind === "face" && within(hf)) return null; }
    return t;
  },
  outline: () => ({ shape: "none" }),
  anchors: (part) => part.corners,
};
/** A world axis is pointed at as a line through the origin that runs on both ways: only while an operation asks for a line to turn about (`picking.ts` `axes`, `in_2684`). */
const AXIS_REACH = 5000;
const axisEnds = (p: Axis): [Vec3, Vec3] => [add(p.at, scale(p.dir, -AXIS_REACH)), add(p.at, scale(p.dir, AXIS_REACH))];
const axisOps: KindOps<Axis> = {
  hit: (_g, part, pv) => { const [a, b] = axisEnds(part); const [qa, qb] = [px(pv, a), px(pv, b)]; return [...qa, ...qb].every(Number.isFinite) ? distToSegment2d([pv.x, pv.y], qa, qb) : null; },
  outline: (_g, part) => { const [a, b] = axisEnds(part); return { shape: "segment", a, b }; },
  anchors: () => [],
};
const noOps: KindOps<Part> = { hit: () => null, outline: () => ({ shape: "none" }), anchors: () => [] };

/** The registry: one entry per kind. Adding a kind means adding a row here; no other code changes. */
const REGISTRY: { [K in Kind]: KindOps<Extract<Part, { kind: K }>> } = {
  corner: cornerOps,
  line: lineOps,
  circle: circleOps,
  face: faceOps,
  plane: planeOps,
  axis: axisOps,
  body: noOps as KindOps<Body>,
};
const ops = (p: Part): KindOps<Part> => REGISTRY[p.kind] as KindOps<Part>;
export const hitPart = (get: Lookup, p: Part, pv: PointerView) => ops(p).hit(get, p, pv);
export const depthOf = (get: Lookup, p: Part, pv: PointerView): number | null => ops(p).depth?.(get, p, pv) ?? null;
export const outlineOf = (get: Lookup, p: Part) => ops(p).outline(get, p);
export const anchorsOf = (p: Part): Ref[] => ops(p).anchors(p);

/** The plane a relation between parts is solved in: the first part that lies on one. */
export const planeOfParts = (get: Lookup, refs: Ref[]): Plane | null => {
  for (const r of refs) {
    const p = get(r);
    const pl = p?.plane ? get(p.plane) : undefined;
    if (pl && pl.kind === "plane") return pl;
  }
  return null;
};

/** A point in space as the plane's own numbers (along `u`, along `v`) and back: one pair for every part of the app that works on a plane (`in_282`). */
export const localOf = (pl: Plane, p: Vec3): [number, number] => [dot(sub(p, pl.at), pl.u), dot(sub(p, pl.at), pl.v)];
export const liftOf = (pl: Plane, [x, y]: readonly [number, number]): Vec3 => add(pl.at, add(scale(pl.u, x), scale(pl.v, y)));
