// The scene: planes, drawn parts, steps and the relations list (`dec_clean_engine_design` section 3). This is the graph that is saved (`prin_graph_is_truth`):
// body parts are derived from the kernel result and are not saved; world parts are rebuilt on load. Scenes are plain data and never mutated: commands return new ones.
import { fromData as fitsFrom, type Fits } from "./fits.ts";
import type { Ref } from "../shared/ref.ts";
import { worldRef, formatId } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Part, Lookup } from "./part.ts";
import { derivedFaces } from "./loops.ts";
import type { Group } from "./groups.ts";
import type { PatternRecord } from "./repeat.ts";
import { withPatterns } from "./repeat.ts";
import type { ProjectionRecord } from "./projection.ts";
import { withProjections } from "./projection.ts";
import type { TextRecord } from "./text.ts";
import { withTexts, madeByAText } from "./text.ts";
import type { GearRecord } from "./gearscene.ts";
import type { PlanetaryRecord } from "./planetary.ts";
import type { Coupling } from "./coupling.ts";
import type { KeywayRecord } from "./modelkeyway.ts";
import type { ModelPlay } from "./modelplay.ts";
import type { GlueGroup } from "./glue.ts";
import type { Pivot } from "./pivot.ts";
import type { Drawing } from "./drawing.ts";
import { cloneGrid } from "./titlegrid.ts";
import { withGears, madeByAGear } from "./gearscene.ts";

/** A relation between parts. `parts` are listed mover first, then the references (held in place): the part selected FIRST moves and the ones selected before it stay (`in_196`, which reversed `in_90`). `kind` is a row id of the actions table. */
/** How a circular edge of the body looked when a relation was made to it (`in_309`): its centre, radius and facing, and how far along its facing it stood in the body's box (0 bottom, 1 top). The relation names the edge by where it was; if the body changes and that edge is gone, the edge that looks most like this one now is taken (`anchors.ts`). */
export interface EdgeAnchor {
  /** the lasting name of the edge or face (`dec_stable_reference_mechanism`), when it had one: it is looked for by this first, and by likeness when the body has no such name any more (`dec_normal_cad_sketches` stage 6, `in_1975`) */
  name?: string;
  /** with a ranked name `A|B#k`: how many pieces that line was in */
  ranked?: number;
  /** what bounded the pieces of the faces beside it (`edgeSidesSaid`; of a flat face, `sidesSaid`; of a corner, `name=side` for each face that meets there, joined by `;`), and what had divided them: by it the same piece is found after a cut is moved */
  beside?: string;
  cuts?: string[];
  /** a circular edge (the default), a straight edge (`center` is its middle, `radius` half its length, `normal` its direction), a corner (`radius` 0) or a flat face (`center` its middle, `normal` which way it faces; `in_313`); the last two are judged across `axis`, the facing of the sketch's plane (`in_310`) */
  kind?: "line" | "point" | "face";
  center: [number, number, number]; radius: number; normal: [number, number, number]; t: number;
  axis?: [number, number, number];
  /** the last step there was when this was written ("" for none), and the body the part was of (its name; none with one body): the description is taken through the moves, turns and scales that body has had since, so the relation follows the body (`dec_normal_cad_sketches` stage 4) */
  after?: string;
  body?: string;
  /** the relation was taken to this edge by likeness, or another part stands where the named one was: it is said (`in_3487`). Worked out at each compile, cleared when the name is found again */
  guessed?: 1;
}
/** What a mate keeps of one of its two sides: the lasting name (none where the model has none) and the ops that had divided it then. */
export interface MateName { name?: string; cuts?: string[]; /** what bounded the face then, where it was one piece of a divided one (`sidesSaid`) */ side?: string }
export interface Relation {
  id: string;
  kind: string;
  parts: Ref[];
  value?: number;
  locked?: boolean;
  /** a read-only (driven) dimension (`dec_feature_driven_dimensions`, `in_3488` question 19): `locked` is false, so the solver does not enforce it; its number is what the parts measure now, shown in brackets. A file made before has none */
  driven?: true;
  /** Small extra numbers a relation keeps (for example which side of a line, so a gap does not flip over). */
  params?: Record<string, number>;
  /** for each part that is a circular edge of the body: how it looked when the relation was made, to find it again when the body changes (`in_309`) */
  anchors?: Record<string, EdgeAnchor>;
  /** let go when the sketch it is in went with its face and what it ties the sketch to stayed (`in_1969`): it is not enforced (`locked` is false) and is shown broken, until it is deleted or locked again */
  lapsed?: true;
  /** of a mate: the lasting names of the two faces, edges or corners it is on (the mover's, the other's), by which they are found again (`mates.ts`); absent in a mate made before, which is found by its likeness */
  faces?: [MateName, MateName];
  /** of a mate: the last step when it was recorded: the body's moves and turns after it carry the recorded places */
  after?: string;
  /** the number is tied to a formula of named parameters (`dec_named_parameters`, `in_2691` question 12 a), as a step's is by `Step.links`: `value` holds its value now, so all that reads relations is unchanged. A file made before has none */
  link?: string;
}
/** A step of the history of building: extrude, round or bevel, move, rotate, scale, delete. It names the parts it uses by ref. */
export interface Step {
  id: string;
  type: "extrude" | "pushPull" | "edgeMod" | "move" | "rotate" | "scale" | "pattern" | "combine" | "hollow" | "cage" | "molding" | "deform" | "meshDetail" | "split" | "lip" | "reshape" | "revolve" | "loft" | "sweep" | "delete" | "solid" | "import" | "importMesh" | "toothChamfer" | "chamferBody" | "sewBodies" | "chamferEnds" | "carve" | "sculpt";
  parts: Ref[];
  params: Record<string, number | string>;
  /** numbers of this step that are tied to a formula of named parameters (`dec_named_parameters`): key → formula; `params[key]` holds its value now */
  links?: Record<string, string>;
  /** the step is suppressed (`dec_feature_history_rows`, `in_2704`): it stays in the list with its numbers and the model is made as if it were not there, until it is unsuppressed. Absent when it is not (a file from before has none) */
  suppressed?: true;
}
/** Whether a step is suppressed: kept in the list and left out of the model (`dec_feature_history_rows`). */
export const isSuppressed = (st: Step | undefined): boolean => st?.suppressed === true;
/**
 * Whether a hollow is made in front of the rounds and chamfers that stand just before it (`dec_hollow_remakes_rounds`): it is marked so (`early`, written when it is made after rounds) and its wall goes
 * inward. A wall outward (a negative thickness) leaves the body as the hollow's inside and makes a new outside round it, on which no edge has the name a round before it kept: made in front, every such
 * round was "line not found" and left out (a filleted block of 60 x 40 x 20 with a wall of 2 outward: 19 584 mm3, the square shell). So an outward wall is made where the list has it, on the rounded
 * body, whose offset is the even wall. Read from the thickness as it is now, since a hollow opened again keeps its mark and may change its sign.
 */
