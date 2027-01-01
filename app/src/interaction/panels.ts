// The two lists the ⋯ menu opens (`in_132`): the bodies (with their names) and the history of building steps. Pure: derived from the scene; the UI draws them.
import { explosionMates, isExplosionStep } from "../operation/explosion.ts";
import { fitLines, fitList, type FitList, type FitState } from "./fits.ts";
import { hiddenRefsOf } from "../operation/commands.ts";
import { lengthText, lengthWithUnit } from "../shared/units.ts";
import { roundedText, angleText, angleWithUnit } from "../shared/numbers.ts";
import { settings } from "../shared/settings.ts";
import type { Ref } from "../shared/ref.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { glueOf } from "../operation/glue.ts";
import { sketchesOfStep, sketchOfSelection, sketchShown, sketchIdOf, toolSketchIds } from "../operation/ownership.ts";
import { figuresOf, usesFigures, figureRefs, isSuppressed, isLinked, stepWay, formulaShown } from "../operation/scene.ts";
import { afterSuppressed, suppressRefusal } from "./suppress.ts";
import { evaluateAll } from "../operation/parameters.ts";
import { kindsOf, paramType, pendingNames, type ParamType } from "../operation/paramtypes.ts";
import { alignWords } from "../operation/aligntable.ts";
import { keptThrough } from "../operation/throughcut.ts";
import { featureOf } from "../operation/featurerepeat.ts";
import { ROWS } from "./rows.ts";
import { actionsFor } from "./actions.ts";
import { CONSTRAINT_ENTRIES } from "./constraintlist.ts";
import type { MateMode } from "../operation/mates.ts";
import { bodyPart, mateModeOf, mateStatus } from "../operation/mates.ts";
import { mateDoubtWords } from "./matewords.ts";
import { measureReport } from "./measure.ts";
import { sketchNumberOf, sketchLabel, isCutSketch } from "../operation/sketchnames.ts";
export { sketchLabel };
import { bodyLabel } from "../operation/bodynames.ts";
import type { History } from "../operation/history.ts";
import { movesSteps } from "../operation/history.ts";
import type { Group } from "../operation/groups.ts";
import { groupsOf, membersOf, parentOf } from "../operation/groups.ts";
import { hardOverlaps, overlapBlame, hardNames } from "./hard.ts";
import { doctorData } from "./doctormesh.ts";
import { SOLIDS, type SolidShape } from "../operation/solidshapes.ts";

export type PanelKind = "bodies" | "history" | "sketches" | "groups" | "parameters" | "constraints" | "measure" | "fits";
/** The lists that are the parts of the one Model panel, in the order of its tabs (`dec_model_panel`). */
/** The two filters of the History list (`in_1986`): with neither on it shows every step; Bodies and Sketches show only those. */
const FILTERS: readonly { id: PanelKind; label: string; /** under the "…" button, not a tab of its own */ more?: true }[] = [{ id: "history", label: "History" }, { id: "sketches", label: "Sketches" }, { id: "bodies", label: "Bodies" }, { id: "parameters", label: "Params", more: true }, { id: "groups", label: "Groups", more: true }, { id: "fits", label: "Clearances", more: true }];
export interface PanelRow { /** the row is a cut of the Part cutter, not a sketch: its buttons say so */ cut?: true; /** an imported mesh: the row has the file doctor's button (`dec_mesh_restore`) */ doctor?: true; /** a step made by a scan: its pencil opens the scan again (`dec_scan_reopen`) */ scan?: true; /** the step a sketch's or a body's row links and unlinks: its own id is not the step's (`in_3191`) */ linkStep?: string; /** a body in view while others are isolated away: the row has the Exit Isolation button (`in_3093`) */ unisolate?: true; /** a step's row that can be dragged to another place in the list (`dec_feature_history_rows`, `in_2705`): at the last step of the history, where the whole list is the model */ move?: boolean; /** a step that is suppressed (`dec_feature_history_rows`, `in_2704`): it is in the list, dimmed and struck through, and the model is made without it */ suppressed?: boolean; /** a step's row has the suppress icon: the step can be suppressed, or unsuppressed, here */ suppress?: boolean; /** an extrusion's sketch row: the link icon, lit when the body is linked to its sketch (`dec_sketch_body_link`) */ link?: boolean; linked?: boolean; /** a step's row: the one face or edge selected in the view was made by this step (`dec_feature_face_to_step`). It is shown, not chosen: Delete does not take it */ made?: boolean; id: string; label: string; /** selected (a body) */ active: boolean; /** can be taken out (a step) */ removable: boolean; /** a repeat of the body: it can be opened again to change its numbers (`in_257`) */ edit?: boolean; /** a step with no number to change that its pencil opens again as it was made: a Subtract or an Intersect with its plus and minus bubbles (`in_2705`, `dec_boolean_cut`). The words the pencil says */ reopen?: string; /** why this step could not be made, when it could not (it is shown in red) */ error?: string; /** why it is not sure which face or edge a step that was made (a sketch) means (it is shown in amber with a "?") */ unsure?: string; /** an unsure step or sketch: the row has the "Keep it" button (`keep.ts`) */ keep?: boolean; /** keeping it may move the body: a mate that puts itself back */ keepMoves?: true; /** a broken, left out or unsure step whose edges or face can be picked anew: the row has the button, and this is what it says under the pointer (`repick.ts`) */ repick?: string; /** an extrusion: its hidden sketch can be shown (`in_228`); true while it is shown */ sketch?: boolean; /** a sketch: its pencil opens it to be drawn in again (`in_1978`); true while it is open */ draw?: boolean; /** a body: its pencil opens the numbers of the step that made it (`in_1986`) */ numbers?: boolean; /** a body or a sketch: it can be given a name; what it is named under (`in_1994`) */ rename?: string; /** a body: the eye (`dec_hidden_bodies`): true when it is hidden, false when it is shown */ hidden?: boolean; /** a step that comes after the cursor (`dec_history_navigation`): faded, gone back to by choosing it */ future?: boolean; /** the step the cursor is at */ current?: boolean; /** the numbers of the step that can be changed (only at the last step), and whether they are open */ fields?: { key: string; label: string; value: number; /** the formula it is tied to */ expr?: string }[]; open?: boolean; /** a parameter (`dec_named_parameters`): its formula, and its value (`null` when the formula cannot be made, `error` says why); `length`: shown and typed in the units setting; `type`: what it is (null: not known yet); `pending`: typed in inches, not used yet */ param?: { name: string; expr: string; value: number | null; length?: true; type: ParamType | null; pending?: true }; /** a second, smaller line under the label (a sketch: its step, its body and its status) */ detail?: string; /** a sketch: choosing its row selects the sketch's drawn parts and shows it (`dec_model_panel`, `in_621`); the id of what is chosen */ pickId?: string; /** a row shown under the step that owns it (a sketch, a body, its constraints): what choosing it does */ child?: "select" | "sketch" | "pick"; /** a step that made one body, and that body, as one row (`in_2029`): the body, which its eye, its name and its being selected are about; the row's id is the step's */ body?: Ref }
export interface Panel { /** the clearance list's two drop downs and the numbers of the picked faces (`dec_clearance_tool`) */ fit?: FitList; kind: PanelKind; title: string; rows: PanelRow[]; /** the History: the cursor is at the last step (the numbers can be changed); else a line says where it is */ note?: string; /** buttons for the whole list (the Bodies list: select all and none, hide all and show all) */ actions?: { id: string; label: string; title: string }[]; /** the Measure tab: what the selection is, in numbers (`dec_measure_report`) */ sections?: { title: string; lines: { label: string; value: string }[] }[]; /** the History, before its last step: the switch that makes what is done go in at the cursor (`dec_insert_step`) */ insert?: { on: boolean }; /** the Model panel's tabs; the one that is open is `on` */ tabs?: { id: PanelKind; label: string; on: boolean; more?: true }[] }

