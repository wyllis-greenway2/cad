// The scene as an operation graph for the kernel (`dec_clean_engine_design` section 7): steps in order, closed loops of lines (or a circle) as the profiles.
// Pure: no kernel, no browser. A step that cannot be built is reported with the reason, and the steps after it that need it are skipped by the kernel.
import { madeOrder } from "../operation/holehost.ts";
import { stepOfCut } from "./kernel/splitfaces.mjs";
import { withoutSides, unpackSides } from "../shared/pieceside.mjs";
import { planesContaining } from "../operation/edgeplane.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { normalize, sub, cross } from "../math/vec.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { slashFigure, type SlashData } from "../math/slash.ts";
import type { CageData } from "../math/cage.ts";
import { solidOfParams, solidFaces, solidProblem, placed, isRound } from "../operation/solidshapes.ts";
import { lookup, figuresOf, figureDepths, isSuppressed, frozenOf, hollowGoesFirst } from "../operation/scene.ts";
import type { Plane, Part } from "../operation/part.ts";
import { normalOfPlane, pointOf, loopSteps } from "../operation/part.ts";
import { sketchSide } from "../operation/exactside.ts";
import type { SketchSide } from "../operation/exactside.ts";
import type { KernelGraph, KernelOp } from "./kernel/adapter.ts";
import { decodeEdge, decodeFace, cornerName } from "./body.ts";
import { loopOf } from "../operation/loops.ts";
import { throughAsk, throughWalls } from "../operation/throughcut.ts";
import type { WallsByWay } from "../operation/throughcut.ts";
import { matchSections, partsOf } from "./loftmatch.ts";
import { walkPath, pathStart, squareXDir } from "../operation/path.ts";
import { bodyPlaces } from "../operation/pathmaps.ts";
import { PATH_NUMBERS } from "../operation/pathrepeat.ts";
import { NONE, applyPoint, applyDir, inverse, laterMotion, addedLater } from "../operation/frames.ts";
import type { Rigid } from "../operation/frames.ts";
import { featureOf, whyNotFeature, placesOf, gridPlaces, tooManyCopies, placeOfPath, placePoint, placeDir, afterMotion, motionBetween } from "../operation/featurerepeat.ts";
import type { Place } from "../operation/featurerepeat.ts";
import { easeTouching } from "./touching.ts";
export { loopOf };

export interface GraphResult { graph: KernelGraph; errors: Record<string, string>; /** some step was made before rounds that the list has before it (`floatRounds`): `plain` asks for the graph with the rounds where they stood */ floated?: true; /** the steps that were put in front of rounds (and of the moves and turns after them) and that the graph with the rounds where they stood (`plain`) puts there too: what the kernel cannot make of one takes the rounds and the turns with it in both, so `compile` asks again with that step left out (`in_2992`, after review) */ ahead?: string[]; /** for each of those steps, the ops that were put behind it (the rounds, and the moves and turns it was stepped over): when the step leaves no body for them, the failure they then report is the step's (`compile`) */ behind?: Record<string, string[]> }

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
// (the frame is read back through the moves that came after it, which gives the same numbers to about 1e-14 whichever moves they are: rounded, so that the kernel's memory of what it made from it can tell it is the same sketch, `in_252`)
const r9 = (v: number) => Math.round(v * 1e9) / 1e9 + 0;
const frameOf = (pl: Plane, back: Rigid = NONE) => ({ origin: [...applyPoint(back, pl.at)].map(r9), xDir: [...applyDir(back, normalize(pl.u))].map(r9), normal: [...applyDir(back, normalOfPlane(pl))].map(r9) });
// (a point held to a body's curve or edge goes to the kernel to a trillionth, not a millionth: rounded to a millionth it lies up to 5e-7 off the surface, where a cut leaves a sliver the mesher cannot do; it is the only kind of point that is, `dec_exact_rim_numbers`)
const r12 = (v: number) => Math.round(v * 1e12) / 1e12 + 0;
const to2d = (pl: Plane, p: Vec3, k = 1, exact = false): [number, number] => {
  const d = sub(p, pl.at), round = exact ? r12 : r6;
  return [round(k * (d[0] * pl.u[0] + d[1] * pl.u[1] + d[2] * pl.u[2])), round(k * (d[0] * pl.v[0] + d[1] * pl.v[1] + d[2] * pl.v[2]))];
};

/**
 * Points of what is drawn on a plane, for `pieceUnder` (`dec_split_face_both_pieces`): the ends and middles of its lines and four points of each circle's rim; construction geometry only when nothing else is
 * drawn there, and then the lone corners too. One list for the plane: its figures and their holes move together, on the page and in the kernel.
 */
export function drawnPoints(scene: Scene, pl: Plane): Vec3[] {
  const at = (ref: Ref): Vec3 | null => { const q = scene.parts[ref]; return q?.kind === "corner" ? q.at : null; };
  const real: Vec3[] = [], helping: Vec3[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.origin !== "drawn" || p.plane !== pl.ref) continue;
    if (p.kind === "corner") helping.push(p.at);
    else if (p.kind === "line") {
      const a = at(p.a), b = at(p.b), out = p.construction ? helping : real;
      if (a && b) out.push(a, b, p.mid ?? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
    } else if (p.kind === "circle") {
      const c = at(p.center), out = p.construction ? helping : real;
      if (c) for (const d of [pl.u, pl.v]) for (const s of [-p.radius, p.radius]) out.push([c[0] + d[0] * s, c[1] + d[1] * s, c[2] + d[2] * s]);
    }
  }
  return real.length ? real : helping;
}

/** How close a point must lie to a circle of a body to be taken as on it (mm): a snap places it there, a rounded copy or an older file has it up to a few hundred-thousandths off. */
const ON_RIM = 1e-4;
/** The circles of a body that a sketch can lie on: its circular edges and its round faces along a world axis, at the kernel's own numbers (`dec_exact_rim_numbers`). */
type Rim = { c: Vec3; n: Vec3; r: number; /** the ends of a circular edge (none for a round face) */ ends?: Vec3[]; /** the seam of the circle this edge is on, as the kernel has it (none for a round face, and none for an arc a cut made of its own) */ seam?: Vec3[] };
function bodyRims(scene: Scene): Rim[] {
  const walls: Rim[] = [], edges: Rim[] = [];
  const at = (ref: string): Vec3[] => { const q = scene.parts[ref]; return q?.kind === "corner" ? [q.at] : []; };
  for (const q of Object.values(scene.parts)) {
    if (q.origin !== "body") continue;
    if (q.kind === "line" && q.circle) edges.push({ c: q.circle.exact?.center ?? q.circle.center, n: q.circle.normal, r: q.circle.exact?.radius ?? q.circle.radius, ends: [...at(q.a), ...at(q.b)], ...(q.circle.exact?.seam ? { seam: q.circle.exact.seam } : {}) });
    else if (q.kind === "plane" && q.curved && !q.curved.dir) walls.push({ c: q.curved.exact?.center ?? q.curved.center, n: q.curved.axis === 0 ? [1, 0, 0] : q.curved.axis === 1 ? [0, 1, 0] : [0, 0, 1], r: q.curved.exact?.radius ?? q.curved.radius });
  }
  return [...walls, ...edges]; // (the round walls first: a wall's numbers are the surface's own, an edge's can be a fit a few millionths off, `in_1966`)
}
/**
 * A corner of a figure that lies within a ten-thousandth of a mm of a circle of a body in the figure's plane is put on that circle exactly (and is sent to the kernel unrounded): a corner meant to lie on a body's rim,
 * a hair inside it, leaves a sliver the mesher cannot do after a cut (`dec_exact_rim_numbers`). Null for a corner that is on no rim. Of the circles it lies on, a round wall is taken before an edge and the nearest
 * before the others, so the answer does not turn on the order the body's parts come in (`in_1966`).
 */
function ontoRim(rims: Rim[], pl: Plane, p: Vec3): Vec3 | null {
  const pn = normalOfPlane(pl);
  let best: { R: Rim; rad: Vec3; L: number; off: number } | null = null;
  for (const R of rims) {
    if (Math.abs(R.n[0] * pn[0] + R.n[1] * pn[1] + R.n[2] * pn[2]) < 1 - 1e-6) continue; // (a rim across the figure's plane, not along it)
    const d = sub(p, R.c), h = d[0] * pn[0] + d[1] * pn[1] + d[2] * pn[2];
    const rad: Vec3 = [d[0] - pn[0] * h, d[1] - pn[1] * h, d[2] - pn[2] * h], L = Math.hypot(rad[0], rad[1], rad[2]);
    const off = Math.abs(L - R.r);
    if (L < 1e-9 || off > ON_RIM) continue;
    if (!best || (!!best.R.ends === !!R.ends ? off < best.off : !R.ends)) best = { R, rad, L, off };
  }
  if (!best) return null;
  if (atJoint(rims, best.R, p)) return null; // (a corner at the very end of a rim, where its halves meet: exactly there the kernel makes an invalid solid; it is left as it is, as the check of `in_1368` mends it)
  const k = best.R.r / best.L - 1;
  return [p[0] + best.rad[0] * k, p[1] + best.rad[1] * k, p[2] + best.rad[2] * k];
}
/**
 * Is `p` at the seam of the rim `R`: where the kernel's own halves of that circle meet (its start and the point opposite)? Exactly there the kernel makes an invalid solid of a figure put on the rim, so such a corner is left as it is
 * (the check of `in_1368` mends it). The seam is the circle's own, as the kernel describes it, whichever edges lie on the circle now: a corner where a cut made the rim run on (an arc to the corner, an arc from it, two ends
 * of edges there) is NOT a seam, and a figure put on the rim before its cut must be put there again after it or the body is made of other numbers each time (`in_1966`; its note that a cut-made vertex has one edge end
 * was wrong, such a vertex has two, which is why counting the ends could not tell the two apart). An arc a cut made of its own has no seam; only the edges that are pieces of the original rim carry it.
 */
function atJoint(rims: Rim[], R: Rim, p: Vec3): boolean {
  for (const E of rims) {
    if (!E.seam || Math.abs(E.r - R.r) > 1e-3) continue;
    const d = sub(E.c, R.c), h = d[0] * R.n[0] + d[1] * R.n[1] + d[2] * R.n[2];
    if (Math.hypot(d[0] - R.n[0] * h, d[1] - R.n[1] * h, d[2] - R.n[2] * h) > 1e-3) continue; // (an edge about another axis)
    for (const e of E.seam) if (Math.hypot(e[0] - p[0], e[1] - p[1], e[2] - p[2]) < 1e-3) return true;
  }
  return false;
}

type LoopStep = { at: Vec3; mid: Vec3 | null; line?: Ref; piece?: number };
/**
 * An arc side that lies on a whole rim of a body (a circle that is one edge, its two ends in one place) and runs over the point of the rim opposite that place is given a corner there, so it is sent as two arcs of
 * the same circle (the second named as the line's second piece). The kernel cuts a closed edge in two at its middle when it joins; a piece whose edge lay across that middle came out with the rim's wall broken
 * ("kernel returned an invalid solid"): the side of a ring towards +x, cut off by a line and pulled up, at every distance of the line from the centre (`in_2531`). Sides that are not such arcs are left as they are.
 */
function cornerAtFarPoint(rims: Rim[], pl: Plane, get: (r: Ref) => Part | undefined, steps: LoopStep[]): LoopStep[] {
  const pn = normalOfPlane(pl);
  const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const out: LoopStep[] = [];
  for (let i = 0; i < steps.length; i++) {
    const q = steps[i]!, next = steps[(i + 1) % steps.length]!;
    out.push(q);
    if (!q.mid || q.piece !== undefined || !q.line || next.piece !== undefined) continue;
    const l = get(q.line);
    if (l?.kind !== "line" || l.spline || l.exact) continue;
    for (const R of rims) {
      if (!R.ends || R.ends.length !== 2 || Math.hypot(R.ends[0]![0] - R.ends[1]![0], R.ends[0]![1] - R.ends[1]![1], R.ends[0]![2] - R.ends[1]![2]) > 1e-6) continue; // (only a rim that is one closed edge)
      if (Math.abs(dot(R.n, pn)) < 1 - 1e-6) continue;
      const c: Vec3 = (() => { const h = dot(sub(q.at, R.c), pn); return [R.c[0] + pn[0] * h, R.c[1] + pn[1] * h, R.c[2] + pn[2] * h]; })(); // (the rim's centre, in the figure's plane)
      const rad = (p: Vec3): Vec3 => { const d = sub(p, c), h = dot(d, pn); return [d[0] - pn[0] * h, d[1] - pn[1] * h, d[2] - pn[2] * h]; };
      const [ra, rb, rm, rj] = [rad(q.at), rad(next.at), rad(q.mid), rad(R.ends[0]!)];
      const len = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);
      if (Math.abs(len(ra) - R.r) > ON_RIM || Math.abs(len(rb) - R.r) > ON_RIM || Math.abs(len(rm) - R.r) > 1e-3 || len(rj) < 1e-9) continue;
      // angles round the rim from the arc's start, counted the way the arc runs (through its middle)
      const u: Vec3 = [ra[0] / len(ra), ra[1] / len(ra), ra[2] / len(ra)], v = cross(pn, u);
      const ang = (w: Vec3): number => { const t = Math.atan2(dot(w, v), dot(w, u)); return t < 0 ? t + 2 * Math.PI : t; };
      const [tb, tm] = [ang(rb), ang(rm)];
      const ccw = tm < tb, span = ccw ? tb : 2 * Math.PI - tb;
      const far: Vec3 = [-rj[0], -rj[1], -rj[2]];
      const tf = ccw ? ang(far) : 2 * Math.PI - ang(far);
      if (!(tf * R.r > 1e-3 && (span - tf) * R.r > 1e-3)) continue; // (the far point is not on this arc, or is at one of its ends)
      const at = (t: number): Vec3 => { const a = ccw ? t : -t; return [c[0] + R.r * (Math.cos(a) * u[0] + Math.sin(a) * v[0]), c[1] + R.r * (Math.cos(a) * u[1] + Math.sin(a) * v[1]), c[2] + R.r * (Math.cos(a) * u[2] + Math.sin(a) * v[2])]; };
      out[out.length - 1] = { ...q, mid: at(tf / 2) };
      out.push({ at: at(tf), mid: at((tf + span) / 2), line: q.line, piece: 1 });
      break;
    }
  }
  return out;
}

/**
 * After corners were moved onto a rim: a corner that lay on the straight run between its two neighbours (a side drawn as two lines in a row) is kept on the run between where they are now, or the run gets a kink of the
 * size of the move and the kernel makes an invalid solid of it. `at` are the corners, `placed` the new places of the ones that moved (null for the others); the answer is `placed` with those kept straight added.
 */
function keepStraight(at: readonly Vec3[], placed: (Vec3 | null)[]): (Vec3 | null)[] {
  if (!placed.some((q) => q) || at.length < 3) return placed;
  const out = placed.slice(), n = at.length;
  for (let i = 0; i < n; i++) {
    if (placed[i]) continue;
    const [a, b, p] = [at[(i + n - 1) % n]!, at[(i + 1) % n]!, at[i]!];
    const [a2, b2] = [placed[(i + n - 1) % n] ?? a, placed[(i + 1) % n] ?? b];
    if (a2 === a && b2 === b) continue; // (neither neighbour moved)
    const ab = sub(b, a), L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
    if (L2 < 1e-18) continue;
    const t = ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / L2;
    const foot: Vec3 = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
    if (Math.hypot(p[0] - foot[0], p[1] - foot[1], p[2] - foot[2]) > 1e-6 || t <= 0 || t >= 1) continue; // (not on the run between them)
    out[i] = [a2[0] + (b2[0] - a2[0]) * t, a2[1] + (b2[1] - a2[1]) * t, a2[2] + (b2[2] - a2[2]) * t];
  }
  return out;
}

