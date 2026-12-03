// The levels a body can be drawn at, and what each costs (`dec_render_ladder`): the proxy (a box of its bounds), the simplified surface (no outline), the lines (its real edges with no surface, as plain lines) and the whole (its surface and its outline of fat lines). Pure: the numbers are given.
export type Form = "proxy" | "coarse" | "lines" | "full";

/** the name a body of an answer is drawn and governed by: the step's id and the body's own name ("" when there is one) */
export const bodyKey = (stepId: string, owner: string | null): string => `${stepId}/${owner ?? ""}`;

export interface Part {
  tris: number;
  /** segments of its outline */ segs: number;
}
export interface Costs {
  proxyTriangles: number;
  coarseShare: number;
  minTriangles: number;
  /** what a fat line's segment costs, in triangles */ segmentCost: number;
  /** what a plain line's segment costs */ lineCost: number;
}
export interface Level {
  form: Form;
  cost: number;
}

/** The levels a body is governed through, the cheapest first: a proxy (unless the body is hardly dearer than a box), the simplified surface (only for a body big enough to have one), the whole. */
export function levelsOf(p: Part, c: Costs): Level[] {
  const full = p.tris + c.segmentCost * p.segs,
    out: Level[] = [];
  if (full > c.proxyTriangles * 4) out.push({ form: "proxy", cost: c.proxyTriangles });
  if (p.tris >= c.minTriangles) out.push({ form: "coarse", cost: Math.ceil(p.tris * c.coarseShare) });
  out.push({ form: "full", cost: full });
  return out;
}

/** What an operation needs of a body (`need: lines`): its edges, whole or nothing less; a proxy and a simplified surface are not enough to see how two gears mesh. The levels are the lines, then the whole. */
export function levelsNeeding(p: Part, c: Costs): Level[] {
  const full = p.tris + c.segmentCost * p.segs;
  return [{ form: "lines", cost: p.segs * c.lineCost }, { form: "full", cost: Math.max(full, p.segs * c.lineCost + 1) }];
}
