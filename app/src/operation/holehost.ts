// A hole of the Fastener tool stays on the face it was cut into (`dec_fastener_holes_follow_face`, `in_3234`). The steps of a Cut keep which step's face they sit on and where that face was; when the face is
// somewhere else (a depth, a parameter, a sketch plane, a move of the body before the hole) what they drew is taken along. Scene in, scene out: what only the kernel knows (where a named face stands as the hole's
// step sees it, the point a turn kept from the middle of the body was really made about) is handed in as plain numbers (`HostFacts`). A step without the record (a hole cut before) is given one by `adopted`,
// just before a change; a hole no record can be made for is left where it is.
import type { Vec3 } from "../math/vec.ts";
import { add, sub, scale, dot, cross, normalize, length } from "../math/vec.ts";
import { NONE, applyPoint, applyDir, compose, motionOf, leftAlone, laterMotion, inverse } from "./frames.ts";
import type { Rigid } from "./frames.ts";
import { figureDepths, figureRefs, isSuppressed } from "./scene.ts";
import { normalOfPlane } from "./part.ts";
import { holeOfStep, screwOfStep } from "./fasteners.ts";
import type { Scene, Step } from "./scene.ts";
import type { Part, Plane } from "./part.ts";
import type { Ref } from "../shared/ref.ts";

/** Where a face is: a point of it, a direction along it, the way out of the body, and the scale the moves since its step have made. */
export interface HostFrame { o: Vec3; u: Vec3; n: Vec3; k: number; /** of a round face: its radius, negative inside a bore (`o` is then the point of the axis level with the hole, `u` the axis, `n` straight out from it to the hole) */ r?: number }
/** A face as the kernel has it, found by its lasting name: a flat one is its way out and a point of it, a round one its axis (`n` along it, `o` a point of it) and radius. */
export interface FaceFact { n: Vec3; c: Vec3; kind?: string; o?: Vec3; r?: number }
/** What the kernel said that the record does not: the point each turn or scale kept from the middle of its body was made about, and each named face of a hole, as the hole's step sees it. */
export interface HostFacts { pivots?: Record<string, Vec3>; faces?: Record<string, FaceFact> }
/**
 * Which face a step's drawing sits on: the step that made the face and how (`end`: the far end of an extrusion, `start`: the face in its sketch plane, `prism`: the end of a push / pull, `side`: the side standing on a
 * line of the sketch), and the body it is of; else (`face`: a face of a revolve, a loft, a sweep, a shell, a curved one) the face's lasting name, which is read and never made here. `f` is where the face was when the
 * drawing was last put on it.
 */
export interface HostRecord { id: string; kind: "end" | "start" | "prism" | "side" | "face"; face?: string; fig?: number; /** the two corners of a side */ c?: [Ref, Ref]; /** a side's way out, or the sign of an end's against its sketch plane */ n?: Vec3; s?: 1 | -1; /** the other end of an extrusion that goes both ways */ back?: 1; body?: string; f?: HostFrame }

/** `motionOf` with the point the kernel really turned or scaled about, where it has said (`ux`: a point kept from the middle of the body moves with the body's size). */
export function motionUsed(st: Step): Rigid | null {
  return st.params.ux === undefined ? motionOf(st) : motionOf({ ...st, params: { ...st.params, px: st.params.ux, py: st.params.uy!, pz: st.params.uz! } });
}

/**
 * The motion the steps between the face's step and the step at `to` give the body, or null when it cannot be told: a turn or a scale about a point that was not recorded, or about one kept from the middle of the
 * body's box (`rx`), which moves with the body's size. Only a turn about an axis along `way` (the face's normal as its step made it) is the same wherever that middle goes, as far as a change of depth moves it.
 */