/** One figure of an extrusion as the kernel is given it: its sketch and the sketches of the figures drawn inside it. */
type MadeFigure = { profile: string; holes: string[] };
/** What a slash takes away, for the sculpting on the body to be cut by as well (`dec_slash`): the figure on its plane, and how far it goes each way. */
function slashPrism(data: string, half: number): { o: number[]; x: number[]; y: number[]; ring: number[][]; half: number } | undefined {
  const d = JSON.parse(data) as SlashData, fig = slashFigure(d);
  return fig ? { o: d.o, x: d.x, y: d.y, ring: fig.ring, half } : undefined;
}

/**
 * The extrusion the kernel is asked for: the figures, each to its depth, the other way too when it goes both ways, with what it is told about staying through (`dec_feature_through_cut`). One place for it,
 * because a repeat of a feature asks for the same extrusion again at each place (`dec_feature_feature_repeat`).
 */
function extrudeOp(id: string, made: MadeFigure[], depths: number[], both: boolean, thr: { fwd?: 1 | 2; back?: 1 | 2 } | null, target: string | null, mode: string, extra: Record<string, unknown> = {}, walls: WallsByWay | null = null): KernelOp {
  const [first, ...more] = made;
  const distance = depths[0]!;
  return { id, type: "extrude", profile: first!.profile, ...(first!.holes.length ? { holes: first!.holes } : {}), ...(more.length || both ? { also: [...more.map((m, i) => (depths[i + 1] !== distance ? { ...m, distance: depths[i + 1] } : m)), ...(both ? made.map((m, i) => ({ ...m, distance: -depths[i]!, ...(thr ? { back: true } : {}) })) : [])] } : {}), ...(thr ? { through: thr } : {}), ...(thr && walls ? { walls } : {}), distance, ...extra, ...(target ? { target } : {}), mode };
}
/**
 * The sketch of a feature placed again by a repeat (`dec_feature_feature_repeat`): the same drawing on the feature's plane carried to the copy's place. A mirror's plane faces the other way (`flip`), which
 * keeps the drawing as it is and is why the copy's depth is the other sign. A sketch on a face of the body says where the feature's own plane was (`via`), so the kernel moves the copy with its face as it
 * moves the feature (`interpreter.mjs`, `sketch`).
 */
function placedSketch(sk: KernelOp, id: string, pl: Place): KernelOp {
  const f = sk.frame as { origin: number[]; xDir: number[]; normal: number[] };
  const v3 = (a: number[]): Vec3 => [a[0]!, a[1]!, a[2]!];
  const frame = { origin: [...placePoint(pl, v3(f.origin))].map(r9), xDir: [...placeDir(pl, v3(f.xDir))].map(r9), normal: [...placeDir(pl, v3(f.normal))].map((v) => r9(pl.flip ? -v : v)) };
  const on = sk.on as Record<string, unknown> | undefined;
  return { ...sk, id, frame, ...(on ? { on: { ...on, via: { origin: f.origin, normal: f.normal, turn: [...pl.turn].map(r9) } } } : {}) };
}
/** Why a step that works on one named body cannot be made while the step that made that body is suppressed (`dec_feature_history_rows`, `in_2704`). */
export const BODY_SUPPRESSED = "the body it works on is not there: the step that made it is suppressed";
/** `capture`: for each extrusion made from the live sketch, the sketch operations and figures it was made of, as JSON, so they can be kept when it is unlinked (`dec_sketch_body_link`). */
/** What marks the id of an op that is made beside the model and is no step's (`heldPivots`; after it comes the id of the step it is made for): a character no step id has. */
export const ASIDE = "~was~";
/** Whether an op of a graph is one made beside the model (`heldPivots`): no step's, so what it could not make is no trouble of the model's (`troubles` in `compile.ts`). */
export const isAside = (id: string): boolean => id.includes(ASIDE);
/** A whole-body move, turn or scale as the graph gives it to the kernel (`transform`). */
type PlacingOp = { type: string; mode: string; axis: number; value: number; dir?: number[] };
/** The smallest factor a scale can have and be stepped over (the kernel refuses a scale that is not above it). */
const MIN_SCALE = 1e-6;
/** What a push or a pull was told to do to the sculpting on the body, when it was told (`dec_sculpt`, `math/claymove.ts`). */
const clayAsk = (p: Record<string, unknown>): { clay?: "cut" | "stretch" } => (p.clay === "cut" || p.clay === "stretch" ? { clay: p.clay } : {});
/** The smallest depth an extrusion is asked for (mm; the kernel makes nothing of a pull shorter than this, `faceExtend`): a cut whose depth a pull put in front of it leaves no more of is not asked for. */
const MIN_DEPTH = 1e-6;
/**
 * A direction and distance given where the body stands after these moves, turns and scales, as it is on the body before them: each is undone, the last first. A turn is turned back, a scale divides the length; a
 * move changes neither (and the point a turn or a scale is about does not matter to a direction). For a step that is made before the moves and turns it was recorded after (`floatRounds`).
 */
