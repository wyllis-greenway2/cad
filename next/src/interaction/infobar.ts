// What a selection can be offered, and the info bar's descriptions (`dec_three_surfaces`, `dec_marks_on_things`): `barFor` the relations that fit a selection and would be accepted, `nearFor` the relations with one other part that hold or are in range
// (`reach`); the marks (`marks.ts`) use both. The info bar itself (`ui/infobardraw.ts`) is now only for an operation's number and the kinds of what is picked on a body. Pure.
import { TOL } from "../geometry/tolerance.ts";
import { adjusting, candidatesFor, inRange } from "../engine/sketch/probe.ts";
import { offerable } from "../engine/sketch/relations.ts";
import type { Relation, System } from "../engine/sketch/solver.ts";
import { RANGEABLE, RELATIONS } from "../engine/sketch/solver.ts";
import { iconOf, type Bubble } from "./bubbles.ts";
import { offersFor } from "./suggest.ts";

/** what the bar or a mark offers: a bubble's id, icon, words and tone (`offer`: would be added; `applied`: already true as drawn, adding it makes it a rule) (`in_1676`) */
export type BarItem = Pick<Bubble, "id" | "icon" | "title" | "tone">;

/** what is true already first, then the rest */
const ORDER: Record<string, number> = { holds: 0, free: 1 };
/** The relations offered for a selection: those that fit exactly what is selected, and that the solver would add as something new (`offerable`: not already said, not refused; a number is on its bubble, not here). */
export function barFor(S: System, selection: string[]): BarItem[] {
  if (!selection.length) return [];
  return offersFor(S, selection)
    .offers.filter((o) => offerable(o.state) && !o.dimensional)
    .sort((a, b) => ORDER[a.state]! - ORDER[b.state]!)
    .map((o) => ({
      id: `rel:${o.kind}`,
      icon: iconOf(o.kind as Relation, o.parts),
      title: o.label,
      tone: o.state === "holds" ? "applied" : "offer",
    }));
}

/** what the info bar says of its subject */
export interface Info {
  /** a constraint that touches the subject, or a number (live with an open padlock, locked with a closed one) */ facts: Bubble[];
  suggestions: BarItem[];
}
const NEAR_MAX = 2; // (the old app offered up to two "near" suggestions)

/** Relations between the selection and one other part that hold now, or (with `reach`) are within reach of holding, and would be new (`offerable`): a line that is level with one a long way off, a line tangent to a circle, a point on a line that was not made to be, a line a little off parallel. The parts at rest are a motion (each point free to move a little, a circle's radius too) and this is `inRange` over it, the same question the helpers ask of a part being drawn or dragged (`engine/sketch/probe.ts`): how it got there does not matter. Up to `max`, one for each other part before a second of any; none for more than two parts selected. */
export function nearFor(S: System, selection: string[], max = NEAR_MAX, reach?: number): BarItem[] {
  if (!selection.length || selection.length > 2) return [];
  const points = new Set<string>(),
    radii: string[] = [];
  for (const id of selection) {
    const l = S.lines.find((x) => x.id === id),
      k = S.circles.find((x) => x.id === id);
    if (l) [l.a, l.b].forEach((x) => points.add(x));
    else if (k) {
      points.add(k.c);
      (k.ends ?? []).forEach((x) => points.add(x));
      radii.push(k.id);
    } else points.add(id);
  }
  const motion = adjusting(S, [...points], radii),
    // what is said of the selection with one other part, and (one part alone) what is said of it by itself: a line a little off level is offered level (`in_1641`)
    cands = [
      ...candidatesFor(S, motion.affected, selection, selection.length + 1),
      ...(selection.length === 1 ? candidatesFor(S, motion.affected, selection, 1) : []),
    ]
      .filter((c) => !RANGEABLE.has(c.relation))
      // (a part's own ends and centre are not "other" parts: an arc's end is on the arc by being its end, nothing to offer)
      .filter((c) => !c.parts.some((x) => !selection.includes(x) && points.has(x))),
    exact = TOL.fine;
  const found = inRange(motion, new Array(motion.dim).fill(0), cands, reach ?? exact)
    .slice(0, 24)
    .map((r) => {
      const other = r.cand.parts.find((x) => !selection.includes(x)) ?? "", // (none: it is said of the selection alone)
        parts = r.cand.parts;
      return {
        other,
        item: {
          id: `near:${r.cand.relation}:${parts.join(",")}${r.cand.variant?.internal ? ":in" : ""}`,
          icon: iconOf(r.cand.relation, r.cand.parts),
          title: !other
            ? RELATIONS[r.cand.relation].label
            : r.cand.relation === "on"
              ? `on line ${other}`
              : `${RELATIONS[r.cand.relation].label} with ${other}`,
          tone: (r.moved < TOL.fine ? "applied" : "offer") as BarItem["tone"],
        },
      };
    });
  // the first of each other part before a second of any (so a line that is parallel to one and tangent to another says both)
  const out: BarItem[] = [],
    byOther = new Map<string, BarItem[]>();
  for (const f of found) byOther.set(f.other, [...(byOther.get(f.other) ?? []), f.item]);
  for (let round = 0; out.length < max; round++) {
    let any = false;
    for (const list of byOther.values())
      if (list[round] && out.length < max) {
        out.push(list[round]!);
        any = true;
      }
    if (!any) break;
  }
  return out;
}
/** a near suggestion as the constraint it makes (its id says the relation and the parts) */
export function nearConstraint(id: string): { kind: Relation; parts: string[]; internal: boolean } | null {
  const m = /^near:([A-Za-z]+):([^:]+)(:in)?$/.exec(id);
  return m ? { kind: m[1] as Relation, parts: m[2]!.split(","), internal: !!m[3] } : null;
}
