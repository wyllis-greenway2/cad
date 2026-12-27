// The Traced trim tool (`dec_traced_trim`): a drag over the surface of a body makes one History step, a cross-section run along that path, raised on the body or cut into it.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import { packPath, rayHit, tracedPath, type Path, type PathPoint, type Profile, type V3 } from "../math/molding.ts";
import type { Vec3 } from "../math/vec.ts";
import { normalAt, snapped, surfaceHit, surfacePath, type Look, type Mesh, type Spot } from "./cutmesh.ts";

export const MOLDING_ID = "tool:molding";
export interface Ray { o: V3; d: V3 }

/** What is read of the model as the kernel answered it. */
interface Answer {
  mesh?: { vertices: ArrayLike<number>; triangles: ArrayLike<number> } | null;
  faces?: readonly { start: number; count: number; body?: number | string; ranges?: unknown }[] | null;
  bodies?: readonly { id: string }[] | null;
}

/** The first corner's place of each triangle, body by body. */
function trianglesByBody(a: Answer): number[][] {
  const out = (a.bodies?.length ? a.bodies : [null]).map((): number[] => []);
  for (const f of a.faces ?? []) {
    const list = out[out.length > 1 ? Number(f.body ?? 0) : 0]!;
    for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = g.start; i < g.start + g.count; i += 3) list.push(i);
  }
  return out;
}

/** The body a ray meets first, and where. */
function struck(a: Answer, ray: Ray): { body: number; among: number[]; at: PathPoint } | null {
  if (!a.mesh) return null;
  let best: { body: number; among: number[]; at: PathPoint } | null = null, near = Infinity;
  for (const [body, among] of trianglesByBody(a).entries()) {
    const at = rayHit(a.mesh, among, ray.o, ray.d);
    const far = at ? Math.hypot(...at.at.map((v, k) => v - ray.o[k]!)) : Infinity;
    if (at && far < near) { near = far; best = { body, among, at }; }
  }
  return best;
}

export const onPart = (a: Answer | null | undefined, ray: Ray): boolean => !!a && !!struck(a, ray);

/** The newest step, when it is a trim. */
const lastTrim = (s: Scene): Scene["steps"][number] | null => { const last = s.steps[s.steps.length - 1]; return last?.type === "molding" ? last : null; };

const round = (v: number): number => { const k = 10 ** Math.floor(Math.log10(v)); return Number((Math.round((v / k) * 2) * (k / 2)).toPrecision(3)); };

/** The step for a path on a body, as the last trim was set, else sized to the body. */
function trimStep(s: Scene, a: Answer, body: number, make: (width: number) => Path | null): { ok: true; command: Command } | { ok: false; why: string } {
  const among = trianglesByBody(a)[body], mesh = a.mesh;
  if (!among?.length || !mesh) return { ok: false, why: "Drag along the surface of a part" };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const t of among) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const v = mesh.vertices[3 * mesh.triangles[t + j]! + k]!; lo[k] = Math.min(lo[k]!, v); hi[k] = Math.max(hi[k]!, v); }
  const size = Math.hypot(...[0, 1, 2].map((k) => hi[k]! - lo[k]!));
  const kept = [...s.steps].reverse().find((x) => x.type === "molding")?.params;
  const width = Number(kept?.width ?? round(size / 16));
  const path = make(width);
  if (!path) return { ok: false, why: "Drag further for a trim" };
  const params = { body: a.bodies?.[body]?.id ?? "", path: packPath(path), profile: String(kept?.profile ?? "round"), mode: String(kept?.mode ?? "add"), width, depth: Number(kept?.depth ?? round(width * 0.35)), pitch: Number(kept?.pitch ?? width) };
  return { ok: true, command: { type: "addStep", step: { id: nextId(s, "s"), type: "molding", parts: [], params } } };
}

/** The step a drag makes on the body under its start. */
export function moldingCommand(s: Scene, a: Answer, rays: readonly Ray[]): { ok: true; command: Command } | { ok: false; why: string } {
  const first = rays.map((r) => struck(a, r)).find((h) => !!h);
  if (!first || !a.mesh) return { ok: false, why: "Drag along the surface of a part" };
  const hits = rays.flatMap((r) => { const h = rayHit(a.mesh!, first.among, r.o, r.d); return h ? [h] : []; });
  return trimStep(s, a, first.body, (width) => tracedPath(hits, width));
}