export function motionTo(steps: readonly Step[], from: number, to: number, body: string | undefined, way: Vec3): Rigid | null {
  let m = NONE;
  for (let i = from + 1; i < to; i++) {
    const st = steps[i]!;
    if (isSuppressed(st) || (st.type !== "move" && st.type !== "rotate" && st.type !== "scale")) continue;
    if (st.parts.length && !st.parts.every((r) => r.startsWith("b/"))) continue;
    if (st.params.body) { if (String(st.params.body) !== body) continue; }
    else if (body !== undefined && leftAlone(steps, st, body)) continue;
    const one = motionUsed(st);
    if (!one) return null;
    if (st.type !== "move" && st.params.rx !== undefined && st.params.ux === undefined) { const n = applyDir(m, way); if (st.type === "scale" || applyDir(one, n).some((x, k) => Math.abs(x - n[k]!) > 1e-6)) return null; }
    m = compose(m, one);
  }
  return m;
}

/** A direction across a given one, the same every time. */
const across = (n: Vec3): Vec3 => normalize(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));

/** Where the face of a record is now, as the step at `at` of the list sees the body; null when its step or its drawing is gone or it cannot be told. */
export function hostFrame(s: Scene, h: HostRecord, at: number = s.steps.length, fact?: FaceFact): HostFrame | null {
  if (h.kind === "face") return fact && h.f ? namedFrame(h.f, fact) : null;
  const i = s.steps.findIndex((x) => x.id === h.id);
  const st = s.steps[i];
  if (!st || i >= at || isSuppressed(st)) return null;
  let o: Vec3, u: Vec3, n: Vec3;
  if (h.kind === "prism") {
    const way: Vec3 = [Number(st.params.nx), Number(st.params.ny), Number(st.params.nz)];
    const d = Number(st.params.fd) + Number(st.params.depth);
    if (![...way, d].every(Number.isFinite)) return null;
    n = way; o = scale(way, d); u = across(way);
  } else {
    const first = s.parts[figureRefs(st)[0] ?? ("" as Ref)];
    const pl = first?.plane ? s.parts[first.plane] : undefined;
    if (pl?.kind !== "plane") return null;
    // (a sketch on a face is carried along with its body's moves: it is read back to where the extrusion was made, as the model graph reads it)
    const back = pl.onBody === true ? inverse(laterMotion(s.steps, i, (body) => pl.body === body, false, pl.body)) : NONE;
    const np = applyDir(back, normalOfPlane(pl)), plAt = applyPoint(back, pl.at);
    if (h.kind === "side") {
      const [a, b] = (h.c ?? []).map((r) => s.parts[r]);
      if (a?.kind !== "corner" || b?.kind !== "corner" || !h.n) return null;
      const [pa, pb] = [applyPoint(back, a.at), applyPoint(back, b.at)];
      const d = dot(h.n, sub(pa, plAt));
      if (Math.abs(dot(h.n, sub(pb, pa))) > 1e-4 || Math.abs(dot(h.n, np)) > 1e-6) return null; // (the side turned: the hole is not taken round with it)
      n = h.n; o = add(plAt, scale(n, d)); u = np;
    } else {
      const d = h.kind === "end" ? (h.back ? -1 : 1) * (figureDepths(st)[h.fig ?? 0] ?? NaN) : 0;
      if (!Number.isFinite(d)) return null;
      n = scale(np, h.s ?? 1); o = add(plAt, scale(np, d)); u = applyDir(back, pl.u);
    }
  }
  const m = motionTo(s.steps, i, at, h.body, n);
  return m ? { o: applyPoint(m, o), u: applyDir(m, u), n: applyDir(m, n), k: m.k } : null;
}

const round6 = (v: Vec3): Vec3 => [Math.round(v[0] * 1e6) / 1e6, Math.round(v[1] * 1e6) / 1e6, Math.round(v[2] * 1e6) / 1e6];
/**
 * Where a face that is known by its name stands now, from where it stood: a flat face only goes out or in along its own way, a round one may move its axis sideways and change its radius. Null when the face looks
 * another way now (turned): where on it the hole is cannot then be told.
 */
