// The icon of a scan's part (`dec_scan_reopen`): selected or pointed at, its body offers to open the scan it was made from. Pure.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { partIndex } from "../operation/partindex.ts";
import { bodiesOfSelection } from "./objects.ts";
import { stepOfBody } from "./panels.ts";

/** The step of the scan behind the first of `refs` that is on a scanned body, and the top of that body; null when none is. */
export function scanChipOf(sc: Scene, refs: readonly Ref[]): { step: string; at: Vec3 } | null {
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