// ---- Point to point: the Part cutter's way of drawing on a surface (`cutmesh.ts`), its snaps and its straightest way between two points ----

/** A trim being drawn point by point: the body it is on, the points put down, and the way over the surface between each and the next. */
export interface Pen { body: number; spots: Spot[]; ways: Vec3[][] }
const v3 = (p: Vec3): V3 => [p[0], p[1], p[2]];

/** How near the pointer is to a point of the run to take it, in pixels. */
const SNAP = 10;
const near = (look: Look, p: Vec3, x: number, y: number): boolean => { const [px, py] = look.project(p); return Math.hypot(px - x, py - y) < SNAP; };

/** The point the pointer is on: the first or last of the run when on it, else on the surface, taken to a sharp edge or level or in line with an earlier point. Null off the part. */
export function penSpot(mesh: Mesh, look: Look, pen: Pen | null, x: number, y: number): { spot: Spot; at: "first" | "last" | "new" } | null {
  const spots = pen?.spots ?? [];
  if (spots.length > 1 && near(look, spots[spots.length - 1]!.at, x, y)) return { spot: spots[spots.length - 1]!, at: "last" };
  if (spots.length > 2 && near(look, spots[0]!.at, x, y)) return { spot: spots[0]!, at: "first" };
  const ray = look.ray(x, y), hit = surfaceHit(mesh, ray.o, ray.d);
  if (!hit) return null;
  return { spot: snapped(mesh, look, hit, x, y, spots[spots.length - 1]?.at ?? null, spots.map((p) => p.at), SNAP), at: "new" };
}

/** The body a new run starts on. */
export const penBody = (a: Answer, ray: Ray): number | null => struck(a, ray)?.body ?? null;

export const penWay = (mesh: Mesh, from: Spot, to: Spot): Vec3[] | null => surfacePath(mesh, from, to);

/** The step for a run drawn point by point; `closed`: its end comes back to its start. */
export function penCommand(s: Scene, a: Answer & { mesh?: Mesh | null }, pen: Pen, closed: boolean): { ok: true; command: Command } | { ok: false; why: string } {
  const mesh = a.mesh;
  if (!mesh || !pen.ways.length) return { ok: false, why: "Drag further for a trim" };
  const points: PathPoint[] = [];
  pen.ways.forEach((way, i) => {
    for (let k = 0; k + 1 < way.length; k++) {
      // (each straight piece takes the way out of the surface under its middle, so it stands the same all along and turns at the edge)
      const p = v3(way[k]!), q = v3(way[k + 1]!), long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      if (long < 1e-3) continue;
      const along = (t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
      const n = v3(normalAt(mesh, along(0.5)) ?? pen.spots[i]!.n), in_ = Math.min(0.01, long / 4) / long;
      points.push({ at: k === 0 ? p : along(in_), n, ...(k === 0 ? { corner: true } : {}) });
      points.push({ at: !closed && i === pen.ways.length - 1 && k + 2 === way.length ? q : along(1 - in_), n });
    }
  });
  return trimStep(s, a, pen.body, () => (points.length > 1 ? { points, closed } : null));
}

/** What can still be chosen about the newest trim. */
export function moldingChoice(s: Scene): { profile: Profile; raised: boolean } | null {
  const last = lastTrim(s);
  return last ? { profile: String(last.params.profile) as Profile, raised: last.params.mode !== "cut" } : null;
}

const NEXT: Record<Profile, Profile> = { round: "bead", bead: "ogee", ogee: "dentil", dentil: "rope", rope: "round" };

/** The newest trim with the next section, or turned from raised to cut and back. */
export function moldingChange(s: Scene, what: "profile" | "mode"): Command | null {
  const last = lastTrim(s);
  if (!last) return null;
  return { type: "setStepParams", id: last.id, params: what === "mode" ? { mode: last.params.mode === "cut" ? "add" : "cut" } : { profile: NEXT[String(last.params.profile) as Profile] ?? "round" } };
}