function namedFrame(was: HostFrame, fact: FaceFact): HostFrame | null {
  if (was.r === undefined) {
    if (fact.kind === "cyl" || dot(fact.n, was.n) < 1 - 1e-6) return null;
    const d = dot(was.n, sub(fact.c, was.o));
    return { ...was, o: Math.abs(d) < 1e-5 ? was.o : round6(add(was.o, scale(was.n, d))) };
  }
  if (fact.kind !== "cyl" || !fact.o || !(fact.r! > 0) || was.r === 0 || Math.abs(dot(fact.n, was.u)) < 1 - 1e-6 || Math.abs(dot(fact.n, was.n)) > 1e-6) return null;
  const foot = add(fact.o, scale(fact.n, dot(sub(was.o, fact.o), fact.n)));
  return { ...was, o: length(sub(foot, was.o)) < 1e-5 ? was.o : round6(foot), r: Math.abs(fact.r! - Math.abs(was.r)) < 1e-5 ? was.r : Math.sign(was.r) * Math.round(fact.r! * 1e6) / 1e6 };
}
/** The point of a round face at the hole. */
const onRound = (f: HostFrame): Vec3 => add(f.o, scale(f.n, f.r ?? 0));
const same = (a: HostFrame, b: HostFrame): boolean => Math.abs(a.k - b.k) < 1e-9 && Math.abs((a.r ?? 0) - (b.r ?? 0)) < 1e-6 && ([["o", 1e-6], ["u", 1e-7], ["n", 1e-7]] as const).every(([key, tol]) => a[key].every((x, i) => Math.abs(x - b[key][i]!) < tol));
/** A direction carried from one frame to another. */
const turned = (from: HostFrame, to: HostFrame, d: Vec3): Vec3 => add(add(scale(to.u, dot(d, from.u)), scale(cross(to.n, to.u), dot(d, cross(from.n, from.u)))), scale(to.n, dot(d, from.n)));
/** Where a point of a drawing goes when its face goes from one frame to the other: the drawing keeps its size and shape, and its anchor its place on the face (a scale of the body moves the anchor with it). */
function carry(from: HostFrame, to: HostFrame, anchor: Vec3): (p: Vec3) => Vec3 {
  if (from.r !== undefined) { const d = sub(onRound(to), onRound(from)); return (p) => add(p, d); }
  const there = add(to.o, scale(turned(from, to, sub(anchor, from.o)), to.k / from.k));
  return (p) => add(there, turned(from, to, sub(p, anchor)));
}

/** The key of a named face of a hole among the facts. */
export const factKey = (step: string, h: HostRecord): string => `${step}\u001f${h.face ?? ""}`;
/** The records a step keeps: the face it is on, and the far one of a hole that goes through. */
export const hostsOf = (st: Step): HostRecord[] => [read(st.params.host), read(st.params.hfar)].filter((h): h is HostRecord => !!h);

const moves = (st: Step, body: string): boolean => (st.type === "move" || st.type === "rotate" || st.type === "scale") && !isSuppressed(st) && st.params.body === body;
/**
 * Whether what the body `part` is stays on the axis of a hole (its point `mouth` and way `dir` as the step at `i` sees them) through the steps after `i`: not moved by itself, or moved as the body with the hole
 * was (both taken somewhere together), or only along the axis. One that was taken out, or screwed into another hole, is left where the person put it.
 */
function onAxis(steps: readonly Step[], i: number, part: string, holeBody: string | undefined, mouth: Vec3, dir: Vec3): boolean {
  if (!steps.slice(i + 1).some((x) => moves(x, part))) return true;
  const a = motionTo(steps, i, steps.length, part, dir), b = motionTo(steps, i, steps.length, holeBody, dir);
  if (!a || !b) return false;
  const way = normalize(applyDir(b, dir)), d = sub(applyPoint(a, mouth), applyPoint(b, mouth));
  return dot(normalize(applyDir(a, dir)), way) > 1 - 1e-6 && length(sub(d, scale(way, dot(d, way)))) < 1e-3;
}
const screwedLater = (steps: readonly Step[], i: number, part: string): boolean => steps.slice(i + 1).some((x) => x.params.into !== undefined && moves(x, part));

/**
 * A screw that "Screw in" put into a hole keeps the hole and where its mouth was (`into`, `ix` ..., `idx` ...): when the mouth has gone elsewhere, the move goes with it (the sketch the screw was made from stays:
 * a move does not take it, `carrySketches`). A hole that looks another way now is left: the screw was turned to it, and is not turned again here. So is a screw that was taken somewhere else since.
 */