/** A number of a row that is neither a length nor an angle (a scale): two places, whatever the Decimals choice. */
const n = (v: unknown): string => roundedText(Number(v));
/** A length of a step in the number system in use, with its unit (`in_661`). */
const len = (v: unknown): string => `${lengthWithUnit(Number(v))}`;
/** What a step says, in a few words. */
/** The step a command adds (the first, of a command made of several). */
const stepOfCommand = (c: { type: string; step?: unknown; commands?: readonly unknown[] }): Step | null => (c.type === "addStep" ? (c.step as Step) : c.type === "batch" ? ((c.commands ?? []) as { type: string }[]).map((x) => stepOfCommand(x)).find((x) => !!x) ?? null : null);
/** A turn or a move that an alignment made (`dec_body_alignment`, `in_2662`): it is named for the relation, as the bubble that made it is ("Align: touching"); every step of the one alignment says the same. */
const alignName = (st: Step): string | null => { const words = st.params.align !== undefined ? alignWords(Number(st.params.align)) : null; return words ? `Align: ${words}` : null; };
/** The number of a step after its name ("Fillet 2 mm"): what tells two of a kind apart in the list (`history-row-order-and-names`); nothing when the step has no number. */
const numberOf = (v: unknown, unit: string): string => { const n = Math.abs(Number(v)); return v !== undefined && v !== "" && Number.isFinite(n) && n > 0 ? (unit === "mm" ? ` ${len(n)}` /* (in the number system in use, as the fields and Measure are: "Fillet 0.25 in", not "Fillet 6.35 mm", `in_661`, `in_2689`, `precise-inch-mode-leftovers`; at the places of the Decimals choice, `dec_feature_tolerances_decimals`) */ : unit === "°" ? ` ${angleWithUnit(n)}` : ` ${roundedText(n)} ${unit}`) : ""; };
/** How far and along which axis a move went ("Move 60 mm Y"), so two moves in the list can be told apart (`in_2689`, `f360-move-arrows-no-xyz-fields`, `print-move-field-reads-zero`); nothing for a move along no one axis, or of what is drawn. */
const moveNumber = (st: Step): string => {
  const p = st.params;
  if (!st.parts.length || !st.parts.every((r) => r.startsWith("b/"))) return ""; // (a body's move is along the world's axes; a drawn part's is along its plane's own)
  const v = p.vx !== undefined || p.vy !== undefined || p.vz !== undefined ? [Number(p.vx ?? 0), Number(p.vy ?? 0), Number(p.vz ?? 0)] : [0, 1, 2].map((k) => (k === Number(p.axis ?? 0) ? Number(p.value ?? 0) : 0));
  const on = [0, 1, 2].filter((k) => Number.isFinite(v[k]!) && Math.abs(v[k]!) > 1e-9);
  if (on.length !== 1) return "";
  const k = on[0]!, num = numberOf(v[k], "mm"); // (numberOf reads the size only: a move the other way along the axis keeps its minus, "Move -90 mm X", as numbers are written everywhere, `roundedText`; it read "Move 90 mm X" for both)
  return `${v[k]! < 0 && num ? ` -${num.slice(1)}` : num} ${"XYZ"[k]}`;
};
export function stepLabel(st: Step): string {
  const p = st.params;
  if (typeof p.label === "string" && p.label) return p.label; // (a step that has a name of its own: the holes of the fastener tool, `inspect-fastener-holes-anonymous-history`)
  // only the name of the operation (`in_2198`): its numbers are in the pencil
  // the detailed display (`dec_detailed_display`, `in_2692`, `in_2694`): an extrude that cuts is named a cut, and the rows that had no amount carry theirs (a turn's angle, a scale's factor); only the words of the row change
  const detailed = settings.display.detailed;
  const cut = detailed && p.mode === "cut"; // (a revolve, a sweep and a loft carry the mode an extrude does, `session.ts`: each that cuts is named a cut, not the extrude alone)
  switch (st.type) {
    case "extrude": {
      if (p.slash !== undefined) return "Slash";
      // a cut that is kept through the body (`dec_feature_through_cut`, `in_2704`) is named so in the detailed display: its depth is not how far it goes any more, so the row says "through" in place of the number
      // (a cut that goes both ways and is through one way only keeps its number and says which it is)
      const kept = cut ? keptThrough(st) : { fwd: false, back: false };
      if (kept.fwd || kept.back) return Number(p.both ?? 0) !== 1 ? "Cut through" : kept.fwd && kept.back ? "Cut through both ways" : `Cut${numberOf(p.depth, "mm")}, through one way`;
      return `${cut ? "Cut" : "Extrude"}${numberOf(p.depth, "mm")}`;
    }
    case "hollow": return `Hollow${numberOf(p.thickness, "mm")}`;
    case "split": return Number(p.inplace) === 1 ? "Part cutter" : p.xs !== undefined ? "Split" : `Split${numberOf(p.depth, "mm")}`;
    case "sculpt": return "Sculpt";
    case "solid": return SOLIDS[String(p.shape) as SolidShape]?.label ?? "Solid";
    case "lip": {
      const joint = ({ hook: "Snap hooks", rail: "Sliding dovetail", finger: "Finger joint", dovetail: "Dovetail joint", mitre: "Mitre with spline", halflap: "Half-lap", scarf: "Scarf", fingerscarf: "Finger scarf" } as Record<string, string>)[String(p.kind)];
      return joint ?? (p.kind === "tongue" ? `Tongue and groove${numberOf(p.height, "mm")}` : p.kind === "pegs" ? `Pegs${numberOf(p.width, "mm")}` : p.kind === "pins" ? `Pins${numberOf(p.width, "mm")}` : `Lip${numberOf(p.height, "mm")}`);
    }
    case "carve": return `Carve face${numberOf(p.depth, "mm")}`;
    case "cage": return "Smooth cage";
    case "molding": return "Traced trim";
    case "deform": return "Deform cage";
    case "meshDetail": return "Mesh detail";
    case "pattern": if (featureOf(st)) return p.mode === "mirror" ? "Mirror copy of a feature" : p.mode === "circular" ? "Circular repeat of a feature" : p.mode === "path" ? "Path repeat of a feature" : "Linear repeat of a feature"; // (one feature repeated on its body, `dec_feature_feature_repeat`)
      return p.mode === "mirror" ? "Mirror copy (linked)" : p.mode === "circular" ? "Circular repeat (linked)" : p.mode === "path" ? "Path repeat (linked)" : "Linear repeat (linked)"; // (the copies follow the body; copies that stand alone are an import step, `in_2686`)
    case "sweep": return cut ? "Cut sweep" : "Sweep";
    case "importMesh": return `Import ${String(p.name ?? "mesh")} (mesh)`;
    case "import": return p.format === "brep" && /copy$/i.test(String(p.name ?? "")) /* ("Copy", the name of the copies of a repeat made independent, read "Import Copy", `in_2689`, `multi-make-independent-flow`) */ ? `${String(p.name)} (independent)` : `Import ${String(p.name ?? "STEP file")}`;
    case "loft": return p.ruled ? (cut ? "Cut loft (ruled)" : "Loft (ruled)") : cut ? "Cut loft" : "Loft";
    case "revolve": return `${Number(p.advance ?? 0) ? (cut ? "Cut spiral" : "Spiral") : cut ? "Cut revolve" : "Revolve"}${numberOf(p.angle, "°")}`;
    case "pushPull": return `Push / pull${numberOf(p.depth, "mm")}`;
    case "edgeMod": return `${p.mode === "chamfer" ? "Chamfer" : "Fillet"}${numberOf(p.value, "mm")}`;
    case "sewBodies": return "Join pieces of a gear";
    case "chamferBody": return "Gear edge chamfer";
    case "toothChamfer": return "Tooth chamfer";
    case "chamferEnds": return p.tipDir === undefined ? "Edge chamfer" : "Tip chamfer";
    case "combine": return `${p.mode === "subtract" ? "Subtract" : p.mode === "intersect" ? "Intersect" : p.mode === "marks" ? "Combine" : "Add"} bodies`;
    case "rotate": return alignName(st) ?? `Rotate${detailed ? numberOf(p.value, "°") : ""}`;
    case "move": return p.apart !== undefined ? "Explode" : p.back !== undefined ? "Reassemble" : alignName(st) ?? `Move${moveNumber(st)}`;
    case "scale": return detailed && Number.isFinite(Number(p.value)) && Number(p.value) > 0 ? `Scale × ${n(p.value)}` : "Scale";
    case "reshape": return "Reshape";
    default: return st.type;
  }
}

