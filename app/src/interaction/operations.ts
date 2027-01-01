// The operations that take a number (`dec_interaction_spec`): extrude a closed figure, fillet or chamfer lines of the body (one operation: one way is a fillet, the other a chamfer), move, rotate or scale the body.
// An operation starts from the selection (the menu or a key), shows its number, and is finished by Enter or a click: that adds ONE step to the scene, so it undoes in one go.
import { isCutSketch } from "../operation/sketchnames.ts";
import { packSides } from "../shared/pieceside.mjs";
import { slashPull } from "./slash.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import { typedNumber, appendTyped } from "../shared/numbers.ts";
import { typedLength, appendLength, units } from "../shared/units.ts";
import type { Ref } from "../shared/ref.ts";
import { edgeDirection, moveCentre } from "./gizmo.ts";
import { patternStart, patternCommand } from "./pattern.ts";
import type { Mat3, Angles } from "../math/rotation.ts";
import { IDENTITY, about, aboutDir, then, anglesOf, stepsBetween } from "../math/rotation.ts";
import { motionOf, laterMotion } from "../operation/frames.ts";
import { mateStatus, canonBody } from "../operation/mates.ts";
import { glueOf } from "../operation/glue.ts";
import type { Rigid } from "../operation/frames.ts";
import type { Curved } from "../operation/part.ts";
import type { FaceEdit } from "./faceedit.ts";
import type { OffsetSource } from "./offset.ts";
import { offsetSource, offsetCommand } from "./offset.ts";
import { faceCapabilities, type FaceCaps } from "./facecaps.ts";
import { faceEdit, editCommand, figureBehindFace, linkedSideHeld } from "./faceedit.ts";
import { faceEdges } from "./offsetbody.ts";
import type { Vec3 } from "../math/vec.ts";
import { add, scale, sub, dot, cross, normalize } from "../math/vec.ts";
import { gearOfPart } from "../operation/gearscene.ts";
import { planetaryOfGear } from "../operation/planetary.ts";
import type { GearRecord } from "../operation/gearscene.ts";
import type { Scene, Relation, Step } from "../operation/scene.ts";
import { surfaceTriangles } from "./surfaces.ts";
import { isLinked, lookup, nextId, figureParams, figureRefs, figuresOf, joinRefs, usesFigures, hollowGoesFirst, roundKeepsNames, wayOf } from "../operation/scene.ts";
import { materializeFigures, materializedSteps } from "../operation/materialize.ts";
import { planeFigure, derivedPlanes, planeWithDerived } from "../operation/tied.ts";
import { rimRanks, edgeSignatures } from "../operation/rims.ts";
import { roundCapabilities } from "../operation/roundcaps.ts";
import type { RoundCaps } from "../operation/roundcaps.ts";
import type { Figure } from "../operation/scene.ts";
import type { Part } from "../operation/part.ts";
import { normalOfPlane, pointOf, curveMid, loopPoints } from "../operation/part.ts";
import type { Command } from "../operation/commands.ts";
import { apply } from "../operation/commands.ts";
import { actionsFor, measureAction } from "./actions.ts";
import { BODY_OBJECT } from "./engine.ts";
import { drawnRef, formatId } from "../shared/ref.ts";
import { objectOf, bodyCentre, figurePartsOf } from "./objects.ts";
import { revolveStart, revolveCommand, middleOf } from "./revolve.ts";
import { loftCommand } from "./loft.ts";
import { sweepCommand } from "./sweep.ts";
import { walkPath } from "../operation/path.ts";
import { mirrorStart, mirrorCommand } from "./mirror.ts";
import { partCorners, reshapeCommand, bodyIdOf } from "./reshape.ts";
import { settings } from "../shared/settings.ts";
import { bodySizes } from "./scalepoint.ts";
import { featureAsked, roundNotFeature, mirrorFor, featureParam } from "./featurerepeat.ts";
import type { FeatureAsk } from "./featurerepeat.ts";
import { outlineText } from "./engine.ts";
import { planeForDrawing } from "./tools.ts";

/** The smallest fillet, chamfer or hollow wall a step is made with (a hollow of 0.001 mm came back as the body unchanged, with no word, in the sweep of `in_2472`): a drag that lets go at a thousandth of a millimetre made two steps that the kernel could not finish (`model_88`, `in_2457`-range). */
export const MIN_ROUND_MM = 0.01;

export type OpKind = "extrude" | "pushpull" | "offset" | "edge" | "move" | "rotate" | "scale" | "dimension" | "linear" | "circular" | "copy" | "hollow" | "split" | "revolve" | "loft" | "sweep" | "mirror" | "offsetplane";
export interface Op {
  kind: OpKind;
  /** the parts it works on: the lines or circle of a figure, a face of the body, the lines of the body, the body, or the corners of a drawn figure */
  parts: Ref[];
  /** the value typed so far (a string, so "1." and "-" can be typed); empty = use `value` */
  typed: string;
  /** an extrusion that goes its depth each way from the sketch's plane: both halves of its arrow are chosen (`in_3240`) */
  twoWay?: boolean;
  /** a typed dimension that was refused: its text, kept only while the refusal flashes (`in_366`) */
  refused?: string;
  /** the value from a handle that is being dragged */
  value: number | null;
  /** move: where the arrows stood as it began, and how many steps there were (`moveOffset`): the position the bubble shows is how far it has gone since, over all its drags (`in_230`) */
  from?: Vec3;
  stepsAt?: number;
  /** move: how far it had gone along the axis when a number began to be typed (what is typed is the position, so the step is what is missing) */
  typedBase?: number;
  /** move and rotate: 0 = X, 1 = Y, 2 = Z (for a drawn shape: 0 = along the plane's first axis, 1 = along its second) */
  axis: 0 | 1 | 2;
  /** fillet / chamfer: which of the round rims sharing a centre each edge is (`rimRanks`), so that the step finds it again when sizes change */
  ranks?: string;
  /** fillet / chamfer: the two flat faces each straight edge lies between (`edgeSignatures`) */
  sigs?: string;
  /** the lock by the number, pressed while the step a drag made is still open: the step is made with it (`op:lock`) */
  locked?: boolean;
  /** extrude: the step's params for the figures drawn inside the one extruded (holes in it) and for sibling figures extruded with it */
  figs?: Record<string, string>;
  /** extrude and push / pull: the figure's or face's middle and the direction along which the distance is measured */
  origin: Vec3 | null;
  normal: Vec3 | null;
  /** push / pull, extrude, fillet / chamfer: a step has been made for this operation (more drags and typed numbers replace it, so the value is the total since the operation began) */
  made: boolean;
  /** a move, turn or scale that stays open after its step was made by a drag (its steps are not replaced by the next drag, so `made` stays false): the first undo takes that step back, it does not only put the open tool away (`in_2929`) */
  stepped?: boolean;
  /** push / pull and extrude: the size the bubble shows and takes is `base + scale * value` (the thickness of the body along the face and typing the size you want; a round face shows its diameter) */
  dim?: { base: number; scale: number };
  /** what the number of a pulled flat face measures (`in_2045`): from the spot on the face (where it was clicked, else its middle) straight back through the body to where the body ends */
  measured?: { from: Vec3; to: Vec3 };
  /** push / pull of several flat faces at once: each face's own direction and middle (the first is `normal` and `origin`) */
  faces?: { normal: Vec3; origin: Vec3 }[];
  /** fillet / chamfer: where each edge's arrow stands (the edges themselves are gone once the step is made) */
  edges?: { mid: Vec3; dir: Vec3; /** a straight edge: its two ends, the first being where the sizes start (`in_2130`) */ ends?: [Vec3, Vec3]; /** a round rim: its circle, for an arrow turned about it to where a face of the round was clicked */ circle?: { center: Vec3; normal: Vec3; radius: number } }[];
  /** linear and circular repeat: what each field starts as, and what has been typed in it (empty = as it starts); `axis` is the field typing goes to */
  pat: string[];
  /** a repeat reopened: the record (a repeat of a drawn figure) or the step (a repeat of the body) whose numbers it sets again (`in_257`) */
  editPattern?: string;
  /** a repeat or a mirror begun on a feature (`dec_feature_feature_repeat`, `in_2704`): the feature's step, whether it (`on`) or the whole body is repeated (the bar's switch), and the room the feature takes (where the arrows start) */
  feat?: { step: string; on: boolean; box: { lo: Vec3; hi: Vec3 } | null; /** a mirror begun with one flat face selected: that face, the plane the whole body is mirrored in (as it was before a feature could be) */ plane?: { p: Vec3; n: Vec3 } | null };
  /** a repeat begun on a face whose feature cannot be repeated on its own: the sentence that says so and that the whole body is repeated (said once, as it begins) */
  featNote?: string;
  /** a move of the whole body by a vector, from dragging the body free (`in_291`): one step that moves it all the way; the arrows' single axis is not used */
  free?: Vec3;
  /** the point of the body that was pressed, in a free drag (`in_346`): when the mates hold the body back, it is this point that is brought as near the pointer as they allow, by turning as well as moving */
  grab?: Vec3;
  /** a move, turn or scale of one body of several: whose sketches go with it (its name; "-": none) */
  carryOnly?: string;
  editStep?: string;
  /** a fillet or chamfer opened again (`in_2139`): the step it changes; what it makes replaces that step's numbers, the rest of the step stays */
  roundStep?: string;
  /** an extrusion opened again (`in_2139`): the step whose depth it changes */
  stepOpen?: string;
  /**
   * a step opened again by its pencil (`in_3017`, rows 6, 7 and 19 of `docs/reviews/modelling_session_2026-12-17.md`): the number in the bubble is the step's own, the one its row of the History list shows, and
   * this is the word beside it. A number typed is that number the way the step goes (a cut stays a cut, a push a push; a minus is the other way), not a thickness measured behind the face (`asStepNumber`)
   */
  stepNumber?: "Depth" | "Distance";
  /** a move, turn or scale of a body opened again (`in_2140`): the command that made it (the step and the sketches it carried); the first change takes it out and makes it again with the total, and Esc puts it back */
  wasCmd?: Command;
  patStart?: number[];
  /** linear repeat: the direction the helper bubbles stand on (`in_236`) */
  along?: 0 | 1 | 2;
  /** rotate the body: the three angles typed so far (X, Y, Z) as the body is to be turned (empty = as it is now) */
  rot: [string, string, string];
  /** a scale of a body: the factor along each axis when an axis arrow has been pulled (`dec_scale_axes`); absent for the same factor every way */
  axes?: [number, number, number];
  /** a scale of a body: its lengths along X, Y and Z as the scale began, which a typed size is divided by to give the factor (`scalepoint.ts`, `in_2705`); absent while the kernel has no box for it */
  size0?: Vec3;
  /** a scale all together: the length typed for the body's longest side, as text (the factor follows it); and whether the keys type into that box, not the factor's (Tab goes between them) */
  sizeTyped?: string;
  sizeField?: boolean;
  /** revolve: the orb began out in space beside the figure, which has no straight side (`in_1194`) */
  revBeside?: true;
  /** revolve: each figure selected (its outer sides or circle and the figures inside it) and its middle */
  revFigs?: { fig: Figure; middle: Vec3 }[];
  /** loft (`dec_loft_sketches`): the sketches in the order picked (each its outer sides or circle and the figures inside it), how they are joined, and for each its start point (corners moved on) and direction */
  /** mirror (`in_433`, `in_437`): the box of what is mirrored, where the plane stands along each axis (the arrows end there) and which axis is in force */
  mirrorBox?: { lo: Vec3; hi: Vec3 };
  mirrorAt?: Vec3;
  mirrorAxis?: 0 | 1 | 2;
  /** mirror: the box is flat (a figure): no arrow across its own plane */
  mirrorFlat?: boolean;
  /** sweep (`dec_sweep`): the shape carried (its outer sides or circle and the figures inside it) and the path it is carried along, as the step stores it */
  sweepFig?: Figure;
  sweepLines?: Ref[];
  /** "path": a copy of the shape stands square on the path (`dec_sweep_modes`, the default of a new sweep); "sketch": it is carried from where it is drawn. */
  sweepPlace?: "path" | "sketch";
  loftFigs?: Figure[];
  loftRuled?: boolean;
  loftSplit?: boolean;
  loftShift?: number[];
  /** the distance typed between sketch i and i + 1, as text (`in_535`) */
  loftGaps?: string[];
  /** the distances between sketches are along the straight line between their middles, not along the normal of the earlier sketch's plane (`in_537`) */
  loftStraight?: boolean;
  loftRev?: boolean[];
  advTyped?: string;
  advValue?: number | null;
  revField?: 0 | 1;
  /** hollow: the faces left open, each as `nx,ny,nz,d,px,py,pz`, joined by `;` (`in_391`) */
  openFaces?: string;
  /** a move or a turn: the axes of the mover when it has been turned (`in_417`): the arrows pull along them and the rings turn about them; absent for the world axes */
  frame?: [Vec3, Vec3, Vec3];
  /** the turned axes put aside by a click on the sphere (back to true x, y, z): a second click brings them back, the sphere has not moved (`in_419`) */
  frameKept?: [Vec3, Vec3, Vec3];
  /** hollow: the faces named are kept as the walls (the others open), or are the open ones, or nothing is open (`in_393`) */
  hollowMode?: "keep" | "open" | "closed";
  /** push / pull of a round face: the face (the radius changes by the distance) */
  curved?: Curved;
  /** the Mover on a whole round wall with no figure to move: the wall (a step that moves its surface sideways, `dec_surfaces_by_geometry`) */
  wall?: Curved;
  /** a round wall turned about a tilted axis (a turned body): where the axis is (`in_224`) */
  roundAxis?: { center: Vec3; dir: Vec3 };
  /** offset: the drawn figure the copy is made from */
  off?: OffsetSource;
  /** push / pull of a face the body already has: the step to change instead of adding a prism (`faceedit.ts`) */
  edit?: FaceEdit;
  /** the extrusion that made the flat face pulled, when the pull is not an edit of its depth because a later step built on it (`inOrder`): a pull the kernel refuses can then say where that depth can still be changed (`in_2689`, `change-boss-height-by-its-face-refused-after-chamfer`) */
  madeBy?: string;
  /** a fillet or chamfer face: there is no prism to fall back on */
  rounded?: boolean;
  /** this time reposition the face's surface instead (the step that made the face could not take the size) */
  noEdit?: boolean;
  /** a fillet of one edge whose size changes along it (`in_406`): `value` is the size at the start of the edge and `endTyped` (empty: the same) the size at its other end */
  /** what can be done to the edges chosen (`dec_edge_round_description`): which can be rounded, the sizes they can take, the largest size, the faces a first distance can lie along; made once by `startOp` */
  round?: RoundCaps;
  /** what the face pushed or pulled can do (`operation/facecaps.ts`, `in_2241`): its class and the choices the bar offers */
  face?: FaceCaps;
  variable?: boolean;
  endTyped?: string;
  /** `endTyped` was typed by the person, not only filled in as the step being opened again has it: typed, it replaces the step's formula like any typed number (`interaction/runop.ts`, `typedKeys`) */
  endGiven?: true;
  /** a chamfer with a distance along each face (`dec_chamfer_two_distances`): `typed` is the distance along the face that is highlighted, `endTyped` the one along the other; `dfaceIx` is which of the faces the edges share it is */
  twoDist?: boolean;
  /** a fillet or chamfer on a hollowed body: false leaves the inside of the edge as it is (the "Even wall" switch off, `in_2691` question 15 b, `dec_hollow_remakes_rounds`); otherwise the inside is rounded with it, as before */
  evenWall?: boolean;
  /** the lasting name of the face a push or pull began on, kept with the operation: the model one step back, which the picture is made from while the arrow is dragged again, may not have the face yet (its answer is the kernel's last, a preview) */
  stable?: string;
  /** the setting of the bar, Fillet or Chamfer (`in_2130`): a typed number is of this kind; pulling the arrow sets it from the way it is pulled (out a fillet, in a chamfer) */
  mode?: "fillet" | "chamfer";
  /** a round or chamfer's face pulled to change its step: the kind it is to be after (the bubble's icon swaps it, `in_2138`) */
  roundMode?: "fillet" | "chamfer";
  /** the kind that was chosen (the bar or the bubble's icon): the arrow pulled out makes it, pulled in makes the other (`in_2133`) */
  pick?: "fillet" | "chamfer";
  dfaceIx?: number;
  /** the number being typed is the end one (Tab switches) */
  /** a size that changes along the edge is given by sections (`in_2128`): the edge is cut into `sections` equal parts (default 2), `stops` are the sizes typed at the cuts between them, in order (empty: the round runs on between its neighbours) */
  sections?: number;
  stops?: string[];
  /** which number is being typed: 0 the start, 1 the end, 2 and on the cuts in order, 99 the number of sections (Tab goes round, `in_410`, `in_2128`) */
  varField?: number;
  /** rotate: the point it turns about (the rotator's centre; you can move it) */
  pivot: Vec3 | null;
  /** move and rotate: the body, or a drawn shape (its corners are `parts`, its plane is `plane`) */
  /** `sheet`: a cross section plane, moved by its arrows as a body is (`in_2186`) */
  target: "body" | "shape" | "plane" | "part" | "sheet";
  /** a corner, an edge or a face of the body moved or turned (`target` "part", `dec_direct_shape_editing`): the corners it is made of as it began, the body they are in (its name when there are several) and where the steps made since began */
  sub?: Vec3[];
  bodyId?: string;
  plane: Ref | null;
  /** a sketch plane moved whole (`in_2210`, `in_2214`): it, the planes made from it and all they hold go together */
  wholePlane?: Ref;
  /** the operation came from selecting something (its handle showed up by itself): it ends when the drag does, instead of staying open */
  auto: boolean;
  /** the arrow that showed by itself for a selection was dragged, which keeps it open (`auto` false): it was not opened by its key, the ring or a number, so the letter keys are still the tools' until a name is in its box (`dec_named_parameters`, Built point 5) */
  byArrow?: boolean;
  /** dimension: what the number is called and its unit */
  field?: string;
  unit?: string;
}

export const OP_UNIT: Record<OpKind, string> = { offsetplane: "mm", mirror: "", loft: "", sweep: "", revolve: "deg", hollow: "mm", split: "mm", extrude: "mm", pushpull: "mm", offset: "mm", edge: "mm", move: "mm", rotate: "deg", scale: "x", dimension: "mm", linear: "mm", circular: "mm", copy: "mm" };
export const OP_FIELD: Record<OpKind, string> = { offsetplane: "Offset plane", mirror: "Mirror", loft: "Loft", sweep: "Sweep", revolve: "Angle", hollow: "Wall", split: "Depth", extrude: "Distance", pushpull: "Distance", offset: "Offset", edge: "Fillet", move: "Move", rotate: "Angle", scale: "Factor", linear: "Repeat", circular: "Repeat", copy: "Repeat", dimension: "Value" };

/** How far apart the two pieces of a split are set; the step keeps it and its History row changes it. */
const SPLIT_GAP_MM = 10;

export type StartResult = { ok: true; op: Op } | { ok: false; why: string };

/** A scale of bodies: their lengths as it begins, for the size that can be typed in place of the factor (`in_2705`). */
const sizesAsBegun = (scene: Scene, parts: readonly Ref[]): { size0?: Vec3 } => { const s = bodySizes(scene, parts); return s ? { size0: s } : {}; };
const centroid = (pts: Vec3[]): Vec3 => scale(pts.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / Math.max(1, pts.length));

/** The drawn closed figure in this selection (its face), if the selection is exactly that. */
// (what a plane takes along, `planeFigure`, `derivedPlanes`, `planeWithDerived`: `operation/tied.ts`, where the move of a cross section plane reads it too, `in_2704`)
export { planeFigure, derivedPlanes, planeWithDerived };

/** The drawn closed figures selected, when they are all on one plane (a sibling figure, or one inside another, is extruded together with it). */
function drawnFaces(scene: Scene, parts: Part[]): Extract<Part, { kind: "face" }>[] {
  const faces = parts.map((p) => drawnFace(scene, [p]));
  const all = faces.filter((f): f is Extract<Part, { kind: "face" }> => !!f);
  return all.length === parts.length && all.length > 0 && all.every((f) => f.plane === all[0]!.plane) ? all : [];
}

/** The drawn face whose outline is exactly these sides (a circle: its disk). */
function faceOfSides(scene: Scene, sides: readonly Ref[]): Extract<Part, { kind: "face" }> | null {
  if (sides.length === 1) { const p = scene.parts[sides[0]!]; return p ? drawnFace(scene, [p]) : null; }
  const want = new Set<string>(sides);
  for (const f of Object.values(scene.parts)) if (f.kind === "face" && f.origin === "drawn" && f.loop.length === want.size && f.loop.every((l) => want.has(l))) return f;
  return null;
}

/** The triangles of the closed sketches an extrude or a revolve is made from, and the way a positive depth goes (`in_481`, `in_482`): null for any other operation. */
export function extrudeCap(scene: Scene, op: Op): { tris: number[]; normal: Vec3 } | null {
  if (op.kind !== "extrude" && op.kind !== "revolve" && op.kind !== "sweep") return null;
  if (op.kind !== "sweep" && !op.normal) return null;
  const refs = op.kind === "revolve" && op.revFigs?.length ? op.revFigs.flatMap((f) => f.fig.outer) : op.kind === "sweep" && op.sweepFig ? op.sweepFig.outer : op.parts;
  const parts = refs.map((r) => scene.parts[r]).filter((p): p is Part => !!p);
  const get = lookup(scene);
  // an extrude: every figure pulled (the first is the operation's parts, the others are with its numbers), each by the face that has exactly its sides. A side between two pieces of a shape cut by lines belongs to both
  // pieces, so asking each side for its face gave the piece beside the one pulled, and the second figure was not shown at all (`in_1970`)
  const whole = op.kind === "extrude" ? figuresOf({ id: "", type: "extrude", parts: op.parts, params: op.figs ?? {} }).map((fig) => faceOfSides(scene, fig.outer)) : [];
  const faces = whole.length && whole.every((f) => f) ? (whole as Extract<Part, { kind: "face" }>[]) : drawnFaces(scene, parts);
  const tris = faces.filter((f, i) => faces.indexOf(f) === i).flatMap((f) => surfaceTriangles(get, f) ?? []);
  if (!tris.length) return null;
  const [a, b, c] = [0, 1, 2].map((k) => [tris[3 * k]!, tris[3 * k + 1]!, tris[3 * k + 2]!] as Vec3);
  const n = cross(sub(b!, a!), sub(c!, a!));
  return { tris, normal: op.normal ?? (Math.hypot(...n) > 1e-12 ? ([n[0] / Math.hypot(...n), n[1] / Math.hypot(...n), n[2] / Math.hypot(...n)] as Vec3) : ([0, 0, 1] as Vec3)) };
}