function withHole(s: Scene, i: number): Scene["steps"] | null {
  const st = s.steps[i]!, p = st.params;
  const at = s.steps.findIndex((x) => x.id === p.into);
  const hole = at < 0 || at >= i || isSuppressed(s.steps[at]!) || isSuppressed(st) ? null : holeOfStep(s.steps[at]!);
  if (!hole) return null;
  const ibody = p.ibody === undefined ? undefined : String(p.ibody), body = String(p.body ?? "");
  const m = motionTo(s.steps, at, i, ibody, hole.dir);
  if (!m) return null;
  const mouth = applyPoint(m, hole.at), dir = normalize(applyDir(m, hole.dir));
  if (dot(dir, [Number(p.idx), Number(p.idy), Number(p.idz)]) < 1 - 1e-6) return null;
  const d = sub(mouth, [Number(p.ix), Number(p.iy), Number(p.iz)]);
  if (!(length(d) > 1e-6) || screwedLater(s.steps, i, body) || !onAxis(s.steps, i, body, ibody, mouth, dir)) return null;
  const params = { ...p, vx: Number(p.vx ?? 0) + d[0], vy: Number(p.vy ?? 0) + d[1], vz: Number(p.vz ?? 0) + d[2], ix: mouth[0], iy: mouth[1], iz: mouth[2] };
  return s.steps.map((x, k) => (k === i ? { ...x, params } : x));
}

const read = (text: unknown): HostRecord | null => { if (typeof text !== "string") return null; try { const h = JSON.parse(text) as HostRecord; return h && typeof h.id === "string" && h.f ? h : null; } catch { return null; } };

/**
 * The scene with every drawing of a Cut put back on its face (the scene itself when nothing moved). `host` is the face the drawing sits on; `hfar`, of a hole that goes right through, the face it comes out of:
 * the far end of the outline goes with that one, so the hole stays through.
 */
export function followHosts(s: Scene, facts: HostFacts = {}): Scene {
  if (!s.steps.some((st) => st.params.host !== undefined || st.params.into !== undefined || facts.pivots?.[st.id])) return s;
  let parts = s.parts;
  let steps = s.steps;
  if (facts.pivots && s.steps.some((st) => { const p = facts.pivots![st.id]; return !!p && (st.params.ux !== p[0] || st.params.uy !== p[1] || st.params.uz !== p[2]); })) {
    steps = steps.map((st) => { const p = facts.pivots![st.id]; return p ? { ...st, params: { ...st.params, ux: p[0], uy: p[1], uz: p[2] } } : st; });
  }
  for (let i = 0; i < s.steps.length; i++) {
    const st = steps[i]!;
    if (st.params.into !== undefined && st.type === "move") {
      const moved = withHole({ ...s, parts, steps }, i);
      if (moved) steps = moved;
      continue;
    }
    const near = read(st.params.host);
    if (!near) continue;
    const scene = { ...s, parts, steps };
    const now = hostFrame(scene, near, i, facts.faces?.[factKey(st.id, near)]);
    if (!now) continue;
    const far = read(st.params.hfar);
    const farNow = far ? hostFrame(scene, far, i, facts.faces?.[factKey(st.id, far)]) : null;
    if (same(near.f!, now) && (!farNow || same(far!.f!, farNow))) continue;
    const planes = new Set<Ref>(st.parts.flatMap((r) => { const p = parts[r]?.plane; const pl = p ? parts[p] : undefined; return pl?.kind === "plane" && pl.origin === "drawn" ? [p!] : []; }));
    const first = parts[[...planes][0] ?? ("" as Ref)];
    if (first?.kind !== "plane") continue;
    // hardware of the Cut that was taken out of its hole since (or screwed into another) stays where it was put
    const before = steps[i - 1], own = `x_${before && st.params.mode === "cut" && screwOfStep(before) ? before.id : st.id}`, axis: Vec3 = st.params.ax === undefined ? first.at : [Number(st.params.ax), Number(st.params.ay), Number(st.params.az)];
    if (screwedLater(steps, i, own) || !onAxis(steps, i, own, near.body, axis, near.f!.n)) continue;
    const go = carry(near.f!, now, first.at);
    // the far end of a hole that goes right through: the points of its outline that are deepest under the face
    let deepest = Infinity;
    const inFigure = (p: Part): Extract<Part, { kind: "corner" }> | null => (p.kind === "corner" && p.plane && planes.has(p.plane) ? p : null);
    if (farNow) for (const p of Object.values(parts)) { const c = inFigure(p); if (c) deepest = Math.min(deepest, dot(sub(c.at, near.f!.o), near.f!.n)); }
    const next: Record<string, Part> = { ...parts };
    for (const p of Object.values(parts)) {
      const c = inFigure(p);
      if (c) {
        let at = go(c.at);
        if (farNow && dot(sub(c.at, near.f!.o), near.f!.n) < deepest + 1e-6) at = add(at, scale(now.n, dot(sub(carry(far!.f!, farNow, c.at)(c.at), at), now.n)));
        next[c.ref] = { ...c, at };
      } else if (p.kind === "plane" && planes.has(p.ref)) next[p.ref] = { ...p, at: go(p.at), u: turned(near.f!, now, p.u), v: turned(near.f!, now, p.v) };
    }
    parts = next;
    const q = st.params;
    let params: Record<string, number | string> = { ...q, host: JSON.stringify({ ...near, f: now }), ...(farNow ? { hfar: JSON.stringify({ ...far!, f: farNow }) } : {}) };
    if (q.ax !== undefined) {
      const at = go([Number(q.ax), Number(q.ay), Number(q.az)]), d = turned(near.f!, now, [Number(q.dx), Number(q.dy), Number(q.dz)]);
      params = { ...params, ax: at[0], ay: at[1], az: at[2], dx: d[0], dy: d[1], dz: d[2] };
    }
    steps = steps.map((x, k) => (k === i ? { ...x, params } : x));
  }
  return parts === s.parts && steps === s.steps ? s : { ...s, parts, steps };
}