/** The bodies of the scene, each with its name (there is one body for now, named Body 1). */
/**
 * The steps that are one row of the History with `id`: those of the same Cut of the Fastener tool, in their order, the first of them the row's own; else `id` alone (`in_3176`, question 9).
 */
export const cutMates = (scene: Scene, id: string): string[] => {
  const st = scene.steps.find((x) => x.id === id), apart = st && explosionMates(scene, st); // (the Move steps of one Explode or Reassemble are one row too)
  if (apart) return apart;
  const key = st?.params.fcut;
  return key === undefined ? [id] : scene.steps.filter((x) => x.params.fcut === key).map((x) => x.id);
};
export const cutHead = (scene: Scene, id: string): string => cutMates(scene, id)[0]!;
/** What the row of a step says: for a Cut of several holes the first hole's name and how many ("Countersunk hole M3 x 2"). */
export const cutLabel = (scene: Scene, st: Step): string => {
  const mates = cutMates(scene, st.id);
  if (mates.length < 2) return stepLabel(st);
  const all = scene.steps.filter((x) => mates.includes(x.id)), head = all[0]!, holes = all.filter((x) => x.type === "revolve" && x.params.mode === "cut").length;
  return `${stepLabel(head)}${holes > 1 ? ` x ${holes}` : ""}`;
};
/** The sketches among `keys` that hold nothing but what these steps are made from: what a tool drew for them, not the person. */
export const toolSketches = (scene: Scene, ids: readonly string[], keys: readonly string[]): string[] => {
  const own = new Set<string>(scene.steps.filter((x) => ids.includes(x.id)).flatMap((x) => figureRefs(x)));
  const ends = new Set<string>([...own].flatMap((r) => { const p = scene.parts[r as Ref]; return p?.kind === "line" ? [p.a, p.b, ...(p.center ? [p.center] : [])] : p?.kind === "circle" ? [p.center] : []; }));
  return keys.filter((k) => Object.values(scene.parts).every((p) => p.origin !== "drawn" || (p as { sketch?: string }).sketch !== k || p.kind === "plane" || p.kind === "face" || own.has(p.ref) || ends.has(p.ref)));
};
/** A step as its row in the History names it, for words about it: a step's id is never shown (`history-6`, `advanced-9`). */
export const stepRowName = (scene: Scene, id: string): string => {
  const st = scene.steps.find((x) => x.id === id);
  if (!st) return `step ${id}`;
  const head = cutHead(scene, id);
  const made = bodiesOfStep(scene, id), name = scene.names?.[head] ?? cutLabel(scene, st);
  return made.length === 1 ? `${bodyLabel(scene, made[0]!)} · ${name}` : name;
};
/** A gear as words about it say it: its body as the Bodies list names it (a gear's id is never shown). */
export const gearBodyName = (scene: Scene, gear: string): string => {
  const steps = new Set(scene.steps.filter((x) => x.params.gear === gear).map((x) => `x_${x.id}`));
  const body = Object.values(scene.parts).find((p) => p.kind === "body" && !!p.id && steps.has(p.id));
  return body ? bodyLabel(scene, body.ref) : "Body"; // (a gear a suggestion meshes with is made, so it has a body)
};
/** A message of the operation layer, which knows a step only by its id, with each id said as the row names the step. */
export const stepsNamed = (scene: Scene, message: string): string => message.replace(/\bstep (s_\d+)\b/g, (all, id: string) => (scene.steps.some((x) => x.id === id) ? `step ${stepRowName(scene, id)}` : all));
/** A body as the Bodies list names it (`in_335`: the messages say the same). */
export { bodyLabel };
/** The step that made a body, from the body's name (`x_<step>` or `x_<step>.<n>`). */
export const stepOfBody = (id: string): string => id.replace(/^x_/, "").replace(/\.\d+$/, "");
/** While bodies are isolated away, the row of each body still in view (its own, or its step's) is marked for the Exit Isolation button (`in_3093`). */
export function markIsolated(p: Panel | null, scene: Scene, on: boolean): Panel | null {
  if (!p || !on || (p.kind !== "history" && p.kind !== "bodies")) return p;
  return { ...p, rows: p.rows.map((r): PanelRow => (scene.parts[(r.body ?? r.id) as Ref]?.kind === "body" && !r.hidden && !r.future ? { ...r, unisolate: true } : r)) };
}
/** A body's row, the same in the list of every step and in the list of bodies (`in_1993`): choosing it selects the body; an eye to hide and show it, a pencil for the numbers of the step that made it; and a cross, since `in_2251` (it was none by `in_1993`): the body goes with its steps and sketches. */
function bodyRow(scene: Scene, ref: Ref, selection: readonly Ref[], hidden: ReadonlySet<Ref>): PanelRow {
  const b = scene.parts[ref];
  const id = b?.kind === "body" && typeof b.id === "string" ? b.id : null;
  return { id: ref, label: `${bodyLabel(scene, ref)}${id && scene.materials?.[id] ? ` · ${scene.materials[id]}` : ""}${id && glueOf(scene, id) ? ` · ${"glued"}` : "" /* (a glue is shown in the list, `in_2691` question 19 a, `dec_glue`; it was listed nowhere, `multi-glue-does-not-hold-for-move`) */}`, active: selection.includes(ref), removable: true, hidden: hidden.has(ref), ...(id ? { rename: id } : {}), numbers: !!id && scene.steps.some((st) => st.id === stepOfBody(id)) };
}
export const bodiesOfStep = (scene: Scene, id: string): Ref[] => Object.values(scene.parts).filter((p) => p.kind === "body" && typeof p.id === "string" && (p.id === `x_${id}` || p.id.startsWith(`x_${id}.`))).map((p) => p.ref);
/**
 * A step and the bodies it made, as rows (`in_2027`, `in_2029`): a step that made one body is one row with it, named by the body ("Body 1 · Extrude 20"), with the body's eye and name and the step's numbers and
 * cross; it is the step's row (its id), so the model keeps a step and a body as two things. A step that made none (a cut, a round) is its own row; one that made several has them under it, as before.
 */
