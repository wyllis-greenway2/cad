// What to offer for a selection (`dec_three_surfaces`, `dec_marks_on_things`; the table, `offersFor`; what is shown of it, `directOffers` and `nearOffers`): the relations that exist for exactly the parts selected, in one table; which already hold (shown, not added), which are already in the sketch or follow from it (said, nothing added twice),
// which would be refused (with what holds them back named, so the screen can show them red and offer to delete), and which do not apply (with the reason). And what a relation ties the selection to (the amber).
// Dimensions are measure, then lock: the offer carries the number the parts are now. Pure; reads the system; changes nothing.
import { TOL } from "../geometry/tolerance.ts";
import { adjusting, candidatesFor, inRange } from "../engine/sketch/probe.ts";
import { fits, offerable, standingOf } from "../engine/sketch/relations.ts";
import {
  type Constraint,
  RANGEABLE,
  RELATIONS,
  type Relation,
  type System,
  kindOf,
  residualsOf,
} from "../engine/sketch/solver.ts";
import type { Bubble } from "./bubbles.ts";
import { iconOf } from "./relationicon.ts";

export type OfferState = "free" | "holds" | "already" | "refused";
export interface Offer {
  kind: Relation;
  /** in the order the relation reads them */ parts: string[];
  /** the one that moves when one must: the first selected (E51) */ moves: string;
  dimensional: boolean;
  /** for a dimension: what the parts are now (degrees for an angle) */ measure: number | null;
  state: OfferState;
  /** `already`: the constraints that say it; `refused`: those that cannot hold with it, and the ones that were there before */ by: string[];
  victims: string[];
  holding: string[];
  label: string;
}
export interface Inapplicable {
  kind: Relation;
  why: string;
}

const pos = (S: System, id: string): [number, number] => {
  const p = S.points.find((q) => q.id === id)!;
  return [p.x, p.y];
};
/** what the parts are now, as the number a dimension would lock (E51: measure, then lock) */
export function measure(S: System, kind: Relation, parts: string[]): number | null {
  if (!RANGEABLE.has(kind)) return null;
  if (kind === "angle") {
    const l = (id: string) => {
      const q = S.lines.find((x) => x.id === id)!,
        a = pos(S, q.a),
        b = pos(S, q.b);
      return [b[0] - a[0], b[1] - a[1]] as [number, number];
    };
    const u = l(parts[0]!),
      w = l(parts[1]!);
    return (Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]) * 180) / Math.PI;
  }
  const r = residualsOf(S, { id: "?", kind, parts, value: 0 });
  return r.length
    ? kind === "pointLineDistance" || kind === "distance" || kind === "length"
      ? Math.abs(r[0]!)
      : r[0]!
    : null;
}
const memo = new WeakMap<System, Map<string, { offers: Offer[]; inapplicable: Inapplicable[] }>>(); // (the same system and selection are asked about by the bar, the bubbles and the drawing, every frame)
/** the relations for exactly these parts, in the order the person selected them: the first moves */
export function offersFor(S: System, selection: string[]): { offers: Offer[]; inapplicable: Inapplicable[] } {
  const key = selection.join("\u0000"),
    hit = memo.get(S)?.get(key);
  if (hit) return hit;
  const out = offersForUncached(S, selection);
  let m = memo.get(S);
  if (!m) memo.set(S, (m = new Map()));
  m.set(key, out);
  return out;
}
function offersForUncached(S: System, selection: string[]): { offers: Offer[]; inapplicable: Inapplicable[] } {
  const kinds = selection.map((id) => kindOf(id, S)),
    offers: Offer[] = [],
    inapplicable: Inapplicable[] = [];
  for (const [name, def] of Object.entries(RELATIONS) as [Relation, (typeof RELATIONS)[Relation]][]) {
    // horizontal and upright take a line, or two points
    const arity =
      name === "horizontal" || name === "vertical"
        ? selection.length === 1 || selection.length === 2
          ? selection.length
          : 1
        : def.arity;
    if (arity !== selection.length) {
      inapplicable.push({
        kind: name,
        why: `${RELATIONS[name].label} takes ${def.arity} part${def.arity === 1 ? "" : "s"}, ${selection.length} selected`,
      });
      continue;
    }
    // (two circles are made concentric by their centres being together: a circle stands for its centre where a point is wanted, `q_relation_set`)
    const sel = name === "coincident" ? selection.map((id) => S.circles.find((c) => c.id === id)?.c ?? id) : selection,
      kk = name === "coincident" ? sel.map((id) => kindOf(id, S)) : kinds;
    let parts: string[] | null = null;
    if (fits(name, kk)) parts = [...sel];
    else if (sel.length === 2 && fits(name, [kk[1]!, kk[0]!])) parts = [sel[1]!, sel[0]!];
    if (!parts) {
      inapplicable.push({
        kind: name,
        why: `${RELATIONS[name].label} needs ${(def.parts as string[][]).map((p) => p.join(" or ")).join(" and ")}, not ${kinds.join(" and ")}`,
      });
      continue;
    }
    const m = measure(S, name, parts),
      draft: Constraint = {
        id: `offer.${name}`,
        kind: name,
        parts,
        ...(name === "fixed" ? { at: pos(S, parts[0]!) } : {}),
        ...(RANGEABLE.has(name) && m !== null
          ? { value: name === "angle" ? Math.round(m * 1e6) / 1e6 : Math.round(m * 1e9) / 1e9 }
          : {}),
      };
    // a size that is nothing cannot be a number (a distance, a length, a radius are more than nothing): the parts are touching or on one another, and that is said by coincident or on line, not by a number of 0 (`in_1647`)
    if (m !== null && Math.abs(m) < TOL.tight && ["distance", "pointLineDistance", "length", "radius"].includes(name)) {
      inapplicable.push({
        kind: name,
        why: `${RELATIONS[name].label} is nothing: they already touch (say coincident or on line instead)`,
      });
      continue;
    }
    if (RANGEABLE.has(name)) {
      offers.push({
        kind: name,
        parts,
        moves: selection[0]!,
        dimensional: true,
        measure: m,
        state: "free",
        by: [],
        victims: [],
        holding: [],
        label: RELATIONS[name].label,
      });
      continue;
    } // a number is asked of the person, then locked
    const t = standingOf(S, draft);
    offers.push({
      kind: name,
      parts,
      moves: selection[0]!,
      dimensional: false,
      measure: null,
      state: t.state,
      by: t.by,
      victims: t.victims,
      holding: t.holding,
      label: RELATIONS[name].label,
    });
  }
  return { offers, inapplicable };
}

