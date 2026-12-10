// The region of a pull, asked of the kernel once (`dec_tool_region`): the piece of material the face pull adds at a far reach, which the view clips at the dragged value. The kernel answers on its own thread, so the answer is looked up
// by a key and comes later: `regionFor` gives what there is now (pending, failed, or the mesh) and makes the page draw again when the answer arrives.
import type { KernelGraph } from "./engine.ts";

export interface RegionMesh { vertices: Float32Array; triangles: Uint32Array }
export type RegionState = { status: "pending" } | { status: "failed"; at: number; early?: true } | { status: "ready"; mesh: RegionMesh };
type Ask = (graph: KernelGraph) => Promise<{ ok: true; vertices: Float32Array; triangles: Uint32Array } | { ok: false; error: string }>;

let ask: Ask | null = null;
let changed: () => void = () => {};
const memo = new Map<string, RegionState>();
const RETRY_MS = 2000; // (a request that failed or was stopped is not asked again for this long: Cancel must not be undone by the next frame)
const KEPT = 12;

/** The page says how the kernel is asked and how to draw again (the kernel in use can change: it is read when asked). */
export function useRegions(a: Ask | null, c: () => void): void { ask = a; changed = c; memo.clear(); }

/** The region for `key`: asked for (with the graph `make` gives, only when it is asked) the first time; null when there is no way to ask. With `again` false one that failed is not asked a second time (the ask made when an arrow is only shown, which is there for as long as the face is selected). */
export function regionFor(key: string, make: () => KernelGraph | null, now = Date.now(), again = true): RegionState | null {
  const hit = memo.get(key);
  if (hit && !(again && hit.status === "failed" && (hit.early || now - hit.at > RETRY_MS))) return hit; // (one that had no graph when the arrow was only shown is asked again at once by the drag)
  if (!ask) return null;
  let graph: KernelGraph | null = null;
  try { graph = make(); } catch { graph = null; }
  if (!graph) { const f: RegionState = { status: "failed", at: now, ...(again ? {} : { early: true as const }) }; memo.set(key, f); return f; }
  console.info("[tool region] asked");
  const pending: RegionState = { status: "pending" };
  memo.delete(key);
  memo.set(key, pending);
  while (memo.size > KEPT) memo.delete(memo.keys().next().value as string);
  const done = (s: RegionState) => {
    if (memo.get(key) !== pending) return;
    memo.set(key, s);
    // (said once in the console: what the kernel's region is, so a preview that is not the region can be told from one that is, `dec_tool_region`)
    if (s.status === "ready") {
      const v = s.mesh.vertices, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i + 2 < v.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, v[i + a]!); hi[a] = Math.max(hi[a]!, v[i + a]!); }
      console.info("[tool region] ready:", s.mesh.triangles.length / 3, "triangles, from", lo.map((x) => Math.round(x * 100) / 100).join(","), "to", hi.map((x) => Math.round(x * 100) / 100).join(","));
    } else console.info("[tool region] failed:", why);
    changed();
  };
  let why = "no answer";
  ask(graph).then((r) => { if (!r.ok) why = r.error; else if (r.triangles.length < 12) why = "an empty region"; done(r.ok && r.triangles.length >= 12 && r.vertices.length >= 12 ? { status: "ready", mesh: { vertices: r.vertices, triangles: r.triangles } } : { status: "failed", at: Date.now() }); }, (e) => { why = String(e); done({ status: "failed", at: Date.now() }); });
  return pending;
}