/**
 * What to say while a loft or a sweep waits for its things to be clicked (`in_2664`): what is picked so far and what is still to pick, and, when it is enough, that the pulsing button or Enter starts it. Null for any other operation.
 */
export function pickingHint(scene: Scene, selection: readonly Ref[], kind: OpKind): string | null {
  const parts = selection.map((r) => scene.parts[r]).filter((p): p is Part => !!p);
  if (kind === "sweep") {
    const shapes = parts.filter((p) => !!drawnFace(scene, [p])).length;
    const lines = parts.filter((p) => p.kind === "line" && !drawnFace(scene, [p])).length;
    if (!shapes && !lines) return "Sweep: click the closed sketch to carry (the shape), then the lines and arcs of the path";
    if (!shapes) return (lines > 1 ? `Sweep: ${lines} path lines picked. Now click the closed sketch to carry along it` : `Sweep: 1 path line picked. Now click the closed sketch to carry along it`);
    if (shapes > 1) return "Sweep carries one closed sketch: click the extra sketch again to take it out";
    if (!lines) return "Sweep: shape picked. Now click the lines and arcs of the path, one after another";
    const r = startOp(scene, selection, "sweep");
    return r.ok ? (lines > 1 ? `Sweep: shape and ${lines} path lines picked. Press the pulsing button or Enter for the options (click more path lines to lengthen it)` : `Sweep: shape and 1 path line picked. Press the pulsing button or Enter for the options (click more path lines to lengthen it)`) : `Sweep: ${r.why}`;
  }
  if (kind === "loft") {
    const faces = parts.filter((p) => !!drawnFace(scene, [p])).length;
    if (!faces) return "Loft: click the closed sketches to join, in the order they are to be joined";
    if (faces < 2) return "Loft: one sketch picked. Click at least one more";
    const r = startOp(scene, selection, "loft");
    return r.ok ? `Loft: ${faces} sketches picked. Press the pulsing button or Enter for the options (click more to add)` : `Loft: ${r.why}`;
  }
  return null;
}
/** Can this thing be one of what an operation that is waiting is given (`in_465`)? A sweep takes a closed sketch (its shape) or a line that is no part of one (its path), a loft closed sketches; any other operation, what it can start from alone. */
export function canPickFor(scene: Scene, kind: OpKind, ref: Ref): boolean {
  const p = scene.parts[ref];
  if (!p) return false;
  if (kind === "sweep") return !!drawnFace(scene, [p]) || (p.kind === "line" && p.origin === "drawn");
  if (kind === "loft") return !!drawnFace(scene, [p]);
  return startOp(scene, [ref], kind).ok;
}

function drawnFace(scene: Scene, parts: Part[]): Extract<Part, { kind: "face" }> | null {
  const first = parts[0];
  if (!first || parts.length !== 1) return null;
  const f = first.kind === "face" ? first : (insideArc(scene, first) ?? scene.parts[objectOf(scene, first.ref)]);
  return f?.kind === "face" && f.origin === "drawn" ? f : null;
}

/**
 * The face a piece of a circle (an arc about a centre, left where lines cut the circle) is the side of, when it is the side of more than one: the piece inside the circle, not the region outside that the same arc bounds.
 * `objectOf` takes the first face that has the side, and for a circle drawn over the edge of a face that was the face around the circle, so picking the circle took the whole face with it, and the ghost of the cut showed it (`in_2364`).
 */
function insideArc(scene: Scene, side: Part): Extract<Part, { kind: "face" }> | null {
  if (side.kind !== "line" || !side.center) return null;
  const get = lookup(scene);
  const [centre, a] = [pointOf(get, side.center), pointOf(get, side.a)];
  if (!centre || !a) return null;
  const radius = Math.hypot(...sub(a, centre));
  const faces = Object.values(scene.parts).filter((f): f is Extract<Part, { kind: "face" }> => f.kind === "face" && f.origin === "drawn" && f.loop.includes(side.ref));
  if (faces.length < 2) return null;
  const inside = faces.filter((f) => loopPoints(get, f.loop, f.corners).every((q) => Math.hypot(...sub(q, centre)) <= radius * (1 + 1e-6) + 1e-6));
  return inside.length === 1 ? inside[0]! : null;
}

/** Whatever drawn things are selected, as the parts that move and repeat together: a figure's corners, lines and circle, a selected line with its ends (and an arc's centre), a circle with its centre, a corner. Empty if anything selected is not drawn. */
export function drawnFigure(scene: Scene, parts: Part[]): Ref[] {
  const out = new Set<Ref>();
  for (const p of parts) {
    if (p.origin !== "drawn") return [];
    if (p.kind === "face") figurePartsOf(scene, p).forEach((r) => out.add(r));
    else if (p.kind === "line") { out.add(p.ref); out.add(p.a); out.add(p.b); if (p.center) out.add(p.center); }
    else if (p.kind === "circle") { out.add(p.ref); out.add(p.center); }
    else if (p.kind === "corner") out.add(p.ref);
    else return [];
  }
  return [...out].filter((r) => scene.parts[r]);
}