export const hollowGoesFirst = (st: Step): boolean => st.type === "hollow" && Number(st.params.early) === 1 && Number(st.params.thickness ?? 0) > 0;
/**
 * Whether a round or chamfer keeps the lasting name of every edge it is on (`enames`, `dec_stable_reference_mechanism`). One kept from before the names has only where its edges were and their rank among
 * the edges there (`ranks`), which says nothing on a body that was changed underneath it: a hollow made in front of such a round offsets the faces, the round is "line not found" and left out (the owner's
 * rolled cylinder of `in_425` with a wall of 2.3 inward: 2976.0 mm3 for 2475.6). So a hollow goes in front of a round only when the round can be found again by name (review of `in_3017`).
 */
export const roundKeepsNames = (st: Step): boolean => { const names = String(st.params.enames ?? "").split(";"); return st.type === "edgeMod" && st.parts.length > 0 && st.parts.every((_, i) => !!names[i]); };
/** A figure an extrude uses: the refs of its sides (or its circle), and those of each figure drawn inside it, which are holes. */
export interface Figure { outer: Ref[]; holes: Ref[][] }
/** A list of refs written as one string for a step's numbers: joined by commas, or, when a ref has a comma in it (a piece named after a body's edge, `body/e@12.2,25.3,5~...`), by the unit separator, which no name has (`in_1363`). */
export const joinRefs = (refs: readonly string[]): string => (refs.some((r) => r.includes(",")) ? refs.join("\u001f") + (refs.length === 1 ? "\u001f" : "") : refs.join(",")); // (one such ref has the separator after it, or it would be read as three: `in_2088`)
/** The refs of a list written by `joinRefs` (one written before, with commas, reads as it did). */
export const splitRefs = (t: string): string[] => (t.includes("\u001f") ? t.split("\u001f") : t.split(",")).filter(Boolean);
const group = (t: unknown, sep: string): string[][] => String(t ?? "").split(sep).filter(Boolean).map((g) => splitRefs(g));
/** The figures an extrude step uses: `parts` with its `holes` (`a,b;c`), then each of `also` (figures joined by `|`, each `outer>hole;hole`): sibling figures extruded together. */
export function figuresOf(st: Step): Figure[] {
  const out: Figure[] = [{ outer: st.parts, holes: group(st.params.holes, ";") as Ref[][] }];
  for (const f of String(st.params.also ?? "").split("|").filter(Boolean)) {
    const [o, h] = f.split(">");
    out.push({ outer: splitRefs(o ?? "") as Ref[], holes: group(h, ";") as Ref[][] });
  }
  return out;
}
/** The depth of each figure of an extrude step: the first uses `depth`; a sibling uses its own number in `alsoDepth` (`a|b`, in the order of `also`) when it has one, else the step's depth (`in_351`: two blocks made together can then be pulled apart). */
export function figureDepths(st: Step): number[] {
  const d = Number(st.params.depth ?? 0);
  const own = String(st.params.alsoDepth ?? "").split("|");
  return figuresOf(st).map((_, i) => { if (i === 0) return d; const n = own[i - 1] === undefined || own[i - 1] === "" ? NaN : Number(own[i - 1]); return Number.isFinite(n) ? n : d; });
}
/** The step's figures as its two params (`holes` for the first, `also` for the rest). */
export function figureParams(figs: Figure[]): Record<string, string> {
  const enc = (f: Figure) => f.holes.map((h) => joinRefs(h)).join(";");
  const out: Record<string, string> = {};
  if (figs[0] && figs[0].holes.length) out.holes = enc(figs[0]);
  if (figs.length > 1) out.also = figs.slice(1).map((f) => joinRefs(f.outer) + (f.holes.length ? ">" + enc(f) : "")).join("|");
  return out;
}
/** A step made from drawn figures (an extrude, a revolve): its figures are used up by it. */
export const usesFigures = (st: Step): boolean => st.type === "extrude" || st.type === "revolve" || st.type === "loft" || st.type === "sweep";
/**
 * The way a step's depth goes, as a factor: -1 when the step keeps a number below nothing (a cut down into the body, a push inward), else 1. The History list shows the number without it ("Extrude 5 mm" for a
 * pocket 5 deep), so a number given for the step is taken with it (`in_3017`: a pocket shown as 5 and typed 9 was made 9 the other way, into the air, and was gone).
 */
