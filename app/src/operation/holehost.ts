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
export interface HostFrame { o: Vec3; u: Vec3; n: Vec3; k: number; /** of a round face: its radius, negative inside a bore (`o` is then the point of the axis level with the hole, `u` the axis, `n` straight out from it to the hole) */ r?: number; /** of a face that a number of its step turns: what it was built from when the drawing was put on it */ t?: Turn }
/** The end of a revolve turns with the angle (`rev` the step, `a` the angle); the end of a loft lies in the sketch plane of its section (`pl` a drawn line or circle of that section, with where its plane was). */
export interface Turn { rev?: string; a?: number; pl?: Ref; at?: Vec3; u?: Vec3; n?: Vec3 }
/** A face as the kernel has it, found by its lasting name: a flat one is its way out and a point of it, a round one its axis (`n` along it, `o` a point of it) and radius. */
export interface FaceFact { n: Vec3; c: Vec3; kind?: string; o?: Vec3; r?: number }
/** What the kernel said that the record does not: the point each turn or scale kept from the middle of its body was made about, and each named face of a hole, as the hole's step sees it. */
export interface HostFacts { pivots?: Record<string, Vec3>; faces?: Record<string, FaceFact> }
/**
 * Which face a step's drawing sits on: the step that made the face and how (`end`: the far end of an extrusion, `start`: the face in its sketch plane, `prism`: the end of a push / pull, `side`: the side standing on a
 * line of the sketch), and the body it is of; else (`face`: a face of a revolve, a loft, a sweep, a shell, a curved one) the face's lasting name, which is read and never made here. `f` is where the face was when the
 * drawing was last put on it.
 */
export interface HostRecord { id: string; kind: "end" | "start" | "prism" | "side" | "face" | "fillet"; face?: string; /** what bounded that face when the hole was made, where it was a piece of a divided one, and what had divided it (`dec_split_face_both_pieces`) */ side?: string; cuts?: string[]; /** of a fillet: the two flat faces it is rounded between */ walls?: [HostRecord, HostRecord]; fig?: number; /** the two corners of a side */ c?: [Ref, Ref]; /** a side's way out, or the sign of an end's against its sketch plane */ n?: Vec3; s?: 1 | -1; /** the other end of an extrusion that goes both ways */ back?: 1; body?: string; f?: HostFrame; /** of hardware taken out of its hole: the face its drawing was last put on (`f` goes on following the face, so that what the person moves by hand is not moved again) */ d?: HostFrame }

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
  if (h.kind === "face") return fact && h.f ? turnedFrame(s, h.f, fact, at) ?? namedFrame(h.f, fact) : null;
  if (h.kind === "fillet") return filletFrame(s, h, at);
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
  if (!m) return null;
  const frame = { o: applyPoint(m, o), u: applyDir(m, u), n: applyDir(m, n), k: m.k };
  // (the end of a push / pull stands on a face that may have moved since: `fd` is where it was then, so how far out it is now is the kernel's to say, of the face by its name)
  const out = h.kind === "prism" && fact && fact.kind !== "cyl" && dot(fact.n, frame.n) > 1 - 1e-6 ? dot(frame.n, sub(fact.c, frame.o)) : 0;
  return Math.abs(out) > 1e-5 ? { ...frame, o: round6(add(frame.o, scale(frame.n, out))) } : frame;
}

/** A point turned about the line through `p` along the unit `d`, by `a` radians. */
const spun = (v: Vec3, d: Vec3, a: number): Vec3 => add(add(scale(v, Math.cos(a)), scale(cross(d, v), Math.sin(a))), scale(d, dot(d, v) * (1 - Math.cos(a))));
/**
 * Where a hole stands on a face that turns: taken round with what turned it (the angle of the revolve, the sketch plane of the loft's section), and only when the face the kernel then has lies just there.
 */
