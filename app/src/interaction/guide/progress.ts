// What the guide has learned about the person (`dec_learn_guide`): which lessons are done, which were put away with the x, the way they work, whether learn mode is on and whether the guide is paused, and where they put the tag. Pure functions over a plain record, which is
// kept in the browser's storage (`load`, `save`). The bar at the top is this record seen as a line: its length is the lessons that can be taught, its mark the ones learned.
import type { ActionId, Facts } from "./facts.ts";
import type { Env, Lesson } from "./lessons.ts";

export interface Progress {
  env: Env | null;
  /** learn mode (the "..." menu's toggle): off, the guide is not on the page at all */ on: boolean;
  /** the Pause / Start button of the bar: on but quiet */ paused: boolean;
  /** how the gesture is shown: in the box on the tag and over the model together (`both`), or one of them */ view: "both" | "world" | "stage";
  learned: string[];
  /** put away with the x: not shown again until the bar is dragged back over it */ skipped: string[];
  /** where the person put the tag (it comes back there) */ tag: { x: number; y: number } | null;
}
export const fresh = (): Progress => ({ env: null, on: true, paused: false, view: "both", learned: [], skipped: [], tag: null });

export function load(raw: string | null): Progress {
  if (!raw) return fresh();
  try {
    const o = JSON.parse(raw) as Partial<Progress>,
      base = fresh(),
      list = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : []);
    return {
      env: o.env === "mouse" || o.env === "trackpad" || o.env === "touch" || o.env === "pen" ? o.env : null,
      on: typeof o.on === "boolean" ? o.on : base.on,
      paused: typeof o.paused === "boolean" ? o.paused : base.paused,
      view: o.view === "stage" || o.view === "world" ? o.view : "both",
      learned: list(o.learned),
      skipped: list(o.skipped),
      tag: o.tag && typeof o.tag.x === "number" && typeof o.tag.y === "number" ? { x: o.tag.x, y: o.tag.y } : null,
    };
  } catch {
    return fresh();
  }
}
export const save = (p: Progress): string => JSON.stringify(p);

/** the lessons that can be taught now (the ones whose page parts are missing are on the list but not taught) */
export const teachable = (lessons: readonly Lesson[]): Lesson[] => lessons.filter((l) => !l.missing);
export const isLearned = (p: Progress, id: string): boolean => p.learned.includes(id);
export const learnedCount = (p: Progress, lessons: readonly Lesson[]): number => teachable(lessons).filter((l) => isLearned(p, l.id)).length;

const withLearned = (p: Progress, ids: string[]): Progress => (ids.length ? { ...p, learned: [...new Set([...p.learned, ...ids])] } : p);

/** something was done: every lesson it finishes is learned (a lesson that is not on show yet too: the person knows it, so it never comes) */
export function did(p: Progress, lessons: readonly Lesson[], action: ActionId): Progress {
  return withLearned(p, lessons.filter((l) => l.done.includes(action) && !isLearned(p, l.id)).map((l) => l.id));
}
/** what the page already shows the person knows (the step list is open: no need to say how to open it) */
export function known(p: Progress, lessons: readonly Lesson[], f: Facts): Progress {
  return withLearned(p, lessons.filter((l) => l.satisfied?.(f) && !isLearned(p, l.id)).map((l) => l.id));
}
/** the tag's x: it is put away, and not shown again */
export const skip = (p: Progress, id: string): Progress => (p.skipped.includes(id) ? p : { ...p, skipped: [...p.skipped, id] });

/** the lesson to show now: the first, in the order of teaching, that is not done or put away, whose earlier lessons are done, and that makes sense for how the page stands */
export function pick(p: Progress, lessons: readonly Lesson[], f: Facts): Lesson | null {
  const walking = learnedCount(p, lessons) < teachable(lessons).length; // (the lessons are not all learned: a step of a flow is said again, `flow`)
  for (const l of teachable(lessons)) {
    if ((isLearned(p, l.id) && !(l.flow && walking)) || p.skipped.includes(l.id)) continue;
    if (l.after?.some((a) => !isLearned(p, a) && !p.skipped.includes(a))) continue; // (a lesson put away with the x does not hold the next ones back)
    if (l.when(f)) return l;
  }
  return null;
}

/** the bar dragged to a mark: the lessons before it are learned, the ones after it are not (and are not put away), so it is a reset to the left and a skip to what comes later to the right */
export function setMark(p: Progress, lessons: readonly Lesson[], k: number): Progress {
  const all = teachable(lessons),
    at = Math.max(0, Math.min(all.length, Math.round(k))),
    before = all.slice(0, at).map((l) => l.id),
    after = new Set(all.slice(at).map((l) => l.id));
  const others = p.learned.filter((id) => !all.some((l) => l.id === id)); // (a lesson of another way of working keeps its mark)
  return { ...p, learned: [...others, ...before], skipped: p.skipped.filter((id) => !after.has(id) && !before.includes(id)) };
}