export const wayOf = (depth: number): 1 | -1 => (depth < 0 ? -1 : 1);
/** The same for one number of a step: the depth of an extrusion or of a push / pull has a way, every other number is as it is kept. */
export const stepWay = (st: Step, key: string): 1 | -1 => ((st.type === "extrude" || st.type === "pushPull") && key === "depth" ? wayOf(Number(st.params.depth)) : 1);
/** A formula with the other sign: what a number that goes the other way follows (a pocket's depth tied to `wall` is `-(wall)`). */
export const againstWay = (expr: string): string => `-(${expr.trim().replace(/^=/, "")})`;
/** The formula inside one that `againstWay` made (`wall` of `-(wall)`), or null when the formula is not of that form (`-(a)+(b)` is not: its first bracket closes before the end). */
const insideAgainst = (expr: string): string | null => {
  const t = expr.trim();
  if (!t.startsWith("-(") || !t.endsWith(")")) return null;
  let open = 0;
  for (let i = 1; i < t.length; i++) { if (t[i] === "(") open++; else if (t[i] === ")" && --open === 0 && i < t.length - 1) return null; }
  return open === 0 ? t.slice(2, -1) : null;
};
/**
 * Whether a formula given for a number of a step in its box is taken the way the step goes, as a plain number given there is (`doStepSet`): the step goes the other way and its number is either not tied yet
 * or tied by a formula kept that way (`-(wall)`). The box then shows the formula without the way (`wall`, beside "Extrude 9 mm"), and every name typed there keeps the pocket a pocket, the second as the
 * first (review of `in_3017`: `deep` typed over `-(wall)` was tied with no sign and the pocket was made into the air). A formula written with its own sign in a file from before is shown and taken as it is.
 */