function withBodies(scene: Scene, step: PanelRow, selection: readonly Ref[], hidden: ReadonlySet<Ref>): PanelRow[] {
  const made = bodiesOfStep(scene, step.id);
  if (made.length !== 1) return [step, ...made.map((ref) => bodyRow(scene, ref, selection, hidden))];
  const b = bodyRow(scene, made[0]!, selection, hidden);
  return [{ ...step, label: `${b.label} · ${step.label}`, active: step.active || b.active, body: made[0]!, hidden: b.hidden!, ...(b.rename ? { rename: b.rename } : {}), ...(b.numbers && !step.fields?.length && !step.scan ? { numbers: true } : {}) }];
}
function bodiesPanel(scene: Scene, selection: readonly Ref[]): Panel {
  const bodies = Object.values(scene.parts).filter((p) => p.kind === "body");
  const hidden = new Set(hiddenRefsOf(scene));
  return {
    kind: "bodies",
    title: "Bodies",
    rows: bodies.map((b) => bodyRow(scene, b.ref, selection, hidden)),
    // (Unglue, in the list, for the glued bodies that are selected, `in_2691` question 19 a, `dec_glue`)
    ...(selection.some((r) => { const b = scene.parts[r]; return b?.kind === "body" && !!b.id && !!glueOf(scene, b.id); }) ? { actions: [{ id: "motion:unglue", label: "Unglue", title: "Take the selected bodies out of their glue" }] } : {}),
  };
}
/**
 * The sketches (`dec_model_panel`, `dec_sketch_recipe_synced`): one row for each figure a step made a body from, named in the order of the steps ("Sketch 1", ...), with the step that took it, the body it made and a status:
 * as drawn, or the last later step that carried it (a move, a turn, a scale), changed it (a push or pull) or changed the body it made (a fillet, a hollow, a cut, a reshape).
 */
function sketchRows(scene: Scene, shown: string | null): PanelRow[] {
  const rows: (PanelRow & { n: number })[] = [];
  let k = 0; // (a figure with no kept number, made before names were kept, is numbered after the others)
  const bodyOf = (r: string): string => (r.startsWith("b/") ? r.split("/")[1]! : "");
  const unnumbered = 1e6;
  scene.steps.forEach((st, i) => {
    if (!usesFigures(st)) return;
    const body = `x_${st.id}`;
    const figs = figuresOf(st).filter((f) => f.outer.length);
    const later = scene.steps.slice(i + 1).filter((x) => x.params.body === body || x.parts.some((r) => bodyOf(r) === body));
    const last = later[later.length - 1];
    const status0 = !last ? "as drawn" : last.type === "move" || last.type === "rotate" || last.type === "scale" ? `carried by ${stepLabel(last)}` : last.type === "pushPull" ? `changed by ${stepLabel(last)}` : `the body has changed since: ${stepLabel(last)}`;
    for (let f = 0; f < figs.length; f++) {
      k++;
      if (!figs[f]!.outer.some((r) => r in scene.parts)) continue; // (a figure whose lines were deleted is not listed as if it were still there, `in_2689`, `change-delete-first-sketch-no-warning`: the sketch just deleted stood under its broken step again)
      const num = sketchNumberOf(scene, figs[f]!.outer) ?? unnumbered + k;
      // detached: the sketch was drawn on a face of the body and that face is gone (a drawn plane that is not in the scene any more)
      const first = scene.parts[figs[f]!.outer[0] ?? ""];
      const plane = first && (first.kind === "line" || first.kind === "circle") ? first.plane : null;
      const status = plane && !scene.parts[plane] ? "detached: the face it was drawn on is gone" : st.type === "extrude" && !isLinked(st) ? "not linked to its body" : status0;
      rows.push({ n: num, id: st.id, pickId: `fig:${st.id}:${f}`, label: `Sketch ${num < unnumbered ? num : k}`, active: shown === st.id, removable: false, ...(st.type === "extrude" ? { sketch: shown === st.id, link: true, linked: isLinked(st) } : {}), detail: `${stepLabel(st)} · ${status}` });
    }
  });
  // unused: a closed figure that is drawn and that no step has taken (`dec_sketch_recipe_synced`, rule 4); listed after the others, named on in the same order
  const used = new Set<string>(scene.steps.flatMap((st) => (usesFigures(st) ? figureRefs(st) : [])));
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "face" || p.origin !== "drawn") continue;
    if (used.has(p.ref) || p.loop.some((r) => used.has(r)) || (p.disk && used.has(p.disk))) continue;
    k++;
    const num = scene.sketchNames?.[p.ref] ?? unnumbered + k;
    rows.push({ n: num, id: p.ref, label: `Sketch ${num < unnumbered ? num : k}`, active: false, removable: false, pickId: p.ref, detail: `unused · drawn, not taken by a step yet` });
  }
  return rows.sort((a, b) => a.n - b.n).map(({ n: _n, ...r }) => r); // (in the order the figures were drawn)
}
/**
 * Which step each constraint belongs to (`dec_model_panel`): the first step whose drawn figures hold one of the constraint's parts, a part being a figure's line or circle, or a corner or centre one of them ends at.
 * A constraint on parts no step has used yet belongs to none (it is on a sketch still being drawn), and one between the body and a sketch belongs to the step of the sketch.
 */
export function constraintOwners(scene: Scene): Map<string, string> {
  const held = new Map<string, string>(); // part -> the id of the step whose figures hold it
  for (const st of scene.steps) {
    if (!usesFigures(st)) continue;
    for (const r of figureRefs(st)) {
      if (!held.has(r)) held.set(r, st.id);
      const p = scene.parts[r];
      if (p?.kind === "line") for (const e of [p.a, p.b, ...(p.center ? [p.center] : [])]) if (!held.has(e)) held.set(e, st.id);
      if (p?.kind === "circle" && !held.has(p.center)) held.set(p.center, st.id);
    }
  }
  const out = new Map<string, string>();
  for (const rel of scene.relations) { const own = rel.parts.map((q) => held.get(q)).find((x) => x !== undefined); if (own) out.set(rel.id, own); }
  return out;
}
const WORDS: Record<string, string> = { arcEnds: "Arc meets its ends" };
const relationWord = (rel: Scene["relations"][number], v = rel.value): string => { const said = v === undefined ? "" : rel.kind === "angle" || rel.kind === "arcAngle" ? angleText(v) : rel.kind.startsWith("mate") ? n(v) : lengthText(v); return `${WORDS[rel.kind] ?? ROWS.find((r) => r.id === rel.kind)?.label ?? rel.kind}${said && ` ${rel.driven ? `(${said})` : said}`}`; }; // (a dimension's number as its bubble shows it: an angle in degrees, a length in the number system in use, both at the places of the Decimals choice; a mate's number may be either, so it is left as it is kept; a read-only one is in brackets)
/** What a read-only dimension measures now (the number it was made at when its parts cannot be measured). */
const measuredNow = (scene: Scene, rel: Scene["relations"][number]): number | undefined => (rel.driven ? actionsFor(scene, rel.parts).find((a) => a.id === rel.kind && a.dimensional)?.measure() ?? rel.value : rel.value);
/** A side of a mate as the list names it: a body by its name in the Bodies list, a part of the world by what it is. */
const mateSide = (scene: Scene, ref: Ref | undefined): string => {
  const b = ref ? bodyPart(scene, ref) : undefined;
  if (b) return bodyLabel(scene, b.ref);
  const w = ref ? /^w\/(.+)$/.exec(ref)?.[1] : undefined;
  return !w ? "a body that is gone" : w.length === 2 ? `the ${w} plane` : w.length === 1 && w !== "O" ? `the ${w} axis` : "the origin";
};
/** The kind of a mate in the word the ring's Constraints have for it (`constraintlist.ts`: flush is Coincident, coaxial is Concentric), so a mate is called the same where it is made and where it is listed. */
export const mateKindWord = (mode: MateMode): string => CONSTRAINT_ENTRIES.find((e) => e.of.includes(`mate:${mode}`))?.label ?? "Mate";
/**
 * What a mate is called in the list (`dec_feature_assembly_aids`, `in_2704`; the rows said only "mate"): the name the person gave it, else its kind and its two bodies ("Concentric: Bolt and Plate"), with its
 * number where it has one (an angle; the distance of faces held apart).
 */
