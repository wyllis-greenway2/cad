// The exploded view (`dec_feature_assembly_aids`, `in_2704`): how far each body is drawn from where it is, for a look at how an assembly goes together. Pure: the scene and an amount in, a shift for each body
// out. Nothing of the model is changed by it: the shifts are only where the picture of each body is drawn (`frame.ts`), and the amount is a state of the view (`AppState.exploded`).
import { isBodyHidden } from "../operation/commands.ts";
import type { CompileOutcome } from "../compiler/compile.ts";
import { BODY_OBJECT } from "./engine.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";

/** The middle of a box. */
const middle = (b: { min: readonly number[]; max: readonly number[] }): Vec3 => [(b.min[0]! + b.max[0]!) / 2, (b.min[1]! + b.max[1]!) / 2, (b.min[2]! + b.max[2]!) / 2];

/** The bodies an exploded view moves apart: those that are shown and have a size. */
export const explodable = (scene: Scene): { ref: Ref; at: Vec3 }[] =>
  Object.values(scene.parts).flatMap((p) => (p.kind === "body" && p.bbox && !isBodyHidden(scene, p.ref) ? [{ ref: p.ref, at: middle(p.bbox) }] : []));

/** Why there is nothing to explode, or null: an exploded view is of two bodies or more that are shown. */
export const whyNoExplode = (scene: Scene): string | null => (explodable(scene).length >= 2 ? null : "an exploded view is of two bodies or more that are shown");

/** A body's surface, for `explodePlaces`: the kernel's mesh and the runs of its `triangles` (places in that array) that are this body's. */
export interface Surface { vertices: Float32Array; triangles: Uint32Array; runs: readonly [number, number][] }

const CELLS = 96; // how finely the model is looked through along an axis, on its longer side
const TOUCH = 0.1; // mm: material this far into the next body still counts as before it (a mesh of two curved faces that touch crosses itself by a little)

/** Looking along axis `k`: for each cell of a grid across the other two, the lowest and highest place of the body's surface there. */
function shadow(s: Surface, k: number, lo: Vec3, step: number, nu: number, nv: number): Map<number, [number, number]> {
  const u = (k + 1) % 3, v = (k + 2) % 3, out = new Map<number, [number, number]>();
  for (const [start, count] of s.runs) for (let t = start; t + 2 < start + count; t += 3) {
    const p = [0, 1, 2].map((q) => { const i = 3 * s.triangles[t + q]!; return [(s.vertices[i + u]! - lo[u]!) / step, (s.vertices[i + v]! - lo[v]!) / step, s.vertices[i + k]!] as const; });
    const [a, b, c] = p as [typeof p[number], typeof p[number], typeof p[number]];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue; // (seen edge on)
    for (let j = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)); j <= Math.min(nv - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5)); j++)
      for (let i = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)); i <= Math.min(nu - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5)); i++) {
        const x = i + 0.5, y = j + 0.5;
        const wa = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / area, wb = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / area, wc = 1 - wa - wb;
        if (wa < -1e-9 || wb < -1e-9 || wc < -1e-9) continue;
        const at = wa * a[2] + wb * b[2] + wc * c[2], cell = j * nu + i, had = out.get(cell);
        if (!had) out.set(cell, [at, at]);
        else { had[0] = Math.min(had[0], at); had[1] = Math.max(had[1], at); }
      }
  }
  return out;
}

/**
 * Where each body counts as standing when the assembly is drawn apart. A box's middle alone is not enough: a bracket with a long foot has its middle past the plates that stand beside its upright, so it moved
 * slower than they did and they passed through it. So, along each axis, the bodies are looked through: where one body's material lies wholly before another's (and hardly ever after it), it keeps counting as
 * before it, by at least as far as the two stand apart there. Bodies that reach round one another have no order and keep their box middles, as do bodies with no surface given.
 */