export const formulaGoesWithStep = (st: Step, key: string): boolean => stepWay(st, key) < 0 && (!st.links?.[key] || insideAgainst(st.links[key]!) !== null);
/** The formula a number of a step is tied to, as its box shows it (`formulaGoesWithStep`); none when it is not tied. */
export const formulaShown = (st: Step, key: string): string | undefined => { const kept = st.links?.[key]; return kept === undefined ? undefined : formulaGoesWithStep(st, key) ? insideAgainst(kept)! : kept; };
/** An extrusion is linked to its sketch (the body is made from the sketch as it is now) unless it says `linked: 0`; a step of a file made before has no mark and is linked (`dec_sketch_body_link`, `in_2862`). */
export const isLinked = (st: Step): boolean => st.type !== "extrude" || Number(st.params.linked ?? 1) !== 0;
/** The sketch figures an unlinked extrusion was made from, as they were when it was unlinked (the kernel's sketch operations and the figures made of them, as JSON), or null (linked, nothing kept, or not readable). */
export function frozenOf(st: Step): { ops: unknown[]; made: { profile: string; holes: string[] }[] } | null {
  if (isLinked(st) || typeof st.params.frozen !== "string" || !st.params.frozen) return null;
  try {
    const f = JSON.parse(st.params.frozen) as { ops?: unknown; made?: unknown };
    return Array.isArray(f.ops) && Array.isArray(f.made) && f.made.length ? (f as { ops: unknown[]; made: { profile: string; holes: string[] }[] }) : null;
  } catch { return null; }
}
/** Every ref an extrude step stands on: its figures' sides and circles, holes and siblings too. */
export const figureRefs = (st: Step): Ref[] => figuresOf(st).flatMap((f) => [...f.outer, ...f.holes.flat()]);
export interface Scene {
  parts: Readonly<Record<string, Part>>;
  /** a scene kept in the history without its body parts (they are made again from the kernel when it is gone back to, `history.ts`, `in_899`); never saved and never the scene being shown */
  lean?: boolean;
  relations: readonly Relation[];
  steps: readonly Step[];
  /** selection groups, layered (`in_257`, `groups.ts`); absent when there are none */
  groups?: readonly Group[];
  /** the bodies (by the name they keep through the history) that are hard: they collide with each other while they are moved by hand (`dec_hard_bodies`, `in_473`) */
  hard?: readonly string[];
  /** the bodies (by name, as for `hard`) that stay where they are when a played body pushes on them: a wall, a casing; a hard body that is not here and has no joint is pushed aside (`dec_contact_push`, free push) */
  fixed?: readonly string[];
  /** what each body is made of (`in_565`, `dec_manufacturing_definitions`): body name (as for `hard`) to a material id, which the material libraries will check; a body with nothing here has no material */
  materials?: Readonly<Record<string, string>>;
  /** surface clearances (`dec_clearance_tool`): groups of faces and the modifiers they are paired with */
  fits?: Fits;
  /** the names the human gave (`in_1994`): a body's name (as for `hard`) or a sketch's id (`k_001`) to the words it is called by in the lists; one with nothing here goes by its number ("Body 2", "Sketch 3") */
  names?: Readonly<Record<string, string>>;
  /** the project's manufacturing section (`in_571`, `dec_manufacturing_definitions` point 4): copies of the machines (and later materials) the project used, by `kind/id@version`, so it reproduces its output when the library changes, and the plans (one per part, route and machine). Plain data; the manufacturing contract's types are not the operation layer's, so the interaction layer checks them. */
  manufacturing?: { definitions?: Readonly<Record<string, unknown>>; plans?: readonly unknown[]; /** a route's own roles for the lines of a drawing, by `part|route` and then by the line's ref (`in_603`): not the model's, which knows nothing of how a part will be made */ marks?: Readonly<Record<string, Readonly<Record<string, string>>>> };
  /** how close hard bodies may come to each other, mm: nearer than this counts as a collision; 0 (absent): only going into each other does (`dec_hard_bodies`) */
  clearance?: number;
  /** repeats of drawn figures that keep their numbers: their copies are made from these (`repeat.ts`) */
  patterns?: readonly PatternRecord[];
  /** reference projections of the body onto sketch planes (`dec_feature_project_edges`): their lines are made from these, and the compiler keeps their curves as the body is now (`projection.ts`) */
  projections?: readonly ProjectionRecord[];
  /** texts (`dec_feature_text`): what was typed, its font, height, place and angle; the outlines of the letters are made from these (`text.ts`), so a text can be changed as text later */
  texts?: readonly TextRecord[];
  /** gears that keep their numbers: their parts are made from these (`gearscene.ts`) */
  gears?: readonly GearRecord[];
  /** planetary sets that keep their numbers: each ties a sun, planets and a ring (gear records of their own) and a carrier together (`planetary.ts`) */
  planetaries?: readonly PlanetaryRecord[];
  /** links between two joints with a ratio: one moving moves the other (`coupling.ts`, `dec_mechanism_motion`) */
  couplings?: readonly Coupling[];
  /** gear assembly models that can be played: how each moves and which body is which part (`modelplay.ts`, `dec_gear_models`) */
  models?: readonly ModelPlay[];
  /** the keyed holes and shafts the keyway maker made, for Mesh to make the one that fits the other (`modelkeyway.ts`, `dec_keyway_maker`) */
  keyways?: readonly KeywayRecord[];
  /** bodies glued together: they move as one for motion (`glue.ts`, `dec_glue`) */
  glue?: readonly GlueGroup[];
  /** bodies that turn about an axis of their own, with no partner (`pivot.ts`, `in_912`) */
  pivots?: readonly Pivot[];
  /** the plane whose hidden sketch (what extrusions used up) is shown and snapped to while sketching in it (not part of the model, only of how it is looked at, `in_211`) */
  reveal?: Ref;
  /** with `reveal`: only this sketch of the plane is shown again, not every hidden one in it (the pencil of a body, the row of its sketch; `in_1960`) */
  revealSketch?: string;
  /** A figure moved on a plane of its own keeps that plane under its own name; the name the command gave to a new plane is kept here as another name for it, so a history made when a move made a new plane (more parts were left on the old plane then) still replays (`in_372`) */
  planeAlias?: Readonly<Record<string, Ref>>;
  /** the bodies (their refs, `b/<name>/o`) that are hidden (`dec_hidden_bodies`): not drawn, not hoverable, selectable or snapped to; how the model is looked at, not a step; absent when none is hidden */
  hiddenBodies?: readonly Ref[];
  /** the colour a body is drawn in when it is not the usual grey (`dec_body_colours`, `in_3036`): the body's ref to "#rrggbb"; how the model is looked at, not a step; absent when none */
  bodyColors?: Readonly<Record<Ref, string>>;
  /** what was spray painted on a body (`dec_spray_paint`): the body's ref to the packed colours (`paint/compiler/keep.ts`); absent when none */
  bodyPaint?: Readonly<Record<Ref, string>>;
  /** a body drawn as glass (`dec_body_colours`, `in_3040`): "tint" keeps its colour and lets the light through, "clear" is clear; absent when none */
  bodyGlass?: Readonly<Record<Ref, "tint" | "clear">>;
  /** how matte (0) or glossy (1) a body is drawn when not the usual (`dec_look_controls`); absent when none */
  bodyGloss?: Readonly<Record<Ref, number>>;
  /** the eye of each sketch that the person has turned (`in_2079`): true shown, false hidden; a sketch with none is shown until a step takes it, then hidden */
  sketchEyes?: Readonly<Record<string, boolean | "untilCut">>;
  /** by sketch: the scan it was made from, whole, so that its scan can be opened again (`dec_scan_sketch_reopen`) */
  sketchScans?: Readonly<Record<string, string>>;
  /** the doubts the person has answered with "Keep it": a step's id, or `sk:` and a sketch's, to the mark of what was answered about (`compiler/keptchoice.ts`); absent when none */
  kept?: Readonly<Record<string, string>>;
  /** the named parameters (`dec_named_parameters`): name → formula text (a number is a formula) */
  parameters?: Readonly<Record<string, string>>;
  /** what each parameter was found to be (`paramtypes.ts`, `in_3488` answer 22); absent when none is known */
  paramTypes?: Readonly<Record<string, "length" | "angle" | "number">>;
  /** the parameters whose number was typed while inches were in use and that nothing has used yet: kept as typed, turned into millimetres only if used as a length */
  paramInches?: readonly string[];
  /** the drawings: sheets of views of the model, kept as the recipe of each view (`dec_drawings`, `in_2708`); absent when there are none */
  drawings?: readonly Drawing[];
  /** the splits of the Split and key part screen (`dec_split_screen`): kept beside the model, never a step of it */
  splits?: readonly SplitRecord[];
  /** derived, not saved: for each cut step, the bodies (their names) it took material from, as the kernel found when it made them (`in_436`): deleting a body takes out the cuts made only in it */
  cutOf?: Readonly<Record<string, readonly string[]>>;
  /** derived, not saved: for each cut that is kept through (`dec_feature_through_cut`), how far from its plane it goes now, the way its depth points and the other way, in mm, as the kernel made it (null: not that way, or not known): what the cut's ghost is drawn to */
  cutReach?: Readonly<Record<string, readonly [number | null, number | null]>>;
  /** the number each drawn figure was given when it first appeared (`dec_sketch_recipe_synced`, `sketchnames.ts`): by the ref of its derived face; made again when commands are replayed, not saved */
  sketchNames?: Readonly<Record<string, number>>;
  sketchCount?: number;
  /** Id counter: ids are never reused, so replaying a command list gives the same names. */
  counter: number;
}