function turnedFrame(s: Scene, was: HostFrame, fact: FaceFact, at: number): HostFrame | null {
  const t = was.t;
  if (!t || was.r !== undefined || fact.kind === "cyl") return null;
  let o: Vec3, u: Vec3, n: Vec3, now: Turn;
  if (t.rev) {
    const i = s.steps.findIndex((x) => x.id === t.rev), st = s.steps[i];
    if (!st || i >= at || Number(st.params.advance ?? 0) !== 0) return null;
    const p: Vec3 = [Number(st.params.ax), Number(st.params.ay), Number(st.params.az)], way = normalize([Number(st.params.dx), Number(st.params.dy), Number(st.params.dz)]);
    const m = motionTo(s.steps, i, at, undefined, way);
    if (!m) return null;
    const q = applyPoint(m, p), d = normalize(applyDir(m, way)), a = ((Number(st.params.angle) - t.a!) * Math.PI) / 180;
    o = add(q, spun(sub(was.o, q), d, a)); u = spun(was.u, d, a); n = spun(was.n, d, a); now = { rev: t.rev, a: Number(st.params.angle) };
  } else {
    const drawn = s.parts[t.pl!], pl = drawn?.plane ? s.parts[drawn.plane] : undefined;
    if (pl?.kind !== "plane") return null;
    const nn = normalOfPlane(pl), from: HostFrame = { o: t.at!, u: t.u!, n: t.n!, k: 1 }, to: HostFrame = { o: pl.at, u: pl.u, n: nn, k: 1 };
    o = add(pl.at, turned(from, to, sub(was.o, t.at!))); u = turned(from, to, was.u); n = turned(from, to, was.n); now = { pl: t.pl!, at: pl.at, u: pl.u, n: nn };
  }
  return dot(n, fact.n) > 1 - 1e-6 && Math.abs(dot(n, sub(o, fact.c))) < 1e-4 ? { o: round6(o), u, n, k: was.k, t: now } : null;
}
/** Where a hole on a fillet stands: the axis of the fillet is its radius in from the two faces it is between, and the hole keeps the way it looks and its place along the axis. */
function filletFrame(s: Scene, h: HostRecord, at: number): HostFrame | null {
  const i = s.steps.findIndex((x) => x.id === h.id), st = s.steps[i], was = h.f!;
  const r = Number(st?.params.value);
  if (!st || i >= at || isSuppressed(st) || (st.params.mode ?? "fillet") !== "fillet" || st.params.end !== undefined || !(r > 0) || !h.walls || was.r === undefined) return null;
  const [a, b] = h.walls.map((w) => hostFrame(s, w, at));
  if (!a || !b || [a, b].some((f, k) => dot(f!.n, h.walls![k]!.f!.n) < 1 - 1e-6)) return null;
  const way = Math.sign(was.r), da = dot(a.n, a.o) - way * r, db = dot(b.n, b.o) - way * r, along = dot(was.u, was.o), det = dot(a.n, cross(b.n, was.u));
  if (Math.abs(det) < 1e-6) return null;
  const o = scale(add(add(scale(cross(b.n, was.u), da), scale(cross(was.u, a.n), db)), scale(cross(a.n, b.n), along)), 1 / det);
  return { ...was, o: length(sub(o, was.o)) < 1e-5 ? was.o : round6(o), r: Math.abs(r - Math.abs(was.r)) < 1e-5 ? was.r : way * r };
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
/** Whether where this face stands is asked of the kernel by its name (`hostfacts.ts`); until it answers, the drawing stays. */
export const asksKernel = (h: HostRecord): boolean => h.kind === "face" || (h.kind === "prism" && !!h.face);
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
  // (`lx` ...: how far the hole went while the screw was out of it, which is not added to where the person has put it since)
  const lag: Vec3 = [Number(p.lx ?? 0), Number(p.ly ?? 0), Number(p.lz ?? 0)], movedSince = s.steps.slice(i + 1).some((x) => moves(x, body));
  const owed = movedSince ? d : add(d, lag);
  if (!(length(d) > 1e-6 || length(owed) > 1e-6) || screwedLater(s.steps, i, body)) return null;
  const at2 = { ix: mouth[0], iy: mouth[1], iz: mouth[2] };
  if (!onAxis(s.steps, i, body, ibody, mouth, dir)) { // taken out: it stays, and the hole it left is kept up with
    const l = add(lag, d);
    return s.steps.map((x, k) => (k === i ? { ...x, params: { ...p, ...at2, lx: l[0], ly: l[1], lz: l[2] } } : x));
  }
  const params: Record<string, number | string> = { ...p, vx: Number(p.vx ?? 0) + owed[0], vy: Number(p.vy ?? 0) + owed[1], vz: Number(p.vz ?? 0) + owed[2], ...at2 };
  if (!movedSince) { delete params.lx; delete params.ly; delete params.lz; }
  return s.steps.map((x, k) => (k === i ? { ...x, params } : x));
}

/** The faces a push / pull made after the holes on them takes along (`holecarry.ts`): "step:host" and "step:hfar" words. */
export const carriedBy = (st: Step): string[] => (st.type === "pushPull" && typeof st.params.carry === "string" && !isSuppressed(st) ? st.params.carry.split(" ").filter(Boolean) : []);
/** A step of a Cut, its hardware, or a screw put into a hole: what a push / pull made later can be made before without changing what else is there. */
const ofTheTool = (st: Step, steps: readonly Step[]): boolean => isSuppressed(st) || st.params.fcut !== undefined || !!holeOfStep(st) || !!screwOfStep(st) || st.params.into !== undefined || movesHardware(st, steps);
/** A screw, washer or nut moved or turned by hand: the plate and its faces are as they were. */
function movesHardware(st: Step, steps: readonly Step[]): boolean {
  if ((st.type !== "move" && st.type !== "rotate") || typeof st.params.body !== "string") return false;
  const id = /^x_([^:.]+)/.exec(st.params.body)?.[1], by = steps.find((x) => x.id === id);
  return !!by && by.params.mode !== "cut" && (!!screwOfStep(by) || (by.params.fcut !== undefined && !holeOfStep(by)));
}
/**
 * The push / pulls that are made (in the graph given to the kernel; the History keeps its order) before the holes on the face they pull: each with the place of the first of those holes' steps. Only when nothing
 * but Cuts, their hardware and other such pulls stand between, so that nothing else is made on a face that is not yet where it was.
 */