export function explodePlaces(scene: Scene, surfaceOf: (body: Ref) => Surface | null | undefined): Map<Ref, [number, number, number]> {
  const bodies = explodable(scene), places = new Map<Ref, [number, number, number]>(bodies.map((b) => [b.ref, [b.at[0], b.at[1], b.at[2]]]));
  const surfaces = bodies.map((b) => surfaceOf(b.ref));
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const b of bodies) {
    const p = scene.parts[b.ref];
    if (p?.kind !== "body" || !p.bbox) continue;
    for (const k of [0, 1, 2] as const) { lo[k] = Math.min(lo[k], p.bbox.min[k]!); hi[k] = Math.max(hi[k], p.bbox.max[k]!); }
  }
  for (const k of [0, 1, 2] as const) {
    const du = hi[(k + 1) % 3 as 0] - lo[(k + 1) % 3 as 0], dv = hi[(k + 2) % 3 as 0] - lo[(k + 2) % 3 as 0], step = Math.max(du, dv) / CELLS;
    if (!(step > 0)) continue;
    const nu = Math.ceil(du / step), nv = Math.ceil(dv / step);
    const seen = surfaces.map((s) => (s ? shadow(s, k, lo, step, nu, nv) : null));
    const orders: { first: number; then: number; gap: number; votes: number }[] = [];
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = seen[i], b = seen[j];
      if (!a || !b) continue;
      const before: number[] = [], after: number[] = [];
      let shared = 0;
      for (const [cell, x] of a) {
        const y = b.get(cell);
        if (!y) continue;
        shared++;
        const apart = (y[0] + y[1]) / 2 - (x[0] + x[1]) / 2;
        if (x[1] <= y[0] + TOUCH) before.push(apart);
        else if (y[1] <= x[0] + TOUCH) after.push(-apart);
      }
      const clean = before.length + after.length;
      if (!clean || clean * 2 < shared || Math.min(before.length, after.length) > clean * 0.1) continue;
      const fwd = before.length > after.length, gaps = (fwd ? before : after).sort((m, n) => m - n);
      orders.push({ first: fwd ? i : j, then: fwd ? j : i, gap: Math.max(0, gaps[gaps.length >> 1]!), votes: gaps.length });
    }
    // the surest first; one that would make a ring of "before"s is left out
    const next = bodies.map(() => [] as number[]), kept: typeof orders = [];
    const reaches = (from: number, to: number, been = new Set<number>()): boolean => from === to || (!been.has(from) && (been.add(from), next[from]!.some((n) => reaches(n, to, been))));
    for (const o of orders.sort((m, n) => n.votes - m.votes)) if (!reaches(o.then, o.first)) { next[o.first]!.push(o.then); kept.push(o); }
    // each order that does not hold is made to, the two bodies giving way equally; then the little that is left is taken up
    const at = bodies.map((b) => b.at[k]);
    for (let round = 0; round < 100; round++) for (const o of kept) {
      const short = o.gap - (at[o.then]! - at[o.first]!);
      if (short > 0) { at[o.first]! -= short / 2; at[o.then]! += short / 2; }
    }
    for (let round = 0; round < bodies.length; round++) for (const o of kept) at[o.then] = Math.max(at[o.then]!, at[o.first]! + o.gap);
    bodies.forEach((b, i) => { places.get(b.ref)![k] = at[i]!; });
  }
  return places;
}

/**
 * How far each body is drawn from its place at `amount`: straight away from the middle of the assembly (the middle of the box round every body shown), by `amount` times how far from that middle the body counts
 * as standing (`places`, from `explodePlaces`; its box's middle where none is given) and by what the person has dragged it (`moves`, for each unit of the amount). At 0 nothing moves. A body that stands at the assembly's middle stays where it is. Only the bodies that move are listed.
 */