/** Whether the body a hole was cut into went with the step that made it (taken out of the History, or suppressed): there is no face left to be buried under or float over. */
export function bodyGoneWith(s: Scene, st: Step): boolean {
  const h = read(st.params.host);
  if (!h || (h.body !== `x_${h.id}` && !h.body?.startsWith(`x_${h.id}.`))) return false;
  const maker = s.steps.find((x) => x.id === h.id);
  return !maker || isSuppressed(maker);
}

/** The bodies a step after `i` moves by themselves (a hole does not say which body it is on, so each is tried). */
export const movedBodies = (steps: readonly Step[], i: number): (string | undefined)[] => [...new Set([undefined, ...steps.slice(i + 1).flatMap((x) => (x.params.body ? [String(x.params.body)] : []))])];

const corners = new WeakMap<object, Vec3[]>();
function cornersOf(m: NonNullable<Plane["mesh"]>): Vec3[] {
  let out = corners.get(m);
  if (!out) {
    const seen = new Map<string, Vec3>();
    for (let i = 0; i + 2 < m.length; i += 3) { const p: Vec3 = [m[i]!, m[i + 1]!, m[i + 2]!]; seen.set(p.map((x) => x.toFixed(3)).join(), p); }
    corners.set(m, (out = [...seen.values()]));
  }
  return out;
}

/** Whether a face has the rim of a hole round this point: several of its corners at one distance, the nearest it has, no farther than the hole of that size could be. */
export function rimRound(f: Plane, at: Vec3, size: string): boolean {
  const d = cornersOf(f.mesh!).map((p) => length(sub(p, at))), least = Math.min(...d);
  if (!(least > 0.2) || least > 1.5 * Number(size.slice(1)) + 1) return false;
  return d.filter((x) => x < least * 1.02 + 0.02).length >= 6;
}

/** Whether a point of a face's plane is inside one of its triangles. */
function covers(f: Plane, at: Vec3, n: Vec3): boolean {
  const m = f.mesh!;
  for (let i = 0; i + 8 < m.length; i += 9) {
    const q = [0, 3, 6].map((k): Vec3 => [m[i + k]!, m[i + k + 1]!, m[i + k + 2]!]);
    const side = q.map((a, k) => dot(cross(sub(q[(k + 1) % 3]!, a), sub(at, a)), n));
    if (side.every((x) => x > -1e-6) || side.every((x) => x < 1e-6)) return true;
  }
  return false;
}
const flatFaces = (s: Scene): Plane[] => Object.values(s.parts).flatMap((p) => (p.kind === "plane" && p.origin === "body" && !p.curved && !p.rounded && !p.round && p.mesh?.length ? [p] : []));
/** (a cut starts this far outside the face it is cut into: the ceiling of a hole that new material has covered is there) */
const OVER = 0.5;