export function carriedBack(v: readonly number[], after: readonly PlacingOp[]): number[] {
  let out = [Number(v[0] ?? 0), Number(v[1] ?? 0), Number(v[2] ?? 0)];
  for (let i = after.length - 1; i >= 0; i--) {
    const o = after[i]!;
    if (o.mode === "scale") { out = out.map((x) => x / o.value); continue; }
    if (o.mode !== "rotate") continue;
    const k0 = o.dir ?? [0, 1, 2].map((a) => (a === o.axis ? 1 : 0));
    const l = Math.hypot(k0[0]!, k0[1]!, k0[2]!);
    if (!(l > 0)) continue;
    const k = k0.map((x) => x / l), a = (-o.value * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const kv = k[0]! * out[0]! + k[1]! * out[1]! + k[2]! * out[2]!;
    const cr = [k[1]! * out[2]! - k[2]! * out[1]!, k[2]! * out[0]! - k[0]! * out[2]!, k[0]! * out[1]! - k[1]! * out[0]!];
    out = out.map((x, j) => x * c + cr[j]! * s + k[j]! * kv * (1 - c));
  }
  return out;
}
/** A distance given on the body after these moves, turns and scales, as it is on the body before them: only a scale changes a distance. */
export const distanceBack = (d: number, after: readonly PlacingOp[]): number => after.reduce((x, o) => (o.mode === "scale" ? x / o.value : x), d);
/**
 * `held` (`in_2997`, after review): for a round's op, the ops of later steps it is not put behind (`floatRounds`). The kernel said the round, made after such a step, changed a face that step made and that
 * its edge does not touch (`ranInto`; a hole drilled beside a fillet): the round is made where the list has it as far as that step goes, and everything else is ordered as without it.
 * `failed` (`in_2977`, after review): steps the kernel could not make in a way that takes the steps after them with it, by id, with what it said. Each is left out, as a step in error is, and says that; the
 * body goes on as it was before it. A round wall's pull that was put before the rounds and the turns and whose name is gone: with it in the list the rounds and the turns made on it failed too and the body shown
 * was the one before the rounds, upright; left out, the rounds and turns are made as they stood and one step is in error, the pull. So is every step put in front of the rounds that the kernel refuses, whatever
 * its reason (`ahead`; `in_2992`, after review: a pull the kernel cannot carry the next faces on for put the round and the turn in error with it).
 * `standing` (`in_3017`): the pulls, by step id, that are not put in front of a cut (`floatRounds`, `cutsPassed`): the kernel said the cut's tool meets what such a pull adds or takes (`crossed`), so the
 * pull is made where the list has it, after the cut, as before `in_3017`.
 */
export function buildGraph(scene: Scene, capture?: Map<string, string>, plain = false, failed?: Readonly<Record<string, string>>, held?: Readonly<Record<string, readonly string[]>>, standing?: ReadonlySet<string>): GraphResult {
  const get = lookup(scene);
  const getScene = get;
  // an edge of the body that a shape is made of, found again from its name when the body has no such edge now (`in_2079`): the name holds the two ends and the middle, so a step made of the body's edges, from before shapes were copied into the sketch, is made as it was drawn
  const named = new Map<Ref, Part>();
  const namedEdge = (r: Ref): Part | undefined => {
    const hit = named.get(r);
    if (hit) return hit;
    const e = decodeEdge(r);
    if (!e) return undefined;
    const base = { origin: "body" as const, plane: null, movable: false };
    const [ca, cb] = [cornerName(e.a), cornerName(e.b)];
    for (const [ref, at] of [[ca, e.a], [cb, e.b]] as const) if (!named.has(ref)) named.set(ref, { ...base, ref, kind: "corner", at });
    const mid = [0, 1, 2].map((i) => (e.a[i]! + e.b[i]!) / 2);
    const straight = [0, 1, 2].every((i) => Math.abs(e.mid[i]! - mid[i]!) < 1e-3);
    const line: Part = { ...base, ref: r, kind: "line", a: ca, b: cb, ...(straight ? {} : { mid: e.mid }) };
    named.set(r, line);
    return line;
  };
  let rims: Rim[] | undefined; // (made when a figure first needs them)
  const ops: KernelOp[] = [];
  const errors: Record<string, string> = {};
  let prev: string | null = null;
  const before = new Map<string, string | null>(); // (the step -> the step it works on: a pivot kept relative is the middle of the body before the first of the turns made together)
  // consecutive fillets (or chamfers) of one kind: the body before the first of them and all of them so far, so that a fillet that cannot be made on its own (next to ones already made) can be tried together with them
  let hollowT: number | null = null; // (the wall of the last hollow: a round or chamfer made on the body after it gets a twin inside, `dec_hollow_remakes_rounds`)
  let chain: { base: string | null; mode: string; mods: { ref: unknown; value: number }[] } | null = null;
  // the extrusions that were asked of the kernel, as they were asked: a repeat of a feature asks for the same again at each place (`dec_feature_feature_repeat`, `in_2704`)
  const extruded = new Map<string, { sketches: KernelOp[]; made: MadeFigure[]; depths: number[]; both: boolean; mode: string }>();

  const profile = (st: Step, refs: readonly Ref[] = st.parts, sid = `s_${st.id}`, withExact = true): KernelOp | string => {
    const get = (r: Ref): Part | undefined => getScene(r) ?? namedEdge(r);
    const first = refs.map((r) => get(r)).find((p) => p?.plane) ?? get(refs[0]!); // (a side that is an edge of the body has no plane of its own: the first that has one says where the shape is, `in_1360`)
    if (!first) return "a part of this step is gone";
    // (a shape whose sides are all edges of the body, a region of a face made of the hole's rim and the like, has no plane of its own: it is the plane of a sketch plane or face of the body that all its corners lie in, `in_2073`)
    const planeOfEdges = (): Plane | undefined => {
      const pts = refs.flatMap((r) => { const l = get(r); return l?.kind === "line" ? [get(l.a), get(l.b)].flatMap((c) => (c?.kind === "corner" ? [c.at] : [])) : []; });
      if (pts.length < 3) return undefined;
      const pl = planesContaining(scene, pts)[0];
      if (!pl) return undefined;
      // (its normal points out of the body, as the arrow of the face does: a positive depth is out, a negative one into the material)
      const bodyAt = Object.values(scene.parts).flatMap((q) => (q.kind === "corner" && q.origin === "body" ? [q.at] : []));
      if (!bodyAt.length) return pl;
      const mid = bodyAt.reduce((s, q) => [s[0] + q[0] / bodyAt.length, s[1] + q[1] / bodyAt.length, s[2] + q[2] / bodyAt.length] as Vec3, [0, 0, 0] as Vec3), n = normalOfPlane(pl);
      return (pl.at[0] - mid[0]) * n[0] + (pl.at[1] - mid[1]) * n[1] + (pl.at[2] - mid[2]) * n[2] >= 0 ? pl : { ...pl, v: [-pl.v[0], -pl.v[1], -pl.v[2]] as Vec3 };
    };
    const plane = first.plane ? get(first.plane) : planeOfEdges();
    if (!plane || plane.kind !== "plane") return "the shape is not on a plane";
    // (the sketch is carried with the body; the extrude reads it back through the moves and turns that came after it, `in_204`; a move of one body of several counts for a sketch drawn on a face of that body, `in_277`)
    // (a gear's sketch is derived from its record, so a move of its body does not carry it: it is not read back through the move, or the bevel's loft stood where the move had taken it and its revolve, whose axis is numbers, where it was, `in_872`)
    const gearMade = !!scene.gears?.some((g) => first.ref.startsWith(`d/${g.id}.`));
    // (`dec_normal_cad_sketches` stage 2, `in_1960`: only a sketch drawn on a face of the body is carried with it now, so only that one is read back; a sketch a body was made from stays where it was drawn)
    // (it is carried by the moves of the body whose face it is on, and by no other: a pin drawn on a block's face and moved by itself leaves its sketch on the block, `in_1961`)
    const back = gearMade || plane.onBody !== true ? NONE : inverse(laterMotion(scene.steps, scene.steps.indexOf(st), (body) => plane.body === body, false, plane.body));
    const id = sid;
    // (a sketch on a face of the body: the face's lasting name and the body before this step, so the kernel puts the sketch where its face is now, `dec_normal_cad_sketches` stage 6, `in_1975`)
    // (`points`: where everything on the plane is drawn, read back as the frame is, for telling which piece of a divided face the sketch is on: the same for every figure and hole of the plane)
    const on = plane.face && prev && back.k === 1 ? { on: { body: prev, name: plane.face, plane: plane.ref, step: st.id, ...(plane.faceCuts ? { cuts: plane.faceCuts, ...(plane.faceOutline ? { outline: plane.faceOutline } : {}), ...(plane.faceSide ? { side: plane.faceSide } : {}), points: drawnPoints(scene, plane).map((p) => [...applyPoint(back, p)].map(r9)) } : {}) } } : {};
    if (first.kind === "circle") {
      const c = pointOf(get, first.center);
      if (!c) return "the circle's centre is gone";
      return { id, type: "sketch", shape: "circle", sides: [first.ref], radius: r6(first.radius * back.k), at: to2d(plane, c, back.k), plane: "XY", origin: 0, frame: frameOf(plane, back), ...on };
    }
    const loop = loopOf(get, refs);
    if (!loop.ok) return loop.error;
    if (loop.corners.some((c) => !pointOf(get, c))) return "a corner of the shape is gone";
    rims ??= bodyRims(scene);
    const steps = loopSteps(get, refs, loop.corners); // (a side that is an arc has its middle point: the kernel draws a true arc through the two corners and it)
    const placed = keepStraight(steps.map((p) => p.at), steps.map((p) => ontoRim(rims!, plane, p.at))); // (the corners on a body's rim: put on it exactly and sent unrounded, `dec_exact_rim_numbers`)
    const all = steps.map((p, i) => to2d(plane, placed[i] ?? p.at, back.k, !!placed[i]));
    // the middles of the arcs that lie on a body's rim, put on the rim and unrounded. The kernel takes them only when the join of the plain figure leaves a face of no area (rounded, the circle through the three points is
    // a millionth off the rim): with them from the start, other joins came out broken
    const onRim = steps.map((p) => (p.mid ? ontoRim(rims!, plane, p.mid) : null));
    // a side that is an exact curve of the sketch (`Line.exact`, `dec_sketch_exact_curve` stage 4) is given to the pen as the curve, not as the arcs that stand for it: the steps that are only its later arcs are left out
    const kept: number[] = [];
    const exacts: (SketchSide | null)[] = [];
    for (let i = 0; i < steps.length; i++) {
      const line = steps[i]!.line ? get(steps[i]!.line!) : undefined;
      let side: SketchSide | null = null, end = i + 1;
      if (withExact && line?.kind === "line" && line.exact && steps[i]!.piece === undefined) {
        while (end < steps.length && steps[end]!.line === line.ref && steps[end]!.piece !== undefined) end++;
        const [pa, pb] = [pointOf(get, line.a), pointOf(get, line.b)];
        const start = steps[i]!.at, stop = steps[end % steps.length]!.at;
        if (pa && pb) {
          const reverse = Math.hypot(pb[0] - start[0], pb[1] - start[1], pb[2] - start[2]) < Math.hypot(pa[0] - start[0], pa[1] - start[1], pa[2] - start[2]);
          const [from, to] = reverse ? [stop, start] : [start, stop]; // (the chord of the line, a to b)
          const [a2, b2] = [to2d(plane, from, back.k), to2d(plane, to, back.k)];
          const len = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
          const perp = cross(normalOfPlane(plane), sub(to, from));
          const left = to2d(plane, [from[0] + perp[0] / (Math.hypot(...perp) || 1) * len, from[1] + perp[1] / (Math.hypot(...perp) || 1) * len, from[2] + perp[2] / (Math.hypot(...perp) || 1) * len], back.k);
          const mirrored = (b2[0] - a2[0]) * (left[1] - a2[1]) - (b2[1] - a2[1]) * (left[0] - a2[0]) < 0;
          side = sketchSide(line.exact, a2, b2, mirrored, reverse);
        }
      }
      kept.push(i); exacts.push(side);
      if (side) i = end - 1;
    }
    // the same figure with a corner where an arc runs over the far point of a body's whole rim: the kernel joins the piece made of it when the join of the plain one comes out broken (`in_2531`, `cornerAtFarPoint`)
    const far = exacts.some((x) => x) ? steps : cornerAtFarPoint(rims, plane, get, steps);
    const alt = far.length === steps.length ? {} : (() => {
      const put = keepStraight(far.map((p) => p.at), far.map((p) => ontoRim(rims!, plane, p.at)));
      return { alt: { points: far.map((p, i) => to2d(plane, put[i] ?? p.at, back.k, !!put[i])), mids: far.map((p) => (p.mid ? to2d(plane, p.mid, back.k) : null)), sides: far.map((p) => (p.line ? (p.piece ? `${p.line}~${p.piece}` : p.line) : "")) } };
    })();
    return { id, type: "sketch", shape: "polygon", ...alt, points: kept.map((i) => all[i]!), sides: kept.map((i) => { const p = steps[i]!; return p.line ? (p.piece ? `${p.line}~${p.piece}` : p.line) : ""; }), ...(kept.some((i) => steps[i]!.mid && !exacts[kept.indexOf(i)]) ? { mids: kept.map((i, k) => (steps[i]!.mid && !exacts[k] ? to2d(plane, steps[i]!.mid!, back.k) : null)) } : {}), ...(exacts.some((x) => x) ? { exacts } : {}), ...(!exacts.some((x) => x) && onRim.some((q) => q) ? { midsOnRim: steps.map((p, i) => (p.mid ? to2d(plane, onRim[i] ?? p.mid, back.k, !!onRim[i]) : null)) } : {}), plane: "XY", origin: 0, frame: frameOf(plane, back), ...on };
  };

  // Each gear's steps are a chain of their own, joined where a step that is not a gear's comes and at the end (`dec_gear_islands`): a gear is made of its own numbers and stands beside the other bodies, so what is worked out for it must not
  // depend on the gears before it (deleting or changing one made every gear after it again: 15 s for a spiral bevel pinion). A gear whose steps are not all of that kind (one that cuts another body) is made in the one chain, as before.
  const island = new Map<string, string>(); // a gear: the last step of its chain
  const pending: string[] = []; // the gears whose chains are not joined yet, in order
  const joined = new Set<string>(); // the gears that were: any step of theirs after that is made in the main chain, where their bodies are
  const flush = (): void => {
    if (!pending.length) return;
    const outs = pending.map((g) => island.get(g)).filter((x): x is string => !!x);
    for (const g of pending) { joined.add(g); island.delete(g); }
    pending.length = 0;
    if (!outs.length) return;
    if (!prev && outs.length === 1) { prev = outs[0]!; return; } // (one gear and nothing else: no join, as before)
    const first = prev ?? outs[0]!;
    ops.push({ id: `j_${first}`, type: "join", target: first, others: prev ? outs : outs.slice(1) });
    prev = `j_${first}`;
  };
  // A step that works on one body by its name (`params.body`: a move, a turn, a scale, a repeat, a reshape of one body of several) whose body was made by a suppressed step cannot be made, and says so here
  // (`dec_feature_history_rows`, `in_2704`). Until `in_2997` the kernel only looked a named body up when there were several, and with one body left did the step to that one, which is another body than the step names; it now says so too (`bodyGone` in the kernel), and this says it first, with the reason (the step is suppressed).
  // A body is named after the step that made it (`x_<step>`, `x_<step>.<n>` for the further ones, `bodies.mjs`).
  const off = scene.steps.filter(isSuppressed).map((x) => `x_${x.id}`);
  /** For a move, turn, scale, mirror or repeat of the whole model: the ops of the steps whose bodies it leaves as they are, made later than it and standing before it (`addedLater`, `in_3017`), for the kernel (`withoutLater`). Nothing for every model made without rolling History back. */
  const exceptOf = (st: Step): { except?: string[] } => { const later = addedLater(scene.steps, st).filter((x) => !isSuppressed(x)).map((x) => `x_${x.id}`); return later.length ? { except: later } : {}; };
  // Whether a later step counts on where a move, turn or scale put the body: a drawing on a face of it, a push / pull, split or hollow that says it is on it (`fbody`: its face may be found by its place, and its
  // distance is carried back over a scale it is put in front of), or a repeat of a feature made before it (the copies are carried by the moves between, `motionBetween`). Then the model is not built on without the
  // step (`holds` on the op, `dec_skip_broken_step`), or the later step would cut or add in another place or by another size. A round is not among them: it is found by its edge's name, or left out and said.
  const drawnOnLater = (st: Step): boolean => {
    const body = st.params.body, at = scene.steps.indexOf(st), after = scene.steps.slice(at + 1).filter((x) => !isSuppressed(x));
    if (after.some((x) => { const f = featureOf(x); return !!f && scene.steps.findIndex((y) => y.id === f) < at; })) return true;
    if (!body) return false;
    if (after.some((x) => x.type !== "edgeMod" && x.params.fbody === body)) return true;
    const onIt = (ref: Ref | null | undefined): boolean => { const pl = ref ? getScene(ref) : undefined; return pl?.kind === "plane" && pl.onBody === true && pl.body === body; };
    return after.some((x) => (x.parts.some((r) => onIt(getScene(r)?.plane)) || ((frozenOf(x)?.ops ?? []) as { on?: { plane?: Ref } }[]).some((o) => onIt(o.on?.plane))));
  };
  const bodyOff = (st: { params: Record<string, number | string> }): string | null => {
    const name = st.params.body ? String(st.params.body) : "";
    return name && off.some((x) => name === x || name.startsWith(`${x}.`)) ? BODY_SUPPRESSED : null;
  };
  const APART = new Set(["extrude", "revolve", "loft", "sweep"]), ON_ITS_OWN = new Set(["combine", "sewBodies", "chamferBody", "chamferEnds", "toothChamfer"]);
  // A fillet or a chamfer belongs to its edge (`dec_rounds_belong_to_edges`, stage 2, `in_2038`, `in_2040`): a step that shapes the body is made on the body before the rounds that end the list, and the rounds are
  // made again on the result, in the order they were made, each finding its edge by its lasting name. A step that needs the rounded shape (it names a face a round made, or is of the body's own edges) is made
  // after the round, where it stands; so is every step that is not listed in `FLOATS`. A round that cannot be made on the new body is left out and said (`lenient`), not a failure of the step.
  let floated = false;
  const ahead: string[] = [];
  const behind: Record<string, string[]> = {};
  const roundIds: string[] = [];
  // (A move is not among them, `in_2951` (1): it shapes nothing, so on its own it stays where it stands. Put in front of the rounds, as it was from `in_2916` on, the rounds were made again on the moved body
  // for nothing: a fillet with no lasting names was looked for where it had been, made as a region, then lost, and the volume changed with every move. A move goes in front only with a later step that
  // shapes the body and is drawn where the move put it, or stays behind a pull that finds its face by name: `floatRounds`.)
  const FLOATS = new Set(["extrude", "revolve", "loft", "sweep", "pushPull"]);
  const dependsOnRound = (st: Step): boolean => {
    if (!roundIds.length) return false;
    const faces = st.parts.flatMap((r) => { const pl = getScene(r)?.plane; const f = pl ? (getScene(pl) as { face?: string } | undefined)?.face : undefined; return f ? [f] : []; });
    const text = JSON.stringify([st.parts, withoutSides(st.params), faces]); // (what bounded the picked piece tells which it was: the step does not need it)
    return roundIds.some((id) => text.includes(`x_${id}:`) || text.includes(`x_${id}.`) || text.includes(`x_${id}_`));
  };
  const retarget = (v: unknown, from: string, to: string | null): void => {
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { if (v[i] === from) v[i] = to; else retarget(v[i], from, to); } return; }
    if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) { const o = v as Record<string, unknown>; for (const k of Object.keys(o)) { if (o[k] === from) o[k] = to; else retarget(o[k], from, to); } }
  };
  // Whether an op is a move, turn or scale that a named pull may be put in front of (`floatRounds`), and whose it is. They change where a body stands and how big it is, and nothing of its shape
  // (the kernel's scale is by one factor in every direction: a round wall stays a round wall).
  // "own": of the whole model, or of the body the step says its face is on (`own`, the step's `fbody`): the step's direction and distance are carried back over it (`carriedBack`, `distanceBack`).
  // "apart": of another body by name (the step says its body and the move says another). It did nothing to the face, so the step is put in front of it with its distance as it is, and the move, turn or scale
  // stays as it stood (before, such a step ended the run and the pull was made on the rounded body: question 2 of `in_2977`). The two names are not proof that they are two bodies when the model is made: with
  // one body left that carries the move's name the kernel moves that one (and where it carries another name, the move is in error: `bodyGone` in the kernel, `in_2997`). A move or a turn is rigid, so a pull along the face's own normal, or of a radius, is the same before it and after it whichever body it moved;
  // a scale is not, so the kernel is told of each such scale (`apart` on the pull) and divides the distance by the ones that do act on the pull's body (`apartScale` in the kernel's `run`).
  // null: not such an op, or of a body by name when the step says none (which body the face is on cannot be told here: the step stays where it stands, as before).
  // (`in_3017`: a step of the whole model that leaves a body made later than itself as it is, `except`. When the pulled face is on such a body, by the body the step says or by the name of its face,
  // which begins with the op that made it, the step did nothing to the face; it is not stepped over, and the pull stays where it stands.)
  const placing = (op: KernelOp, own: string | undefined, face?: string): "own" | "apart" | null => {
    const o = op as unknown as PlacingOp & { body?: string; except?: string[] };
    if (o.type !== "transform" || !(o.mode === "move" || o.mode === "rotate" || (o.mode === "scale" && o.value > MIN_SCALE))) return null;
    if (o.body === undefined && o.except?.some((x) => own === x || !!own?.startsWith(`${x}.`) || !!face?.startsWith(`${x}:`) || !!face?.startsWith(`${x}.`))) return null;
    if (o.body === undefined || o.body === own) return "own";
    return own !== undefined ? "apart" : null;
  };
  /** A move of the whole model along a line (no body named): the one step a figure-made step, drawn where the body stands after it, takes in front of the rounds with it (`floatRounds`). */
  const wholeMove = (op: KernelOp): boolean => { const o = op as unknown as PlacingOp & { body?: string; except?: string[] }; return o.type === "transform" && o.mode === "move" && o.body === undefined && !o.except?.length; };
  /** Whether a round finds every one of its edges by a lasting name (its own, and those of its twin inside a hollow): such a round can be made on the body where a move has put it; one found by place cannot. */
  const namedRound = (op: KernelOp): boolean => {
    const o = op as unknown as { ref?: unknown; inner?: { ref?: unknown } };
    const refs = [o.ref, o.inner?.ref].flatMap((r) => (Array.isArray(r) ? r : r ? [r] : [])) as { name?: string }[];
    return refs.length > 0 && refs.every((r) => !!r?.name);
  };
  // A turn (or a scale) that is stepped over keeps the point it was about (`in_2977`). A turn with no point of its own is about the middle of the box of the body it was made on (or of the body before the first of the turns made
  // together, with an offset: `pivotFrom`), and that body now has the pull in it: the box of a wall that grew is another, so the body would be turned about another point and stand somewhere else than where the
  // person pulled it. So the rounds and the moves and turns are also made as they stood, without the pull, beside the model (ids marked with `ASIDE` and the pull's own step: no step's, so nothing of them is said
  // or shown, and the answer is the last op's as before), and each stepped-over turn takes its point from those. They do not change with the pull's distance, so the kernel keeps them while a size is dragged.
  // A turn about a point the step gives needs none of this; when every one is so, nothing is added. (A pull whose wall's name is gone is no reason for them: `compile` asks for the model again with that
  // step left out and in error, `failed`, so the body shown is the model without the pull whatever the turns are about.)
  // Each set has the id of the step it is made for (after review): a second pull that steps over a further turn has a set of its own, made on the body with the first pull in it, and the first pull's turns go
  // on taking their points from the first set (with one id for both, the second set took the first's place and the first turn was about another point).
  // Called before the rounds are put on the pull, with the rounds and the moves and turns the pull is put in front of (`tail`); changes the turns in it, returns the ops to stand beside.
  const heldPivots = (tail: KernelOp[], step: string): KernelOp[] => {
    type Fig = { profile: string; holes?: string[] };
    type T = { id: string; type: string; mode?: string; target?: string | null; pivot?: number[]; pivotFrom?: { op: string; offset: number[] }; lenient?: true; on?: { body?: string }; profile?: string; holes?: string[]; also?: Fig[]; over?: unknown };
    const inRun = new Set(tail.map((o) => o.id));
    const needs = (tail as unknown as T[]).filter((o) => (o.mode === "rotate" || o.mode === "scale") && (o.pivotFrom ? inRun.has(o.pivotFrom.op) : !o.pivot));
    if (!needs.length) return [];
    const was = (id: string): string => `${id}${ASIDE}${step}`;
    const asWas = (id: string): string => (inRun.has(id) ? was(id) : id);
    // (`in_3017`: a cut the pull is put in front of stands in the run too. The turns take their points from the bodies before them, so what stands after the last body a turn needs is not made beside the
    // model: a cut made after the turns is not cut a second time for nothing. A cut that stands before a turn is made there as it stood, of its own figures, and is not told of the pull, `over`.)
    const source = (o: T): string => (o.pivotFrom && inRun.has(o.pivotFrom.op) ? o.pivotFrom.op : o.target!);
    const upTo = tail.some(plainCut) ? Math.max(...needs.map((o) => tail.findIndex((q) => q.id === source(o)))) + 1 : tail.length;
    const copies = (JSON.parse(JSON.stringify(tail.slice(0, upTo))) as T[]).map((o) => {
      const c: T = { ...o, id: was(o.id) };
      if (c.target) c.target = asWas(c.target);
      if (c.pivotFrom) c.pivotFrom = { ...c.pivotFrom, op: asWas(c.pivotFrom.op) };
      if (c.on?.body) c.on = { ...c.on, body: asWas(c.on.body) };
      if (c.profile) c.profile = asWas(c.profile);
      if (c.holes) c.holes = c.holes.map(asWas);
      if (c.also) c.also = c.also.map((f) => ({ ...f, profile: asWas(f.profile), ...(f.holes ? { holes: f.holes.map(asWas) } : {}) }));
      if (c.type === "edgeMod") c.lenient = true;
      delete c.over;
      return c;
    });
    for (const o of needs) o.pivotFrom = o.pivotFrom ? { ...o.pivotFrom, op: was(o.pivotFrom.op) } : { op: was(o.target!), offset: [0, 0, 0] };
    return copies as unknown as KernelOp[];
  };
  /** The ops that are a step's own extrusion (not a copy a repeat of the feature made, whose id is longer): only such a one is a cut a pull may be put in front of (`floatRounds`). */
  const extrusions = new Set(scene.steps.filter((x) => x.type === "extrude").map((x) => `x_${x.id}`));
  type CutOp = { id: string; type: string; mode?: string; distance: number; slant?: unknown; preview?: unknown; profile: string; holes?: string[]; also?: { profile: string; holes?: string[]; distance?: number }[]; over?: { pull: string; name: string; distance: number }[] };
  /** A cut by a figure pushed straight in, of a step of the list: what a pull of a flat face may be put in front of. */
  const plainCut = (op: KernelOp): boolean => { const o = op as unknown as CutOp; return o.type === "extrude" && o.mode === "cut" && !o.preview && extrusions.has(o.id) && Number.isFinite(Number(o.distance)); };
  /** The figures (sketch ops) an extrusion is made of. */
  const figuresIn = (op: KernelOp): Set<string> => { const o = op as unknown as CutOp; return new Set([o.profile, ...(o.holes ?? []), ...(o.also ?? []).flatMap((f) => [f.profile, ...(f.holes ?? [])])]); };
  /**
   * The cuts a pull of a flat face is put in front of (`floatRounds`, `in_3017`), each kept what it was. `tail`: the ops the pull is put in front of, as they stand; `depth`: the pull's distance where it
   * stands in the list, after all of them. Gives each such cut as it is to be asked now (`out`, by id; the ops of `tail` are not changed), or says false when one cannot be kept and the pull must stay
   * behind it.
   * - A cut drawn on the pulled face itself (every figure of it is on the face of that name): the kernel puts its figures where the face is now, on the moved face, so each depth is changed by the pull's
   *   distance and the cut ends where it ended: a blind hole keeps its bottom and its walls reach the moved face, exactly what a pull made after the cut gives (the face is pulled with its hole in it). A
   *   cut that stays through is through all the same. A face pushed in to the hole's bottom or past it leaves no cut to ask for: false.
   * - Any other cut (on another face, on a plane of the world, slanted): it is asked as it stood, and told of the pull (`over`: the pull's op, the face's name, the distance as it is where the cut
   *   stands). Made after the pull it gives the same body as before the pull only when its tool keeps clear of what the pull added and of the face as it was; the kernel looks (`pullsMet`) and says the
   *   pulls it met (`crossed`), and `compile` asks again with those made where the list has them (`standing`).
   * The distance where a cut stands: the pull's, taken back through the scales of the face's own body that stand after the cut (`distanceBack`).
   */
  const cutsPassed = (tail: readonly KernelOp[], pull: string, name: string, cuts: { cuts?: string[] }, depth: number, own: string | undefined, out: Map<string, KernelOp> | null): boolean => {
    for (let i = 0; i < tail.length; i++) {
      if (!plainCut(tail[i]!)) continue;
      const o = tail[i] as unknown as CutOp;
      const d = distanceBack(depth, tail.slice(i + 1).filter((q) => placing(q, own, name) === "own") as unknown as PlacingOp[]);
      const figs = figuresIn(tail[i]!);
      const drawn = tail.filter((q) => q.type === "sketch" && figs.has(q.id)) as unknown as { on?: { name?: string; via?: unknown } }[];
      if (o.slant || !drawn.length || !drawn.every((q) => q.on?.name === name && !q.on.via)) { out?.set(o.id, { ...o, over: [...(o.over ?? []), { pull, name, distance: d, ...(cuts.cuts ? { cuts: cuts.cuts } : {}) }] } as unknown as KernelOp); continue; }
      const moved = (v: number): number => v - d; // (from the moved face to where the figure ended: along the face's own facing, which is the figure's plane's)
      const kept = (v: number): boolean => Math.sign(moved(v)) === Math.sign(v) && Math.abs(moved(v)) > MIN_DEPTH;
      const ds = [o.distance, ...(o.also ?? []).flatMap((f) => (f.distance === undefined ? [] : [f.distance]))];
      // A cut that ends above the moved face, wholly in the air now (the face pushed in past the cut's bottom, `in_3059`): there is nothing of it left, so it is dropped (`gone`) and the pull is in front of it.
      if (ds.every((v) => Math.sign(moved(v)) !== Math.sign(v) || Math.abs(moved(v)) <= MIN_DEPTH) && ds.every((v) => Math.abs(v) < Math.abs(d) + MIN_DEPTH && Math.sign(v) === Math.sign(d))) { out?.set(o.id, { ...o, gone: true } as unknown as KernelOp); continue; }
      if (!ds.every(kept)) return false;
      out?.set(o.id, { ...o, distance: moved(o.distance), ...(o.also ? { also: o.also.map((f) => (f.distance === undefined ? f : { ...f, distance: moved(f.distance) })) } : {}) } as unknown as KernelOp);
    }
    return true;
  };
  const floatRounds = (st: Step, n0: number, prev0: string | null): void => {
    if (!prev0) return;
    if (st.type === "pushPull" && st.params.fname === undefined && st.params.cax === undefined) return; // (a flat face with no lasting name: found where it was drawn, so after the rounds)
    // The second try (`dec_rounds_belong_to_edges`): `plain` is the graph with the rounds where they stood, asked for when the kernel could not make the model with them floated (a round that a later cut breaks the edge of,
    // a hollow that cannot be offset round it). Only a pull made after the rounds (`early`) still goes before them, as before the rounds floated.
    const inPlain = st.type === "pushPull" && Number(st.params.early) === 1;
    if (plain && !inPlain) return;
    if (st.type !== "pushPull" && st.parts.some((r) => r.startsWith("b/"))) return; // (a shape made of the body's own edges)
    // A pull or a sideways move of a round wall that has a lasting name (`in_2977`; a pull of a flat face that has one, `in_2992`, below): the name finds the wall wherever the body stands, and what the step does is the same on the body before it was moved, turned
    // or scaled (a radius changes by a distance, which a scale divides, `distanceBack`; a move is turned back, `carriedBack`). So the whole-body moves, turns and scales that stand between the rounds and the step
    // are stepped over: the step is made before the rounds, the rounds on it, and the moves and turns after them, as they stood. The rounds stay on the body they were made on (their edges and regions are kept by
    // place, which a turn changes). Nothing else is stepped over (a mirror or a repeat makes more bodies or faces, and is no move of the whole): there the step is made where it stands. A step with no name is
    // found where it was recorded, after the moves and turns, so it stays there too.
    // A pull of a flat face that has a lasting name is the same (`in_2992`): the kernel finds the face by the name and pulls it along the face's own normal as the body has it (`namedRef`), so only the distance is
    // carried back, through the scales. Left after the turn it was made on the rounded body: the round on its edge was carried on as a surface (a post grew out of a rounded corner and the face stayed, a chamfer
    // grew by the pull) or could not be (a rounded rim: refused, `sideOf` in the kernel's `faceExtend`).
    const pulled = ops[ops.length - 1] as unknown as { id: string; type: string; ref?: { name?: string }; distance?: unknown; through?: unknown };
    const depth0 = Number(pulled.distance); // (the pull's distance as the step has it, where it stands in the list)
    const flatNamed = (pulled.type === "faceExtend" || pulled.type === "faceExtrude") && pulled.ref?.name !== undefined;
    // After review (`in_2992`): the rounds and the moves and turns need not stand in two runs, the rounds first. A round made after a turn (round, turn, round, then the pull) left the pull after the turn and
    // the first round, on the rounded body again. So what the step is put in front of is every round and every whole-body move, turn and scale that ends the list, in whatever order they stand, one made on the
    // other, from the first round on (`tail`): each is then made as it stood, a round made after a turn on the turned body as before. Another body's move, turn or scale is among them (`placing`, "apart").
    const named = st.type === "pushPull" && ((st.params.cax !== undefined && st.params.fname !== undefined) || flatNamed);
    const own = st.params.fbody !== undefined ? String(st.params.fbody) : undefined;
    // (a wall moved sideways goes by a direction in the world, which another body's turn or scale would have to be carried back over if it acted on this body after all: only its move is stepped over)
    const over = (op: KernelOp): boolean => { const kind = placing(op, own, pulled.ref?.name); return kind === "own" || (kind === "apart" && (pulled.type !== "cylMove" || (op as unknown as PlacingOp).mode === "move")); };
    // A step with no name (a figure drawn on the body, a wall found by its numbers) is written for the body where it stands: after the whole-body moves made since the rounds. Those moves go in front of the
    // rounds with it, in their order, then the step, then the rounds on the result (`in_2845`; from `in_2916` to `in_2951` the move had gone in front by itself, which is no longer so, see `FLOATS`).
    let first = n0;
    // (a round the kernel said this step's faces are cut by when it is made after the step, `held`: it stays in front of the step, and so does what stands before it. A run of rounds tried together stays
    // whole on its side of the step: the ones together with a round that stays would otherwise be tried again from a body that has not this step in it.)
    const mine = held ? new Set(ops.slice(n0).map((o) => o.id)) : null;
    const stays = (o: KernelOp): boolean => !!mine && o.type === "edgeMod" && !!held![o.id]?.some((id) => mine.has(id));
    // A cut that stands between the rounds and a pull of a flat face that has a lasting name (`in_3017`; open point i of `in_2992`: fillet, turn, a hole in the top, the top pulled). Left there, the pull
    // was made after the cut and so on the rounded body, where a round on the face's edge is carried on as a surface: the top stayed and a post grew out of the rounded corner (61 478.25 mm3 for 68 426.54).
    // The pull is put in front of the cut too, with the rounds and the turns, and the cut stays what it was (`cutsPassed` below, where the pull is put in front): the same place, its bottom where it was,
    // its walls up to the moved face. Only a cut by a figure pushed straight in (an extrude that says it cuts), of a step of the list; anything else that stands there ends the run as before.
    const mayPass = flatNamed && pulled.through === undefined && Number.isFinite(depth0) && !standing?.has(st.id) && !ops.slice(n0).some((o) => (o as { region?: boolean }).region);
    const reach = (cuts: boolean): number => {
      let at = n0, want: string | null | undefined = prev0;
      while (at > 0) {
        const o = ops[at - 1]!;
        if (o.id !== want || stays(o)) break;
        if (o.type === "edgeMod" || (named ? over(o) : wholeMove(o))) { at--; want = (o as { target?: string | null }).target; continue; }
        if (!cuts || !plainCut(o) || pulled.ref!.name!.startsWith(`${o.id}:`) || (pulled.ref as { cuts?: string[] }).cuts?.some((c) => stepOfCut(c) === o.id)) break; // (a face the cut itself made, a pocket's floor, is not there before the cut; nor is a piece of a face the cut divided)
        const figs = figuresIn(o);
        let from = at - 1;
        while (from > 0 && ops[from - 1]!.type === "sketch" && figs.has(ops[from - 1]!.id)) from--;
        if (at - 1 - from !== figs.size) break; // (its figures do not all stand right before it: left where it is)
        at = from; want = (o as { target?: string | null }).target;
      }
      return at;
    };
    const startOf = (cuts: boolean): number => {
      let first = reach(cuts);
      if (first > 0 && stays(ops[first - 1]!)) {
        const headIn = (o: KernelOp, from: number): boolean => { const base = (o as unknown as { together?: { base: string | null } }).together?.base; return base === undefined || ops.slice(from, n0).some((r) => r.type === "edgeMod" && (r as { target?: string | null }).target === base); };
        while (first < n0 && (ops[first]!.type !== "edgeMod" || !headIn(ops[first]!, first))) first++;
      }
      while (first < n0 && ops[first]!.type !== "edgeMod") first++; // (a move or a turn with no round before it has nothing to be put in front of; nor has a cut)
      return first;
    };
    first = startOf(mayPass);
    if (mayPass && !cutsPassed(ops.slice(first, n0), pulled.id, pulled.ref!.name!, pulled.ref as { cuts?: string[] }, depth0, own, null)) first = startOf(false); // (a cut the pull cannot be put in front of: as before, the pull stays behind it)
    if (first === n0 || dependsOnRound(st)) return;
    type Tail = { id: string; type: string; target: string | null; mode?: string; value?: number; body?: string; together?: { base: string | null }; lenient?: true; shifts?: number[][]; past?: string[] };
    const tail = ops.slice(first, n0) as unknown as Tail[];
    const rounds = tail.filter((o) => o.type === "edgeMod"), placings = tail.filter((o) => o.type === "transform");
    // (a round found by where its edge was cannot be made on the body a move has put elsewhere: the step then stays where it stands, after the rounds, as the list has it)
    if (!named && placings.length && !rounds.every((r) => namedRound(r as unknown as KernelOp))) return;
    const fresh = ops.slice(n0);
    const base = tail[0]!.target, end = prev!;
    /** the body each round of the run was made on, as the list has it: a round tried together with the ones before it (`together`) starts from the body before the first of them, which is another now */
    const stood = new Map(rounds.map((r) => [r.id, r.target]));
    let after: Tail[];
    if (named) {
      // the pull, the rounds on it, and the moves and turns after them as they stood
      for (const o of fresh) retarget(o, prev0, base);
      const carried = placings.filter((o) => placing(o as unknown as KernelOp, own, pulled.ref?.name) === "own") as unknown as PlacingOp[]; // (the moves and turns of the face's own body that are stepped over, in their order)
      const apart = placings.filter((o) => o.mode === "scale" && placing(o as unknown as KernelOp, own, pulled.ref?.name) === "apart").map((o) => ({ body: o.body!, scale: o.value! }));
      if (placings.length) for (const o of fresh as unknown as { type: string; ref?: Record<string, unknown>; delta?: unknown; distance?: unknown; apart?: unknown }[]) {
        const flat = o.type === "faceExtend" || o.type === "faceExtrude";
        if (o.type !== "cylRadius" && o.type !== "cylMove" && !flat) continue;
        o.ref = { ...o.ref, moved: true }; // (its numbers are of the place after the moves and turns: only the name finds the wall, or the flat face, here)
        if (o.type === "cylMove") o.delta = carriedBack(o.delta as number[], carried);
        else if (flat) o.distance = distanceBack(Number(o.distance), carried); // (along the face's own normal, which the kernel reads from the face where it is)
        else o.delta = distanceBack(Number(o.delta), carried);
        if (apart.length && o.type !== "cylMove") o.apart = apart;
      }
      const aside = placings.length ? heldPivots(tail as unknown as KernelOp[], st.id) : [];
      if (mayPass) { const kept = new Map<string, KernelOp>(); cutsPassed(tail as unknown as KernelOp[], pulled.id, pulled.ref!.name!, pulled.ref as { cuts?: string[] }, depth0, own, kept); for (let i = 0; i < tail.length; i++) { const now = kept.get(tail[i]!.id); if (now) tail[i] = now as unknown as Tail; } for (const [id, o] of kept) if ((o as { gone?: boolean }).gone) { const at = tail.findIndex((q) => q.id === id), figs = figuresIn(o); let start = at; while (start > 0 && (tail[start - 1] as unknown as KernelOp).type === "sketch" && figs.has(tail[start - 1]!.id)) start--; tail.splice(start, at - start + 1); } } // (a cut with nothing left of it is not made, and nor are its figures) // (after the copies beside the model were made: those are the cuts as they stood, without the pull)
      if (fresh.some((o) => (o as { region?: boolean }).region)) {
        // The pull is asked for its region alone (the drag preview, `regionGraph` in `interaction/frame.ts`; `dec_tool_region`): the piece the pull would add, which is no body. No round is made on it, and
        // it is put where the person sees the body: by the moves, turns and scales of the face's own body that the pull was put in front of, each on the one before, the turns about the points they keep
        // (`heldPivots` above: the middle of the body as it stood, not of the region). Another body's move did nothing to the face and is left out. Before (`in_2992`, open point iii; mended `in_2997`), the
        // region was asked for on the body before the rounds and turns and drawn on the body after them: the region of an upright body beside a turned one.
        after = carried as unknown as Tail[];
        let on = end;
        for (const m of after) { m.target = on; on = m.id; }
        ops.splice(first, ops.length - first, ...aside, ...fresh, ...(after as unknown as typeof ops));
        prev = on;
        return;
      }
      tail[0]!.target = end;
      after = tail;
      ops.splice(first, ops.length - first, ...aside, ...fresh, ...(after as unknown as typeof ops));
    } else {
      // the whole-body moves made since the rounds, the step on the moved body, then the rounds, each on the one before
      let from = base;
      for (const m of placings) { m.target = from; from = m.id; }
      if (from !== prev0) for (const o of fresh) retarget(o, prev0, from);
      let on: string | null = end;
      for (const r of rounds) { r.target = on; on = r.id; }
      after = rounds;
      ops.splice(first, ops.length - first, ...(placings as unknown as typeof ops), ...fresh, ...(after as unknown as typeof ops));
    }
    // (a run of rounds tried together starts from the body its first round is made on now)
    const startsNow = (was: string | null): string | null | undefined => { const head = rounds.find((r) => stood.get(r.id) === was); return head ? head.target : undefined; };
    // (what was put in front of each round, for the kernel to say when the round then cuts into what one of those steps made, `roundRanInto`, and `compile` to keep the round in front of that step, `held`.
    // Not a pull: a round kept in front of a pull is the pull made on the rounded body, which is what the rounds are put last to avoid.)
    const made = st.type === "pushPull" ? [] : fresh.filter((o) => o.type !== "sketch").map((o) => o.id);
    // (how far the pull moves what it pulls, as the rounds stand: the kernel takes an edge moved by just that for the round's own and says nothing, `movedOver`)
    const shift = ((): number[] | null => {
      if (!named) return null;
      const move = fresh.find((o) => o.type === "cylMove") as unknown as { delta: number[] } | undefined;
      if (move) return move.delta;
      const flat = fresh.find((o) => o.type === "faceExtend" || o.type === "faceExtrude") as unknown as { ref: { n: number[] } } | undefined;
      if (!flat) return null;
      return carriedBack(flat.ref.n.map((v) => v * depth0), placings.filter((o) => placing(o as unknown as KernelOp, own, pulled.ref?.name) === "own") as unknown as PlacingOp[]);
    })();
    for (const r of rounds) {
      r.lenient = true;
      if (shift) r.shifts = [...(r.shifts ?? []), shift];
      if (made.length) r.past = [...(r.past ?? []), ...made];
      if (r.together) { const now = startsNow(r.together.base); if (now !== undefined) r.together = { ...r.together, base: now }; }
    }
    // The rounds that end the list go on being tried together with a round made next only when what was put in front of them is a pull, which was so before the rounds floated (`early`). A figure-made step
    // that stood between two rounds parted them in the list, and still does (`in_2951` (3)): with the run kept across it, the rounds of separate parts of an assembly were tied `together`, a fallback none of
    // them needed, and the model could no longer be opened part by part (`planPieces` refuses a graph with such a round).
    if (chain) { const now = st.type === "pushPull" ? startsNow(chain.base) : undefined; chain = st.type !== "pushPull" ? null : now !== undefined ? { ...chain, base: now } : chain; }
    floated = true;
    // (after review, `in_2992`) a step that the second try puts in front too (`plain` above): when the kernel cannot make it, the second try is no help, and `compile` asks again without it (`ahead`)
    if (inPlain) { ahead.push(st.id); behind[st.id] = after.map((o) => o.id); }
    prev = after[after.length - 1]!.id; // (the body after this step is the last round's, or the last move's or turn's, as it was before the step was put in front of them)
  };
  for (const st of madeOrder(scene.steps)) { // (a push / pull that takes holes along is made before them, `dec_fastener_holes_follow_face`)
    // a suppressed step is left out (`dec_feature_history_rows`, `in_2704`): nothing is asked of the kernel for it and the body goes on as it was before it, the way it does past a step that could not be made
    // (`errors[st.id]` below: no operation, `prev` as it was). A later step that needs what it made is refused by the kernel, or just below here, in the words a failed step has; unsuppressed, they are all made again.
    if (isSuppressed(st)) continue;
    if (failed?.[st.id] !== undefined) { errors[st.id] = failed[st.id]!; continue; }
    const xid = `x_${st.id}`;
    const gear = typeof st.params.gear === "string" && scene.gears?.some((g) => g.id === st.params.gear) ? (st.params.gear as string) : null;
    const apart = !!gear && !joined.has(gear) && ((APART.has(st.type) && st.params.mode === "new") || (ON_ITS_OWN.has(st.type) && island.has(gear)));
    if (!apart) flush(); // (a step that is not a gear's own chain is made after all the chains are joined)
    const outer: string | null = prev;
    const n0 = ops.length, prev0: string | null = prev;
    if (apart) prev = island.get(gear!) ?? null;
    switch (st.type) {
      case "extrude": {
        const depths = figureDepths(st);
        if (depths.some((d) => !(Math.abs(d) >= MIN_DEPTH))) { errors[st.id] = "a distance of 0 makes nothing: type a number above or below 0"; break; } // (a kept project may hold a depth of 0: the kernel does not come back from a prism of no height, so it is not asked)
        // each figure (the first, then siblings extruded together) is a sketch, and the figures drawn inside it are sketches that are cut out of it
        const made: { profile: string; holes: string[] }[] = [];
        let bad = "";
        const fz = frozenOf(st); // (an unlinked extrusion is made of the figures it kept, not of the sketch as it is now)
        const opsFrom = ops.length;
        // (a kept figure drawn on a face says the body it was on when it was kept, `on.body`, which was the body before this step then. It is the body before this step now that the kernel is to find the face
        // on, as for a figure read from the sketch (`profile`): a step put before this one, taken away or moved in the list since has changed which that is, `in_2991` rows 12 and 27)
        if (fz) { ops.push(...(fz.ops as KernelOp[]).map((o) => { const on = (o as { on?: { body?: string } }).on; return on && prev && on.body !== prev ? ({ ...o, on: { ...on, body: prev } } as KernelOp) : o; })); made.push(...fz.made); }
        else figuresOf(st).forEach((fig, n) => {
          if (bad) return;
          const sk = profile(st, fig.outer, n ? `s_${st.id}_f${n}` : `s_${st.id}`);
          if (typeof sk === "string") { bad = sk; return; }
          const holes: string[] = [];
          fig.holes.forEach((h, i) => {
            const hs = profile(st, h, `s_${st.id}_f${n}h${i}`);
            if (typeof hs === "string") bad = hs; else { ops.push(hs); holes.push(hs.id); }
          });
          ops.push(sk);
          made.push({ profile: sk.id, holes });
        });
        if (bad) { errors[st.id] = bad; break; }
        if (capture && !fz) capture.set(st.id, JSON.stringify({ ops: ops.slice(opsFrom), made }));
        if (!prev && st.params.mode === "cut") { errors[st.id] = "there is nothing to cut from (the body it cut is gone)"; break; }
        const both = Number(st.params.both ?? 0) === 1; // (`dec_cut_tools`: the tool goes the depth one way and the depth the other from the same plane, `in_1348`)
        // a cut that stays through (`dec_feature_through_cut`): the kernel is told, for each way the cut goes, that it is kept through or is to be judged; the figures of the other way are marked, so it can tell the two ways apart.
        // Only a step that has the mark says anything here: every other extrusion is sent as it always was.
        const thr = throughAsk(st);
        const mode = !prev ? "add" : st.params.mode === "add" || st.params.mode === "cut" || st.params.mode === "new" ? String(st.params.mode) : "cutOrAdd";
        ops.push(extrudeOp(xid, made, depths, both, thr, prev, mode, { ...(typeof st.params.slash === "string" ? { prism: slashPrism(st.params.slash, Math.abs(depths[0]!)) } : {}), ...(st.params.slantx !== undefined || st.params.slanty !== undefined ? { slant: [Number(st.params.slantx ?? 0), Number(st.params.slanty ?? 0)] } : {}), ...(st.params.preview ? { preview: true } : {}) }, throughWalls(st))); // (onto a body: a new piece while it only touches the body or stands apart, a cut as soon as it goes into it: `in_193`; the step says which when it was made, so that a body that grows later does not turn a piece into a cut: `in_295`)
        { const mine = new Set(made.flatMap((m) => [m.profile, ...m.holes])); extruded.set(st.id, { sketches: ops.filter((o) => o.type === "sketch" && mine.has(o.id)), made, depths, both, mode }); }
        prev = xid;
        break;
      }
      case "revolve": {
        // a figure (and the figures drawn inside it, which are holes) turned about a line in its own plane, any angle, with an advance along the axis for a spiral; or, the axis being the plane's normal, carried along it while it
        // turns (a twisted extrusion) (`dec_spiral_extrude`, `in_427`, `in_429`); the axis is stored as numbers (a point on it and its direction), as a push / pull stores its face
        const figs = figuresOf(st);
        if (figs.length > 1) { errors[st.id] = "a revolve takes one figure at a time"; break; }
        const sk = profile(st, figs[0]!.outer);
        if (typeof sk === "string") { errors[st.id] = sk; break; }
        const holes: string[] = [];
        let bad = "";
        figs[0]!.holes.forEach((h, i) => { const hs = profile(st, h, `s_${st.id}h${i}`); if (typeof hs === "string") bad = hs; else { ops.push(hs); holes.push(hs.id); } });
        if (bad) { errors[st.id] = bad; break; }
        const p = st.params;
        if (!prev && p.mode === "cut") { errors[st.id] = "there is nothing to cut from (the body it cut is gone)"; break; }
        ops.push(sk);
        ops.push({ id: xid, type: "revolve", profile: sk.id, ...(holes.length ? { holes } : {}), axis: { p: [Number(p.ax), Number(p.ay), Number(p.az)], d: [Number(p.dx), Number(p.dy), Number(p.dz)] }, angle: Number(p.angle ?? 0), advance: Number(p.advance ?? 0), ...(prev ? { target: prev } : {}), mode: !prev ? "add" : p.mode === "add" || p.mode === "cut" || p.mode === "new" ? String(p.mode) : "cutOrAdd" });
        prev = xid;
        break;
      }
      case "loft": {
        // two or more sketches joined side to side (`dec_loft_sketches`): each figure of the step is a section, in the order given; the outlines are matched (split, started and turned as the step says) or refused
        const figs = figuresOf(st);
        if (figs.length < 2) { errors[st.id] = "a loft needs two or more sketches"; break; }
        const sections: { sk: KernelOp; holes: KernelOp[] }[] = [];
        let bad = "";
        figs.forEach((fig, n) => {
          if (bad) return;
          const sk = profile(st, fig.outer, `s_${st.id}_f${n}`, false);
          if (typeof sk === "string") { bad = sk; return; }
          const holes: KernelOp[] = [];
          fig.holes.forEach((h, i) => { const hs = profile(st, h, `s_${st.id}_f${n}h${i}`, false); if (typeof hs === "string") bad = hs; else holes.push(hs); });
          sections.push({ sk, holes });
        });
        if (bad) { errors[st.id] = bad; break; }
        if (sections.some((s) => s.holes.length !== sections[0]!.holes.length)) { errors[st.id] = "the sketches have different numbers of holes: each hole must have one in every sketch to join to"; break; }
        const nums = (v: unknown) => String(v ?? "").split(",").map(Number);
        const chosen = { shift: nums(st.params.shift), rev: String(st.params.rev ?? "").split(",").map((x) => x === "1"), splitToMatch: !!st.params.split };
        const matched = matchSections(sections.map((s) => s.sk), chosen);
        if (!matched.ok) { errors[st.id] = matched.why; break; }
        matched.sketches.forEach((s) => ops.push(s));
        const given: string[] = matched.asGiven ? ["main"] : [];
        // a hole with as many parts as its outline starts and turns with it, or the wall between them would twist one way outside and another inside
        const holes = sections.map((s) => [...s.holes]);
        if (matched.asGiven) holes[0]!.forEach((_, i) => {
          if (!holes.every((h, n) => h[i]!.shape === "polygon" && partsOf(h[i]!) === partsOf(matched.sketches[n]!))) return;
          const with_ = matchSections(holes.map((h) => h[i]!), chosen);
          if (!with_.ok || !with_.asGiven) return;
          with_.sketches.forEach((s, n) => { holes[n]![i] = s; });
          given.push(`hole${i}`);
        });
        holes.forEach((hs) => hs.forEach((h) => ops.push(h)));
        ops.push({ id: xid, type: "loft", sections: sections.map((s, i) => ({ profile: matched.sketches[i]!.id, holes: s.holes.map((h) => h.id) })), smooth: st.params.ruled ? false : true, ...(given.length ? { given } : {}) /* (a start point or a direction was chosen: the kernel is not to line these outlines up its own way over it) */, ...(Number(st.params.maxDegree) > 0 ? { maxDegree: Number(st.params.maxDegree) } : {}), ...(typeof st.params.gear === "string" && scene.gears?.some((g) => g.id === st.params.gear && g.spec.wheel) ? { matched: true } : {}), ...(typeof st.params.gear === "string" ? { trusted: true } : {}), ...(prev ? { target: prev } : {}), mode: !prev ? "add" : st.params.mode === "add" || st.params.mode === "cut" || st.params.mode === "new" ? String(st.params.mode) : "cutOrAdd" });
        prev = xid;
        break;
      }
      case "sweep": {
        // a figure (and the figures drawn inside it, holes) carried along a path of lines and arcs (`dec_sweep`): the path is the lines, named, read from the scene here so that it follows an edit of them (`in_445`)
        const figs = figuresOf(st);
        if (figs.length !== 1) { errors[st.id] = "a sweep takes one shape at a time"; break; }
        const sk = profile(st, figs[0]!.outer);
        if (typeof sk === "string") { errors[st.id] = sk; break; }
        const holes: string[] = [];
        let bad = "";
        figs[0]!.holes.forEach((h, i) => { const hs = profile(st, h, `s_${st.id}h${i}`); if (typeof hs === "string") bad = hs; else { ops.push(hs); holes.push(hs.id); } });
        if (bad) { errors[st.id] = bad; break; }
        const lines = String(st.params.path ?? "").split(",").filter(Boolean) as Ref[];
        if (!lines.length) { errors[st.id] = "choose the path to carry the shape along"; break; }
        if (lines.some((r) => !get(r))) { errors[st.id] = "a line of the path is gone"; break; }
        const walked = walkPath(get, lines);
        if (!walked.ok) { errors[st.id] = walked.why; break; }
        const path = walked.sides.map((x) => ({ a: [...x.a], b: [...x.b], ...(x.m ? { m: [...x.m] } : {}) }));
        if (st.params.place === "path") {
          // "along the line" (`dec_sweep_modes`): a copy of the shape, the middle of its box on the start of the path, square to the path there
          const pl = get(get(figs[0]!.outer[0]!)?.plane ?? ("" as Ref));
          if (pl && pl.kind === "plane") {
            const back = pl.onBody !== true ? NONE : inverse(laterMotion(scene.steps, scene.steps.indexOf(st), (body) => pl.body === body, false, pl.body));
            const start = pathStart(walked.sides, { at: pl.at, n: normalOfPlane(pl) });
            const fr = { origin: [...start.point].map(r9), xDir: [...squareXDir(start.tangent, applyDir(back, normalize(pl.u)))].map(r9), normal: [...start.tangent].map(r9) };
            type Flat = { points?: number[][]; mids?: (number[] | null)[]; at?: number[]; frame?: unknown };
            const box: number[][] = [];
            const o = sk as unknown as Flat;
            if (o.points) box.push(...o.points, ...((o.mids ?? []).filter(Boolean) as number[][])); else if (o.at) box.push(o.at);
            const ext = (i: number) => [Math.min(...box.map((q) => q[i]!)), Math.max(...box.map((q) => q[i]!))];
            const [ex, ey] = [ext(0), ext(1)];
            const c = [r6((ex[0]! + ex[1]!) / 2), r6((ey[0]! + ey[1]!) / 2)];
            const sh = (q: number[]): number[] => [r6(q[0]! - c[0]!), r6(q[1]! - c[1]!)];
            const move = (op: KernelOp): void => {
              const x = op as unknown as Flat;
              if (x.points) x.points = x.points.map(sh);
              if (x.mids) x.mids = x.mids.map((q) => (q ? sh(q) : q));
              if (x.at) x.at = sh(x.at);
              x.frame = fr;
            };
            move(sk);
            for (const h of ops) if (holes.includes(h.id)) move(h);
          }
        }
        ops.push(sk);
        ops.push({ id: xid, type: "sweep", profile: sk.id, ...(holes.length ? { holes } : {}), path, ...(prev ? { target: prev } : {}), mode: !prev ? "add" : st.params.mode === "add" || st.params.mode === "cut" || st.params.mode === "new" ? String(st.params.mode) : "cutOrAdd" });
        prev = xid;
        break;
      }
      case "sculpt": {
        // a sculpted face is put on the exact body like a carving; a sculpted whole body replaces it, and is a mesh body from here on (`dec_sculpt`)
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        const [nx, ny, nz, d, name] = String(st.params.face ?? "").split(",");
        const ref = st.params.face ? { ref: { n: [Number(nx), Number(ny), Number(nz)], d: Number(d), ...(name ? { name } : {}) } } : {};
        ops.push({ id: xid, type: "sculpt", body: String(st.params.body ?? ""), data: String(st.params.data ?? ""), ...ref } as unknown as (typeof ops)[number]);
        break;
      }
      case "cage": {
        // a flat face made a spline surface (`dec_smooth_cage`): the face is found by its lasting name, else where it was
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        // (over several faces each says where it is found in the data itself)
        const [nx, ny, nz, d, name] = String(st.params.face ?? "").split(",");
        const cage = JSON.parse(String(st.params.data)) as CageData | { faces: unknown[] };
        const point = "faces" in cage ? [] : [0, 1, 2].map((k) => cage.c.reduce((t, c) => t + c[k]!, 0) / 4);
        ops.push({ id: xid, type: "cage", target: prev, ...("faces" in cage ? {} : { ref: { n: [Number(nx), Number(ny), Number(nz)], d: Number(d), point, ...(name ? { name } : {}) } }), cage } as unknown as (typeof ops)[number]);
        prev = xid;
        break;
      }
      case "carve": {
        // a pattern cut into a flat face (`dec_mesh_bodies`, stage 5): made on triangles from the body as all the exact steps leave it, so it takes no place in the chain of bodies
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        const p = st.params;
        const face = (t: string | number | undefined) => { const [nx, ny, nz, d, name] = String(t ?? "").split(","); return { n: [Number(nx), Number(ny), Number(nz)], d: Number(d), ...(name ? { name } : {}) }; };
        ops.push({ id: xid, type: "carve", ref: face(p.face), ...(p.from ? { from: face(p.from) } : {}), pattern: String(p.pattern ?? "flutes"), pitch: Number(p.pitch), width: Number(p.width), depth: Number(p.depth), follow: String(p.follow ?? "edge"), ...(p.picture ? { picture: String(p.picture) } : {}) } as unknown as (typeof ops)[number]);
        break;
      }
      case "deform": {
        // a body bent by the cage round it (`dec_deform_cage`): made on triangles
        ops.push({ id: xid, type: "deform", body: String(st.params.body ?? ""), data: String(st.params.data ?? "") } as unknown as (typeof ops)[number]);
        break;
      }
      case "meshDetail": {
        // a mesh body with fewer or more triangles (`dec_mesh_detail`)
        ops.push({ id: xid, type: "meshDetail", body: String(st.params.body ?? ""), percent: Number(st.params.percent) } as unknown as (typeof ops)[number]);
        break;
      }
      case "molding": {
        // a section run along a path drawn on a body (`dec_traced_trim`): made on triangles, as a carving is
        const p = st.params;
        ops.push({ id: xid, type: "molding", body: String(p.body ?? ""), path: String(p.path ?? ""), profile: String(p.profile ?? "round"), shape: String(p.shape ?? ""), width: Number(p.width), depth: Number(p.depth), pitch: Number(p.pitch), mode: String(p.mode ?? "add"), shift: Number(p.offset ?? 0) - (Number(p.align ?? 0) * Number(p.width)) / 2, rounded: Number(p.rounded ?? 0) } as unknown as (typeof ops)[number]);
        break;
      }
      case "lip": {
        // a lip on the seam of two bodies (`dec_connect_tool`): one side of the two faces gets the raised ring, the other the groove (`flip` swaps them)
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        const p = st.params;
        const gone = [p.abody, p.bbody].map((b) => bodyOff({ params: { body: String(b ?? "") } })).find(Boolean);
        if (gone) { errors[st.id] = gone; break; }
        const face = (t: string | number | undefined) => { const [nx, ny, nz, d, px, py, pz, name] = String(t ?? "").split(","); return { n: [Number(nx), Number(ny), Number(nz)], d: Number(d), point: [Number(px), Number(py), Number(pz)], ...(name ? { name } : {}) }; };
        const sides = [{ ref: face(p.a), body: String(p.abody ?? "") }, { ref: face(p.b), body: String(p.bbody ?? "") }];
        const alone = !p.b;
        const [on, into] = Number(p.flip) === 1 && !alone ? [sides[1]!, sides[0]!] : [sides[0]!, sides[1]!];
        ops.push({ id: xid, type: "lip", ...(p.fit !== undefined ? { fit: Number(p.fit) } : {}), kind: String(p.kind ?? "lip"), snap: Number(p.snap ?? 0), ...(p.shape === "hex" ? { shape: "hex", turn: Number(p.turn ?? 0) } : {}), ...(typeof p.at === "string" && p.at ? { at: p.at } : {}), ...(typeof p.sized === "string" && p.sized ? { sized: p.sized } : {}), ...(alone && Number(p.make) > 0 ? { make: Number(p.make) } : {}), ...(typeof p.put === "string" && p.put && !alone ? { put: p.put } : {}), layOther: !alone && (p.lay === "b") !== (Number(p.flip) === 1), count: Number(p.count ?? 2), target: prev, ref: on.ref, body: on.body, ...(alone ? { bodies: [on.body] } : { ref2: into.ref, other: into.body, bodies: [on.body, into.body] }), width: Number(p.width), height: Number(p.height), gap: Number(p.gap) } as unknown as (typeof ops)[number]);
        prev = xid;
        break;
      }
      case "hollow": {
        // the body made hollow (`in_391`, `in_393`): `faces` named by where they were; `mode` "open" leaves those open, "keep" keeps them as walls and opens every other, "closed" leaves no face open; the wall is `thickness`, inward when positive, outward when negative
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        const p = st.params;
        const refs = String(p.faces ?? "").split(";").filter(Boolean).map((f) => { const [nx, ny, nz, fd, px, py, pz, name, points] = f.split(","); if (points) return { curved: true, points: points.split("/").map((q) => q.split(" ").map(Number)), point: [Number(px), Number(py), Number(pz)], ...(name ? { name } : {}) }; return { n: [Number(nx), Number(ny), Number(nz)], d: Number(fd), point: [Number(px), Number(py), Number(pz)], ...(name ? { name } : {}) }; });
        const mode = String(p.mode ?? "open");
        const ocuts = new Map(String(p.ocuts ?? "").split(";").flatMap((t) => { const at = t.lastIndexOf("="); return at > 0 ? [[t.slice(0, at), t.slice(at + 1)] as const] : []; })); // (by the face's name: what had divided it when it was picked)
        const outlines = new Map(String(p.ooutline ?? "").split(";").flatMap((t) => { const at = t.lastIndexOf("="); return at > 0 ? [[t.slice(0, at), t.slice(at + 1)] as const] : []; }));
        const osides = new Map(String(p.oside ?? "").split(";").flatMap((t) => { const at = t.lastIndexOf("="); return at > 0 ? [[t.slice(0, at), t.slice(at + 1)] as const] : []; }));
        for (const r of refs) { const name = (r as { name?: string }).name; if (name && osides.has(name)) Object.assign(r, { side: osides.get(name) }); }
        for (const r of refs) { const name = (r as { name?: string }).name; if (name && ocuts.has(name)) Object.assign(r, cutsOfParam(ocuts.get(name)), outlines.get(name) ? { outline: outlines.get(name) } : {}); }
        if (mode === "closed") ops.push({ id: xid, type: "shell", target: prev, thickness: Number(p.thickness ?? 0), closed: true, ...(p.px !== undefined && p.py !== undefined && p.pz !== undefined ? { point: [Number(p.px), Number(p.py), Number(p.pz)] } : {}), ...ofBody(st) });
        else if (!refs.length) { errors[st.id] = "choose the faces"; break; }
        else ops.push({ id: xid, type: "shell", target: prev, thickness: Number(p.thickness ?? 0), ...(mode === "keep" ? { keep: refs } : { refs }), ...ofBody(st) });
        hollowT = Number(p.thickness ?? 0);
        // A hollow marked `early` is made before the rounds and chamfers just before it, which are made again on the hollowed body, each with a twin on the edge it becomes inside, so the wall keeps its thickness the way a
        // shell's does (`dec_hollow_remakes_rounds`). The way it is done for a pull (`early`, above): the hollow goes in front of the run of `edgeMod` ops that ends the list and takes what the first of them was made on.
        const before = prev;
        prev = xid;
        if (hollowGoesFirst(st)) { // (marked `early`, and its wall inward: an outward wall is made where it stands)
          let first = ops.length - 1;
          while (first > 0 && ops[first - 1]!.type === "edgeMod" && ops[first - 1]!.id === (first === ops.length - 1 ? before : (ops[first] as { target?: string }).target)) first--;
          // (only in front of rounds that are found again by name on the hollowed body: one kept by where its edge was is made first and the hollow on it, where the list has them, `roundKeepsNames`)
          const named = (o: unknown): boolean => ((o as { ref?: ({ name?: string } | null)[] }).ref ?? []).every((r) => !!r?.name);
          if (first < ops.length - 1 && ops.slice(first, ops.length - 1).every(named)) {
            const mine = ops[ops.length - 1]!;
            const run = ops.slice(first, ops.length - 1) as unknown as { id: string; target: string | null; mode: string; ref: unknown; value: number; dist2?: number; together?: { base: string | null }; lenient?: true }[];
            for (const r of run) r.lenient = true;
            const base = run[0]!.target;
            (mine as unknown as { target: string | null }).target = base;
            run[0]!.target = xid;
            for (const r of run) if (r.together && r.together.base === base) r.together = { ...r.together, base: xid };
            // the twins (the inside) are made first: a chamfer on the outside bigger than the wall would cut the wall through, the inside filled first keeps it whole; each finds its outer edge on the body it is made on
            const twins: unknown[] = [];
            let last = xid;
            run.forEach((r, i) => {
              if (r.dist2 !== undefined) return; // (a chamfer with two distances has no twin: its inside is left as the hollow makes it)
              const id = `${xid}_in${i}`;
              twins.push({ id, type: "edgeMod", target: last, ref: [], mode: r.mode, value: r.value, lenient: true, inner: { ref: r.ref, t: Number(p.thickness ?? 0) } });
              last = id;
            });
            run[0]!.target = last;
            ops.splice(first, ops.length - first, mine, ...(twins as typeof ops), ...(run as unknown as typeof ops));
            last = run[run.length - 1]!.id;
            chain = null;
            prev = last;
          }
        }
        break;
      }
      case "pushPull": {
        // push or pull a flat face of the body along its normal: out adds material, in cuts it (the same helper arrow as an extrude)
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        const p = st.params;
        // A pull of a face that the body has before its rounds (by a lasting name, or a whole round wall) is made before them: the rounds float to the end of the list, `floatRounds` below
        // (`dec_rounds_belong_to_edges`, stage 2). Here the body after the step is just the pull's.
        const early = (): void => { prev = xid; };
        if (p.cax !== undefined && Number(p.cmove) === 1) {
          // a round wall moved sideways (the Mover on a wall with no figure to move, `dec_surfaces_by_geometry`)
          ops.push({ id: xid, type: "cylMove", target: prev, ref: { axis: Number(p.cax), center: [Number(p.ccx), Number(p.ccy), Number(p.ccz)], radius: Number(p.cr), lo: Number(p.clo), hi: Number(p.chi), ...(p.cdx !== undefined ? { dir: [Number(p.cdx), Number(p.cdy), Number(p.cdz)] } : {}), ...(p.cconvex !== undefined ? { convex: Number(p.cconvex) === 1 } : {}), ...(p.fname ? { name: String(p.fname), ...cutsOfParam(p.fcuts), ...(p.fnth ? { nth: String(p.fnth) } : {}) } : {}) }, delta: [Number(p.mx ?? 0), Number(p.my ?? 0), Number(p.mz ?? 0)], ...ofBody(st) });
          early();
          break;
        }
        if (p.cax !== undefined) {
          // a round face: its radius changes by the distance (the kernel knows whether it is a post or a hole)
          ops.push({ id: xid, type: "cylRadius", ...(Number(p.past) === 1 ? { past: true } : {}), target: prev, ref: { axis: Number(p.cax), center: [Number(p.ccx), Number(p.ccy), Number(p.ccz)], radius: Number(p.cr), lo: Number(p.clo), hi: Number(p.chi), ...(p.cdx !== undefined ? { dir: [Number(p.cdx), Number(p.cdy), Number(p.cdz)] } : {}), ...(p.cconvex !== undefined ? { convex: Number(p.cconvex) === 1 } : {}), ...(p.fname ? { name: String(p.fname), ...cutsOfParam(p.fcuts), ...(p.fnth ? { nth: String(p.fnth) } : {}) } : {}) }, delta: Number(p.depth ?? 0), ...clayAsk(p), ...ofBody(st) });
          early();
          break;
        }
        if (p.nx !== undefined && p.px !== undefined) {
          // the face as it was when the step was made (later steps move the body's named faces, this one still means its own)
          ops.push({ id: xid, type: p.extend ? "faceExtend" : "faceExtrude", target: prev, ref: { n: [Number(p.nx), Number(p.ny), Number(p.nz)], d: Number(p.fd), point: [Number(p.px), Number(p.py), Number(p.pz)], ...(p.fname ? { name: String(p.fname), ...othersOf(p.fothers), ...(p.extend ? cutsOfParam(p.fcuts) : {}), ...(p.extend && p.fjoins !== undefined ? { joins: String(p.fjoins).split(" ").filter((x) => x !== "-") } : {}), ...(p.extend && p.foutline ? { outline: String(p.foutline) } : {}), ...(p.extend && p.fside ? { side: String(p.fside) } : {}) } : {}) }, distance: Number(p.depth ?? 0), ...clayAsk(p), ...(p.region && p.extend ? { region: true } : {}), ...(throughAsk(st)?.fwd ? { through: throughAsk(st)!.fwd } : {}), ...(throughWalls(st)?.fwd ? { walls: { fwd: throughWalls(st)!.fwd } } : {}), ...ofBody(st) }); // (a face pushed through the body stays through, `dec_feature_through_cut`: 1 kept, 2 to be judged)
          early();
          break;
        }
        const face = get(st.parts[0]!);
        const ref = face?.kind === "plane" ? decodeFace(face.ref) : null;
        if (!face || face.kind !== "plane" || !ref || !face.mesh || face.mesh.length < 9) { errors[st.id] = "the face is gone"; break; }
        const m = face.mesh;
        const point: Vec3 = [(m[0]! + m[3]! + m[6]!) / 3, (m[1]! + m[4]! + m[7]!) / 3, (m[2]! + m[5]! + m[8]!) / 3]; // a point on the face itself: the kernel finds it by plane and by this point
        ops.push({ id: xid, type: p.extend ? "faceExtend" : "faceExtrude", target: prev, ref: { n: ref.n, d: ref.d, point }, distance: Number(p.depth ?? 0), ...clayAsk(p), ...(throughAsk(st)?.fwd ? { through: throughAsk(st)!.fwd } : {}), ...(throughWalls(st)?.fwd ? { walls: { fwd: throughWalls(st)!.fwd } } : {}) });
        prev = xid;
        break;
      }
      case "edgeMod": {
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        const ranks = String(st.params.ranks ?? "").split(",");
        const sigs = String(st.params.sigs ?? "").split("|");
        const enames = String(st.params.enames ?? "").split(";"); // (the lasting names of the edges, `dec_stable_reference_mechanism`)
        const eothers = String(st.params.eothers ?? "").split(";"); // (and of the other edges that lay in exactly the same place, `othersOf`)
        const ecuts = String(st.params.ecuts ?? "").split(";"); // (and what had divided the faces beside each when it was picked, `cutsOfParam`)
        const eranked = String(st.params.eranked ?? "").split(";");
        const esides = unpackSides(st.params.esides); // (and what bounded the pieces of those faces, `edgeSidesSaid`)
        const refs = st.parts.map((r, i) => { const e = decodeEdge(r); return e ? { ...e, ...(ranks[i] && ranks[i] !== "-" ? { rank: ranks[i] } : {}), ...(sigs[i] ? { sig: sigs[i] } : {}), ...(enames[i] ? { name: enames[i], ...othersOf(eothers[i]), ...cutsOfParam(ecuts[i] || undefined), ...(eranked[i] ? { ranked: Number(eranked[i]) } : {}), ...(esides[i] ? { beside: esides[i] } : {}) } : {}) } : e; });
        if (refs.some((r) => !r)) { errors[st.id] = "select lines of the body"; break; }
        const mode = String(st.params.mode ?? "fillet");
        const value = Number(st.params.value ?? 0);
        const end = st.params.end !== undefined ? Number(st.params.end) : undefined; // (a fillet whose size changes along the edge: its own, never rounded together with others)
        const two = st.params.d2 !== undefined && st.params.face !== undefined ? String(st.params.face).split(",").map(Number) : null; // (a chamfer with a distance along each face: its own step, `dec_chamfer_two_distances`)
        // On a hollowed body: the inside of the edge is made first, so that a size bigger than the wall cannot cut it through, and is rounded or bevelled to match (`dec_hollow_remakes_rounds`); the kernel leaves it out when the edge has no inside
        // (not when the step says no: the "Even wall" switch off, `even: 0`, only the picked edges are changed, `in_2691` question 15 b)
        if (hollowT !== null && !two && end === undefined && Math.abs(hollowT) > 1e-9 && Number(st.params.even ?? 1) !== 0) {
          const tid = `${xid}_in`;
          ops.push({ id: tid, type: "edgeMod", target: prev, ref: [], mode, value, lenient: true, inner: { ref: refs, t: hollowT, auto: true } } as unknown as (typeof ops)[number]);
          prev = tid;
          chain = null;
        }
        const last = ops[ops.length - 1];
        const continues: boolean = !two && !!chain && last?.type === "edgeMod" && last.id === prev && chain.mode === mode && end === undefined && !(last as { end?: number }).end;
        const here = { ref: refs, value };
        chain = continues ? { ...chain!, mods: [...chain!.mods, here] } : { base: prev, mode, mods: [here] };
        ops.push({ id: xid, type: "edgeMod", target: prev, ref: refs, mode, value, ...(two && two.length === 7 ? { dist2: Number(st.params.d2), face: { n: [two[0]!, two[1]!, two[2]!], d: two[3]!, point: [two[4]!, two[5]!, two[6]!], ...(typeof st.params.dface === "string" && st.params.dface ? { name: st.params.dface, ...(st.params.dside ? { side: String(st.params.dside) } : {}) } : {}) } } : {}), ...(end !== undefined ? { stations: stationsOf(value, end, st.params) } : {}), ...(st.params.corner ? { corner: true } : {}), ...(chain.mods.length > 1 ? { together: { base: chain.base, mods: chain.mods } } : {}), ...ofBody(st) });
        prev = xid;
        break;
      }
      case "split": {
        // a copy of a body cut in two, `depth` in from a flat face (`dec_split_step`); the face by its lasting name, else by where it was
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        const p = st.params;
        { const gone = bodyOff(st); if (gone) { errors[st.id] = gone; break; } }
        if (p.xs !== undefined) { // (a grid of cuts with dowels, `dec_split_screen`)
          const list = (v: number | string | undefined): number[] => String(v ?? "").split(";").filter(Boolean).map(Number).filter(Number.isFinite);
          ops.push({ id: xid, type: "split", target: prev, grid: { x: list(p.xs), y: list(p.ys), z: list(p.zs) }, ...(p.shape === "draw" ? { draw: JSON.parse(String(p.cuts || "[]")), ...(Number(p.inplace) === 1 ? { inplace: true } : {}), ...(p.gone ? { gone: String(p.gone).split(",") } : {}) } : {}), ...(p.shape === "slices" ? { slices: { axis: Number(p.axis), n: Number(p.n), turn: Number(p.turn), core: Number(p.core) / 2 } } : {}), spread: Number(p.spread ?? 0), ...(Number(p.keys) === 1 ? { dowel: { dia: Number(p.dia), depth: Number(p.len), clearance: Number(p.clearance), wall: 1.5 } } : {}), ...(p.fbody ? { body: String(p.fbody), ...ofBody(st) } : {}) });
          prev = xid;
          break;
        }
        ops.push({ id: xid, type: "split", target: prev, ref: { n: [Number(p.nx), Number(p.ny), Number(p.nz)], d: Number(p.fd), point: [Number(p.px), Number(p.py), Number(p.pz)], ...(p.fname ? { name: String(p.fname), ...cutsOfParam(p.fcuts), ...(p.fside ? { side: String(p.fside) } : {}) } : {}) }, depth: Number(p.depth ?? 0), gap: Number(p.gap ?? 0), ...(p.fbody ? { body: String(p.fbody) } : {}), ...ofBody(st) });
        prev = xid;
        break;
      }
      case "pattern": {
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        const p = st.params;
        { const gone = bodyOff(st); if (gone) { errors[st.id] = gone; break; } }
        const fid = featureOf(st);
        if (fid) {
          // A repeat of one feature (`dec_feature_feature_repeat`, `in_2704` F8): the feature's extrusion is asked for again at each place the repeat's numbers give, onto the model as it stands, each copy after
          // the one before. Its sketches are the feature's own, carried to the place; its depths, its figures and whether it adds or cuts are the feature's. A cut that is kept through is kept through at each
          // place (a way that is still being judged is made at its depth until the answer is in the step). The copy made last carries the step's own name, so what follows it is made onto it.
          const at = scene.steps.indexOf(st), from = scene.steps.findIndex((x) => x.id === fid);
          const why = whyNotFeature(scene, fid, at);
          if (why) { errors[st.id] = why; break; }
          const src = extruded.get(fid), source = scene.steps[from]!;
          if (!src || (src.mode !== "add" && src.mode !== "cut")) { errors[st.id] = "the feature this repeats could not be made, so there is nothing to repeat"; break; }
          if (src.sketches.some((o) => !o.frame)) { errors[st.id] = "the feature this repeats has no plane of its own to carry to the copies"; break; }
          let places: Place[];
          if (p.mode === "path") {
            const found = bodyPlaces(scene, { path: String(p.path ?? "").split(",").filter(Boolean) as Ref[], params: Array.from({ length: PATH_NUMBERS }, (_, i) => Number(p[`pr${i}`] ?? 0)) });
            if (!found.ok) { errors[st.id] = found.error; break; }
            places = found.value.places.map(placeOfPath);
          } else if (tooManyCopies(p)) { errors[st.id] = "that is more than 200 copies"; break; } // (asked first: too many places come back as none, which would read as one of it and make nothing without a word)
          else places = placesOf(p);
          if (places.length + 1 > 200) { errors[st.id] = "that is more than 200 copies"; break; }
          if (!places.length) break; // (one of it: the feature itself, and no copy to make)
          // (the feature is copied from where it stands when the repeat is made: the moves and turns of its body between the two steps carry its tool first)
          const facePlane = (() => { const ref = source.parts.map((r) => getScene(r)?.plane).find((x) => !!x); const pl = ref ? getScene(ref) : undefined; return pl?.kind === "plane" && pl.onBody === true && pl.body ? String(pl.body) : null; })();
          const carried = motionBetween(scene.steps, from, at, facePlane);
          if (typeof carried === "string") { errors[st.id] = carried; break; }
          const kept = throughAsk(source);
          const thr = kept && (kept.fwd === 1 || kept.back === 1) ? { ...(kept.fwd === 1 ? { fwd: 1 as const } : {}), ...(kept.back === 1 ? { back: 1 as const } : {}) } : null;
          // (what the feature came out of is passed on to a copy only where it left the far side of the body: "all of the body along it" holds where the copy stands too. A count of portions before a gap was
          // judged on the body under the feature, and under a copy the body can be another, so such a copy is made by its depth, as before `in_2801`)
          const own = thr ? throughWalls(source) : null;
          const walls = own && (own.fwd?.far || own.back?.far) ? { ...(own.fwd?.far ? { fwd: own.fwd } : {}), ...(own.back?.far ? { back: own.back } : {}) } : null;
          // Since `byPlace` each copy is named by its place (in a grid) or its number in the row, and the one that carries the step's own name is the same whatever the count: the place the step was made with
          // (`byPlace`), else the first. It is made last, so what follows is made onto it. A step saved before gives that name to the last copy, as the references of its file say.
          const byPlace = Number(p.byPlace ?? 0);
          const tags = byPlace && p.mode === "linear" ? gridPlaces(p) : places.map((_, k) => k + 1);
          const head = !byPlace ? tags[tags.length - 1]! : tags.includes(byPlace) ? byPlace : Math.min(...tags);
          [...places.keys()].sort((a, b) => Number(tags[a] === head) - Number(tags[b] === head)).forEach((k) => {
            const place = afterMotion(carried, places[k]!), tag = tags[k]!;
            const names = new Map<string, string>();
            src.sketches.forEach((sk, n) => { const id = `s_${st.id}_r${tag}_${n}`; names.set(sk.id, id); ops.push(placedSketch(sk, id, place)); });
            const made = src.made.map((m) => ({ profile: names.get(m.profile)!, holes: m.holes.map((h) => names.get(h)!) }));
            const id = tag === head ? xid : `${xid}_r${tag}`;
            ops.push(extrudeOp(id, made, place.flip ? src.depths.map((d) => -d) : src.depths, src.both, thr, prev, src.mode, {}, walls));
            prev = id;
          });
          break;
        }
        // (one body of several is repeated, `in_271`; a repeat of the whole model leaves the bodies made later than itself as they are, `in_3017`: `exceptOf`)
        const one = p.body ? { body: String(p.body) } : exceptOf(st);
        const turned = p.f0x !== undefined ? { frame: [[p.f0x, p.f0y, p.f0z], [p.f1x, p.f1y, p.f1z], [p.f2x, p.f2y, p.f2z]].map((r) => r.map(Number)) } : {}; // (the mover was turned: the copies run along its axes, `in_440`)
        if (p.mode === "path") { // a body repeated along a path (`dec_path_repeat`, step (c)): the places are worked out here from the path's lines, and the kernel is given them
          const found = bodyPlaces(scene, { path: String(p.path ?? "").split(",").filter(Boolean) as Ref[], params: Array.from({ length: PATH_NUMBERS }, (_, i) => Number(p[`pr${i}`] ?? 0)) });
          if (!found.ok) { errors[st.id] = found.error; break; }
          if (found.value.places.length > 200) { errors[st.id] = "that is more than 200 copies"; break; }
          ops.push({ id: xid, type: "pattern", target: prev, mode: "placed", places: found.value.places.map((q) => ({ move: q.move.map(r9), ...(q.turn ? { turn: { angle: r9(q.turn.angle), pivot: [...q.turn.pivot].map(r9), dir: [...q.turn.dir].map(r9) } } : {}) })), ...one });
          prev = xid;
          break;
        }
        ops.push(p.mode === "mirror"
          ? { id: xid, type: "pattern", target: prev, mode: "mirror", point: [Number(p.px), Number(p.py), Number(p.pz)], normal: [Number(p.nx), Number(p.ny), Number(p.nz)], ...one }
          : p.mode === "circular"
          ? { id: xid, type: "pattern", target: prev, mode: "circular", count: Number(p.count), angle: Number(p.angle), axis: Number(p.axis), pivot: [Number(p.px), Number(p.py), Number(p.pz)], ...turned, ...one }
          : { id: xid, type: "pattern", target: prev, mode: "linear", nx: Number(p.nx), ny: Number(p.ny), nz: Number(p.nz), dx: Number(p.dx), dy: Number(p.dy), dz: Number(p.dz), ...(Number(p.byPlace) ? { byPlace: 1 } : {}), ...turned, ...one });
        prev = xid;
        break;
      }
      case "move": case "rotate": case "scale": {
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        { const gone = bodyOff(st); if (gone) { errors[st.id] = gone; break; } }
        const pivot = st.params.px !== undefined ? [Number(st.params.px), Number(st.params.py), Number(st.params.pz)] : undefined; // rotate about this point (default: the middle of the body)
        before.set(st.id, prev);
        const relFrom = st.type !== "move" && st.params.rx !== undefined ? before.get(String(st.params.rr ?? st.id)) ?? prev : null;
        ops.push({ id: xid, type: "transform", target: prev, mode: st.type, axis: Number(st.params.axis ?? 0), value: Number(st.params.value ?? 0), ...(st.type === "rotate" && st.params.dx !== undefined ? { dir: [Number(st.params.dx), Number(st.params.dy), Number(st.params.dz)] } : {}), ...(st.type === "move" && st.params.vx !== undefined ? { vec: [Number(st.params.vx), Number(st.params.vy), Number(st.params.vz)] } : {}), ...(pivot ? { pivot } : {}), ...(relFrom ? { pivotFrom: { op: relFrom, offset: [Number(st.params.rx), Number(st.params.ry ?? 0), Number(st.params.rz ?? 0)] } } : {}), ...(st.params.body ? { body: String(st.params.body) } : exceptOf(st)), ...(drawnOnLater(st) ? { holds: true } : {}) });
        prev = xid;
        break;
      }
      case "reshape": {
        // some corners of one body moved (`dec_direct_shape_editing`): `moves` is "fx,fy,fz>tx,ty,tz;..." (where each corner was, where it went)
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        { const gone = bodyOff(st); if (gone) { errors[st.id] = gone; break; } }
        const moves = String(st.params.moves ?? "").split(";").filter(Boolean).map((m) => { const [a, b] = m.split(">").map((q) => q.split(",").map(Number)); return { from: a!, to: b! }; });
        if (!moves.length || moves.some((m) => m.from.length !== 3 || m.to.length !== 3 || [...m.from, ...m.to].some((x) => !Number.isFinite(x)))) { errors[st.id] = "bad corners"; break; }
        ops.push({ id: xid, type: "reshape", target: prev, moves, ...(st.params.body ? { body: String(st.params.body) } : {}) });
        prev = xid;
        break;
      }
      case "combine": {
        // add or subtract bodies (`in_270`): the first body named stays; the bodies are named by the step that made each (`b/<name>/o`)
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        const names = st.parts.map((r) => (r.startsWith("b/") ? r.split("/")[1]! : ""));
        if (names.length < 2 || names.some((n) => !n || n === "body")) { errors[st.id] = "select two or more bodies"; break; }
        ops.push({ id: xid, type: "combine", target: prev, mode: String(st.params.mode ?? "add"), bodies: names, ...(Number(st.params.keep) === 1 ? { keep: 1 } : {}), ...(st.params.kept ? { kept: String(st.params.kept).split(",").filter(Boolean) } : {}) /* (the bodies kept beside the result, each by its name, `in_2705`; an older file says `keep` for all of them) */, ...(Number(st.params.targets) > 1 ? { targets: Number(st.params.targets) } : {}), ...(Number(st.params.glue) === 1 ? { glue: 1 } : {}), ...(st.params.drop ? { drop: String(st.params.drop).split(",").filter(Boolean) } : {}), ...(st.params.mode === "marks" ? { minus: String(st.params.minus ?? "").split(",").filter(Boolean), fuse: Number(st.params.fuse) === 1, discard: Number(st.params.discard) === 1, split: Number(st.params.split) === 1, ...(st.params.skip ? { skip: String(st.params.skip).split(",").filter((x) => x !== "").map(Number) } : {}) } : {}), ...(st.params.mode === "regions" ? { regions: String(st.params.regions ?? "").split(",").filter((x) => x !== "").map(Number), join: Number(st.params.join) === 1, ...(st.params.skip ? { skip: String(st.params.skip).split(",").filter((x) => x !== "").map(Number) } : {}) } : {}) });
        prev = xid;
        break;
      }
      case "sewBodies": {
        // bodies that meet along flat faces joined into one (`in_869`): the faces they share (flat, across the axis, at the heights said) left out and the rest sewn into one solid: no boolean (a gear's worm wheel and its lands: 11 s by a fuse)
        const names = st.parts.map((r) => (r.startsWith("b/") ? r.split("/")[1]! : ""));
        if (!prev || names.length < 2 || names.some((n) => !n || n === "body")) { errors[st.id] = "select two or more bodies"; break; }
        const p = st.params;
        ops.push({ id: xid, type: "sewBodies", target: prev, bodies: names, origin: [Number(p.cx), Number(p.cy), Number(p.cz)], axis: [Number(p.dx), Number(p.dy), Number(p.dz)], heights: String(p.heights).split(",").map(Number) });
        prev = xid;
        break;
      }
      case "chamferBody": {
        // a gear body with its whole perimeter chamfered (`in_866`): a ruled loft through the outline inset at each face and the full outline a chamfer in, made by the kernel from the two outlines in the step (numbers: x, y and the bulge of each side, `;` between sides), a piece of its own
        const p = st.params;
        ops.push({ id: xid, type: "chamferBody", full: String(p.full), inset: String(p.inset), edge: Number(p.edge), width: Number(p.width), bore: Number(p.bore ?? 0), wall: Number(p.wall ?? 0), origin: [Number(p.cx), Number(p.cy), Number(p.cz)], axis: [Number(p.dx), Number(p.dy), Number(p.dz)], first: [Number(p.ux), Number(p.uy), Number(p.uz)], ...(p.one !== undefined ? { one: Number(p.one) } : {}), ...(prev ? { target: prev, mode: "new" } : {}) });
        prev = xid;
        break;
      }
      case "chamferEnds": {
        // the edges of the two end faces of a gear's body chamfered by the kernel (`in_924`): for a gear with a flat outline and teeth that are straight (a rack, a worm wheel); with `tipDir` only the edges along the tips of the teeth
        const body = (st.parts[0] ?? "").startsWith("b/") ? st.parts[0]!.split("/")[1] : "";
        if (!prev || !body || body === "body") { errors[st.id] = "there is no body to chamfer"; break; }
        const p = st.params;
        ops.push({ id: xid, type: "chamferEnds", target: prev, body, size: Number(p.size), width: Number(p.width), centre: [Number(p.cx), Number(p.cy), Number(p.cz)], axis: [Number(p.dx), Number(p.dy), Number(p.dz)], ...(p.tipDir !== undefined ? { tipDir: [Number(p.tx), Number(p.ty), Number(p.tz)], tip: Number(p.tip) } : {}) });
        prev = xid;
        break;
      }
      case "toothChamfer": {
        // the tips of a gear's teeth broken at its two faces (`in_760`, `in_859`): one flat wedge cut from each tooth at each face, made and cut by the kernel in one step; the body is named by the step that made it
        const body = (st.parts[0] ?? "").startsWith("b/") ? st.parts[0]!.split("/")[1] : "";
        if (!prev || !body || body === "body") { errors[st.id] = "there is no body to chamfer"; break; }
        const p = st.params;
        ops.push({ id: xid, type: "toothChamfer", target: prev, body, teeth: Number(p.teeth), tip: Number(p.tip), depth: Number(p.depth), width: Number(p.width), side: Number(p.side), twist: Number(p.twist ?? 0), centre: [Number(p.cx), Number(p.cy), Number(p.cz)], axis: [Number(p.dx), Number(p.dy), Number(p.dz)], first: [Number(p.ux), Number(p.uy), Number(p.uz)] });
        prev = xid;
        break;
      }
      case "import": {
        // a body (or several) read from a STEP file: it has no history of its own, only the file's text, kept in the step (`dec_import`); beside the bodies already there, as a piece of its own
        const data = String(st.params.data ?? "");
        if (!data) { errors[st.id] = "the file this step imported is gone"; break; }
        ops.push({ id: xid, type: "import", data, ...(st.params.brep ? { brep: String(st.params.brep) } : {}), ...(st.params.format ? { format: String(st.params.format) } : {}), name: String(st.params.name ?? ""), ...(st.params.scale !== undefined ? { scale: Number(st.params.scale) } : {}), ...(st.params.place ? { place: String(st.params.place) } : {}), ...(st.params.sx !== undefined || st.params.sy !== undefined || st.params.sz !== undefined ? { shift: [Number(st.params.sx ?? 0), Number(st.params.sy ?? 0), Number(st.params.sz ?? 0)] } : {}), ...(typeof st.params.places === "string" && st.params.places ? { places: (JSON.parse(st.params.places) as { move: number[]; turn?: { angle: number; pivot: number[]; dir: number[] } }[]).map((q) => ({ move: q.move.map(r9), ...(q.turn ? { turn: { angle: r9(q.turn.angle), pivot: q.turn.pivot.map(r9), dir: q.turn.dir.map(r9) } } : {}) })) } : {}), ...(prev ? { target: prev, mode: "new" } : {}) });
        prev = xid;
        break;
      }
      case "solid": {
        // a solid of Shape (`dec_solids`): a body of its own beside the ones there. Flat faced ones go to the kernel as their faces, round ones as their sizes
        const got = solidOfParams(st.params);
        const why = got ? solidProblem(got.shape, got.sizes) : "this solid cannot be read";
        if (!got || why) { errors[st.id] = why!; break; }
        const { shape, sizes, frame } = got;
        const round = isRound(shape), made = round ? null : solidFaces(shape, sizes), at = made ? placed(made, frame) : [];
        ops.push({ id: xid, type: "solid", ...(made ? { faces: made.faces.map((face) => face.map((i) => [...at[i]!])) } : { shape, o: [...frame.o], u: [...frame.u], n: [...frame.n], base: sizes.base, height: sizes.height, top: sizes.top, tube: sizes.tube }), ...(prev ? { target: prev } : {}) });
        prev = xid;
        break;
      }
      case "importMesh": {
        // closed triangle meshes (STL, 3MF), each a body made of faces that are its triangles (`dec_import_mesh`); the cleaned mesh is kept in the step as text
        const data = String(st.params.data ?? "");
        if (!data) { errors[st.id] = "the file this step imported is gone"; break; }
        ops.push({ id: xid, type: "importMesh", data, name: String(st.params.name ?? ""), ...(st.params.mesh ? { asMesh: true, crumbs: Number(st.params.crumbs ?? 0), smooth: Number(st.params.smooth ?? 0) } : {}), ...(st.params.restore ? { restore: true, off: String(st.params.off ?? ""), ...(st.params.strict ? { strict: true } : {}) } : {}), ...(prev ? { target: prev, mode: "new" } : {}) });
        prev = xid;
        break;
      }
      case "delete": {
        if (!prev) { errors[st.id] = "there is no body yet"; break; }
        ops.push({ id: xid, type: "clear" });
        prev = null;
        break;
      }
    }
    if (st.type === "edgeMod" && ops.length > n0) roundIds.push(st.id);
    else if (!apart && !gear && FLOATS.has(st.type) && ops.length > n0 && !errors[st.id] && prev && prev !== prev0) floatRounds(st, n0, prev0);
    if (apart) { // (the step is in its gear's chain; the main chain is as it was)
      if (prev && prev !== island.get(gear!)) island.set(gear!, prev);
      prev = outer;
      if (island.has(gear!) && !pending.includes(gear!)) pending.push(gear!);
    }
  }
  flush();
  // Each hollow is told what its body was before each thing added to it, nearest first: where a wall cannot be made because an added part is thinner than twice the wall, the kernel hollows the body from before
  // that part and leaves the part solid (`dec_hollow_thin_parts_solid`). Read from the ops as they finally stand (a hollow or a pull may have been put in front of rounds).
  const byId = new Map(ops.map((o) => [o.id, o as { id: string; type: string; target?: string | null }]));
  const ADDED_BY = new Set(["extrude", "revolve", "loft", "sweep", "faceExtrude", "faceExtend", "edgeMod"]);
  for (const o of ops) {
    if (o.type !== "shell" || (o as { keep?: unknown }).keep) continue;
    const bases: string[] = [], added: string[] = [];
    for (let at = byId.get((o as unknown as { target: string }).target); at && ADDED_BY.has(at.type) && at.target; at = byId.get(at.target)) if (at.type !== "edgeMod") { bases.push(at.target); added.push(at.id); }
    if (bases.length) Object.assign(o, { bases, added });
  }
  // a step made while bodies were hidden leaves them alone (`dec_hidden_bodies`): every op of it that works on the model is told their names, for the kernel
  const spares = new Map<string, string[]>(scene.steps.flatMap((st) => (st.params.spare ? [[`x_${st.id}`, String(st.params.spare).split(" ")] as [string, string[]]] : [])));
  for (const [k, o] of ops.entries()) { const spare = o.target ? spares.get(o.id) : undefined; if (spare) ops[k] = { ...o, spare } as KernelOp; }
  // (what a step remembers of the pieces it cut a body in, `piecesNamed` in the kernel)
  for (const st of scene.steps) if (typeof st.params.pieces === "string") for (const o of ops) if (o.id === `x_${st.id}`) Object.assign(o, { pieces: st.params.pieces });
  // (the drawn extrusions, revolves, sweeps, lofts and the copies a repeat of one of them makes say how their figures stand on the body, `footing.ts`: not a gear's own steps, nor a preview)
  for (const st of scene.steps) {
    const copies = st.type === "pattern" && !!st.params.feature;
    if (!(copies || st.type === "extrude" || st.type === "revolve" || st.type === "sweep" || st.type === "loft") || st.params.gear || st.params.preview) continue;
    for (const o of ops) if (o.id === `x_${st.id}` ? o.type !== "pattern" : copies && o.id.startsWith(`x_${st.id}_r`)) Object.assign(o, { foot: true });
  }
  return { graph: { params: {}, ops: easeTouching(ops), names: true }, errors, ...(floated ? { floated: true as const } : {}), ...(ahead.length ? { ahead, behind } : {}) };
}