/** Can this operation start from this selection? Returns the operation, or why not. */
/** The axes the view is straight along and across (`viewAxes`): a body's move starts along the one across the screen, its turn and a circular repeat about the one at the eye, a linear repeat along the one across (`in_244`). */
export interface ViewAxes { normal: 0 | 1 | 2; right: 0 | 1 | 2 }
/** The mover's axes on a flat face or plane (`in_417`, `in_419`): Z is the face's outward normal, X and Y lie across it. Null for anything that is not one flat surface. */
export function surfaceAxes(scene: Scene, part: Part | undefined): [Vec3, Vec3, Vec3] | null {
  if (!part) return null;
  const pl = part.kind === "face" && part.plane ? scene.parts[part.plane] : part;
  if (!pl || pl.kind !== "plane" || pl.curved || pl.rounded || (pl.origin === "body" && !pl.mesh)) return null;
  const n = normalOfPlane(pl);
  const u = normalize(cross(Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], n));
  return [u, cross(n, u), n];
}
/** The mover put on one flat face or plane has an arrow normal to it (`in_419`). */
export function startOp(scene: Scene, selection: readonly Ref[], kind: OpKind, view: ViewAxes | null = null, /** a Repeat tool begun by hand: it may be of one feature (`dec_feature_feature_repeat`); null for every other caller, which gets what it always got */ feature: FeatureAsk | null = null): StartResult {
  // the cut face of a sheet is a face of the cut view (`in_681`): it is looked at, picked and sketched on; the body is changed through its own faces
  if (selection.some((r) => { const p = scene.parts[r]; return p?.kind === "plane" && !!p.cap; })) return { ok: false, why: "the cut face is only a view: sketch on it, or remove the sheet to edit the body" };
  const r = startOpMoved(scene, selection, kind, view, feature);
  if (!r.ok || (kind !== "move" && kind !== "rotate") || selection.length !== 1 || (r.op.target !== "body" && r.op.target !== "plane" && r.op.target !== "part")) return r;
  const f = surfaceAxes(scene, scene.parts[selection[0]!]);
  if (f && f[2].filter((c) => Math.abs(c) > 1 - 1e-6).length === 1) return r; // (a face across a world axis: the arrows are already along it)
  return f ? { ...r, op: { ...r.op, frame: f, axis: 2 } } : r;
}
function startOpMoved(scene: Scene, selection: readonly Ref[], kind: OpKind, view: ViewAxes | null = null, feature: FeatureAsk | null = null): StartResult {
  const r = startOpBare(scene, selection, kind, view, feature);
  if (!r.ok || r.op.kind !== "move" || (r.op.target !== "body" && r.op.target !== "plane")) return r; // (a part of the body has its own start)
  const from = moveCentre(scene, r.op);
  return from ? { ...r, op: { ...r.op, from, stepsAt: scene.steps.length } } : r;
}
function startOpBare(scene: Scene, selection: readonly Ref[], kind: OpKind, view: ViewAxes | null, feature: FeatureAsk | null = null): StartResult {
  // the wall of a hole or a post is moved or turned by moving or turning the circle that made it (`in_405`)
  // (not once the body has been moved or turned since it was made, by Move or by an alignment, or is held by a mate: a body's move leaves its sketch where it was drawn, so the arrows stood at the circle, where the
  // body used to be, and the mates did not hold a drag of them, `in_2689`, `multi-move-handle-at-pre-align-place`, `multi-locked-drag-previews-free-and-adds-step`. The wall is then moved by its own surface, or the body, below.)
  const stands = kind === "move" && selection.length === 1 ? standingOf(scene, selection[0]!) : null; // (a turn of a hole's wall is still a turn of its circle, which tilts the hole)
  // (told for the wall's own figure, not for the body's whole history: a hole cut after the body was moved has its circle where the hole is, and is still moved by its circle, review of `in_2689`)
  const made = (kind === "move" || kind === "rotate") && !stands?.mated ? figureBehindFace(scene, selection) : null;
  const behind = made && !(stands && leftBehind(scene, made, selection[0]!, stands.moved)) ? made : null;
  if (behind) {
    const r = startOpBare(scene, behind, kind, view);
    // a hole is moved along its own axis to begin with (that is the move that takes it through the part): the world axis its circle's plane faces along, if it is one
    const circle = scene.parts[behind[0]!];
    const pl = circle?.kind === "circle" && circle.plane ? scene.parts[circle.plane] : undefined;
    if (r.ok && kind === "move" && pl?.kind === "plane") {
      const n = normalOfPlane(pl);
      const k = [0, 1, 2].reduce((b, i) => (Math.abs(n[i]!) > Math.abs(n[b]!) ? i : b), 0) as 0 | 1 | 2;
      if (Math.abs(n[k]!) > 0.999) return { ...r, op: { ...r.op, axis: k } };
    }
    return r;
  }
  const get = lookup(scene);
  const parts = selection.map((r) => get(r)).filter((p): p is Part => !!p);
  // a piece of a figure that lines cut up shares its sides with the other pieces: it can be extruded (or offset nowhere), but moved, turned, scaled or repeated only by selecting the lines and points themselves
  // (an offset only reads the piece's outline and draws a new figure beside it, so a piece can be offset, `in_232`)
  if (["move", "rotate", "scale", "linear", "circular", "copy"].includes(kind) && parts.some((p) => p.kind === "face" && p.pieces)) return { ok: false, why: "this piece shares its sides with others: select the lines and points to edit them, or extrude the piece" };
  const base: Omit<Op, "parts"> = { kind, typed: "", value: null, axis: kind === "rotate" ? view?.normal ?? 2 : kind === "move" ? view?.right ?? 0 : 0, origin: null, normal: null, pivot: null, target: "body", plane: null, auto: false, made: false, rot: ["", "", ""], pat: [] };
  if (kind === "hollow") {
    // the body made hollow (`in_391`, `in_393`): the faces selected are the open ones (`in_394`: as first made) and every other face is a wall; a body selected with no face is hollowed with no opening; the arrow goes into the body for a wall
    // inside and the other way for a wall outside; the switch by the handles makes the selected faces the open ones instead
    const bodyPart = parts.find((p) => p.kind === "body");
    if (bodyPart && bodyPart.kind === "body") {
      const lo = bodyPart.bbox?.min;
      const hi = bodyPart.bbox?.max;
      if (!lo || !hi) return { ok: false, why: "there is no body to make hollow" };
      return { ok: true, op: { ...base, parts: [bodyPart.ref], origin: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2]], normal: [0, 0, -1], hollowMode: "closed", openFaces: "" } };
    }
    // faces to leave open, flat or curved (`in_3179`); a flat one goes first: the arrow stands on the first
    const faces = parts.filter((p): p is Extract<Part, { kind: "plane" }> => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.length >= 9 && p.rounded !== "teeth").sort((a, b) => Number(!!(a.curved || a.rounded)) - Number(!!(b.curved || b.rounded)));
    if (!faces.length || faces.length !== parts.length) return { ok: false, why: "select the body to hollow it closed, or faces to leave open" };
    const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;
    const info = faces.map((f) => {
      const pts: Vec3[] = [];
      for (let i = 0; i + 2 < f.mesh!.length; i += 3) pts.push([f.mesh![i]!, f.mesh![i + 1]!, f.mesh![i + 2]!]);
      if (!f.curved && !f.rounded) {
        const n = normalOfPlane(f);
        const c = centroid(pts);
        return { f, at: c, into: scale(n, -1), entry: [...[...n, n[0] * c[0] + n[1] * c[1] + n[2] * c[2], ...c].map(round6), ...(f.stable ? [f.stable] : [])].join(",") }; // (its numbers, then its lasting name when it has one, `in_3071`)
      }
      // a curved face has no one plane: zeros where a flat face has its own, then points on it (the middles of triangles spread over it), by which the kernel finds it
      const triangles = Math.floor(pts.length / 3), some = Math.min(12, triangles);
      const points = Array.from({ length: some }, (_, k) => { const t = Math.floor(((k + 0.5) * triangles) / some) * 3; return centroid(pts.slice(t, t + 3)); });
      const t = Math.floor(triangles / 2) * 3;
      const out = normalize(cross(sub(pts[t + 1]!, pts[t]!), sub(pts[t + 2]!, pts[t]!)));
      const at = centroid(pts.slice(t, t + 3));
      return { f, at, into: scale(out, -1), entry: [0, 0, 0, 0, ...points[0]!.map(round6), f.stable ?? "", points.map((q) => q.map(round6).join(" ")).join("/")].join(",") };
    });
    const first = info[0]!;
    return { ok: true, op: { ...base, parts: faces.map((f) => f.ref), origin: first.at, normal: first.into, openFaces: info.map((x) => x.entry).join(";"), hollowMode: "open" } };
  }
  if (kind === "split") {
    // a copy of a body cut in two beside it (`dec_split_step`): the cut is parallel to the flat face picked, the arrow goes from the face into the body
    const f = parts.length === 1 && parts[0]!.kind === "plane" ? parts[0] : null;
    if (!f || f.kind !== "plane" || f.origin !== "body" || f.curved || f.rounded || !f.mesh || f.mesh.length < 9) return { ok: false, why: "select one flat face of a body to split it" };
    const pts: Vec3[] = [];
    for (let i = 0; i + 2 < f.mesh.length; i += 3) pts.push([f.mesh[i]!, f.mesh[i + 1]!, f.mesh[i + 2]!]);
    return { ok: true, op: { ...base, parts: [f.ref], origin: centroid(pts), normal: scale(normalOfPlane(f), -1) } };
  }
  if (kind === "offsetplane") {
    // a plane at a distance from the plane or flat face selected (`in_2143`, `in_2144`): the arrow stands on it and goes along its normal; the plane that is made stays in the model and is sketched on
    const pl = parts.length === 1 && parts[0]!.kind === "plane" ? parts[0] : null;
    if (!pl || pl.kind !== "plane" || pl.section || pl.cap || pl.curved || pl.round || pl.rounded) return { ok: false, why: "select a plane or a flat face to offset a plane from" };
    let o: Vec3 = pl.at;
    if (pl.mesh && pl.mesh.length >= 9) { let [x, y, z, k] = [0, 0, 0, 0]; for (let i = 0; i + 2 < pl.mesh.length; i += 3) { x += pl.mesh[i]!; y += pl.mesh[i + 1]!; z += pl.mesh[i + 2]!; k++; } o = [x / k, y / k, z / k]; }
    return { ok: true, op: { ...base, parts: [pl.ref], origin: o, normal: normalOfPlane(pl) } };
  }
  if (kind === "offset") {
    const off = offsetSource(scene, parts);
    if (!off) return { ok: false, why: "select a figure, circle, line or chain, or a flat face or its edges, to offset" };
    return { ok: true, op: { ...base, parts: parts.map((p) => p.ref), origin: off.origin, normal: off.normal, off } };
  }
  if (kind === "extrude") {
    const faces = drawnFaces(scene, parts);
    const face = faces[0];
    if (!face) return { ok: false, why: "select a closed figure first" };
    const pl = face.plane ? get(face.plane) : undefined;
    if (!pl || pl.kind !== "plane") return { ok: false, why: "the figure is not on a plane" };
    const pts = face.corners.map((c) => pointOf(get, c)).filter((p): p is Vec3 => !!p);
    const merged = mergedFigures(scene, faces); // (regions that touch along a side are one figure, `in_1306`)
    return { ok: true, op: { ...base, parts: merged[0]!.outer, figs: { ...figureParams(merged), ...(faces.some((f) => f.pieces) ? { cut: "1", rim: "1" } : {}) }, origin: centroid(pts), normal: normalOfPlane(pl), dim: { base: 0, scale: 1 } } };
  }
  if (kind === "mirror") {
    // a drawn figure or a body copied as its reflection in a plane (`in_433`); with a body, a flat face selected too is the plane
    // one feature is mirrored on its body when a face of it, or its row in the History list, is what is selected (`dec_feature_feature_repeat`, `in_2704`); the bar then offers the whole body beside it
    const asked = feature ? featureAsked(scene, parts, feature) : null;
    if (asked?.kind === "refused") return { ok: false, why: asked.why };
    const one1 = asked?.kind === "feature" ? asked : null;
    const drawn = one1 ? [] : drawnFigure(scene, parts); // (a row of the History list that is a feature may have lit the figure it was drawn as: the feature is meant)
    const figure: Ref[] | null = drawn.length ? drawn : null;
    const planes = new Set(drawn.map((r) => scene.parts[r]?.plane).filter(Boolean));
    if (planes.size > 1) return { ok: false, why: "select things that lie on one plane" };
    // One flat face selected by hand was always the plane the body is mirrored in, and still is when it is a face of a feature: the mirror then begins as it did, of the whole body in that face, and the
    // bar offers the feature beside it. Any other face of a feature (a round wall, several faces) and its row say which feature, not where the plane is.
    const flatOne = !!one1 && !one1.byRow && parts.length === 1 && parts[0]!.kind === "plane" && !(parts[0]!.curved || parts[0]!.round);
    const faceParts = figure || (one1 && !flatOne) ? [] : parts.filter((p) => p.kind === "plane" && p.origin === "body");
    const face = faceParts.length === 1 ? surfaceAxes(scene, faceParts[0]) : null;
    const bodyPart = figure ? undefined : parts.find((p) => p.kind === "body" || p.origin === "body");
    const body = one1 ? one1.body : bodyPart ? objectOf(scene, bodyPart.ref) : null;
    let box: { lo: Vec3; hi: Vec3 } | null = null;
    let targetParts: Ref[];
    if (figure) {
      const pts: Vec3[] = [];
      for (const r of figure) { const p = scene.parts[r]; if (p?.kind === "corner") pts.push(p.at); if (p?.kind === "circle") { const c = scene.parts[p.center]; if (c?.kind === "corner") for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const q: Vec3 = [...c.at] as unknown as Vec3; (q as unknown as number[])[i] = c.at[i]! + s * p.radius; pts.push(q); } } }
      if (pts.length) box = { lo: [0, 1, 2].map((i) => Math.min(...pts.map((q) => q[i]!))) as unknown as Vec3, hi: [0, 1, 2].map((i) => Math.max(...pts.map((q) => q[i]!))) as unknown as Vec3 };
      targetParts = figure;
    } else {
      const one = body ? scene.parts[body] : undefined;
      const bb = one?.kind === "body" && one.bbox ? one.bbox : null;
      if (bb) box = { lo: bb.min, hi: bb.max };
      else { const pts = Object.values(scene.parts).filter((p) => p.kind === "corner" && p.origin === "body").map((p) => (p as { at: Vec3 }).at); if (pts.length) box = { lo: [0, 1, 2].map((i) => Math.min(...pts.map((q) => q[i]!))) as unknown as Vec3, hi: [0, 1, 2].map((i) => Math.max(...pts.map((q) => q[i]!))) as unknown as Vec3 }; }
      targetParts = [one?.kind === "body" ? body! : BODY_OBJECT];
    }
    if (!box) return { ok: false, why: "select the body or something drawn to mirror" };
    let facePlane: { p: Vec3; n: Vec3 } | null = null;
    if (face && faceParts[0]?.kind === "plane" && faceParts[0].mesh && faceParts[0].mesh.length >= 9) { const m = faceParts[0].mesh; facePlane = { p: [(m[0]! + m[3]! + m[6]!) / 3, (m[1]! + m[4]! + m[7]!) / 3, (m[2]! + m[5]! + m[8]!) / 3], n: face[2] }; }
    const st0 = mirrorStart(box, facePlane, (view?.right ?? 0) as 0 | 1 | 2);
    const flat = !!figure;
    const axis = flat && box.hi[st0.axis]! - box.lo[st0.axis]! < 1e-6 ? ([0, 1, 2].find((i) => box!.hi[i]! - box!.lo[i]! > 1e-6) as 0 | 1 | 2 | undefined) ?? st0.axis : st0.axis; // (across a flat figure's own plane the copy would lie on it)
    const mirror: Op = { ...base, parts: targetParts, target: figure ? "plane" : "body", plane: [...planes][0] ?? null, mirrorBox: box, mirrorAt: st0.at, mirrorAxis: axis, mirrorFlat: flat, ...(asked?.kind === "body" ? { featNote: asked.note } : {}) };
    if (one1 && flatOne && facePlane) return { ok: true, op: { ...mirror, feat: { step: one1.step, on: false, box: one1.box, plane: facePlane } } };
    return { ok: true, op: one1 ? mirrorFor(scene, { ...mirror, feat: { step: one1.step, on: false, box: one1.box } }, true) : mirror };
  }
  if (kind === "loft") {
    // two or more closed sketches, on planes of their own, joined side to side in the order picked (`dec_loft_sketches`)
    const faces = parts.map((p) => drawnFace(scene, [p]));
    if (parts.length < 2 || faces.some((f) => !f)) return { ok: false, why: "select two or more closed sketches, in the order to join them" };
    const figs = (faces as Extract<Part, { kind: "face" }>[]).filter((f, i, all) => all.indexOf(f) === i && !all.some((g) => g !== f && (g.holes ?? []).includes(f.ref))).map((f) => figureOf(scene, f));
    if (figs.length < 2) return { ok: false, why: "select two or more closed sketches to loft through" };
    return { ok: true, op: { ...base, parts: figs[0]!.outer, loftFigs: figs, loftShift: figs.map(() => 0), loftRev: figs.map(() => false) } };
  }
  if (kind === "sweep") {
    // one closed sketch and, with it, the lines and arcs of the path it is carried along (`dec_sweep`)
    const shapes = parts.filter((p) => !!drawnFace(scene, [p]));
    const lines = parts.filter((p) => p.kind === "line" && !drawnFace(scene, [p]));
    if (shapes.length !== 1 || !lines.length || shapes.length + lines.length !== parts.length) return { ok: false, why: "select a closed sketch and the path's lines and arcs" };
    const path = walkPath(lookup(scene), lines.map((l) => l.ref));
    if (!path.ok) return { ok: false, why: path.why };
    const fig = figureOf(scene, drawnFace(scene, [shapes[0]!])!);
    return { ok: true, op: { ...base, parts: fig.outer, sweepFig: fig, sweepLines: lines.map((l) => l.ref), sweepPlace: "path" } };
  }
  if (kind === "revolve") {
    // closed figures turned about a line in their plane, any angle, with an advance for a spiral (`dec_spiral_extrude`): the line selected with them, a world axis in their plane, or one of their own sides; a figure
    // drawn inside another is a hole in it; several figures are a step each
    const lines = parts.filter((p): p is Extract<Part, { kind: "line" }> => p.kind === "line" && p.origin === "drawn");
    const all = drawnFaces(scene, parts.filter((p) => p.kind !== "line"));
    const faces = all.filter((f) => !all.some((g) => g !== f && (g.holes ?? []).includes(f.ref)));
    const face = faces[0];
    if (!face) return { ok: false, why: "select a closed figure, and optionally a line in its plane as the axis" };
    const pl = face.plane ? get(face.plane) : undefined;
    if (!pl || pl.kind !== "plane") return { ok: false, why: "the figure is not on a plane" };
    const start = revolveStart(scene, faces, lines);
    if (!start) return { ok: false, why: "the figure is not on a plane" };
    const revFigs = faces.map((f) => ({ fig: figureOf(scene, f), middle: middleOf(scene, f) ?? [0, 0, 0] as Vec3 }));
    return { ok: true, op: { ...base, parts: revFigs[0]!.fig.outer, origin: revFigs[0]!.middle, normal: normalOfPlane(pl), plane: face.plane, revFigs, pivot: start.pivot, frame: start.frame, ...(start.beside ? { revBeside: true as const } : {}), axis: 0, value: 90, advTyped: "", advValue: null, revField: 0 } };
  }
  if (kind === "pushpull" && drawnFaces(scene, parts).length) return startOp(scene, selection, "extrude"); // a sketch plane is pushed or pulled by extruding it: the same operation
  // what the face can do is worked out once (`operation/facecaps.ts`, `in_2241`, `in_2275`): its class says which of the branches below makes the operation, and it stays on the operation (`op.face`) for the readers
  const fc = kind === "pushpull" ? faceCapabilities(scene, parts.map((p) => p.ref)) : null;
  if (fc && !fc.ok) return { ok: false, why: fc.why };
  const caps = fc?.ok ? fc.caps : undefined;
  if (caps?.kind === "flats") {
    // several flat faces of the body: each moves along its own normal by the same distance
    const flat = parts as Extract<Part, { kind: "plane" }>[]; // (the class says every one is a flat face of the body)
    const faces = flat.map((f) => {
      const m = f.mesh!;
      const pts: Vec3[] = [];
      for (let i = 0; i + 2 < m.length; i += 3) pts.push([m[i]!, m[i + 1]!, m[i + 2]!]);
      return { normal: normalOfPlane(f), origin: centroid(pts) };
    });
    return { ok: true, op: { ...base, parts: flat.map((f) => f.ref), origin: faces[0]!.origin, normal: faces[0]!.normal, faces, face: caps } };
  }
  if (caps) {
    const f = parts[0] as Extract<Part, { kind: "plane" }> & { mesh: number[] }; // (one flat face of the body with a mesh: the class says so)
    if ((caps.kind === "wall" || caps.kind === "turned") && f.rounded) {
      // a piece of a round wall (cut from a circle): the arrow stands on it, out of a post or into a hole, and pulling changes the circle's radius
      const m = f.mesh;
      const tris: Vec3[] = [];
      for (let i = 0; i + 8 < m.length; i += 9) tris.push(scale(add(add([m[i]!, m[i + 1]!, m[i + 2]!], [m[i + 3]!, m[i + 4]!, m[i + 5]!]), [m[i + 6]!, m[i + 7]!, m[i + 8]!]), 1 / 3));
      const mid = centroid(tris);
      const rd = f.round!;
      const axisDir: Vec3 = rd.dir ?? (rd.axis === 0 ? [1, 0, 0] : rd.axis === 1 ? [0, 1, 0] : [0, 0, 1]);
      const radial = (q: Vec3): Vec3 => { const o = sub(q, rd.center); const d = sub(o, scale(axisDir, dot(o, axisDir))); const l = Math.hypot(...d); return l < 1e-9 ? [1, 0, 0] : scale(d, (rd.convex ? 1 : -1) / l); };
      const at = tris.reduce((b, q) => (Math.hypot(...sub(q, mid)) < Math.hypot(...sub(b, mid)) ? q : b), tris[0]!);
      const edit = faceEdit(scene, f.ref);
      if (!edit) {
        // a round wall with no step or circle to change (its radius was changed by a push, it was turned, it came from a cut): it is moved by its own surface, as any round wall (`dec_surfaces_by_geometry`, `in_2395`)
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i + 2 < m.length; i += 3) { const h = dot([m[i]!, m[i + 1]!, m[i + 2]!], axisDir); lo = Math.min(lo, h); hi = Math.max(hi, h); } // (along the axis: a tilted axis takes the length along its direction)
        const c = { axis: rd.axis, ...(rd.dir ? { dir: rd.dir } : {}), center: rd.center, radius: f.radius!, lo, hi, convex: rd.convex };
        return { ok: true, op: { ...base, face: caps, parts: [f.ref], origin: at, normal: radial(at), curved: c, ...(f.stable ? { stable: f.stable } : {}), edit: inOrder(scene, roundPullOf(scene, c, f.ref)), dim: { base: 2 * f.radius!, scale: rd.convex ? 2 : -2 } } };
      }
      return { ok: true, op: { ...base, face: caps, parts: [f.ref], origin: at, normal: radial(at), ...(rd.dir ? { rounded: true, roundAxis: { center: rd.center, dir: rd.dir } } : { curved: { axis: rd.axis, center: rd.center, radius: f.radius!, lo: 0, hi: 0, convex: rd.convex } }), edit, dim: { base: 2 * f.radius!, scale: f.round!.convex ? 2 : -2 } } };
    }
    if (caps.kind === "ball") {
      // a ball made by turning a circle (`in_2196`): the arrow stands out of its surface, pulling it makes the ball bigger and changes the circle's radius, the number is the radius
      const c = f.sphere!, m = f.mesh;
      const tris: Vec3[] = [];
      for (let i = 0; i + 8 < m.length; i += 9) tris.push(scale(add(add([m[i]!, m[i + 1]!, m[i + 2]!], [m[i + 3]!, m[i + 4]!, m[i + 5]!]), [m[i + 6]!, m[i + 7]!, m[i + 8]!]), 1 / 3));
      const mid = centroid(tris);
      const near0 = tris.reduce((b, q) => (Math.hypot(...sub(q, mid)) < Math.hypot(...sub(b, mid)) ? q : b), tris[0]!);
      const out = normalize(sub(near0, c));
      return { ok: true, op: { ...base, face: caps, parts: [f.ref], origin: add(c, scale(out, f.radius!)), normal: out, edit: faceEdit(scene, f.ref)!, rounded: true, dim: faceEdit(scene, f.ref)!.kind === "solidSize" ? { base: 2 * f.radius!, scale: 2 } : { base: f.radius!, scale: 1 } } }; // (a sphere solid reads its diameter, as a post does)
    }
    if (caps.kind === "bevel" && f.rounded) {
      // a fillet or chamfer face: pulling it (out, towards the sharp corner) makes the rounding smaller, pushing it makes it bigger: the size of the step that made it
      const edit = faceEdit(scene, f.ref) as Extract<NonNullable<ReturnType<typeof faceEdit>>, { kind: "edgeSize" }>; // (the class says it is the size of a step)
      const m = f.mesh;
      const pts: Vec3[] = [];
      for (let i = 0; i + 2 < m.length; i += 3) pts.push([m[i]!, m[i + 1]!, m[i + 2]!]);
      const mid = centroid(pts);
      const body = Object.values(scene.parts).filter((p): p is Extract<Part, { kind: "corner" }> => p.kind === "corner" && p.origin === "body").map((p) => p.at);
      const middle = body.length ? centroid(body) : ([0, 0, 0] as Vec3);
      // the arrow stands ON the face (the middle of a ring-shaped chamfer round a post is in the air, on the axis): at the triangle nearest the face's middle, pointing along that triangle's normal, turned away from the middle of the body
      let best: { at: Vec3; n: Vec3; d: number } | null = null;
      const cand: { at: Vec3; n: Vec3; d: number }[] = [];
      for (let i = 0; i + 8 < m.length; i += 9) {
        const a: Vec3 = [m[i]!, m[i + 1]!, m[i + 2]!];
        const b: Vec3 = [m[i + 3]!, m[i + 4]!, m[i + 5]!];
        const c: Vec3 = [m[i + 6]!, m[i + 7]!, m[i + 8]!];
        const t = cross(sub(b, a), sub(c, a));
        const g = scale(add(add(a, b), c), 1 / 3);
        const d = Math.hypot(...sub(g, mid));
        if (Math.hypot(...t) < 1e-12) continue;
        cand.push({ at: g, n: dot(t, sub(g, middle)) < 0 ? scale(t, -1) : t, d });
      }
      // (a ring round a post has its middle on the axis, so every triangle of it is about as near: the nearest one jumped from side to side as the size changed and the mesh with it, `in_2136`. Of the near ones the arrow stands at the one furthest along +x, then +y: the same side whatever the size)
      const dMin = Math.min(...cand.map((c) => c.d));
      for (const c of cand) if (c.d <= dMin * 1.2 + 1e-6 && (!best || (c.at[0] - mid[0]) + 1e-3 * (c.at[1] - mid[1]) > (best.at[0] - mid[0]) + 1e-3 * (best.at[1] - mid[1]))) best = c;
      if (!best) return { ok: false, why: "this curved face has no direction to push along" };
      const at = best.at, nsum = best.n;
      const len = Math.hypot(...nsum);
      return { ok: true, op: { ...base, face: caps, parts: [f.ref], origin: at, normal: scale(nsum, 1 / len), edit, rounded: true, dim: { base: edit.value, scale: -1 } } };
    }
    if (caps.kind === "wall" && f.curved) {
      // a round face: the arrow stands out of its surface (a post) or into the hole, in the middle of its height; pulling adds material, which changes the radius
      const c = f.curved;
      const e = [0, 1, 2].filter((i) => i !== c.axis);
      const radial: [number, number, number] = [0, 0, 0];
      radial[e[0]!] = c.convex ? 1 : -1;
      const at: [number, number, number] = [...c.center];
      at[c.axis] = (c.lo + c.hi) / 2;
      at[e[0]!] = at[e[0]!]! + c.radius; // the surface point on the +e side; the arrow points out of it for a post and into the hole's axis for a hole
      // (a whole round wall pulled is a change to the body, a step of its own, `in_2036`: the circle it was extruded from keeps its size; pulled again, the pull that last sized it is changed, while nothing has built on it. But the wall of a body linked to its sketch is the sketch's circle: the diameter is written there, one home for the number and for its lock, `dec_sketch_body_link`, `in_2862`)
      return { ok: true, op: { ...base, face: caps, parts: [f.ref], origin: at, normal: radial, curved: c, ...(f.stable ? { stable: f.stable } : {}), edit: linkedWall(scene, f.ref) ?? inOrder(scene, roundPullOf(scene, c, f.ref)), dim: { base: 2 * c.radius, scale: c.convex ? 2 : -2 } } };
    }
    const m = f.mesh;
    const pts: Vec3[] = [];
    for (let i = 0; i + 2 < m.length; i += 3) pts.push([m[i]!, m[i + 1]!, m[i + 2]!]);
    const n = normalOfPlane(f);
    // What a pull does is done to the model as it is now, in the order things were made (`in_2032`, `in_2033`). The end of an extrusion or of an earlier pull is changed by changing its step's depth (`in_171`) only while
    // that comes to the same thing: when nothing made after the step has built on it. Once something has (a hollow, another pull, a cut or an addition into the body), changing the old depth is done to the body as it was
    // then, and the later steps are made again on that: the floor of a pocket with 7.3 mm under it, 5.3 of them put there later, went right through at 2 mm (the human's model_32). Then the pull is a step of its own at the end.
    // A sketch is changed only by changing the sketch (`in_2035`, `in_2036`): the side of an extruded figure pulled is a change to the body, a step of its own, and the figure's corners stay where they were drawn
    // (`side` moved them, `in_173`: the sketch then said what the body is, but the pull was done to the model as it was when the figure was extruded, and constraints nobody was looking at held it back).
    // But the side of a body LINKED to its sketch is the sketch's line (`dec_sketch_body_link` rules 3 and 6, `in_2913`: "their values are synced as if the user is actually always modifying the sketch"; the
    // recommendation taken by the owner, `in_3017`): the pull moves the line, as its round wall writes the circle and its end the depth (`sideOfSketch` finds a side of a linked extrusion only). A side the sketch
    // cannot take is not pulled at all, and it is said with Unlink offered (`LINKED_SIDE`), not stacked on a body that is its sketch's output (`in_2991` row 8).
    if (linkedSideHeld(scene, f.ref)) return { ok: false, why: LINKED_SIDE };
    const edit0 = faceEdit(scene, f.ref) ?? undefined;
    const edit = inOrder(scene, edit0);
    // the size across the body along the face's normal: from its far side to this face (typing 20 makes a 20 mm block however far the face is now)
    // (`in_2021`: from the far side of ITS body to THIS face, not the whole extent of every body: the floor of a pocket 2.5 deep in an 18 mm cylinder read 18, and is 15.5)
    const own = bodyOfPart(scene, f.ref);
    const box = own ? (scene.parts[own] as { bbox?: { min: Vec3; max: Vec3 } } | undefined)?.bbox : undefined;
    const along = box
      ? [0, 1, 2, 3, 4, 5, 6, 7].map((k) => dot(n, [k & 1 ? box.max[0] : box.min[0], k & 2 ? box.max[1] : box.min[1], k & 4 ? box.max[2] : box.min[2]]))
      : Object.values(scene.parts).filter((p) => p.kind === "corner" && p.origin === "body" && (!own || bodyOfPart(scene, p.ref) === own)).map((p) => dot(n, (p as { at: Vec3 }).at));
    const thickness = along.length ? Math.max(0, dot(n, f.at) - Math.min(...along)) : 0;
    return { ok: true, op: { ...base, face: caps, parts: [f.ref], origin: centroid(pts), normal: n, edit, ...(f.stable && !f.curved ? { stable: f.stable } : {}), ...(edit?.kind === "edgeSize" ? { rounded: true } : {}), ...(!edit && edit0?.kind === "depth" ? { madeBy: edit0.step } : {}), dim: edit?.kind === "edgeSize" ? { base: edit.value, scale: -1 } : { base: Math.round(thickness * 1e6) / 1e6, scale: 1 } } };
  }
  if (kind === "edge") {
    // faces of the body stand for their edges (`in_257`, `dec_selection_tools`): every edge on the boundary of a selected face is rounded or bevelled, as if the edges had been selected one by one
    const faces = parts.filter((p): p is Extract<Part, { kind: "plane" }> => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.length >= 9 && !p.rounded);
    const own = parts.filter((p) => p.kind === "line" && p.origin === "body");
    if (!own.length && !faces.length) return { ok: false, why: "select lines or flat faces of the body first" };
    if (own.length + faces.length !== parts.length) return { ok: false, why: "select lines or flat faces of the body first" };
    const seen = new Set<Ref>(own.map((l) => l.ref));
    const lines: Part[] = [...own];
    for (const f of faces) for (const r of faceEdges(scene, f)) { const l = get(r); if (l && !seen.has(r)) { seen.add(r); lines.push(l); } }
    if (!lines.length) return { ok: false, why: "that face has no edges to round or bevel" };
    // what can be done to them is worked out once (`dec_edge_round_description`): an edge with no corner is left out of the edges (and if that is every edge there is nothing to start, `in_2215`)
    const found = roundCapabilities(scene, lines.map((l) => l.ref));
    if (!found.ok) return { ok: false, why: found.why };
    const round = found.caps;
    if (round.dropped.length) lines.splice(0, lines.length, ...lines.filter((l) => !round.dropped.includes(l.ref)));
    const edges = lines.flatMap((l) => {
      if (l.kind !== "line") return [];
      if (l.twin && l.ref > l.twin && lines.some((x) => x.ref === l.twin)) return []; // (one arrow for a rim of two halves)
      const [pa, pb] = [get(l.a), get(l.b)];
      if (pa?.kind !== "corner" || pb?.kind !== "corner") return [];
      // a curved edge (the rim of a post or a hole): the arrow stands on the curve, in the middle of it, and points out across it; a straight one is a quarter of the way along
      const m = curveMid(get, l);
      const centre = l.circle ? l.circle.center : null; // (only a circle has a centre to point out from: another curve is pointed across where it is, below, `in_375`) // (a whole rim is one closed edge: its ends are the same point, so the circle itself says where the middle is)
      if (m && centre) {
        // out of the corner is away from the axis for a post and towards it for a hole (the air is inside a hole)
        const wall = l.circle ? Object.values(scene.parts).find((q) => q.kind === "plane" && q.origin === "body" && !!q.curved && Math.abs(q.curved.radius - l.circle!.radius) < 1e-3 && [0, 1, 2].every((i) => i === q.curved!.axis || Math.abs(q.curved!.center[i]! - l.circle!.center[i]!) < 1e-3)) : undefined;
        const out = normalize(sub(m, centre));
        return [{ mid: m, dir: edgeDirection(scene, pa.at, pb.at, wall && wall.kind === "plane" && wall.curved && !wall.curved.convex ? scale(out, -1) : out), ...(l.circle ? { circle: { center: l.circle.center, normal: l.circle.normal, radius: l.circle.radius } } : {}) }];
      }
      if (m) return [{ mid: m, dir: edgeDirection(scene, pa.at, pb.at) }]; // (a curve that is not a circle: the arrow stands on the curve, in the middle of it)
      return [{ mid: add(pa.at, scale(sub(pb.at, pa.at), 0.25)), dir: edgeDirection(scene, pa.at, pb.at), ends: [pa.at, pb.at] as [Vec3, Vec3] }];
    });
    // (the faces the first distance can be measured along are found now, while the edges are still whole: once the pull has made the round the edges are gone from the scene, and Two distances went with them, `in_2126`)
    return { ok: true, op: { ...base, round, parts: lines.map((p) => p.ref), edges, ranks: rimRanks(scene, lines.map((p) => p.ref)), sigs: edgeSignatures(scene, lines.map((p) => p.ref)) } }; // no size yet: drag the double arrow, or type one
  }
  if (kind === "copy") {
    // a copy is a repeat of two (the thing and one more beside it): the same arrows and numbers, to place the copy
    const r = startOp(scene, selection, "linear", view);
    if (!r.ok || !r.op.patStart) return r;
    const start = r.op.patStart.map((v, i) => (i === 2 * (r.op.along ?? 0) ? 2 : v));
    return { ok: true, op: { ...r.op, patStart: start, pat: start.map(() => "") } };
  }
  // one feature is repeated on its body when a face of it, or its row in the History list, is what is selected (`dec_feature_feature_repeat`, `in_2704` F8); the bar then offers the whole body beside it
  const asked = feature && (kind === "linear" || kind === "circular") ? featureAsked(scene, parts, feature) : null; // (a drawn figure selected is no feature, unless it is only what the feature's row in the History list lit)
  if (asked?.kind === "refused") return { ok: false, why: asked.why };
  if ((kind === "linear" || kind === "circular") && asked?.kind !== "feature" && parts.length && parts.every((p) => p.kind === "plane" && p.origin === "body" && !!(p.curved || p.round))) {
    // (the outside of a pin or a boss is no hole: it was answered with the sentence about holes and the Fastener tool, `in_2689`, `multi-copy-with-face-selected-says-hole`, `f360-no-feature-pattern-mirror`)
    const outside = parts.every((p) => p.kind === "plane" && !!(p.curved?.convex ?? p.round?.convex));
    if (feature) return { ok: false, why: roundNotFeature(outside) }; // (a Repeat begun by hand: a hole or a boss an extrusion made is repeated, above; this one no extrusion owns up to)
    return { ok: false, why: outside ? "a repeat copies whole bodies, and a round side of a body is not one: double-click the body to repeat all of it (a boss or a pin that is part of a body cannot be repeated on its own yet)" : "a repeat copies whole bodies, and a hole is not one: a row of holes is made with the Fastener tool (select the face, then Fastener tool, and set the rows)" };
  } // (a hole wall selected: the whole body used to be repeated without a word, `gaps-09`, `in_2684`)
  if (kind === "linear" || kind === "circular") {
    // what is selected is repeated: a drawn figure (its parts and the plane's), else a feature of the body (above), else the body; the numbers start as a first try and the result shows at once
    const one1 = asked?.kind === "feature" ? asked : null;
    const drawn = one1 ? [] : drawnFigure(scene, parts);
    const figure: Ref[] | null = drawn.length ? drawn : null;
    const planes = new Set(drawn.map((r) => scene.parts[r]?.plane).filter(Boolean));
    if (planes.size > 1) return { ok: false, why: "select things that lie on one plane" };
    const bodyPart = figure ? undefined : parts.find((p) => p.kind === "body" || p.origin === "body");
    const st = patternStart(scene, kind, figure, view, one1 ? one1.body : bodyPart ? objectOf(scene, bodyPart.ref) : null, one1?.box ?? null); // (the body that is selected, or the one a selected face is in; a feature's numbers start from the room the feature takes)
    if (!st) return { ok: false, why: "select the body or something drawn first" };
    return { ok: true, op: { ...base, parts: st.parts, target: st.target, plane: [...planes][0] ?? null, patStart: st.start, pat: st.start.map(() => ""), along: st.along, ...(one1 ? { feat: { step: one1.step, on: true, box: one1.box } } : asked?.kind === "body" ? { featNote: asked.note } : {}) } };
  }
  if (kind === "dimension") {
    // measure, then lock: the chip shows the current value of the pair; typing a number locks it (`dec_relations_standard`)
    const a = measureAction(actionsFor(scene, selection), (x) => x.enabled); // (the same number the bubble offers: an arc's radius before its chord, `in_235`)
    if (!a || !a.unit) return { ok: false, why: "select two parts to measure (corners or lines)" };
    return { ok: true, op: { ...base, parts: a.parts, value: a.measure(), field: a.label, unit: a.unit } };
  }
  // a cross section plane: moved by the mover as a body is; its position along each axis is the number the bubbles show (`in_2186`)
  if ((kind === "move" || kind === "rotate") && parts.length === 1 && parts[0]!.kind === "plane" && !!parts[0]!.section) return { ok: true, op: { ...base, parts: [parts[0]!.ref], target: "sheet", from: [0, 0, 0] } };
  // a corner, an edge or a face of the body (not the whole body): it takes the corners it is made of with it and the body is shaped (`dec_direct_shape_editing`)
  // M (Move) with one face selected moves the whole body (`in_2691`, question 16 a, `dec_direct_shape_editing`): one click on a part takes a face, and Move then slid that face's corners and sheared the part
  // (`in_2689`, `print-m-on-face-shears-body`). A flat face; and a round wall of a body that a mate holds, so that the mates hold its move (`multi-locked-drag-previews-free-and-adds-step`). A corner or an edge, and
  // several faces, still shape the body as before; a round wall of a body that no mate holds is still moved in the body (`in_405`, `in_2395`).
  const one = kind === "move" && parts.length === 1 && parts[0]!.kind === "plane" && parts[0]!.origin === "body" ? parts[0]! : null;
  const wholeBody = !!one && one.kind === "plane" && (!(one.curved || one.round || one.rounded || one.sphere || one.cone) || !!stands?.mated);
  if (!wholeBody && (kind === "move" || kind === "rotate") && parts.length && !parts.some((p) => p.kind === "body") && parts.every((p) => p.origin === "body")) {
    if (kind === "rotate" && parts.length === 1 && wholeWall(parts[0]!, scene)) return { ok: false, why: "turning a round wall about its axis changes nothing: move it, push or pull it, or turn the body" };
    const wall = kind === "move" && parts.length === 1 ? wholeWall(parts[0]!, scene) : null;
    if (wall) {
      // a whole round wall with no sketch figure behind it is moved by its own surface (`dec_surfaces_by_geometry`, `in_2395`): the arrows are on the wall's middle, the step moves it sideways
      const wdir: Vec3 = wall.dir ?? (wall.axis === 0 ? [1, 0, 0] : wall.axis === 1 ? [0, 1, 0] : [0, 0, 1]);
      const mid = add(wall.center, scale(wdir, (wall.lo + wall.hi) / 2 - dot(wall.center, wdir)));
      const id = bodyIdOf(scene, objectOf(scene, parts[0]!.ref));
      return { ok: true, op: { ...base, parts: [parts[0]!.ref], target: "part", sub: [mid], wall, ...(parts[0]!.kind === "plane" && parts[0]!.stable ? { stable: parts[0]!.stable } : {}), ...(id ? { bodyId: id } : {}), pivot: null, from: mid, stepsAt: scene.steps.length } };
    }
    const got = partCorners(scene, parts);
    if (!got.ok) return got;
    const mid = [0, 1, 2].map((i) => got.corners.reduce((a, q) => a + q[i]!, 0) / got.corners.length) as unknown as Vec3;
    const id = bodyIdOf(scene, got.body);
    return { ok: true, op: { ...base, parts: parts.map((p) => p.ref), target: "part", sub: got.corners, ...(id ? { bodyId: id } : {}), pivot: kind === "rotate" ? mid : null, from: mid, stepsAt: scene.steps.length } };
  }
  // move, rotate, scale: the whole body, or (move and rotate) a drawn closed figure
  const body = parts.find((p) => p.kind === "body" || p.origin === "body");
  if (body) {
    // several bodies selected move together (`in_345`): each is moved by the same
    if (kind === "move" || kind === "rotate" || kind === "scale") {
      const picked = [...new Set(parts.filter((p) => p.kind === "body" || p.origin === "body").map((p) => objectOf(scene, p.ref)).filter((r) => scene.parts[r]?.kind === "body" && r !== BODY_OBJECT))];
      // a glued body takes its whole group with it when it is moved or turned, by Move and by a drag (`in_2691`, question 19 a, `dec_glue`): Glue said "they move as one" and Move moved the one (`in_2689`, `multi-glue-does-not-hold-for-move`)
      const glued = kind === "scale" ? [] : picked.flatMap((r) => { const id = (scene.parts[r] as { id?: string }).id; const g = id ? glueOf(scene, id) : undefined; return g ? Object.values(scene.parts).filter((q) => q.kind === "body" && !!q.id && g.bodies.includes(q.id)).map((q) => q.ref) : []; });
      const all = [...new Set([...picked, ...glued])];
      if (all.length > 1) { // (a turn or a scale of several bodies is about the middle of them all: they stay as they are to one another, `in_2582`)
        const mids = all.map((r) => bodyCentre(scene, r)).filter((m): m is Vec3 => !!m);
        const mid = (mids.length ? [0, 1, 2].map((a) => mids.reduce((t, m) => t + m[a]!, 0) / mids.length) : null) as unknown as Vec3 | null;
        return { ok: true, op: { ...base, parts: all, pivot: kind === "move" ? null : mid, ...(kind === "scale" ? sizesAsBegun(scene, all) : {}) } };
      }
    }
    const which = objectOf(scene, body.ref); // (the body it is, or the body the face or edge is in: one of several, `dec_independent_bodies`)
    const mine = scene.parts[which]?.kind === "body" ? which : BODY_OBJECT;
    return { ok: true, op: { ...base, parts: [mine], pivot: kind === "rotate" ? bodyCentre(scene, mine) : null, ...(kind === "scale" ? sizesAsBegun(scene, [mine]) : {}) } };
  }
  const face = drawnFace(scene, parts);
  if (face && kind === "scale") {
    // a drawn figure is made bigger or smaller about its middle: its corners go in or out, a circle's radius changes
    const pl = face.plane ? get(face.plane) : undefined;
    if (!pl || pl.kind !== "plane") return { ok: false, why: "the figure is not on a plane" };
    const circle = face.disk ? get(face.disk) : undefined;
    const centre = circle?.kind === "circle" ? pointOf(get, circle.center) : centroid(face.corners.map((c) => pointOf(get, c)).filter((p): p is Vec3 => !!p));
    return { ok: true, op: { ...base, parts: face.disk ? [face.disk] : face.corners, target: "shape", plane: face.plane, pivot: centre } };
  }
  const whole = parts.length === 1 && parts[0]!.kind === "plane" && parts[0]!.origin === "drawn" && !parts[0]!.section ? planeWithDerived(scene, parts[0]!.ref).figure : [];
  const wholeRef = whole.length ? parts[0]!.ref : undefined;
  const figure = whole.length ? whole : drawnFigure(scene, parts); // (a sketch plane selected on its own moves with every sketch on it, `in_2210`)
  if (figure.length) {
    // drawn things move and turn like an object (`in_135`): X Y Z arrows, X Y Z rings, with their planes; several selected together move and turn together about their common middle
    const pts = figure.map((c) => pointOf(get, c)).filter((p): p is Vec3 => !!p);
    return { ok: true, op: { ...base, parts: figure, target: "plane", plane: scene.parts[figure[0]!]?.plane ?? null, ...(wholeRef ? { wholePlane: wholeRef } : {}), axis: kind === "rotate" ? 2 : 0, pivot: kind === "rotate" ? centroid(pts) : null } };
  }
  return { ok: false, why: kind === "scale" ? "select the body first (double-click it, or click any face of it): scale works on the body" /* (it said "click it three times", which ends on a face, `in_2689`, `print-scale-hint-says-click-three-times`) */ : "select the body or a closed figure first" };
}

