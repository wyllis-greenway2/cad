// Every change to the scene is a command: plain data that can be saved, replayed and undone (`dec_clean_engine_design` section 6).
// `apply` is pure: it returns a new scene or says why the command cannot apply. Deleting a part removes the relations that used it in the same command,
// so undo restores both.
import { keepChoice } from "./keep.ts";
import type { SplitRecord } from "./scene.ts";
import { fromData as fitsFrom, isUnused, type Fits } from "./fits.ts";
import { sketchesOfStep } from "./ownership.ts";
import { withAnchors } from "./anchors.ts";
import { about } from "../math/rotation.ts";
import { add, sub, scale, dot, cross } from "../math/vec.ts";
import { planeWithDerived } from "./tied.ts";
import { toFace, type ToFace } from "./toface.ts";
import type { Ref } from "../shared/ref.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Part } from "./part.ts";
import { anchorsOf } from "./part.ts";
import { exactValid } from "./exactside.ts";
import type { Scene, Relation, Step } from "./scene.ts";
import type { Drawing } from "./drawing.ts";
import { gridOf } from "./drawing.ts";
import { fieldKey, gridProblem } from "./titlegrid.ts";
import { isSheetSize, isViewDir } from "./drawing.ts";
import { bumpCounter, figureRefs, usesFigures, isSuppressed } from "./scene.ts";
import { renameParameter, setParameter, removeParameter, linkParam, unlinked, linkRelation, relationUnlinked, refreshParameters } from "./paramscene.ts";
import { learn } from "./paramtypes.ts";
import { addGroup, removeGroup, withoutParts } from "./groups.ts";
import { stretchScene } from "./stretch.ts";
import { regionsOf } from "./regions.ts";
import { addPattern, setPattern, breakPattern, patternsWithout, repeatsOfCopies } from "./repeat.ts";
import type { ProjectionRecord } from "./projection.ts";
import { addProjection, deleteProjection, projectionsWithout, projectionsOf, projectionOfPart, withoutProjections } from "./projection.ts";
import type { TextRecord, TextChange } from "./text.ts";
import { addText, setText, deleteText, textsOf, textOfPart, withoutTexts, textsWithout, textsMoved, partsOfText, isRoundFace } from "./text.ts";
import { addGear, setGear, deleteGear, ownedSteps } from "./gearscene.ts";
import type { StepIds } from "./gearscene.ts";
import { addCoupling, setCoupling, deleteCoupling } from "./coupling.ts";
import { setPivot, deletePivot } from "./pivot.ts";
import { addPlanetary, setPlanetary, deletePlanetary } from "./planetary.ts";
import type { KeywayRecord } from "./modelkeyway.ts";
import type { ModelPlay } from "./modelplay.ts";
import { addGlue, removeGlue } from "./glue.ts";
import type { PlanetarySpec } from "./planetary.ts";
import type { GearSpec } from "./gear.ts";

/** Why a line is not made construction geometry (`dec_feature_construction_geometry`): one sentence for every way a step can be made from it. */
const STEP_USES_LINE = "a step in History is made from this figure, so its lines cannot be construction lines: a construction line is never part of a profile";