const X: Vec3 = [1, 0, 0];
const Y: Vec3 = [0, 1, 0];
const Z: Vec3 = [0, 0, 1];
const O: Vec3 = [0, 0, 0];

/** The world: the three planes, the three axes and the origin. Always references (origin "world", not movable). */
function worldParts(): Part[] {
  const w = (name: string) => worldRef(name);
  const base = { origin: "world" as const, plane: null, movable: false };
  return [
    { ...base, ref: w("O"), kind: "corner", at: O },
    { ...base, ref: w("X"), kind: "axis", at: O, dir: X },
    { ...base, ref: w("Y"), kind: "axis", at: O, dir: Y },
    { ...base, ref: w("Z"), kind: "axis", at: O, dir: Z },
    { ...base, ref: w("XY"), kind: "plane", at: O, u: X, v: Y, infinite: true }, // normal +Z
    { ...base, ref: w("XZ"), kind: "plane", at: O, u: X, v: Z, infinite: true }, // normal -Y
    { ...base, ref: w("YZ"), kind: "plane", at: O, u: Y, v: Z, infinite: true }, // normal +X
  ];
}

export function emptyScene(): Scene {
  const parts: Record<string, Part> = {};
  for (const p of worldParts()) parts[p.ref] = p;
  return { parts, relations: [], steps: [], counter: 0 };
}

