// The two guides' constraints made by themselves (`dec_auto_constraint_toggles`, `in_2706`: "yes add the two toggles"): a point put on the dashed guide level or upright with another point is kept there,
// "Same height" or "Same position across", when its switch in Settings is on (both off by default). Made inside the step that put the point there (the figure's own command, the drag's own batch), never as a step
// after it: the callers put the commands found here into that one command. Only for a point the pointer itself put on a guide that was on the screen, and only after the constraints of the other switches.
// Pure but for reading the settings.
import type { Ref } from "../../shared/ref.ts";
import type { Command } from "../../operation/commands.ts";
import type { Session } from "../session.ts";
import { run, scene as sceneOf } from "../session.ts";
import { nextId } from "../../operation/scene.ts";
import { settings } from "../../shared/settings.ts";
import { guideSnaps } from "../suggest.ts";
import { madeItself, GUIDE_SNAPS } from "../snapmap.ts";
import { live } from "../../operation/ownership.ts";
import { localOf } from "../../operation/part.ts";
import { dist } from "../../math/vec.ts";
import type { Vec3 } from "../../math/vec.ts";

/** Whether either guide is set to make its constraint (so that nothing is looked for when neither is: the default). */
export const guidesOn = (): boolean => settings.sketch.autoConstraints.sameHeight || settings.sketch.autoConstraints.sameAcross;

/**
 * The constraints of the guides the corners were put on, for the kinds that are switched on. `placed`: the session with the points where the click or the drag put them and with every other constraint of that click or
 * drag made already (the kinds of the other switches come first, so a guide gives way to them and never makes one of them "already true": after review of `in_2706`); nothing of the guides made yet.
 * `corners`, `others`: as `guideSnaps` takes them (the corners the pointer itself put where they are, and which other corners count: the callers pass only corners that are shown, as the dashed guide is drawn
 * only to those). Each is tried on `placed` as its bubble would make it, one after another, so the rules of every constraint hold (`run`): one that is already made, that the other constraints already make true,
 * or that cannot be made without breaking others is left out (it stays the offer it was), never forced.
 * Left out too (the AI's choice, for the owner): a guide along a line of the corner's own that is level or upright and not yet held so. That level is the line's own Horizontal (or Vertical), which has its own
 * switch and its own offer; made as Same height to a third point it would leave the Horizontal offer answering "already true".
 * Returns the commands to put with the placing ones in the one command, and their kinds.
 */
export function guidesMade(placed: Session, corners: readonly Ref[], others: (ref: Ref) => boolean): { commands: Command[]; kinds: string[] } {
  const out: { commands: Command[]; kinds: string[] } = { commands: [], kinds: [] };
  if (!guidesOn() || !corners.length) return out;
  let cur = placed;
  for (const sn of guideSnaps(sceneOf(placed), corners, others)) {
    if (!madeItself(settings.sketch.autoConstraints, sn)) continue;
    if (ownLineFree(cur, sn)) continue;
    const c: Command = { type: "addRelation", relation: { id: nextId(sceneOf(cur), "r"), kind: sn.kind, parts: sn.parts } };
    const tried = run(cur, c);
    if (tried.message || tried.history.commands.length <= cur.history.commands.length) continue;
    cur = tried;
    out.commands.push(c);
    out.kinds.push(sn.kind);
  }
  return out;
}
/** Whether the corner of a guide's snap ends a line of its own that lies along the guide (level for Same height, upright for Same position across) and could still be made Horizontal (or Vertical): asked as its bubble would ask. */
function ownLineFree(s: Session, sn: { kind: string; parts: readonly Ref[] }): boolean {
  const scene = sceneOf(s), c = scene.parts[sn.parts[0]!];
  const pl = c?.kind === "corner" && c.plane ? scene.parts[c.plane] : undefined;
  if (c?.kind !== "corner" || pl?.kind !== "plane") return false;
  const level = sn.kind === GUIDE_SNAPS.level, [cx, cy] = localOf(pl, c.at);
  for (const l of Object.values(scene.parts)) {
    if (l.kind !== "line" || l.derived || l.center || (l.a !== c.ref && l.b !== c.ref)) continue; // (a straight line of the corner's own; an arc is never level)
    const e = scene.parts[l.a === c.ref ? l.b : l.a];
    if (e?.kind !== "corner") continue;
    const [ex, ey] = localOf(pl, e.at);
    if (Math.abs(level ? ey - cy : ex - cx) >= ALONG) continue;
    if (!run(s, { type: "addRelation", relation: { id: nextId(scene, "r"), kind: level ? "horizontal" : "vertical", parts: [l.ref] } }).message) return true;
  }
  return false;
}
/** How near two coordinates are to count as the same (as `guideSnaps` and the dashed guide count them, `tools.ts`). */
const ALONG = 1e-6;

/**
 * A click that put points with a tool, with the guides' constraints in the figure's own command (`in_2706`: one step, one undo). `plain`: what the click made without them, everything else of the click made
 * (`before`: the session it began from); `points`: where the clicks of this figure put the pointer (each was taken by the snap, so one exactly level or upright with a shown corner had the dashed guide on
 * the screen; a corner the figure made anywhere else, from a typed size or as a rectangle's other corners, was not put on a guide by anyone); `again`: the same click made over with the guides' commands in
 * the figure's command. Only corners that were there before and are shown count (what is hidden is not snapped to, and has no guide). If the click made over is not the plain one with the guides added (a refusal,
 * a constraint of the other kinds lost), the plain one stands and the guides stay offers.
 */
export function clickedOntoGuides<T extends { session: Session }>(before: Session, plain: T, points: readonly Vec3[], again: (guides: Command[]) => T): T {
  if (!guidesOn() || plain.session.message || plain.session.history.commands.length <= before.history.commands.length) return plain;
  const was = sceneOf(before).parts, now = sceneOf(plain.session), shown = live(now).parts;
  const corners = Object.values(now.parts).filter((q) => q.kind === "corner" && !(q.ref in was) && points.some((p) => dist(q.at, p) < ALONG)).map((q) => q.ref);
  const guides = guidesMade(plain.session, corners, (r) => r in was && r in shown);
  if (!guides.commands.length) return plain;
  const both = again(guides.commands), made = sceneOf(both.session).relations;
  const whole = !both.session.message && both.session.history.commands.length === plain.session.history.commands.length && made.length === now.relations.length + guides.commands.length
    && guides.commands.every((g) => g.type === "addRelation" && made.some((r) => r.id === g.relation.id));
  return whole ? both : plain;
}
/** Which corners count for a dragged corner's guides: the ones that are shown (`live`: what is hidden is not snapped to and has no guide). */
export const shownCorners = (s: Session): ((ref: Ref) => boolean) => { const shown = live(sceneOf(s)).parts; return (r) => r in shown; };