/** What a command may carry with it: the names of mates made before names were kept, taken as the model stood before it (`mates.ts` `mateNamesDue`). */
export type Command = Change & { mateNames?: Relation[] };
type Change =
  | { type: "addPart"; part: Part }
  | { type: "movePart"; ref: Ref; to: Vec3 }
  /** a plane put somewhere else (the cross section plane moved, turned or flipped, `in_396`) */
  | { type: "placePlane"; ref: Ref; at: Vec3; u: Vec3; v: Vec3; /** switches the cut on or off (left as it is when absent) */ cut?: boolean; /** the side cut away is the other one (left as it is when absent) */ flip?: boolean; /** the invisible mode (left as it is when absent) */ hidden?: boolean }
  | { type: "setRadius"; ref: Ref; radius: number }
  /** drawn lines, arcs, splines and circles made construction geometry, or made ordinary again (`dec_feature_construction_geometry`, `in_2704`) */
  | { type: "setConstruction"; refs: Ref[]; on: boolean }
  | { type: "setSpline"; ref: Ref; /** the points between the ends, as along the chord and out from it (`Line.spline`) */ spline: [number, number][]; /** a half of a closed spline: the points of the closed curve either side (`Line.around`); absent leaves it as it is, null takes it away */ around?: { before: [number, number]; after: [number, number] } | null }
  | { type: "freePlanes"; refs: Ref[] } // planes drawn on a body's face that stay where they are when the body goes: they no longer belong to it (`in_2399`)
  | { type: "deletePart"; ref: Ref }
  | { type: "deleteParts"; refs: Ref[] }
  | { type: "addRelation"; relation: Relation }
  | { type: "removeRelation"; id: string }
  | { type: "setRelationValue"; id: string; value: number; locked?: boolean }
  /** constraints let go because the sketch they are in went with its face and what they tie it to stayed (`dec_normal_cad_sketches` stage 5, `in_1969`): kept and shown broken, not enforced, until deleted or locked again */
  | { type: "lapseRelations"; ids: string[] }
  /** constraints that were let go hold again (`in_1980`): the solver puts what they tie back where they are true */
  | { type: "restoreRelations"; ids: string[] }
  | { type: "addStep"; step: Step }
  | { type: "removeStep"; id: string }
  /** a step suppressed, or unsuppressed (`dec_feature_history_rows`, `in_2704`): it stays in the list and the model is made without it, or with it again */
  | { type: "suppressStep"; id: string; on: boolean }
  /** steps put at another place in the list of steps (`dec_feature_history_rows`, `in_2705`: a History row dragged): the steps named, in the order they have, come to stand before the step `before`, or at the end when it is null. One step, or the steps a gear, a cam or a planetary set is made of */
  | { type: "moveSteps"; ids: string[]; before: string | null }
  /** change numbers of a step that is already in the history (pulling a face the body has changes the step that made it: `in_173`) */
  | { type: "setStepParams"; id: string; params: Record<string, number | string>; /** the step's parts too: a Subtract opened again with its sides swapped */ parts?: readonly Ref[]; /** the numbers given are all of the step's (a step opened again as it was made: what it no longer has is gone, `in_2139`) */ replace?: true; /** of the numbers given, those tied to a formula that stay tied: the person did not set them, so each stays as the step has it when the command is made, also made again after a change before it that moved the number (`interaction/session.ts`, `keepingLinks`). Where it is said, also as none, a number `replace` takes away loses its tie */ keep?: readonly string[] }
  /** Move or turn a drawn figure in space like an object (`in_135`): its corners (and circles, lines) with the plane they lie on. `turns` are about the world axes through `pivot`, in order, then `translate`.
   *  If the plane is shared with other drawings (a world plane, a face of the body) the figure gets a new drawn plane, named `newPlane`. */
  | { type: "transformFigure"; parts: Ref[]; plane: Ref; newPlane: Ref; turns: { axis: 0 | 1 | 2; angle: number }[]; pivot: Vec3; translate: Vec3; /** made this many times bigger about `pivot`, after the turns (the same all ways; circles too) */ scale?: number; /** the new plane stays tied to the face the old one was made from: the face itself has gone there (`editcarry.ts`) */ keepFace?: true; /** other planes that go with the same move or turn, whole (planes made from the plane, `in_2212`) */ planes?: Ref[]; /** carried because the moving body has the plane's face now, though the plane names the body it was drawn on (a cut's lines after the cut) */ byFace?: true; }
  /** a drawing is made (`dec_drawings`): a sheet with its views; its id and its views' ids are new */
  | ToFace // a sketch or a gear onto a face picked anew (`toface.ts`)
  | { type: "addSplit"; split: SplitRecord }
  | { type: "setSplit"; id: string; params: Record<string, number | string> }
  | { type: "updateSplit"; id: string; from: string; stamp: string }
  | { type: "addDrawing"; drawing: Drawing; /** its place among the sheets; absent: last */ at?: number }
  /** a drawing changed: it is replaced by this one of the same id (a view added, moved or rescaled, the sheet or the title block changed) */
  | { type: "setDrawing"; drawing: Drawing }
  | { type: "deleteDrawing"; id: string }
  /** a sheet put at another place in the order of the sheets */
  | { type: "moveDrawing"; id: string; to: number }
  /** the boxes of the title block that belong to the whole project (company, drawn by, material, revision) set on every sheet at once (`in_2715`) */
  /** a linked field typed (`in_2746`): its value, by the field's key (`fieldKey`), is set in every cell of that name on every sheet that has it linked */
  | { type: "shareBlock"; fields: Record<string, string> }
  /** a field linked or unlinked on every sheet (the cells of that key); linking makes them all say `value` */
  | { type: "linkBlock"; key: string; on: boolean; value?: string }
  /** hide bodies or show them again (`dec_hidden_bodies`): `refs` are the bodies' refs; how the model is looked at, not a step */
  | { type: "hideBodies"; refs: Ref[]; hidden: boolean }
  | { type: "colorBodies"; refs: Ref[]; color: string | null }
  | { type: "paintBody"; ref: Ref; data: string | null }
  | { type: "glassBodies"; refs: Ref[]; glass: "tint" | "clear" | null }
  | { type: "glossBodies"; refs: Ref[]; gloss: number | null }
  /** the eyes of sketches turned on or off (`in_2079`): by sketch id; how the model is looked at, not a step */
  /** "Keep it" on a row with a "?": the marks of what was answered (`compiler/keptchoice.ts`), and the flags of a guess by likeness taken off, each only while the curve or the anchor is still the one answered about */
  | { type: "keepChoice"; marks: Record<string, string>; curves?: { id: string; name: number; was: string }[]; anchors?: { id: string; ref: Ref; was: string }[]; picks?: { id: string; guess: string }[]; /** by step: its record of how its figures stand on the body, written anew (`compiler/footing.ts`) */ footing?: Record<string, string> }
  | { type: "sketchScan"; /** a part of the sketch that keeps it */ ref: Ref; /** the scan, whole */ scan: string } // (`dec_scan_sketch_reopen`)
  | { type: "sketchEyes"; set: Record<string, boolean | null> } // (null: the person's eye is forgotten, the usual rule again)
  /** a named parameter is given a formula, or made (`dec_named_parameters`); the numbers tied to it are made again */
  | { type: "setParameter"; name: string; expr: string; as?: "in" | "length" }
  /** a parameter is taken away (refused while a formula or a step uses it) */
  | { type: "removeParameter"; name: string }
  /** a number of a step is tied to a formula (`expr`), or let go (`null`: it keeps the value it has) */
  | { type: "linkParam"; id: string; key: string; expr: string | null }
  /** tie the number of a dimension of a sketch to a formula of named parameters, or let it go (`expr` null) (`dec_named_parameters`, `in_2691` question 12 a) */
  | { type: "linkRelation"; id: string; expr: string | null }
  /** group things (parts, or groups made before) so that selecting one selects all; `id` is a new group id (`in_257`) */
  | { type: "group"; id: string; items: string[] }
  /** a body made hard or soft (`dec_hard_bodies`): `body` is the name it keeps through the history */
  /** nothing to do and why: what an action that cannot make its command hands over, so the refusal is said and shown, not swallowed as an empty step (`in_1109`); `soften`: hard or fixed bodies whose hardness stopped it, `into` the bodies it ran into, `retry` the command once their hardness is gone */
  /** nothing to do, because constraints that are there already make it true: they are named and flash green (`in_1111`) */
  | { type: "held"; ids: string[] }
  | { type: "refuse"; why: string; soften?: string[]; into?: string[]; retry?: Command; /** constraints (relation ids) the change would break: they flash, and a button deletes them and goes on with `retry` (`in_2936`) */ victims?: string[] }
  | { type: "setHard"; body: string; on: boolean }
  | { type: "setFixed"; body: string; on: boolean }
  /** what a body is made of (`in_565`): `body` is the name it keeps through the history, `material` a material id (empty takes the tag off) */
  | { type: "setMaterial"; body: string; material: string }
  /** a body (by its name, as for `hard`) or a sketch (by its id) is given a name of the human's, or with an empty name goes back to its number (`in_1994`) */
  | { type: "rename"; id: string; name: string }
  /** a gear assembly model that can be played (`modelplay.ts`): how it moves and which body is which of its parts */
  | { type: "modelPlay"; record: ModelPlay }
  | { type: "keyway"; record: KeywayRecord }
  /** bodies glued together so that they move as one (`glue.ts`): their ids; `unglue` takes one out of its group */
  | { type: "glue"; bodies: string[] }
  | { type: "unglue"; body: string }
  /** a copy of a machine (or other definition) the project used, kept in its manufacturing section by `kind/id@version` (`in_571`) */
  | { type: "useDefinition"; key: string; value: unknown }
  /** **Only to open projects saved before `in_603`** (when a drawn line carried what it was for): nothing makes it now. Replayed, it becomes the laser route's mark of those lines (`setMarks`), and the drawing is not touched. */
  | { type: "setUse"; refs: Ref[]; use: "cut" | "score" | "engrave" }
  /** a route's own roles for the lines of a drawing (`in_603`): `key` is `part|route`, `marks` the line refs and their roles; none left removes the key. Not the model's: it is kept in the project's manufacturing section */
  | { type: "setMarks"; key: string; marks: Record<string, string> }
  /** a manufacturing plan, one for a part, route and machine: put in the project's manufacturing section, replacing the one with the same `id` (`in_571`, `in_546`) */
  | { type: "setPlan"; plan: { id: string } }
  /** the clearance of the whole model, mm (`dec_hard_bodies`) */
  /** the surface clearances (`dec_clearance_tool`), the whole of them, so a change is one step of undo */
  | { type: "setFits"; fits: Fits }
  /** a parameter gets another name, everywhere it is used (`dec_clearance_tool`) */
  | { type: "renameParameter"; from: string; to: string }
  | { type: "setClearance"; value: number }
  /** break one group: what was in it stays, and a group inside it stays a group */
  | { type: "ungroup"; id: string }
  /** repeat a drawn figure so that it keeps its numbers (`in_257`, `repeat.ts`): the copies are made from this record */
  | { type: "pattern"; id: string; kind: "linear" | "circular" | "mirror" | "path"; parts: Ref[]; plane: Ref; params: number[]; /** a path repeat: the lines the copies follow */ path?: Ref[] }
  | { type: "setPattern"; id: string; params: number[] }
  | { type: "breakPattern"; id: string }
  /** a reference projection of the body onto a sketch plane (`dec_feature_project_edges`, `projection.ts`): its lines are made from this record and follow the body; `deleteProjection` takes it away with its lines */
  | { type: "addProjection"; record: ProjectionRecord }
  | { type: "deleteProjection"; id: string }
  /** a text in a sketch (`dec_feature_text`, `text.ts`): the outlines of its letters are made from this record, so `setText` changes its words, font, height, place or angle later (the steps made from its letters follow), and `deleteText` takes it away with its outlines */
  | { type: "addText"; record: TextRecord }
  | ({ type: "setText"; id: string } & TextChange)
  | { type: "deleteText"; id: string }
  /** a gear that keeps its numbers (`gearscene.ts`, `dec_gear_tool`): its parts are made from this record; `setGear` gives it new numbers (and a new centre), `deleteGear` takes it away */
  | { type: "gear"; id: string; plane: Ref; at: Vec3; spec: GearSpec; /** radians */ turn?: number; /** the gear it was meshed with (`GearRecord.meshWith`) */ meshWith?: string; /** the ids of the steps it made (`keptStepIds`), for this one and the three below */ stepIds?: StepIds }
  | { type: "setGear"; id: string; spec: GearSpec; at?: Vec3; /** the gear turned about its centre in its plane, radians (0 puts it back) */ turn?: number; /** a cam's follower (null takes it away) */ follower?: { mate: string; side: 1 | -1 } | null; stepIds?: StepIds }
  | { type: "deleteGear"; id: string }
  /** a link between two joints (`coupling.ts`): the second moves by the ratio times what the first does */
  | { type: "couple"; a: string; b: string; ka: "turn" | "slide"; kb: "turn" | "slide"; ratio: number; id?: string }
  | { type: "setCoupling"; id: string; ratio?: number; ka?: "turn" | "slide"; kb?: "turn" | "slide" }
  | { type: "deleteCoupling"; id: string }
  /** a body that turns about an axis of its own (`pivot.ts`): the body's id, a point of the axis and its direction; `deletePivot` makes it still again */
  | { type: "pivot"; body: string; point: Vec3; dir: Vec3; /** where it goes back to (degrees from where it is drawn); null: none; not given: as it was */ rest?: number | null; /** the lasting name of the round face the axis was taken from */ face?: string }
  | { type: "deletePivot"; body: string }
  /** a planetary set that keeps its numbers (`planetary.ts`, `dec_planetary_gears`): a sun, planets and a ring (gear records of their own) and an optional carrier; `setPlanetary` gives it new numbers (and a new centre or turn), `deletePlanetary` takes it all away */
  | { type: "planetary"; id: string; plane: Ref; at: Vec3; spec: PlanetarySpec; /** radians */ turn?: number; stepIds?: StepIds }
  | { type: "setPlanetary"; id: string; spec: PlanetarySpec; at?: Vec3; turn?: number; stepIds?: StepIds }
  | { type: "deletePlanetary"; id: string }
  /** the whole model stretched by a factor along each world axis about a point (`dec_scale_axes`): the drawing and the distances of the steps, so the extrusions stay exact */
  | { type: "stretch"; factors: Vec3; pivot: Vec3; /** only this body of several (its name), or only these drawn parts (`in_390`) */ body?: string; parts?: Ref[] }
  | { type: "batch"; commands: Command[] };

