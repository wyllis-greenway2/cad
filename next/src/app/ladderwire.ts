// The render ladder as the page uses it (`dec_render_ladder`, Phase A step 2): which bodies are drawn at a lower level this picture. The governor decides (render/governor.ts); this watches the pointer for the working of the view, reads the bodies' costs and importance, and keeps the answer until something it depends on changes, so a picture with nothing changed costs a comparison. Today the only lower level is a simplified surface with no outline; a small body has none.
import { project, type Cam } from "../view/camera.ts";
import { settings } from "../settings.ts";
import { createActivity } from "../render/activity.ts";
import { budgetFor, govern, type Candidate } from "../render/governor.ts";
import { importanceOf, type Bounds } from "../render/importance.ts";
import type { BodyMesh } from "./studio.ts";

export interface LadderParts {
  /** the canvas the view is worked on */ canvas: HTMLElement;
  meshes: () => readonly BodyMesh[];
  view: () => { c: Cam; w: number; h: number };
}

const boundsCache = new WeakMap<BodyMesh, Bounds>();
function boundsOf(m: BodyMesh): Bounds {
  let b = boundsCache.get(m);
  if (b) return b;
  const lo: [number, number, number] = [Infinity, Infinity, Infinity],
    hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const v = m.positions[i + k]!;
      if (v < lo[k]!) lo[k] = v;
      if (v > hi[k]!) hi[k] = v;
    }
  b = { lo, hi };
  boundsCache.set(m, b);
  return b;
}

/** what a body costs at each level it has: the lower (a simplified surface, no outline) when it is big enough to have one, then the whole */
export function costsOf(m: BodyMesh): number[] {
  const s = settings.ladder,
    tris = m.indices.length / 3,
    full = tris + s.segmentCost * (m.edges.length / 6);
  return tris < s.minTriangles ? [full] : [Math.ceil(tris * s.coarseShare), full];
}

export function createLadder(p: LadderParts) {
  const activity = createActivity(settings.ladder.settleMs);
  p.canvas.addEventListener("pointerdown", () => activity.press(performance.now()));
  window.addEventListener("pointerup", () => activity.release(performance.now()));
  window.addEventListener("pointercancel", () => activity.release(performance.now()));
  p.canvas.addEventListener("wheel", () => activity.wheel(performance.now()), { passive: true });
  let kept = "";
  let keptMeshes: readonly BodyMesh[] | null = null;
  let coarse: ReadonlySet<string> = new Set();
  let table: Record<string, number> = {};
  return {
    /** the ids of the bodies to draw at their lower level now */
    coarse(now: number): ReadonlySet<string> {
      const meshes = p.meshes(),
        working = activity.active(now),
        { c, w, h } = p.view(),
        key = `${working}|${settings.ladder.budget}|${settings.ladder.workingShare}|${w}x${h}|${c.eye}|${c.yaw}|${c.pitch}|${c.ortho}|${c.lens}`;
      if (meshes === keptMeshes && key === kept) return coarse;
      keptMeshes = meshes;
      kept = key;
      const s = settings.ladder,
        budget = budgetFor(s.budget, working, s.workingShare),
        costs = meshes.map(costsOf);
      if (costs.reduce((t, x) => t + x[x.length - 1]!, 0) <= budget) {
        coarse = new Set(); // (all of it fits: nothing is looked at)
        table = {};
        return coarse;
      }
      const cands: Candidate[] = meshes.map((m, i) => ({
        id: m.id,
        importance: importanceOf(boundsOf(m), (q) => project(c, q, w, h), w, h),
        costs: costs[i]!,
      }));
      const t = govern(cands, budget);
      coarse = new Set(cands.filter((x) => t.get(x.id) === 0 && x.costs.length > 1).map((x) => x.id));
      table = Object.fromEntries(t);
      return coarse;
    },
    /** what the dev checks read */
    debug: () => ({ working: activity.active(performance.now()), coarse: [...coarse], table }),
  };
}
