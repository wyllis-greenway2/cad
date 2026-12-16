// A body is linked to its sketch or not, per extrusion (`dec_sketch_body_link`, `in_2862`). Unlinked: the step keeps the sketch figures it was made from (`frozen`) and is made of those, so an edit of the
// sketch never changes the body. Linked: the step is made of the sketch as it is now. A step of a file made before has no mark and is linked. A new extrusion starts unlinked.
import type { Scene, Step } from "../operation/scene.ts";
import { isLinked, figureRefs, wallLocksOf } from "../operation/scene.ts";
import { formatId } from "../shared/ref.ts";
import { lengthSetText, unitName } from "../shared/units.ts";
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
export function linkCommand(scene: Scene, id: string, on: boolean, force = false): { cmd: Command; dropped?: number; letGo?: number } | { why: string; offer?: { victims: string[]; retry: Command } } {
  const st: Step | undefined = scene.steps.find((x) => x.id === id);
  if (!st || st.type !== "extrude") return { why: "that is not an extrusion" };
  if (on === isLinked(st)) return { why: on ? "it is linked already" : "it is not linked already" };
  if (on) {
    const missing = st.parts.some((r) => !scene.parts[r]);
    if (missing) return { why: "its sketch is gone, so there is nothing to link" };
    // the sketch wins (`in_2913`): a linked body is exactly what its sketch says, so the pulls of its round wall that were stacked on the extrusion while it was not linked are taken out; the wall is then the circle's, and its number has one home
    const stacked = stackedWallPulls(scene, id);
    // the body's own locks of its walls (`wallLocks`, made at Unlink) go back to the sketch: one that still says the circle's size becomes the circle's locked diameter (unless the circle holds one already), one that says another size is let go, the sketch wins (`in_2913`)
    const locks = wallLocksOf(st);
    const made: Command[] = [];
    let letGo = 0;
    const broken: { name: string; held: number; sketch: number | null }[] = [];
    for (const [name, diameter] of Object.entries(locks)) {
      const circle = scene.parts[name.slice(name.indexOf(":side:") + 6) as never];
      if (circle?.kind !== "circle" || !(Math.abs(2 * circle.radius - diameter) < 1e-6)) { letGo++; broken.push({ name, held: diameter, sketch: circle?.kind === "circle" ? 2 * circle.radius : null }); continue; }
      if (!scene.relations.some((r) => (r.kind === "diameter" || r.kind === "radius") && r.parts.length === 1 && r.parts[0] === circle.ref && r.locked !== false)) made.push({ type: "addRelation", relation: { id: formatId("r", scene.counter + 1 + made.length), kind: "diameter", parts: [circle.ref], value: diameter, locked: true } });
    }
    const link: Command = { type: "setStepParams", id, params: { linked: 1, frozen: "", ...(Object.keys(locks).length ? { wallLocks: "" } : {}) } };
    if (broken.length && !force) { // a lock of the body that the sketch's size would break: the app's one way of saying so, the constraint named and a button that deletes it and goes on (`in_2923`, `in_2925`)
      const words = broken.map((b) => `${lengthSetText(b.held)} ${unitName("mm")}${b.sketch === null ? "" : ` (the sketch's circle is ${lengthSetText(b.sketch)} ${unitName("mm")})`}`).join(", ");
      const retry = linkCommand(scene, id, true, true);
      return "cmd" in retry ? { why: `linking would break the body's lock of its wall at ${words}: the sketch wins`, offer: { victims: broken.map((b) => `wall:${id}:${b.name}`), retry: retry.cmd } } : retry;
    }
    const rest: Command[] = [...stacked.map((x): Command => ({ type: "removeStep", id: x.id })), ...made];
    return rest.length ? { cmd: { type: "batch", commands: [link, ...rest] }, ...(stacked.length ? { dropped: stacked.length } : {}), ...(letGo ? { letGo } : {}) } : { cmd: link };
  }
  const kept = frozenFigures(scene, [id])[id];
  if (!kept) return { why: "the step cannot be made now, so its figures cannot be kept" };
  // the body inherits the sketch's locks on its walls (`in_2913`): a locked diameter or radius of a circle the step is made from is kept by the body, under the wall's lasting name, at the size it holds now
  const inherited: Record<string, number> = {};
  for (const ref of figureRefs(st)) {
    const circle = scene.parts[ref];
    if (circle?.kind !== "circle") continue;
    const rel = scene.relations.find((r) => (r.kind === "diameter" || r.kind === "radius") && r.parts.length === 1 && r.parts[0] === ref && r.locked !== false);
    if (rel) inherited[`x_${id}:side:${ref}`] = Math.round(2 * circle.radius * 1e6) / 1e6;
  }
  return { cmd: { type: "setStepParams", id, params: { linked: 0, frozen: kept, ...(Object.keys(inherited).length ? { wallLocks: JSON.stringify(inherited) } : {}) } } };
}

/** The pulls of a round wall of this extrusion that stand as steps of their own on top of it (a `pushPull` of the wall the extrusion's circle made, found by the wall's lasting name): what a body that is not linked to its sketch has instead of the sketch's number. */
export function stackedWallPulls(scene: Scene, id: string): Step[] {
  const mine = `x_${id}:side:`;
  return scene.steps.filter((x) => x.type === "pushPull" && x.params.cax !== undefined && typeof x.params.fname === "string" && x.params.fname.startsWith(mine));
}

/** The bar's words after a Link: the standing words, and what was dropped for the body to match its sketch. */
export const linkedWords = (dropped: number, letGo = 0): string => linkedBase(dropped) + (letGo ? ` ${letGo} lock${letGo === 1 ? "" : "s"} of the body with another size ${letGo === 1 ? "was" : "were"} let go: the sketch wins` : "");
const linkedBase = (dropped: number): string => (dropped ? `${LINK_WORDS.linked}. The body now follows the sketch: ${dropped} wall pull${dropped === 1 ? "" : "s"} stacked on it ${dropped === 1 ? "was" : "were"} dropped (Undo brings ${dropped === 1 ? "it" : "them"} back)` : LINK_WORDS.linked);

/** What the bar says after a linked wall was pulled when the same sketch circle also makes other linked bodies: they change with it (`in_2913`, rule 12). It says so and asks nothing. Null when the pull was not of a circle's wall or nothing else shares the circle. */
export function sharedCircleNote(scene: Scene, edit: { kind: string; circle?: string } | undefined): string | null {
  if (edit?.kind !== "radius" || !edit.circle) return null;
  const others = scene.steps.filter((x) => x.type === "extrude" && isLinked(x) && figureRefs(x).includes(edit.circle as never)).length - 1;
  return others > 0 ? `The same sketch circle also makes ${others} other linked ${others === 1 ? "body" : "bodies"}: ${others === 1 ? "it changes" : "they change"} with it (Unlink one of them to keep its size)` : null;
}
