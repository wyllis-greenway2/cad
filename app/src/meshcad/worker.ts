// Make CAD's thread (`thread.ts` is the other end): it keeps the mesh and asks the engine as often as asked.
import { readied, solve, type Result } from "./job.ts";
import type { Knobs, Mesh } from "./compiler/types.ts";

let kept: { mesh: Mesh; reduced: boolean } | null = null;
const scope = self as unknown as { onmessage: ((e: MessageEvent<{ mesh?: Mesh; knobs?: Knobs }>) => void) | null; postMessage(reply: unknown, transfer?: Transferable[]): void };

scope.onmessage = ({ data: { mesh, knobs } }) => {
  try {
    if (mesh) kept = readied(mesh);
    if (!kept || !knobs) return;
    const out = solve(kept.mesh, kept.reduced, knobs);
    if ("error" in out) return scope.postMessage(out);
    scope.postMessage(out satisfies Result, out.previews.flatMap((p) => (p ? [p.positions.buffer, p.triangles.buffer] : [])));
  } catch (e) { scope.postMessage({ error: "failed", detail: String(e) }); }
};
