// A hole of the Fastener tool stays on the face it was cut into (`dec_fastener_holes_follow_face`, `in_3233`). The steps of a Cut keep which step's face they sit on and where that face was; when the face is
// somewhere else (a depth, a parameter, a sketch plane, a move of the body before the hole) what they drew is taken along. Scene in, scene out: no kernel and no face names. A step without the record (a hole cut
// before, a curved surface) is left where it is.
import type { Vec3 } from "../math/vec.ts";
import { add, sub, scale, dot, cross, normalize } from "../math/vec.ts";
import { NONE, applyPoint, applyDir, compose, motionOf, leftAlone } from "./frames.ts";
import type { Rigid } from "./frames.ts";
import { figureDepths, figureRefs, isSuppressed } from "./scene.ts";
import { normalOfPlane } from "./part.ts";
import { holeOfStep } from "./fasteners.ts";
import type { Scene, Step } from "./scene.ts";
import type { Part } from "./part.ts";
import type { Ref } from "../shared/ref.ts";

/** Where a face is: a point of it, a direction along it, the way out of the body, and the scale the moves since its step have made. */
export interface HostFrame { o: Vec3; u: Vec3; n: Vec3; k: number }
/**
 * Which face a step's drawing sits on: the step that made the face and how (`end`: the far end of an extrusion, `start`: the face in its sketch plane, `prism`: the end of a push / pull, `side`: the side standing on a
 * line of the sketch), and the body it is of. `f` is where the face was when the drawing was last put on it.
 */
export interface HostRecord { id: string; kind: "end" | "start" | "prism" | "side"; fig?: number; /** the two corners of a side */ c?: [Ref, Ref]; /** a side's way out, or the sign of an end's against its sketch plane */ n?: Vec3; s?: 1 | -1; /** the other end of an extrusion that goes both ways */ back?: 1; body?: string; f?: HostFrame }

/**
 * The motion the steps between the face's step and the step at `to` give the body, or null when it cannot be told: a turn or a scale about a point that was not recorded, or about one kept from the middle of the
 * body's box (`rx`), which moves with the body's size. Only a turn about an axis along `way` (the face's normal as its step made it) is the same wherever that middle goes, as far as a change of depth moves it.
 */
function motionTo(steps: readonly Step[], from: number, to: number, body: string | undefined, way: Vec3): Rigid | null {
  let m = NONE;
  for (let i = from + 1; i < to; i++) {
    const st = steps[i]!;
    if (isSuppressed(st) || (st.type !== "move" && st.type !== "rotate" && st.type !== "scale")) continue;
    if (st.parts.length && !st.parts.every((r) => r.startsWith("b/"))) continue;
    if (st.params.body) { if (String(st.params.body) !== body) continue; }
    else if (body !== undefined && leftAlone(steps, st, body)) continue;
    const one = motionOf(st);
    if (!one) return null;
    if (st.type !== "move" && st.params.rx !== undefined) { const n = applyDir(m, way); if (st.type === "scale" || applyDir(one, n).some((x, k) => Math.abs(x - n[k]!) > 1e-6)) return null; }
    m = compose(m, one);
  }
  return m;
}

/** A direction across a given one, the same every time. */
const across = (n: Vec3): Vec3 => normalize(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));

/** Where the face of a record is now, as the step at `at` of the list sees the body; null when its step or its drawing is gone or it cannot be told. */
export function hostFrame(s: Scene, h: HostRecord, at: number = s.steps.length): HostFrame | null {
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
    const np = normalOfPlane(pl);
    if (h.kind === "side") {
      const [a, b] = (h.c ?? []).map((r) => s.parts[r]);
      if (a?.kind !== "corner" || b?.kind !== "corner" || !h.n) return null;
      const d = dot(h.n, sub(a.at, pl.at));
      if (Math.abs(dot(h.n, sub(b.at, a.at))) > 1e-4 || Math.abs(dot(h.n, np)) > 1e-6) return null; // (the side turned: the hole is not taken round with it)
      n = h.n; o = add(pl.at, scale(n, d)); u = np;
    } else {
      const d = h.kind === "end" ? (h.back ? -1 : 1) * (figureDepths(st)[h.fig ?? 0] ?? NaN) : 0;
      if (!Number.isFinite(d)) return null;
      n = scale(np, h.s ?? 1); o = add(pl.at, scale(np, d)); u = pl.u;
    }
  }
  const m = motionTo(s.steps, i, at, h.body, n);
  return m ? { o: applyPoint(m, o), u: applyDir(m, u), n: applyDir(m, n), k: m.k } : null;
}

