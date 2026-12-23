// Suppressing a step (`dec_feature_history_rows`, `in_2704`): which step can be suppressed, the command that does it, and what is said. One answer for the icon on a History row and for the keyboard action
// "Suppress / unsuppress step". Pure: the scene in, facts and a command out.
//
// What suppressing is in the model: the step keeps its place and its numbers in the list of steps and carries a mark (`Step.suppressed`); the graph for the kernel leaves a marked step out (`compiler/graph.ts`),
// so the body goes on as it was before it. A later step that needs what it made cannot be made and is kept, marked, with why, by the rule every failed step has (`dec_history_navigation`); unsuppressing makes
// them all again. It is one command (`suppressStep`), so one undo takes it back and it is saved with the file as every command is.
import type { Scene } from "../operation/scene.ts";
import { isSuppressed } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";

/** The words of the icon, of the row and of the messages, in one place. */
export const SUPPRESS_WORDS = {
  label: "Suppress / unsuppress step",
  on: "Suppress this step: it stays in the list and the model is made without it",
  off: "This step is suppressed. Press to unsuppress it: the model is made with it again",
  row: "Suppressed: the model is made without this step",
  nothing: "Suppress: choose a step in the History list first",
  gear: "a step of a gear cannot be suppressed by itself: the gear is made of all its steps together",
} as const;

/** Why a step cannot be suppressed, or null when it can: a step a gear, a cam or a planetary set is made of is one of several the mechanism makes and remakes together. */
export function suppressRefusal(scene: Scene, id: string): string | null {
  const st = scene.steps.find((x) => x.id === id);
  if (!st) return SUPPRESS_WORDS.nothing;
  if (typeof st.params.gear === "string" && !isSuppressed(st)) return SUPPRESS_WORDS.gear;
  return null;
}

/** The command that suppresses a step, or unsuppresses one that is, and which it does; or why not. */
export function suppressCommand(scene: Scene, id: string): { ok: true; command: Command; on: boolean } | { ok: false; why: string } {
  const why = suppressRefusal(scene, id);
  if (why) return { ok: false, why };
  const on = !isSuppressed(scene.steps.find((x) => x.id === id));
  return { ok: true, command: { type: "suppressStep", id, on }, on };
}

/**
 * What is added to the reason of a step that could not be made while a step before it is suppressed: the kernel says only what it missed (an edge, a face, a body), not that a suppressed step would have made
 * it. `names` are the suppressed steps before it, as their rows name them. Nothing is added when none is.
 */
export const afterSuppressed = (why: string, names: readonly string[]): string =>
  names.length ? (names.length === 1
    ? `${why}. ${names[0]}, before it, is suppressed: this step may need what it made, and is made again when it is unsuppressed`
    : `${why}. Steps before it are suppressed (${names.join(", ")}): this step may need what they made, and is made again when they are unsuppressed`) : why;

/** What is said when a step is suppressed or unsuppressed: its name, and how many later steps could not be made without it (those the change newly left unable to be made). */
export function suppressSaid(name: string, on: boolean, broke: number): string {
  if (!on) return `${name} is unsuppressed: the model is made with it again`;
  if (!broke) return `${name} is suppressed: the model is made without it`;
  return broke === 1
    ? `${name} is suppressed: the model is made without it. 1 later step could not be made without it: it is marked in the History list and comes back when this step is unsuppressed`
    : `${name} is suppressed: the model is made without it. ${broke} later steps could not be made without it: they are marked in the History list and come back when this step is unsuppressed`;
}