export const lookup = (s: Scene): Lookup => (r) => s.parts[r];
export const hasPart = (s: Scene, r: Ref): boolean => r in s.parts;

/** The next id with a prefix ("e" for shapes, "r" for relations, "s" for steps). */
export const nextId = (s: Scene, prefix: string): string => formatId(prefix, s.counter + 1);
export const bumpCounter = (s: Scene, id: string): Scene => {
  const n = Number(id.slice(id.lastIndexOf("_") + 1));
  return Number.isFinite(n) && n > s.counter ? { ...s, counter: n } : s;
};

// ---- JSON in and out ----
/** One body cut into pieces on the splitter's screen: `from` is the model the pieces are cut from, as it was when last updated (the text of its JSON), and `stamp` says whether the model has changed since. */
export interface SplitRecord { id: string; body: string; params: Readonly<Record<string, number | string>>; from: string; stamp: string }

export interface SceneJson {
  version: 1;
  counter: number;
  parts: Part[]; // drawn parts only
  relations: Relation[];
  steps: Step[];
  groups?: Group[];
  patterns?: PatternRecord[];
  projections?: ProjectionRecord[];
  texts?: TextRecord[];
  gears?: GearRecord[];
  planetaries?: PlanetaryRecord[];
  couplings?: Coupling[];
  models?: ModelPlay[];
  keyways?: KeywayRecord[];
  glue?: GlueGroup[];
  pivots?: Pivot[];
  hard?: string[];
  fixed?: string[];
  materials?: Record<string, string>;
  fits?: Fits;
  names?: Record<string, string>;
  manufacturing?: { definitions?: Record<string, unknown>; plans?: unknown[]; marks?: Record<string, Record<string, string>> };
  clearance?: number;
  hiddenBodies?: Ref[];
  bodyColors?: Record<string, string>;
  bodyPaint?: Record<string, string>;
  bodyGlass?: Record<string, "tint" | "clear">;
  bodyGloss?: Record<string, number>;
  sketchEyes?: Record<string, boolean | "untilCut">;
  sketchScans?: Record<string, string>;
  kept?: Record<string, string>;
  parameters?: Record<string, string>;
  paramTypes?: Record<string, "length" | "angle" | "number">;
  paramInches?: string[];
  drawings?: Drawing[];
  splits?: SplitRecord[];
}
export function toJSON(s: Scene): SceneJson {
  return {
    version: 1,
    counter: s.counter,
    parts: Object.values(s.parts).filter((p) => p.origin === "drawn" && p.kind !== "face" && !madeByAGear(s, p.ref) && !madeByAText(s, p.ref)), // faces are derived, and so are a gear's parts and the outlines of a text
    relations: [...s.relations],
    steps: [...s.steps],
    ...(s.groups?.length ? { groups: s.groups.map((g) => ({ id: g.id, items: [...g.items] })) } : {}),
    ...(s.patterns?.length ? { patterns: s.patterns.map((r) => ({ ...r, parts: [...r.parts], params: [...r.params], ...(r.path ? { path: [...r.path] } : {}) })) } : {}),
    ...(s.projections?.length ? { projections: s.projections.map((r) => ({ ...r, curves: [...r.curves] })) } : {}),
    ...(s.texts?.length ? { texts: s.texts.map((r) => ({ ...r, at: [r.at[0], r.at[1]] as [number, number] })) } : {}),
    ...(s.gears?.length ? { gears: s.gears.map((g) => ({ ...g, at: [...g.at] as unknown as Vec3, spec: { ...g.spec } })) } : {}),
    ...(s.planetaries?.length ? { planetaries: s.planetaries.map((p) => ({ ...p, at: [...p.at] as unknown as Vec3, spec: { ...p.spec }, planetIds: [...p.planetIds] })) } : {}),
    ...(s.couplings?.length ? { couplings: s.couplings.map((c) => ({ ...c })) } : {}),
    ...(s.glue?.length ? { glue: s.glue.map((g) => ({ id: g.id, bodies: [...g.bodies] })) } : {}),
    ...(s.keyways?.length ? { keyways: s.keyways.map((k) => ({ ...k, at: [...k.at] as unknown as Vec3, dir: [...k.dir] as unknown as Vec3, ex: [...k.ex] as unknown as Vec3, span: [...k.span] as [number, number], nums: { ...k.nums } })) } : {}),
    ...(s.models?.length ? { models: s.models.map((m) => ({ ...m, driver: { ...m.driver }, followers: m.followers.map((f) => ({ ...f })), parts: { ...m.parts } })) } : {}),
    ...(s.pivots?.length ? { pivots: s.pivots.map((p) => ({ ...p, point: [...p.point] as unknown as Vec3, dir: [...p.dir] as unknown as Vec3 })) } : {}),
    ...(s.hard?.length ? { hard: [...s.hard] } : {}),
    ...(s.fixed?.length ? { fixed: [...s.fixed] } : {}),
    ...(s.materials && Object.keys(s.materials).length ? { materials: { ...s.materials } } : {}),
    ...(s.fits ? { fits: s.fits } : {}),
    ...(s.names && Object.keys(s.names).length ? { names: { ...s.names } } : {}),
    ...(s.manufacturing && (Object.keys(s.manufacturing.definitions ?? {}).length || s.manufacturing.plans?.length || Object.keys(s.manufacturing.marks ?? {}).length) ? { manufacturing: { ...(s.manufacturing.definitions ? { definitions: { ...s.manufacturing.definitions } } : {}), ...(s.manufacturing.plans ? { plans: [...s.manufacturing.plans] } : {}), ...(s.manufacturing.marks && Object.keys(s.manufacturing.marks).length ? { marks: Object.fromEntries(Object.entries(s.manufacturing.marks).map(([k, v]) => [k, { ...v }])) } : {}) } } : {}),
    ...(s.clearance ? { clearance: s.clearance } : {}),
    ...(s.hiddenBodies?.length ? { hiddenBodies: [...s.hiddenBodies] } : {}),
    ...(s.bodyColors && Object.keys(s.bodyColors).length ? { bodyColors: { ...s.bodyColors } } : {}),
    ...(s.bodyPaint && Object.keys(s.bodyPaint).length ? { bodyPaint: { ...s.bodyPaint } } : {}),
    ...(s.bodyGlass && Object.keys(s.bodyGlass).length ? { bodyGlass: { ...s.bodyGlass } } : {}),
    ...(s.bodyGloss && Object.keys(s.bodyGloss).length ? { bodyGloss: { ...s.bodyGloss } } : {}),
    ...(s.sketchEyes && Object.keys(s.sketchEyes).length ? { sketchEyes: { ...s.sketchEyes } } : {}),
    ...(s.sketchScans && Object.keys(s.sketchScans).length ? { sketchScans: { ...s.sketchScans } } : {}),
    ...(s.kept && Object.keys(s.kept).length ? { kept: { ...s.kept } } : {}),
    ...(s.parameters && Object.keys(s.parameters).length ? { parameters: { ...s.parameters } } : {}),
    ...(s.paramTypes ? { paramTypes: { ...s.paramTypes } } : {}),
    ...(s.paramInches ? { paramInches: [...s.paramInches] } : {}),
    ...(s.splits?.length ? { splits: s.splits.map((r) => ({ ...r, params: { ...r.params } })) } : {}),
    ...(s.drawings?.length ? { drawings: s.drawings.map((d) => ({ ...d, block: { ...d.block }, ...(d.grid ? { grid: cloneGrid(d.grid) } : {}), views: d.views.map((v) => ({ ...v, bodies: [...v.bodies], at: [...v.at] as [number, number] })) })) } : {}),
  };
}
export function fromJSON(j: SceneJson): Scene {
  if (j.version !== 1) throw new Error(`unknown scene version ${String(j.version)}`);
  const s = emptyScene();
  const parts: Record<string, Part> = { ...s.parts };
  for (const p of j.parts) parts[p.ref] = p;
  return { parts, relations: [...j.relations], steps: [...j.steps], counter: j.counter, ...(j.sketchScans ? { sketchScans: { ...j.sketchScans } } : {}), ...(j.splits?.length ? { splits: [...j.splits] } : {}), ...(j.hard?.length ? { hard: [...j.hard] } : {}), ...(j.fixed?.length ? { fixed: [...j.fixed] } : {}), ...(j.materials && Object.keys(j.materials).length ? { materials: { ...j.materials } } : {}), ...(j.names && Object.keys(j.names).length ? { names: { ...j.names } } : {}), ...(j.fits && fitsFrom(j.fits) ? { fits: j.fits } : {}), ...(j.manufacturing ? { manufacturing: { ...(j.manufacturing.definitions ? { definitions: { ...j.manufacturing.definitions } } : {}), ...(j.manufacturing.plans ? { plans: [...j.manufacturing.plans] } : {}), ...(j.manufacturing.marks ? { marks: Object.fromEntries(Object.entries(j.manufacturing.marks).map(([k, v]) => [k, { ...v }])) } : {}) } } : {}), ...(j.clearance ? { clearance: j.clearance } : {}), ...(j.groups?.length ? { groups: j.groups.map((g) => ({ id: g.id, items: [...g.items] })) } : {}), ...(j.patterns?.length ? { patterns: j.patterns.map((r) => ({ ...r, parts: [...r.parts], params: [...r.params] })) } : {}), ...(j.projections?.length ? { projections: j.projections.map((r) => ({ ...r, curves: [...r.curves] })) } : {}), ...(j.texts?.length ? { texts: j.texts.map((r) => ({ ...r, at: [r.at[0], r.at[1]] as [number, number] })) } : {}), ...(j.planetaries?.length ? { planetaries: j.planetaries.map((p) => ({ ...p, at: [...p.at] as unknown as Vec3, spec: { ...p.spec }, planetIds: [...p.planetIds] })) } : {}), ...(j.glue?.length ? { glue: j.glue.map((g) => ({ id: g.id, bodies: [...g.bodies] })) } : {}), ...(j.keyways?.length ? { keyways: j.keyways.map((k) => ({ ...k, at: [...k.at] as unknown as Vec3, dir: [...k.dir] as unknown as Vec3, ex: [...k.ex] as unknown as Vec3, span: [...k.span] as [number, number], nums: { ...k.nums } })) } : {}), ...(j.models?.length ? { models: j.models.map((m) => ({ ...m, driver: { ...m.driver }, followers: m.followers.map((f) => ({ ...f })), parts: { ...m.parts } })) } : {}), ...(j.couplings?.length ? { couplings: j.couplings.map((c) => ({ ...c })) } : {}), ...(j.pivots?.length ? { pivots: j.pivots.map((p) => ({ ...p, point: [...p.point] as unknown as Vec3, dir: [...p.dir] as unknown as Vec3 })) } : {}), ...(j.gears?.length ? { gears: j.gears.map((g) => ({ ...g, at: [...g.at] as unknown as Vec3, spec: { ...g.spec } })) } : {}), ...(j.sketchEyes && Object.keys(j.sketchEyes).length ? { sketchEyes: { ...j.sketchEyes } } : {}), ...(j.bodyColors && Object.keys(j.bodyColors).length ? { bodyColors: { ...j.bodyColors } } : {}), ...(j.bodyPaint && Object.keys(j.bodyPaint).length ? { bodyPaint: { ...j.bodyPaint } } : {}), ...(j.bodyGlass && Object.keys(j.bodyGlass).length ? { bodyGlass: { ...j.bodyGlass } } : {}), ...(j.bodyGloss && Object.keys(j.bodyGloss).length ? { bodyGloss: { ...j.bodyGloss } } : {}), ...(j.hiddenBodies?.length ? { hiddenBodies: [...j.hiddenBodies] } : {}), ...(j.kept && Object.keys(j.kept).length ? { kept: { ...j.kept } } : {}), ...(j.parameters && Object.keys(j.parameters).length ? { parameters: { ...j.parameters } } : {}), ...(j.paramTypes ? { paramTypes: { ...j.paramTypes } } : {}), ...(j.paramInches ? { paramInches: [...j.paramInches] } : {}), ...(j.drawings?.length ? { drawings: j.drawings.map((d) => ({ ...d, block: { ...d.block }, views: d.views.map((v) => ({ ...v, bodies: [...v.bodies], at: [...v.at] as [number, number] })) })) } : {}) };
}

