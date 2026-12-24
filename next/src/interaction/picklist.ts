// The ordered list of what a tool has been given (`dec_operation_drivers` 3): the tool's needs in order, the picks taken so far, which need is next, and whether it may be made now. Pure and small: it is not a second selection
// (the selection's own highlight shows what is picked), it holds no screen, and it knows nothing of what a pick is but its kind and a name. Revolve (a region, then an axis that may be left to the orb), sweep (a region,
// then a path of lines) and loft (two regions or more) are lists of needs; so are the tools of `interaction/toolspec.ts` whose `needs` it takes as they are.
import type { Need } from "./toolspec.ts";

/** a pick: its kind (`region`, `line`, `face` ...) and a name that says which of that kind (a region's key and a place in it, a line's id) */
export interface Taken {
  kind: Need["pick"];
  ref: string;
}
/** a need with how many picks it takes: `many` takes several (at least `min`, 1 when not said, then the person says it is done); `optional` may be left out (the orb is the axis) */
export type ListNeed = Need & { min?: number; optional?: boolean };
export interface List {
  needs: readonly ListNeed[];
  /** the need being filled; at the end of the needs, none is */ at: number;
  picks: readonly (readonly Taken[])[];
}

const least = (n: ListNeed): number => (n.optional ? 0 : (n.min ?? 1));
const fits = (n: ListNeed, p: Taken): boolean => n.pick === p.kind || (n.orWhole === true && p.kind === "body");
const satisfied = (l: List, i: number): boolean => l.picks[i]!.length >= least(l.needs[i]!);

/** the list begun, with what was already picked when the tool was armed: each fills the first need it fits, in order (as the selection does now) */
export function begin(needs: readonly ListNeed[], already: readonly Taken[] = []): List {
  let l: List = { needs, at: 0, picks: needs.map(() => []) };
  for (const p of already) {
    const r = add(l, p);
    if ("list" in r) l = r.list;
  }
  return l;
}

/** a pick offered to the list: taken by the need now, or, when that need has what it needs and a later one asks for this kind, by that one; or why not */
export function add(l: List, p: Taken): { list: List } | { why: string } {
  if (l.at >= l.needs.length) return { why: "there is nothing more to pick" };
  if (l.picks.some((ps) => ps.some((q) => q.kind === p.kind && q.ref === p.ref))) return { why: "that is picked already" };
  let i = l.at;
  while (i < l.needs.length && !fits(l.needs[i]!, p)) {
    if (!satisfied({ ...l, at: i }, i)) break; // (a need that still lacks what it needs is not passed over)
    i++;
  }
  const need = l.needs[i];
  if (!need || !fits(need, p)) {
    const want = l.needs[l.at]!;
    return { why: `${want.ask}: that is not it` };
  }
  const picks = l.picks.map((ps, k) => (k === i ? [...ps, p] : ps));
  // a need that takes one is done with it; one that takes many stays until the person says it is done
  return { list: { needs: l.needs, picks, at: need.many ? i : i + 1 } };
}

/** the person says the need now is done (Enter, a right click): allowed when it has its least; the list moves on */
export function next(l: List): { list: List } | { why: string } {
  if (l.at >= l.needs.length) return { list: l };
  if (!satisfied(l, l.at)) {
    const need = l.needs[l.at]!;
    return { why: `${need.ask} (${l.picks[l.at]!.length} of at least ${least(need)})` };
  }
  return { list: { ...l, at: l.at + 1 } };
}

/** whether it may be made now: every need that is not yet filled is one that may be left out or has its least */
export function ready(l: List): boolean {
  return l.needs.every((_n, i) => satisfied(l, i));
}

/** the need that is open now, or null when all are filled */
export function current(l: List): ListNeed | null {
  return l.needs[l.at] ?? null;
}

/** the sentence for the notice line: what the tool is, and the pick that comes next ("Loft: pick the second shape (2 of at least 2)" is how a need's own words and the count read) */
export function say(l: List, title: string): string {
  const need = current(l);
  if (!need) return `${title}: ready`;
  const got = l.picks[l.at]!.length,
    min = least(need);
  return `${title}: ${need.ask}${need.many ? ` (${got} of at least ${Math.max(min, 1)}; Enter when done)` : ""}`;
}

/** every pick taken, by need, in order (what the resolver is given) */
export function taken(l: List): readonly (readonly Taken[])[] {
  return l.picks;
}
