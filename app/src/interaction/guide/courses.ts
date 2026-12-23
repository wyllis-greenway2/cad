// The list of lessons the person can pick (`dec_mini_lessons`, `in_3149`): the beginner course, and the mini lessons, one per family of operations. Each mini lesson file is one entry here.
import type { Session } from "../session.ts";
import { sequencesFor, leaveFor, type Env, type Lesson, type Sequence } from "./lessons.ts";
import { lessonOf, type Chapter, type Course } from "./mini/kit.ts";
import { touchWords } from "../../shared/words.ts";
import { FILLET } from "./mini/fillet.ts";

export const BEGINNER = "beginner";
export const MINI: readonly Course[] = [FILLET].filter((c) => c.chapters.length > 0);
/** the lesson list: every entry that can be picked, under its heading */
export const lessonList = (): { id: string; name: string; group: string }[] => [{ id: BEGINNER, name: "Beginner", group: "" }, ...MINI.map((c) => ({ id: c.id, name: c.name, group: c.group }))];

const courseById = (id: string): Course | undefined => MINI.find((c) => c.id === id);
export const isCourse = (id: string): boolean => id === BEGINNER || !!courseById(id);
const seqId = (c: Course, ch: Chapter): string => `${c.id}/${ch.id}`;

/** a mini lesson's step as a hand without a mouse has it: a tap for a click, a still picture */
const forEnv = (l: Lesson, env: Env): Lesson => (env === "touch" || env === "pen" ? { ...l, say: env === "touch" ? touchWords(l.say) : l.say } : l);

/** the sequences of a lesson, as the person works */
export function sequencesOfCourse(id: string, env: Env): Sequence[] {
  const c = courseById(id);
  if (!c) return sequencesFor(env);
  return c.chapters.map((ch) => {
    const q = seqId(c, ch);
    return { id: q, name: ch.name, done: ch.done, after: [], ...(ch.wrong ? { wrong: ch.wrong } : {}), steps: ch.steps.map((s) => forEnv(lessonOf(ch, q, s), env)) };
  });
}
/** the practice model of a sequence of a mini lesson (undefined for the beginner course, which has its own, `fixtures.ts`) */
export function modelOf(id: string, seq: string): { build(base: Session): Session; view?: "top" } | undefined {
  const c = courseById(id);
  return c?.chapters.find((ch) => seqId(c, ch) === seq);
}
/** where the operation with this icon is taught: the lesson, and the place of its chapter in it; null when no lesson teaches it */
export function teaches(kind: string): { course: string; at: number } | null {
  for (const c of MINI) {
    const at = c.chapters.findIndex((ch) => ch.ops.includes(kind));
    if (at >= 0) return { course: c.id, at };
  }
  return null;
}
export { leaveFor };
