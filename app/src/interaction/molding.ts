// The Traced trim tool (`dec_traced_trim`): a drag over the surface of a body makes one History step, a cross-section run along that path, raised on the body or cut into it.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import { packPath, rayHit, tracedPath, type PathPoint, type Profile, type V3 } from "../math/molding.ts";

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

/** The step a drag makes on the body under its start, as the last trim was set, else sized to the body. */
export function moldingCommand(s: Scene, a: Answer, rays: readonly Ray[]): { ok: true; command: Command } | { ok: false; why: string } {
  const miss = { ok: false, why: "Drag along the surface of a part" } as const;
  const first = rays.map((r) => struck(a, r)).find((h) => !!h);
  if (!first || !a.mesh) return miss;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const t of first.among) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const v = a.mesh.vertices[3 * a.mesh.triangles[t + j]! + k]!; lo[k] = Math.min(lo[k]!, v); hi[k] = Math.max(hi[k]!, v); }
  const size = Math.hypot(...[0, 1, 2].map((k) => hi[k]! - lo[k]!));
  const kept = [...s.steps].reverse().find((x) => x.type === "molding")?.params;
  const width = Number(kept?.width ?? round(size / 16));
  const hits = rays.flatMap((r) => { const h = rayHit(a.mesh!, first.among, r.o, r.d); return h ? [h] : []; });
  const path = tracedPath(hits, width);
  if (!path) return { ok: false, why: "Drag further for a trim" };
  const params = { body: a.bodies?.[first.body]?.id ?? "", path: packPath(path), profile: String(kept?.profile ?? "round"), mode: String(kept?.mode ?? "add"), width, depth: Number(kept?.depth ?? round(width * 0.35)), pitch: Number(kept?.pitch ?? width) };
  return { ok: true, command: { type: "addStep", step: { id: nextId(s, "s"), type: "molding", parts: [], params } } };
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