/**
 * The operation whose handle shows up by itself for this selection, so the common things need no menu (`in_135`): a closed figure shows its arrow to pull it out, a face of the body
 * the arrow to push or pull it, lines of the body the double arrow of a fillet or chamfer, a whole body, or several, the X Y Z arrows. Null for anything else.
 */
export function autoOp(scene: Scene, selection: readonly Ref[]): Op | null {
  if (!selection.length) return null;
  const parts = selection.map((r) => scene.parts[r]).filter((p): p is Part => !!p);
  if (parts.length !== selection.length) return null;
  const flatBody = parts.every((p) => p.kind === "plane" && p.origin === "body" && (!p.rounded || faceEdit(scene, p.ref)?.kind === "edgeSize" || faceEdit(scene, p.ref)?.kind === "radius" || faceEdit(scene, p.ref)?.kind === "solidSize" || (!!p.round && !!p.radius && p.rounded !== "SPHERE" && !faceEdit(scene, p.ref)))); // (a fillet or chamfer face gets its arrow back: its size; a round wall whose source step cannot be found, one that was turned or whose radius a push changed, is moved by its own surface and has its arrow too, `in_2774`)
  const kind: OpKind | null =
    parts.length === 1 && parts[0]!.kind === "plane" && !!parts[0]!.section ? "move" // (a cross section plane has the mover, `in_2186`)
    : parts.every((p) => p.kind === "face") && drawnFaces(scene, parts).length ? "extrude" // (the figure itself, not a side or a corner of it: those have numbers of their own, `in_235`)
    : flatBody ? "pushpull"
    : parts.every((p) => p.kind === "line" && p.origin === "body") ? "edge"
    : parts.every((p) => p.kind === "body") ? "move" // (one body or several chosen together, `in_3112`: the same orb, and what it does is done to all of them, `in_345`)
    : null;
  if (!kind) return null;
  const r = startOp(scene, selection, kind);
  return r.ok ? { ...r.op, auto: true } : null;
}

/** The size at the other end of a fillet or chamfer that changes along its edges (each edge from its own first end, `in_406`, `in_410`), or null when it is the same all along. */
/** Whether the round being made is a chamfer: the setting of the bar, else the way the arrow was pulled (`in_2130`). */
export const edgeIsChamfer = (op: Op): boolean => (op.mode ? op.mode === "chamfer" : (valueOf(op) ?? 0) < 0);
/** The size a box of a round's further number holds, as the step keeps it: to a millionth of a millimetre, so a size filled in from a step (written in inches while they are in use) comes back as it was. */
const boxSize = (text: string): number | null => { const t = typedLength(text); return t === null ? null : Math.round(t * 1e6) / 1e6; };
/** The number of sections of a size that changes along the edge, 1 to 8 (`in_2128`). */
export const sectionsOf = (op: Op): number => Math.max(1, Math.min(8, Math.round(op.sections ?? 2)));
/**
 * The size at each place along the edge, from the start to the end (`in_2130`): the start, a cut for each section but the first, the end. A cut that is not given has the size the round runs through there:
 * a straight line between the nearest ones that are given, so the number shown on its arrow is what it will be, and it moves as the ones beside it are set.
 */
export function stationSizes(op: Op, start: number): { size: number; given: boolean }[] {
  const n = sectionsOf(op);
  const end = typedLength(op.endTyped ?? "");
  const pts: { t: number; size: number | null }[] = [{ t: 0, size: start }, ...Array.from({ length: n - 1 }, (_, i) => { const x = typedLength(op.stops?.[i] ?? ""); return { t: (i + 1) / n, size: x !== null && x > 0 ? x : null }; }), { t: 1, size: op.round?.rimVary ? start : end !== null && end > 0 ? end : start }];
  return pts.map((q, i) => {
    if (q.size !== null) return { size: q.size, given: i === 0 ? true : i === pts.length - 1 ? !op.round?.rimVary && end !== null && end > 0 : true };
    let lo = i - 1; while (lo > 0 && pts[lo]!.size === null) lo--;
    let hi = i + 1; while (hi < pts.length - 1 && pts[hi]!.size === null) hi++;
    const [a, b] = [pts[lo]!, pts[hi]!];
    return { size: a.size! + ((b.size! - a.size!) * (q.t - a.t)) / (b.t - a.t), given: false };
  });
}
/** The sizes typed at the cuts between the sections (`in_2128`), as the step's `sizes` ("a|b|c", a blank where none was typed): only when something is typed and the size at the other end is given too. */
function variableStops(op: Op, v: number): { sizes?: string } {
  if (!op.variable || !op.round?.vary || op.kind !== "edge" || v === 0 || variableEnd(op, v) === null) return {};
  const n = sectionsOf(op);
  const list = Array.from({ length: n - 1 }, (_, i) => { const t = boxSize(op.stops?.[i] ?? ""); return t !== null && t > 0 ? String(t) : ""; });
  return list.some((x) => x !== "") ? { sizes: list.join("|") } : {};
}
const anyStop = (op: Op): boolean => (op.stops ?? []).slice(0, sectionsOf(op) - 1).some((x) => { const t = boxSize(x); return t !== null && t > 0; });
/** The faces an edge operation's first distance can be measured along (`dec_chamfer_two_distances`), as `startOp` found them (`Op.round`, `dec_edge_round_description`): nothing is worked out again here. */
export const chamferFaces = (_scene: Scene, op: Op): { ref: Ref; spec: string }[] => op.round?.faces ?? [];
/** The face the first distance is measured along: the one chosen (the swap goes round them), else the first. */
/** The lasting name of the face the first distance of a two-distance chamfer is along, as a step param (`in_3071`, item 16 of the position lookups): the direction the step records can swap when an earlier turn is edited, the name does not. */
const chosenFaceName = (scene: Scene, face: { ref: Ref } | null): { dface?: string; dside?: string } => { const p = face ? scene.parts[face.ref] : undefined; return p && "stable" in p && typeof p.stable === "string" && p.stable ? { dface: p.stable, ...(p.kind === "plane" && p.beside ? { dside: p.beside } : {}) } : {}; };
export const chosenFace = (scene: Scene, op: Op): { ref: Ref; spec: string } | null => {
  const faces = chamferFaces(scene, op);
  return faces.length ? faces[(op.dfaceIx ?? 0) % faces.length]! : null;
};
function variableEnd(op: Op, v: number): number | null {
  if (!op.variable || !op.round?.vary || op.kind !== "edge" || v === 0) return null;
  // round a rim there is no end: the size comes back to where it began, so the end is the start, and the rim changes only if a size is given somewhere round it
  if (op.round?.rimVary) return anyStop(op) ? Math.abs(v) : null;
  const t = boxSize(op.endTyped ?? "");
  if (anyStop(op)) return t !== null && t > 0 ? t : Math.abs(v); // (a size at a cut, and no end typed: the end is the start's size)
  return t !== null && t > 0 && Math.abs(t - Math.abs(v)) > 1e-9 ? t : null;
}
/** A push / pull of a flat face of a body whose number is the thickness behind it: there a typed negative is a cut that far inward from the face (`in_2692`). Not a round wall (its number is a diameter) nor a round or chamfer face (its number is its size). */
export const takesInward = (op: Op): boolean => op.kind === "pushpull" && !!op.dim && op.dim.scale === 1 && op.face?.kind === "flat" && !op.rounded && !op.curved && !op.stepNumber; // (not the number of a step opened by its pencil: that is the step's own, and its minus is the other way)
/**
 * The operation of a step opened again by its pencil, with its number being the step's own (`in_3017`, the owner takes the recommendation: "the number typed at a step's pencil is that step's own value, the one
 * the row shows, with the same sign and the same measure"). `dim` is what turns the distance the face or the figure is moved into the number shown and back (`valueOf`, `sizeShown`): the step's depth without
 * its sign, growing the way the step goes. An extrusion opened on its figure (`reopenExtrude`: the value is the depth itself) and the end face of an extrusion or of a push / pull (`edit`: the value is how far
 * the face moves) are told apart by the edit. Anything else (a round's face, whose number is its size already; a face that no longer edits this step) is given back as it is.
 */
export function asStepNumber(op: Op, step: string): Op {
  if (op.kind === "extrude" && op.stepOpen === step && op.value !== null && op.value !== 0) return { ...op, dim: { base: 0, scale: wayOf(op.value) }, stepNumber: "Depth" };
  const e = op.kind === "pushpull" && !op.noEdit ? op.edit : undefined;
  if (!e || (e.kind !== "depth" && e.kind !== "stepDepth") || e.step !== step || e.depth === 0) return op;
  const { measured: _thickness, ...rest } = op; // (the line through the body that says what a face's size is measured to is not this number's)
  return { ...rest, dim: { base: Math.abs(e.depth), scale: (wayOf(e.depth) * (e.kind === "depth" ? e.along : 1)) as 1 | -1 }, stepNumber: e.kind === "depth" ? "Depth" : "Distance" };
}
/** A fillet or chamfer size that was typed above the most the edges can take, which `valueOf` lowers to that limit (`in_2015`): the limit and the size asked for, so the step can say it (`in_2689`, `change-typed-number-on-edge-silently-becomes-another-size`). Null when nothing was lowered. */
export const limitedBy = (op: Op): { limit: number; asked: number } | null => {
  const limit = op.kind === "edge" ? op.round?.limit : undefined;
  const t = limit !== undefined ? typedLength(op.typed) : null;
  return limit !== undefined && t !== null && Math.abs(t) > limit ? { limit, asked: Math.abs(t) } : null;
};
/** The operation's number is a length (typed in the number system in use, or with its unit after it), not an angle, a factor or a count. */
export const lengthOp = (op: Op): boolean => (op.unit ?? OP_UNIT[op.kind]) === "mm";
/** The number the operation will use: what was typed, else the pointer's or default value. */
export const valueOf = (op: Op): number | null => {
  const t = lengthOp(op) ? typedLength(op.typed) : typedNumber(op.typed); // (a length is typed in the number system in use: the model keeps millimetres, `in_661`)
  if (t !== null && op.kind === "move" && op.typedBase !== undefined) return t - op.typedBase; // (a typed position along the axis: the step is how far that is from where it is)
  // a typed size is the size you want: how far to move is what is missing from the size now
  // (a negative typed on a flat face of a body is a cut that far inward from the face, not a size below nothing, `in_2692`, questions 9 and 10 of the walkthrough, `precise-negative-or-zero-push-erases-body`)
  const v0 = t !== null && op.dim ? (t < 0 && takesInward(op) ? t : (t - op.dim.base) / op.dim.scale) : t ?? op.value;
  const v = op.kind === "edge" && t !== null && t > 0 ? ((op.mode ?? ((op.value ?? 0) < 0 ? "chamfer" : "fillet")) === "chamfer" ? -t : t) : v0; // (a chamfer that was pulled stays a chamfer when a number is typed over it: only the arrow and the button change the type, `in_2131`) // (a plain number typed is of the kind the bar says; a minus typed is a chamfer, `in_2130`)
  // a round or a chamfer stops at the largest the edges can take (`in_2015`): pulled or typed past it, the kernel made what it could and the step kept a number that was not the size made
  const limit = op.kind === "edge" ? op.round?.limit : undefined;
  return v !== null && limit !== undefined && Math.abs(v) > limit ? Math.sign(v) * limit : v;
};
/** The size the bubble shows for a push / pull or an extrude: what the body measures now along the face (or the diameter), with the distance so far. */
/**
 * The step whose number a pull, a push or a round changes (`in_2066`): the end of an earlier push / pull, a round or chamfer face's step, an extrusion's depth. Its number can be locked: `locked` in its params, kept
 * with the file, and while it is on the arrow and the typed number leave it as it is until the lock is let go (the lock by the number).
 */
export function lockStepOf(scene: Scene, op: Op | null): string | null {
  const open = op?.roundStep ?? (op?.kind === "hollow" ? op.stepOpen : undefined); // (a fillet, chamfer or hollow step opened again: its size is that step's)
  if (open && scene.steps.some((x) => x.id === open)) return open;
  const e = op?.edit as { kind?: string; step?: string } | undefined;
  return e && (e.kind === "depth" || e.kind === "stepDepth" || e.kind === "edgeSize") && e.step && scene.steps.some((x) => x.id === e.step) ? e.step : null;
}
export const isLocked = (scene: Scene, op: Op | null): boolean => { if (op?.made && op.locked !== undefined) return op.locked; const w = op?.edit?.kind === "radius" && !op.edit.arc ? op.edit : null; if (w) return !!wallDiameter(scene, w); if (wallRelation(scene, op)) return true; const id = lockStepOf(scene, op); return !!id && Number(scene.steps.find((x) => x.id === id)?.params.locked) === 1; }; // (a wall's lock is looked for by its circle each time: the relation a lock click made after the operation opened is the lock too)
/**
 * How far (mm) a face's own plane, as the kernel has it, may stand from the triangles drawn of that face and still be taken for it: the triangles are single precision, and a lasting name is given to the face found
 * on its plane to this much (`compiler/body.ts`, `stableOf`). A distance worked out from two named planes that differs from the one the triangles give by more is not of those two faces, and the triangles' is kept.
 */