export function mateLabel(scene: Scene, rel: Scene["relations"][number]): string {
  const named = scene.names?.[rel.id];
  if (named) return named;
  const mode = mateModeOf(rel), gap = Number(rel.params?.gap ?? 0);
  const number = mode === "angle" || mode === "angleAxes" ? ` ${angleWithUnit(gap)}` : (mode === "flush" || mode === "parallel") && (rel.params?.fix ?? 1) === 1 && Math.abs(gap) > 1e-9 ? `, ${len(Math.abs(gap))} apart` : "";
  return `${mateKindWord(mode)}${number}: ${mateSide(scene, rel.parts[0])} and ${mateSide(scene, rel.parts[1])}`;
}
function constraintsPanel(scene: Scene, selection: readonly Ref[]): Panel {
  const owner = constraintOwners(scene);
  const stepOf = (id: string | undefined) => scene.steps.find((s) => s.id === id);
  const isMate = (rel: Scene["relations"][number]): boolean => rel.kind === "mate";
  // a mate's row (`dec_feature_assembly_aids`): named by its kind and its two bodies, renamed by a double click as a body is; choosing it selects the two bodies, so they are lit in the view
  const states = new Map(mateStatus(scene).map((m) => [m.id, m]));
  const mateDoubt = (id: string): Partial<PanelRow> => { // (lost: red, with why; unsure: "?"; either way the face can be picked again, and an unsure one kept)
    const m = states.get(id), why = m ? mateDoubtWords(m) : null;
    if (!m || !why) return {};
    return { ...(m.state === "lost" ? { error: why } : { unsure: why, keep: true, ...(m.standing ? { keepMoves: true as const } : {}) }), ...(m.pick?.length ? { repick: m.pick.length > 1 ? "Choose its faces again" : "Choose its face again" } : {}) };
  };
  const mateRow = (rel: Scene["relations"][number]): PanelRow => ({ ...mateDoubt(rel.id), id: rel.id, label: mateLabel(scene, rel), rename: rel.id, active: rel.parts.length > 0 && rel.parts.every((q) => selection.includes(q) || selection.includes(bodyPart(scene, q)?.ref ?? q)), removable: true, detail: mateDoubt(rel.id).error ?? mateDoubt(rel.id).unsure /* (why is read on the row: a finger has no pointer to rest on it) */ ?? `${rel.parts.some((q) => q.startsWith("w/")) ? "a mate between a body and the world" : "a mate between two bodies"}${(rel.params?.stand ?? 0) === 1 ? " · it puts itself back after a change" : ""}` });
  const mates = scene.relations.filter(isMate);
  return {
    kind: "constraints", title: "Constraints",
    // (the mates first: they are few, and under the constraints of a busy sketch they were not found)
    rows: [...mates.map(mateRow), ...scene.relations.filter((rel) => !isMate(rel)).map((rel) => ({ id: rel.id, label: relationWord(rel, measuredNow(scene, rel)), active: rel.parts.length > 0 && rel.parts.every((q) => selection.includes(q)), removable: true, detail: [...(rel.driven ? ["read-only"] : rel.locked === false ? ["not locked"] : []), owner.has(rel.id) ? `on the sketch of ${stepLabel(stepOf(owner.get(rel.id))!)}` : "on a sketch not used by a step yet"].join(" · ") }))],
    note: mates.length ? "Choosing one selects the parts it ties together; the cross takes it away. A mate is named by its kind and its two bodies: double click the name to give it another." : "Choosing one selects the parts it ties together; the cross takes it away.",
  };
}
/** The named parameters (`dec_named_parameters`): each with its formula and its value, and the steps' numbers that are tied to it counted. */
function parametersPanel(scene: Scene): Panel {
  const defs = scene.parameters ?? {};
  const { values, errors } = evaluateAll(defs);
  const uses = (n: string, f: string): boolean => new RegExp(`(^|[^A-Za-z0-9_])${n}([^A-Za-z0-9_(]|$)`).test(f);
  const ties = (n: string): number => scene.steps.reduce((a, st) => a + Object.values(st.links ?? {}).filter((f) => uses(n, f)).length, 0) + scene.relations.filter((r) => r.link !== undefined && uses(n, r.link)).length; // (the dimensions of sketches that follow it are counted with the steps' numbers, `in_2691` question 12 a)
  // (what each is, is read from what follows it, `paramtypes.ts`; one nothing says anything of is a length, unless its number is still as typed in inches)
  const kinds = kindsOf(scene), pending = pendingNames(scene);
  const about = (n: string) => { const type = paramType(scene, n, kinds); return { type, ...(pending.has(n) ? { pending: true as const } : type === null || type === "length" || type === "clearance" ? { length: true as const } : {}) }; };
  return {
    kind: "parameters", title: "Parameters",
    rows: Object.keys(defs).sort().map((n) => ({ id: n, label: n, active: false, removable: true, param: { name: n, expr: defs[n]!, value: values[n] ?? null, ...about(n) }, ...(errors[n] ? { error: errors[n] } : {}), detail: ties(n) ? ties(n) === 1 ? "1 number tied to it" : `${ties(n)} numbers tied to it` : "" })),
    note: "A name for a number, or a formula (wall * 2 + 1; sqrt, min, max, sin, cos, pi). Type it in place of any number.", // (`in_2691` question 12 a) // ("in Steps" was the list's old name, `in_2689`, `f360-parameters-hidden`)
  };
}
/** The selection groups as a tree (`in_257`): a row for each group, the ones inside it under it, so any group (the outer one or one inside) can be selected or broken without picking it in the picture. */
function groupsPanel(scene: Scene, selection: readonly Ref[]): Panel {
  const rows: PanelRow[] = [];
  const names = new Map(groupsOf(scene).map((g, i) => [g.id, `Group ${i + 1}`]));
  const walk = (g: Group, depth: number) => {
    const members = membersOf(scene, g.id);
    rows.push({ id: g.id, label: `${"\u2003".repeat(depth)}${names.get(g.id)} · ${members.length === 1 ? "1 part" : `${members.length} parts`}`, active: members.length === selection.length && members.every((m) => selection.includes(m)), removable: true });
    for (const x of g.items) { const sub = groupsOf(scene).find((q) => q.id === x); if (sub) walk(sub, depth + 1); }
  };
  for (const g of groupsOf(scene)) if (!parentOf(scene, g.id)) walk(g, 0);
  return { kind: "groups", title: "Groups", rows };
}
/** The surface clearances (`dec_clearance_tool`): two little lists, of its groups and of its clearances (`ui/fitlist.ts`). */
function fitsPanel(scene: Scene, state: FitState): Panel {
  return { kind: "fits", title: "Clearances", rows: [], fit: fitList(scene, state), note: "Select a face, then pull its arrow. Plus adds material." };
}
/** What the pencil of a boolean step says (`in_2705`, `dec_boolean_cut`): the step has no number, its pencil puts its plus and minus bubbles back on the bodies. It was offered on no row (seen in a page, `in_2740`). */
export const BOOLEAN_PENCIL = "Change its plus and minus marks";
/** The numbers of a step that the panel lets be changed (`dec_history_navigation`): the keys of its params, with what each is. */
function stepFields(st: Step): { key: string; label: string; value: number; expr?: string }[] {
  const p = st.params;
  // (the depth of an extrusion and the distance of a push / pull stand as the row has them, without the way they go: "Extrude 5 mm" has 5 in its box, and a number typed there is taken the way the step goes, `stepWay`, `in_3017`)
  const one = (key: string, label: string) => (p[key] !== undefined && Number.isFinite(Number(p[key])) ? [{ key, label, value: Number(p[key]) * stepWay(st, key), ...(st.links?.[key] ? { expr: formulaShown(st, key)! } : {}) }] : []);
  switch (st.type) {
    // (a cut or a push that is kept through the body says so beside its number, `dec_feature_through_cut`: the number is the depth it was made at, and a new one shorter than the body makes it a cut of that depth)
    case "extrude": return one("depth", keptThrough(st).fwd || keptThrough(st).back ? "Depth (mm), kept through the body" : "Depth (mm)");
    case "pushPull": return one("depth", keptThrough(st).fwd ? "Distance (mm), kept through the body" : "Distance (mm)");
    case "edgeMod": return one("value", "Size (mm)");
    case "hollow": return one("thickness", "Wall (mm)");
    case "lip": {
      const k = String(p.kind ?? "lip"), flat = ["finger", "dovetail"].includes(k), board = ["halflap", "scarf", "fingerscarf"].includes(k);
      return [
        ...(flat || board ? [] : one("width", k === "mitre" ? "Spline (mm)" : "Width (mm)")), ...(flat || k === "mitre" ? [] : one("height", board || k === "hook" ? "Length (mm)" : "Height (mm)")), ...one("gap", "Gap (mm)"),
        ...((p.at === undefined ? ["pegs", "pins", "hook", "finger", "dovetail", "fingerscarf"] : ["finger", "dovetail", "fingerscarf"]).includes(k) ? one("count", "Count") : []), ...(p.snap !== undefined ? one("snap", "Snap catch (mm)") : []),
      ];
    }
    case "carve": return [...one("depth", "Depth (mm)"), ...(p.pattern === "picture" ? [] : [...one("pitch", "Pitch (mm)"), ...one("width", "Width (mm)")])];
    case "molding": return [...one("width", "Width (mm)"), ...one("depth", "Depth (mm)"), ...one("offset", "Offset (mm)"), ...(p.profile === "dentil" || p.profile === "rope" ? one("pitch", "Pitch (mm)") : [])];
    case "split": return [...one("depth", "Depth (mm)"), ...one("gap", "Gap (mm)")];
    case "move": return p.vx !== undefined ? [...one("vx", "X (mm)"), ...one("vy", "Y (mm)"), ...one("vz", "Z (mm)")] : one("value", "Distance (mm)");
    case "rotate": return one("value", "Angle (°)");
    case "scale": return one("value", "Factor");
    case "revolve": return [...one("angle", "Angle (°)"), ...one("advance", "Spiral (mm)")];
    // (clean-up of a mesh body, `dec_mesh_bodies`: nothing happens to its triangles until a number is put here)
    case "importMesh": return [...one("crumbs", "Remove crumbs under (mm³)"), ...one("smooth", "Smooth (passes)")];
    default: return [];
  }
}
/**
 * The steps of the History (`dec_history_navigation`): those of the model at the cursor, then those that come after it (faded), each with its numbers when the cursor is at the last step; the step the cursor is at is
 * marked.
 */
