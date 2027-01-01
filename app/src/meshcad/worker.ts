// Make CAD's thread (`thread.ts` is the other end): it keeps the mesh and asks the engine as often as asked.
import { readied, solve } from "./job.ts";
import type { Mesh } from "./compiler/types.ts";
import type { Ask, Reply } from "./thread.ts";

let kept: { mesh: Mesh; reduced: boolean } | null = null;
const scope = self as unknown as { onmessage: ((e: MessageEvent<Ask>) => void) | null; postMessage(reply: Reply, transfer?: Transferable[]): void };

scope.onmessage = ({ data: { mesh, reduced, knobs, hint, n } }) => {
  try {
    if (mesh) {
      kept = reduced ? { mesh, reduced: true } : readied(mesh);
      // (the page is told the mesh is ready, and what came of it when it was brought down here, so that a thread begun after this one is ended has it at once; a copy, this one is worked on)
      scope.postMessage(!reduced && kept.reduced ? { ready: true, kept: { vertices: Float32Array.from(kept.mesh.vertices), triangles: Uint32Array.from(kept.mesh.triangles) } } : { ready: true });
    }
    if (!kept || !knobs) return;
    const out = solve(kept.mesh, kept.reduced, knobs, hint);
    if ("error" in out) return scope.postMessage({ n, out });
    scope.postMessage({ n, out }, out.previews.flatMap((p) => (p ? [p.positions.buffer as ArrayBuffer, p.triangles.buffer as ArrayBuffer] : [])));
  } catch (e) { scope.postMessage({ n, out: { error: "failed", detail: String(e) } }); }
};
