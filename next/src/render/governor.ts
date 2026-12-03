// The governor (`dec_render_ladder`): which level of each body is drawn, as a pure function of what each level costs and how much each body matters. Every body starts at its cheapest level and the most important are upgraded first until the budget is spent, so the total never passes it and no body is left out (its cheapest level is always kept). Nothing here knows of three.js, the clock or the page.
export interface Candidate {
  id: string;
  /** how much it matters now (larger first); 0 or less: not in view, so it stays at its cheapest */
  importance: number;
  /** what each level costs, the cheapest first, rising */
  costs: readonly number[];
}

/** the level to draw for each body (an index into its costs) */
export type Table = Map<string, number>;

/** `budget` is the total the levels drawn may cost; the cheapest levels are always drawn, so the total is at least their sum. */
export function govern(bodies: readonly Candidate[], budget: number): Table {
  const table: Table = new Map();
  let spare = budget;
  for (const b of bodies) {
    table.set(b.id, 0);
    spare -= b.costs[0] ?? 0;
  }
  const order = bodies
    .filter((b) => b.importance > 0 && b.costs.length > 1)
    .sort((a, b) => b.importance - a.importance || (a.id < b.id ? -1 : 1));
  for (const b of order) {
    let level = 0;
    for (let k = 1; k < b.costs.length; k++) if (b.costs[k]! - b.costs[0]! <= spare) level = k;
    table.set(b.id, level);
    spare -= b.costs[level]! - b.costs[0]!;
  }
  return table;
}

/** the budget while the view is being worked: a share of the whole */
export const budgetFor = (whole: number, interacting: boolean, share: number): number => (interacting ? whole * share : whole);