const historyPanel = (history: History, errors0: Record<string, string>, shown: string | null, editing: string | null, selection: readonly Ref[] = [], open: string | null = null): Panel => {
  const scene = history.scene;
  // the hard bodies that overlap after the history is replayed: the step to look at is marked (`in_478`)
  const errors: Record<string, string> = { ...errors0 };
  for (const o of hardOverlaps(scene)) { const id = overlapBlame(scene, o); if (id && !errors[id]) errors[id] = `the hard bodies ${hardNames(scene, [o.a, o.b])} overlap here: move one of them clear`; }
  const end = history.snapshots[history.commands.length] ?? scene;
  const atEnd = history.cursor >= history.commands.length;
  const done = new Set(scene.steps.map((x) => x.id));
  const later = end.steps.filter((x) => !done.has(x.id));
  const listed = new Set<string>([...toolSketchIds(scene), ...toolSketchIds(end)]); // (what a tool drew for itself has no row, `in_3323`)
  const usedLater = new Set(later.flatMap((st) => sketchesOfStep(end, st)));
  const here = new Set(Object.values(scene.parts).flatMap((p) => (p.origin === "drawn" && p.sketch ? [p.sketch] : []))); // (the sketches that are drawn at this point)
  const shownStep = shown ? scene.steps.find((x) => x.id === shown) : undefined;
  const shownSketches = new Set(shownStep ? sketchesOfStep(scene, shownStep) : []);
  const eyeOn = (k: string): boolean => shownSketches.has(k) || sketchShown(scene, k); // (the person's eye, or the sketch is shown through its step, `in_2079`)
  const hiddenBodies = new Set(hiddenRefsOf(scene));
  const chosen = chosenSketch(scene, selection);
  const sketchRow = (k: string, on: boolean, used: boolean): PanelRow[] => [sketchRowOf(scene, k, on, used, open === k, errors[`sk:${k}`], k === chosen)]; // (no constraints under it in the History, `in_2022`: they are not steps and a busy sketch flooded the list; the Sketches list has them)
  const rows: PanelRow[] = [
    ...scene.steps.flatMap((st, i): PanelRow[] => {
      const mates = cutMates(scene, st.id);
      if (mates[0] !== st.id) return []; // (the steps of one Cut are the first one's row)
      // a suppressed step (`dec_feature_history_rows`, `in_2704`): its row is there, marked, with the icon that unsuppresses it and its cross; it has no pencil while it is suppressed (the pencil opens a step on the
      // model as it was made, and this one is not made). A step after it that could not be made says, after its reason, that a step before it is suppressed.
      const off = isSuppressed(st);
      const offBefore = scene.steps.slice(0, i).filter((x) => isSuppressed(x)).map((x) => scene.names?.[x.id] ?? stepLabel(x));
      const bad = mates.map((m) => errors[m]).find((e) => !!e);
      const why = bad && !off ? afterSuppressed(bad, offBefore) : undefined;
      const fields = !off && mates.length < 2 && !isExplosionStep(st) && (atEnd || history.inserting) && typeof st.params.scan !== "string" /* (a scan's one pencil opens the scan, `dec_scan_reopen`) */ ? stepFields(st) : []; // (at an earlier step gone to from the list too, `in_1992`)
      const kids: PanelRow[] = [
        ...(sketchesOfStep(scene, st).length ? [] : sketchRows(scene, shown).filter((r) => r.id === st.id).map((r, j, all): PanelRow => ({ ...r, label: all.length > 1 ? `Figure ${j + 1}` : "Figure" /* (not "Sketch N": it is of no sketch, and its number was another count than the sketches', so two rows read "Sketch 3" and the numbers changed with every step put in, `in_2689`, `change-history-rows-cannot-be-told-apart`) */, child: "pick" as const, detail: r.detail?.split(" · ").slice(1).join(" · ") }))), // (a step whose figures belong to no sketch, made before sketches were things of their own: its figures, as before)
      ];
      // each sketch is a row of its own before the first step made from it, with its eye; one that two steps use is listed once (`dec_normal_cad_sketches` stage 7, `in_1972`)
      const sketches = [...new Set(scene.steps.filter((x) => mates.includes(x.id)).flatMap((x) => sketchesOfStep(scene, x)))];
      const before = sketches.filter((k) => !listed.has(k)).flatMap((k): PanelRow[] => { listed.add(k); return sketchRow(k, eyeOn(k), true); });
      const [plainRow, ...made] = withBodies(scene, { id: st.id, label: scene.names?.[st.id] ?? cutLabel(scene, st), rename: st.id, active: false, removable: atEnd || !!history.inserting, current: !atEnd && mates.includes(scene.steps.at(-1)!.id), ...(!off && doctorData(st) !== null ? { doctor: true as const } : {}), ...(!off && (atEnd || history.inserting) && typeof st.params.scan === "string" ? { scan: true as const } : {}), ...(st.type === "pattern" && !off ? { edit: true } : {}), ...(!off && (atEnd || history.inserting) && st.type === "combine" && (st.params.mode === "subtract" || st.params.mode === "intersect" || st.params.mode === "marks" || (st.params.mode === "add" && st.parts.length > 1)) ? { reopen: BOOLEAN_PENCIL } : {}), ...(st.type === "extrude" && !sketchesOfStep(scene, st).length && st.parts.some((r) => scene.parts[r]) /* (a figure of no sketch: one whose sketch was deleted has nothing to show, and this eye took the body eye's place, `history-2`) */ ? { sketch: shown === st.id } : {}), ...(st.type === "extrude" && !off && (sketchesOfStep(scene, st).length || (isLinked(st) && figureRefs(st).some((r) => r.startsWith("d/") && !(r in scene.parts)) /* (every line of its sketch gone: Unlink is still the way out, `relinkline.ts`) */)) ? { link: true, linked: isLinked(st) } : {}) /* (Link and Unlink on the step's row, `in_3188`: it was only on the rows of figures that belong to no sketch, so no model drawn since sketches got rows of their own showed it) */, ...(why ? { error: why } : {}), ...(off ? { suppressed: true } : {}), ...(atEnd ? { move: true } : {}), ...((atEnd || !!history.inserting) && !suppressRefusal(scene, st.id) ? { suppress: true } : {}), ...(fields.length ? { fields, open: editing === st.id } : {}) }, selection, hiddenBodies);
      // a cut of the Part cutter is one item: its own name, eye, pencil and cross, in place of the step's
      const cut = typeof st.params.cutsketch === "string" ? st.params.cutsketch : null;
      if (cut) listed.add(cut);
      const stepRow = cut ? sketchRowOf(scene, cut, eyeOn(cut), true, false, errors[st.id], cut === chosen) : plainRow;
      // (the bodies of the Cut's other steps, the screws and nuts it put in, stand under its row)
      const more = mates.slice(1).flatMap((m) => bodiesOfStep(scene, m).map((ref) => bodyRow(scene, ref, selection, hiddenBodies)));
      return [...before, stepRow!, ...kids, ...made, ...more];
    }),
    // (the sketches no step is made from yet: after the steps, in the order they were begun; they are in view, so they have no eye)
    ...[...new Set(Object.values(scene.parts).flatMap((p) => (p.origin === "drawn" && p.sketch && !listed.has(p.sketch) ? [p.sketch] : [])))].sort().flatMap((k) => (usedLater.has(k) ? sketchRow(k, eyeOn(k), false).map((r): PanelRow => { if (r.id !== `sk:${k}`) return r; const { detail: _later, ...rest } = r; return rest; }) : sketchRow(k, eyeOn(k), false))), // (one a step to come is made from does not say that none is, `in_2002`)
    // (the steps to come, faded, each after the sketches it is made from that are not drawn yet at this point, faded too: the bar taken to the very beginning leaves the whole list under it, `in_2001`)
    ...later.flatMap((st): PanelRow[] => cutHead(end, st.id) !== st.id ? [] : [
      ...((): string[] => { const mates = cutMates(end, st.id), all = [...new Set(end.steps.filter((x) => mates.includes(x.id)).flatMap((x) => sketchesOfStep(end, x)))]; return all; })().filter((k) => !listed.has(k) && !here.has(k)).map((k): PanelRow => { listed.add(k); return { id: `sk:${k}`, label: sketchLabel(k, end), active: false, removable: false, future: true }; }),
      // (and the bodies it makes, faded: the list keeps its rows as the bar goes up and down it, `in_2002`; one body is in its step's row, as above the bar, `in_2029`)
      ...((made): PanelRow[] => (made.length === 1 ? [{ id: st.id, label: `${bodyLabel(end, made[0]!)} · ${cutLabel(end, st)}`, active: false, removable: false, future: true }] : [{ id: st.id, label: cutLabel(end, st), active: false, removable: false, future: true, ...(isSuppressed(st) ? { suppressed: true } : {}) /* (a step to come that is suppressed is struck through there too) */ }, ...made.map((ref): PanelRow => ({ id: `later:${ref}`, label: bodyLabel(end, ref), active: false, removable: false, future: true }))]))(cutMates(end, st.id).flatMap((m) => bodiesOfStep(end, m))),
    ]),
    // (the steps that could not be made again after a change before them, `in_2006`: kept, red, with why; they come back by themselves when what they need is there again)
    ...[...(history.failed ?? [])].flatMap(([c, why], n): PanelRow[] => { const st = stepOfCommand(c); return st ? [{ id: `failed:${st.id}`, label: stepLabel(st), active: false, removable: false, future: true, error: `could not be made after an earlier change: ${why}` }] : movesSteps(c) ? [{ id: `failed:move:${n}`, label: MOVE_LOST.label, active: false, removable: false, future: true, error: `${MOVE_LOST.why}: ${why}` }] : []; }), // (a move of steps that could not be made again is a row too, with why, never dropped without a word, `dec_feature_history_rows` after review; a change that would leave one is refused where it is made, `operation/history.ts` `movedOver`, so this is for a history that holds one all the same)
  ];
  const inserting = !atEnd && !!history.inserting;
  // at an earlier step (`in_1989`): what is made there goes in at that point and the steps after it are made again; there is no button for it. Steps that were undone (not gone to) are dropped by what is made next, as undo does everywhere.
  return { kind: "history", title: "History", rows, ...(atEnd ? {} : { note: inserting ? "The model as it was at the marked step. What you make now goes in here, and the faded steps after it are made again." : "The faded steps were undone: redo brings them back, and making something new drops them." }) };
};
/** The row of a move of steps that could not be made again after an earlier change (`dec_feature_history_rows`, after review). */
export const MOVE_LOST = { label: "A move of a step in the list", why: "could not be rebuilt after an earlier change, so the steps keep their old order" } as const;
/** How many steps come after the point the model is shown at (`in_2689`, `f360-rollback-mark-late-and-miscounted`): the rows the History list fades, which is what the mark on its icon counts (it counted commands, so a locked dimension or a rename was a "step back"). */
export function stepsBehind(h: History): number {
  if (h.cursor >= h.commands.length) return 0;
  const end = h.snapshots[h.commands.length] ?? h.scene, here = new Set(h.scene.steps.map((x) => x.id));
  return end.steps.filter((x) => !here.has(x.id) && cutHead(end, x.id) === x.id /* (one Cut of the Fastener tool is one row) */).length || h.commands.length - h.cursor; // (no step among what comes after: the commands, as before, so the mark is still there)
}
/** How many rows of the History list are marked as not made (`in_2689`, `change-broken-step-gives-no-reason-and-no-repair`): steps that could not be made or were left out, sketches whose face is gone, steps that could not be made again after a change before them. */
export const rowsBroken = (h: History, outcome: { errors: Record<string, string>; skipped?: Record<string, string>; adrift?: Record<string, string> }): number => new Set([...Object.keys(outcome.errors), ...Object.keys(outcome.skipped ?? {})]).size + Object.keys(outcome.adrift ?? {}).length + (h.failed?.size ?? 0);
/** Why a row is unsure: its step's doubt (of any step of a Cut's one row), or its sketch's (`sk:`). */
export const doubtOf = (scene: Scene, doubts: Readonly<Record<string, string>> | undefined, id: string): string | undefined => cutMates(scene, id).map((m) => doubts?.[m]).find((d) => !!d);
/** The rows of the History and Sketches lists with the unsure ones marked. A step that is not made, or comes after the point shown, is not marked. */
export function markUnsure(p: Panel | null, scene: Scene, doubts: Readonly<Record<string, string>> | undefined): Panel | null {
  if (!p || !doubts || (p.kind !== "history" && p.kind !== "sketches")) return p;
  return { ...p, rows: p.rows.map((r): PanelRow => { const unsure = r.error || r.future || r.suppressed || r.child === "pick" /* (a step's figure: the step's own row says it and has the buttons) */ ? undefined : doubtOf(scene, doubts, r.id); return unsure ? { ...r, unsure } : r; }) };
}
/** How many rows of the History list are unsure. */
export const rowsUnsure = (h: History, doubts: Readonly<Record<string, string>> | undefined): number => new Set(Object.keys(doubts ?? {}).map((id) => cutHead(h.scene, id))).size;
/** The name a sketch goes by: its number. */
/** A name for a button, cut with an ellipsis past `max` letters so a long name does not widen it (`in_2854`). */
export const clipName = (name: string, max = 16): string => { const t = name.trim(); return t.length > max ? `${t.slice(0, max - 1).replace(/[\ud800-\udbff]$/, "").trimEnd()}…` : t; }; // (a sign of two halves, an emoji, is not cut in the middle: `in_4151`)
/** A sketch's row: its eye when a step has hidden it, and its pencil, which opens it to be drawn in again and is lit while it is open (`in_1978`). */
const sketchRowOf = (scene: Scene, k: string, on: boolean, used: boolean, open: boolean, error?: string, picked = false): PanelRow => ({ ...(error ? { error } : {}), id: `sk:${k}`, pickId: `sk:${k}`, rename: k, label: sketchLabel(k, scene), active: picked || open, removable: true, ...(isCutSketch(k) ? { cut: true as const } : {}), /* (lit when what is drawn in it is selected, in the view or by its row, or it is open, as a body's row is; that it is shown is said by its eye, not by the row being lit: a shown sketch stood lit beside whatever else was selected, `in_2010`; and its cross deletes the sketch and what is drawn in it, `in_2251`) */ draw: open, sketch: on, ...(error ? { detail: error } : {}) });
/** The sketch that was chosen: the one everything drawn in the selection belongs to. (No constraints are listed under a sketch's row, `in_2088`: they have the Constraints list.) */
const chosenSketch = (scene: Scene, selection: readonly Ref[]): string | null => sketchOfSelection(scene, selection)?.id ?? null;
/** The Sketches list (`in_1978`): every sketch of the model in the order they were begun, each with its pencil. */
function sketchesPanel(scene: Scene, shown: string | null, open: string | null, errors: Record<string, string> = {}, selection: readonly Ref[] = []): Panel {
  const chosen = chosenSketch(scene, selection);
  const used = new Set(scene.steps.flatMap((st) => sketchesOfStep(scene, st)));
  const shownStep = shown ? scene.steps.find((x) => x.id === shown) : undefined;
  const shownSketches = new Set(shownStep ? sketchesOfStep(scene, shownStep) : []);
  const tools = toolSketchIds(scene);
  const all = [...new Set(Object.values(scene.parts).flatMap((p) => (p.origin === "drawn" && p.sketch && !tools.has(p.sketch) ? [p.sketch] : [])))].sort();
  const bounding = regionSketches(scene, selection); // (a region is no sketch and has no row of its own: the sketches that bound it are lit, `in_2150`)
  return { kind: "sketches", title: "Sketches", rows: [...all.flatMap((k) => [sketchRowOf(scene, k, shownSketches.has(k) || sketchShown(scene, k), used.has(k), open === k, errors[`sk:${k}`], k === chosen || bounding.has(k))])], ...(all.length ? {} : { note: "Nothing is drawn yet. Draw on a plane or a face to begin a sketch." }) };
}
const panelOf0 = (kind: PanelKind | null, scene: Scene, selection: readonly Ref[], errors: Record<string, string> = {}, shownSketch: string | null = null, history?: History, editing: string | null = null, open: string | null = null): Panel | null => (kind === "bodies" ? bodiesPanel(scene, selection) : kind === "history" ? historyPanel(history ?? ({ commands: [], cursor: 0, snapshots: [scene], scene } as unknown as History), errors, shownSketch, editing, selection, open) : kind === "sketches" ? sketchesPanel(scene, shownSketch, open, errors, selection) : kind === "groups" ? groupsPanel(scene, selection) : null);
/** Link and Unlink on a sketch's row and a body's row too (`in_3191`), as on the extrude's own row: a body an extrusion made, and a sketch that one extrusion was made from (one that two share is linked on each step's row). */
function withLinks(scene: Scene, p: Panel): Panel {
  const extrudes = scene.steps.filter((st) => st.type === "extrude" && !isSuppressed(st));
  return { ...p, rows: p.rows.map((r): PanelRow => {
    if (r.link || r.future) return r;
    const body = scene.parts[r.id as Ref];
    const of = r.id.startsWith("sk:") ? extrudes.filter((st) => sketchesOfStep(scene, st).includes(r.id.slice(3))) : body?.kind === "body" && typeof body.id === "string" ? extrudes.filter((st) => st.id === stepOfBody(body.id!)) : [];
    return of.length === 1 ? { ...r, link: true, linked: isLinked(of[0]!), linkStep: of[0]!.id } : r;
  }) };
}
/** The panel for a kind, the three lists of the Model panel with its tabs (`dec_model_panel`). */
export const panelOf = (kind: PanelKind | null, scene: Scene, selection: readonly Ref[], errors: Record<string, string> = {}, shownSketch: string | null = null, history?: History, editing: string | null = null, /** the sketch that is open to be drawn in (`in_1978`) */ open: string | null = null, fit: FitState | null = null): Panel | null => {
  const p = kind === "fits" ? (fit ? fitsPanel(scene, fit) : null) : kind === "parameters" ? parametersPanel(scene) : kind === "constraints" ? constraintsPanel(scene, selection) : kind === "measure" ? ({ kind: "measure", title: "Measure", rows: [], sections: [...measureReport(scene, selection), ...clearanceSection(scene, selection)] } as Panel) : panelOf0(kind, scene, selection, errors, shownSketch, history, editing, open);
  if (!p || (p.kind !== "history" && p.kind !== "bodies" && p.kind !== "sketches" && p.kind !== "parameters" && p.kind !== "groups" && p.kind !== "fits")) return p; // (the others are lists of their own)
  // (a row only selects its sketch or its body, `in_1989`: the numbers of what is selected are the tape measure's, View, Tape measure)
  return { ...(p.kind === "history" || p.kind === "bodies" || p.kind === "sketches" ? withLinks(scene, p) : p), title: "History", tabs: FILTERS.map((t) => ({ ...t, on: t.id === p.kind })) };
};


/** What the selected faces measure with their clearance, under the Measure window's own numbers. */
function clearanceSection(scene: Scene, selection: readonly Ref[]): { title: string; lines: { label: string; value: string }[] }[] {
  const lines = scene.fits ? fitLines(scene, selection) : [];
  return lines.length ? [{ title: "Clearance", lines }] : [];
}

/** The sketches whose lines are the sides of a selected region (`in_2083`, `in_2150`): a region is no sketch, so no row of its own is listed; these rows are lit. */
export function regionSketches(scene: Scene, selection: readonly Ref[]): Set<string> {
  const faces = selection.flatMap((r) => { const p = scene.parts[r]; return p?.kind === "face" && p.origin === "drawn" ? [p] : []; });
  const sides = faces.flatMap((f) => (f.disk ? [f.disk] : f.loop));
  return new Set(sides.flatMap((r) => { const k = sketchIdOf(scene, r); return k ? [k] : []; }));
}
