// The region of a pull, asked of the kernel once (`dec_tool_region`): the piece of material the face pull adds at a far reach, which the view clips at the dragged value. The kernel answers on its own thread, so the answer is looked up
// by a key and comes later: `regionFor` gives what there is now (pending, failed, or the mesh) and makes the page draw again when the answer arrives.
import type { KernelGraph } from "./engine.ts";

export interface RegionMesh { vertices: Float32Array; triangles: Uint32Array }
export type RegionState = { status: "pending" } | { status: "failed"; at: number } | { status: "ready"; mesh: RegionMesh };
type Ask = (graph: KernelGraph) => Promise<{ ok: true; vertices: Float32Array; triangles: Uint32Array } | { ok: false; error: string }>;

let ask: Ask | null = null;
let changed: () => void = () => {};
const memo = new Map<string, RegionState>();
const RETRY_MS = 2000; // (a request that failed or was stopped is not asked again for this long: Cancel must not be undone by the next frame)
const KEPT = 12;

/** The page says how the kernel is asked and how to draw again (the kernel in use can change: it is read when asked). */
export function useRegions(a: Ask | null, c: () => void): void { ask = a; changed = c; memo.clear(); }

const ids = new WeakMap<object, number>();
let counter = 0;
/** A number for an object that stays the same while the object does (a key for a scene). */
export const identityOf = (o: object): number => { let i = ids.get(o); if (i === undefined) { i = ++counter; ids.set(o, i); } return i; };

/** The region for `key`: asked for (with the graph `make` gives, only when it is asked) the first time; null when there is no way to ask. */
export function regionFor(key: string, make: () => KernelGraph | null, now = Date.now()): RegionState | null {
  const hit = memo.get(key);
  if (hit && !(hit.status === "failed" && now - hit.at > RETRY_MS)) return hit;
  if (!ask) return null;
  let graph: KernelGraph | null = null;
  try { graph = make(); } catch { graph = null; }
  if (!graph) { const f: RegionState = { status: "failed", at: now }; memo.set(key, f); return f; }
  const pending: RegionState = { status: "pending" };
  memo.delete(key);
  memo.set(key, pending);
  while (memo.size > KEPT) memo.delete(memo.keys().next().value as string);
  const done = (s: RegionState) => { if (memo.get(key) === pending) { memo.set(key, s); changed(); } };
  ask(graph).then((r) => done(r.ok && r.triangles.length >= 12 && r.vertices.length >= 12 ? { status: "ready", mesh: { vertices: r.vertices, triangles: r.triangles } } : { status: "failed", at: Date.now() }), () => done({ status: "failed", at: Date.now() }));
  return pending;
}
