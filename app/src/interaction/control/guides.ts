// The two guides' constraints made by themselves (`dec_auto_constraint_toggles`, `in_2706`: "yes add the two toggles"): a point put on the dashed guide level or upright with another point is kept there,
// "Same height" or "Same position across", when its switch in Settings is on (both off by default). Made inside the step that put the point there (the figure's own command, the drag's own batch), never as a step
// after it: the callers put the commands found here into that one command. Pure but for reading the settings.
import type { Ref } from "../../shared/ref.ts";
import type { Command } from "../../operation/commands.ts";
import type { Session } from "../session.ts";
import { run, scene as sceneOf } from "../session.ts";
import { nextId } from "../../operation/scene.ts";
import { settings } from "../../shared/settings.ts";
import { guideSnaps } from "../suggest.ts";
import { madeItself } from "../snapmap.ts";

/** Whether either guide is set to make its constraint (so that nothing is looked for when neither is: the default). */
export const guidesOn = (): boolean => settings.sketch.autoConstraints.sameHeight || settings.sketch.autoConstraints.sameAcross;

/**
 * The constraints of the guides the corners were put on, for the kinds that are switched on. `placed`: the session with the points where the click or the drag put them (made by the caller without a refusal; nothing of this made yet);
 * `corners`, `others`: as `guideSnaps` takes them (the corners the click made or the drag moved, and which other corners count). Each is tried on `placed` as its bubble would make it, one after another, so
 * the rules of every constraint hold (`run`): one that is already made, that the other constraints already make true, or that cannot be made without breaking others is left out (it stays the offer it was), never forced.
 * Returns the commands to put after the placing ones in the one command, and their kinds.
 */
export function guidesMade(placed: Session, corners: readonly Ref[], others: (ref: Ref) => boolean): { commands: Command[]; kinds: string[] } {
  const out: { commands: Command[]; kinds: string[] } = { commands: [], kinds: [] };
  if (!guidesOn() || !corners.length) return out;
  let cur = placed;
  for (const sn of guideSnaps(sceneOf(placed), corners, others)) {
    if (!madeItself(settings.sketch.autoConstraints, sn)) continue;
    const c: Command = { type: "addRelation", relation: { id: nextId(sceneOf(cur), "r"), kind: sn.kind, parts: sn.parts } };
    const tried = run(cur, c);
    if (tried.message || tried.history.commands.length <= cur.history.commands.length) continue;
    cur = tried;
    out.commands.push(c);
    out.kinds.push(sn.kind);
  }
  return out;
}