export function carriedPulls(steps: readonly Step[]): Map<number, number> {
  const out = new Map<number, number>();
  steps.forEach((st, j) => {
    const ids = new Set(carriedBy(st).map((w) => w.slice(0, w.lastIndexOf(":"))));
    if (!ids.size) return;
    const i = steps.findIndex((x, k) => k < j && ids.has(x.id) && !isSuppressed(x));
    if (i >= 0 && steps.slice(i + 1, j).every((x, k) => ofTheTool(x, steps) || out.has(i + 1 + k))) out.set(j, i);
    else if (i < 0 && steps.some((x, k) => k > j && ids.has(x.id))) out.set(j, -1); // (moved before the Cut in the History since: made there already, and the holes are on the face as pulled)
  });
  return out;
}
/** The order the steps are made in: as the History has them, each carried push / pull before the first hole on its face. */
export function madeOrder(steps: readonly Step[]): readonly Step[] {
  const pulls = carriedPulls(steps);
  if (!pulls.size) return steps;
  const out = [...steps];
  for (const [j, i] of pulls) { if (i < 0) continue; const pull = steps[j]!; out.splice(out.indexOf(pull), 1); out.splice(out.indexOf(steps[i]!), 0, pull); }
  return out;
}
/** A face with the pulls made later that take this record's drawing along (`key` "step:host" or "step:hfar"). A face known by its name is asked of the kernel, which has made the pulls already. */
function pulled(frame: HostFrame, h: HostRecord, steps: readonly Step[], pulls: Map<number, number>, key: string): HostFrame {
  if (asksKernel(h)) return frame;
  let d = 0;
  for (const j of pulls.keys()) {
    const p = steps[j]!.params;
    if (carriedBy(steps[j]!).includes(key) && dot([Number(p.nx), Number(p.ny), Number(p.nz)], frame.n) > 1 - 1e-6) d += Number(p.depth);
  }
  return d ? { ...frame, o: add(frame.o, scale(frame.n, d)) } : frame;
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
  const pulls = carriedPulls(s.steps);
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
    const frameOf = (h: HostRecord): HostFrame | null => { const fact = facts.faces?.[factKey(st.id, h)]; return asksKernel(h) && !fact ? null : hostFrame(scene, h, i, fact); };
    const base = frameOf(near);
    if (!base) continue;
    const now = pulled(base, near, steps, pulls, `${st.id}:host`);
    const far = read(st.params.hfar);
    const farBase = far ? frameOf(far) : null;
    const farNow = farBase ? pulled(farBase, far!, steps, pulls, `${st.id}:hfar`) : null;
    const before = steps[i - 1], own = `x_${before && st.params.mode === "cut" && screwOfStep(before) ? before.id : st.id}`;
    const movedSince = steps.slice(i + 1).some((x) => moves(x, own));
    // (`d`: where the drawing still is, of hardware that was taken out; gone back to the hole by taking those moves away, the drawing is brought up to the face)
    const from = movedSince ? near.f! : near.d ?? near.f!;
    if (same(from, now) && (!farNow || same(far!.f!, farNow)) && (movedSince || !near.d)) continue;
    const planes = new Set<Ref>(st.parts.flatMap((r) => { const p = parts[r]?.plane; const pl = p ? parts[p] : undefined; return pl?.kind === "plane" && pl.origin === "drawn" ? [p!] : []; }));
    const first = parts[[...planes][0] ?? ("" as Ref)];
    if (first?.kind !== "plane") continue;
    // hardware of the Cut that was screwed into another hole stays where it was put; so does what was taken out of its hole, and the face is kept up with
    if (screwedLater(steps, i, own)) continue;
    const axis: Vec3 = st.params.ax === undefined ? first.at : [Number(st.params.ax), Number(st.params.ay), Number(st.params.az)];
    if (!onAxis(steps, i, own, near.body, axis, near.f!.n)) {
      if (!same(near.f!, now)) steps = steps.map((x, k) => (k === i ? { ...x, params: { ...x.params, host: JSON.stringify({ ...near, f: now, d: near.d ?? near.f }) } } : x));
      continue;
    }
    const go = carry(from, now, first.at);
    // (a drawing still off its face while the person's own moves have it on the hole: what it lags by is kept)
    const lagging = movedSince && near.d ? { o: carry(near.f!, now, near.d.o)(near.d.o), u: turned(near.f!, now, near.d.u), n: turned(near.f!, now, near.d.n), k: near.d.k * now.k / near.f!.k, ...(near.d.r !== undefined ? { r: near.d.r } : {}) } : undefined;
    // the far end of a hole that goes right through: the points of its outline that are deepest under the face
    let deepest = Infinity;
    const inFigure = (p: Part): Extract<Part, { kind: "corner" }> | null => (p.kind === "corner" && p.plane && planes.has(p.plane) ? p : null);
    if (farNow) for (const p of Object.values(parts)) { const c = inFigure(p); if (c) deepest = Math.min(deepest, dot(sub(c.at, from.o), from.n)); }
    const next: Record<string, Part> = { ...parts };
    for (const p of Object.values(parts)) {
      const c = inFigure(p);
      if (c) {
        let at = go(c.at);
        if (farNow && dot(sub(c.at, from.o), from.n) < deepest + 1e-6) at = add(at, scale(now.n, dot(sub(carry(far!.f!, farNow, c.at)(c.at), at), now.n)));
        next[c.ref] = { ...c, at };
      } else if (p.kind === "plane" && planes.has(p.ref)) next[p.ref] = { ...p, at: go(p.at), u: turned(from, now, p.u), v: turned(from, now, p.v) };
    }
    parts = next;
    const q = st.params;
    let params: Record<string, number | string> = { ...q, host: JSON.stringify({ ...near, f: now, d: lagging }), ...(farNow ? { hfar: JSON.stringify({ ...far!, f: farNow }) } : {}) };
    if (q.ax !== undefined) {
      const at = go([Number(q.ax), Number(q.ay), Number(q.az)]), d = turned(from, now, [Number(q.dx), Number(q.dy), Number(q.dz)]);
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
/** A round wall or fillet of a body: its axis and radius. */
function roundOf(p: Part): { c: Vec3; a: Vec3; r: number } | null {
  if (p.kind !== "plane" || p.origin !== "body" || !p.mesh?.length) return null;
  const w = p.curved ?? (p.round && p.radius ? { ...p.round, radius: p.radius } : null);
  if (!w) return null;
  return { c: w.center, a: w.dir ? normalize(w.dir) : ([0, 1, 2].map((k) => (k === w.axis ? 1 : 0)) as unknown as Vec3), r: w.radius };
}
const roundFaces = (s: Scene): Plane[] => Object.values(s.parts).filter((p): p is Plane => !!roundOf(p));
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
  if (onFace(s, i, faces) || onFace(s, i, roundFaces(s))) return null;
  return buried ? { state: "buried" } : open !== null ? { state: "open", depth: open } : { state: "floating" };
}

/**
 * The holes of the Fastener tool whose mouth is on a flat face of a body: what a change is checked against, so that a hole it leaves buried or floating is said (`dec_fastener_holes_follow_face`). Every hole that
 * says it is one is looked at, one cut before holes kept their face too. A round wall or a fillet is a face too.
 */
export function seatedHoles(s: Scene): string[] {
  if (!s.steps.some((st) => holeOfStep(st))) return [];
  const faces = [...flatFaces(s), ...roundFaces(s)];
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
/** Whether the mouth of the hole the step at `i` cut is on one of these faces. */
function onFace(s: Scene, i: number, faces: readonly Plane[]): boolean {
  const st = s.steps[i]!, hole = isSuppressed(st) ? null : holeOfStep(st);
  if (!hole) return false;
  // (where the moves made after the hole have taken it; a hole does not say which body it is on, so each body that was moved by itself is tried)
  return movedBodies(s.steps, i).some((body) => {
    const m = motionTo(s.steps, i, s.steps.length, body, hole.dir);
    if (!m) return false;
    const at = applyPoint(m, hole.at), dir = applyDir(m, hole.dir);
    return faces.some((f) => {
      const w = roundOf(f);
      if (w) {
        const from = sub(at, w.c), radial = sub(from, scale(w.a, dot(from, w.a))), d = length(radial);
        if (Math.abs(d - w.r) > 1e-3 || Math.abs(dot(radial, dir)) < d * (1 - 1e-4)) return false;
      } else if (dot(normalOfPlane(f), dir) < 1 - 1e-6 || Math.abs(dot(dir, sub(at, f.at))) > 1e-3) return false;
      const b = boxOf(f.mesh!);
      return [0, 1, 2].every((k) => at[k]! >= b.lo[k]! - 1e-3 && at[k]! <= b.hi[k]! + 1e-3);
    });
  });
}