const DRAWN_OFF = 1e-3;
const measuredMemo = new WeakMap<Scene, Map<string, Op["measured"] | null>>();
/** Where a ray from `o` along `d` first meets a triangle of the flat list `m` (nine numbers a triangle): how far, or null. */
function rayMesh(m: ArrayLike<number>, o: Vec3, d: Vec3): number | null {
  let best: number | null = null;
  for (let i = 0; i + 8 < m.length; i += 9) {
    const a: Vec3 = [m[i]!, m[i + 1]!, m[i + 2]!], e1: Vec3 = [m[i + 3]! - a[0], m[i + 4]! - a[1], m[i + 5]! - a[2]], e2: Vec3 = [m[i + 6]! - a[0], m[i + 7]! - a[1], m[i + 8]! - a[2]];
    const h = cross(d, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const s: Vec3 = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = dot(s, h) / det;
    if (u < -1e-9 || u > 1 + 1e-9) continue;
    const q = cross(s, e1), v = dot(d, q) / det;
    if (v < -1e-9 || u + v > 1 + 1e-9) continue;
    const t = dot(e2, q) / det;
    if (t > 1e-6 && (best === null || t < best)) best = t;
  }
  return best;
}
/**
 * The number of a pulled flat face is what is behind one spot of it (`in_2042` to `in_2045`): from where the face was clicked (`spot`, when it is on this face), else from its middle, straight back to where the body
 * ends. It was the body's whole extent along the face's normal, which says nothing where the far side slopes or has pockets (10.7 on the floor of a pocket over a slanted underside). Typing a size makes it that
 * thick at that spot. A round wall keeps its diameter and a round or chamfer its size. Nothing behind the spot (an open sheet): the op as it was.
 */
export function measuredAt(scene: Scene, op: Op | null, spot: { ref: Ref; point: Vec3 } | null): Op | null {
  if (!op || op.kind !== "pushpull" || !op.dim || op.dim.scale !== 1 || op.face?.kind !== "flat" || !op.origin || !op.normal || op.stepNumber) return op; // (a step opened by its pencil shows its own number, not what is behind the face, `asStepNumber`)
  const face = scene.parts[op.parts[0]!];
  if (face?.kind !== "plane" || face.origin !== "body" || !face.mesh) return op;
  const memo = measuredMemo.get(scene) ?? new Map<string, Op["measured"] | null>();
  measuredMemo.set(scene, memo);
  const n = normalize(op.normal), fm = face.mesh;
  const clicked = spot && spot.ref === face.ref && Math.abs(dot(sub(spot.point, op.origin), n)) < 1e-3 ? spot.point : null;
  const key = `${face.ref}|${clicked ? clicked.map((x) => x.toFixed(4)).join(",") : ""}`;
  let got = memo.get(key);
  if (got === undefined) {
    // the middle of a face with a hole in its middle is not on the face: then the middle of its first triangle is taken
    const onFace = (p: Vec3): boolean => rayMesh(fm, add(p, n), scale(n, -1)) !== null;
    const from = clicked ?? (onFace(op.origin) ? op.origin : fm.length >= 9 ? ([(fm[0]! + fm[3]! + fm[6]!) / 3, (fm[1]! + fm[4]! + fm[7]!) / 3, (fm[2]! + fm[5]! + fm[8]!) / 3] as Vec3) : op.origin);
    const own = bodyOfPart(scene, face.ref), back = scale(n, -1);
    let t: number | null = null, behind: typeof face | null = null;
    for (const p of Object.values(scene.parts)) {
      if (p.kind !== "plane" || p.origin !== "body" || p.ref === face.ref || !p.mesh || (own && bodyOfPart(scene, p.ref) !== own)) continue;
      const h = rayMesh(p.mesh, from, back);
      if (h !== null && (t === null || h < t)) { t = h; behind = p; }
    }
    // The triangles say which face is behind the spot; how far it is, is read from the two faces' own planes where the kernel named them (`Plane.kernelPlane`), from the spot put on this face's plane straight back to
    // that plane. Read off the triangles (single precision) the 20 mm of a turned block was 20.000001, and a typed 26 was kept as 25.999999 (`in_3017`, row 30 of `docs/reviews/modelling_session_2026-12-17.md`).
    // Only while the two agree as far as triangles can (`DRAWN_OFF`): a name given to another face of the same plane must not move the number.
    if (t !== null && behind?.kernelPlane && face.kernelPlane) {
      const [a, b] = [face.kernelPlane, behind.kernelPlane];
      const on = sub(from, scale(a.n, dot(a.n, from) - a.d)), leaving = -dot(b.n, a.n);
      const far = leaving > 0 ? (b.d - dot(b.n, on)) / leaving : null; // (the plane behind is left through its outward side: `on` going back by `far` is on it)
      if (far !== null && Math.abs(far - t) < DRAWN_OFF) t = far;
    }
    got = t === null ? null : { from, to: add(from, scale(back, t)) };
    memo.set(key, got);
  }
  if (!got) return op;
  const depth = Math.hypot(...sub(got.from, got.to));
  return { ...op, dim: { base: Math.round(depth * 1e6) / 1e6, scale: 1 }, measured: got };
}
export const sizeShown = (op: Op): number | null => (op.dim ? op.dim.base + op.dim.scale * (valueOf(op) ?? 0) : null);
/**
 * Why a scale cannot be made, or null (`in_2809` item 2): zero, a negative (the kernel has no mirror in a scale: it refuses a factor under a millionth, and `opCommand` makes no step of one) and anything under `settings.op.scaleMin` (a body
 * that small is no solid to work with) are refused in words, as the 100 metre limit is, and the operation stays open (the same place for a number typed and for one dragged: the apply).
 */
export function scaleRefusal(op: Op): string | null {
  if (op.kind !== "scale") return null;
  const v = valueOf(op);
  const f = op.axes ? ([...op.axes] as number[]) : [];
  if (op.axes && op.typed !== "" && v !== null) f[op.axis] = v;
  if (!op.axes && v !== null) f.push(v);
  const least = settings.op.scaleMin;
  if (f.every((k) => !(k <= 0) && k >= least)) return null;
  const bad = f.find((k) => !(k >= least)) ?? 0;
  return bad <= 0 ? "a scale of 0 or below makes no body: type a number above 0 (1 keeps the size, 2 makes it twice as big)" : `that scale would make the body too small to be a solid: the least is ${least} (a thousandth of its size)`;
}
/** What the bar says when a push went through the whole body and the body is gone (`in_3059`, answer 1 of `in_3017`). */
export const WHOLE_BODY_CUT = "The whole body was cut away. Undo brings it back";
/** What is said of a distance of nothing typed for an extrusion or a push / pull. */
export const ZERO_DISTANCE = "a distance of 0 makes nothing: type a number above or below 0";
/** Why a typed number cannot be made, or null. A push / pull that takes the whole body away is not refused, typed or dragged: the body goes (`takesWholeBody`). A step's own number of nothing is a step that does nothing. */
export function nothingLeft(op: Op): string | null {
  if (op.kind === "scale") return scaleRefusal(op);
  if (op.kind !== "pushpull" || !op.stepNumber || !op.dim || op.typed === "") return null;
  const shown = sizeShown(op);
  return shown !== null && Math.abs(shown) < 1e-9 ? ZERO_DISTANCE : null;
}

export function typeOp(op: Op, key: string): Op {
  if (key === "ArrowUp" || key === "ArrowDown") {
    const inches = units.system === "in" && (op.unit ?? OP_UNIT[op.kind]) === "mm"; // (the same small step, in the system in use: a tenth of a millimetre, a hundredth of an inch, `in_661`)
    const step = (settings.op.stepMm ?? (op.kind === "edge" ? settings.op.sizeStep : settings.op.distanceStep) * (inches ? 2.54 : 1)) * (key === "ArrowUp" ? 1 : -1); // (a step the person set, in millimetres, `in_3034`)
    return { ...op, typed: "", value: Math.round(((valueOf(op) ?? 0) + step) * 1e6) / 1e6 };
  }
  // (digits, a point or comma, + - * / and brackets: `12,5` is 12.5 and `10+5` is 15, `in_2578`; a length may carry its unit, `1in`, `10mm`, `in_2691` question 11 a, `in_2689`, `precise-units-dropped-in-tool-fields`)
  const t = lengthOp(op) ? appendLength(op.typed, key) : appendTyped(op.typed, key);
  return t === null ? op : { ...op, typed: t };
}

/** The operation holds a number that was refused and has not been typed over since: it is thrown away when the flash has faded, or at the next click. */
export const refusedNow = (op: Op | null): boolean => !!op && op.refused !== undefined && op.refused === op.typed;

/** The step that does it (one command, one undo). Null while there is no number yet. */
/** The face a push / pull works on, as numbers kept in the step: the body is changed by later steps (another push, a turn) so its named faces move, but this step always meant the face as it was. */
/** The lasting name of a flat face of the body, kept in a push or pull so it finds the face again after an earlier step is changed or another is put before it (`dec_stable_reference_mechanism`). */
/**
 * The body the picked parts (a face, lines, the faces of a hollow, or the body itself) are all of, for the step to say (`fbody`, `in_2803`): of two bodies in the same place, which have the same face in the same
 * place, the kernel then takes the one that was picked (`compiler/graph.ts`: `ofBody`). None with one body, or when the parts are of several bodies or of none: the step is then as it always was.
 */
const bodyOfParts = (scene: Scene, refs: readonly (Ref | undefined)[]): Record<string, string> => {
  const ids = new Set(refs.map((r) => (r ? bodyIdOf(scene, objectOf(scene, r)) : undefined)));
  const id = ids.size === 1 ? [...ids][0] : undefined;
  return id ? { fbody: id } : {};
};
/**
 * With it (`fothers`, `in_2803`, after review; the names joined by a space): the lasting names of the other faces in exactly the same place, which the one part stands for too (two bodies in the same place). The
 * name kept as `fname` may be the other body's; the kernel takes, of all of them, the one that is on the body the step says (`fbody`) once the two no longer stand in the same place.
 * Only of a flat face: a round wall has a lasting name too (along a world axis `curved`, about a tilted axis `rounded`, `in_2977`), which is a round face's and is given by the round wall's own builders; as a
 * flat face's name it would give the wall's axis for the way the face looks (after review).
 */
const stableName = (scene: Scene, ref: Ref | undefined): Record<string, string> => { const p = ref ? scene.parts[ref] : undefined; return p?.kind === "plane" && p.stable && !p.curved && !p.rounded ? { fname: p.stable, ...(p.stableOthers?.length ? { fothers: p.stableOthers.join(" ") } : {}), fcuts: cutsSaid(p), fjoins: p.joins?.join(" ") || "-", ...(p.beside ? { fside: p.beside } : {}), ...outlineParam(p) } : {}; };
/** The outline of the flat face a step picks, kept in it (`foutline`, `ooutline`; `dec_split_face_both_pieces`, `in_3487`): by it the pieces are told when a cut put earlier divides the face again. */
function outlineParam(p: Part | undefined): { foutline?: string } {
  const foutline = p?.kind === "plane" && !p.curved && !p.rounded ? outlineText(p.mesh, normalOfPlane(p)) : undefined;
  return foutline ? { foutline } : {};
}
/**
 * What had divided a face (the faces beside an edge) when it was picked, as a step keeps it (`fcuts`, `ecuts`, `ocuts`; `dec_split_face_both_pieces`, `in_3347`): the ops joined by a space, `-` for none. A step
 * that says it acts on every piece a later-made or earlier-put cut divides the face into; a step saved before says nothing and keeps to one face, as it did.
 */
const nthSaid = (p: Part | undefined): { fnth?: string } => (p?.kind === "plane" && p.nth ? { fnth: p.nth } : {});
const cutsSaid = (p: Part | undefined): string => (p && (p.kind === "plane" || p.kind === "line") && p.cuts?.length ? p.cuts.join(" ") : "-");
/** The edit of a step's depth, or none when a step made after it has built on it (`builtOn`): then the pull is a step of its own at the end. Any other edit is given back as it is. */
function inOrder(scene: Scene, edit: Op["edit"]): Op["edit"] {
  if (!edit || (edit.kind !== "depth" && edit.kind !== "stepDepth")) return edit;
  const from = scene.steps.findIndex((x) => x.id === edit.step);
  const ownBody = (x: Scene["steps"][number]): boolean => Object.values(scene.parts).some((p) => p.kind === "body" && typeof p.id === "string" && (p.id === `x_${x.id}` || p.id.startsWith(`x_${x.id}.`))); // (a step that made a body of its own did not build on this one)
  const builtOn = from >= 0 && scene.steps.slice(from + 1).some((x) => x.type !== "move" && x.type !== "rotate" && x.type !== "edgeMod" && !ownBody(x)); // (moving and turning change no shape; a round or a chamfer follows its edge)
  const t = turnOnBox(scene, edit);
  return builtOn || (t.turned && !t.oneNumber && !t.copied) ? undefined : edit;
}
/**
 * A turn about the middle of the body has built on the body's size (`in_2991` row 13, `in_3017`): its point is the middle of the body's box as the body stands before the turn (`compiler/graph.ts`:
 * `pivotFrom`, or no point at all), so a new depth turns the body about another point and the end that was not pulled slides away (2.6 mm for 10 mm more on a body turned 30 degrees). The pull is then a
 * step of its own, which the kernel makes with the turn about the point it had (`heldPivots`). A turn about a point the step gives, and a turn of another body than the one this step made, built on nothing.
 * Not for an extrusion linked to its sketch (`oneNumber`): its depth is the one number the body's end has (`dec_sketch_body_link` rules 3 and 6), so the pull of its end stays an edit of that depth.
 * Nor when the body has copies (`copied`, a mirror or a repeat made after the extrusion): the copies are made of the extrusion as it stands where that step is, so a pull at the end of the list would be on the
 * original alone and the two would no longer be alike, though the same click without the turn changes both (block 20 x 10 x 6, turned, mirrored, its end +3: 1800 and 1200 mm3; review of `in_3017`).
 * There the depth is changed as it was before row 13's mend, and the turn about the middle follows the new size.
 */
function turnOnBox(scene: Scene, edit: NonNullable<Op["edit"]> & { step: string }): { turned: boolean; oneNumber: boolean; copied: boolean } {
  const from = scene.steps.findIndex((x) => x.id === edit.step);
  if (from < 0) return { turned: false, oneNumber: false, copied: false };
  const ownBody = (x: Scene["steps"][number]): boolean => Object.values(scene.parts).some((p) => p.kind === "body" && typeof p.id === "string" && (p.id === `x_${x.id}` || p.id.startsWith(`x_${x.id}.`)));
  const made = ownBody(scene.steps[from]!);
  const oneNumber = edit.kind === "depth" && isLinked(scene.steps[from]!);
  const another = (x: Scene["steps"][number]): boolean => made && !!x.params.body && x.params.body !== `x_${edit.step}` && !String(x.params.body).startsWith(`x_${edit.step}.`);
  const copied = scene.steps.slice(from + 1).some((x) => x.type === "pattern" && !another(x));
  const turned = scene.steps.slice(from + 1).some((x) => x.type === "rotate" && (x.params.rx !== undefined || x.params.px === undefined) && !another(x));
  return { turned, oneNumber, copied };
}
/** Why the end of a body that was not pulled moves when the other end is pulled (`in_3049`): the body is turned about its middle, and the pull stays an edit of the step's depth for a linked body (`linked`) or one with copies (`copied`), so the middle moves with the new size. Null when nothing slides. */
export function farEndSlides(scene: Scene, edit: Op["edit"]): "linked" | "copied" | null {
  if (!edit || (edit.kind !== "depth" && edit.kind !== "stepDepth")) return null;
  const t = turnOnBox(scene, edit);
  return !t.turned ? null : t.oneNumber ? "linked" : t.copied ? "copied" : null;
}
/** What the bar says after such a pull: the far end moved with the turn's middle. */
export const FAR_END_MOVES = "The body is turned about its middle, so the end you did not pull moves with the new size";
/** What is said of a side of a linked body that its sketch cannot take a pull of (`linkedSideHeld`); the bar offers Unlink beside it. */
export const LINKED_SIDE = "This side follows the sketch, but no single sketch line can be moved for it. Change the sketch, or Unlink to pull the body alone";
/** The wall of an extrusion linked to its sketch: the circle's diameter is the number pulled (undefined for an unlinked body, a wall that is not one circle's, an arc). */
/** a figure made by a record (a gear, cam, bore, repeat, text: its parts are `d/…`, but not `d/e_…`, the copies of a body's edges) keeps its body following the record's numbers, so such a step stays linked; others start unlinked (`dec_sketch_body_link`) */
const link0 = (figs: { outer: Ref[] }[]): { linked?: 0 } => (figs.some((f) => f.outer.some((r) => /^d\/(?!e_|(?:seg|arc)@e_)/.test(r))) ? {} : { linked: 0 }); // (the pieces of drawn lines that cross, `d/seg@e_…`, `d/arc@e_…`, are the drawing's, no record's: such a figure starts unlinked as any other; it started linked, `in_4151`)

function linkedWall(scene: Scene, face: Ref): Op["edit"] {
  const e = faceEdit(scene, face);
  return e?.kind === "radius" && !e.arc ? e : undefined;
}
/** The lock by a wall's number is the lock of the sketch circle's diameter (`dec_sketch_body_link`): its relation, or the command that makes one (null when the operation is not a wall pulled through its sketch). */
/**
 * The diameter a body keeps on a round wall of its own, as the one kind of constraint there is (`in_2936`): a diameter relation whose part is the wall (named by its lasting name, so it is found again after the body
 * changes). Its bubble, its flash and its delete button are those of every relation. Undefined for what is not the round wall of a body, or when the wall is a linked circle's (that lock is the sketch's, `wallDiameter`).
 */
export function wallRelation(scene: Scene, op: Op | null, anyLock = false): Relation | undefined {
  if (op?.kind !== "pushpull" || !op.curved || op.edit?.kind === "radius") return undefined;
  const wall = op.parts[0];
  return scene.relations.find((r) => r.kind === "diameter" && r.parts.length === 1 && (anyLock || r.locked !== false) && (r.parts[0] === wall || (op.stable !== undefined && r.anchors?.[r.parts[0]!]?.name === op.stable)));
}
/** The press of the lock by a body's wall number: its relation locked or let go, or a locked one made at the size now. Null when this is not a round wall of a body. */
export function wallRelationLock(scene: Scene, op: Op | null): Command | null {
  if (op?.kind !== "pushpull" || !op.curved || op.edit?.kind === "radius" || !op.parts[0]) return null;
  const rel = wallRelation(scene, op, true);
  if (rel) return { type: "setRelationValue", id: rel.id, value: (rel.driven ? undefined : rel.value) /* (a read-only one locks at the size now) */ ?? 2 * op.curved.radius, locked: rel.locked === false };
  return { type: "addRelation", relation: { id: nextId(scene, "r"), kind: "diameter", parts: [op.parts[0]], value: Math.round(2 * op.curved.radius * 1e6) / 1e6, locked: true } };
}
/** The locked diameter of the circle a linked wall belongs to, if there is one: the same relation the sketch shows (`dec_sketch_body_link`). */
function wallDiameter(scene: Scene, e: { circle: Ref; diameter?: string }): Relation | undefined {
  return scene.relations.find((r) => r.kind === "diameter" && r.parts.length === 1 && r.parts[0] === e.circle && r.locked !== false) ?? scene.relations.find((r) => r.id === e.diameter && r.locked !== false);
}
export function wallLockCommand(scene: Scene, op: Op | null): Command | null {
  const e = op?.edit;
  if (e?.kind !== "radius" || e.arc) return null;
  const rel = scene.relations.find((r) => r.id === e.diameter) ?? scene.relations.find((r) => r.kind === "diameter" && r.parts.length === 1 && r.parts[0] === e.circle);
  if (rel) return { type: "setRelationValue", id: rel.id, value: (rel.driven ? undefined : rel.value) ?? 2 * e.radius, locked: rel.locked === false };
  return { type: "addRelation", relation: { id: nextId(scene, "r"), kind: "diameter", parts: [e.circle], value: 2 * e.radius, locked: true } };
}
/** The pull that last changed this round wall's radius (a `pushPull` step of a round face about the same axis that left it at this radius), as the edit of its distance: pulling the wall again changes that step, so the list does not grow with every pull (`in_2036`). */
function roundPullOf(scene: Scene, c: NonNullable<Op["curved"]>, wall: Ref): Op["edit"] {
  const part = scene.parts[wall], cuts = (part?.kind === "plane" ? part.cuts : undefined) ?? [];
  for (let i = scene.steps.length - 1; i >= 0; i--) {
    const st = scene.steps[i]!, p = st.params;
    if (st.type !== "pushPull" || p.cax === undefined || Number(p.cax) !== c.axis) continue;
    const off = Math.hypot(Number(p.ccx) - c.center[0], Number(p.ccy) - c.center[1], Number(p.ccz) - c.center[2]);
    const [was, by] = [Number(p.cr), Number(p.depth ?? 0)];
    // (this wall has been divided since that step's wall was picked, so the step changes every piece: a change of this one piece is a step of its own, `dec_split_face_both_pieces`)
    if (p.fcuts !== undefined && cuts.some((op) => !String(p.fcuts).split(" ").includes(op))) continue;
    if (off < 1e-6 && (Math.abs(was + by - c.radius) < 1e-6 || Math.abs(was - by - c.radius) < 1e-6)) return { kind: "stepDepth", step: st.id, depth: by };
  }
  return undefined;
}
/** The lasting names of the edges of a fillet or chamfer, joined by `;` and in the order of its parts (empty where an edge has none): kept in the step so it finds its edges after an earlier step is changed. */
/** With them (`eothers`, as `fothers` of a pull: for each part, in the same order and joined by `;`, the names of the other edges in exactly the same place, those joined by a space). */
const stableEdges = (scene: Scene, refs: readonly Ref[]): Record<string, string> => {
  const lines = refs.map((r) => { const p = scene.parts[r]; return p?.kind === "line" && p.stable ? p : undefined; });
  const others = lines.map((p) => (p?.stableOthers ?? []).join(" "));
  // (`eranked`: how many pieces the line of a ranked name was in, `passedOn`)
  const ranked = lines.map((p) => p?.ranked ?? "");
  const sides = lines.map((p) => p?.beside ?? ""); // (what bounded the pieces beside each, by which they are found when a cut is changed)
  return lines.some(Boolean) ? { ...(sides.some(Boolean) ? { esides: packSides(sides) } : {}), enames: lines.map((p) => p?.stable ?? "").join(";"), ecuts: lines.map((p) => (p ? cutsSaid(p) : "")).join(";"), ...(ranked.some(Boolean) ? { eranked: ranked.join(";") } : {}), ...(others.some(Boolean) ? { eothers: others.join(";") } : {}) } : {};
};
/** The whole round wall (a post or a hole along a world axis) of a face of the body, or none (a piece of a wall, a fillet, a turned wall about a tilted axis): what the Mover can carry by its own surface. */
/** How the body of a part of a body stands: `moved`, it has been moved or turned since it was made (its sketch is where it was drawn, not where the body is); `mated`, a standing mate holds it. Null for what is no part of a body. */
function standingOf(scene: Scene, ref: Ref): { moved: boolean; mated: boolean } | null {
  const p = scene.parts[ref];
  if (!p || p.origin !== "body" || p.kind === "body") return null;
  const body = objectOf(scene, ref);
  const id = (scene.parts[body] as { id?: string } | undefined)?.id;
  const m = laterMotion(scene.steps, -1, (b) => b === id, true, id);
  const moved = m.shift.some((v) => Math.abs(v) > 1e-9) || m.turn.some((v, i) => Math.abs(v - (i % 4 === 0 ? 1 : 0)) > 1e-9);
  const canon = canonBody(scene, body);
  const mated = mateStatus(scene).some((x) => x.standing && x.state !== "lost" && (x.mover?.body === canon || x.other?.body === canon));
  return { moved, mated };
}
/**
 * Whether the figure behind a wall of a body (the circle of a hole or a post) is no longer where the wall is: the body has been moved or turned since the step that used the figure, and the figure was not carried
 * (only what is drawn on a face of the body goes with it, `carrySketches`). `whole`: the answer for the body's whole history, taken when the figure's step is not found.
 */
function leftBehind(scene: Scene, figure: readonly Ref[], wall: Ref, whole: boolean): boolean {
  const id = (scene.parts[objectOf(scene, wall)] as { id?: string } | undefined)?.id;
  const first = scene.parts[figure[0]!];
  const pl = first?.plane ? (scene.parts[first.plane] as { onBody?: boolean; body?: string } | undefined) : undefined;
  if (!id || !first) return whole;
  if (pl?.onBody === true && pl.body === id) return false; // (drawn on a face of this body: it has gone with every move of it)
  const centre = first.kind === "circle" ? first.center : undefined;
  const made = scene.steps.flatMap((st, i) => (usesFigures(st) && figureRefs(st).some((r) => { const q = scene.parts[r]; return figure.includes(r) || (!!centre && q?.kind === "line" && !!q.derived && q.center === centre); }) ? [i] : []));
  if (!made.length) return whole;
  return made.some((i) => { const m = laterMotion(scene.steps, i, (b) => b === id, true, id); return m.shift.some((v) => Math.abs(v) > 1e-9) || m.turn.some((v, k) => Math.abs(v - (k % 4 === 0 ? 1 : 0)) > 1e-9); });
}
function wholeWall(p: Part, scene?: Scene): Curved | null {
  if (p.kind !== "plane" || p.origin !== "body") return null;
  if (p.curved) return p.curved;
  if (scene && faceEdit(scene, p.ref)?.kind === "edgeSize") return null; // (a round or a chamfer belongs to its edge, `dec_rounds_belong_to_edges`)
  if (!p.rounded || !p.round || !p.radius || !p.mesh || p.mesh.length < 9) return null;
  if (!/^CYLIND/i.test(p.rounded)) return null; // (a round wall: not a fillet's or a chamfer's, which belong to their edges; a piece of a wall is refused by the kernel)
  const axisDir: Vec3 = p.round.dir ?? (p.round.axis === 0 ? [1, 0, 0] : p.round.axis === 1 ? [0, 1, 0] : [0, 0, 1]);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i + 2 < p.mesh.length; i += 3) { const h = dot([p.mesh[i]!, p.mesh[i + 1]!, p.mesh[i + 2]!], axisDir); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  // all the way round: the area of the mesh is the wall's (a piece of a wall or the quarter of a round is not carried by itself)
  let area = 0;
  for (let i = 0; i + 8 < p.mesh.length; i += 9) { const a: Vec3 = [p.mesh[i]!, p.mesh[i + 1]!, p.mesh[i + 2]!]; area += Math.hypot(...cross(sub([p.mesh[i + 3]!, p.mesh[i + 4]!, p.mesh[i + 5]!], a), sub([p.mesh[i + 6]!, p.mesh[i + 7]!, p.mesh[i + 8]!], a))) / 2; }
  if (!(hi > lo) || Math.abs(area - 2 * Math.PI * p.radius * (hi - lo)) > 0.03 * area) return null;
  return { axis: p.round.axis, ...(p.round.dir ? { dir: p.round.dir } : {}), center: p.round.center, radius: p.radius, lo, hi, convex: p.round.convex };
}
/**
 * A picked face as the whole round wall a step of the Mover carries (Pick again, `repick.ts`): the numbers that say which wall, or null when it is no whole round wall. The step keeps its move.
 */
export function wallSaid(scene: Scene, ref: Ref): Record<string, string | number> | null {
  const p = scene.parts[ref];
  const c = p ? wholeWall(p, scene) : null;
  if (!c) return null;
  const name = p?.kind === "plane" ? p.stable : undefined;
  return { cax: c.axis, ...(c.dir ? { cdx: c.dir[0], cdy: c.dir[1], cdz: c.dir[2] } : {}), ccx: c.center[0], ccy: c.center[1], ccz: c.center[2], cr: c.radius, clo: c.lo, chi: c.hi, cconvex: c.convex ? 1 : 0, ...(name ? { fname: name, fcuts: cutsSaid(p), ...nthSaid(p) } : {}), ...bodyOfParts(scene, [ref]) };
}
/** The steps that end the list: rounds and chamfers, the pulls and hollows made before them (`early`) and, between them, a whole-body move, turn or scale, which is no change to the body's shape (`dec_rounds_belong_to_edges` stage 1: "and moves"; `compiler/graph.ts`, `floatRounds`, makes the pull before the rounds: a pull of a round wall that has a lasting name also before the moves and turns that stand after the rounds, which stay where they are, `in_2977`; so is a pull of a flat face that has one, `in_2992`). */
export function roundsTail(steps: readonly Step[]): Step[] {
  let i = steps.length;
  while (i > 0) {
    const x = steps[i - 1]!;
    if (x.type === "edgeMod" || x.type === "move" || x.type === "rotate" || x.type === "scale" || (x.type === "pushPull" && Number(x.params.early) === 1) || hollowGoesFirst(x)) i--; else break;
  }
  while (i < steps.length && (steps[i]!.type === "move" || steps[i]!.type === "rotate" || steps[i]!.type === "scale")) i++; // (a move with no round before it is not part of the run)
  return steps.slice(i);
}
/** The step that moves a round wall sideways by `v` along `dir` (the part along its axis changes nothing): a pull step with a move, made before the rounds that follow, as a pull is (`dec_one_pull_push`). */
function wallMoveCommand(scene: Scene, c: Curved, v: number, dir: Vec3, name?: string, wall?: Ref): Command | null {
  if (v === 0) return null;
  const wdir: Vec3 = c.dir ?? (c.axis === 0 ? [1, 0, 0] : c.axis === 1 ? [0, 1, 0] : [0, 0, 1]);
  const d = sub(scale(dir, v), scale(wdir, dot(scale(dir, v), wdir))); // (the part along the axis changes nothing)
  if (Math.hypot(...d) < 1e-9) return null;
  const tail = roundsTail(scene.steps);
  const early = tail.some((x) => x.type === "edgeMod");
  return { type: "addStep", step: { id: nextId(scene, "s"), type: "pushPull", parts: [], params: { depth: 0, cmove: 1, mx: d[0], my: d[1], mz: d[2], cax: c.axis, ...(c.dir ? { cdx: c.dir[0], cdy: c.dir[1], cdz: c.dir[2] } : {}), ccx: c.center[0], ccy: c.center[1], ccz: c.center[2], cr: c.radius, clo: c.lo, chi: c.hi, cconvex: c.convex ? 1 : 0, extend: 1, ...(name ? { fname: name, fcuts: cutsSaid(wall ? scene.parts[wall] : undefined), ...nthSaid(wall ? scene.parts[wall] : undefined) } : {}), ...(early ? { early: 1 } : {}) } } };
}
const faceParams = (op: Op): Record<string, number> => {
  const n = op.normal;
  const p = op.origin;
  const c = op.curved;
  if (c && n && p) return { past: 1, cax: c.axis, ...(c.dir ? { cdx: c.dir[0], cdy: c.dir[1], cdz: c.dir[2] } : {}), ccx: c.center[0], ccy: c.center[1], ccz: c.center[2], cr: c.radius, clo: c.lo, chi: c.hi, cconvex: c.convex ? 1 : 0 };
  return n && p ? { nx: n[0], ny: n[1], nz: n[2], fd: n[0] * p[0] + n[1] * p[1] + n[2] * p[2], px: p[0], py: p[1], pz: p[2] } : {};
};

/** How the body is turned now: every rotate step so far, one after another (a move or a push does not change it). */
function bodyTurn(scene: Scene, part?: Ref): Mat3 {
  let m: Mat3 = IDENTITY;
  for (const st of scene.steps) if (st.type === "rotate" && (part === undefined || st.parts.includes(part))) m = then(m, st.params.dx !== undefined ? aboutDir([Number(st.params.dx), Number(st.params.dy), Number(st.params.dz)], Number(st.params.value ?? 0)) : about(Number(st.params.axis ?? 0) as 0 | 1 | 2, Number(st.params.value ?? 0)));
  return m;
}
/** The three angles of the body's turn, with the turn being dragged or typed on top of it (what the bubble shows and sets). */
export function turnAngles(scene: Scene, op: Op): Angles {
  const live = valueOf(op);
  const now = op.target === "plane" ? planeTurn(scene, op) : bodyTurn(scene, op.parts.length === 1 ? op.parts[0] : undefined); // (a turn of one body is not another body's turn, `in_2582`)
  return anglesOf(live !== null && (op.target === "body" || op.target === "plane") ? then(now, op.frame ? aboutDir(axisVec(op), live) : about(op.axis, live)) : now);
}
/** How a drawn figure's plane is turned: the turn that takes the world axes onto its directions (its first, its second and its normal). */
function planeTurn(scene: Scene, op: Op): Mat3 {
  const first = op.parts.map((r) => scene.parts[r]).find((p) => p?.kind === "corner");
  const pl = first?.plane ? scene.parts[first.plane] : undefined;
  if (!pl || pl.kind !== "plane") return IDENTITY;
  const [u, v, n] = [pl.u, pl.v, normalOfPlane(pl)];
  return [u[0], v[0], n[0], u[1], v[1], n[1], u[2], v[2], n[2]];
}
/**
 * A gear moved or turned (`in_578`): its parts are made from its record, so the move changes the record: the centre goes where the move takes it and the gear turns by what the turns turn it about its plane's
 * axis. A gear stays in its plane: a move across the plane, or a turn about another axis, is not made (null).
 */
function gearCommand(scene: Scene, op: Op, rec: GearRecord, turns: { axis: 0 | 1 | 2; angle: number }[], translate: Vec3, pivot: Vec3): Command | null {
  const pl = scene.parts[rec.plane];
  const set = planetaryOfGear(scene, rec.id); // (a gear of a planetary set moves and turns with the whole set, `dec_planetary_gears`)
  if (!pl || pl.kind !== "plane" || op.parts.some((r) => { const g = gearOfPart(scene, r); return set ? !g || planetaryOfGear(scene, g.id)?.id !== set.id : g?.id !== rec.id; })) return null;
  const anchor: { at: Vec3; turn?: number } = set ?? rec;
  const n = normalOfPlane(pl);
  const rot = (m: Mat3, v: Vec3): Vec3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  let [c, u, nn]: [Vec3, Vec3, Vec3] = [anchor.at, pl.u, n];
  for (const t of turns) { const m = about(t.axis, t.angle); c = add(pivot, rot(m, sub(c, pivot))); u = rot(m, u); nn = rot(m, nn); }
  c = add(c, translate);
  if (Math.abs(dot(sub(c, anchor.at), n)) > 1e-6 || Math.abs(dot(nn, n) - 1) > 1e-9) return null;
  const delta = Math.atan2(dot(u, pl.v), dot(u, pl.u));
  const corners = new Set(op.parts.filter((r) => scene.parts[r]?.kind === "corner"));
  const released = scene.relations.filter((r) => r.kind === "fixed" && r.parts.every((q) => corners.has(q)));
  const turn = (anchor.turn ?? 0) + delta;
  const place = { at: c, turn: Math.abs(turn) < 1e-12 ? 0 : turn };
  return { type: "batch", commands: [...released.map((r): Command => ({ type: "removeRelation", id: r.id })), set ? { type: "setPlanetary", id: set.id, spec: set.spec, ...place } : { type: "setGear", id: rec.id, spec: rec.spec, ...place }] };
}
/** The plane an Offset plane made or moved: the new part, or the plane a sketch was carried onto. */
export function planeMadeBy(scene: Scene, c: Command | undefined): Extract<Part, { kind: "plane" }> | undefined {
  if (c?.type === "addPart" && c.part.kind === "plane") { const p = scene.parts[c.part.ref]; return p?.kind === "plane" ? p : undefined; }
  if (c?.type === "batch") for (const x of c.commands) if (x.type === "transformFigure") { const r = scene.parts[x.newPlane] ? x.newPlane : scene.planeAlias?.[x.newPlane]; const p = r ? scene.parts[r] : undefined; if (p?.kind === "plane") return p; }
  return undefined;
}
/** Moving or turning a drawn figure with its plane: `transformFigure`, and the corners it pinned in place let go (one command, so one undo). */
function figureCommand(scene: Scene, op: Op, turns: { axis: 0 | 1 | 2; angle: number }[], translate: Vec3): Command | null {
  const corners = new Set(op.parts.filter((r) => scene.parts[r]?.kind === "corner"));
  const pts = op.parts.map((r) => scene.parts[r]).filter((p): p is Extract<Part, { kind: "corner" }> => p?.kind === "corner").map((p) => p.at);
  if (!pts.length) return null;
  const pivot = op.pivot ?? centroid(pts);
  const gear = op.parts.length ? gearOfPart(scene, op.parts[0]!) : undefined;
  if (gear) return gearCommand(scene, op, gear, turns, translate, pivot);
  const released = scene.relations.filter((r) => r.kind === "fixed" && r.parts.every((q) => corners.has(q)));
  // the figures may lie on different planes: each plane's figures are moved with that plane (all with the same turn about the same point)
  const byPlane = new Map<Ref, Ref[]>();
  for (const r of op.parts) {
    const p = scene.parts[r];
    if (p?.plane) byPlane.set(p.plane, [...(byPlane.get(p.plane) ?? []), r]);
  }
  const base = nextId(scene, "p");
  const together = op.wholePlane ? planeWithDerived(scene, op.wholePlane).planes.filter((r) => !byPlane.has(r)) : []; // (planes with no sketch on them go with the plane they were made from)
  const moves = [...byPlane.entries()].map(([plane, parts], k): Command => ({ type: "transformFigure", parts, plane, newPlane: drawnRef(`${base}.c${k}`), turns, pivot, translate, ...(k === 0 && together.length ? { planes: together } : {}) }));
  return { type: "batch", commands: [...released.map((r): Command => ({ type: "removeRelation", id: r.id })), ...moves] };
}
const rotTarget = (scene: Scene, op: Op): Angles => { const cur = turnAngles(scene, op); return cur.map((c, i) => (typedNumber(op.rot[i]!) ?? c)) as Angles; };

/** A step of the move, turn or scale of one body of several: it names the body (`body`); the sketches of the step that made the body go with it (`carries`), the others stay. */
function forBody(cmd: Command | null, id: string | null, carries: boolean, centre: Vec3 | null = null): Command | null {
  if (!cmd) return cmd;
  if (cmd.type === "batch") {
    let first: string | undefined; // (the turns made together are all about the middle the body had before the first of them)
    const kept = cmd.commands.filter((c) => carries || c.type === "addStep").map((c) => {
      const one = forBody(c, id, carries, centre);
      if (one?.type === "addStep" && one.step.params.rx !== undefined && (one.step.type === "rotate" || one.step.type === "scale")) {
        first ??= one.step.id;
        if (first !== one.step.id) return { ...one, step: { ...one.step, params: { ...one.step.params, rr: first } } };
      }
      return one!;
    });
    return kept.length ? { type: "batch", commands: kept } : null;
  }
  if (cmd.type !== "addStep") return cmd;
  const { follow: _f, ...rest } = cmd.step.params;
  // a turn or a scale about a point: the point is kept as how far it is from the middle of the body's box (`rx`, `ry`, `rz`), so the step still turns about the same place of the body when the sketch that made it is moved (`dec_sketch_body_link`, `in_2862`)
  const rel: Record<string, number> = centre && (cmd.step.type === "rotate" || cmd.step.type === "scale") && rest.px !== undefined
    ? { rx: round6(Number(rest.px) - centre[0]), ry: round6(Number(rest.py) - centre[1]), rz: round6(Number(rest.pz) - centre[2]) } : {};
  return { ...cmd, step: { ...cmd.step, params: { ...rest, ...(carries && _f !== undefined ? { follow: _f } : {}), ...rel, ...(id ? { body: id } : {}) } } };
}
const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;
/** A preview of an extrusion is marked so that the kernel may draw it without the boolean (`in_1064`): the picture of a figure beside a body is the picture of it fused; the step made for good is not marked. */
function markedPreview(c: Command | null): Command | null {
  if (c?.type !== "addStep" || c.step.type !== "extrude") return c;
  return { ...c, step: { ...c.step, params: { ...c.step.params, preview: 1 } } };
}
/** The lock on every step a command adds: several figures, several faces or a figure copied from the body's edges make a batch of them */
const lockedSteps = (c: Command, locked: number): Command => (c.type === "addStep" ? { ...c, step: { ...c.step, params: { ...c.step.params, locked } } } : c.type === "batch" ? { ...c, commands: c.commands.map((x) => lockedSteps(x, locked)) } : c);
export function opCommand(scene: Scene, op: Op, opts: { preview?: boolean; /** the step as the operation has it, with the pieces of its figure as they are (the picture while a size is set) */ raw?: boolean } = {}): Command | null {
  // one place for every step made from drawn figures (extrude, revolve, loft, sweep): a figure that has sides cut from the body's edges is drawn again as sketch lines before the step is made, so no operation has to remember it (`in_2217`)
  const c = opCommandCore(scene, op, opts);
  const made = c && !opts.raw ? materializedSteps(scene, c, planeForDrawing) : c;
  const kept: Command | null = op.locked === undefined || !made ? made : made.type === "setStepParams" ? { ...made, params: { ...made.params, locked: op.locked ? 1 : 0 } } : lockedSteps(made, op.locked ? 1 : 0);
  return kept && !opts.raw && !opts.preview ? withWallLock(scene, op, kept) : kept;
}
/**
 * A round wall of a body that keeps its diameter by a lock (a diameter relation on the wall, `wallRelation`; `dec_sketch_body_link` rules 6 and 14) and is given a new size: the lock takes the new number in the same
 * command, one step of the history, so the lock never says a size the wall does not have. The arrow is refused before it gets here (`doOpDrag`), so this is a number typed, which is an edit of that number and no
 * violation (rule 6). Before, the wall went to 40, its lock still said 30, and Link was then refused over a lock nobody could see was stale (`in_2991` row 18, `in_3017`).
 */
function withWallLock(scene: Scene, op: Op, cmd: Command): Command {
  const rel = op.dim ? wallRelation(scene, op) : undefined;
  const v = rel ? valueOf(op) : null;
  if (!rel || !op.dim || v === null || v === 0) return cmd;
  const size = Math.round((op.dim.base + op.dim.scale * v) * 1e6) / 1e6;
  if (!(size > 0) || size === rel.value) return cmd;
  return { type: "batch", commands: [...(cmd.type === "batch" ? cmd.commands : [cmd]), { type: "setRelationValue", id: rel.id, value: size, locked: true }] };
}
function opCommandCore(scene: Scene, op: Op, opts: { preview?: boolean; /** the step as the operation has it, with the pieces of its figure as they are (the picture while a size is set) */ raw?: boolean } = {}): Command | null {
  if (opts.preview && op.kind === "extrude") return markedPreview(opCommand(scene, op, { raw: true }));
  // several bodies dragged together (`in_345`): each is moved by the same, one after another, so each step has its own number and its own sketches carried
  if (op.target === "body" && (op.kind === "move" || op.kind === "rotate" || op.kind === "scale") && (op.kind !== "move" || op.free || op.typed !== "" || op.value !== null) && op.parts.length > 1 && op.parts.every((r) => scene.parts[r]?.kind === "body")) { // (a typed or dragged number, a turn or a scale with several bodies selected: every one of them, not the first alone, `in_2582`, `bodies-01`)
    let sc = scene;
    const all: Command[] = [];
    for (const b of op.parts) {
      const c = opCommand(sc, { ...op, parts: [b] }, opts);
      if (!c) continue;
      all.push(c);
      const next = apply(sc, c);
      if (next.ok) sc = next.value;
    }
    return all.length ? { type: "batch", commands: all } : null;
  }
  const which = op.target === "body" && (op.kind === "move" || op.kind === "rotate" || op.kind === "scale") ? scene.parts[op.parts[0]!] : undefined;
  if (which?.kind === "body" && (which.ref === BODY_OBJECT || !which.id)) return forBody(opCommandOf(scene, op, opts), null, true, bodyCentre(scene, which.ref)); // (the one body: no name, but its pivot is kept relative too)
  if (which?.kind !== "body") return opCommandOf(scene, op, opts);
  // the sketches that made a body go with it, and what is drawn on its faces; the other bodies' stay
  return forBody(opCommandOf(scene, { ...op, carryOnly: which.id }, opts), which.id ?? null, true, bodyCentre(scene, which.ref));
}
function opCommandOf(scene: Scene, op: Op, opts: { preview?: boolean; raw?: boolean } = {}): Command | null {
  // the body dragged free: one move by a vector, with the sketches of the body carried by the same (`in_291`)
  if (op.kind === "move" && op.target === "body" && op.free) {
    const [x, y, z] = op.free;
    if (!x && !y && !z) return null;
    const id = nextId(scene, "s");
    const step: Command = { type: "addStep", step: { id, type: "move", parts: op.parts, params: { axis: 0, value: 0, vx: x, vy: y, vz: z, follow: 1 } } };
    const carry = carrySketches(scene, [], op.free, [0, 0, 0], 1, op.carryOnly);
    return carry.length ? { type: "batch", commands: [step, ...carry] } : step;
  }
  // a preview (what is shown while a number is dragged) is only the step: the sketches are carried when it is made for good. Carrying them changes what the earlier steps read, so every step would be made again at every move of the pointer (`in_206`)
  if (opts.preview && op.target === "body" && (op.kind === "move" || op.kind === "rotate" || op.kind === "scale")) return stripFollow(opCommand(scene, op));
  if (op.kind === "linear" || op.kind === "circular") return patternCommand(scene, op);
  if (op.kind === "rotate" && op.target === "plane" && op.rot.some((t) => typedNumber(t) !== null)) {
    // angles typed for a figure: it is turned to exactly those, about its pivot
    const steps = stepsBetween(planeTurn(scene, op), rotTarget(scene, { ...op, value: null, typed: "" }));
    return steps.length ? figureCommand(scene, op, steps.map((t) => ({ axis: t.axis, angle: t.angle })), [0, 0, 0]) : null;
  }
  if (op.kind === "rotate" && op.target === "body" && op.rot.some((t) => typedNumber(t) !== null)) {
    // angles typed in the bubble: the body is turned to exactly those (as three turns about X, Y, Z that go from how it is turned now), one command
    let id = nextId(scene, "s");
    for (let n = scene.counter + 1; scene.steps.some((x) => x.id.startsWith(id)); ) id = formatId("s", ++n); // (the turns of the body before this one in a several-body turn use that id, `in_2582`)
    const pivot: Record<string, number> = op.pivot ? { px: op.pivot[0], py: op.pivot[1], pz: op.pivot[2] } : {};
    const steps = stepsBetween(bodyTurn(scene, op.parts.length === 1 ? op.parts[0] : undefined), rotTarget(scene, { ...op, value: null, typed: "" }));
    if (!steps.length) return null;
    const follow: Record<string, number> = op.pivot ? { follow: 1 } : {};
    return { type: "batch", commands: [...steps.map((t, k): Command => ({ type: "addStep", step: { id: `${id}${"xyz"[t.axis]}${k}`, type: "rotate", parts: op.parts, params: { axis: t.axis, value: t.angle, ...pivot, ...follow } } })), ...(op.pivot ? carrySketches(scene, steps.map((t) => ({ axis: t.axis, angle: t.angle })), [0, 0, 0], op.pivot, 1, op.carryOnly) : [])] };
  }
  if (op.kind === "mirror" && op.stepOpen) { // opened again: the plane of the step changes (its numbers), the body and the mode stay
    const c = mirrorCommand(scene, op);
    return c?.type === "addStep" ? { type: "setStepParams", id: op.stepOpen, params: { ...(Object.fromEntries(Object.entries(c.step.params).filter(([k]) => ["px", "py", "pz", "nx", "ny", "nz"].includes(k))) as Record<string, number | string>), ...featureParam(op, true) } } : null; // (and which of the two it mirrors, when it was begun on a feature, `dec_feature_feature_repeat`)
  }
  if (op.kind === "mirror") return mirrorCommand(scene, op);
  if (op.kind === "sweep" && op.stepOpen) return { type: "setStepParams", id: op.stepOpen, params: { place: op.sweepPlace === "sketch" ? "sketch" : "path" } }; // (opened again: how the shape is placed; its shape and path stay)
  if (op.kind === "loft" && op.stepOpen && op.wasCmd) return loftCommand(scene, op); // (made whole again: the moves for the typed distances, then the step, which takes its old name in `runOp`)
  if (op.kind === "loft" && op.stepOpen) { // opened again: how the sketches are joined (smooth or ruled, split, the start points and directions); the sketches and the step's name stay. A distance typed between sketches moves them: not offered here
    const c = loftCommand(scene, { ...op, loftGaps: [] });
    const made = c?.type === "batch" ? c.commands.find((x) => x.type === "addStep") : c;
    return made?.type === "addStep" ? { type: "setStepParams", id: op.stepOpen, params: { ...made.step.params } as Record<string, number | string>, replace: true } : null;
  }
  if (op.kind === "sweep") return sweepCommand(scene, op); // (no number: the shape and its path)
  if (op.kind === "loft") return loftCommand(scene, op); // (no number: the sketches, and how they are joined)
  const v = valueOf(op);
  if (v === null) return null;
  if (op.kind === "offset") return op.off ? offsetCommand(scene, op.off, v) : null;
  if (op.kind === "offsetplane") { // the new plane: the one selected moved along its normal by the number; it stays in the model, a plane of its own
    const pl = scene.parts[op.parts[0]!];
    if (v === 0 || !pl || pl.kind !== "plane") return null;
    const n = normalOfPlane(pl);
    // a plane with a sketch on it takes the sketch along: the plane moves (a drawn plane, with the planes made from it) or, for a world plane, the sketch goes to the new plane (a sketch lives with its plane, `in_2644`)
    const figure = pl.origin === "drawn" ? planeWithDerived(scene, pl.ref).figure : pl.origin === "world" ? planeFigure(scene, pl.ref) : [];
    if (figure.length) { const moved = figureCommand(scene, { ...op, parts: figure, pivot: null, ...(pl.origin === "drawn" ? { wholePlane: pl.ref } : {}) }, [], scale(n, v)); if (moved) return moved; }
    return { type: "addPart", part: { ref: drawnRef(nextId(scene, "p")), kind: "plane", origin: "drawn", plane: null, movable: true, at: add(pl.at, scale(n, v)), u: pl.u, v: pl.v, ...(pl.origin === "drawn" ? { from: pl.ref } : {}) } as Part };
  }
  const id = nextId(scene, "s");
  if (op.kind === "hollow" && op.stepOpen) return Math.abs(v) >= MIN_ROUND_MM && (op.hollowMode === "closed" || op.openFaces) ? { type: "setStepParams", id: op.stepOpen, params: { thickness: v, mode: op.hollowMode ?? "open", faces: op.openFaces ?? "", ...hollowCuts(scene, op), ...hollowPoint(op, scene), ...hollowBody(scene, op.parts) } } : null; // (opened again: the wall, the mode and the open faces of the step)
  if (op.kind === "hollow") {
    // rounds and chamfers made just before it are made again on the hollowed body, with a twin inside (`early`, read by `compiler/graph.ts`, `dec_hollow_remakes_rounds`)
    const tail = (() => { let i = scene.steps.length; while (i > 0 && (scene.steps[i - 1]!.type === "edgeMod" || (scene.steps[i - 1]!.type === "pushPull" && Number(scene.steps[i - 1]!.params.early) === 1) || hollowGoesFirst(scene.steps[i - 1]!))) i--; return scene.steps.slice(i); })();
    const early = tail.some((x) => x.type === "edgeMod") && tail.every((x) => x.type !== "edgeMod" || roundKeepsNames(x)); // (not in front of a round kept without the names of its edges: it would not be found again on the hollowed body)
    return Math.abs(v) >= MIN_ROUND_MM && (op.hollowMode === "closed" || op.openFaces) ? { type: "addStep", step: { id, type: "hollow", parts: [], params: { thickness: v, mode: op.hollowMode ?? "open", faces: op.openFaces ?? "", ...hollowCuts(scene, op), ...hollowPoint(op, scene), ...(early ? { early: 1 } : {}), ...(Object.keys(hollowBody(scene, op.parts)).length ? hollowBody(scene, op.parts) : bodyOfParts(scene, op.parts)) } } } : null; // (a wall inward is positive, outward negative)
  }
  if (op.kind === "split") {
    if (!(v > 0) || !op.origin || !op.normal) return null;
    const out = scale(op.normal, -1), at = op.origin;
    return { type: "addStep", step: { id, type: "split", parts: [], params: { depth: v, gap: SPLIT_GAP_MM, nx: out[0], ny: out[1], nz: out[2], fd: out[0] * at[0] + out[1] * at[1] + out[2] * at[2], px: at[0], py: at[1], pz: at[2], ...stableName(scene, op.parts[0]), ...bodyOfParts(scene, op.parts) } } };
  }
  if (op.kind === "dimension") {
    const a = measureAction(actionsFor(scene, op.parts), (x) => x.enabled);
    return a && v > 0 ? a.run(v) : null;
  }
  if (op.kind === "revolve" && op.stepOpen) { // opened again: the angle, the spiral and the line of the step change, what else it has stays
    const c = revolveCommand(scene, op, v);
    if (c?.type !== "addStep") return null;
    const keep = ["angle", "advance", "ax", "ay", "az", "dx", "dy", "dz"];
    return { type: "setStepParams", id: op.stepOpen, params: Object.fromEntries(Object.entries(c.step.params).filter(([k]) => keep.includes(k))) as Record<string, number | string> };
  }
  if (op.kind === "revolve") return revolveCommand(scene, op, v);
  if (op.kind === "extrude" && op.stepOpen) return v === 0 ? null : { type: "setStepParams", id: op.stepOpen, params: { depth: op.twoWay ? Math.abs(v) : v, ...(op.twoWay === undefined ? {} : { both: op.twoWay ? 1 : 0 }) } }; // (opened again: the depth of the step changes, what else it decided stays)
  if (op.kind === "extrude") {
    if (v === 0) return null;
    const depth = op.twoWay ? Math.abs(v) : v, ways: Record<string, number> = op.twoWay ? { both: 1 } : {};
    // separate figures selected together are extruded in one go but each is a step, and so a body, of its own, with its own height (`in_353`); a hole inside a figure stays with it
    const figs0 = figuresOf({ id, type: "extrude", parts: op.parts, params: op.figs ?? {} });
    // a figure made partly of the body's edges is drawn again as lines and arcs of its own when the step is made, so the step does not depend on the body's edges (`dec_body_edge_pieces`, `in_1365`); a preview keeps the pieces
    const copy = opts.raw ? null : materializeFigures(scene, figs0, planeForDrawing);
    const figs = copy ? copy.figs : figs0;
    const drawnFirst = (c: Command): Command => (copy ? { type: "batch", commands: [...copy.commands, c] } : c);
    const { holes: _h, also: _a, cut: _c, rim: _r, ...rest00 } = op.figs ?? {};
    const rest0 = copy && copy.used.length ? { ...rest00, used: joinRefs(copy.used) } : rest00;
    if (figs.length < 2) return drawnFirst({ type: "addStep", step: { id, type: "extrude", parts: copy ? figs[0]!.outer : op.parts, params: { depth, ...ways, ...link0(figs), ...(copy ? { ...figureParams(figs), ...rest0 } : (op.figs ?? {})) } } });
    const rest = copy ? rest0 : (({ holes: _h2, also: _a2, ...r }) => r)(op.figs ?? {});
    const first = Number(id.slice(id.lastIndexOf("_") + 1));
    const steps = figs.map((f, i): Command => ({ type: "addStep", step: { id: formatId("s", first + i), type: "extrude", parts: f.outer, params: { depth, ...ways, ...link0([f]), ...figureParams([f]), ...rest } } }));
    return { type: "batch", commands: [...(copy ? copy.commands : []), ...steps] };
  }
  if (op.kind === "pushpull" && op.faces && op.faces.length > 1) {
    if (v === 0) return null;
    return { type: "batch", commands: op.faces.map((f, k): Command => ({ type: "addStep", step: { id: `${id}f${k}`, type: "pushPull", parts: [op.parts[k]!], params: { depth: v, ...faceParams({ ...op, normal: f.normal, origin: f.origin }), ...stableName(scene, op.parts[k]), ...bodyOfParts(scene, [op.parts[k]]), extend: 1 } } })) };
  }
  if (op.kind === "pushpull") { // (`dec_slash`: a face a slash left)
    const at = scene.parts[op.parts[0]!];
    const slashed = v !== 0 ? slashPull(scene, op.stable ?? (at?.kind === "plane" ? at.stable : undefined), v) : null;
    if (slashed) return slashed;
  }
  if (op.kind === "pushpull" && op.edit && !op.noEdit) return v === 0 && !(op.edit.kind === "edgeSize" && op.roundMode && op.roundMode !== (op.edit.mode ?? "fillet")) ? null : editCommand(scene, op.edit, v ?? 0, op.roundMode, op.typed !== "");
  if (op.kind === "pushpull") {
    if (v === 0) return null;
    const params: Record<string, string | number> = { depth: v, ...faceParams(op), ...(op.stable ? { fname: op.stable, fcuts: cutsSaid(scene.parts[op.parts[0]!]), ...nthSaid(scene.parts[op.parts[0]!]) } : {}), ...stableName(scene, op.parts[0]), ...bodyOfParts(scene, op.parts), extend: 1 };
    // A round or a chamfer belongs to its edge and follows it (`dec_rounds_belong_to_edges`, stage 1, `in_2041`, `in_2049`): a face pulled when the steps just before are rounds and chamfers is made before them
    // (`early`, read by `compiler/graph.ts`), and they are made again on the body as pulled, each finding its edge by its lasting name. The face must be one the body before the rounds has by name (a flat face
    // with a lasting name) or by its axis (a round wall). A step of a file made before has no mark and is made where it stands.
    // (the steps that end the list: rounds and chamfers, and pulls made before them this way, at least one round among them)
    const tail = roundsTail(scene.steps);
    // (the one push / pull, `dec_one_pull_push`: the face's surface is repositioned, so the rounds beside it are not carried on as surfaces but made again on the pulled body)
    const afterRounds = tail.some((x) => x.type === "edgeMod") && (params.fname !== undefined || params.cax !== undefined);
    return { type: "addStep", step: { id, type: "pushPull", parts: op.parts, params: { ...params, ...(afterRounds ? { early: 1 } : {}), ...(op.typed !== "" ? { locked: 1 } : {}) } } };
  }
  // one operation, two results: a positive size is a fillet, a negative one a chamfer of that size (drag the double arrow one way or the other, or type a minus)
  if (op.kind === "edge" && op.roundStep) { // opened again: the same step, with the numbers the options now say (what it was made with that it no longer has is gone)
    const was = scene.steps.find((x) => x.id === op.roundStep);
    if (!was || Math.abs(v) < MIN_ROUND_MM) return null;
    const keep = Object.fromEntries(Object.entries(was.params).filter(([k]) => !["mode", "value", "d2", "face", "dface", "end", "sizes", "mid", "q1", "q3", "even"].includes(k)));
    const face = op.twoDist ? chosenFace(scene, op) : null;
    const second = boxSize(op.endTyped ?? "");
    const params: Record<string, string | number> = op.twoDist && face
      ? { ...keep, mode: "chamfer", value: Math.abs(v), d2: second !== null && second > 0 ? second : Math.abs(v), face: face.spec, ...chosenFaceName(scene, face) }
      : { ...keep, mode: v > 0 ? "fillet" : "chamfer", value: Math.abs(v), ...(variableEnd(op, v) !== null ? { end: variableEnd(op, v)! } : {}), ...variableStops(op, v), ...(op.evenWall === false ? { even: 0 } : {}) };
    return { type: "setStepParams", id: op.roundStep, params, replace: true };
  }
  if (op.kind === "edge" && op.twoDist && Math.abs(v) >= MIN_ROUND_MM) { // a chamfer with a distance along each face (`dec_chamfer_two_distances`)
    const face = chosenFace(scene, op);
    if (!face) return null;
    const second = boxSize(op.endTyped ?? "");
    return { type: "addStep", step: { id, type: "edgeMod", parts: op.parts, params: { mode: "chamfer", value: Math.abs(v), d2: second !== null && second > 0 ? second : Math.abs(v), face: face.spec, ...chosenFaceName(scene, face), ...(op.ranks ? { ranks: op.ranks } : {}), ...(op.sigs ? { sigs: op.sigs } : {}) , ...stableEdges(scene, op.parts), ...bodyOfParts(scene, op.parts) } } };
  }
  if (op.kind === "edge" && Math.abs(v) >= MIN_ROUND_MM) {
    // the step before it is the same round on the same edges (a drag that was let go twice, `model_88`: two fillets of 0.0013741922999084353): the edge is already rounded, a second one is not made
    const prev = scene.steps[scene.steps.length - 1];
    if (prev?.type === "edgeMod" && !op.roundStep && JSON.stringify(prev.parts) === JSON.stringify(op.parts) && prev.params.mode === (v > 0 ? "fillet" : "chamfer") && Number(prev.params.value) === Math.abs(v) && prev.params.end === undefined && !op.twoDist && (Number(prev.params.even ?? 1) !== 0) === (op.evenWall !== false)) return null;
  }
  if (op.kind === "edge") return Math.abs(v) < MIN_ROUND_MM ? null : { type: "addStep", step: { id, type: "edgeMod", parts: op.parts, params: { mode: v > 0 ? "fillet" : "chamfer", value: Math.abs(v), ...(variableEnd(op, v) !== null ? { end: variableEnd(op, v)! } : {}), ...variableStops(op, v), ...(op.evenWall === false ? { even: 0 } : {}) /* (the "Even wall" switch off: no twin inside a hollow, `graph.ts`) */, ...(op.ranks ? { ranks: op.ranks } : {}), ...(op.sigs ? { sigs: op.sigs } : {}), ...stableEdges(scene, op.parts), ...bodyOfParts(scene, op.parts) } } };
  if (op.kind === "scale" && op.target === "shape" && !op.axes) return v <= 0 ? null : scaleShapeCommand(scene, op, v);
  if (op.kind === "scale" && op.axes) {
    // factors along the axes alone (`dec_scale_axes`): the recipe is stretched, about the middle of the body
    const f: [number, number, number] = [...op.axes] as [number, number, number];
    if (op.typed !== "") f[op.axis] = v;
    if (f.some((k) => !(k > 0))) return null;
    if (f.every((k) => Math.abs(k - 1) < 1e-9)) return null;
    const bp = scene.parts[op.parts[0]!];
    if (op.target === "shape") return op.pivot ? { type: "stretch", factors: f, pivot: op.pivot, parts: op.parts } : null; // (a drawn figure alone)
    const pivot = op.pivot ?? bodyCentre(scene, op.parts[0]);
    const body = bp?.kind === "body" && bp.ref !== BODY_OBJECT && bp.id ? { body: bp.id } : {}; // (one body of several: only it is stretched)
    if (!pivot) return null;
    const stretch: Command = { type: "stretch", factors: f, pivot, ...body };
    const breaks = stretchBreaks(scene, op.parts[0]!, f);
    return breaks.length ? { type: "refuse", why: breaks.length === 1 ? "that stretch would change a locked dimension: only scaling all sizes together keeps them" : "that stretch would change locked dimensions: only scaling all sizes together keeps them", victims: breaks, retry: stretch } : stretch;
  }
  if (op.kind === "scale") {
    if (v <= 0) return null;
    // the whole body: about the middle of its box, and the sketches that made it carried along, made as many times bigger (`in_204`, `in_205`)
    const pivot = op.pivot ?? bodyCentre(scene, op.parts[0]);
    if (!pivot) return { type: "addStep", step: { id, type: "scale", parts: op.parts, params: { axis: 0, value: v } } };
    const step: Command = { type: "addStep", step: { id, type: "scale", parts: op.parts, params: { axis: 0, value: v, px: pivot[0], py: pivot[1], pz: pivot[2], follow: 1 } } };
    const carry = [...carrySketches(scene, [], [0, 0, 0], pivot, v, op.carryOnly), ...bodyLocksScaled(scene, op.parts[0]!, v)];
    return carry.length ? { type: "batch", commands: [step, ...carry] } : step;
  }
  if (op.target === "sheet") { // a cross section plane moved along an axis of its mover (`in_2186`)
    const pl = scene.parts[op.parts[0]!];
    if (v === 0 || pl?.kind !== "plane") return null;
    if (op.kind === "rotate") { // turned about its own middle, about the axis of the ring taken (the plane's normal turns, the half it cuts away goes with it)
      const m = aboutDir(axisVec(op), v), turn = (q: Vec3): Vec3 => [m[0] * q[0] + m[1] * q[1] + m[2] * q[2], m[3] * q[0] + m[4] * q[1] + m[5] * q[2], m[6] * q[0] + m[7] * q[1] + m[8] * q[2]];
      const mid = pl.extent !== undefined ? (add(pl.at, scale(add(pl.u, pl.v), pl.extent / 2)) as Vec3) : pl.at;
      return { type: "placePlane", ref: pl.ref, at: add(mid, turn(sub(pl.at, mid))) as Vec3, u: turn(pl.u), v: turn(pl.v) };
    }
    return { type: "placePlane", ref: pl.ref, at: add(pl.at, scale(axisVec(op), v)) as Vec3, u: pl.u, v: pl.v };
  }
  if (op.target === "part" && op.wall) return wallMoveCommand(scene, op.wall, op.kind === "move" ? v : 0, axisVec(op), op.stable, op.parts[0]);
  if (op.target === "part") return reshapeCommand(scene, op, v, axisVec(op));
  if (op.target === "plane") {
    if (v === 0) return null;
    return op.kind === "rotate" ? figureCommand(scene, op, op.frame ? eulerTurns(axisVec(op), v) : [{ axis: op.axis, angle: v }], [0, 0, 0]) : figureCommand(scene, op, [], scale(axisVec(op), v));
  }
  const pivotAt = op.kind === "rotate" ? (op.pivot ?? (op.frame && op.target === "body" ? bodyCentre(scene, op.parts[0]) : null)) : null; // (a turn about the mover's own axes needs its place, the middle of the body unless it has been put elsewhere)
  const pivot: Record<string, number> = pivotAt ? { px: pivotAt[0], py: pivotAt[1], pz: pivotAt[2] } : {};
  if (v === 0) return null;
  // the whole body: the step, and the sketches that made it carried along with it (`in_204`)
  const carried = op.kind === "move" || (op.kind === "rotate" && !!pivotAt);
  const dir = axisVec(op);
  // the mover turned: a move is by a vector, a turn is about an axis that is given (`in_417`)
  const along: Record<string, number> = !op.frame ? { axis: op.axis, value: v } : op.kind === "move" ? { axis: 0, value: 0, vx: dir[0] * v, vy: dir[1] * v, vz: dir[2] * v } : { axis: op.axis, value: v, dx: dir[0], dy: dir[1], dz: dir[2] };
  const step: Command = { type: "addStep", step: { id, type: op.kind as "move" | "rotate", parts: op.parts, params: { ...along, ...pivot, ...(carried ? { follow: 1 } : {}) } as Record<string, number> } };
  if (!carried || op.target !== "body") return step;
  const carry = op.kind === "move" ? carrySketches(scene, [], scale(dir, v), [0, 0, 0], 1, op.carryOnly) : carrySketches(scene, op.frame ? eulerTurns(dir, v) : [{ axis: op.axis, angle: v }], [0, 0, 0], pivotAt!, 1, op.carryOnly);
  return carry.length ? { type: "batch", commands: [step, ...carry] } : step;
}

/**
 * The motion of the whole body that this move, turn or scale makes, as numbers (`in_216`): while it is dragged the body is only drawn moved (a matrix on the graphics card), the kernel works it out
 * once when it is let go. Null when the operation is not one of those, has nothing to show yet, or is one the kernel has to work out (angles typed for the three axes).
 */
export function bodyMotion(scene: Scene, op: Op): Rigid | null {
  if (op.target !== "body" || (op.kind !== "move" && op.kind !== "rotate" && op.kind !== "scale")) return null;
  if (op.kind === "rotate" && op.rot.some((t) => typedNumber(t) !== null)) {
    // angles typed for the axes: the body is turned to exactly those, as up to three turns one after another about the same point; about the middle of the body that is only known for one turn (after it the middle
    // of its box is somewhere else), so several turns need a pivot set, else the kernel works them out (`in_228`)
    const cmd = opCommand(scene, op, { preview: true });
    const adds = (cmd?.type === "batch" ? cmd.commands : cmd ? [cmd] : []).filter((c): c is Extract<Command, { type: "addStep" }> => c.type === "addStep" && c.step.type === "rotate");
    const pivot0 = op.pivot ?? bodyCentre(scene, op.parts[0]);
    if (!adds.length || !pivot0 || (adds.length > 1 && !op.pivot)) return null;
    return laterMotion(adds.map((a) => ({ ...a.step, params: { ...a.step.params, follow: 1, px: pivot0[0], py: pivot0[1], pz: pivot0[2] } })), -1);
  }
  if (op.kind === "scale" && op.axes) return null; // (a stretch along axes is not a matrix of the graphics card: the kernel shows it)
  if (op.kind === "move" && op.free) return motionOf({ id: "s_x", type: "move", parts: op.parts, params: { axis: 0, value: 0, vx: op.free[0], vy: op.free[1], vz: op.free[2] } });
  const v = valueOf(op);
  if (v === null) return null;
  if (op.kind === "scale" && v <= 0) return null;
  const dir = axisVec(op);
  if (op.kind === "move") return motionOf({ id: "s_x", type: "move", parts: op.parts, params: op.frame ? { axis: 0, value: 0, vx: dir[0] * v, vy: dir[1] * v, vz: dir[2] * v } : { axis: op.axis, value: v } });
  const pivot = op.pivot ?? bodyCentre(scene, op.parts[0]);
  if (!pivot) return null;
  return motionOf({ id: "s_x", type: op.kind, parts: op.parts, params: { axis: op.kind === "scale" ? 0 : op.axis, value: v, px: pivot[0], py: pivot[1], pz: pivot[2], ...(op.frame && op.kind === "rotate" ? { dx: dir[0], dy: dir[1], dz: dir[2] } : {}) } });
}

/** A command as it is without carrying the sketches: only the steps, and not marked `follow`. */
function stripFollow(c: Command | null): Command | null {
  if (!c) return null;
  if (c.type === "batch") { const keep = c.commands.filter((x) => x.type !== "transformFigure" && x.type !== "setRelationValue" && x.type !== "removeRelation"); return { type: "batch", commands: keep.map((x) => stripFollow(x)!) }; }
  if (c.type === "addStep" && c.step.params.follow !== undefined) { const { follow: _f, ...rest } = c.step.params; return { type: "addStep", step: { ...c.step, params: rest } }; }
  return c;
}

/**
 * The sketches that made the body go with it when it is moved or turned (`in_204`): every drawn part an extrude used is moved or turned the same way with its plane (`transformFigure`), so they stay attached to the body
 * as a continuation of the recipe, and the extrude reads them back through the step (`compiler/graph.ts`). A constraint that ties one of them to something that is not carried (a free drawing, the world, the body) stays: it is
 * a constraint of the whole body to that thing, and the solver holds the body's sketch (`compiler/solve.ts`), so a move that would break it is refused and the constraint flashes (`in_205`).
 */
/** The direction of the axis the operation works along or about: the mover's own axis when it has been turned, else the world's (`in_417`). */
export const axisVec = (op: Op): Vec3 => op.frame ? op.frame[op.axis] : ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[])[op.axis]!;
/** A turn about any axis as the turns about X, Y, Z one after another that make it (what a drawn figure is turned by). */
const eulerTurns = (dir: Vec3, angle: number): { axis: 0 | 1 | 2; angle: number }[] => anglesOf(aboutDir(dir, angle)).map((a, k) => ({ axis: k as 0 | 1 | 2, angle: a })).filter((t) => Math.abs(t.angle) > 1e-9);