export function explodeShifts(scene: Scene, amount: number, places?: ReadonlyMap<Ref, Vec3>, moves?: Moves): { body: Ref; shift: Vec3 }[] {
  const bodies = explodable(scene);
  if (bodies.length < 2 || !(amount > 0) || !Number.isFinite(amount)) return [];
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "body" || !p.bbox || isBodyHidden(scene, p.ref)) continue;
    for (const k of [0, 1, 2] as const) { lo[k] = Math.min(lo[k], p.bbox.min[k]!); hi[k] = Math.max(hi[k], p.bbox.max[k]!); }
  }
  const c = middle({ min: lo, max: hi });
  return bodies.flatMap((b) => {
    const at = places?.get(b.ref) ?? b.at;
    const by = moves?.[b.ref] ?? [0, 0, 0];
    const shift: Vec3 = [(at[0] - c[0] + by[0]) * amount, (at[1] - c[1] + by[1]) * amount, (at[2] - c[2] + by[2]) * amount];
    return Math.hypot(shift[0], shift[1], shift[2]) > 1e-9 ? [{ body: b.ref, shift }] : [];
  });
}

// ---- the bodies as they are drawn apart, and what the pointer is over ----

/** The part of the mesh that is one body of several: its triangles, from the faces the kernel says are its, and its box (`in_273`); null for the only body, and for one the kernel has no faces of. */
export interface BodySplit { tris: [number, number][]; box: { min: Vec3; max: Vec3 } }
export function splitOfBody(scene: Scene, outcome: CompileOutcome, ref: Ref): BodySplit | null {
  const body = scene.parts[ref];
  const k = outcome.kernel;
  if (body?.kind !== "body" || body.ref === BODY_OBJECT || !body.id || !body.bbox || !k?.bodies || k.bodies.length < 2) return null;
  const index = k.bodies.findIndex((b) => b.id === body.id);
  if (index < 0) return null;
  const tris: [number, number][] = [];
  for (const f of k.faces ?? []) {
    if (f.body !== index) continue;
    const ranges = (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }];
    for (const r of ranges) tris.push([r.start, r.count]);
  }
  return tris.length ? { tris, box: { min: body.bbox.min, max: body.bbox.max } } : null;
}

/** Kept while the kernel's answer stands and the same bodies are shown: splitting the mesh and looking through it is not work for every frame. */
const memo = new WeakMap<CompileOutcome, { of: string; splits: Map<Ref, BodySplit>; places: ReturnType<typeof explodePlaces> }>();
function looked(scene: Scene, outcome: CompileOutcome) {
  const refs = explodable(scene).map((b) => b.ref), of = refs.join(" ");
  let known = memo.get(outcome);
  if (known?.of !== of) {
    const splits = new Map<Ref, BodySplit>(), mesh = outcome.kernel?.mesh;
    for (const ref of refs) { const split = splitOfBody(scene, outcome, ref); if (split) splits.set(ref, split); }
    known = { of, splits, places: explodePlaces(scene, (body) => { const split = splits.get(body); return split && mesh ? { vertices: mesh.vertices, triangles: mesh.triangles, runs: split.tris } : null; }) };
    memo.set(outcome, known);
  }
  return known;
}

/** Each shown body as it is drawn: its triangles and how far from its place (nothing for one that stays). */
export function drawnApart(scene: Scene, outcome: CompileOutcome, amount: number, moves?: Moves): { body: Ref; split: BodySplit; shift: Vec3 }[] {
  const { splits, places } = looked(scene, outcome);
  const shifts = new Map(explodeShifts(scene, amount, places, moves).map((s) => [s.body, s.shift]));
  return [...splits].map(([body, split]) => ({ body, split, shift: shifts.get(body) ?? [0, 0, 0] }));
}