const same = (a: HostFrame, b: HostFrame): boolean => Math.abs(a.k - b.k) < 1e-9 && ([["o", 1e-6], ["u", 1e-7], ["n", 1e-7]] as const).every(([key, tol]) => a[key].every((x, i) => Math.abs(x - b[key][i]!) < tol));
/** A direction carried from one frame to another. */
const turned = (from: HostFrame, to: HostFrame, d: Vec3): Vec3 => add(add(scale(to.u, dot(d, from.u)), scale(cross(to.n, to.u), dot(d, cross(from.n, from.u)))), scale(to.n, dot(d, from.n)));
/** Where a point of a drawing goes when its face goes from one frame to the other: the drawing keeps its size and shape, and its anchor its place on the face (a scale of the body moves the anchor with it). */
function carry(from: HostFrame, to: HostFrame, anchor: Vec3): (p: Vec3) => Vec3 {
  const there = add(to.o, scale(turned(from, to, sub(anchor, from.o)), to.k / from.k));
  return (p) => add(there, turned(from, to, sub(p, anchor)));
}

const read = (text: unknown): HostRecord | null => { if (typeof text !== "string") return null; try { const h = JSON.parse(text) as HostRecord; return h && typeof h.id === "string" && h.f ? h : null; } catch { return null; } };

/**
 * The scene with every drawing of a Cut put back on its face (the scene itself when nothing moved). `host` is the face the drawing sits on; `hfar`, of a hole that goes right through, the face it comes out of:
 * the far end of the outline goes with that one, so the hole stays through.
 */
export function followHosts(s: Scene): Scene {
  if (!s.steps.some((st) => st.params.host !== undefined)) return s;
  let parts = s.parts;
  let steps = s.steps;
  for (let i = 0; i < s.steps.length; i++) {
    const st = steps[i]!;
    const near = read(st.params.host);
    if (!near) continue;
    const scene = { ...s, parts, steps };
    const now = hostFrame(scene, near, i);
    if (!now) continue;
    const far = read(st.params.hfar);
    const farNow = far ? hostFrame(scene, far, i) : null;
    if (same(near.f!, now) && (!farNow || same(far!.f!, farNow))) continue;
    const planes = new Set<Ref>(st.parts.flatMap((r) => { const p = parts[r]?.plane; const pl = p ? parts[p] : undefined; return pl?.kind === "plane" && pl.origin === "drawn" ? [p!] : []; }));
    const first = parts[[...planes][0] ?? ("" as Ref)];
    if (first?.kind !== "plane") continue;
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

/**
 * The holes of the Fastener tool whose mouth is on a flat face of a body: what a change is checked against, so that a hole it leaves buried or floating is said (`dec_fastener_holes_follow_face`). Every hole that
 * says it is one is looked at, one cut before holes kept their face too. A hole on a curved surface is never on a flat face, so nothing is said of it.
 */
export function seatedHoles(s: Scene): string[] {
  if (!s.steps.some((st) => holeOfStep(st))) return [];
  const faces = Object.values(s.parts).flatMap((p) => (p.kind === "plane" && p.origin === "body" && !p.curved && !p.rounded && !p.round && p.mesh?.length ? [p] : []));
  return s.steps.flatMap((st, i) => {
    const hole = isSuppressed(st) ? null : holeOfStep(st);
    if (!hole) return [];
    // (where the moves made after the hole have taken it; a hole does not say which body it is on, so each body that was moved by itself is tried)
    const bodies = new Set<string | undefined>([undefined, ...s.steps.slice(i + 1).flatMap((x) => (x.params.body ? [String(x.params.body)] : []))]);
    const on = [...bodies].some((body) => {
      const m = motionTo(s.steps, i, s.steps.length, body, hole.dir);
      if (!m) return false;
      const at = applyPoint(m, hole.at), dir = applyDir(m, hole.dir);
      return faces.some((f) => {
        if (dot(normalOfPlane(f), dir) < 1 - 1e-6 || Math.abs(dot(dir, sub(at, f.at))) > 1e-3) return false;
        const mesh = f.mesh!;
        return [0, 1, 2].every((k) => { let lo = Infinity, hi = -Infinity; for (let j = k; j < mesh.length; j += 3) { lo = Math.min(lo, mesh[j]!); hi = Math.max(hi, mesh[j]!); } return at[k]! >= lo - 1e-3 && at[k]! <= hi + 1e-3; });
      });
    });
    return on ? [st.id] : [];
  });
}
