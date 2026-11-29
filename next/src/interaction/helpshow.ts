// How a helper is shown, and how it becomes a constraint to offer (`dec_helpers_one_rule`). Pure: what `engine/sketch/helpers.ts` found in, lines and constraints out.
//   Sources are lit orange: a point as a ball, a line, circle or arc drawn over. Guides are dashed. Nothing else is drawn for a helper.
import type { V2 } from "../geometry/vec.ts";
import type { Helped } from "../engine/sketch/helpers.ts";
import type { Tone } from "./style.ts";

export interface HelperLine {
  kind: "dashOffer" | "tie" | "dot";
  pts: V2[];
  /** a dot's colour */ tone?: Tone;
}
/** the lines of a placed helper: the guides of everything that holds, and every source lit (once) */
export function helpShown(
  h: Helped,
  shape: (part: string) => V2[] | null,
  at: (point: string) => V2 | null,
): HelperLine[] {
  const out: HelperLine[] = [],
    lit = new Set<string>();
  for (const x of [...h.acted, ...h.holds.filter((y) => !h.acted.includes(y))]) {
    const g = h.guide(x);
    if (g && g.length > 1) out.push({ kind: "dashOffer", pts: g });
    for (const s of x.sources) {
      if (lit.has(s)) continue;
      lit.add(s);
      const p = at(s);
      if (p) {
        out.push({ kind: "dot", tone: "ties", pts: [p] });
        continue;
      }
      const line = shape(s);
      if (line) out.push({ kind: "tie", pts: line });
    }
  }
  return out;
}