/**
 * How a hole that is on no face stands: `open` (it runs up through material added over it, to a face `depth` mm above where it was cut), `buried` (closed in under the body's material, where its mouth was), or
 * `floating` (neither can be seen). A hole that is on a face is none of these: null.
 */
export function holeState(s: Scene, id: string): { state: "open"; depth: number } | { state: "buried" | "floating" } | null {
  const i = s.steps.findIndex((x) => x.id === id);
  const hole = i < 0 ? null : holeOfStep(s.steps[i]!);
  if (!hole) return null;
  const faces = flatFaces(s);
  let buried = false, open: number | null = null;
  for (const body of movedBodies(s.steps, i)) {
    const m = motionTo(s.steps, i, s.steps.length, body, hole.dir);
    if (!m) continue;
    const at = applyPoint(m, hole.at), dir = normalize(applyDir(m, hole.dir));
    for (const f of faces) {
      const way = dot(normalOfPlane(f), dir), d = dot(dir, sub(f.at, at));
      if (way > 1 - 1e-6 && d > 1e-3 && rimRound(f, add(at, scale(dir, d)), hole.size)) open = open === null ? d : Math.min(open, d);
      if (way < -1 + 1e-6 && Math.abs(d - OVER * m.k) < 1e-3 && covers(f, add(at, scale(dir, d)), dir)) buried = true;
    }
  }
  if (onFace(s, i, faces)) return null;
  return buried ? { state: "buried" } : open !== null ? { state: "open", depth: open } : { state: "floating" };
}

/**
 * The holes of the Fastener tool whose mouth is on a flat face of a body: what a change is checked against, so that a hole it leaves buried or floating is said (`dec_fastener_holes_follow_face`). Every hole that
 * says it is one is looked at, one cut before holes kept their face too. A hole on a curved surface is never on a flat face, so nothing is said of it.
 */
export function seatedHoles(s: Scene): string[] {
  if (!s.steps.some((st) => holeOfStep(st))) return [];
  const faces = flatFaces(s);
  return s.steps.flatMap((st, i) => (onFace(s, i, faces) ? [st.id] : []));
}
const boxes = new WeakMap<object, { lo: number[]; hi: number[] }>();
function boxOf(m: NonNullable<Plane["mesh"]>): { lo: number[]; hi: number[] } {
  let b = boxes.get(m);
  if (!b) {
    b = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
    for (let j = 0; j < m.length; j++) { const k = j % 3; b.lo[k] = Math.min(b.lo[k]!, m[j]!); b.hi[k] = Math.max(b.hi[k]!, m[j]!); }
    boxes.set(m, b);
  }
  return b;
}
/** Whether the mouth of the hole the step at `i` cut is on one of these flat faces. */
function onFace(s: Scene, i: number, faces: readonly Plane[]): boolean {
  const st = s.steps[i]!, hole = isSuppressed(st) ? null : holeOfStep(st);
  if (!hole) return false;
  // (where the moves made after the hole have taken it; a hole does not say which body it is on, so each body that was moved by itself is tried)
  return movedBodies(s.steps, i).some((body) => {
    const m = motionTo(s.steps, i, s.steps.length, body, hole.dir);
    if (!m) return false;
    const at = applyPoint(m, hole.at), dir = applyDir(m, hole.dir);
    return faces.some((f) => {
      if (dot(normalOfPlane(f), dir) < 1 - 1e-6 || Math.abs(dot(dir, sub(at, f.at))) > 1e-3) return false;
      const b = boxOf(f.mesh!);
      return [0, 1, 2].every((k) => at[k]! >= b.lo[k]! - 1e-3 && at[k]! <= b.hi[k]! + 1e-3);
    });
  });
}
