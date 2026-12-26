// A body is linked to its sketch or not, per extrusion (`dec_sketch_body_link`, `in_2862`). Unlinked: the step keeps the sketch figures it was made from (`frozen`) and is made of those, so an edit of the
// sketch never changes the body. Linked: the step is made of the sketch as it is now. A step of a file made before has no mark and is linked. A new extrusion starts unlinked.
import type { Scene, Step } from "../operation/scene.ts";
import { isLinked, figureRefs } from "../operation/scene.ts";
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
  kept: "Un-linked. The body is kept as it was last made",
  rejoined: "The redrawn line is part of the extrusion again",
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

/**
 * Whether a body part's lasting name is the round wall the extrusion made of that circle (`wall`: `x_<step>:side:<circle>`). The kernel makes a whole round wall as two halves, `side:<circle>` and
 * `side:<circle>#1`, which are one wall (`compiler/body.ts` reads them so); a later step that makes the two one face (a hole cut in the top) leaves it the name of either half, and the second half's is
 * the `#1` (`in_2997`, row 17 of `docs/reviews/modelling_session_2026-12-17.md`: Unlink looked for the exact name and gave the body no diameter lock). The rank is the only thing taken off.
 */
const isWallNamed = (stable: string | undefined, wall: string): boolean => stable !== undefined && (stable === wall || stable.replace(/#\d+$/, "") === wall);

/** The locked diameters a body keeps on the round walls of this extrusion (relations on the wall, found by its lasting name `x_<step>:side:<circle>`, `in_2936`), with the circle each is the wall of. */
function wallDiameters(scene: Scene, st: Step): { rel: Scene["relations"][number]; circle: Extract<Scene["parts"][string], { kind: "circle" }> }[] {
  const out: { rel: Scene["relations"][number]; circle: Extract<Scene["parts"][string], { kind: "circle" }> }[] = [];
  for (const ref of figureRefs(st)) {
    const circle = scene.parts[ref];
    if (circle?.kind !== "circle") continue;
    const name = `x_${st.id}:side:${ref}`;
    const rel = scene.relations.find((r) => r.kind === "diameter" && r.parts.length === 1 && r.value !== undefined && r.locked !== false && (isWallNamed(r.anchors?.[r.parts[0]!]?.name, name) || isWallNamed((scene.parts[r.parts[0]!] as { stable?: string } | undefined)?.stable, name)));
    if (rel) out.push({ rel, circle });
  }
  return out;
}

/** Unlink: the figures the body is made of now are kept, and the body does not change; the body gets the sketch's locked diameters as its own, on its round walls. Link: the body is made from the sketch as it is now (the steps after it are kept); a diameter lock of the body that the sketch's circle does not have is a violation (`offer`). Null when it cannot be done, with why. */
export function linkCommand(scene: Scene, id: string, on: boolean, force = false, /** for Unlink of a step that cannot be made now: the figures it was last made of (`relinkline.ts`) */ lastMade?: () => string | undefined): { cmd: Command; dropped?: number; kept?: true } | { why: string; offer?: { victims: string[]; retry: Command } } {
  const st: Step | undefined = scene.steps.find((x) => x.id === id);
  if (!st || st.type !== "extrude") return { why: "that is not an extrusion" };
  if (on === isLinked(st)) return { why: on ? "it is linked already" : "it is not linked already" };
  if (on) {
    const missing = st.parts.filter((r) => !scene.parts[r]);
    if (missing.length) return { why: missing.every((r) => r.startsWith("d/") && !r.includes("@")) ? "a line of its sketch is gone: draw it again in the same place, then link" : "its sketch is gone, so there is nothing to link" };
    // the sketch wins (`in_2913`): a linked body is exactly what its sketch says, so the pulls of its round wall that were stacked on the extrusion while it was not linked are taken out; the wall is then the circle's, and its number has one home
    const stacked = stackedWallPulls(scene, id);
    // the body's diameter locks on its walls (`in_2936`) go back to the sketch: one that still says the circle's size is merged into the circle's own lock (made if the circle has none); one that says another size would be broken by the rebuild, which is a violation like any other: refused, the constraint flashing, a button deleting it and going on
    const made: Command[] = [], merged: Command[] = [], broken: { id: string; held: number; sketch: number }[] = [];
    for (const { rel, circle } of wallDiameters(scene, st)) {
      if (Math.abs(rel.value! - 2 * circle.radius) >= 1e-6) { broken.push({ id: rel.id, held: rel.value!, sketch: 2 * circle.radius }); continue; }
      merged.push({ type: "removeRelation", id: rel.id });
      if (!scene.relations.some((r) => (r.kind === "diameter" || r.kind === "radius") && r.parts.length === 1 && r.parts[0] === circle.ref && r.locked !== false)) made.push({ type: "addRelation", relation: { id: formatId("r", scene.counter + 1 + made.length), kind: "diameter", parts: [circle.ref], value: Math.round(2 * circle.radius * 1e6) / 1e6, locked: true } });
    }
    const link: Command = { type: "setStepParams", id, params: { linked: 1, frozen: "" } };
    if (broken.length && !force) {
      const words = broken.map((b) => `${lengthSetText(b.held)} ${unitName("mm")}, the sketch's circle is ${lengthSetText(b.sketch)} ${unitName("mm")}`).join("; ");
      const retry = linkCommand(scene, id, true, true);
      return "cmd" in retry ? { why: `linking would break the body's diameter lock (${words}): the sketch wins`, offer: { victims: broken.map((b) => b.id), retry: retry.cmd } } : retry;
    }
    const rest: Command[] = [...stacked.map((x): Command => ({ type: "removeStep", id: x.id })), ...merged, ...made];
    return rest.length ? { cmd: { type: "batch", commands: [link, ...rest] }, ...(stacked.length ? { dropped: stacked.length } : {}) } : { cmd: link };
  }
  const made = frozenFigures(scene, [id])[id];
  const kept = made ?? lastMade?.();
  if (!kept) return { why: "the step cannot be made now, so its figures cannot be kept" };
  // the body takes the sketch's locked diameters as its own (`in_2913`, `in_2936`): a diameter relation on the round wall the circle made, at the size it holds now, found again by the wall's lasting name
  const added: Command[] = [];
  for (const ref of figureRefs(st)) {
    const circle = scene.parts[ref];
    if (circle?.kind !== "circle") continue;
    if (!scene.relations.some((r) => r.kind === "diameter" && r.parts.length === 1 && r.parts[0] === ref && r.locked !== false)) continue;
    const name = `x_${id}:side:${ref}`;
    const wall = Object.values(scene.parts).find((p) => p.origin === "body" && isWallNamed((p as { stable?: string }).stable, name));
    if (wall && !scene.relations.some((r) => r.kind === "diameter" && r.parts[0] === wall.ref)) added.push({ type: "addRelation", relation: { id: formatId("r", scene.counter + 1 + added.length), kind: "diameter", parts: [wall.ref], value: Math.round(2 * circle.radius * 1e6) / 1e6, locked: true } });
  }
  const unlink: Command = { type: "setStepParams", id, params: { linked: 0, frozen: kept } };
  return { cmd: added.length ? { type: "batch", commands: [unlink, ...added] } : unlink, ...(made ? {} : { kept: true as const }) };
}

/** The pulls of a round wall of this extrusion that stand as steps of their own on top of it (a `pushPull` of the wall the extrusion's circle made, found by the wall's lasting name): what a body that is not linked to its sketch has instead of the sketch's number. */
function stackedWallPulls(scene: Scene, id: string): Step[] {
  const mine = `x_${id}:side:`;
  return scene.steps.filter((x) => x.type === "pushPull" && x.params.cax !== undefined && typeof x.params.fname === "string" && x.params.fname.startsWith(mine));
}

/** The bar's words after a Link: the standing words, and what was dropped for the body to match its sketch. */
export const linkedWords = (dropped: number): string => (dropped ? (dropped === 1 ? `${LINK_WORDS.linked}. The body now follows the sketch: 1 wall pull stacked on it was dropped (Undo brings it back)` : `${LINK_WORDS.linked}. The body now follows the sketch: ${dropped} wall pulls stacked on it were dropped (Undo brings them back)`) : LINK_WORDS.linked);

/** What the bar says of a side of a linked body whose sketch line other linked bodies share (`in_3035`): they change with it; the bar offers Unlink beside it. */
export const sharedSideNote = (others: number): string => (others === 1 ? "This side follows the sketch, and 1 other linked body is made from the same line: it changes with it. Unlink to pull this body alone" : `This side follows the sketch, and ${others} other linked bodies are made from the same line: they change with it. Unlink to pull this body alone`);

/** What the bar says after a linked wall was pulled when the same sketch circle also makes other linked bodies: they change with it (`in_2913`, rule 12). It says so and asks nothing. Null when the pull was not of a circle's wall or nothing else shares the circle. */
export function sharedCircleNote(scene: Scene, edit: { kind: string; circle?: string } | undefined): string | null {
  if (edit?.kind !== "radius" || !edit.circle) return null;
  const others = scene.steps.filter((x) => x.type === "extrude" && isLinked(x) && figureRefs(x).includes(edit.circle as never)).length - 1;
  return others > 0 ? (others === 1 ? "The same sketch circle also makes 1 other linked body: it changes with it (Unlink one of them to keep its size)" : `The same sketch circle also makes ${others} other linked bodies: they change with it (Unlink one of them to keep its size)`) : null;
}