/**
 * The list of steps with the steps `ids` taken out and put back together, in the order they had, before the step `before` (at the end when it is null): what `moveSteps` does (`dec_feature_history_rows`,
 * `in_2705`). The words of a refusal when a step named is not there, or `before` is one of the steps moved (they cannot stand before themselves).
 */
export function movedSteps(steps: readonly Step[], ids: readonly string[], before: string | null): Step[] | string {
  const moved = new Set(ids);
  const missing = ids.find((id) => !steps.some((x) => x.id === id));
  if (missing !== undefined) return `step ${missing} does not exist`;
  if (!moved.size) return "no step to move";
  if (before !== null && moved.has(before)) return `step ${before} cannot be put before itself`;
  const block = steps.filter((x) => moved.has(x.id)), rest = steps.filter((x) => !moved.has(x.id));
  const at = before === null ? rest.length : rest.findIndex((x) => x.id === before);
  if (at < 0) return `step ${before} does not exist`;
  return [...rest.slice(0, at), ...block, ...rest.slice(at)];
}

/** The longest a material's name may be. */
export const MATERIAL_MAX = 60;
const idOf = (full: string): string => full.slice(full.indexOf("/") + 1).split(/[./]/)[0] ?? full;

/** The parts that go when `ref` goes: itself and every part built on it (a corner takes the lines and circles that use it). */
export function dependentParts(s: Scene, ref: Ref): Ref[] {
  const out = new Set<Ref>([ref]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of Object.values(s.parts)) {
      if (out.has(p.ref) || p.origin !== "drawn") continue;
      if (anchorsOf(p).some((a) => out.has(a) && a !== p.ref) || (p.kind === "face" && p.loop.some((l) => out.has(l)))) {
        out.add(p.ref);
        grew = true;
      }
    }
  }
  return [...out];
}

/**
 * The drawn corners that stood under parts that are going and are left with nothing drawn on them (`in_363`, `in_365`): no line or arc ends or is centred there and no circle is centred there. A corner shows only as the end of a
 * line or the middle of a circle or arc, so one with nothing on it is not there for the person drawing, and must not be left behind to be snapped to or lined up with. This is the one place the rule is kept: a delete, a trim and
 * a deleted surface all take parts away through `deletePart` and `deleteParts`, whatever they ask for. A corner a step names or a repeat repeats stays (taking it would change what they are made of), as does a corner the
 * sketch derives (a crossing). A piece cut from a line (`derived`) does not stand on a corner: it goes with its line.
 */
function strandedCorners(s: Scene, gone: ReadonlySet<Ref>): Ref[] {
  const under = new Set<Ref>();
  for (const r of gone) {
    const p = s.parts[r];
    if (p?.kind === "line") { under.add(p.a); under.add(p.b); if (p.center) under.add(p.center); }
    else if (p?.kind === "circle") under.add(p.center);
  }
  if (!under.size) return [];
  const stood = new Set<Ref>();
  for (const p of Object.values(s.parts)) {
    if (gone.has(p.ref)) continue;
    if (p.kind === "line" && !p.derived) { stood.add(p.a); stood.add(p.b); if (p.center) stood.add(p.center); }
    else if (p.kind === "circle") stood.add(p.center);
  }
  const named = new Set<Ref>([...s.steps.flatMap((st) => (usesFigures(st) ? figureRefs(st) : st.parts)), ...(s.patterns ?? []).flatMap((r) => r.parts)]);
  return [...under].filter((r) => {
    const p = s.parts[r];
    return !gone.has(r) && !stood.has(r) && !named.has(r) && p?.kind === "corner" && p.origin === "drawn" && p.movable && !p.derived;
  });
}
/** What goes when these parts go: everything built on them, and the corners that would be left with nothing on them. */
function goneWith(s: Scene, refs: readonly Ref[]): Set<Ref> {
  const gone = new Set<Ref>();
  for (const r of refs) for (const d of dependentParts(s, r)) gone.add(d);
  for (const c of strandedCorners(s, gone)) for (const d of dependentParts(s, c)) gone.add(d);
  return gone;
}

/**
 * A plane made from a plane that is going (`Plane.from`: an offset of it, or the plane a sketch on a cross section plane is drawn on, `in_2704`) stays where it is, with what is drawn on it, and is tied to nothing:
 * the rule for a sketch whose face is gone (`dec_sketch_on_face_follows_body` point 4: "its sketch stays as it is, a free drawing"). The name of the plane that is gone is taken off it.
 */
function untied(parts: Record<string, Part>, gone: ReadonlySet<Ref>): Record<Ref, Part> {
  for (const [k, p] of Object.entries(parts)) if (p.kind === "plane" && p.from && gone.has(p.from)) { const { from: _gone, ...rest } = p; parts[k] = rest as Part; }
  return parts as Record<Ref, Part>;
}

/** The part as it will be added, or why it cannot be: its name is free, the plane it is on (by the name a move gave it, `in_372`, if need be) and the points it stands on are there. `parts` are the parts so far. */
function checkedPart(s: Scene, parts: Record<Ref, Part>, part0: Part): Part | string {
  if (part0.ref in parts) return `${part0.ref} already exists`;
  const part = part0.plane && !(part0.plane in parts) && s.planeAlias?.[part0.plane] ? ({ ...part0, plane: s.planeAlias[part0.plane]! } as Part) : part0;
  for (const a of anchorsOf(part)) if (a !== part.ref && !(a in parts)) return `${part.ref} uses ${a}, which does not exist`;
  if (part.plane && !(part.plane in parts)) return `plane ${part.plane} does not exist`;
  return part;
}

/** Why a drawing cannot be kept, or null: a sheet that is not one of the sizes, a view that looks from nowhere, a scale that is not a number, a view projected from one that is not there or from itself. */
function drawingProblem(d: Drawing): string | null {
  if (!isSheetSize(d.size)) return `${String(d.size)} is not a sheet size`;
  const ids = new Set<string>();
  for (const v of d.views) {
    if (ids.has(v.id)) return `two views are called ${v.id}`;
    ids.add(v.id);
    if (!isViewDir(v.dir)) return `${String(v.dir)} is not a direction a view looks from`;
    if (!(v.scale > 0) || !Number.isFinite(v.scale)) return "a view's scale must be a number above zero";
  }
  const gridBad = d.grid ? gridProblem(d.grid) : null;
  if (gridBad) return gridBad;
  const dimIds = new Set<string>();
  for (const m of d.dims ?? []) {
    if (dimIds.has(m.id)) return `two dimensions are called ${m.id}`;
    dimIds.add(m.id);
    if (!ids.has(m.view)) return `dimension ${m.id} is on a view that is not there`;
  }
  for (const n of d.notes ?? []) {
    if (dimIds.has(n.id)) return `two things on the sheet are called ${n.id}`;
    dimIds.add(n.id);
    if (!ids.has(n.view)) return `note ${n.id} is on a view that is not there`;
  }
  for (const v of d.views) if (v.from && (v.from === v.id || !ids.has(v.from))) return `${v.id} is projected from a view that is not there`;
  return null;
}
/** The counter moved past the ids of a drawing and its views, so that the next new one is not made with one of them. */
const bumpDrawingIds = (s: Scene, d: Drawing): Scene => d.views.reduce((acc, v) => bumpCounter(acc, v.id), bumpCounter(s, d.id));

