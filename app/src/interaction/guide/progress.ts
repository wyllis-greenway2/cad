// What the guide has learned about the person (`dec_learn_guide`): which sequences of lessons are done, which were put away with the x, the way they work, whether learn mode is on and whether the guide is paused, and where they put the tag. Pure functions over a plain record, which is
// kept in the browser's storage (`load`, `save`). The bar at the top is this record seen as a line: its length is the sequences that can be taught, its mark the ones learned.
import type { ActionId, Facts } from "./facts.ts";
import { BACKOUT, type Env, type Lesson, type Sequence } from "./lessons.ts";

export interface Progress {
  env: Env | null;
  /** learn mode (the "..." menu's toggle): off, the guide is not on the page at all */ on: boolean;
  /** the Pause / Start button of the bar: on but quiet */ paused: boolean;
  /** how the gesture is shown: in the box on the tag and over the model together (`both`), or one of them */ view: "both" | "world" | "stage";
  learned: string[];
  /** put away with the x: not shown again until the bar is dragged back over it */ skipped: string[];
  /** the lesson picked in the bar's list (`courses.ts`) */ course: string;
  /** that lesson was opened by an operation's Teach me button: finished, it ends by itself and the person's model comes back (`in_3154`) */ taught: boolean;
  /** where the person put the tag (it comes back there) */ tag: { x: number; y: number } | null;
}
export const fresh = (): Progress => ({ env: null, on: true, paused: false, view: "both", learned: [], skipped: [], course: "beginner", taught: false, tag: null });

export function load(raw: string | null): Progress {
  if (!raw) return fresh();
  try {
    const o = JSON.parse(raw) as Partial<Progress>,
      base = fresh(),
      list = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : []);
    return tidy({
      env: o.env === "mouse" || o.env === "trackpad" || o.env === "touch" || o.env === "pen" ? o.env : null,
      on: typeof o.on === "boolean" ? o.on : base.on,
      paused: typeof o.paused === "boolean" ? o.paused : base.paused,
      view: o.view === "stage" || o.view === "world" ? o.view : "both",
      learned: list(o.learned),
      skipped: list(o.skipped),
      course: typeof o.course === "string" ? o.course : base.course,
      taught: o.taught === true,
      tag: o.tag && typeof o.tag.x === "number" && typeof o.tag.y === "number" ? { x: o.tag.x, y: o.tag.y } : null,
    });
  } catch {
    return fresh();
  }
}
/** The record kept consistent whatever happened to it (an old save, two tabs, a bar dragged about): a sequence is in one list only (learned wins), once, and the tag's place is a real place (`in_2640`). */
export function tidy(p: Progress): Progress {
  const learned = [...new Set(p.learned)],
    skipped = [...new Set(p.skipped)].filter((id) => !learned.includes(id)),
    tag = p.tag && Number.isFinite(p.tag.x) && Number.isFinite(p.tag.y) ? p.tag : null;
  return learned.length === p.learned.length && skipped.length === p.skipped.length && tag === p.tag ? p : { ...p, learned, skipped, tag };
}
export const save = (p: Progress): string => JSON.stringify(tidy(p));

export const isLearned = (p: Progress, id: string): boolean => p.learned.includes(id);
export const learnedCount = (p: Progress, seqs: readonly Sequence[]): number => seqs.filter((q) => isLearned(p, q.id)).length;

const withLearned = (p: Progress, ids: string[]): Progress => (ids.length ? { ...p, learned: [...new Set([...p.learned, ...ids])] } : p);

/** something was done: every sequence it ends is learned (one that is not on show yet too: the person knows it, so it never comes) */
export function did(p: Progress, seqs: readonly Sequence[], action: ActionId): Progress {
  return withLearned(p, seqs.filter((q) => q.done.includes(action) && !isLearned(p, q.id)).map((q) => q.id));
}
/** what the page already shows the person knows */
export function known(p: Progress, seqs: readonly Sequence[], f: Facts): Progress {
  return withLearned(p, seqs.filter((q) => q.satisfied?.(f) && !isLearned(p, q.id)).map((q) => q.id));
}
/** the sequence put away with the x: not shown again */
export const skip = (p: Progress, id: string): Progress => (p.skipped.includes(id) ? p : { ...p, skipped: [...p.skipped, id] });

/** what the picture is read for: the steps already done in a run of a sequence where the state cannot tell them (`once`), whether a step can be shown now (its part of the page is there), and the sequence that was being shown */
export interface PickCtx { ran: ReadonlySet<string>; canShow: (l: Lesson) => boolean; active: string | null }
export interface Picked { seq: Sequence; step: Lesson }

/** the step of a sequence the state calls for: the first whose `when` holds. A step whose part of the page is not there (the circle icon with the ring shut) is not shown: the step before it is, and so on back to one that can be */
export function enter(q: Sequence, f: Facts, c: PickCtx): Lesson | null {
  for (let i = 0; i < q.steps.length; i++) {
    const s = q.steps[i]!;
    if (!s.when(f) || (s.once && c.ran.has(s.id))) continue;
    for (let j = i; j >= 0; j--) if ((j === i || q.steps[j]!.when(f)) && c.canShow(q.steps[j]!)) return q.steps[j]!; // (an earlier step stands in only while it still holds: not one whose list has gone, `in_3061`)
    return null;
  }
  return null;
}

/** the step to show now: of the first sequence, in the order of teaching, that is not learned or put away, whose earlier sequences are done, and that has a step for how the page stands. A sequence that was on show and now fits no step (another tool is armed, a menu is open) says how to get back. */
export function pick(p: Progress, seqs: readonly Sequence[], f: Facts, c: PickCtx): Picked | null {
  const off = (q: Sequence) => isLearned(p, q.id) || p.skipped.includes(q.id);
  for (const q of seqs) {
    if (off(q)) continue;
    if (q.after.some((a) => !isLearned(p, a) && !p.skipped.includes(a))) continue; // (a sequence put away with the x does not hold the next ones back)
    const step = enter(q, f, c);
    if (step) return { seq: q, step };
  }
  const act = c.active ? seqs.find((q) => q.id === c.active) : undefined;
  if (act && !off(act) && act.steps.length > 1 && (f.tool !== null || f.ring.open) && !f.typing && !(f.tool === "circle" && !f.sketching && f.circles === 0)) return { seq: act, step: BACKOUT }; // (not while a number is being typed: the tool is in hand for it)
  return null;
}

/** the bar dragged to a mark: the sequences before it are learned, the ones after it are not (and are not put away), so it is a reset to the left and a skip to what comes later to the right */
export function setMark(p: Progress, seqs: readonly Sequence[], k: number): Progress {
  const at = Math.max(0, Math.min(seqs.length, Math.round(k))),
    before = seqs.slice(0, at).map((q) => q.id),
    after = new Set(seqs.slice(at).map((q) => q.id));
  const others = p.learned.filter((id) => !seqs.some((q) => q.id === id)); // (a sequence of another way of working keeps its mark)
  return { ...p, learned: [...others, ...before], skipped: p.skipped.filter((id) => !after.has(id) && !before.includes(id)) };
}
/** the mark pressed where it stands while lessons were learned out of order (Undo by its key, early): the mark stands at how many are learned, not at "the first k", so that press must not rewrite what is learned (`in_4151`) */
export function markStands(p: Progress, seqs: readonly Sequence[], k: number): boolean {
  const at = Math.round(k);
  return at === learnedCount(p, seqs) && seqs.slice(0, at).some((q) => !isLearned(p, q.id));
}