/** The dimensions locked on the edges and walls of one body (`in_2936`): relations with a number whose parts are all of that body. */
function bodyDimensions(scene: Scene, body: Ref): Relation[] {
  const of = objectOf(scene, body);
  return scene.relations.filter((r) => r.value !== undefined && r.locked !== false && r.parts.length > 0 && r.parts.every((q) => scene.parts[q]?.origin === "body" && objectOf(scene, q) === of));
}
/** A scale of the whole body by `v` makes the numbers locked on its edges and walls as many times bigger, so they keep holding it at its new size (`in_2936`, as the locked sizes of a carried sketch are). */
function bodyLocksScaled(scene: Scene, body: Ref, v: number): Command[] {
  if (v === 1) return [];
  return bodyDimensions(scene, body).filter((r) => ["diameter", "radius", "length", "distance"].includes(r.kind)).map((r): Command => ({ type: "setRelationValue", id: r.id, value: r.value! * v, locked: true }));
}
/** The locked dimensions of a body that a scale along some axes only (`factors`) would change: a diameter of a round wall changes unless both factors across its axis are 1; any other number, unless all are (`in_2936`). */
function stretchBreaks(scene: Scene, body: Ref, factors: readonly number[]): string[] {
  const same = (k: number): boolean => Math.abs(k - 1) < 1e-9;
  return bodyDimensions(scene, body).filter((r) => {
    if (r.kind === "diameter") {
      const an = r.anchors?.[r.parts[0]!], ax = an?.axis ?? (an && an.kind === undefined ? an.normal : undefined); // (a round wall's facing is its axis; a stretch along it leaves the diameter)
      if (ax) { const a = [0, 1, 2].reduce((m, i) => (Math.abs(ax[i]!) > Math.abs(ax[m]!) ? i : m), 0); return !factors.every((k, i) => i === a || same(k)); }
    }
    return !factors.every(same);
  }).map((r) => r.id);
}
export function carrySketches(scene: Scene, turns: { axis: 0 | 1 | 2; angle: number }[], translate: Vec3, pivot: Vec3, bigger = 1, only?: string): Command[] {
  // A sketch stays where it was drawn (`dec_normal_cad_sketches` stage 2, `in_1960`): a move, a turn or a scale of a body is a step on top of what the sketch made, and moves no sketch a body was made from. One
  // sketch can make several bodies, and none of them drags it (`in_1956`). Only what is drawn on a face of the body is tied to that face and goes with it.
  const used = new Set<Ref>();
  // what is drawn on a face of the body belongs to the body too and goes with it (`in_234`); what merely lies where a face is does not (it has no link)
  // what is drawn on a face of the body goes with it; with one body of several, only what is drawn on a face of that body (`in_277`)
  // a cut's own lines go with the piece that has their face now: a cut can leave the face wholly on the other piece, and carried by the piece that kept the name they were pulled back to it and the move was refused
  const holds = new Map<string, Set<string>>();
  for (const f of Object.values(scene.parts)) if (f.kind === "plane" && f.origin === "body" && f.stable && f.of) { const b = scene.parts[f.of]; if (b?.kind === "body" && b.id) holds.set(f.stable, (holds.get(f.stable) ?? new Set()).add(b.id)); }
  const carrier = (sketch: string | undefined, pl: { body?: string; face?: string }): string | undefined => { const has = sketch && isCutSketch(sketch) && pl.face ? holds.get(pl.face) : undefined; return has && has.size === 1 ? [...has][0] : pl.body; };
  const onFace = Object.values(scene.parts).filter((p) => { if (p.origin !== "drawn" || !p.plane) return false; const pl = scene.parts[p.plane] as { onBody?: boolean; body?: string; face?: string } | undefined; return pl?.onBody === true && (!only || carrier(p.sketch, pl) === only); }).map((p) => p.ref);
  const parts = [...new Set([...used, ...onFace])].filter((r) => { const p = scene.parts[r]; return p && p.origin === "drawn" && p.movable && (p.kind === "corner" || p.kind === "line" || p.kind === "circle") && !("derived" in p && p.derived) && !!p.plane; });
  if (!parts.length) return [];
  const byPlane = new Map<Ref, Ref[]>();
  for (const r of parts) { const pl = scene.parts[r]!.plane!; byPlane.set(pl, [...(byPlane.get(pl) ?? []), r]); }
  const base = nextId(scene, "p");
  const moves = [...byPlane.entries()].map(([plane, ps], k): Command => ({ type: "transformFigure", parts: ps, plane, newPlane: drawnRef(`${base}.k${k}`), turns, pivot, translate, ...(bigger !== 1 ? { scale: bigger } : {}), ...(only && (scene.parts[plane] as { body?: string }).body !== only ? { byFace: true as const } : {}) }));
  // a scale makes the numbers locked on the carried sketch (a length, a distance, a diameter, a radius) as many times bigger too, or they would hold the sketch at its old size
  const carried = new Set<Ref>(parts);
  const sized = bigger === 1 ? [] : scene.relations.filter((r) => r.value !== undefined && ["length", "distance", "diameter", "radius"].includes(r.kind) && r.parts.every((q) => carried.has(q) || (scene.parts[q]?.kind === "line" && carried.has((scene.parts[q] as { a: Ref }).a))));
  return [...moves, ...sized.map((r): Command => ({ type: "setRelationValue", id: r.id, value: r.value! * bigger, ...(r.locked !== undefined ? { locked: r.locked } : {}) }))];
}

