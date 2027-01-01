// The icon of a scan's part (`dec_scan_reopen`): selected or pointed at, its body offers to open the scan it was made from. Pure.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { partIndex } from "../operation/partindex.ts";
import { bodiesOfSelection } from "./objects.ts";
import { stepOfBody } from "./panels.ts";

/** The sketch a scan made that `ref` is of (a corner, a line, a circle or the face they close), and the top middle of that sketch. */
function sketchChipOf(sc: Scene, ref: Ref): { step: string; at: Vec3 } | null {
  const part = sc.parts[ref], own = part?.kind === "face" ? sc.parts[part.disk ?? part.loop[0]!] : part;
  const sketch = own && "sketch" in own ? own.sketch : undefined;
  if (!sketch || !sc.sketchScans?.[sketch]) return null;
  const corners = Object.values(sc.parts).flatMap((p) => (p.kind === "corner" && p.sketch === sketch ? [p.at] : []));
  if (!corners.length) return null;
  const mid = (i: number): number => (Math.min(...corners.map((c) => c[i]!)) + Math.max(...corners.map((c) => c[i]!))) / 2;
  const top = Math.max(...corners.map((c) => c[2]));
  return { step: `sketch:${sketch}`, at: [mid(0), mid(1), top] };
}

/** The step of the scan behind the first of `refs` that is on a scanned body, and the top of that body; null when none is. */
export function scanChipOf(sc: Scene, refs: readonly Ref[]): { step: string; at: Vec3 } | null {
  for (const ref of refs) { const got = sketchChipOf(sc, ref); if (got) return got; }
  if (!refs.length || !sc.steps.some((st) => typeof st.params.scan === "string")) return null;
  const bodies = bodiesOfSelection(sc, refs);
  for (const b of partIndex(sc).bodies) {
    if (!bodies.has(b.ref) || !b.bbox) continue;
    const id = stepOfBody(String(b.id ?? "")), step = sc.steps.find((st) => st.id === id);
    if (typeof step?.params.scan !== "string") continue;
    const { min, max } = b.bbox;
    return { step: step.id, at: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, max[2]] };
  }
  return null;
}