/**
 * The body a step says its face (its round wall, its lines, its hollow) is on, for the kernel (`ofBody`; the step's `fbody`, written when the step is made, `in_2803`): of two bodies in the same place, which have
 * the same face in the same place, the kernel takes the one named. A step that does not say (every file saved before) is as it was.
 */
const ofBody = (st: { params: Record<string, string | number> }): { ofBody?: string } => (st.params.fbody ? { ofBody: String(st.params.fbody) } : {});
/**
 * The lasting names of the other faces (edges) that lay in exactly the same place as the one a step names, when it was made on two bodies in the same place (the step's `fothers`, `eothers`: names joined by a
 * space; `in_2803`, after review), for the kernel: of all the names it takes the one that is on the step's own body (`ofBody`). A step that has none (every file saved before) is as it was.
 */
/** The ops that had already divided a step's face when it was picked, kept in the step (`fcuts`, `dec_split_face_both_pieces`): joined by a space, `-` for none; absent in a step saved before, which keeps to one face. */
const cutsOfParam = (text: string | number | undefined): { cuts?: string[] } => (text === undefined ? {} : { cuts: String(text).split(" ").filter((x) => x && x !== "-") });
const othersOf = (text: string | number | undefined): { others?: string[] } => { const names = String(text ?? "").split(" ").filter(Boolean); return names.length ? { others: names } : {}; };

/** The sizes along the edge of a fillet or chamfer that changes along it (`in_406`, `in_410`): [place from 0 at the start to 1 at the other end, size] at the start, at a quarter, the middle and three quarters when they are given, and at the end. */
function stationsOf(value: number, end: number, p: Record<string, string | number>): [number, number][] {
  if (p.sizes !== undefined) { // (the edge in equal sections, a size at each cut where one was given, `in_2128`)
    const cuts = String(p.sizes).split("|");
    return [[0, value], ...cuts.flatMap((c, i): [number, number][] => (Number(c) > 0 ? [[(i + 1) / (cuts.length + 1), Number(c)]] : [])), [1, end]];
  }
  const at = (key: string, t: number): [number, number][] => (p[key] !== undefined && Number(p[key]) > 0 ? [[t, Number(p[key])]] : []);
  return [[0, value], ...at("q1", 0.25), ...at("mid", 0.5), ...at("q3", 0.75), [1, end]];
}
