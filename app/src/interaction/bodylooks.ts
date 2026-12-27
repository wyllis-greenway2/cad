// What is said when a change of the History leaves a body's name, colour, glass or material, or the body a Move names, somewhere else or nowhere (a cut removed, suppressed or moved makes the pieces of a body anew).
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import type { Part } from "../operation/part.ts";
import { isSuppressed } from "../operation/scene.ts";
const stepOfBody = (id: string): string => id.replace(/^x_/, "").replace(/\.\d+$/, ""); // (as `panels.ts` reads it)

export const LOOKS_MOVED = "a name, colour or move may now be on another body, or on none: check the bodies, or undo";

/** Whether a command takes steps out of the History, suppresses them or puts them in another order. */
export const reshuffles = (c: Command): boolean => (c.type === "batch" ? c.commands.some(reshuffles) : c.type === "removeStep" || c.type === "suppressStep" || c.type === "moveSteps");

type Body = Extract<Part, { kind: "body" }>;
const bodiesOf = (s: Scene): Map<string, Body> => new Map(Object.values(s.parts).flatMap((p) => (p.kind === "body" && p.id && p.bbox ? [[p.id, p] as const] : [])));
const sameSolid = (a: Body, b: Body): boolean => (["min", "max"] as const).every((e) => a.bbox![e].every((v, i) => Math.abs(v - b.bbox![e][i]!) < 1e-4)) && Math.abs((a.volume ?? 0) - (b.volume ?? 0)) <= 1e-6 * Math.max(1, a.volume ?? 0);

/** `unmade`: the steps the change left unable to be made, which is said in its own words. */
export function looksMoved(before: Scene, after: Scene, unmade: ReadonlySet<string>): boolean {
  const was = bodiesOf(before), now = bodiesOf(after);
  const dropped = new Set(before.steps.filter((st) => { const q = after.steps.find((x) => x.id === st.id); return !q || (isSuppressed(q) && !isSuppressed(st)); }).map((st) => st.id));
  const moved = new Set(after.steps.flatMap((st) => (!isSuppressed(st) && typeof st.params.body === "string" ? [st.params.body] : [])));
  return [...was].some(([id, b]) => {
    const looked = before.names?.[id] !== undefined || before.materials?.[id] !== undefined || before.bodyColors?.[b.ref] !== undefined || before.bodyGlass?.[b.ref] !== undefined || before.bodyGloss?.[b.ref] !== undefined;
    if (!looked && !moved.has(id)) return false;
    const maker = stepOfBody(id);
    if (dropped.has(maker) || unmade.has(maker)) return false; // (the body went with its own step: the name is kept for when it is back)
    const n = now.get(id);
    if (!n) return looked;
    return !sameSolid(b, n) && [...now].some(([other, q]) => other !== id && sameSolid(b, q)); // (another body is exactly where this one was)
  });
}

export const PULL_JOINED = "this pull joined two bodies into one: undo if that was not meant";
export const PULL_REMOVED = "this pull took a whole body away: undo if that was not meant";
export const PULL_BOTH = "another body shares this round wall and changed with it: undo, or Unlink to change one alone";
/** What a change of a round wall's radius did to the bodies that were not picked: the circle is one, whatever the bodies cut from what it made. `part`: the wall picked is a piece of a round wall that the circle adds material with. */
export function wallPullSaid(before: Scene, after: Scene, picked: string | undefined, part: boolean): string | null {
  const was = bodiesOf(before), now = bodiesOf(after);
  const volume = (m: Map<string, Body>): number => [...m.values()].reduce((a, b) => a + (b.volume ?? 0), 0);
  if (now.size < was.size) return volume(now) >= volume(was) ? PULL_JOINED : PULL_REMOVED;
  if (!part) return null; // (all the way round on the picked body: a hole through two parts is one hole, and both changing with it is what was asked)
  // (a repeat's copy changes with what it is a copy of, which is what a repeat is)
  const copy = (id: string): boolean => after.steps.some((st) => st.id === stepOfBody(id) && st.type === "pattern");
  if (picked !== undefined && copy(picked)) return null;
  return [...was].some(([id, b]) => id !== picked && !copy(id) && now.has(id) && Math.abs((now.get(id)!.volume ?? 0) - (b.volume ?? 0)) > 1e-6 * Math.max(1, b.volume ?? 0)) ? PULL_BOTH : null;
}