/** The scene with its body parts replaced by these (derived from the kernel result; never saved). */
export function withBody(s: Scene, body: readonly Part[]): Scene {
  const parts: Record<string, Part> = {};
  for (const p of Object.values(s.parts)) if (p.origin !== "body") parts[p.ref] = p;
  for (const p of body) parts[p.ref] = p;
  return { ...s, parts };
}

/**
 * The faces derived from a scene's drawn parts, kept for the last few scenes (`in_727`): they depend on the parts and the steps only, and a change that leaves them as they were (a constraint, a number bubble, a body drawn again) had
 * every loop of every gear grouped and traced again. The same objects and the same steps are the same answer.
 */
const derivedKept: { input: Map<string, Part>; steps: readonly Step[]; out: ReturnType<typeof derivedFaces> }[] = [];
function derivedFor(s: Scene): ReturnType<typeof derivedFaces> {
  const input = Object.values(s.parts);
  const hit = derivedKept.find((k) => k.steps === s.steps && k.input.size === input.length && input.every((p) => k.input.get(p.ref) === p)); // (the same parts, in whatever order)
  if (hit) return hit.out;
  const out = derivedFaces(s);
  derivedKept.unshift({ input: new Map(input.map((p) => [p.ref, p])), steps: s.steps, out });
  if (derivedKept.length > 4) derivedKept.pop();
  return out;
}

/** The scene with its derived faces (closed loops, disks) rebuilt. */
export function withDerived(s0: Scene): Scene {
  const s = withGears(withProjections(withPatterns(withTexts(s0)))); // (the copies of the repeats that keep their numbers, made from the originals as they are now, and the gears made from their numbers)
  const parts: Record<string, Part> = {};
  for (const p of Object.values(s.parts)) if (p.kind !== "face" && !((p.kind === "line" || p.kind === "corner" || p.kind === "circle") && p.derived)) parts[p.ref] = p;
  const { faces, parts: made } = derivedFor({ ...s, parts });
  for (const a of made) parts[a.ref] = a;
  for (const f of faces) parts[f.ref] = f;
  return { ...s, parts };
}