/** A sketch shown by hand and then extruded stays shown unless that extrude cuts, which only the kernel can say: the eye is marked for `sketchShown` to ask it. */
const eyesAfter = (s: Scene, step: Scene["steps"][number]): Scene => {
  const on = step.type === "extrude" ? sketchesOfStep(s, step).filter((k) => s.sketchEyes?.[k] === true) : [];
  return on.length ? { ...s, sketchEyes: { ...s.sketchEyes, ...Object.fromEntries(on.map((k) => [k, "untilCut" as const])) } } : s;
};

/** The parts a command edits (not the steps that merely name them): when any is a copy of a repeat, the repeat is broken first and the copy is an ordinary part (`in_2655`). */
function editedParts(c: Command): Ref[] {
  switch (c.type) {
    case "movePart": case "setRadius": case "setSpline": case "deletePart": return [c.ref];
    case "deleteParts": case "setConstruction": return c.refs;
    case "transformFigure": return [...c.parts, c.plane];
    case "addRelation": return c.relation.parts;
    case "addPart": return [...anchorsOf(c.part), ...(c.part.plane ? [c.part.plane] : [])];
    case "stretch": return c.parts ?? [];
    default: return [];
  }
}
/** The name a body's colour or glass is kept under: its own (`b/<id>/o`), the same whether it is the only body (whose part is `b/body/o`) or one of several; the ref of a part that is not a body as it is. */
export const bodyKeyOf = (s: Scene, ref: Ref): Ref => { const p = s.parts[ref]; return p?.kind === "body" && p.id ? (`b/${p.id}/o` as Ref) : ref; };
/** The hidden list as a set, made once for each list (a scene's list is never changed, a new one is made): asked for every face and edge at every move of the pointer (`in_3100`). */
const hiddenSets = new WeakMap<readonly Ref[], ReadonlySet<Ref>>();
const hiddenSet = (list: readonly Ref[]): ReadonlySet<Ref> => { let set = hiddenSets.get(list); if (!set) { set = new Set(list); hiddenSets.set(list, set); } return set; };
/** Is this body hidden (`dec_hidden_bodies`)? Hiding is kept under the body's own name (`bodyKeyOf`), so what a lone body wears is not worn by the next one made; a file made before keeps its ref, which is read too. */
export const isBodyHidden = (s: Scene, ref: Ref): boolean => !!s.hiddenBodies?.length && (hiddenSet(s.hiddenBodies).has(bodyKeyOf(s, ref)) || hiddenSet(s.hiddenBodies).has(ref));
/**
 * A step made while bodies are hidden leaves them alone, as if they were not there (`dec_hidden_bodies`): it keeps their names (`spare`), so showing or hiding them later changes nothing. Read from the list as it
 * stands where the step is added, which a file read again reaches the same way. A file read in only adds, and spares nothing.
 */
function sparing(s: Scene, step: Step): Step {
  const names = (s.hiddenBodies ?? []).flatMap((r) => /^b\/(.+)\/o$/.exec(r)?.[1] ?? []);
  return !names.length || step.type === "solid" || step.type === "import" || step.type === "importMesh" ? step : { ...step, params: { ...step.params, spare: names.join(" ") } };
}
/** What is said of a command that draws straight on a face of the body (its name, `b/...`). */
export const ON_RAW_FACE = "A sketch straight on a body face is not supported: draw on the face with a drawing tool";
/**
 * Whether a command puts a sketch straight on a face of the body. A face's name is looked for in the last compile's body, so the shape depended on how often the model had compiled and a saved file could open
 * differently: what is drawn goes on a plane of its own, made on the face (`planeForDrawing`).
 */