/** what a mark offers, as the mark shows it: a bubble's id, icon, words and tone (`offer`: would be added; `applied`: already true as drawn, adding it makes it a rule) (`in_1676`) */
export type OfferItem = Pick<Bubble, "id" | "icon" | "title" | "tone">;

// ---- how an offer is named: the id a mark carries, and what it says ----
/** an offer for exactly the parts selected: `rel:<relation>` */
export const relOfferId = (kind: string): string => `rel:${kind}`;
/** an offer of the selection with one other part, near or true as drawn: `near:<relation>:<parts>[:in]` */
export const nearOfferId = (kind: string, parts: readonly string[], internal = false): string =>
  `near:${kind}:${parts.join(",")}${internal ? ":in" : ""}`;
/** the relation an offer's id names, whichever kind of offer it is (`dimension` is what a measured number locks) */
export const offerKind = (id: string): Relation | "dimension" => (nearConstraint(id)?.kind ?? id.slice(4)) as Relation | "dimension";
/** a near offer as the constraint it makes (its id says the relation and the parts); null: it is not a near offer */
export function nearConstraint(id: string): { kind: Relation; parts: string[]; internal: boolean } | null {
  const m = /^near:([A-Za-z]+):([^:]+)(:in)?$/.exec(id);
  return m ? { kind: m[1] as Relation, parts: m[2]!.split(","), internal: !!m[3] } : null;
}
export const isRelOffer = (id: string): boolean => id.startsWith("rel:");

// ---- what a selection can be offered, shown: the relations that fit exactly (`directOffers`) and the ones with one other part, true as drawn or within reach (`nearOffers`) ----
/** what is true already first, then the rest */
const ORDER: Record<string, number> = { holds: 0, free: 1 };
/** The relations offered for a selection: those that fit exactly what is selected, and that the solver would add as something new (`offerable`: not already said, not refused; a number is on its bubble, not here). */
export function directOffers(S: System, selection: string[]): OfferItem[] {
  if (!selection.length) return [];
  return offersFor(S, selection)
    .offers.filter((o) => offerable(o.state) && !o.dimensional)
    .sort((a, b) => ORDER[a.state]! - ORDER[b.state]!)
    .map((o) => ({
      id: relOfferId(o.kind),
      icon: iconOf(o.kind as Relation, o.parts),
      title: o.label,
      tone: o.state === "holds" ? "applied" : "offer",
    }));
}

const NEAR_MAX = 2; // (the old app offered up to two "near" suggestions)

/** Relations between the selection and one other part that hold now, or (with `reach`) are within reach of holding, and would be new (`offerable`): a line that is level with one a long way off, a line tangent to a circle, a point on a line that was not made to be, a line a little off parallel. The parts at rest are a motion (each point free to move a little, a circle's radius too) and this is `inRange` over it, the same question the helpers ask of a part being drawn or dragged (`engine/sketch/probe.ts`): how it got there does not matter. Up to `max`, one for each other part before a second of any; none for more than two parts selected. */
export function nearOffers(S: System, selection: string[], max = NEAR_MAX, reach?: number): OfferItem[] {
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
          id: nearOfferId(r.cand.relation, parts, !!r.cand.variant?.internal),
          icon: iconOf(r.cand.relation, r.cand.parts),
          title: !other
            ? RELATIONS[r.cand.relation].label
            : r.cand.relation === "on"
              ? `on line ${other}`
              : `${RELATIONS[r.cand.relation].label} with ${other}`,
          tone: (r.moved < TOL.fine ? "applied" : "offer") as OfferItem["tone"],
        },
      };
    });
  // the first of each other part before a second of any (so a line that is parallel to one and tangent to another says both)
  const out: OfferItem[] = [],
    byOther = new Map<string, OfferItem[]>();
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