/** Scaling a drawn figure by a factor about its middle: corners move to scaled places, a circle gets a scaled radius. What fixes a size (fixed corners, lengths, diameters) is let go, as for moving. */
function scaleShapeCommand(scene: Scene, op: Op, f: number): Command | null {
  const centre = op.pivot;
  if (!centre) return null;
  const commands: Command[] = [];
  const held = new Set<string>(op.parts);
  for (const ref of op.parts) {
    const p = scene.parts[ref];
    if (p?.kind === "corner") commands.push({ type: "movePart", ref, to: add(centre, scale(sub(p.at, centre), f)) });
    else if (p?.kind === "circle") { commands.push({ type: "setRadius", ref, radius: Math.round(p.radius * f * 1e6) / 1e6 }); held.add(p.center); }
  }
  if (!commands.length) return null;
  const sides = new Set(Object.values(scene.parts).filter((p) => p.kind === "line" && held.has(p.a) && held.has(p.b)).map((p) => p.ref));
  const sizes = ["fixed", "length", "distance", "diameter", "equalRadius", "angle"];
  const released = scene.relations.filter((r) => sizes.includes(r.kind) && r.parts.every((q) => held.has(q) || sides.has(q)));
  return { type: "batch", commands: [...released.map((r): Command => ({ type: "removeRelation", id: r.id })), ...commands] };
}

