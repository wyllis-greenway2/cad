// The list of lessons the person can pick (`dec_mini_lessons`, `in_3149`): the beginner course, and the mini lessons, one per family of operations. Each mini lesson file is one entry here.
import type { Session } from "../session.ts";
import { sequencesFor, type Env, type Lesson, type Sequence } from "./lessons.ts";
import { lessonOf, type Chapter, type Course, type Must } from "./mini/kit.ts";
import { touchWords } from "../../shared/words.ts";
import { alias } from "../../shared/i18n.ts";
import { FILLET } from "./mini/fillet.ts";
import { SKETCH } from "./mini/sketch.ts";
import { CONSTRAINTS } from "./mini/constraints.ts";
import { SHAPE } from "./mini/shape.ts";
import { GEARS } from "./mini/gears.ts";
import { MODELS } from "./mini/models.ts";
import { MOVE } from "./mini/move.ts";

export const BEGINNER = "beginner";
export const MINI: readonly Course[] = [...SKETCH, ...CONSTRAINTS, ...SHAPE, FILLET, ...GEARS, ...MODELS, ...MOVE].filter((c) => c.chapters.length > 0);
/** the lesson list: every entry that can be picked, under its heading */
export const lessonList = (): { id: string; name: string; group: string }[] => [{ id: BEGINNER, name: "Beginner Lesson", group: "" }, ...MINI.map((c) => ({ id: c.id, name: c.name, group: c.group }))];

const courseById = (id: string): Course | undefined => MINI.find((c) => c.id === id);
export const isCourse = (id: string): boolean => id === BEGINNER || !!courseById(id);
export const seqId = (c: Course, ch: Chapter): string => `${c.id}/${ch.id}`;

/** a mini lesson's step as a hand without a mouse has it: a tap for a click, a still picture */
const forEnv = (l: Lesson, env: Env): Lesson => {
  if (env !== "touch") return l;
  const say = touchWords(l.say);
  alias(say, l.say);
  return { ...l, say };
};

/** the sequences of a lesson, as the person works */
export function sequencesOfCourse(id: string, env: Env): Sequence[] {
  const c = courseById(id);
  if (!c) return sequencesFor(env);
  return c.chapters.map((ch) => {
    const q = seqId(c, ch);
    return { id: q, name: ch.name, done: ch.done, after: [], ...(ch.wrong ? { wrong: ch.wrong } : {}), ...(ch.astray ? { astray: ch.astray } : {}), steps: ch.steps.map((s) => forEnv(lessonOf(ch, q, s), env)) };
  });
}
/** the practice model of a sequence of a mini lesson (undefined for the beginner course, which has its own, `fixtures.ts`) */
export function modelOf(id: string, seq: string): { build(base: Session): Session; view?: "top" } | undefined {
  const c = courseById(id);
  return c?.chapters.find((ch) => seqId(c, ch) === seq);
}
/** what the finished part of a mini lesson's chapter must be (nothing: any use of its `done` is enough), and whether this action is one that finishes it */
export function mustOf(id: string, seq: string, action: string): Must | undefined {
  const c = courseById(id)?.chapters.find((ch) => seqId(courseById(id)!, ch) === seq);
  return c?.done.includes(action as never) ? c.must : undefined;
}
/** what a chapter says when a finished part is not the one asked for, as written, with the lengths it writes */
export const mustSay = (id: string, seq: string): Must | undefined => courseById(id)?.chapters.find((ch) => seqId(courseById(id)!, ch) === seq)?.must;
/** where the operation with this icon is taught: the lesson, and the place of its chapter in it; null when no lesson teaches it */
export function teaches(kind: string): { course: string; at: number } | null {
  for (const c of MINI) {
    const at = c.chapters.findIndex((ch) => ch.ops.includes(kind));
    if (at >= 0) return { course: c.id, at };
  }
  return null;
}
