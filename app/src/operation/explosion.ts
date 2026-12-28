// An explosion (`dec_feature_assembly_aids`, `in_3892`, `in_3893`): the bodies really moved apart by Move steps, worked on where they stand, and moved back by as much. Nothing new for the kernel: the steps are
// ordinary moves, told apart by a number of theirs: `apart` (the explosion it is one of), `back` (the reassembly of that explosion), `room` (a move made on its own while apart that is to come back with it).
// Pure: scenes in, plain data out.
import type { Scene, Step } from "./scene.ts";
import { isSuppressed } from "./scene.ts";

/** The explosion a step is a move of, or null. */
export const explosionOf = (st: Step): string | null => (typeof st.params.apart === "string" ? st.params.apart : null);
/** Whether a step is one of the Explode or the Reassemble steps. */
export const isExplosionStep = (st: Step): boolean => typeof st.params.apart === "string" || typeof st.params.back === "string";

/** The explosion whose bodies are apart now (made and not yet reassembled), or null. A suppressed step counts for nothing. */
export function openExplosion(scene: Scene): string | null {
  const made = scene.steps.filter((st) => !isSuppressed(st));
  const closed = new Set(made.flatMap((st) => (typeof st.params.back === "string" ? [st.params.back] : [])));
  return made.map(explosionOf).filter((id): id is string => id !== null && !closed.has(id)).at(-1) ?? null;
}

/** The steps that are one row of the History with `st`: those of the same Explode, or of the same Reassemble. */
export function explosionMates(scene: Scene, st: Step): string[] | null {
  const key = typeof st.params.apart === "string" ? "apart" : typeof st.params.back === "string" ? "back" : null;
  return key ? scene.steps.filter((x) => x.params[key] === st.params[key]).map((x) => x.id) : null;
}

/**
 * Why an Explode or Reassemble row cannot be taken out, suppressed or moved, or null: the steps after it were made with the bodies standing where it put them.
 */
export function whyExplosionHeld(scene: Scene, id: string): string | null {
  const st = scene.steps.find((x) => x.id === id), mates = st && explosionMates(scene, st);
  if (!mates) return null;
  const last = Math.max(...mates.map((m) => scene.steps.findIndex((x) => x.id === m)));
  return last < scene.steps.length - 1 ? "take out the steps after it first: they were made where the bodies stood then" : null;
}

/** A body of one of an explosion's Move steps, and how far that step moved it. */
export const movedBy = (st: Step): [number, number, number] => [Number(st.params.vx) || 0, Number(st.params.vy) || 0, Number(st.params.vz) || 0];

/** Moves made on their own while apart (not yet counted as part of the explosion) by the steps `ids`: what the person is warned of. */
export function movedAlone(scene: Scene, ids: readonly string[]): Step[] {
  const open = openExplosion(scene);
  if (!open) return [];
  const members = new Set(scene.steps.flatMap((st) => (st.params.apart === open ? [String(st.params.body)] : [])));
  return scene.steps.filter((st) => ids.includes(st.id) && (st.type === "move" || st.type === "rotate") && typeof st.params.body === "string" && members.has(st.params.body) && !isExplosionStep(st) && st.params.room === undefined);
}