/** A move, turn or scale of a body that was made before and is open again (`in_2140`): it is live, one step for the whole, and takes the old one out the first time. */
export const motionOpen = (op: Op): boolean => !!op.stepOpen && !!op.wasCmd && op.target === "body" && (op.kind === "move" || op.kind === "rotate" || op.kind === "scale");
/** The old step is still there and the operation is to take it out before it makes its own. */
export const takesOld = (op: Op): boolean => (motionOpen(op) || (op.kind === "loft" && !!op.stepOpen && !!op.wasCmd)) && !op.made; // (a loft opened again with distances typed between its sketches is made whole again, not changed in place)
/** A command with the step of `kind` in it given the id of the step it replaces, so the steps after it still find it. */
/** A closed hollow names no face: the point of the body it was made at (the middle of its top) says which body of several it is. */
/**
 * What had divided each named face of a hollow when it was picked (`ocuts`, by name; `cutsSaid`). A step opened again keeps what it says of the faces it had, and one saved before, which says nothing, stays so.
 */
const hollowCuts = (scene: Scene, op: Op): { ocuts?: string; ooutline?: string; oside?: string } => {
  const step = op.stepOpen ? scene.steps.find((x) => x.id === op.stepOpen) : undefined;
  if (step && step.params.ocuts === undefined) return {};
  const had = new Map(String(step?.params.ocuts ?? "").split(";").flatMap((t) => { const at = t.lastIndexOf("="); return at > 0 ? [[t.slice(0, at), t.slice(at + 1)] as const] : []; }));
  const names = (op.openFaces ?? "").split(";").flatMap((t) => { const name = t.split(",")[7]; return name ? [name] : []; });
  const face = (name: string): Part | undefined => Object.values(scene.parts).find((p) => p.kind === "plane" && p.origin === "body" && p.stable === name);
  // (a face the step had, and has not been picked again, keeps what it said: a new pick of it, by another point, says what the face is now)
  const picks = (faces: unknown): Map<string, string> => new Map(String(faces ?? "").split(";").flatMap((t) => { const f = t.split(","); return f[7] ? [[f[7], f.slice(4, 7).join()] as const] : []; }));
  const then = picks(step?.params.faces), now = picks(op.openFaces);
  const same = (name: string): boolean => then.get(name) === now.get(name);
  const drawn = new Map(String(step?.params.ooutline ?? "").split(";").flatMap((t) => { const at = t.lastIndexOf("="); return at > 0 ? [[t.slice(0, at), t.slice(at + 1)] as const] : []; }));
  const outlines = names.flatMap((name) => { const text = had.has(name) && same(name) ? drawn.get(name) : outlineParam(face(name)).foutline; return text ? [`${name}=${text}`] : []; });
  // (and what bounded it, by which the picked piece is found when the cut is changed)
  const bounded = new Map(String(step?.params.oside ?? "").split(";").flatMap((t) => { const at = t.lastIndexOf("="); return at > 0 ? [[t.slice(0, at), t.slice(at + 1)] as const] : []; }));
  const sides = names.flatMap((name) => { const p = face(name), text = had.has(name) && same(name) ? bounded.get(name) : p?.kind === "plane" ? p.beside : undefined; return text ? [`${name}=${text}`] : []; });
  return { ocuts: names.map((name) => `${name}=${(same(name) ? had.get(name) : undefined) ?? cutsSaid(face(name))}`).join(";"), ...(outlines.length ? { ooutline: outlines.join(";") } : {}), ...(sides.length ? { oside: sides.join(";") } : {}) };
};
const hollowPoint = (op: Op, scene?: Scene): Record<string, number> => {
  if (!(op.hollowMode === "closed" && op.origin)) return {};
  // (the point is inside the body, the middle of its box, not the middle of its top, which stands on the box's own face, one slack from leaving it, `in_2816`; `origin` stays where the arrow is)
  const b = scene && op.parts[0] ? scene.parts[op.parts[0]] : undefined;
  const box = b?.kind === "body" ? b.bbox : undefined;
  return { px: op.origin[0], py: op.origin[1], pz: box ? (box.min[2] + box.max[2]) / 2 : op.origin[2] };
};
/** The name of the body a hollow is made on (`fbody`, `in_2816`), even when it is the only one (the whole body's part, `BODY_OBJECT`, has a name too): the kernel then hollows that body and no other, and says so when it is not found. */
const hollowBody = (scene: Scene, refs: readonly (Ref | undefined)[]): Record<string, string> => {
  const names = new Set(refs.map((r) => { const b = r ? scene.parts[objectOf(scene, r)] : undefined; return b?.kind === "body" ? b.id : undefined; }));
  const id = names.size === 1 ? [...names][0] : undefined;
  return id ? { fbody: id } : {};
};

export function withStepId(c: Command, kind: string, id: string): Command {
  if (c.type === "addStep") return c.step.type === kind ? { ...c, step: { ...c.step, id } } : c;
  if (c.type === "batch") { let done = false; return { ...c, commands: c.commands.map((x) => { if (done) return x; const y = withStepId(x, kind, id); if (y !== x) done = true; return y; }) }; }
  return c;
}

/** Operations that make one step and then change it as you drag or type again, until you click away: the value is the total since the operation began. */
export const isLive = (op: Op): boolean => !op.auto && (op.kind === "offsetplane" || motionOpen(op) || op.kind === "extrude" || op.kind === "pushpull" || op.kind === "edge" || op.kind === "offset" || op.kind === "hollow" || op.kind === "split" || op.kind === "revolve" || (op.kind === "scale" && !!op.axes)); // (a stretch along axes: the factors are totals, so a later pull takes the earlier one out and makes it again, not on top of it)

/**
 * Operations whose step is made when the tool is applied, not when the arrow is let go (`dec_work_limits_hold`): the heavy ones. Letting go of the arrow only sets the value; the picture of that value stays, and Enter, the check,
 * a press outside or another tool makes the step (`commitOp`); Esc gives it up. The fast ones (a face pushed or pulled, an extrude, a move) still make the step when the arrow is let go. The one table: move a kind between the groups here.
 */
export const isHeld = (op: Op): boolean => isLive(op) && (op.kind === "hollow" || op.kind === "edge" || op.kind === "revolve");

/**
 * The figures an extrude is made of when several faces are selected (`in_1306`): regions that touch along a side (the halves a line drawn across a circle makes of it) are one figure, their shared sides taken away, so they are cut or pushed together
 * as one prism and not one after the other (the second would have to meet the faces the first left, and the kernel refused it: "an invalid solid", the half that was never made). A group whose outline cannot be followed is left as it was.
 */
function mergedFigures(scene: Scene, faces: readonly Extract<Part, { kind: "face" }>[]): Figure[] {
  const figs = faces.map((f) => figureOf(scene, f));
  const get = lookup(scene);
  const group = faces.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i]!)));
  for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) if (!faces[i]!.disk && !faces[j]!.disk && figs[i]!.outer.some((r) => figs[j]!.outer.includes(r))) group[root(j)] = root(i);
  const out: Figure[] = [];
  const done = new Set<number>();
  for (let i = 0; i < faces.length; i++) {
    const g = root(i);
    if (done.has(g)) continue;
    done.add(g);
    const members = faces.map((_, k) => k).filter((k) => root(k) === g);
    if (members.length === 1) { out.push(figs[members[0]!]!); continue; }
    const count = new Map<Ref, number>();
    for (const k of members) for (const r of figs[k]!.outer) count.set(r, (count.get(r) ?? 0) + 1);
    const edges = [...count].filter(([, c]) => c === 1).map(([r]) => r);
    const ends = (r: Ref): [Ref, Ref] | null => { const e = scene.parts[r]; return e?.kind === "line" ? [e.a, e.b] : null; };
    const used = new Set<Ref>();
    const loops: { refs: Ref[]; corners: Ref[] }[] = [];
    let ok = edges.every((r) => !!ends(r));
    for (const start of edges) {
      if (!ok || used.has(start)) continue;
      const refs: Ref[] = [start], corners: Ref[] = [ends(start)![0]];
      used.add(start);
      let at = ends(start)![1];
      while (at !== corners[0]) {
        const next = edges.find((r) => !used.has(r) && ends(r)!.includes(at));
        if (!next) { ok = false; break; }
        used.add(next);
        const [a, b] = ends(next)!;
        corners.push(at);
        refs.push(next);
        at = a === at ? b : a;
      }
      if (ok) loops.push({ refs, corners });
    }
    if (!ok || !loops.length) { for (const k of members) out.push(figs[k]!); continue; }
    const area = (l: { refs: Ref[]; corners: Ref[] }): number => {
      const pts = loopPoints(get, l.refs, l.corners);
      let s: Vec3 = [0, 0, 0];
      for (let n = 0; n < pts.length; n++) s = add(s, cross(pts[n]!, pts[(n + 1) % pts.length]!));
      return Math.hypot(...s) / 2;
    };
    const sorted = loops.map((l) => ({ l, a: area(l) })).sort((x, y) => y.a - x.a);
    out.push({ outer: sorted[0]!.l.refs, holes: [...sorted.slice(1).map((x) => x.l.refs), ...members.flatMap((k) => figs[k]!.holes)] });
  }
  return out;
}

/** A face as the figure an extrude uses: its sides (or circle) and those of each figure drawn inside it. */
function figureOf(scene: Scene, face: Extract<Part, { kind: "face" }>): Figure {
  const refs = (f: Extract<Part, { kind: "face" }>): Ref[] => (f.disk ? [f.disk] : f.loop);
  return { outer: refs(face), holes: (face.holes ?? []).flatMap((h) => { const f = scene.parts[h]; return f?.kind === "face" ? [refs(f)] : []; }) };
}

/** The number of sections of a size that changes along the edge; the sizes of cuts that are no more are dropped (`in_2128`). */
export const setSections = (op: Op, n: number | undefined): Op => ({ ...op, ...(n === undefined ? { sections: undefined } : { sections: n }), stops: (op.stops ?? []).slice(0, Math.max(0, (n ?? 2) - 1)) });
export const setStop = (stops: string[] | undefined, i: number, text: string): string[] => { const next = [...(stops ?? [])]; while (next.length <= i) next.push(""); next[i] = text; return next; };

/** The body a push of a flat face takes whole (`in_2661`): the face is the whole end of a block (it reaches across the body's box) and the push is as deep as the body is thick along the normal or deeper, so nothing would be left; the body is erased, not turned inside out. Null when it does not apply. */
export function pushedThrough(scene: Scene, op: Op | null): Ref | null {
  if (!op || op.kind !== "pushpull" || op.faces && op.faces.length > 1 || op.face?.kind !== "flat" || !op.normal) return null;
  const v = valueOf(op);
  if (v === null || v >= 0) return null;
  const face = scene.parts[op.parts[0]!];
  if (face?.kind !== "plane" || face.origin !== "body" || !face.mesh || face.mesh.length < 9) return null;
  const ref = bodyOfPart(scene, face.ref);
  const body = ref ? scene.parts[ref] : null;
  if (!ref || body?.kind !== "body" || !body.bbox) return null;
  const n = normalize(op.normal);
  const axis = [0, 1, 2].find((i) => Math.abs(Math.abs(n[i]!) - 1) < 1e-6);
  if (axis === undefined) return null;
  const { min, max } = body.bbox, tol = 1e-4;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < face.mesh.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, face.mesh[i + k]!); hi[k] = Math.max(hi[k]!, face.mesh[i + k]!); }
  for (let k = 0; k < 3; k++) if (k !== axis && (lo[k]! > min[k]! + tol || hi[k]! < max[k]! - tol)) return null; // (the face does not reach across the body: a pocket or a boss, which cuts)
  const end = n[axis]! > 0 ? max[axis]! : min[axis]!;
  if (Math.abs(lo[axis]! - end) > tol) return null; // (not the end face of the box)
  return Math.abs(v) >= max[axis]! - min[axis]! - tol ? ref : null;
}
