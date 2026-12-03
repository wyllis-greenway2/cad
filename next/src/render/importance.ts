// How much a body matters now (`dec_render_ladder`): how big it looks on the screen, more if it is near the middle of the view; nothing if it is outside the view or behind the eye. Selection and the open operation will come into it (a later step); today the camera alone.
import type { V3 } from "../geometry/vec.ts";

/** where a point is on the screen (pixels from the top left) and how far in front of the eye (negative: behind); the camera's own `project` */
export type Projector = (p: V3) => { x: number; y: number; depth: number };

export interface Bounds {
  lo: V3;
  hi: V3;
}

export function importanceOf(b: Bounds, project: Projector, w: number, h: number): number {
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity,
    front = false;
  for (const x of [b.lo[0], b.hi[0]])
    for (const y of [b.lo[1], b.hi[1]])
      for (const z of [b.lo[2], b.hi[2]]) {
        const q = project([x, y, z]);
        if (q.depth > 0) front = true;
        x0 = Math.min(x0, q.x);
        x1 = Math.max(x1, q.x);
        y0 = Math.min(y0, q.y);
        y1 = Math.max(y1, q.y);
      }
  if (!front || x1 < 0 || x0 > w || y1 < 0 || y0 > h) return 0;
  const cx = (x0 + x1) / 2 - w / 2,
    cy = (y0 + y1) / 2 - h / 2;
  const away = Math.hypot(cx, cy) / (Math.hypot(w, h) / 2); // 0 in the middle, about 1 at a corner
  const seen = Math.hypot(Math.min(x1, w) - Math.max(x0, 0), Math.min(y1, h) - Math.max(y0, 0)); // (the part of its box that is on the screen)
  return seen * (1 - 0.5 * Math.min(1, away));
}

/** What a body is worth now: what an operation needs of it, then what is selected, then how it looks on the screen (the ranks are so far apart that no size on the screen can pass them). */
export const rankOf = (seen: number, flags: { selected?: boolean; need?: boolean }, ranks: { selectedRank: number; needRank: number }): number =>
  seen + (flags.selected ? ranks.selectedRank : 0) + (flags.need ? ranks.needRank : 0);