function onRawFace(c: Command): boolean {
  const raw = (plane: Ref | null | undefined): boolean => !!plane?.startsWith("b/");
  switch (c.type) {
    case "addPart": return c.part.origin === "drawn" && raw(c.part.plane);
    case "gear": case "planetary": case "pattern": return raw(c.plane);
    case "addText": case "addProjection": return raw(c.record.plane);
    case "batch": return c.commands.some(onRawFace);
    default: return false;
  }
}
/** What `apply` answers a command of a kind it does not have. */
export const UNKNOWN_COMMAND = "unknown command";
/** The refs of the bodies that are hidden now. */
export const hiddenRefsOf = (s: Scene): Ref[] => (s.hiddenBodies?.length ? (Object.values(s.parts) as Part[]).filter((p) => p.kind === "body" && isBodyHidden(s, p.ref)).map((p) => p.ref) : []);
export function apply(s: Scene, c: Command): Result<Scene> {
  const ids = (s.patterns?.length ?? 0) ? repeatsOfCopies(s, editedParts(c)) : [];
  if (ids.length) {
    let t = s;
    for (const id of ids) { const r = breakPattern(t, id); if (!r.ok) return r; t = r.value; }
    return apply(t, c);
  }
  return applyCore(s, c);
}
/** The records of mates made before names were kept, with their names, put in place before the change is made (`mates.ts` `mateNamesDue`); one that is not there, or has names, is left. */
const withMateNames = (s: Scene, named: readonly Relation[]): Scene => ({ ...s, relations: s.relations.map((r) => (r.faces ? r : named.find((n) => n.id === r.id && r.kind === n.kind) ?? r)) });
function applyCore(asked: Scene, c: Command): Result<Scene> {
  const s = c.mateNames ? withMateNames(asked, c.mateNames) : asked;
  // (a round face is refused by the text itself, in words of its own, `ROUND_FACE`)
  if (onRawFace(c) && !(c.type === "addText" && isRoundFace(s.parts[c.record.plane]))) return err(ON_RAW_FACE);
  switch (c.type) {
    case "addPart": {
      if (c.part.ref in s.parts) return err(`${c.part.ref} already exists`);
      if (c.part.plane && !(c.part.plane in s.parts) && s.planeAlias?.[c.part.plane]) return apply(s, { ...c, part: { ...c.part, plane: s.planeAlias[c.part.plane]! } as typeof c.part }); // (`in_372`)
      for (const a of anchorsOf(c.part)) if (a !== c.part.ref && !(a in s.parts)) return err(`${c.part.ref} uses ${a}, which does not exist`);
      if (c.part.plane && !(c.part.plane in s.parts)) return err(`plane ${c.part.plane} does not exist`);
      if (c.part.kind === "line" && c.part.exact && (!exactValid(c.part.exact) || c.part.bulge || c.part.spline || c.part.center)) return err(`${c.part.ref} has an exact side that is not a curve, or has an arc's or spline's numbers too`);
      // only a world plane is infinite (hit anywhere, drawn across the whole view): a drawn plane that says so, as the first fastener holes made (`in_908`), is made an ordinary plane when it is read
      const part = c.part.kind === "plane" && c.part.origin === "drawn" && c.part.infinite ? ({ ...c.part, infinite: undefined } as typeof c.part) : c.part;
      return ok(bumpCounter({ ...s, parts: { ...s.parts, [part.ref]: part } }, idOf(part.ref)));
    }
    case "movePart": {
      const p = s.parts[c.ref];
      if (!p) return err(`${c.ref} does not exist`);
      if (!p.movable) return err(`${c.ref} is a reference and cannot move`);
      if (p.kind !== "corner") return err("only corners move directly; move their corners");
      return ok({ ...s, parts: { ...s.parts, [c.ref]: { ...p, at: c.to } } });
    }
    case "stretch": return stretchScene(s, c.factors, c.pivot, { ...(c.body ? { body: c.body } : {}), ...(c.parts ? { parts: c.parts } : {}) });
    case "freePlanes": {
      const parts = { ...s.parts };
      for (const r of c.refs) { const p = parts[r]; if (p?.kind === "plane" && p.onBody) { const { onBody: _a, body: _b, ...rest } = p as typeof p & { body?: string }; parts[r] = rest as typeof p; } }
      return ok({ ...s, parts });
    }
    case "placePlane": {
      const p = s.parts[c.ref];
      if (p?.kind !== "plane" || !p.section) return err(`${c.ref} is not a cross section plane`);
      const parts: Record<Ref, Part> = { ...s.parts, [c.ref]: { ...p, at: c.at, u: c.u, v: c.v, ...(c.cut === undefined ? {} : { cut: c.cut }), ...(c.flip === undefined ? {} : { flip: c.flip }), ...(c.hidden === undefined ? {} : { hidden: c.hidden }) } };
      // what is tied to the plane goes with it (`in_2704`): the planes made from it (`Plane.from`: the plane a sketch on it is drawn on) and everything drawn on them are moved and turned exactly as the plane's own
      // frame is (its middle to its new middle, its u, v and normal to the new ones), in this same command, so one undo puts both back. A body made from such a sketch is made again where the sketch now is.
      const still = (a: Vec3, b: Vec3): boolean => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-12;
      if (still(p.at, c.at) && still(p.u, c.u) && still(p.v, c.v)) return ok({ ...s, parts }); // (only its cut was switched)
      const tied = planeWithDerived(s, c.ref);
      const planes = tied.planes.filter((r) => r !== c.ref);
      if (!planes.length) return ok({ ...s, parts });
      const half = (p.extent ?? 0) / 2;
      const [c0, c1] = [add(p.at, scale(add(p.u, p.v), half)) as Vec3, add(c.at, scale(add(c.u, c.v), half)) as Vec3];
      const [n0, n1] = [cross(p.u, p.v), cross(c.u, c.v)];
      const turn = (w: Vec3): Vec3 => add(add(scale(c.u, dot(w, p.u)), scale(c.v, dot(w, p.v))), scale(n1, dot(w, n0))) as Vec3;
      const move = (q: Vec3): Vec3 => add(c1, turn(sub(q, c0) as Vec3)) as Vec3;
      for (const r of planes) { const q = parts[r]; if (q?.kind === "plane") parts[r] = { ...q, at: move(q.at), u: turn(q.u), v: turn(q.v) }; }
      const moved = new Set<Ref>();
      for (const r of tied.figure) { const q = parts[r]; if (q?.kind === "corner") { parts[r] = { ...q, at: move(q.at) }; moved.add(r); } }
      // (a corner of the sketch that was pinned in place is let go, as when the sketch's own plane is moved: the pin would hold it where the plane was)
      return ok({ ...s, parts, relations: s.relations.filter((r) => !(r.kind === "fixed" && r.parts.length > 0 && r.parts.every((x) => moved.has(x)))) });
    }
    case "setSpline": {
      const p = s.parts[c.ref];
      if (!p || p.kind !== "line" || !p.spline) return err(`${c.ref} is not a spline`);
      if (!p.movable) return err(`${c.ref} is a reference and cannot change`);
      const closedHalf = c.around === undefined ? !!p.around : !!c.around;
      if ((c.spline.length < 1 && !closedHalf) || c.spline.some((q) => !Number.isFinite(q[0]) || !Number.isFinite(q[1]))) return err("a spline needs at least one point between its ends");
      const { around: _gone, ...rest } = p;
      return ok({ ...s, parts: { ...s.parts, [c.ref]: { ...(c.around === null ? rest : p), spline: c.spline, ...(c.around ? { around: c.around } : {}) } } });
    }
    case "setRadius": {
      const p = s.parts[c.ref];
      if (!p || p.kind !== "circle") return err(`${c.ref} is not a circle`);
      if (!p.movable) return err(`${c.ref} is a reference and cannot change`);
      if (!(c.radius > 0)) return err("the radius must be positive");
      return ok({ ...s, parts: { ...s.parts, [c.ref]: { ...p, radius: c.radius } } });
    }
    case "setConstruction": {
      // a line a step is made from stays what it is: as construction it would no longer close the figure, and the step would be left with nothing to be made from
      const named = c.on ? s.steps.flatMap((st) => (usesFigures(st) ? figureRefs(st) : [])) : [];
      const parts = { ...s.parts };
      for (const ref of c.refs) {
        const p = s.parts[ref];
        if (!p || p.origin !== "drawn" || (p.kind !== "line" && p.kind !== "circle") || p.derived) return err(`${ref} is not a drawn line, arc or circle`);
        if (!p.movable) return err(`${ref} is a reference and cannot change`);
        if (c.on && named.some((r) => r === ref || r.includes(`@${ref.slice(2)}@`) || r.endsWith(`@${ref.slice(2)}`))) return err(STEP_USES_LINE);
        if (c.on) parts[ref] = { ...p, construction: true };
        else { const { construction: _was, ...rest } = p; parts[ref] = rest as typeof p; }
      }
      // (a line that only ENDS on a side of a step's figure cuts that side in two, and the pieces are named by the line's corner, never by the line (`d/seg@<side>@<corner>@...`, `regions.ts`): the names above miss it.
      // So the pieces the steps name are looked for before and after: one that is there now and would be gone is the step's profile lost, and the change is refused, after review of `in_2704`)
      const pieces = named.filter((r) => r.includes("@"));
      if (c.on && pieces.length) {
        const drawing = (ps: Readonly<Record<string, Part>>): Set<Ref> => new Set(regionsOf({ ...s, parts: Object.fromEntries(Object.entries(ps).filter(([, p]) => p.kind !== "face" && !((p.kind === "line" || p.kind === "corner" || p.kind === "circle") && p.derived))) }).parts.map((p) => p.ref));
        const [before, after] = [drawing(s.parts), drawing(parts)];
        if (pieces.some((r) => before.has(r) && !after.has(r))) return err(STEP_USES_LINE);
      }
      return ok({ ...s, parts });
    }
    case "toFace": return toFace(s, c);
    case "transformFigure": {
      const planeRef = s.parts[c.plane] ? c.plane : s.planeAlias?.[c.plane] ?? c.plane; // (a plane the history knew by the name a move gave it, `in_372`)
      const pl = s.parts[planeRef];
      if (!pl || pl.kind !== "plane") return err(`${c.plane} is not a plane`);
      const figure = new Set<Ref>(c.parts);
      // a text any of whose outlines is in the figure goes whole: its letters are one thing, made from its record (`dec_feature_text`)
      const texts = new Set(textsOf(s).length ? c.parts.flatMap((r) => { const t = textOfPart(s, r); return t ? [t.id] : []; }) : []);
      for (const id of texts) for (const r of partsOfText(s, id)) figure.add(r);
      const mats = c.turns.map((t) => about(t.axis, t.angle));
      const turn = (v: Vec3): Vec3 => mats.reduce((q, m) => [m[0] * q[0] + m[1] * q[1] + m[2] * q[2], m[3] * q[0] + m[4] * q[1] + m[5] * q[2], m[6] * q[0] + m[7] * q[1] + m[8] * q[2]] as Vec3, v);
      const kf = c.scale ?? 1;
      const move = (p: Vec3): Vec3 => { const q = turn(sub(p, c.pivot)); return add(add(c.pivot, [q[0] * kf, q[1] * kf, q[2] * kf]), c.translate); };
      const others = Object.values(s.parts).some((p) => p.origin === "drawn" && p.plane === planeRef && p.kind !== "face" && !figure.has(p.ref));
      const inPlace = pl.origin === "drawn" && !others;
      const target: Ref = inPlace ? pl.ref : c.newPlane;
      const parts: Record<Ref, Part> = { ...s.parts };
      if (inPlace) parts[pl.ref] = { ...pl, at: move(pl.at), u: turn(pl.u), v: turn(pl.v) };
      else {
        if (c.newPlane in s.parts) return err(`${c.newPlane} already exists`);
        // the plane the moved part of the sketch is taken to keeps the tie its plane had (`Plane.from`, after review of `in_2704`): one shape of several drawn on a cross section plane, moved by itself, still goes
        // with that plane when it is moved or turned, as the shapes left behind do (and as a shape that is alone on its plane does, whose plane is moved in place with its tie). A drawn plane the figure is on
        // that is itself moved all the time is not there to be tied to: only the tie it already has is passed on.
        const tie = pl.origin === "drawn" && pl.from && pl.from in s.parts ? pl.from : null;
        parts[c.newPlane] = { ref: c.newPlane, kind: "plane", origin: "drawn", plane: null, movable: false, at: move(pl.at), u: turn(pl.u), v: turn(pl.v), ...(pl.onBody ? { onBody: true as const } : {}), ...(pl.body ? { body: pl.body } : {}), ...(tie ? { from: tie } : {}), ...(c.keepFace && pl.face ? { face: pl.face, ...(pl.faceCuts ? { faceCuts: pl.faceCuts } : {}), ...(pl.faceOutline ? { faceOutline: pl.faceOutline } : {}), ...(pl.faceSide ? { faceSide: pl.faceSide } : {}) } : {}) };
      }
      for (const ref of c.planes ?? []) { const q = parts[ref]; if (q?.kind === "plane" && q.origin === "drawn" && ref !== target) parts[ref] = { ...q, at: move(q.at), u: turn(q.u), v: turn(q.v) }; }
      for (const ref of c.parts) {
        const p = s.parts[ref];
        if (!p || p.origin !== "drawn") return err(`${ref} is not a drawn part`);
        if (p.kind === "corner") parts[ref] = { ...p, at: move(p.at), plane: target };
        else if (p.kind === "circle") parts[ref] = { ...p, plane: target, radius: p.radius * kf };
        else if (p.kind === "line") parts[ref] = { ...p, plane: target };
      }
      return ok(textsMoved(inPlace ? { ...s, parts, planeAlias: { ...s.planeAlias, [c.newPlane]: pl.ref } } : bumpCounter({ ...s, parts }, idOf(c.newPlane)), texts, target, kf));
    }
    case "deletePart": {
      const p = s.parts[c.ref];
      if (!p) return err(`${c.ref} does not exist`);
      if (!p.movable && textOfPart(s, c.ref)) return err("Text: a letter's outline is made from the text and cannot be deleted by itself: change the text, or delete the whole text");
      if (!p.movable) return err(`${c.ref} is a reference and cannot be deleted`);
      const gone = goneWith(s, [c.ref]);
      const parts = untied(Object.fromEntries(Object.entries(s.parts).filter(([k]) => !gone.has(k as Ref))), gone);
      const relations = s.relations.filter((r) => !r.parts.some((x) => gone.has(x)));
      return ok(withoutParts(patternsWithout({ ...s, parts, relations }, gone), gone));
    }
    case "deleteParts": {
      // lines of a reference projection among them (a sketch deleted whole): the projection goes, and its lines with it (`dec_feature_project_edges`); a single line of one is deleted through `deleteProjection`
      const owned = new Set(projectionsOf(s).length ? c.refs.flatMap((r) => { const pr = projectionOfPart(s, r); return pr ? [pr.id] : []; }) : []);
      if (owned.size) { const t = withoutProjections(s, owned); return apply(t, { ...c, refs: c.refs.filter((r) => r in t.parts) }); }
      // outlines of a text among them (a sketch deleted whole, or the text selected with other lines): the text goes, and its outlines with it (`dec_feature_text`); a text alone is deleted through `deleteText`, which says what is made from it
      const written = new Set(textsOf(s).length ? c.refs.flatMap((r) => { const tx = textOfPart(s, r); return tx ? [tx.id] : []; }) : []);
      if (written.size) { const t = withoutTexts(s, written); return apply(t, { ...c, refs: c.refs.filter((r) => r in t.parts) }); }
      // several at once: everything built on any of them goes too (a part that an earlier one already took is not an error)
      const asked: Ref[] = [];
      for (const r of c.refs) {
        const p = s.parts[r];
        if (!p) continue;
        if (!p.movable && !(p.kind === "plane" && p.origin === "drawn")) return err(`${r} is a reference and cannot be deleted`); // (a plane a model drew its sketch on goes with the model, `in_1262`)
        asked.push(r);
      }
      // parts that are gone already are not an error, whether some of them or all: a corner left with nothing on it goes with its line now (`strandedCorners`), and a history made before that has later commands that delete it by name
      if (!asked.length) return ok(s);
      const gone = goneWith(s, asked);
      const parts = untied(Object.fromEntries(Object.entries(s.parts).filter(([k]) => !gone.has(k as Ref))), gone);
      return ok(textsWithout(projectionsWithout(withoutParts(patternsWithout({ ...s, parts, relations: s.relations.filter((r) => !r.parts.some((x) => gone.has(x))) }, gone), gone)))); // (the projections onto a plane that is gone go with it, `dec_feature_project_edges`, and the texts on it, `dec_feature_text`)
    }
    case "addRelation": {
      if (s.relations.some((r) => r.id === c.relation.id)) return err(`relation ${c.relation.id} already exists`);
      for (const r of c.relation.parts) if (!(r in s.parts) && !r.startsWith("b/")) return err(`relation uses ${r}, which does not exist`); // (a part of the body comes from the kernel, which may not have answered yet when a saved file is replayed in the browser: it is looked for when the compile has it, `in_316`)
      return ok(bumpCounter({ ...s, relations: [...s.relations, withAnchors(s, c.relation)] }, c.relation.id)); // (a circular edge of the body it names is described, so it can be found again, `in_309`)
    }
    case "removeRelation": {
      if (!s.relations.some((r) => r.id === c.id)) return err(`relation ${c.id} does not exist`);
      return ok({ ...s, relations: s.relations.filter((r) => r.id !== c.id) });
    }
    case "setRelationValue": {
      if (!s.relations.some((r) => r.id === c.id)) return err(`relation ${c.id} does not exist`);
      return ok({ ...s, relations: s.relations.map((r) => { if (r.id !== c.id) return r; const { lapsed: _l, driven: _d, ...rest } = r; return { ...relationUnlinked(c.locked === true ? rest : r) /* (locked, a read-only dimension drives again) */, value: c.value, locked: c.locked ?? r.locked }; }) }); // (a number set over a tied one, or its lock changed, lets it go, as for a step's number, `dec_named_parameters` point 6)
    }
    case "restoreRelations":
      return ok({ ...s, relations: s.relations.map((r) => { if (!c.ids.includes(r.id) || !r.lapsed) return r; const { lapsed: _l, locked: _k, ...rest } = r; return (r.value !== undefined ? { ...rest, locked: !r.driven } : rest) as typeof r; }) });
    case "lapseRelations":
      return ok({ ...s, relations: s.relations.map((r) => (c.ids.includes(r.id) && !r.driven /* (a read-only dimension holds nothing to let go of) */ ? { ...r, locked: false, lapsed: true as const } : r)) });
    case "addStep":
      if (s.steps.some((x) => x.id === c.step.id)) return err(`step ${c.step.id} already exists`);
      return ok(bumpCounter(eyesAfter({ ...s, steps: [...s.steps, sparing(s, c.step)] }, c.step), c.step.id));
    case "setStepParams": {
      const st = s.steps.find((x) => x.id === c.id);
      if (!st) return err(`step ${c.id} does not exist`);
      const untie = [...Object.keys(c.params).filter((k) => !c.keep?.includes(k)), ...(c.replace && c.keep ? Object.keys(st.links ?? {}).filter((k) => !(k in c.params)) : [])];
      // (a kept number is the step's as it stands here, not the one written in the command: after a change at an earlier step the formula gives another, and the command made again left the number it had then beside it)
      const kept = Object.fromEntries((c.keep ?? []).flatMap((k) => (st.params[k] === undefined ? [] : [[k, st.params[k]!]])));
      return ok({ ...s, steps: s.steps.map((x) => (x.id === c.id ? unlinked({ ...x, ...(c.parts ? { parts: [...c.parts] } : {}), params: c.replace ? { ...(x.params.spare !== undefined ? { spare: x.params.spare } : {}), ...(x.params.pieces !== undefined ? { pieces: x.params.pieces } : {}), ...c.params, ...kept } : { ...x.params, ...c.params, ...kept } }, untie) : x)) }); // (a number typed over a tied one lets it go)
    }
    case "removeStep":
      if (!s.steps.some((x) => x.id === c.id)) return err(`step ${c.id} does not exist`);
      return ok({ ...s, steps: s.steps.filter((x) => x.id !== c.id) });
    case "suppressStep": {
      // (the mark is put on or taken away, never set to false: a step that is not suppressed is written as it always was, so a file with nothing suppressed is the file it was before)
      const st = s.steps.find((x) => x.id === c.id);
      if (!st) return err(`step ${c.id} does not exist`);
      if (isSuppressed(st) === c.on) return ok(s);
      return ok({ ...s, steps: s.steps.map((x) => { if (x.id !== c.id) return x; const { suppressed: _s, ...rest } = x; return c.on ? { ...rest, suppressed: true as const } : rest; }) });
    }
    case "moveSteps": {
      // (only the order of the list changes: every step keeps its id, its numbers and its marks. Whether the new order can be made is not judged here: the History list refuses a move that puts a step before
      // what it needs before it is made, `interaction/reorder.ts`, and a file that holds a move is read as it was written)
      const order = movedSteps(s.steps, c.ids, c.before);
      if (typeof order === "string") return err(order);
      return ok(order.every((x, i) => x === s.steps[i]) ? s : { ...s, steps: order });
    }
    case "group": {
      const r = addGroup(s, c.id, c.items);
      return r.ok ? ok(bumpCounter(r.value, c.id)) : r;
    }
    case "ungroup": return removeGroup(s, c.id);
    case "setParameter": return setParameter(s, c.name, c.expr, c.as);
    case "removeParameter": return removeParameter(s, c.name);
    case "linkParam": return linkParam(s, c.id, c.key, c.expr);
    case "linkRelation": return linkRelation(s, c.id, c.expr);
    case "addSplit":
      if ((s.splits ?? []).some((r) => r.id === c.split.id)) return err(`${c.split.id} already exists`);
      return ok({ ...s, splits: [...(s.splits ?? []), c.split] });
    case "setSplit": case "updateSplit":
      if (!(s.splits ?? []).some((r) => r.id === c.id)) return err("that split is not there any more");
      return ok({ ...s, splits: s.splits!.map((r) => (r.id !== c.id ? r : c.type === "setSplit" ? { ...r, params: { ...r.params, ...c.params } } : { ...r, from: c.from, stamp: c.stamp })) });
    case "addDrawing": {
      if ((s.drawings ?? []).some((d) => d.id === c.drawing.id)) return err(`${c.drawing.id} already exists`);
      const bad = drawingProblem(c.drawing);
      if (bad) return err(bad);
      const list = [...(s.drawings ?? [])];
      list.splice(c.at ?? list.length, 0, c.drawing);
      return ok(bumpDrawingIds({ ...s, drawings: list }, c.drawing));
    }
    case "setDrawing": {
      if (!(s.drawings ?? []).some((d) => d.id === c.drawing.id)) return err(`there is no drawing ${c.drawing.id}`);
      const bad = drawingProblem(c.drawing);
      if (bad) return err(bad);
      return ok(bumpDrawingIds({ ...s, drawings: (s.drawings ?? []).map((d) => (d.id === c.drawing.id ? c.drawing : d)) }, c.drawing));
    }
    case "shareBlock": case "linkBlock": {
      if (!(s.drawings ?? []).length) return err("there is no drawing");
      // (the cells of a field are found by its key across the sheets: a sheet with the starting set and no grid of its own gets one made when it has the cell, `in_2746`)
      const touch = (d: Drawing): Drawing => {
        const g = gridOf(d);
        let hit = false;
        const rows = g.rows.map((r) => ({ ...r, cells: r.cells.map((q) => {
          if (q.kind) return q;
          const k = fieldKey(q.name);
          if (c.type === "shareBlock") { if (k in c.fields && q.shared) { hit = true; return { ...q, value: c.fields[k]! }; } return q; }
          if (k !== c.key) return q;
          hit = true;
          const { shared: _s, ...rest } = q;
          return { ...rest, ...(c.on ? { shared: true as const } : {}), ...(c.on && c.value !== undefined ? { value: c.value } : {}) };
        }) }));
        return hit ? { ...d, grid: { ...g, rows } } : d;
      };
      return ok({ ...s, drawings: (s.drawings ?? []).map(touch) });
    }
    case "deleteDrawing": {
      if (!(s.drawings ?? []).some((d) => d.id === c.id)) return err(`there is no drawing ${c.id}`);
      const left = (s.drawings ?? []).filter((d) => d.id !== c.id);
      const { drawings: _gone, ...rest } = s;
      return ok(left.length ? { ...rest, drawings: left } : rest);
    }
    case "moveDrawing": {
      const list = [...(s.drawings ?? [])], i = list.findIndex((d) => d.id === c.id);
      if (i < 0) return err(`there is no drawing ${c.id}`);
      list.splice(Math.max(0, Math.min(list.length - 1, c.to)), 0, ...list.splice(i, 1));
      return ok({ ...s, drawings: list });
    }
    case "hideBodies": {
      const now = new Set(s.hiddenBodies ?? []);
      for (const r of c.refs) { const key = bodyKeyOf(s, r); if (c.hidden) { now.delete(r); now.add(key); } else { now.delete(r); now.delete(key); } }
      const { hiddenBodies: _old, ...rest } = s;
      return ok(now.size ? { ...rest, hiddenBodies: [...now].sort() } : rest);
    }
    case "colorBodies": {
      const now = { ...(s.bodyColors ?? {}) };
      // (kept under the body's own name, not its ref: a lone body is always `b/body/o`, so a colour kept under that was worn by the next body made, `b/<id>/o` stays the one body's)
      for (const r0 of c.refs) { const r = bodyKeyOf(s, r0); delete now[r0]; if (c.color && /^#[0-9a-f]{6}$/i.test(c.color)) now[r] = c.color.toLowerCase(); else delete now[r]; }
      const { bodyColors: _old, ...rest } = s;
      return ok(Object.keys(now).length ? { ...rest, bodyColors: now } : rest);
    }
    case "paintBody": {
      const now = { ...(s.bodyPaint ?? {}) }, key = bodyKeyOf(s, c.ref);
      if (c.data) now[key] = c.data; else delete now[key];
      const { bodyPaint: _old, ...rest } = s;
      return ok(Object.keys(now).length ? { ...rest, bodyPaint: now } : rest);
    }
    case "glassBodies": {
      const now = { ...(s.bodyGlass ?? {}) };
      for (const r0 of c.refs) { const r = bodyKeyOf(s, r0); delete now[r0]; if (c.glass) now[r] = c.glass; else delete now[r]; }
      const { bodyGlass: _old, ...rest } = s;
      return ok(Object.keys(now).length ? { ...rest, bodyGlass: now } : rest);
    }
    case "glossBodies": {
      const now = { ...(s.bodyGloss ?? {}) };
      for (const r0 of c.refs) { const r = bodyKeyOf(s, r0); delete now[r0]; if (c.gloss !== null && c.gloss >= 0 && c.gloss <= 1) now[r] = c.gloss; else delete now[r]; }
      const { bodyGloss: _old, ...rest } = s;
      return ok(Object.keys(now).length ? { ...rest, bodyGloss: now } : rest);
    }
    case "keepChoice": return ok(keepChoice(s, c));
    case "sketchScan": {
      const part = s.parts[c.ref], sketch = part && "sketch" in part ? part.sketch : undefined;
      return ok(sketch ? { ...s, sketchScans: { ...s.sketchScans, [sketch]: c.scan } } : s);
    }
    case "sketchEyes": {
      const eyes = { ...(s.sketchEyes ?? {}) };
      for (const [k, on] of Object.entries(c.set)) if (on === null) delete eyes[k]; else eyes[k] = on;
      return ok({ ...s, sketchEyes: eyes });
    }
    case "held": return ok(s);
    case "refuse": return ok(s); // (the session says it and does not keep it as a step)
    case "setHard": { const hard = (s.hard ?? []).filter((b) => b !== c.body); return ok({ ...s, ...(c.on ? { hard: [...hard, c.body] } : hard.length ? { hard } : { hard: undefined }) }); }
    case "setFixed": { const fixed = (s.fixed ?? []).filter((b) => b !== c.body); return ok({ ...s, ...(c.on ? { fixed: [...fixed, c.body] } : fixed.length ? { fixed } : { fixed: undefined }) }); }
    case "useDefinition": {
      if (!c.key.trim()) return err("a definition needs a key");
      return ok({ ...s, manufacturing: { ...s.manufacturing, definitions: { ...s.manufacturing?.definitions, [c.key]: c.value } } });
    }
    case "setUse": { // (migration: an old project\'s marks become the laser route\'s marks, by the plane the lines are on)
      let cur: Scene = s;
      const byKey = new Map<string, Ref[]>();
      for (const r of c.refs) { const p = s.parts[r]; const plane = p && (p.kind === "line" || p.kind === "circle") ? p.plane : null; if (plane) byKey.set(`sketch/${plane}|laser-outline`, [...(byKey.get(`sketch/${plane}|laser-outline`) ?? []), r]); }
      for (const [key, refs] of byKey) {
        const marks = { ...(cur.manufacturing?.marks?.[key] ?? {}) };
        for (const r of refs) { if (c.use === "cut") delete marks[r]; else marks[r] = c.use; }
        const { [key]: _old, ...rest } = cur.manufacturing?.marks ?? {};
        cur = { ...cur, manufacturing: { ...cur.manufacturing, marks: Object.keys(marks).length ? { ...rest, [key]: marks } : rest } };
      }
      return ok(cur);
    }
    case "setMarks": {
      if (!c.key.trim()) return err("marks need a key");
      const { [c.key]: _old, ...rest } = s.manufacturing?.marks ?? {};
      const marks = Object.keys(c.marks).length ? { ...rest, [c.key]: { ...c.marks } } : rest;
      return ok({ ...s, manufacturing: { ...s.manufacturing, marks } });
    }
    case "setPlan": {
      if (typeof c.plan.id !== "string" || !c.plan.id) return err("a plan needs an id");
      const rest = (s.manufacturing?.plans ?? []).filter((p) => (p as { id?: string }).id !== c.plan.id);
      return ok({ ...s, manufacturing: { ...s.manufacturing, plans: [...rest, c.plan] } }); // (the newest is last: it is the one a dialog starts from)
    }
    case "glue": return addGlue(s, c.bodies);
    case "unglue": return removeGlue(s, c.body);
    case "keyway": return (s.keyways ?? []).some((k) => k.id === c.record.id) ? err(`the keyway ${c.record.id} is made already`) : ok({ ...s, keyways: [...(s.keyways ?? []), c.record] });
    case "modelPlay": return (s.models ?? []).some((m) => m.id === c.record.id) ? err(`the model ${c.record.id} is made already`) : ok({ ...s, models: [...(s.models ?? []), c.record] });
    case "rename": {
      const name = c.name.trim().slice(0, 60);
      const { [c.id]: _old, ...rest } = s.names ?? {};
      const names = name ? { ...rest, [c.id]: name } : rest;
      return ok({ ...s, names: Object.keys(names).length ? names : undefined });
    }
    case "setMaterial": {
      const m = c.material.trim();
      if (m.length > MATERIAL_MAX || /[\u0000-\u001f]/.test(m)) return err(`a material name is plain text of at most ${MATERIAL_MAX} letters`);
      const { [c.body]: _old, ...rest } = s.materials ?? {};
      const materials = m ? { ...rest, [c.body]: m } : rest;
      return ok({ ...s, materials: Object.keys(materials).length ? materials : undefined });
    }
    case "renameParameter": return renameParameter(s, c.from, c.to);
    case "setFits": { // (the surface clearances, whole: `dec_clearance_tool`)
      if (!fitsFrom(c.fits)) return ok(s); // (a project from the first trial of the tool has another shape: it opens, without those clearances)
      // (a parameter taken as a clearance is a length from here on, `paramtypes.ts`)
      const learned = c.fits.clearances.reduce((x, n) => learn(x, n, "length"), s);
      const set = { ...learned, fits: isUnused(c.fits) ? undefined : c.fits };
      return ok(learned.parameters === s.parameters ? set : refreshParameters(set));
    }
    case "setClearance": return Number.isFinite(c.value) && c.value >= 0 ? ok({ ...s, clearance: c.value || undefined }) : err("the clearance is a distance of nothing or more");
    case "pattern": { const r = addPattern(s, { id: c.id, kind: c.kind, parts: c.parts, plane: c.plane, params: c.params, ...(c.path ? { path: c.path } : {}) }); return r.ok ? ok(bumpCounter(r.value, c.id)) : r; }
    case "setPattern": return setPattern(s, c.id, c.params);
    case "breakPattern": return breakPattern(s, c.id);
    case "addProjection": { const r = addProjection(s, c.record); return r.ok ? ok(bumpCounter(r.value, c.record.id)) : r; }
    case "deleteProjection": return deleteProjection(s, c.id);
    case "addText": { const r = addText(s, c.record); return r.ok ? ok(bumpCounter(r.value, c.record.id)) : r; }
    case "setText": { const { type: _t, id, ...change } = c; return setText(s, id, change); }
    case "deleteText": return deleteText(s, c.id);
    case "gear": {
      const rec = { id: c.id, plane: c.plane, at: c.at, spec: c.spec, ...(c.turn ? { turn: c.turn } : {}), ...(c.meshWith ? { meshWith: c.meshWith } : {}) };
      const r = addGear(s, rec);
      if (!r.ok) return r;
      const made = bumpCounter(r.value, c.id);
      return ok(ownedSteps(made, rec, c.stepIds).scene); // (a gear that has a body made with it comes with the steps that make it, `in_598`, `in_608`)
    }
    case "setGear": return setGear(s, c.id, c.spec, c.at, c.turn, c.follower, c.stepIds);
    case "deleteGear": return deleteGear(s, c.id);
    case "couple": return addCoupling(s, c);
    case "setCoupling": return setCoupling(s, c.id, { ...(c.ratio !== undefined ? { ratio: c.ratio } : {}), ...(c.ka ? { ka: c.ka } : {}), ...(c.kb ? { kb: c.kb } : {}) });
    case "deleteCoupling": return deleteCoupling(s, c.id);
    case "pivot": return setPivot(s, c.body, c.point, c.dir, c.rest, c.face);
    case "deletePivot": return deletePivot(s, c.body);
    case "planetary": return addPlanetary(s, { id: c.id, plane: c.plane, at: c.at, spec: c.spec, ...(c.turn ? { turn: c.turn } : {}) }, c.stepIds);
    case "setPlanetary": return setPlanetary(s, c.id, c.spec, c.at, c.turn, c.stepIds);
    case "deletePlanetary": return deletePlanetary(s, c.id);
    case "batch": {
      let cur = s;
      // a run of addPart commands adds to one private copy of the parts, made once: copying every part for each one added was quadratic (a drawing of 4,000 parts took 6 seconds to import)
      let work: Record<Ref, Part> | null = null;
      let counter = cur.counter;
      const flush = (): void => { if (work) { cur = { ...cur, parts: work, counter }; work = null; } };
      // A history made before sketches stayed where they were drawn (`dec_normal_cad_sketches` stage 2, `in_1960`): a move, turn or scale of a body came with the carrying of its sketch (`transformFigure`) and, for a scale,
      // the locked sizes made bigger. Read now, the carrying of a sketch that is not on a face of the body is left out, so an old project and a new one mean the same: the sketch stays, the step moves the body.
      const moved = c.commands.find((sub) => sub.type === "addStep" && (sub.step.type === "move" || sub.step.type === "rotate" || sub.step.type === "scale") && Number(sub.step.params.follow) === 1);
      // (and a sketch on a face is carried only by the moves of the body whose face it is, or of every body)
      const mover = moved?.type === "addStep" ? moved.step.params.body : undefined;
      const onFace = (pl: Ref): boolean => { const q = s.parts[pl] ?? s.parts[s.planeAlias?.[pl] ?? ("" as Ref)]; return q?.kind === "plane" && q.onBody === true && (mover === undefined || q.body === mover); };
      // (a carrying that names a plane an earlier, left-out carrying would have made: its parts are still on the plane they were drawn on, so it is read as from there)
      const from = (sub: Extract<Command, { type: "transformFigure" }>): Ref => (s.parts[sub.plane] || s.planeAlias?.[sub.plane] ? sub.plane : s.parts[sub.parts[0] ?? ("" as Ref)]?.plane ?? sub.plane);
      const stays = (sub: Command): boolean => sub.type === "transformFigure" && !sub.byFace && !onFace(from(sub));
      const list = moved && c.commands.some((sub) => stays(sub) || (sub.type === "transformFigure" && from(sub) !== sub.plane)) ? c.commands.map((sub) => (sub.type === "transformFigure" && from(sub) !== sub.plane ? { ...sub, plane: from(sub) } : sub)).filter((sub) => !stays(sub) && !(sub.type === "setRelationValue" && moved.type === "addStep" && moved.step.type === "scale" && !c.commands.some((x) => x.type === "transformFigure" && !stays(x)))) : c.commands;
      for (const sub of list) {
        if (sub.type === "addPart") {
          work ??= { ...cur.parts };
          const part = checkedPart(cur, work, sub.part);
          if (typeof part === "string") return err(part); // all or nothing: the scene is returned unchanged by the caller
          work[part.ref] = part;
          const n = Number(idOf(part.ref).slice(idOf(part.ref).lastIndexOf("_") + 1));
          if (Number.isFinite(n) && n > counter) counter = n;
          continue;
        }
        flush();
        const r = apply(cur, sub);
        if (!r.ok) return r;
        cur = r.value;
        counter = cur.counter;
      }
      flush();
      return ok(cur);
    }
    default: return err(UNKNOWN_COMMAND); // (a file edited by hand or damaged)
  }
}