/** The body under the pointer's ray in the picture as it is drawn apart, and the point of it that is hit (in the picture's place), or null. */
export function bodyUnder(scene: Scene, outcome: CompileOutcome, amount: number, moves: Moves | undefined, ray: { o: Vec3; d: Vec3 }): { body: Ref; at: Vec3 } | null {
  const mesh = outcome.kernel?.mesh;
  if (!mesh) return null;
  const V = mesh.vertices, [dx, dy, dz] = ray.d;
  let best: Ref | null = null, near = Infinity;
  for (const { body, split, shift } of drawnApart(scene, outcome, amount, moves)) {
    const ox = ray.o[0] - shift[0], oy = ray.o[1] - shift[1], oz = ray.o[2] - shift[2]; // (the ray moved back, rather than the body moved out)
    for (const [start, count] of split.tris) for (let t = start; t + 2 < start + count; t += 3) {
      const a = 3 * mesh.triangles[t]!, b = 3 * mesh.triangles[t + 1]!, c = 3 * mesh.triangles[t + 2]!;
      const ux = V[b]! - V[a]!, uy = V[b + 1]! - V[a + 1]!, uz = V[b + 2]! - V[a + 2]!;
      const vx = V[c]! - V[a]!, vy = V[c + 1]! - V[a + 1]!, vz = V[c + 2]! - V[a + 2]!;
      const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx;
      const det = ux * px + uy * py + uz * pz;
      if (Math.abs(det) < 1e-12) continue;
      const tx = ox - V[a]!, ty = oy - V[a + 1]!, tz = oz - V[a + 2]!;
      const u = (tx * px + ty * py + tz * pz) / det;
      if (u < 0 || u > 1) continue;
      const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux;
      const v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const at = (vx * qx + vy * qy + vz * qz) / det;
      if (at > 0 && at < near) { near = at; best = body; }
    }
  }
  return best ? { body: best, at: [ray.o[0] + dx * near, ray.o[1] + dy * near, ray.o[2] + dz * near] } : null;
}

// ---- the saved views (`in_3105`) ----

/** How far the person has dragged each body, in mm for each unit of the slider's amount: so the slider still closes the view up. */
export type Moves = Readonly<Record<string, Vec3>>;
export interface ExplodeView { name: string; amount: number; moves: Moves }
/** The exploded views of a project and which one is up. What is done in the view that is up is kept in it. */
export interface ExplodeBook { views: readonly ExplodeView[]; at: number }
const NO_MOVES: Moves = {};
/** What has been dragged in the view that is up. */
export const explodeMoves = (book: ExplodeBook | null): Moves => book?.views[book.at]?.moves ?? NO_MOVES;

export const viewName = (views: readonly ExplodeView[]): string => { let n = 1; while (views.some((v) => v.name === `View ${n}`)) n++; return `View ${n}`; };
export const firstBook = (amount: number): ExplodeBook => ({ views: [{ name: "View 1", amount, moves: {} }], at: 0 });
/** The book with the view that is up changed. */
export const withView = (book: ExplodeBook, change: Partial<ExplodeView>): ExplodeBook => ({ ...book, views: book.views.map((v, i) => (i === book.at ? { ...v, ...change } : v)) });

/** The views written in a project's text (`explodes`), or null: what is not as it should be is left out. */
export function savedExplodes(text: string, max: number): ExplodeBook | null {
  try {
    const b = (JSON.parse(text) as { explodes?: { views?: unknown; at?: unknown } }).explodes;
    if (!b || !Array.isArray(b.views)) return null;
    const point = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number" && Number.isFinite(n));
    const views = (b.views as Partial<ExplodeView>[]).flatMap((v) => (v && typeof v.name === "string" && typeof v.amount === "number" && Number.isFinite(v.amount) && v.moves && typeof v.moves === "object"
      ? [{ name: v.name, amount: Math.min(max, Math.max(0, v.amount)), moves: Object.fromEntries(Object.entries(v.moves).filter(([, m]) => point(m))) }] : []));
    return views.length ? { views, at: Math.min(views.length - 1, Math.max(0, Math.trunc(Number(b.at)) || 0)) } : null;
  } catch { return null; }
}
