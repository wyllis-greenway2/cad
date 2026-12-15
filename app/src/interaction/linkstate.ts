// A body is linked to its sketch or not, per extrusion (`dec_sketch_body_link`, `in_2862`). Unlinked: the step keeps the sketch figures it was made from (`frozen`) and is made of those, so an edit of the
// sketch never changes the body. Linked: the step is made of the sketch as it is now. A step of a file made before has no mark and is linked. A new extrusion starts unlinked.
import type { Scene, Step } from "../operation/scene.ts";
import { isLinked } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { apply } from "../operation/commands.ts";
import { frozenFigures } from "./engine.ts";

/** The words of the bar after an extrusion, a Link and an Unlink (`in_2862`, as the human asked for them). */
export const LINK_WORDS = {
  fresh: "Sketch and body fully independent, edits do not inform each other",
  linked: "Linked. Edits to body or sketch inform each other",
  unlinked: "Un-linked. Sketch and body fully independent, edits do not inform each other",
} as const;

/** Whether a command can leave an unlinked extrusion without the figures it is made of: one that adds it, or a stretch of the body (its sketch is stretched and the kept figures no longer fit). */
const mayNeedFigures = (c: Command): boolean => (c.type === "addStep" && c.step.type === "extrude" && Number(c.step.params.linked) === 0 && !c.step.params.frozen) || c.type === "stretch" || (c.type === "batch" && c.commands.some(mayNeedFigures));

/** A command that adds extrusions that start unlinked, or leaves one without its figures (a stretch), with the figures each one is made of kept in the same command, so they are one step in the history. Anything else is returned as it came. */
export function freezeNew(scene: Scene, c: Command): Command {
  if (!mayNeedFigures(c)) return c;
  const next = apply(scene, c);
  if (!next.ok) return c;
  const ids = next.value.steps.filter((st) => st.type === "extrude" && Number(st.params.linked) === 0 && !st.params.frozen).map((st) => st.id);
  if (!ids.length) return c;
  const kept = frozenFigures(next.value, ids);
  const sets: Command[] = ids.filter((id) => kept[id]).map((id) => ({ type: "setStepParams", id, params: { frozen: kept[id]! } }));
  return sets.length ? { type: "batch", commands: [c, ...sets] } : c;
}

/** Unlink: the figures the body is made of now are kept, and the body does not change. Link: the body is made from the sketch as it is now (the steps after it are kept). Null when it cannot be done, with why. */
export function linkCommand(scene: Scene, id: string, on: boolean): { cmd: Command } | { why: string } {
  const st: Step | undefined = scene.steps.find((x) => x.id === id);
  if (!st || st.type !== "extrude") return { why: "that is not an extrusion" };
  if (on === isLinked(st)) return { why: on ? "it is linked already" : "it is not linked already" };
  if (on) {
    const missing = st.parts.some((r) => !scene.parts[r]);
    return missing ? { why: "the sketch it was made from is gone, so there is nothing to link it to" } : { cmd: { type: "setStepParams", id, params: { linked: 1, frozen: "" } } };
  }
  const kept = frozenFigures(scene, [id])[id];
  return kept ? { cmd: { type: "setStepParams", id, params: { linked: 0, frozen: kept } } } : { why: "the step cannot be made now, so its figures cannot be kept" };
}
