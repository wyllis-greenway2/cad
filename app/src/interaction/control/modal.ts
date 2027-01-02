// Tools and operations that take typing: starting them, typed keys, finishing, cancelling; and the edits that do not depend on the pointer (delete, undo, relations).
import { isExplosionStep, whyExplosionHeld } from "../../operation/explosion.ts";
import { withoutSides } from "../../shared/pieceside.mjs";
import { isCutSketch } from "../../operation/sketchnames.ts";
import { cutterEnter, takeCutter, reopenCut, exitCut, splitPart } from "./cutter.ts";
import { fitAct, pullDone, typedDone, type FitChange } from "../fits.ts";
import { initialClick } from "../selection.ts";
import { t } from "../../shared/i18n.ts";
import { sketchesOfStep, sketchOfSelection, planeOfSketch, sketchShown, toolSketchIds } from "../../operation/ownership.ts";
import { settings } from "../../shared/settings.ts";
import { isHard, isFixed, hardCopies } from "../hard.ts";
import type { Command } from "../../operation/commands.ts";
import type { Intent } from "../../shared/input.ts";
import { bodyOfPart } from "../../operation/roundbody.ts";
import { takeBackLast, putBackLast, dropTakenBack, scene as sceneOf, selection as selectionOf, run, suppressTold, wallPullTold, standingOf, undoUser, redoUser, clearSelection, goToCursor } from "../session.ts";
import type { Session } from "../session.ts";
import { nearCommand, recentCommand, snapCommand, lockCommand, lockAllCommand, lockId, lockMate, LOCK_ALL, OFFER_ALL } from "../suggest.ts";
import { actionsFor, measureAction, refusal } from "../actions.ts";
import { alignCommand, alignBodiesCommand, alignPair, alignedAfter } from "../align.ts";
import { ALIGN_ROWS, rowName } from "../../operation/aligntable.ts";
import { CONSTRAINT_ENTRIES, resolveEntry } from "../constraintlist.ts";
import { asConstruction } from "../../operation/build.ts";
import { drawsConstruction, constructionCommand, CONSTRUCTION_WORDS } from "../construction.ts";
import { suppressCommand, SUPPRESS_WORDS } from "../suppress.ts";
import { linkCommand, LINK_WORDS, linkedWords, sharedCircleNote, sharedSideNote } from "../linkstate.ts";
import { lastMadeFigures, relinkFigure } from "../relinkline.ts";
import { moveCommand, moveSaid, REORDER_WORDS } from "../reorder.ts";
import type { ToolKind, Tool } from "../tools.ts";
import { arcRadiusShort, gearFields, armTool, armText, armModel, typeKey, lengthField, MIN_FIGURE, finish, lineNext, gearTyped, editGearTool, editPlanetaryTool, meshGearTool, gearProblem, gearFix, variantOf, canHelix, armCam, camTyped, camProblemOf, editCamTool , gearChanged, isGearLength } from "../tools.ts";
import type { GearVariant } from "../tools.ts";
import { keywayCommand, modelHeld, modelChanged, modelTyped, modelCommand, modelFix, modelBuilding, nextPartCommand, partIds, finishCommand } from "../modeltool.ts";
import type { ModelKind } from "../../operation/modelkinds.ts";
import { modelCutsBody } from "../../operation/modelkinds.ts";
import { keywayOf, meshTool, meshConvert, keyTool } from "../keywaymesh.ts";
/** why the model of a tool is not made (the words of its refusal), or null */
const modelWhy = (sc: ReturnType<typeof sceneOf>, t: Tool): string | null => { const c = modelCommand(sc, t); return c.ok ? null : c.error; };
import type { CamKind, CamLaw, CamLayout } from "../../operation/cams.ts";
import { doMotionPlay, doCamFollow, doLink, doBodyPlay, doMakeTurn, doGlue, doUnglue, doStopTurning } from "./motion.ts";
import { MATES_ID, ISOLATE_ID, EXPLODE_ID, SCREW_ID, REASSEMBLE_ID, ROOM_ID, isolatedNow, doIsolate, doExplode, doScrewIn, doReassemble, doMakingRoom } from "./assembly.ts";
import { gearOfPart, gearOfSelection } from "../../operation/gearscene.ts";
import { planetaryOfPart } from "../../operation/planetary.ts";
import type { OpKind } from "../operations.ts";
import { apply } from "../../operation/commands.ts";
import { farEndSlides, FAR_END_MOVES, opCommand, planeMadeBy, startOp, nothingLeft, ZERO_DISTANCE, asStepNumber, pushedThrough, WHOLE_BODY_CUT, typeOp, valueOf, lengthOp, MIN_ROUND_MM, limitedBy, autoOp, takesOld, motionOpen, drawnFigure, isLocked, lockStepOf, wallLockCommand, wallRelationLock, wallRelation, sectionsOf, setSections, setStop, LINKED_SIDE } from "../operations.ts";
import { pasteFigure, surfaceOf } from "../paste.ts";
import { faceSketchCommand } from "../offsetbody.ts";
import { placements, MOST } from "../../operation/repeat.ts";
import type { Part } from "../../operation/part.ts";
import { runOp } from "../runop.ts";
import { lookup, nextId, figuresOf, figureRefs, isSuppressed, isLinked } from "../../operation/scene.ts";
import { sketchIdOf } from "../../operation/ownership.ts";
import { evaluate } from "../../operation/parameters.ts";
import { valuesOf } from "../../operation/paramscene.ts";
import { learn, relationKind, type ParamKind } from "../../operation/paramtypes.ts";
import type { Relation, Scene } from "../../operation/scene.ts";
import { hintRelations, isPlace, polygonRelations } from "../hints.ts";
import { SNAP_OF, madeItself } from "../snapmap.ts";
import type { Ref } from "../../shared/ref.ts";
import { worldRef } from "../../shared/ref.ts";
import { cutFillOf, discOf } from "../../operation/roundbody.ts";
import { planeOf, objectOf } from "../objects.ts";
import { planeAcrossCurve, planeTouchingFace } from "../curveplane.ts";
import { sketchOfEdge } from "../../operation/edgesource.ts";
import { position, sideOf, viewAxes, nearTolMm, basis, homeCamera } from "../camera.ts";
import { seenIn } from "../picking.ts";
import { putMatesBack, setMateValue, remade, jointOfBody } from "../mate.ts";
import { startMatePick, doMateKeep } from "./matepick.ts";
import { mateDoubtWords } from "../matewords.ts";
import { mateStatus, canonBody, bodyPart } from "../../operation/mates.ts";
import { moveOffset } from "../gizmo.ts";
import { normalOfPlane, roundOf } from "../../operation/part.ts";
import type { Plane } from "../../operation/part.ts";
import { diskFaceRef } from "../../operation/loops.ts";
import { doBodyEye, doDeleteBody, doDeleteSketch, doHideBodies, doBodiesAction, selectedBodies } from "./bodies.ts";
import { faceEdit, linkedSideHeld, sharedSideOf } from "../faceedit.ts";
import { doParamRemove, doStepGo, stepChangedLater, doStepEnd, againstWay } from "./history.ts";
import { bodiesOfSelection } from "../objects.ts";
import { bodyLabel, constraintOwners, sketchLabel, stepOfBody, cutMates, cutHead, cutLabel, doubtOf, toolSketches } from "../panels.ts";
import { plainError, brokenError, canRepick, skippedNamed } from "../stepwords.ts";
import { keepCommand } from "../keep.ts";
import { startRepick } from "../repick.ts";
import type { AppState } from "./state.ts";
import { activeOp, movePivot, movePivotTo, gizmoOf, heldWhy } from "./handles.ts";
import { reopenRound, reopenExtrude, reopenRevolve, reopenMotion, reopenHollow, reopenLoft, reopenSweep, reopenMirror } from "../roundedit.ts";
import { withPose, orientApply, moverOp, putMover, hasOrb } from "./pose.ts";
import { SCALE_POINT_WORDS, SCALE_SIZE_FIELD, SCALE_ONE_SIZE_FIELD, scalesBody, aboutMiddle, sizeAxis, sizeTypedNow, withSizeTyped, withAxisSize } from "../scalepoint.ts";
import { doPlaneNew, sectionNow, sectionPastModel } from "./section.ts";
import type { Vec3 } from "../../math/vec.ts";
import { sub, add, scale, dot, normalize } from "../../math/vec.ts";
import { loftStartTyped } from "../loft.ts";
import { frameAngles, frameOfAngles, ORB_FIELD } from "../entry.ts";
import { typedNumber, typingText, appendTyped, roundedText } from "../../shared/numbers.ts";
import { typedLength, appendLength, withoutUnit, lengthIn, units, lengthWithUnit, lengthSetText, lengthSetWithUnit, unitName, lengthTypedText } from "../../shared/units.ts";
import { featureSaid, featOfStep, repeatWhat } from "../featurerepeat.ts";
import { pivotCommands, patternCommand, patternValues, liveRepeat, repeatApply, repeatCancel, repeatTyped, advanceHelp } from "../pattern.ts";
import type { Repeat } from "../pattern.ts";
import type { Op } from "../operations.ts";
import { GEAR_ADRIFT, BODY_OBJECT } from "../engine.ts";
import { setLineLength } from "../lengths.ts";
import { withSession, animateTo, planeView } from "./state.ts";
import { nearestStraight } from "../camera.ts";
import { turnToPlane, onSectionSketchPlane, sectionToSketchOn } from "./section.ts";
import { BOOLEAN_LABEL } from "../cut.ts";
import { doSimilar, doSameSurface, doSelectAll, doSelectBodies, doGroup, doUngroup, doCutBegin, openBoolean, advanceSubtract, startAlign, applyCut, reopenBoolean, startProject, projectChoice, whyNotGroup } from "./select.ts";
import { PROJECT_ID } from "../project.ts";
import { TEXT_ID, TEXT_EDIT_ID, TEXT_WORDS } from "../texttool.ts";
import type { TextState } from "../tools.ts";
import { groupsOf, membersOf } from "../../operation/groups.ts";
import { isTouch } from "../../shared/words.ts";
import { armedSolid, makeSolid, solidTyped } from "./solids.ts";
import type { SolidShape } from "../../operation/solidshapes.ts";

/** The sketch group (`in_229`): the tools that draw on a plane, and the operations that work in one. Every member follows the group's rules below, so a new tool is added here (the records name every kind, so the compiler asks which group it is in) and gets them all. */
const IS_SKETCH_TOOL: Record<ToolKind, true> = { rect: true, circle: true, polygon: true, line: true, arc: true, spline: true, cam: true, trim: true, construction: true, gear: true, cutter: true, model: true, text: true, solid: true };
const IS_SKETCH_OP: Record<OpKind, boolean> = { offset: true, extrude: false, pushpull: false, edge: false, move: false, rotate: false, scale: false, dimension: false, linear: false, circular: false, copy: false, hollow: false, split: false, revolve: false, loft: false, sweep: false, mirror: false, offsetplane: false };
const isSketchTool = (name: string): name is ToolKind => name in IS_SKETCH_TOOL;

/** A selected world plane (the floor, or the one a view key turned on) is not the choice when the right click was on a flat face of a body or on a drawn plane: that surface is (`in_2689`, `change-z-view-key-leaves-ground-plane-selected-sketch-lands-on-it`). */
const worldGivesWay = (selected: Plane, under: Plane | null): boolean => selected.origin === "world" && !!selected.infinite && !!under && under.origin !== "world";
/** The plane a sketch tool or operation starts on: exactly one plane selected (a face, a plane, or what a sketch line or the body's edge lies in), or none, or several: the plane of what the right click was on (`in_169`). */
function sketchPlane(s: AppState, over: Ref | null): { plane: Plane | null; onSketch: boolean } {
  const get = lookup(sceneOf(s.session));
  const sc = sceneOf(s.session);
  // an edge of the body that lies where a sketch part was: sketching goes on in that sketch's own plane, so what is drawn can be tied to it by constraints (`in_210`)
  const selected = [...new Map(selectionOf(s.session).flatMap((r) => { const e = sketchOfEdge(sc, r); const p = planeOf(get, e && !e.moved ? e.ref : r); /* (a body that was moved is not over its sketch: sketching begun on its edge is on the edge's own plane, `in_1961`) */ return p ? [[p.ref, p] as const] : []; })).values()];
  // (the world plane that is on, selected by itself, gives way to a flat face of a body or a drawn plane the right click was on: Z, X and Y select that world plane (`in_190`), and the sketch then went on the ground
  // under the body, not on the face, with nothing in the straight view to show it, `in_2689`, `change-z-view-key-leaves-ground-plane-selected-sketch-lands-on-it`; any other selected plane is still the one, `in_169`, `in_2201`)
  const under = over ? planeOf(get, over) : null;
  const plane = selected.length === 1 && !worldGivesWay(selected[0]!, under) ? selected[0]! : under;
  return { plane, onSketch: selected.length === 1 && selectionOf(s.session).some((r) => { const e = sketchOfEdge(sc, r); return !!e && !e.moved; }) };
}

/** The group's rule that applies to all of them: the view turns straight to the plane of what is selected, from the side you are on (`in_149`, `in_229`); not when it already looks straight at it. */
function facePlane(s: AppState, over: Ref | null, now: number): AppState {
  const { plane } = sketchPlane(s, over);
  return plane && sideOf(s.cam, normalOfPlane(plane)) === 0 ? animateTo(s, planeView(s.cam, plane, false), now) : s;
}

/** The round object the selection is, for a model that fills it (`dec_hub_spoke`): a drawn circle, a round face of a body or a circular edge of one: its centre, the direction of its axis and its radius */
function fillOf(s: AppState): { center: Vec3; normal: Vec3; radius: number } | null {
  const sc = sceneOf(s.session), sel = selectionOf(s.session);
  const own = sel.filter((r, i) => { const p = sc.parts[r]; return !(p?.kind === "line" && p.twin && sel.indexOf(p.twin) >= 0 && sel.indexOf(p.twin) < i); }); // (the two halves of a rim are one edge)
  if (own.length !== 1) return null;
  const get = (r: Ref) => sc.parts[r];
  const r = roundOf(get, own[0]!) ?? discOf(sc, own[0]!); // (or the flat round end of a block)
  if (!r) return null;
  const part = get(own[0]!);
  let normal = r.normal ?? null;
  if (!normal && part && part.plane) { const pl = get(part.plane); if (pl?.kind === "plane") normal = normalOfPlane(pl); }
  return normal ? { center: r.center, normal, radius: r.radius } : null;
}
/**
 * An Offset plane that is still open (its plane pulled off the face and not yet accepted) is accepted when something else is begun on it: a sketch tool chosen, the view turned square to it (`in_2199`). It was dropped,
 * and the sketch went back to the face it began on. The plane it made is selected and the view turned to it, as when it is accepted by Enter. A refusal leaves it open.
 */
function acceptOffsetPlane(s: AppState, now: number): AppState {
  if (s.op?.kind !== "offsetplane") return s;
  const c = commitOp(s);
  if (c.op) return c;
  const last = c.session.history.commands[c.session.history.cursor - 1];
  const made = planeMadeBy(sceneOf(c.session), last);
  if (!made) return c;
  return turnToPlane({ ...c, session: { ...c.session, click: { ...c.session.click, selection: [made.ref] }, message: null } }, made, false, now);
}
function beginTool(s0: AppState, kind: ToolKind, now: number, over: Ref | null = null, variant: GearVariant = "gear", cam?: CamKind, law?: CamLaw, layout?: CamLayout, model?: ModelKind): AppState {
  if (s0.tool?.kind === kind && s0.tool.model?.kind === model && (!s0.tool.plane || (s0.tool.plane === s0.sketchOn?.ref && !s0.tool.points.length && !s0.tool.made)) /* (a tool armed in an open sketch is on its plane from the start and has placed nothing yet: it is put away too, `in_2689`, after review) */ && variantOf(s0.tool.gear) === (kind === "gear" ? variant : "gear") && s0.tool.cam?.kind === cam && s0.tool.cam?.law === law && s0.tool.cam?.layout === layout) return { ...s0, tool: null }; // pressing it again puts it away
  // (a drawing tool begun with a cross section plane selected is NOT taken onto that plane, after review of `in_2704`: the plane is selected the moment it is made, so "Cross section, a drawing tool, a click on the
  // cut face" would have put the sketch of the cut face (`cap`, `in_681`) on a plane that moves every time the section plane is slid. The plane is sketched on by asking: its Sketch on this plane button, or the pencil)
  const s = acceptOffsetPlane(s0, now);
  const carried = !model && !cam && drawsConstruction(kind) && !!s0.tool?.construction; // (one drawing tool changed for another: the Construction switch stays as it was set, `dec_feature_construction_geometry`)
  const make = (): Tool => (model ? armModel(model) : cam ? armCam(cam, law, layout) : { ...armTool(kind, variant), ...(carried ? { construction: true as const } : {}) });
  if (model && modelCutsBody(model)) { // (cut spokes / a keyed hole into the round body that is selected: its outside, its bore and its thickness are kept, `dec_hub_spoke`; with none selected the box opens and waits for a click on one)
    const sc = sceneOf(s.session), sel = selectionOf(s.session), got = sel.length ? cutFillOf(sc, sel[0]!) : (model === "keyhole" ? "click the round body to key the hole of: a gear, a disc, a cylinder or a ring" : model === "keyfit" ? "click the round shaft to cut the keyway into" : "click the round body to cut spokes into: a gear, a disc, a cylinder or a ring");
    if (typeof got === "string") return { ...s, tool: { ...make(), plane: worldRef("XY") }, op: null, menu: null, session: { ...s.session, message: got } };
    return { ...s, tool: { ...make(), plane: worldRef("XY"), points: [got.center], cursor: got.center, sized: true, fill: { center: got.center, normal: got.normal, cut: got.cut } }, op: null, menu: null };
  }
  if (model === "keyshaft") { // (a round shaft that is selected is keyed where it stands: the keyway is cut into it, as the keyed fit does; with none selected a shaft is made, on a surface, `in_1283`)
    const sc = sceneOf(s.session), sel = selectionOf(s.session), got = sel.length ? cutFillOf(sc, sel[0]!) : "none";
    if (typeof got !== "string" && got.cut.bore === 0) return { ...s, tool: { ...armModel("keyfit"), plane: worldRef("XY"), points: [got.center], cursor: got.center, sized: true, fill: { center: got.center, normal: got.normal, cut: got.cut } }, op: null, menu: null };
  }
  const fill = model === "wheel" ? fillOf(s) : null;
  if (fill) return { ...s, tool: { ...make(), plane: worldRef("XY"), points: [fill.center], cursor: fill.center, sized: true, fill, model: { ...armModel("wheel").model!, typed: [lengthTypedText(Math.round(2 * fill.radius * 100) / 100), ...armModel("wheel").model!.typed.slice(1)], focus: true } }, op: null, menu: null }; // (a round object is selected: the wheel fills it, `dec_hub_spoke`)
  // a drawing tool begun with something of one sketch selected enters that sketch and goes on in it (`in_2021`, `in_2022`): the sketch is opened as its pencil opens it, and the tool is on its plane
  if (String(kind) === "cutter") return takeCutter(s); // (the Part cutter: the Line tool from face to face)
  const into = !model && !cam && kind !== "gear" && kind !== "solid" && !s.op && !s.repeat ? otherSketch(s) : null;
  if (into) { const opened = doSketchEdit({ ...s, tool: null }, into.id, now); if (opened.sketchOn?.edit) return { ...opened, tool: { ...make(), plane: opened.sketchOn.ref }, op: null, menu: null }; }
  // a sketch opened again stays open when a drawing tool is armed: the tool is on its plane, and what is drawn belongs to it (`in_2616`)
  // (and so does any open sketch while nothing is selected: the tool is on the sketch's plane, not on the surface the right click happened to be over, `in_2691`, question 4 a; `in_2689`, `sw-ring-sketch-closes-open-sketch`)
  if ((s.sketchOn?.edit || (s.sketchOn && !selectionOf(s.session).length)) && !model && !cam && kind !== "gear" && kind !== "solid") return { ...s, tool: { ...make(), plane: s.sketchOn.ref }, op: null, menu: null };
  const armed: AppState = { ...s, tool: make(), op: null, menu: null };
  const { plane, onSketch } = sketchPlane(s, over);
  if (plane && onSketch) return animateTo({ ...armed, tool: { ...make(), plane: plane.ref, reveal: true } }, planeView(s.cam, plane, false), now);
  return facePlane(armed, over, now);
}
/**
 * The Text tool armed once its question is answered (`dec_feature_text`): a new text waits for the click that says where it starts, on the plane of the open sketch or on the flat surface clicked; a text that is
 * there already (`text.editing`, `plane`: its own) waits for where it is to start now. What is said is what to click.
 */
export function armTextTool(s0: AppState, text: TextState, now: number, plane: Ref | null = null): AppState {
  if (plane) return { ...s0, tool: armText(text, plane), op: null, menu: null, awaiting: null, session: { ...s0.session, message: TEXT_WORDS.askMove } };
  const s = beginTool({ ...s0, tool: null, awaiting: null }, "text", now);
  if (!s.tool || s.tool.kind !== "text") return s;
  return { ...s, tool: { ...s.tool, text }, session: { ...s.session, message: s.tool.plane ? TEXT_WORDS.askSketch : TEXT_WORDS.ask } };
}
/** The operations that take several things clicked one after another, so that they begin on Enter or the pulsing button and not on the first thing that would do (`in_464`). */
const MANY = new Set<OpKind>(["loft", "sweep"]);
export const picksMany = (kind: OpKind): boolean => MANY.has(kind);

/** A flat face of the body selected for a revolve is first copied as a sketch on its own plane (the sketch stays, as a drawing of the face), and the revolve goes on from that figure (`dec_revolve_body_face`). */
function faceToFigure(s: AppState): AppState | { why: string } | null {
  const sc = sceneOf(s.session);
  const parts = selectionOf(s.session).map((r) => sc.parts[r]).filter((p): p is Part => !!p);
  const face = parts.length === 1 ? parts[0]! : null;
  if (!face || face.kind !== "plane" || face.origin !== "body") return null;
  const cmd = faceSketchCommand(sc, parts);
  if (!cmd) return { why: "this face cannot be turned: it must be flat, with straight or arc edges" };
  const next = run(s.session, cmd);
  if (next.message) return { why: next.message };
  const made = Object.values(sceneOf(next).parts).filter((p) => p.kind === "face" && p.origin === "drawn" && !(p.ref in sc.parts)).map((p) => p.ref);
  if (!made.length) return { why: "this face cannot be turned: its copy as a sketch is not a closed figure" };
  return { ...s, session: { ...next, click: { ...next.click, selection: made } } };
}
function beginOp(s0: AppState, kind: OpKind, now = 0, over: Ref | null = null): AppState {
  let s = s0;
  if (kind === "revolve") {
    const f = faceToFigure(s);
    if (f && "why" in f) return { ...s, session: { ...s.session, message: f.why }, menu: null };
    if (f) s = f;
  }
  let r = startOp(sceneOf(s.session), selectionOf(s.session), kind, viewAxes(s.cam), kind === "mirror" ? { row: s.stepSel } : null); // (a mirror may be of one feature: a face of it, or its row chosen in the History list, `dec_feature_feature_repeat`)
  if (!r.ok && kind === "extrude") { const pp = startOp(sceneOf(s.session), selectionOf(s.session), "pushpull", viewAxes(s.cam)); if (pp.ok) r = pp; } // (E on a flat face of a body pushes or pulls it, as in other CAD programs, `in_2661`)
  // what it needs is not selected: it waits for what is clicked next, and says what that is (`in_464`)
  if (!r.ok) return { ...s, picking: s.repeat ? null : { kind, why: r.why }, session: { ...s.session, message: s.repeat ? r.why : null }, menu: null }; // (what it needs, and Esc, are said once, by the bar, `in_3176` question 22)
  // (Move on one face of a body moves the whole body, `in_2691` question 16 a: said, with how the part is still reshaped by a move, until the owner has said where the reshaping by one face goes, `dec_direct_shape_editing`)
  const oneFace = ((sel0) => { const p = sel0.length === 1 ? sceneOf(s.session).parts[sel0[0]!] : undefined; return r.ok && r.op.kind === "move" && r.op.target === "body" && p?.kind === "plane" && p.origin === "body" && !p.section; })(selectionOf(s.session));
  const started: AppState = { ...s, picking: null, op: withPose(s, r.op), tool: null, menu: null, session: { ...s.session, message: r.op.kind === "revolve" ? `${r.op.revBeside ? "turning about a line beside the figure, out of its plane" : "turning about the longest straight line"}: click another line, a point or a face to move the orb there, or click the orb to turn it any way` : oneFace ? "Move with one face selected moves the whole body. To reshape the part by a move, select two or more faces, an edge or a corner first" : featureSaid(sceneOf(s.session), r.op) } };
  if (kind === "offsetplane" && r.op.normal) return viewOffsetPlane(started, r.op.normal, now);
  return IS_SKETCH_OP[kind] ? facePlane(started, over, now) : started;
}
/** An Offset plane begun (`in_2182`): looking straight at the plane hides the offset, so the view turns to a 3D perspective of it (from the side the eye is on, a little to the right and above); a view that is already slanted is left. */
function viewOffsetPlane(s: AppState, normal: Vec3, now: number): AppState {
  const n0 = normalize(normal), f = basis(s.cam), eye = f.forward;
  if (!s.cam.straight && Math.abs(dot(eye, n0)) < 0.9) return s;
  const n = dot(eye, n0) > 0 ? (scale(n0, -1) as Vec3) : n0; // (towards the eye)
  const d = normalize(add(add(scale(n, 0.75), scale(f.right, 0.5)), scale(f.up, 0.45)));
  const cam = { ...s.cam, azimuth: Math.atan2(d[1], d[0]), elevation: Math.asin(Math.max(-1, Math.min(1, d[2]))), straight: false };
  return animateTo(s, cam, now);
}
export function doBegin(s: AppState, name: Extract<Intent, { type: "begin" }>["name"], now = 0): AppState {
  if (name === "offsetplane" && s.sketchOn) return beginOp({ ...s, tool: null, session: { ...s.session, click: { ...s.session.click, selection: [s.sketchOn.ref] } } }, "offsetplane", now); // (from the sketch bar: the plane being sketched on is the one it is offset from, `in_2143`)
  return isSketchTool(name) ? beginTool(s, name, now) : beginOp(s, name, now);
}

/** The polygon's box says fewer edges than a polygon has (`dec_polygon_tool`: 3 is drawn). */
const tooFewEdges = (t: Tool): boolean => t.kind === "polygon" && t.typed[1] !== "" && Number(t.typed[1]) < 3;
/** Put a finished figure into the scene and hand back to normal selection with the figure selected. */
/** The tool stays on after a figure is made, ready on the same plane for the next, until a right click or the cancel icon at the top puts it away (`in_193`). **On a finger it is put away as the figure is made** (the tap that applies, the check, a typed Enter), except a line, whose chain goes on (`in_3013`). */
const stays = (t: AppState["tool"]): AppState["tool"] => (t && t.kind !== "gear" && t.kind !== "cam" && !(isTouch() && t.kind !== "line") ? { ...armTool(t.kind, variantOf(t.gear)), ...(t.kind === "polygon" ? { typed: ["", tooFewEdges(t) ? "3" : t.typed[1]] as [string, string], ...(t.typed[1] !== "" ? { fresh: true as const } : {}) } : {}), plane: t.plane, made: (t.made ?? 0) + 1, ...(t.reveal ? { reveal: true as const } : {}), ...(t.construction ? { construction: true as const } : {}) } : null);

/** A model is made a part at a time (`dec_gear_models`): the first part now, and each next one when the kernel has answered for the one before (the page draws between, so the parts are seen going in) */
function startBuilding(s: AppState): AppState {
  const t = s.tool!, m = t.model!;
  // Update: the model that was made is taken back (nothing came after it) and made again from the numbers in the box; else this is a Create (`in_1259`)
  const redo = !!m.made && m.made.to !== undefined && s.session.history.cursor === m.made.to && s.session.history.commands.length === m.made.to;
  const sess = redo ? goToCursor(s.session, m.made!.from) : s.session;
  const g = modelBuilding(sceneOf(sess), t);
  if (!g.ok) return { ...s, session: { ...s.session, message: g.error } };
  const tool: Tool = { ...t, model: { ...m, made: { from: redo ? m.made!.from : sess.history.cursor, held: modelHeld(t) } } }; // (the box stays open on the model that is made)
  return makeNextPart({ ...s, session: sess, tool, resume: null, spread: null, building: g.value });
}
/** the model's box learns where its model ends in the history, once the last part is made (or the making stopped) */
const madeTo = (t: AppState["tool"], session: AppState["session"]): AppState["tool"] => (t?.model?.made ? { ...t, model: { ...t.model, made: { ...t.model.made, to: session.history.cursor } } } : t);
function makeNextPart(s: AppState): AppState {
  const b = s.building;
  if (!b) return s;
  const c = nextPartCommand(sceneOf(s.session), b);
  if (!c.ok) return { ...s, building: null, tool: madeTo(s.tool, s.session), session: { ...s.session, message: c.error } };
  const kwCmd = b.build.parts.length === 1 ? keywayCommand(sceneOf(s.session), { ...b, ids: { [b.build.parts[0]!.label]: partIds(c.value) } }) : []; // (the keyed hole or shaft is remembered in the command that makes it)
  const next = run(s.session, kwCmd.length ? { type: "batch", commands: [c.value, ...kwCmd] } : c.value);
  // a message with the part made is a note (a through cut made at its own depth, `dec_feature_through_cut`), not a refusal: only a part that was not made stops the model
  const made = next.history.commands.length > s.session.history.commands.length;
  if (next.message && !made) return { ...s, building: null, tool: madeTo(s.tool, next), session: next };
  const last = b.next + 1 >= b.build.parts.length;
  const grown: typeof b = { ...b, next: b.next + 1, ids: { ...b.ids, [b.build.parts[b.next]!.label]: partIds(c.value) } };
  const fin = last ? finishCommand(sceneOf(next), grown) : null; // (the whole model is made: how it moves is kept, and the parts that are fixed to one another are glued, so that Play can move it)
  const kept = fin ? run(next, fin) : next;
  const after = kept.message ? next : kept;
  return { ...s, session: { ...after, click: { ...next.click, selection: [] } }, building: last ? null : grown, tool: last ? madeTo(s.tool, after) : s.tool };
}
/** The kernel has answered: the next part of the model being made */
export function doBuildNext(s: AppState): AppState {
  return !s.building || s.session.outcome.kernel?.stale ? s : makeNextPart(s);
}

/** The tool a gear, a cam or a planetary set that has just been made or updated goes on as: the box open on it, with its numbers as they now are (`in_1259`); null when the record is not found */
function stayOpen(t: NonNullable<AppState["tool"]>, before: ReturnType<typeof sceneOf>, after: ReturnType<typeof sceneOf>): AppState["tool"] {
  if (t.kind === "gear" && t.gear?.planetary) { const id = t.gear.editing ?? nextId(before, "q"), set = after.planetaries?.find((p) => p.id === id); return set ? editPlanetaryTool(set) : null; }
  const id = t.gear?.editing ?? t.cam?.editing ?? nextId(before, "g"), rec = after.gears?.find((g) => g.id === id);
  return rec ? (rec.spec.cam ? editCamTool(rec) : editGearTool(rec)) : null;
}
/** The sizes that were typed for a figure just made, as locked dimensions of it (`dec_dimensions_measure_then_lock` 5: "Enter makes the figure with the typed numbers as locked dimensions"; the padlock said so and no constraint was made, `sketch-typed-lock-is-not-a-constraint`, `in_2584`). */
function typedLocks(before: ReturnType<typeof sceneOf>, after: ReturnType<typeof sceneOf>, t: NonNullable<AppState["tool"]>): Relation[] {
  if (t.kind !== "rect" && t.kind !== "circle" && t.kind !== "line" && t.kind !== "arc") return [];
  const want = t.typed.map((x) => (x === "" ? null : typedLength(x)));
  if (!want.some((w) => !!w)) return []; // (a minus is the same size drawn: its positive size is kept, `in_3175`)
  const fresh = Object.values(after.parts).filter((p) => !(p.ref in before.parts) && p.origin === "drawn");
  const lengthOf = (l: { a: Ref; b: Ref }): number => { const a = after.parts[l.a], b = after.parts[l.b]; return a?.kind === "corner" && b?.kind === "corner" ? Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]) : -1; };
  const lines = fresh.filter((p): p is Extract<typeof p, { kind: "line" }> => p.kind === "line" && !p.derived && !p.center && !p.mid);
  const out: Relation[] = [];
  const used = new Set<Ref>();
  const lock = (kind: string, ref: Ref, value: number) => out.push({ id: nextId(after, "r") + (out.length ? `_${out.length}` : ""), kind, parts: [ref], value, locked: true });
  if (t.kind === "circle") {
    const c = fresh.find((p): p is Extract<typeof p, { kind: "circle" }> => p.kind === "circle" && !p.derived);
    if (c && want[0]) lock("diameter", c.ref, Math.abs(want[0]));
  } else if (t.kind === "arc") { // (a typed radius is kept, `in_3176`, `in_3182`)
    const arc = fresh.find((p): p is Extract<typeof p, { kind: "line" }> => p.kind === "line" && !!p.center);
    const c = arc ? after.parts[arc.center!] : undefined, a = arc ? after.parts[arc.a] : undefined;
    if (arc && c?.kind === "corner" && a?.kind === "corner") lock("radius", arc.ref, Math.round(Math.hypot(a.at[0] - c.at[0], a.at[1] - c.at[1], a.at[2] - c.at[2]) * 1e6) / 1e6);
  } else {
    for (const w of want.slice(0, t.kind === "rect" ? 2 : 1)) {
      if (!w) continue;
      const l = lines.find((q) => !used.has(q.ref) && Math.abs(lengthOf(q) - Math.abs(w)) < 1e-6);
      if (l) { used.add(l.ref); lock("length", l.ref, Math.abs(w)); }
    }
  }
  return out;
}
/** Gear numbers that cannot be below a limit (`inspect-silent-invalid-numbers`, `in_2670`): a number typed under it is put at the limit, the field flashes red and the message says the limit. `live`: while typing only a minus sign gives it away (0 and 0.5 are on the way to numbers). */
const GEAR_MIN: Record<string, number> = { module: 0.1 };
function capGearNumber(s: AppState, t: NonNullable<AppState["tool"]>, field: number, text: string, live: boolean): AppState | null {
  const g = t.gear;
  if (!g) return null;
  const key = gearFields(g)[field]?.key;
  const min = key ? GEAR_MIN[key] : undefined;
  const length = !!key && isGearLength(g, key); // (the limit is millimetres: a length is read in the units setting before it is compared, or every inch module under 0.1 in was taken for too small)
  const n = length ? typedLength(text) : typedNumber(text);
  if (min === undefined || n === null || n >= min || (live && n >= 0 && !text.trim().startsWith("-"))) return null;
  const fixed = gearTyped(t, field, length ? lengthTypedText(min) : String(min));
  return { ...s, tool: { ...fixed, gear: { ...fixed.gear!, bad: { field, at: performance.now() } } }, session: { ...s.session, message: `Limit of ${length && units.system === "in" ? lengthSetWithUnit(min) : min} before invalid geometry (${gearFields(g)[field]!.label})` } };
}
/** What is said of a box whose text is not a number when Enter is pressed (`in_2578`): a sum not finished, or a unit not finished or not one that is read. */
const notYet = (text: string): string => {
  if (!/[A-Za-z\x22]/.test(text)) return `"${text}" is not a number yet: finish the sum or take the last sign away`;
  const said = !/\d/.test(text) ? { why: `Type a number before the unit ${text.trim()}` } : { why: `${text} is not a length yet: a unit after the number is mm, cm, m, in or ", and only a length takes one` }; // words:ok says which units are read, the message as it was with the inch mark added
  return said.why;
};
/**
 * `clicked`: the figure was finished by a click, which settles the snaps of its own second point itself (`clickWithTool`); else by a typed number, Enter or a button, and what its snaps are paired with is settled here.
 * `guides`: the constraints of the level and upright guides the click put the figure's points on (`in_2706`, `clickedOntoGuides`), made WITH the figure, in the figure's own command, so they are no step of their
 * own and one undo takes both back (`dec_auto_constraint_toggles`). The caller finds them after everything else of the click is made, and makes the click over with them.
 */
const ARC_SHORT = "nothing is made: the radius must be {0} or more";
export function commitFigure(s: AppState, fin: ReturnType<typeof finish>, clicked = false, guides: readonly Command[] = []): AppState {
  if (!fin) {
    if (s.tool?.kind === "gear") for (const [fi, txt] of (s.tool.gear?.typed ?? []).entries()) { if (!txt) continue; const c = capGearNumber(s, s.tool, fi, txt, false); if (c) return c; } // (a typed 0 is capped too when Enter is pressed)
    const fix = s.tool?.kind === "gear" ? gearFix(sceneOf(s.session), s.tool) : null; // (the number that spoils it is taken back to the nearest that makes a gear, and flashes, `in_690`)
    if (fix) return { ...s, tool: { ...fix.tool, gear: { ...fix.tool.gear!, bad: { field: fix.field, at: performance.now() } } }, session: { ...s.session, message: fix.message } };
    const why = s.tool?.kind === "gear" ? gearProblem(sceneOf(s.session), s.tool) : s.tool?.kind === "cam" ? camProblemOf(s.tool) : s.tool?.kind === "model" ? modelWhy(sceneOf(s.session), s.tool) : null; // (a gear, a rack or a partner that is not made says why, `in_580`)
    if (s.tool?.kind === "model") { const fx = modelFix(sceneOf(s.session), s.tool); if (fx) return { ...s, tool: { ...fx.tool, model: { ...fx.tool.model!, bad: { field: fx.field, at: performance.now() } } }, session: { ...s.session, message: fx.message } }; } // (the number that spoils the model is taken back to one that works, and flashes, `in_1240`)
    // (a size typed above 0 and under the least a figure can be: said as that, not as "a size is above 0", which 0.001 is, `in_2689`, `precise-min-size-and-hidden-reason`)
    const tl = s.tool, tiny = !!tl && (tl.kind === "rect" || tl.kind === "circle") && tl.typed.slice(0, tl.kind === "rect" ? 2 : 1).some((x) => { const v = x === "" ? null : typedLength(x); return v !== null && v > 0 && v < (tl.kind === "circle" ? 2 : 1) * MIN_FIGURE; });
    const short = tl?.kind === "arc" ? arcRadiusShort(tl) : null;
    if (short !== null) return { ...s, session: { ...s.session, message: ARC_SHORT.replace("{0}", `${lengthSetText(short)} ${unitName("mm")}`) } };
    if (!why && tiny) return { ...s, session: { ...s.session, message: `nothing is made: under ${lengthSetText((tl!.kind === "circle" ? 2 : 1) * MIN_FIGURE)} ${unitName("mm")}, the least a ${tl!.kind === "circle" ? "circle's diameter" : "rectangle's side"} can be. Type a larger size` } };
    return why ? { ...s, session: { ...s.session, message: why } } : s.tool && ["rect", "circle", "line", "polygon"].includes(s.tool.kind) ? { ...s, session: { ...s.session, message: "nothing is made: the size must be above 0. Type one or click the second point" } } : s; // (said, not silent, `sketch-invalid-number-silent`)
  }
  if (s.tool?.kind === "model") return startBuilding(s);
  const construction = !!s.tool?.construction && drawsConstruction(s.tool.kind); // (the tool's Construction switch is on: the figure is made of construction lines, `dec_feature_construction_geometry`)
  if (!construction) fin = relinkFigure(s.session, fin); // (a construction line is never a lost line drawn again)
  const drawn = construction ? asConstruction(fin.command) : fin.command;
  const figure: Command = guides.length ? { type: "batch", commands: [...(drawn.type === "batch" ? drawn.commands : [drawn]), ...guides] } : drawn;
  let next = run(s.session, figure);
  if (next.message) return { ...s, session: next };
  if (s.tool && !s.tool.cam && !s.tool.gear) { // (the numbers typed stay: a drag of the figure afterwards keeps them)
    const kept: Command[] = [];
    for (const r of typedLocks(sceneOf(s.session), sceneOf(next), s.tool)) { const cmd: Command = { type: "addRelation", relation: { ...r, id: nextId(sceneOf(next), "r") } }; const locked = run(next, cmd); if (!locked.message) { next = locked; kept.push(cmd); } }
    // (made again as the figure's own command, so that one Undo takes the figure and its sizes back together)
    if (kept.length) { const one = run(s.session, { type: "batch", commands: [...(figure.type === "batch" ? figure.commands : [figure]), ...kept] }); if (!one.message) next = one; }
  }
  const sel0 = fin.select.filter((r) => r in sceneOf(next).parts);
  // (a rectangle or a circle of construction lines is no closed figure, so the face the tool would select is not there: its lines are selected, so that what was just drawn is seen as selected, as any figure is)
  const sel = construction && !sel0.length ? Object.values(sceneOf(next).parts).filter((p) => !(p.ref in sceneOf(s.session).parts) && p.origin === "drawn" && (p.kind === "line" || p.kind === "circle") && !p.derived).map((p) => p.ref) : sel0;
  if ((s.tool?.kind === "gear" && !s.tool.cam) || s.tool?.kind === "cam") return { ...s, session: { ...next, click: { ...next.click, selection: sel } }, tool: stayOpen(s.tool, sceneOf(s.session), sceneOf(next)), resume: null, spread: null }; // (a gear that is made keeps its box open, as the Edit tool of that gear: Update changes it, Done lets go, `in_1259`)
  // a circle drawn about another circle's centre is concentric with it
  const circle = fin.select[0]?.startsWith("d/disk@") ? (`d/${fin.select[0].slice(7)}` as Ref) : null;
  const auto = settings.sketch.autoConstraints; // (which kinds the person has set to be made by themselves, `dec_auto_constraint_toggles`: none unless switched on in Settings)
  if (auto.concentric && s.tool?.kind === "circle" && s.tool.concentric && circle && circle in sceneOf(next).parts) {
    const rel = run(next, { type: "addRelation", relation: { id: nextId(sceneOf(next), "r"), kind: "concentric", parts: [circle, s.tool.concentric] } });
    if (!rel.message) next = rel;
  }
  // (the snaps the figure took are offered when it is finished by a typed number too, `in_2691` questions 1 and 2, `dec_hints_place_only`: a click records its own, `clickWithTool`; here they were lost, `f360-concentric-hole-left-behind`)
  // A kind whose switch is on is made at once, as its bubble would make it, in place of the offer (`dec_auto_constraint_toggles`, `in_2693`, `in_2694`); one that is refused stays the offer it was. After a click only the
  // concentric above is made here: the click makes the rest from the hints it was given.
  const snapped: { kind: string; parts: Ref[] }[] = [];
  for (const sn of s.tool ? typedSnaps(sceneOf(next), sceneOf(s.session), s.tool, fin.select[0], circle) : []) {
    if (!madeItself(auto, sn)) { snapped.push(sn); continue; }
    if (clicked) continue;
    const cmd = snapCommand(sceneOf(next), sn); // (null: it is made already, the concentric above)
    const made = cmd ? run(next, cmd) : null;
    if (made && !made.message) next = made; else if (made) snapped.push(sn);
  }
  return { ...s, ...(snapped.length ? { snapped } : {}), session: { ...next, ...(s.tool && tooFewEdges(s.tool) ? { message: "a polygon has at least 3 edges: 3 is used" } : {}), click: { ...next.click, selection: sel } }, tool: stays(s.tool), resume: null, spread: null }; // (only a line goes on: a circle, rectangle or curve finished must not start another when its vertex is clicked to select it, `in_162`)
}
/**
 * A figure started exactly on the origin (`in_2691`, question 2 b: one offer, "Fix to origin", never made by itself): the snap that pairs its first point with the origin. `before`: the scene before the figure was made:
 * the corner is the figure's own (one the figure added, or an older one a line it added ends at), never the first corner found at the origin, which was that of an older sketch (hidden, used by a step) and left the
 * new figure free.
 */
export function originSnap(scene: Scene, before: Scene, first: Vec3 | undefined): { kind: string; parts: Ref[] }[] {
  const o = worldRef("O"), at = scene.parts[o];
  if (!first || at?.kind !== "corner" || Math.hypot(first[0] - at.at[0], first[1] - at.at[1], first[2] - at.at[2]) > 1e-6) return [];
  const there = Object.values(scene.parts).filter((q) => q.kind === "corner" && q.origin === "drawn" && !q.derived && q.movable && Math.hypot(q.at[0] - first[0], q.at[1] - first[1], q.at[2] - first[2]) < 1e-6);
  const made = Object.values(scene.parts).filter((q) => !(q.ref in before.parts));
  const corner = there.find((q) => !(q.ref in before.parts)) ?? there.find((q) => made.some((m) => (m.kind === "line" && (m.a === q.ref || m.b === q.ref)) || (m.kind === "circle" && m.center === q.ref)));
  return corner ? [{ kind: "coincident", parts: [corner.ref, o] }] : [];
}
/**
 * What a figure finished by a typed size was snapped to, as a click records it (`pointer.ts`): where its first point was put (on a line, on a circle, at a middle, on the origin), the circle its centre was taken to, and for
 * a line whose length was typed the way it ran (level, upright, parallel, square: a typed length keeps the direction; a typed angle does not).
 */
function typedSnaps(scene: Scene, before: Scene, t: Tool, made: Ref | undefined, circle: Ref | null): { kind: string; parts: Ref[] }[] {
  if (t.kind === "polygon") { const pl = t.plane ? scene.parts[t.plane] : undefined; return pl?.kind === "plane" ? [...polygonRelations(before, scene, pl, t.hints ?? []).map((r) => ({ kind: SNAP_OF[r.kind], parts: r.parts })), ...originSnap(scene, before, t.points[0])] : []; } // (its snapped edge, when Enter finishes it, `in_3536`)
  if (t.kind !== "rect" && t.kind !== "circle" && t.kind !== "line") return [];
  const out: { kind: string; parts: Ref[] }[] = [];
  const first = t.points[0], placed = (t.ends?.[0] ?? []).filter(isPlace);
  if (t.kind === "line") {
    const way = t.typed[1] === "" ? (t.hints ?? []).filter((h) => h.kind === "horizontal" || h.kind === "vertical" || ((h.kind === "parallel" || h.kind === "perpendicular") && !!h.ref)) : [];
    if (made && scene.parts[made]?.kind === "line") out.push(...hintRelations(scene, made, [placed, []], way).map((r) => ({ kind: SNAP_OF[r.kind], parts: r.parts })));
  } else {
    const corner = first ? Object.values(scene.parts).find((q) => q.kind === "corner" && q.origin === "drawn" && Math.hypot(q.at[0] - first[0], q.at[1] - first[1], q.at[2] - first[2]) < 1e-6) : undefined;
    for (const h of placed) if (corner && h.ref) out.push({ kind: SNAP_OF[h.kind], parts: [corner.ref, h.ref] });
    if (t.kind === "circle" && t.concentric && circle && circle in scene.parts && t.concentric in scene.parts) out.push({ kind: SNAP_OF.concentric, parts: [circle, t.concentric] });
  }
  return [...out, ...originSnap(scene, before, first)];
}
/** A move of a body with a number typed for one of X, Y, Z and others kept by Tab: the typed number goes into the vector (`bodies-09`). */
function foldMove(op: NonNullable<AppState["op"]>): NonNullable<AppState["op"]> {
  if (op.kind !== "move" || op.target !== "body" || !op.free || op.typed === "") return op;
  const v = valueOf(op);
  if (v === null) return op;
  const free = [...op.free] as [number, number, number];
  free[op.axis] = v;
  return { ...op, free, typed: "", value: null, typedBase: undefined };
}
/** The state after a push that took the whole body away: the tool is put away and the bar says so (`in_3059`). */
export const wholeCut = (s: AppState, session: Session): AppState => ({ ...s, spread: null, hoverPoint: null, op: null, session: { ...session, click: { ...session.click, selection: [] }, message: WHOLE_BODY_CUT } });
/** Whether a circle makes material in some step (a post, a disc): a circle that only cuts is a hole or a slot, and every body it goes through changing with it is what was asked. */
const addsWith = (scene: Scene, circle: string): boolean => scene.steps.some((st) => st.type !== "pattern" && st.params.mode !== "cut" && figureRefs(st).includes(circle as never));

export function commitOp(s0: AppState): AppState {
  if (!s0.op) return s0;
  const s = s0.op.free && s0.op.typed !== "" ? { ...s0, op: foldMove(s0.op) } : s0; // (a number typed after Tab: folded into the move's vector)
  if (!s.op) return s;
  // (pushed all the way through a block: the whole body goes, typed or dragged, `in_2661`)
  const before = s.op.made && !s.op.stepNumber ? takeBackLast(s.session) : s.session; // (a number typed after a drag is judged against the body as it was before the drag, as one typed without a drag is, `in_3057`, `solid-6`: after a drag it was refused, "there is 20 mm of the body behind this face")
  const through = !s.op.stepNumber ? pushedThrough(sceneOf(before), s.op) : null; // (typed or dragged: the same, `in_3059`; a step's own number goes by what the kernel makes of it, below)
  if (through) {
    const del = actionsFor(sceneOf(before), [through]).find((x) => x.id === "delete");
    if (del?.enabled) { const session = run({ ...before, click: { ...before.click, selection: [through] } }, del.run()); return { ...s, spread: null, hoverPoint: null, op: null, session: { ...session, click: { ...session.click, selection: [] }, message: WHOLE_BODY_CUT } }; }
  }
  const nothing = nothingLeft(s.op);
  if (nothing) return { ...s, session: { ...s.session, message: nothing } }; // (the operation stays open with the reason)
  const heldBy = heldWhy(s, s.op); // (a number typed for a move or a turn that would undo an alignment held while the body stays selected: not made, and it says which, `dec_body_alignment` section 4 rule 1)
  if (heldBy) return { ...s, session: { ...s.session, message: heldBy } };
  const old = takesOld(s.op); // (a move, turn or scale opened again: its old step is taken out and made again, `in_2140`)
  const sess = s.op.made || old ? takeBackLast(s.session, old) : s.session; // a step made by dragging is replaced by the typed number
  const made = runOp(sess, s.op);
  const bodiesIn = (x: Session): number => Object.values(sceneOf(x).parts).filter((p) => p.kind === "body").length;
  // (the step itself left no body and nothing failed: it stays as a step, Undo takes it back; said all the same)
  const goneWhole = made?.gone || (made && s.op.kind === "pushpull" && bodiesIn(sess) > 0 && bodiesIn(made.session) === 0 && !Object.keys(made.session.outcome.errors).length) ? made!.session : null; // (a push the kernel says takes the whole body away, of a rounded or a turned body: the body is deleted as a plain one is, `in_3059`)
  if (goneWhole) return wholeCut(s, goneWhole);
  if (!made && s.op.kind === "offset") return { ...s, session: { ...sess, message: "that offset leaves nothing: it passes the middle. Type a smaller number" } }; // (the figure was not made, and it is said why, `in_2584`)
  if (!made && !old && s.op.typed !== "") { // (a number that makes nothing is said, not dropped, `solids-invalid-numbers-ignored-silently`)
    const k = s.op.kind;
    const why = k === "scale" ? "a scale is above 0 (1 keeps the size, 2 makes it twice as big)" : k === "revolve" ? "an angle of 0 turns nothing: type an angle" : k === "pushpull" && s.op.stepNumber && valueOf(s.op) === 0 ? `the step is ${lengthWithUnit(s.op.dim?.base ?? 0)} already: type another number` /* (a step opened by its pencil: the number is the step's own, `in_3017`) */ : k === "pushpull" && s.op.dim && !s.op.curved && !s.op.rounded && valueOf(s.op) === 0 ? `it is already ${lengthWithUnit(s.op.dim.base)} thick here (the number is the size behind the face, not how far it moves): type another size, or a negative number to cut that far in` /* (the size typed is the size it has: it spoke of "a distance of 0" although a size was typed, `in_2689`, `change-typed-number-on-a-face-is-not-the-feature-size`) */ : k === "extrude" || k === "pushpull" ? ZERO_DISTANCE
      : (k === "edge" || k === "hollow") && Math.abs(valueOf(s.op) ?? 0) > 0 && Math.abs(valueOf(s.op) ?? 0) < MIN_ROUND_MM ? `that is under ${lengthSetText(MIN_ROUND_MM)} ${unitName("mm")}, the least a ${k === "hollow" ? "wall" : "fillet or a chamfer"} can be: type a larger size` /* (the floor is named: it said only "that number makes nothing here", `in_2689`, `precise-min-size-and-hidden-reason`) */
      : "that number makes nothing here";
    return { ...s, session: { ...s.session, message: `nothing is made: ${why}` } };
  }
  if (!made) return old ? { ...s, session: { ...s.session, message: "nothing to change" }, op: null } : s;
  const made0 = made.session;
  if (made0.message && made0.history === sess.history) return old ? { ...s, session: { ...s.session, message: made0.message } } : { ...s, session: made0, ...(s.op.kind === "dimension" && made0.conflict ? { op: { ...s.op, refused: s.op.typed } } : {}) }; // (a refused dimension goes with its flash, `refusedNow`)
  // a fillet or chamfer typed above the most its edges can take is made at that limit (`in_2015`), and it is said (`dec_history_inspect_2026_12_12` item 4: limits are said; `in_2689`,
  // `change-typed-number-on-edge-silently-becomes-another-size`: -10 typed on a rim made "Chamfer 1.413 mm" with nothing said). A message of the step's own stays.
  const lim = made0.message ? null : limitedBy(s.op);
  // the same where the arrow was dragged to the most (nothing typed). Either way the limit stops a hair short of the whole face, and that is said: it was left there with no word
  const atMost = !made0.message && !lim && s.op.kind === "edge" && s.op.typed === "" && s.op.round?.limit !== undefined && Math.abs(valueOf(s.op) ?? 0) >= s.op.round.limit - 1e-9 ? s.op.round.limit : null;
  const shared = lim || atMost !== null || made0.message ? null : sharedCircleNote(sceneOf(made0), s.op.edit); // (a wall of a circle that other linked bodies are made from: said, nothing asked, `in_2913`)
  const sharedSide = shared || s.op.kind !== "pushpull" ? null : sharedSideOf(sceneOf(sess), s.op.edit, s.op.stable); // (a side of a linked body whose sketch line other linked bodies share: said with Unlink beside it, `in_3035`)
  const slides = shared || sharedSide || s.op.kind !== "pushpull" ? null : farEndSlides(sceneOf(sess), s.op.edit); // (a body turned about its middle whose end pull edits the step's depth: the other end moves, said, `in_3049`)
  const next0 = shared ? { ...made0, message: shared } : slides === "copied" ? { ...made0, message: FAR_END_MOVES } : lim ? { ...made0, message: `Limit ${lengthSetText(lim.limit)} ${unitName("mm")}: the ${(valueOf(s.op) ?? 0) < 0 ? "chamfer" : "fillet"} of ${lengthSetText(lim.asked)} ${unitName("mm")} is cut down; a sliver is left` } : atMost !== null ? { ...made0, message: `Limit ${lengthSetText(atMost)} ${unitName("mm")}: the largest ${(valueOf(s.op) ?? 0) < 0 ? "chamfer" : "fillet"} here; a sliver is left` } : made0;
  const pulled = s.op.kind === "pushpull" && s.op.edit?.kind === "radius" && s.op.parts[0] ? bodyOfPart(sceneOf(sess), s.op.parts[0]) : null; // (a round wall that changes its circle: the other pieces cut from it change too, and may join)
  const picked = pulled ? sceneOf(sess).parts[pulled] : undefined;
  const wall = pulled ? sceneOf(sess).parts[s.op.parts[0]!] : undefined;
  const next = picked?.kind === "body" ? wallPullTold(next0, { before: sceneOf(sess), body: picked.id, part: wall?.kind === "plane" && !!wall.round && addsWith(sceneOf(sess), (s.op.edit as { circle: string }).circle) }) : next0;
  if (s.op.kind === "dimension") return { ...s, session: next, op: null }; // a number on a relation: the selection stays, so its badge shows
  const settled = { spread: null, hoverPoint: null }; // what was under the pointer before the step is not what is under it now
  const pastModel = s.op.kind === "move" && s.op.target === "sheet" && s.op.typed !== "" && sectionPastModel(sceneOf(next), s.op.parts[0]!); // (a section typed far out goes there, and it is said, `in_3176`)
  // an extrude leaves nothing selected (the new body shows as itself); the other steps keep what was selected so they can go on (move, then rotate)
  // (a revolve, a sweep or a loft has used its figure up too, and its sketch is put away: left selected, the hidden figure still offered its extrude arrow and the next number typed cut it through the new body, `in_2689`, `onshape-revolve-leaves-hidden-sketch-armed`)
  const usedUp = s.op.kind === "revolve" || s.op.kind === "sweep" || s.op.kind === "loft" || s.op.kind === "edge"; // (a fillet or chamfer has used its edges up too: left selected, the old edge was drawn teal for a moment before the round replaced it, `in_3004`)
  const done: AppState = { ...s, ...settled, ...(sharedSide ? { linkNote: { step: sharedSide.step, text: sharedSideNote(sharedSide.others), to: "unlink" as const } } : {}), ...(slides === "linked" && s.op.edit && "step" in s.op.edit ? { linkNote: { step: s.op.edit.step, text: `${FAR_END_MOVES}. Unlink to pull the body alone`, to: "unlink" as const } } : {}), session: s.op.kind === "extrude" || s.op.kind === "pushpull" || usedUp ? { ...next, hover: undefined, click: { ...next.click, selection: [] } } : pastModel ? { ...next, message: "the section plane is past the model" } : next, op: null };
  // (a revolve made while looking straight at its figure's plane is seen edge-on, as a flat picture of the profile mirrored: the view turns to the 3D angle, as it does when a sketch is left, `in_2689`, `onshape-revolve-defaults`; not with a sketch still open, whose straight view is the one drawn in)
  return s.op.kind === "revolve" && s.cam.straight && !s.sketchOn ? animateTo(done, { ...s.cam, straight: false, mix: undefined, azimuth: homeCamera().azimuth, elevation: homeCamera().elevation }, performance.now()) : done;
}

/** The mover was being oriented (the sphere selected, `in_421`): Cancel puts its place and axes back as they were and goes back to the tool. */
function cancelOrient(s: AppState): AppState {
  const w = s.moverWas;
  const mo = moverOp(s);
  if (!mo || !w) return { ...s, moverSphere: false, moverWas: null };
  const { frame: _f, frameKept: _k, ...rest } = mo;
  let back = putMover({ ...s, moverSphere: false, moverWas: null }, { ...rest, pivot: w.pivot, ...(w.frame ? { frame: w.frame } : {}), ...(w.frameKept ? { frameKept: w.frameKept } : {}) } as Op);
  if (mo.kind === "circular" && s.repeat && !s.op && w.pivot) back = movePivotTo(back, w.pivot); // (a circular repeat's pivot point goes back where it was)
  return back;
}

/** The axis of the move arrow that was clicked (its number box shows next to it), else null. A slide arrow of a flat mate that was clicked counts as the move arrow that points its way (`in_3488`): the number typed next went along X, whichever of the two was clicked. */
const arrowAxis = (s: AppState): 0 | 1 | 2 | null => {
  const m = /^move:([xyz])$/.exec(s.handleSel ?? "");
  if (m) return "xyz".indexOf(m[1]!) as 0 | 1 | 2;
  const slid = s.handleSel === "joint:slide" ? 0 : s.handleSel === "joint:slide2" ? 1 : null;
  const body = slid === null ? undefined : selectionOf(s.session)[0];
  const along = body ? jointOfBody(sceneOf(s.session), body)?.flat?.[slid!] : undefined;
  const k = along ? along.findIndex((v) => v > 1 - 1e-6) : -1; // (a face that is tilted slides along no world axis)
  return k >= 0 ? (k as 0 | 1 | 2) : s.lockAxes.length === 1 ? s.lockAxes[0]! : null; // (else the one arrow that is held, whose number box is the one on screen: after a drag along Y the number typed next went along X, `in_2689`, `print-move-field-reads-zero`)
};
/** The number of a step an open operation changes, which a named parameter or a formula can drive (`history-parameters-cannot-drive-steps`, `dec_named_parameters`): the extrusion's depth, a round's size, a hollow's wall, a move's amount. */
const stepOf = (op: NonNullable<AppState["op"]>): string | undefined => op.stepOpen ?? op.roundStep; // (a fillet or chamfer opened again has its step in `roundStep`)
/**
 * The same four numbers in an operation that is new (`in_2691`, question 12 a of the walkthrough; `in_2696`, `in_2698`; `f360-param-name-in-new-operation`): the name typed into a new Extrude was dropped with no word. Not
 * the arrow that shows by itself for a selection (`auto`: it is no open operation), and of a fillet whose size changes along the edge only the first number.
 */
const formulaKey = (op: NonNullable<AppState["op"]>): string | null =>
  !stepOf(op) && (op.auto || (op.kind === "edge" && (op.varField ?? 0) !== 0)) ? null : op.kind === "extrude" ? "depth" : op.kind === "edge" ? "value" : op.kind === "hollow" ? "thickness" : op.kind === "move" && op.target === "body" ? "value" : null;
/**
 * The arrow that showed by itself for a selection, kept open by a drag (`Op.byArrow`), with no name in its box: it was not opened by its key, the ring or a number, so a letter is still a tool's key and Space still
 * flies (review of `dec_named_parameters`: after every pull by the arrow L, R, C, E, X ... were typed into its box or refused, until Esc). A name typed straight into its box is still taken, and the keys follow it then.
 */
const arrowOnly = (op: NonNullable<AppState["op"]>): boolean => !!op.byArrow && !stepOf(op) && !/^\s*[A-Za-z_=]/.test(op.typed);
/** The kind of step each of them makes. */
const NAMED_STEP: Partial<Record<OpKind, string>> = { extrude: "extrude", edge: "edgeMod", hollow: "hollow", move: "move" };
/** The steps a command makes whose number `k` is `v` as it stands, and so can be tied to the formula that gave `v`: not a move by a vector (a turned mover, several arrows), whose number is not the step's. */
function namedSteps(c: Command, type: string | undefined, k: string, v: number): string[] {
  if (c.type === "batch") return c.commands.flatMap((x) => namedSteps(x, type, k, v));
  if (c.type !== "addStep" || c.step.type !== type || c.step.params.vx !== undefined) return [];
  const n = c.step.params[k];
  return typeof n === "number" && Math.abs(n - v) < 1e-9 ? [c.step.id] : [];
}
/**
 * The other numbers of a fillet or chamfer step that are copies of the one typed, and so follow the same formula: the second distance of a chamfer with two distances when none was typed for it, and the size at the
 * end of a fillet that changes along its edge when none was typed there (`opCommand`: `d2` and `end` are then the first number again). Tied to the name alone the first number followed and the copy stayed, so an equal
 * chamfer of `c` became `c` by 2 when `c` changed (review of `dec_named_parameters`). A second number that was typed is its own and is not tied.
 */
function copyLinks(sc: Scene, op: NonNullable<AppState["op"]>, id: string, k: string, v: number, expr: string): Command[] {
  const typedEnd = typedLength(op.endTyped ?? "");
  if (op.kind !== "edge" || k !== "value" || (typedEnd !== null && typedEnd > 0)) return [];
  const st = sc.steps.find((x) => x.id === id);
  return (["d2", "end"] as const).filter((key) => { const n = st?.params[key]; return typeof n === "number" && Math.abs(n - Math.abs(v)) < 1e-9; }).map((key): Command => ({ type: "linkParam", id, key, expr }));
}
/**
 * Typing in an operation whose number a parameter can drive, new or of a step opened again: a letter, or `=`, begins a name or a formula, which stays as text; Enter makes the step and ties its number to it. Null when
 * the key is an ordinary one.
 */
export const formulaTyping = (s: AppState): boolean => !!s.op && formulaKey(s.op) !== null && !arrowOnly(s.op);
function typedFormula(s: AppState, key: string): AppState | null {
  const op = s.op;
  const k = op ? formulaKey(op) : null;
  if (!op || !k || arrowOnly(op)) return null;
  const on = /^\s*[A-Za-z_=]/.test(op.typed);
  if (!on && (op.typed !== "" || !/^[A-Za-z_=]$/.test(key))) return null; // (a name or a formula begins the box; a letter after a number is its unit, `10mm`, and goes the number's way, `in_2691` question 11 a)
  if (key === "Backspace") return { ...s, op: { ...op, typed: op.typed.slice(0, -1) } };
  // (a new move: the arrow that was clicked is the axis the name is for, as it is for the first digit, `in_2582`, `bodies-02`)
  if (key.length === 1) { const axis = !stepOf(op) && op.kind === "move" && op.typed === "" ? arrowAxis(s) : null; return { ...s, op: { ...op, ...(axis !== null ? { axis } : {}), ...(!stepOf(op) && op.kind === "move" && op.typed === "" ? { typedBase: undefined } : {}), typed: op.typed + key, value: null } }; } // (and the name is the step's own amount, not a place along the arrow)
  if (key !== "Enter") return s;
  const text = op.typed.trim().replace(/^=/, "");
  // (all steps see the parameters as they are now, `dec_named_parameters`: the pencil of an earlier step shows the model as it was then, before a parameter added since, so the name was refused, "wall is not a parameter", and
  // the step stayed open rolled back, `in_2689`, `f360-param-made-after-step-refused`. The name is read with the parameters of the end of the history, and the link is put on there, after the command that made the parameter.
  // A new operation reads them so too while it is put in before the end, `dec_insert_step`; with steps undone, which the new step drops, it reads the parameters there are.)
  const h0 = s.session.history;
  const latest = h0.cursor < h0.commands.length && (!!stepOf(op) || !!h0.inserting) ? h0.snapshots[h0.commands.length] ?? h0.base : sceneOf(s.session);
  const shown = evaluate(text, valuesOf(learn(latest, text, "length"))); // (each of these numbers is a length: a parameter typed in inches and not used yet is turned first, `paramtypes.ts`)
  if (typeof shown === "string") return { ...s, session: { ...s.session, message: shown } }; // (a name nobody gave, a mistake in the formula: said, the box stays open)
  // (the number is made as a typed one is, and the link is put on after. A parameter is in millimetres whatever the number system in use, so the number says its unit: plain, it was read as inches while inches are in use)
  const number: AppState = { ...s, op: { ...op, typed: lengthOp(op) ? `${shown}mm` : String(shown) } };
  const named = (out: AppState): AppState => (out.op && out.op.typed === number.op!.typed ? { ...out, op: { ...out.op, typed: op.typed } } : out); // (not made: the box stays open with the name in it, not the number it stands for)
  if (!stepOf(op)) {
    // A new operation (`in_2691`, question 12 a). The step's number can follow the formula only where the number typed is the step's own number: not a size held at the most the edges can take, a chamfer by a minus, a move
    // by a vector. That is read from the command the operation would make, before anything is made, and said; the operation stays open.
    const would = opCommand(sceneOf(s.session), number.op!);
    if (would && !namedSteps(would, NAMED_STEP[op.kind], k, shown).length) {
      const lim = op.kind === "edge" ? limitedBy(number.op!) : null;
      const why = op.kind === "edge" && shown <= 0 ? "the size of a fillet or a chamfer is above 0 (for a chamfer, press the button on the number's bubble, then give the size)"
        : lim ? `it is ${lengthSetText(lim.asked)} ${unitName("mm")}, above the ${lengthSetText(lim.limit)} ${unitName("mm")} the faces beside this edge can take, and a size held at that limit would not follow it`
        : op.kind === "move" ? "only a move along one arrow of a mover that is not turned can follow a parameter (this one is along a turned mover, or has numbers for several arrows)"
        : "the number here is not the step's own number";
      return { ...s, session: { ...s.session, message: `"${text}" cannot drive this number: ${why}. Type a number, or change the formula` } };
    }
    const made = doTyped(number, "Enter");
    if (made.session.history === s.session.history) return named(made);
    const h1 = made.session.history;
    const after = sceneOf(made.session);
    const last = h1.commands[h1.cursor - 1];
    const ids = (last ? namedSteps(last, NAMED_STEP[op.kind], k, shown) : []).filter((id) => after.steps.some((x) => x.id === id));
    const untied = (why: string): AppState => ({ ...made, session: { ...made.session, message: `made at ${lengthWithUnit(shown)}, but not tied to "${text}": ${why}` } });
    if (!ids.length) return untied("the step was made another way than by that number; its pencil in History can tie it");
    const end = h1.cursor < h1.commands.length ? { ...goToCursor(made.session, h1.commands.length), click: made.session.click } : made.session;
    const links = ids.flatMap((id): Command[] => [{ type: "linkParam", id, key: k, expr: text }, ...copyLinks(after, op, id, k, shown, text)]); // (and the numbers that are copies of it, in the same command)
    const linked = run(end, links.length === 1 ? links[0]! : { type: "batch", commands: links });
    return linked.history === end.history ? untied(linked.message ?? "the link was refused") : { ...made, session: linked.message ? linked : { ...linked, message: made.session.message } };
  }
  const made = doTyped(number, "Enter");
  if (made.session.history === s.session.history) return named(made);
  const h1 = made.session.history;
  const end = h1.cursor < h1.commands.length ? { ...goToCursor(made.session, h1.commands.length), click: made.session.click } : made.session;
  // (the step's own number, the way the step goes (`asStepNumber`): the formula is tied with that way, or the pocket made 9 deep by the name would be 9 into the air at the next change of the parameter, `in_3017`)
  const tied = op.stepNumber && op.dim && op.dim.scale < 0 ? againstWay(text) : text;
  const again: Command[] = [{ type: "linkParam", id: stepOf(op)!, key: k, expr: tied }, ...copyLinks(sceneOf(end), op, stepOf(op)!, k, shown, text)];
  const linked = run(end, again.length === 1 ? again[0]! : { type: "batch", commands: again });
  return linked.message ? { ...made, session: { ...made.session, message: linked.message } } : { ...made, session: linked };
}
/**
 * A number typed straight after an alignment that takes one (Touching, Parallel) is the gap of that alignment, while its two parts are still the selection (`dec_body_alignment` section 4 rule 6). It was taken for
 * the selection's handle instead: two flat faces selected are a push / pull of both, so "5" after Touching made both bodies 5 mm thicker (`in_2689`, `multi-typed-number-after-align-pushes-faces`). The number is
 * shown in the bar's words as it is typed; Enter moves the body that moved so the two faces are that far apart (one step, named for the alignment), Esc gives the number up. Null when the key is not for it.
 */
function gapOpen(s: AppState): { e: AppState["aligned"][number]; row: (typeof ALIGN_ROWS)[number] } | null {
  if (s.op || s.tool || s.repeat || s.awaiting || s.picking || s.moverSphere || s.cut) return null;
  const e = s.aligned.at(-1);
  const row = e ? ALIGN_ROWS.find((r) => r.id === e.row) : undefined;
  const sel = selectionOf(s.session);
  if (!e || !row?.hasGap || sel.length !== 2 || !sel.includes(e.a.ref) || !sel.includes(e.b.ref)) return null;
  return { e, row };
}
function typedGap(s: AppState, key: string): AppState | null {
  const open = gapOpen(s);
  if (!open) return null;
  const { e, row } = open;
  const had = s.alignGap ?? "";
  const label = rowName(row, e.a, e.b).label;
  if (key === "Enter") {
    if (had === "") return null;
    const n = typedLength(had);
    if (n === null) return { ...s, session: { ...s.session, message: `"${had}" is not a number yet: finish the sum or take the last sign away` } };
    const sc = sceneOf(s.session);
    // (at the second stage, its padlock clicked: the number is the lock's own, the mate made again that far apart. A plain move of the body was solved against the mate, which holds the faces together, and was
    // refused with "Delete constraint to proceed", review of `in_2689`. A mate's gap is not below 0, as on its own bubble, `setMateValue`.)
    const lock = lockMate(sc, e), m = lock ? mateStatus(sc).find((x) => x.id === lock) : undefined;
    if (m?.mover && m.other && n < 0) return { ...s, session: { ...s.session, message: `"${label}" is locked to a gap of 0 or more; delete the lock to overlap` } };
    const made = m?.mover && m.other && !m.guess ? remade(sc, m, n) : alignCommand(sc, e.row, e.a.ref, e.b.ref, n, false, true);
    if ("why" in made) return { ...s, alignGap: undefined, session: { ...s.session, message: made.why } };
    const held = m?.mover && canonBody(sc, m.mover.body) !== e.mover ? null : alignedAfter(sc, s.aligned, e.row, e.a.ref, e.b.ref, n, true); // (the mate may move the other body of the two: what is held is then found again where the bodies stand)
    const done = run(s.session, made.command);
    if (done.history === s.session.history) return { ...s, alignGap: undefined, session: done };
    return { ...withSession(s, done.message ? done : { ...done, message: `${label}: ${lengthWithUnit(n)} apart` }), alignGap: undefined, menu: null, ...(held ? { aligned: held } : {}) };
  }
  if (had === "" && !/^[0-9.,\-(]$/.test(key)) return null;
  const t = appendLength(had, key); // (a gap is a length: it may carry its unit, `5mm` while inches are in use)
  if (t === null) return had !== "" ? s : null; // (a key that is no part of a number, with a gap being typed: nothing happens, the number stays)
  return { ...s, alignGap: t === "" ? undefined : t, session: { ...s.session, message: t === "" ? null : `Gap for "${label}": ${t} ${unitName("mm")}. Enter sets it, Esc gives it up` } };
}
/**
 * The texts the keys type into: an operation's numbers, a figure's sizes, the numbers of a gear, a cam or a model (`typeKey` writes those, not `tool.typed`), an alignment's gap while it can still be typed (what was
 * typed for it is not counted once the selection is another: it is dropped at the next key) and a repeat's numbers.
 */
const typedParts = (s: AppState): unknown[] => [s.op?.typed, s.op?.rot, s.op?.advTyped, s.op?.endTyped, s.op?.stops, s.op?.sizeTyped, s.tool?.typed, s.tool?.gear?.typed, s.tool?.cam?.typed, s.tool?.model?.typed, gapOpen(s) ? s.alignGap : undefined];
/** The texts being typed, to tell whether a key was taken. */
const typedTexts = (s: AppState): string => JSON.stringify([...typedParts(s), s.repeat?.op.pat]);
/**
 * A number is being typed, by the keys, into an operation's box, a figure's sizes, a gear's, cam's or model's numbers, an alignment's gap or a repeat's number: the letter keys are for it, not the tools' letters nor
 * W A S D ("typing always goes to an open box", `in_2696`). `1e1` typed for a side dropped the figure and extruded another, and `10mm` ended in the Circle tool (`in_2689`, `precise-hotkeys-fire-inside-typed-number`).
 * Only once a key has typed into one and while the texts are still as that key left them (`keying`): a size an arrow's drag wrote (the end or a cut of a fillet that changes, the second distance of a chamfer), the
 * numbers a cam opened again comes with, and a gap typed for a selection that is no more do not hold the letters back (review of `in_2689`).
 * An operation that is open with its number box takes the letters before anything is typed too (`opBoxOpen`): "typing always goes to an open box" (`dec_game_mode_hold_space` point 6, `in_2696`, `in_2698`; `in_2691` question 12 a).
 * `wall` typed into an open push / pull began the Line tool at its `l` and the operation was lost (`f360-param-name-in-new-operation`). Where the box takes a name it is a name (`formulaTyping`); elsewhere the letter is
 * refused in words (`typedOrRefused`) and the operation stays. Not the arrow that shows by itself for a selection, dragged or not (`arrowOnly`), a mirror, a loft or a sweep (no number box), nor a figure being drawn (its letters are as they were).
 */
const opBoxOpen = (s: AppState): boolean => !!s.op && !s.op.auto && !arrowOnly(s.op) && !s.repeat && s.op.kind !== "mirror" && s.op.kind !== "loft" && s.op.kind !== "sweep";
export const numberTyping = (s: AppState): boolean =>
  (s.keying !== undefined && s.keying === typedTexts(s) && typedParts(s).flat().some((x) => typeof x === "string" && x !== "")) || (!!s.repeat && s.repeat.typing !== undefined) || opBoxOpen(s);
export function doTyped(s: AppState, key: string): AppState {
  if (s.partCut && !s.op && key === "Enter" && !s.tool?.typed.some((x) => x !== "")) return cutterEnter(s);
  if (key === "Enter" && s.fitting?.typed !== undefined) return fitDone(s, typedDone(sceneOf(s.session), s.fitting));
  const out = typedOrRefused(s, key);
  const texts = typedTexts(out);
  return texts !== typedTexts(s) && out.keying !== texts ? { ...out, keying: texts } : out; // (a key that changed a number: the keys are typing it)
}
function typedOrRefused(s: AppState, key: string): AppState {
  const boxOpen = !!s.op || s.tool?.kind === "solid" || !!s.repeat || !!s.tool?.points.length || numberTyping(s);
  if (!/^[A-Za-z"]$/.test(key) && !(boxOpen && key.length === 1 && !/^[0-9 \-]$/.test(key))) return typedKey(s, key); // (any other sign the box does not take is said too, not dropped: `5;5` was 55, `view-03`, `in_4151`)
  // a second point, a sign out of place: said as a letter is, and what is in the box is what Enter applies (`in_3176`)
  // a letter: the unit after a length (mm, cm, m, in, "), or a parameter's name in the pencil of a step; any other is refused in words, the number stays as it is (`dec_typed_numbers_are_read`: read, or refused in view)
  const out = typedKey(s, key);
  return typedTexts(out) === typedTexts(s) && out.session.message === s.session.message ? { ...s, session: { ...s.session, message: "that key is not allowed in a number box (digits, + - * /, brackets, a unit)" } } : out;
}
/** A key typed for the polygon's number of edges: a digit that would make it more than 64 is not taken, and that is said. */
function typedEdges(s: AppState, t: Tool, key: string): AppState {
  const tool = typeKey(t, key);
  return tool === t && t.field === 1 && /^[0-9]$/.test(key) ? { ...s, session: { ...s.session, message: "the edges are a whole number from 3 to 64" } } : { ...s, tool };
}
function typedKey(s: AppState, key: string): AppState {
  if (s.tool?.kind === "solid" && !s.op) return key === "Enter" ? makeSolid(s) : { ...s, tool: typeKey(s.tool, key) };
  { const f = typedFormula(s, key); if (f) return f; }
  { const g = typedGap(s, key); if (g) return g; if (s.alignGap !== undefined) return doTyped({ ...s, alignGap: undefined }, key); } // (what was typed for a gap is not kept once the alignment or its selection is gone)
  if (s.awaiting?.manual && !s.op && !s.tool && key === "Enter") return advanceSubtract(s);
  if (s.picking && !s.op && !s.tool && key === "Enter") return finishPicking(s); // (what is selected starts the operation that waits for it, `in_464`)
  if (s.moverSphere && key === "Enter") return orientApply(s); // (Apply: the mover stays as oriented, `in_421`, and while the part is selected, `in_439`)
  if (s.cut && key === "Enter") return applyCut(s);
  if (s.awaiting?.adds && !s.op && !s.tool && key === "Enter") { const done = finishAwaiting(s); if (done) return done; } // (Enter makes what the parts clicked so far are enough for: one line under Dimension is its length, `in_2691` question 6 a)
  const dimWaits = !!s.awaiting?.adds && s.awaiting.id === "c:dimension"; // (Dimension waits with its parts clicked: the number typed is that dimension, as it is with the parts selected first)
  // (not while a repeat is open either: the digit opened Move on the body still selected, or Extrude on the circle, and Enter moved the original or made a boss, `in_2689`, `multi-repeat-typed-number-moves-seed`, `onshape-sketch-round-repeat-typed-count-extrudes`; the repeat takes it below)
  // (nor while the Measure panel is open: it only reads the model. A digit with an edge selected started its Fillet and Enter rounded the edge being measured, `in_2689`, `onshape-measure-mode-typed-number-fillets`.
  // On the panel, not on `tape`: the click that selects the edge puts `tape` off while the panel stays. It is said, not dropped in silence)
  // Only what the finding showed is refused: a body, or a body's own edge, face or corner, selected with no drawn part beside it, whose number would start an operation on the body. A drawn part with a number of its own
  // still takes what is typed as that number (`dec_typing_standard`), with a body's edge as what it is measured from too, and a section plane its move: the panel stays open after the tape is put away, and in a sketch
  // the typed length of a selected line was refused (`in_2689`, after review).
  const ofBodyOnly = (): boolean => { const sc = sceneOf(s.session), sel = selectionOf(s.session); const of = (r: Ref, o: string): boolean => sc.parts[r]?.origin === o; return sel.some((r) => sc.parts[r]?.kind === "body" || of(r, "body")) && !sel.some((r) => of(r, "drawn")); };
  if ((s.panel === "measure" || s.tape) && !s.op && !s.tool && !s.picking && !s.repeat && !s.awaiting && /^[0-9.,\-(]$/.test(key) && ofBodyOnly()) return { ...s, session: { ...s.session, message: "Measure only reads the model, so the number was not taken. Close Measure to edit" } };
  if (!s.op && !s.tool && !s.picking && !s.repeat && (!s.awaiting || dimWaits) && /^[0-9.,\-(]$/.test(key)) { // (not while an operation waits for what to select: a number typed then is not for the body that happens to be selected, `in_2582`)
    // one standard for typing with something selected (`dec_typing_standard`, `in_235`): a drawn part that has a number of its own (a side: its length; a circle: its diameter; an arc: its radius; two
    // sides: the angle; a corner and another corner or a side: the distance) takes what is typed as that number, and Enter locks it; the figure itself, a face or the body has its handle (extrude, push
    // pull, move), and typing is the same as dragging it that far
    const sc = sceneOf(s.session);
    const sel = selectionOf(s.session);
    // (and the distance from a drawn part to what it is measured from, an edge, a corner or a face of a body or a part of the world: with a centre and a body's edge, or a corner and the origin, selected the number was
    // dropped without a word, so the number typed after Dimension never became its value, `in_2689`, `f360-dimension-then-number-ignored`, `dec_sketch_typed_sizes_hold` rule 4)
    const own = (r: Ref): boolean => { const p = sc.parts[r]; return !!p && p.origin === "drawn" && (p.kind === "corner" || p.kind === "line" || p.kind === "circle"); };
    const reference = (r: Ref): boolean => { const p = sc.parts[r]; return !!p && (p.origin === "world" || (p.origin === "body" && (p.kind === "corner" || p.kind === "line" || p.kind === "plane"))); };
    const ownNumber = sel.some(own) && sel.every((r) => own(r) || reference(r));
    const dim = ownNumber ? startOp(sc, sel, "dimension") : null;
    // a number typed with only the middle point of a circle selected (or of several circles) goes to the disc: the click meant for a small circle takes its middle, and the depth typed next did nothing and said nothing
    // (`in_2691`, question 7 c; `in_2689`, `sw-small-circle-centre-swallows-typed-depth`, `onshape-circle-centre-outranks-disc-silent`, `print-small-circle-click-picks-centre`). The disc is selected in its place, so what is
    // pulled is what is lit. Two middles and a number are still their distance (`in_235`); a minus first is no distance, so it is the cut.
    if (!dimWaits && sel.length && (!dim?.ok || key === "-")) {
      const discOf = (r: Ref): Ref | null => {
        const circle = sc.parts[r]?.kind === "corner" && sc.parts[r]!.origin === "drawn" ? Object.values(sc.parts).find((q) => q.kind === "circle" && q.origin === "drawn" && !q.derived && q.center === r) : undefined;
        const disc = circle ? diskFaceRef(circle.ref) : null;
        return disc && sc.parts[disc]?.kind === "face" ? disc : null;
      };
      const discs = sel.map(discOf).filter((d): d is Ref => !!d);
      const pull = discs.length === sel.length ? withPose(s, autoOp(sc, discs)) : null;
      if (pull) return { ...s, session: { ...s.session, click: { ...s.session.click, selection: discs }, message: null }, op: typeOp({ ...pull, auto: false }, key) };
    }
    // (a minus typed with a circle's line selected is no diameter: it was taken as the diameter without its sign, and Enter then made nothing, `in_2689`, `change-small-hole-disc-cannot-be-picked-typed-depth-lost`)
    if (dim?.ok && !dimWaits && key === "-" && sel.every((r) => sc.parts[r]?.kind === "circle")) return { ...s, session: { ...s.session, message: "diameter must be above 0. For a hole, click inside the circle and type the depth" } };
    if (dim?.ok) return { ...s, awaiting: null, op: typeOp(dim.op, key) };
    if (dimWaits) return s;
    // a handle is showing for the selection: typing a number is the same as dragging it that far
    const a = withPose(s, autoOp(sceneOf(s.session), selectionOf(s.session)));
    // (not a fillet of the body from inside an open sketch: an edge of the body there is something to measure from, and a number typed with only it selected rounded the solid, `in_2689`, `change-dimension-tool-then-number-fillets-the-solid`)
    if (a?.kind === "edge" && s.sketchOn) return { ...s, session: { ...s.session, message: "nothing to size here: select a drawn part, or Exit sketch to round the edge" } };
    if (!a && ownNumber && dim && !dim.ok && !sel.every(own)) return { ...s, session: { ...s.session, message: `that number has nothing to go to: ${dim.why}` } }; // (said, not dropped)
    if (a) return { ...s, op: typeOp(a.kind === "move" ? { ...a, axis: arrowAxis(s) ?? a.axis, typedBase: moveOffset(sc, a)[arrowAxis(s) ?? a.axis]! } : { ...a, auto: false }, key) }; // (a move arrow that was clicked is the axis the number is for, `in_2582`, `bodies-02`)
    // something is selected and the number is for none of it: it is said, not dropped without a word (`in_2689`, `onshape-circle-centre-outranks-disc-silent`, `precise-sketch-drawn-through-solid`,
    // `multi-two-circles-in-one-sketch-cut-one`: points, or a figure with a line or with a face of the body, and the depth typed did nothing). Not while a repeat, the mover or a cut has the keys.
    if (sel.length && !s.repeat && !s.moverSphere && !s.cut) {
      const kinds = sel.map((r) => sc.parts[r]);
      if (sel.length === 1 && linkedSideHeld(sc, sel[0]!)) return { ...s, session: { ...s.session, message: LINKED_SIDE } }; // (the side of a linked body its sketch cannot take: said as the bar says it, `in_3017`)
      const why = kinds.every((p) => p?.kind === "corner") ? "a point has no size of its own (click inside the figure to pull it, or select two points for the distance between them)"
        : sel.every(own) && dim && !dim.ok ? dim.why
        : kinds.some((p) => p?.kind === "face") ? "a figure is selected with something that is not one (select only the figures to make a solid of them: click inside each, with Shift for more than one)"
        : "what is selected has no number to give (select a figure or a face of the body to pull it, or what is drawn to give it a size)";
      return { ...s, session: { ...s.session, message: `that number has nothing to go to: ${why}` } };
    }
  }
  if (s.repeat && !s.op) { // (a repeat takes its numbers in its bubbles; Enter applies it, `in_244`)
    if (key === "Enter") return doApply(s);
    // a number typed with no bubble clicked goes to the repeat's own number, as a typed number goes to the tool that is open (`dec_typed_number_goes_where_it_is_aimed`): a round repeat's number of copies, a line
    // repeat's distance between copies along the arrow in use (`in_2689`, `multi-repeat-typed-number-moves-seed`, `onshape-sketch-round-repeat-typed-count-extrudes`). The first key begins the number anew.
    if (s.moverSphere || s.tool) return s;
    const r = s.repeat;
    const ax = r.chosen && !r.chosen.startsWith("piv:") ? "xyz".indexOf(r.chosen.slice(4, 5)) : -1;
    const f = r.op.kind === "circular" ? 0 : 2 * (ax >= 0 ? ax : r.op.along ?? 0) + 1;
    const had = r.typing === f && r.op.pat[f] !== "0" ? r.op.pat[f] ?? "" : ""; // (a lone 0 is written over, not added to: it read "040")
    const t = appendTyped(had, key);
    if (t === null || t === had) return s;
    const made = doEntry(s, f, t);
    return made.repeat ? { ...made, repeat: { ...made.repeat, typing: f } } : made;
  }
  if (s.op?.kind === "mirror" && !s.moverSphere && s.op.mirrorAt) {
    // the keys type where the mirror plane stands along the chosen axis, as its arrow's box does (`in_437`): a length, which may carry its unit
    const op = s.op, k = op.mirrorAxis ?? 0;
    if (key === "Enter") {
      if (op.typed !== "" && typedLength(op.typed) === null) return { ...s, session: { ...s.session, message: notYet(op.typed) } };
      return doApply({ ...s, op: { ...op, typed: "" } });
    }
    const n0 = typedLength(op.typed),
      had = n0 === null || n0 === op.mirrorAt![k] ? op.typed : ""; // (the plane was moved since, by its arrow or a click: the number begins anew)
    const t = appendLength(had, key);
    if (t === null || t === had) return s;
    const at = [...op.mirrorAt!] as unknown as [number, number, number],
      n = typedLength(t);
    if (n !== null) at[k] = n;
    return { ...s, op: { ...op, auto: false, typed: t, mirrorAt: at, mirrorAxis: k } };
  }
  if (s.op && s.op.kind === "rotate" && (s.op.target === "body" || s.op.target === "plane") && key !== "Enter") {
    // typing turns the body to that angle about the axis in use (the one whose ring was dragged, X to begin with)
    const i = s.op.axis;
    const typed = typeOp({ ...s.op, typed: s.op.rot[i]! }, key);
    const rot = [...s.op.rot] as [string, string, string];
    rot[i] = typed.typed;
    return { ...s, op: { ...s.op, rot, value: null, typed: "" } };
  }
  if (s.op && s.op.kind === "revolve" && key !== "Enter") {
    // a revolve has two numbers, the angle and the advance along the axis: Tab goes between them (`dec_spiral_extrude`)
    if (key === "Tab") return { ...s, op: { ...s.op, revField: s.op.revField === 1 ? 0 : 1 } };
    if (s.op.revField === 1) { const t = typeOp({ ...s.op, unit: "mm", typed: s.op.advTyped ?? "" }, key); return { ...s, op: { ...s.op, advTyped: t.typed } }; } // (the advance is a length, though the revolve's own number is an angle: it may carry its unit)
  }
  if (s.op && s.op.kind === "edge" && (s.op.variable || s.op.twoDist) && s.op.round?.vary && key !== "Enter") {
    // a fillet whose size changes along the edge: Tab goes between the size at its start and the size at its end (`in_406`)
    if (key === "Tab") { const n = sectionsOf(s.op); const order = s.op.twoDist ? [0, 1] : [0, ...Array.from({ length: n - 1 }, (_, i) => 2 + i), ...(s.op.round?.rimVary ? [] : [1]), 99]; return { ...s, op: { ...s.op, varField: order[(Math.max(0, order.indexOf(s.op.varField ?? 0)) + 1) % order.length] } }; }
    const vf = s.op.varField ?? 0;
    if (vf === 99 && !s.op.twoDist) { // the number of sections: a digit sets it, a backspace gives the default back (`in_2128`)
      if (/^[1-8]$/.test(key)) return { ...s, op: setSections(s.op, Number(key)) };
      if (key === "Backspace") return { ...s, op: setSections(s.op, undefined) };
      return s;
    }
    if (vf >= 2 && !s.op.twoDist) { const i = vf - 2; const typed = typeOp({ ...s.op, typed: s.op.stops?.[i] ?? "" }, key); return { ...s, op: { ...s.op, stops: setStop(s.op.stops, i, typed.typed.replace(/^-/, "")) } }; }
    const slot = (["", "endTyped"] as const)[vf];
    if (slot) { const had = s.op[slot] ?? "", text = typeOp({ ...s.op, typed: had }, key).typed.replace(/^-/, ""); return { ...s, op: { ...s.op, [slot]: text, ...(text !== had ? { endGiven: true as const } : {}) } }; }
  }
  if (scalesBody(s.op) && !s.op.axes && sizeAxis(s.op) !== null && key !== "Enter") {
    // a scale all together has two numbers, the factor and the size the body is to have (`in_2705` point 8): the left and right arrows go between them (Tab, when the bar has nothing to step through)
    if (key === "Tab") return { ...s, op: { ...s.op, sizeField: !s.op.sizeField } };
    if (s.op.sizeField) { const t = appendLength(sizeTypedNow(s.op) ? s.op.sizeTyped! : "", key); return t === null ? s : { ...s, op: withSizeTyped(s.op, t) }; }
  }
  if (s.op && s.op.kind === "move" && s.op.target === "body" && key === "Tab" && !s.repeat) {
    // Tab goes to the next of X, Y and Z: what was typed for this one is kept, and the step moves the body by all three (`bodies-09`)
    const folded = foldMove(s.op.free ? s.op : { ...s.op, free: [0, 0, 0] }); // (the first Tab too: with no vector yet the number typed was not folded and was lost, `in_2689`, `f360-move-arrows-no-xyz-fields`)
    // (the one arrow held is let go with it: `arrowAxis` falls back to it, so the number typed after Tab went back to the arrow Tab had left and overwrote what was typed there, review of `in_2689`, `print-move-field-reads-zero`)
    return { ...s, handleSel: null, ...(s.lockAxes.length === 1 ? { lockAxes: [] } : {}), op: { ...folded, axis: (((folded.axis + 1) % 3) as 0 | 1 | 2), value: null, typed: "", typedBase: undefined, free: folded.free ?? [0, 0, 0] } };
  }
  if (s.op) {
    if (key === "Enter" && s.op.typed !== "" && (lengthOp(s.op) ? typedLength(s.op.typed) : typedNumber(s.op.typed)) === null) return { ...s, session: { ...s.session, message: notYet(s.op.typed) } }; // (an unfinished sum is said, not dropped, `in_2578`)
    if (key === "Enter") return doApply(s);
    const fresh = s.op.kind === "move" && s.op.typed === "" ? arrowAxis(s) : null; // (the move arrow clicked is the axis the first digit is for)
    const typed = typeOp(fresh !== null && fresh !== s.op.axis ? { ...s.op, axis: fresh, value: null } : s.op, key);
    // a number typed for a move is the position along the axis since the move began: the step is what is missing (`in_230`)
    return { ...s, op: s.op.kind === "move" && s.op.typed === "" && typed.typed !== "" ? { ...typed, typedBase: motionOpen(s.op) ? 0 : moveOffset(sceneOf(s.session), s.op)[typed.axis]! } : typed };
  }
  const t = s.tool;
  if (t && t.kind === "polygon" && !t.points.length && key !== "Enter") return typedEdges(s, t, key); // (the polygon asks for its number of edges as soon as it is armed, `dec_polygon_tool`)
  if (!t || !t.plane || !t.points.length) return s;
  if (key !== "Enter") return t.kind === "polygon" && t.field === 1 ? typedEdges(s, t, key) : { ...s, tool: typeKey(t, key) };
  if (s.building && t.kind === "model") return s; // (the parts are still being made)
  if (t.kind === "model" && t.model?.made && !modelChanged(t)) return { ...s, tool: null }; // (nothing was changed: Done, `in_1259`)
  if (((t.kind === "gear" && t.gear?.editing && !t.cam) || (t.kind === "cam" && t.cam?.editing)) && !gearChanged(sceneOf(s.session), t) && !(t.kind === "cam" ? camProblemOf(t) : gearProblem(sceneOf(s.session), t))) return { ...s, tool: null }; // (nothing was changed: Done only lets go, `in_919`)
  { const bad = t.typed.find((x, i) => x !== "" && (lengthField(t, i) ? typedLength(x) : typedNumber(x)) === null); if (bad !== undefined) return { ...s, session: { ...s.session, message: notYet(bad) } }; }
  const plOf = sceneOf(s.session).parts[t.plane] as { kind: string; u: Vec3; v: Vec3 } | undefined;
  const typedLine = t.kind === "line" && (t.typed[0] !== "" || t.typed[1] !== "");
  const next = typedLine ? lineNext(t, plOf?.kind === "plane" ? (plOf as never) : undefined) : t.kind === "line" && t.points.length === 1 && t.cursor && Math.hypot(t.cursor[0] - t.points[0]![0], t.cursor[1] - t.points[0]![1], t.cursor[2] - t.points[0]![2]) > 1e-6 ? t.cursor : null; // a typed length gives the line's end; else the end held under the cursor, as a finger holds it until the check ("nothing is made: the size must be above 0" however far apart, `in_2983`)
  return commitFigure(s, finish(sceneOf(s.session), next ? { ...t, points: [t.points[0]!, next] } : t));
}

export const ENTRY_REFUSED = "that key is not allowed in a number box (digits, + - * /, brackets)"; // (the page reads it: a text refused does not stay in the box, `view-10`, `in_4151`)
/** The text of a field of the value box changed: the operation's number, or a size of the figure being drawn. */
export function doEntry(s: AppState, field: number, text: string): AppState {
  if (s.tool?.kind === "solid" && !s.op) return { ...s, tool: solidTyped(s.tool, field, text) };
  if (s.fitting) return { ...s, fitting: { ...s.fitting, typed: text } }; // (the clearance arrow's number)
  // a name or a formula typed straight into the box of an operation whose number a parameter can drive (`dec_named_parameters`, `in_2691` question 12 a): kept as text, and Enter reads it (`typedFormula`); a move's box is its arrow's
  if (s.op && !s.moverSphere && formulaKey(s.op) && /^\s*[A-Za-z_=]/.test(text) && !isLocked(sceneOf(s.session), s.op) && (s.op.kind === "move" ? field >= 0 && field < 3 : field === 0 || !(s.op.kind === "edge" && (s.op.variable || s.op.twoDist) && s.op.round?.vary)))
    return { ...s, op: { ...s.op, ...(s.op.kind === "move" ? { axis: field as 0 | 1 | 2, typedBase: undefined } : {}), ...(s.op.kind === "edge" && s.op.varField !== undefined ? { varField: 0 } : {}), typed: text, value: null } };
  if (!typingText(withoutUnit(text))) return { ...s, session: { ...s.session, message: ENTRY_REFUSED } };
  // (a number typed in the box of a pull whose number is locked is taken as the typed keys are: the lock stays on the step and goes with the new number, `in_3059`; before, the box refused it, `in_2066`; the arrow still refuses, `handles.ts`)
  if (s.moverSphere && field < ORB_FIELD) { // one of the operation's own numbers, which stay up in the orient mode (`in_3499`): taken as with the mode off, and the mode stays
    const typed = doEntry({ ...s, moverSphere: false }, field, text);
    return { ...typed, moverSphere: true };
  }
  const mo = s.moverSphere ? moverOp(s) : null;
  if (s.moverSphere) field -= ORB_FIELD;
  if (mo && mo.kind === "scale" && field >= 3) return s; // (the orb of a scale is placed, never turned: it has no angles to type)
  if (mo && field >= 3 && field < 6) { // a number typed for the turn of the mover's axes about X, Y or Z (`in_434`, `in_440`)
    const n = typedNumber(text);
    if (n === null) return s;
    const angles = frameAngles(mo.frame);
    angles[field - 3] = n;
    const turned = angles.some((a) => Math.abs(a) > 1e-9);
    const { frame: _f, ...rest } = mo;
    return putMover(s, { ...rest, auto: false, ...(turned ? { frame: frameOfAngles(angles) } : {}) } as Op);
  }
  if (mo && field >= 0 && field < 3) { // a number typed for the mover's place: its world x, y or z (`in_418`)
    const n = typedLength(text);
    const g = gizmoOf(s);
    if (n === null || !g) return s;
    const at = g.centre.map((c, j) => (j === field ? n + (s.orbRef ? s.orbRef[j]! : 0) : c)) as unknown as Vec3; // (typed from the point set as 0, when there is one, `in_2247`)
    if (mo.kind === "circular" && s.repeat && !s.op) return movePivotTo(s, at); // (a circular repeat's pivot is a point of the drawing)
    const off = mo.kind === "move" ? moveOffset(sceneOf(s.session), mo) : ([0, 0, 0] as Vec3);
    return putMover(s, { ...mo, auto: false, pivot: sub(at, off) });
  }
  if (s.op?.kind === "revolve" && !s.moverSphere && field >= 10 && field < 13) { // the orb's place along one axis, typed on its arrow's bubble (`in_531`)
    const n = typedLength(text);
    const g = gizmoOf(s);
    if (n === null || !g || !s.op.pivot) return s;
    const d = (s.op.frame ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]])[field - 10]!; // (along the arrow as it stands: only that part of the place changes, `in_532`)
    const base = s.orbRef ? sub(s.op.pivot, s.orbRef) : s.op.pivot; // (the number is from the point set as 0, when there is one, `in_2247`)
    const more = n - (base[0] * d[0] + base[1] * d[1] + base[2] * d[2]);
    return { ...s, op: { ...s.op, auto: false, pivot: [s.op.pivot[0] + more * d[0], s.op.pivot[1] + more * d[1], s.op.pivot[2] + more * d[2]] as Vec3 } };
  }
  if (s.op?.kind === "loft") { // the corner a sketch starts at, typed on its start dot's bubble (`in_533`)
    if (field >= 10) { const gaps = [...(s.op.loftGaps ?? [])]; gaps[field - 10] = text; return { ...s, op: { ...s.op, auto: false, loftGaps: Array.from(gaps, (g) => g ?? "") } }; } // (the distance to the next sketch, `in_535`)
    const n = typedNumber(text);
    return n === null ? s : { ...s, op: loftStartTyped(sceneOf(s.session), s.op, field, n) };
  }
  if (s.op?.kind === "mirror" && !s.moverSphere && s.op.mirrorAt && field >= 0 && field < 3) { // the number of the mirror plane's arrow: where the plane stands along that axis (`in_437`)
    const n = typedLength(text);
    if (n === null) return s;
    const at = [...s.op.mirrorAt] as unknown as [number, number, number];
    at[field] = n;
    return { ...s, op: { ...s.op, auto: false, mirrorAt: at, mirrorAxis: field as 0 | 1 | 2 } };
  }
  if (s.op && s.op.kind === "rotate" && s.op.frame && (s.op.target === "body" || s.op.target === "plane")) return { ...s, op: { ...s.op, auto: false, typed: text, rot: ["", "", ""] as [string, string, string] } }; // (a turn about the mover's own axis: one angle, `in_417`)
  if (s.op && s.op.kind === "rotate" && (s.op.target === "body" || s.op.target === "plane")) {
    const rot = [...s.op.rot] as [string, string, string];
    if (field >= 0 && field < 3) rot[field] = text;
    return { ...s, op: { ...s.op, rot, axis: (field as 0 | 1 | 2), value: null, typed: "" } };
  }
  if (s.op && s.op.kind === "revolve" && (field === 0 || field === 1)) return { ...s, op: { ...s.op, ...(field === 0 ? { typed: text } : { advTyped: text }), revField: field as 0 | 1 } };
  if (s.op && s.op.kind === "edge" && (s.op.variable || s.op.twoDist) && s.op.round?.vary && (s.op.twoDist ? field >= 0 && field <= 1 : field === 99 || (field >= 0 && field < sectionsOf(s.op) + 1))) {
    if (field === 99) { const k = Number(text.replace(/\D/g, "").slice(-1)); return { ...s, op: { ...setSections(s.op, k >= 1 && k <= 8 ? k : undefined), varField: 99 } }; }
    if (field >= 2) return { ...s, op: { ...s.op, stops: setStop(s.op.stops, field - 2, text), varField: field } };
    const slot = (["typed", "endTyped"] as const)[field]!; return { ...s, op: { ...s.op, [slot]: text, varField: field, ...(slot === "endTyped" ? { endGiven: true as const } : {}) } };
  }
  const mover = s.op ?? activeOp(s);
  if (mover && mover.kind === "move" && (mover.target === "body" || mover.target === "plane" || mover.target === "sheet") && !s.repeat && !s.tool && field >= 0 && field < 3) {
    // the bubble on one of the move arrows (`in_215`): a distance typed along that axis; another axis starts again
    const same = mover.axis === field;
    return { ...s, op: { ...mover, auto: false, axis: field as 0 | 1 | 2, typed: text, typedBase: motionOpen(mover) ? 0 : moveOffset(sceneOf(s.session), mover)[field]!, ...(same ? {} : { value: null }) } };
  }
  if (scalesBody(s.op) && s.op.size0) { // a size typed in place of a factor (`in_2705` point 8): the factor becomes what gives the body that length, and the two boxes stay in step
    if (s.op.axes && field >= SCALE_SIZE_FIELD && field < SCALE_SIZE_FIELD + 3) { const sized = withAxisSize(s.op, (field - SCALE_SIZE_FIELD) as 0 | 1 | 2, text); return sized ? { ...s, op: sized } : s; }
    if (!s.op.axes && field === SCALE_ONE_SIZE_FIELD) return { ...s, op: withSizeTyped(s.op, text) };
    if (!s.op.axes && field === 0) return { ...s, op: { ...s.op, typed: text, sizeField: false } }; // (the factor's own box: what is typed there is the factor again)
  }
  if (s.op?.kind === "scale" && s.op.axes && field >= 0 && field <= 2) { // a number typed for one axis of a scale along axes (`in_390`)
    const n = typedNumber(text);
    if (n === null) return s; // (a 0 or a negative is kept as typed and refused in words when the check is pressed, `scaleRefusal`, `in_2809`: it was dropped without a word)
    const axes: [number, number, number] = [...s.op.axes] as [number, number, number];
    axes[field] = n;
    return { ...s, op: { ...s.op, axes, axis: field as 0 | 1 | 2, value: n, typed: "" } };
  }
  if (s.repeat && !s.op) {
    // a number of the repeat that is open (the count and the spacing, or the count and the degrees); a pivot's x, y or z moves the pivot point (`in_384`)
    if (s.repeat.op.kind === "circular" && field >= 3 && field <= 5) { const n = typedLength(text); return n === null ? s : movePivot({ ...s, repeat: { ...s.repeat, chosen: `piv:${"xyz"[field - 3]}` } }, field - 3, n); }
    const pat = [...s.repeat.op.pat];
    if (field >= 0 && field < pat.length) pat[field] = text;
    const chosen = s.repeat.op.kind === "circular" ? null : field >= 0 && field < 6 ? `${field % 2 === 0 ? "cnt" : "lin"}:${"xyz"[field >> 1]}` : s.repeat.chosen ?? null; // (the arrow whose number it is)
    const { typing: _t, ...open } = s.repeat; // (a number set in its bubble ends what the keys were typing, `multi-repeat-typed-number-moves-seed`)
    return { ...s, repeat: advanceHelp({ ...open, chosen, op: { ...open.op, pat } }), ...(s.session.message === COPIES_FLAT && typedNumber(text) !== 0 ? { session: { ...s.session, message: null } } : {}) }; // (the reason goes with the number it was about)
  }
  const auto = s.op || s.tool ? null : activeOp(s); // (a tool that is on keeps its own fields: an arrow that shows for the selection does not take what is typed, `in_251`)
  if (auto && (auto.kind === "pushpull" || auto.kind === "extrude" || auto.kind === "edge")) return { ...s, op: { ...auto, auto: false, typed: text } }; // typing in the bubble of an arrow that showed up by itself
  if (s.op) return { ...s, op: { ...s.op, typed: text } };
  const t = s.tool;
  // the polygon's number of edges, tapped open and typed in its bubble (it is asked for as soon as the tool is armed, before any click, so it is taken here with no plane or point yet, `in_2808`): a whole number, 3 to 64
  if (t && t.kind === "polygon" && field === 1) {
    const digits = text.trim();
    if (!/^\d{0,2}$/.test(digits) || Number(digits || 0) > 64) return { ...s, session: { ...s.session, message: "the edges are a whole number from 3 to 64" } };
    return { ...s, tool: { ...t, typed: [t.typed[0], digits], field: 1 }, ...(digits.length === 2 && Number(digits) < 3 ? { session: { ...s.session, message: "a polygon has at least 3 edges: 3 is used" } } : {}) };
  }
  if (!t || !t.plane || !t.points.length) return s;
  if (t.kind === "gear") {
    const capped = capGearNumber(s, t, field, text, true);
    if (capped) return capped;
    return { ...s, tool: gearTyped(t, field, text) };
  }
  if (t.kind === "cam" && t.cam) return { ...s, tool: camTyped(t, field, text) };
  if (t.kind === "model" && t.model) return { ...s, tool: { ...t, model: modelTyped(t.model, field, text) } };
  const typed: [string, string] = field === 0 ? [text, t.typed[1]] : [t.typed[0], text];
  return { ...s, tool: { ...t, typed, field: (field === 0 ? 0 : 1) as 0 | 1 } };
}

/** Esc lets go in steps: the menu, then an open badge, then the tool or operation, then the selection. */
export function doEscape(s: AppState): AppState {
  if (s.building) return { ...s, building: null, tool: madeTo(s.tool, s.session), session: { ...s.session, message: "stopped: the parts made so far stay (Undo takes them back, one at a time)" } }; // (a model made a part at a time)
  if (s.menu) return { ...s, menu: null };
  if (s.fitting?.adding) { const { adding: _, ...rest } = s.fitting; return { ...s, fitting: rest }; }
  if (s.fitting?.typed !== undefined) return { ...s, fitting: { ...s.fitting, typed: undefined } };
  if (s.fitting?.pull) return { ...s, fitting: { ...s.fitting, pull: null } }; // (the arrow being pulled is let go of, nothing changes)
  if (s.fitting?.ask) return { ...s, fitting: { ...s.fitting, ask: null } };
  if (s.fitting) return s.fitting.click.selection.length ? { ...s, fitting: { ...s.fitting, click: initialClick() } } : { ...s, fitting: null, panel: null }; // (first the picked faces are let go, then the tool)
  if (s.dragSelect) return { ...s, dragSelect: false, session: { ...s.session, message: null } };
  if (s.alignGap !== undefined) return { ...s, alignGap: undefined, session: { ...s.session, message: null } }; // (the gap being typed for an alignment is given up, `multi-typed-number-after-align-pushes-faces`)
  if (s.motion) return { ...s, motion: null }; // (a joint that is being played goes back to rest)
  if (s.awaiting) return { ...s, ...(s.awaiting.mate ? { panel: s.awaiting.mate.panel } : {}), awaiting: null, alignBodies: false, session: { ...s.session, message: null } }; // (the item that waited for a selection is given up, `in_951`; "Pick again" puts its list back)
  if (s.alignBodies && !s.tool && !s.op && !s.repeat) return { ...s, alignBodies: false, offersAll: false, session: { ...s.session, message: null } }; // (the Align tool's rows for whole bodies are put away; the bodies stay selected)
  if (s.picking && !s.op) return { ...s, picking: null, session: { ...s.session, message: null } }; // (the operation that was waiting for what to click is given up, `in_464`)
  if (s.moverSphere) return cancelOrient(s); // (the mover is put back as it was, `in_421`)
  if (sectionNow(s) && !s.tool && !s.op && !s.repeat) return { ...s, session: { ...s.session, click: { ...s.session.click, selection: [] }, message: null } }; // (the plane is let go, as a tool is put away: it stays as a plane in the part, `in_394`, `in_396`)
  if ((s.tape || s.panel === "measure") && !s.tool && !s.op && !s.repeat && !s.cut) return { ...s, tape: false, panel: s.panel === "measure" ? null : s.panel, session: { ...s.session, message: null } }; // (the tape measure and its panel are put away first, `in_338`, `in_3176`)
  if (s.cut) return { ...s, cut: null, session: { ...s.session, message: null } };
  if (s.focus && !s.tool && !s.op) return { ...s, focus: null };
  if (s.box) return { ...s, box: null };
  if (s.repeat && !s.op) return doRepeatCancel(s); // (the repeat that is open is given up, as the pill's cross used to)
  if (s.op) return cancelOp(s);
  if (s.tool) return { ...s, tool: null, op: null, drag: null, gizmoHover: null, session: s.tool.kind === "trim" && s.session.message ? { ...s.session, message: null } : s.session }; // (the scissors' hint goes with the tool, `in_2818`)
  if (s.preview && !s.tool && !s.op) return { ...s, preview: null }; // (the toolpath preview is put away, `in_570`)
  if (s.panel === "history") { // (Esc closes the History list, `in_2670`)
    // the numbers of a step were open in the list, at a step the pencil went back to: Esc gives the edit up and the model goes back to the end, as it does for a step opened as an operation (`in_2689`, `change-esc-from-broken-step-pencil-leaves-model-rolled-back`: a round whose edge is gone has only its numbers, and Esc left the model rolled back with the list closed)
    const back = s.stepEdit ? doStepEnd(s) : s;
    return { ...back, panel: null, stepSel: null, stepEdit: null, deleteAsk: null, session: { ...back.session, message: null } };
  }
  if (s.sketchOn && selectionOf(s.session).length) return withSession(s, clearSelection(s.session)); // (a selection in a sketch is let go first; the next Esc leaves the sketch, `constraints-13`)
  if (s.sketchOn) { // (nothing else is open: sketch mode is left, as Exit sketch does, `in_1376`; and it is said, since Esc pressed by habit left the sketch without a word, `in_2691`, question 5 a; `in_2689`, `sw-esc-leaves-the-sketch`)
    return { ...s, sketchOn: null, session: { ...s.session, message: null } }; // (the "Sketch ended" note says it, with the way back, `in_3576`)
  }
  return withSession(s, clearSelection(s.session));
}

/** Esc on an operation that is open: what it made since it began (its steps) is taken back, and it is put away (`in_244`). */
function cancelOp(s: AppState): AppState {
  let session = s.session;
  if (s.op?.wasCmd && s.op.made) { session = takeBackLast(session); session = putBackLast(session) ?? run(session, s.op.wasCmd); } // (a move, turn or scale opened again and changed: the step it was is put back, `in_2140`; as the command it was, with the time it was done, so it is not a thing done now for Ctrl+Z, `in_2801`)
  const made = session.history.cursor;
  for (let n = 0; s.opBase !== null && session.history.cursor > s.opBase && n < 1000; n++) session = takeBackLast(session); // (at an earlier step what the operation put in is taken out of the list, not left as a step to come, `in_2006`)
  if (session.history.cursor < made) session = dropTakenBack(session); // (at the last step too: nothing to Redo and no mark on the History icon, `narrow-8`, `in_3176`)
  return { ...s, session: { ...session, message: null, conflict: null }, op: null, opBase: null, drag: null, gizmoHover: null, handleSel: null, spread: null, hoverPoint: null };
}

/**
 * Enter, a right click, or the tick: accept what is open and leave it (`in_244`). A repeat makes its copies (with none to make it just leaves); an operation takes the number typed for it or, with none, leaves
 * what its drags made as it is; a tool that has a figure under way makes it, else it is put away.
 */
/** What is selected now is given to the operation that was waiting for it: it begins if that is what it needed; else it says what is missing and goes on waiting. */
/** What the bar says while a constraint of the ring waits for its parts (`in_2691`, question 6 a): they are clicked one after another, no Shift needed. */
const ADDS_HINT = "Click what it is for, one thing after another (Esc to leave)";
const ADDS_PICKED = "{0} picked. Click the next one, or Shift-click one to take it out (Esc to leave)";
export const GROUP_MORE = "click more to group, or press Enter";
/** The bottom line while a constraint waits for its parts (`in_3181`): how they are given, or how many are picked already (also what was selected before it was chosen, so it is not a surprise when it is used). */
export function addsSaid(sc: Scene, label: string, selection: readonly Ref[]): string {
  const n = selection.filter((r, k) => { const p = sc.parts[r]; return !(p?.kind === "line" && p.twin && selection.indexOf(p.twin) >= 0 && selection.indexOf(p.twin) < k); }).length; // (a rim of two halves is one thing)
  return n ? ADDS_PICKED.replace("{0}", String(n)) : `${label}: ${ADDS_HINT}`;
}
/** The constraints of one part of a drawing (Horizontal, Vertical, Fix): chosen with several parts selected, each of which it fits alone, it is made on each (`in_2689`, `onshape-hv-multiselect-refused-with-wrong-prompt`). */
const ONE_PART: Record<string, string> = { "c:horizontal": "horizontal", "c:vertical": "vertical", "c:fixed": "fixed" };
export function eachAlone(sc: Scene, sel: readonly Ref[], entry: { id: string; of: readonly string[] }): boolean {
  const kind = ONE_PART[entry.id];
  if (!kind || sel.length < 2 || !sel.every((r) => sc.parts[r]?.origin === "drawn")) return false;
  return sel.every((r) => actionsFor(sc, [r]).some((x) => x.id === kind && x.group === "relation" && x.enabled));
}
/** A constraint that waits for its parts (`adds`) is made now from what is selected, if that is enough for it (Enter, or a click on empty space: one line under Dimension is its length); null when it is not. */
export function finishAwaiting(s: AppState, now = 0): AppState | null {
  const a = s.awaiting;
  if (!a?.adds || s.tool || s.op) return null;
  if (a.id === "select:group") return whyNotGroup(s.session) ? null : doRunAction({ ...s, awaiting: null, session: { ...s.session, message: null } }, a.id, now);
  const entry = CONSTRAINT_ENTRIES.find((e) => e.id === a.id);
  const act = entry ? resolveEntry(entry, actionsFor(sceneOf(s.session), selectionOf(s.session))) : null;
  return act?.enabled ? doRunAction({ ...s, awaiting: null, session: { ...s.session, message: null } }, a.id, now) : null;
}
/** The items that need several things selected (the booleans, glue, link): while one waits, every click adds to the selection (`in_1333`). */
const needsMany = (id: string): boolean => id.startsWith("combine:") || id === "motion:glue" || id === "motion:link" || id === "assembly:explode";
export function finishPicking(s: AppState, now = 0): AppState {
  if (!s.picking) return s;
  const r = startOp(sceneOf(s.session), selectionOf(s.session), s.picking.kind, viewAxes(s.cam), s.picking.kind === "mirror" ? { row: null } : null);
  if (!r.ok) return { ...s, picking: { ...s.picking, why: r.why }, session: { ...s.session, message: null } }; // (what it needs is in the bar, `picking.why`: said once, not twice, `sketch-offset-loses-selection`)
  return beginOp({ ...s, picking: null }, s.picking.kind, now);
}

export function doApply(s: AppState): AppState {
  if (s.awaiting?.manual && !s.op && !s.tool) return advanceSubtract(s);
  if (s.picking && !s.op && !s.tool) return finishPicking(s);
  if (s.repeat && !s.op) { // (with no copy asked for, it just leaves; numbers that make none are refused with their reason and the repeat stays open to be put right, `view-03`)
    const made = doRepeatApply(s);
    if (!made.repeat) return made;
    const v = patternValues(liveRepeat(sceneOf(s.session), s.repeat));
    return (s.repeat.op.kind === "linear" ? [0, 2, 4] : [0]).every((k) => v[k] === 1) ? doRepeatCancel(made) : made;
  }
  if (s.op) {
    const c = commitOp(s); // (what was typed or dragged is made; a refusal keeps the operation open with its reason; with nothing to make, it only leaves)
    if (c !== s) return c;
    return { ...s, op: null, drag: null, gizmoHover: null, handleSel: null };
  }
  if (s.partCut && !s.op) return cutterEnter(s);
  if (s.tool) return s.tool.kind === "solid" && s.tool.solid!.typed.some((x) => x !== "") ? doTyped(s, "Enter") : s.tool.plane && s.tool.points.length ? doTyped(s, "Enter") : { ...s, tool: null, resume: null, menu: null };
  return s;
}

/**
 * The view turns square (N, the bar's button and the ring's Normal to are this one thing, `in_2183`): to the plane of what is selected (pressed again: the back), else to the sketch plane,
 * else to the nearest of the six straight views. A plane being pulled off a face is accepted first and turned to (`in_2199`).
 */
export function squareUp(s0: AppState, now: number): AppState {
  let s = s0;
  if (s.op?.kind === "offsetplane") { const t = acceptOffsetPlane(s, now); if (!t.op) return { ...t, menu: null }; s = t; }
  const get = lookup(sceneOf(s.session));
  const planes = [...new Map(selectionOf(s.session).flatMap((r) => { const p = planeOf(get, r); return p ? [[p.ref, p] as const] : []; })).values()];
  const under = s.menu?.plane ? planeOf(get, s.menu.plane) : undefined; // (the ring opened on a surface)
  const sketchPlane = s.sketchOn ? (get(s.sketchOn.ref) as Plane | undefined) : undefined;
  const pl = planes.length === 1 ? planes[0] : under ?? planes[0] ?? (sketchPlane?.kind === "plane" ? sketchPlane : undefined);
  const closed = { ...s, menu: null };
  if (!pl) return animateTo(closed, nearestStraight(closed.cam), now);
  // (a move or a turn that is open is left as it is: the view alone turns)
  return s.op?.kind === "move" || s.op?.kind === "rotate" ? animateTo(closed, planeView(closed.cam, pl, true), now) : turnToPlane(closed, pl, true, now);
}

export function doRunAction(s0: AppState, id: string, now = 0): AppState {
  // Delete in the ring: what is selected, or, with nothing selected, the thing the right click was on (`in_1281`)
  if (id === "delete" && s0.menu?.over && !selectionOf(s0.session).length) return doDelete({ ...s0, session: { ...s0.session, click: { ...s0.session.click, selection: [s0.menu.over] } } });
  if (id.startsWith("project:")) return projectChoice(s0, id); // (a choice on Project's bar: the tool waits on, `dec_feature_project_edges`)
  if (id === PROJECT_ID) return startProject(s0);
  if (id === TEXT_ID || id === TEXT_EDIT_ID) return { ...s0, menu: null }; // (the page asks for the words first and then arms the tool, `armTextTool`, `dec_feature_text`)
  const s = s0.awaiting && !id.startsWith("why:") && !(s0.awaiting.align && id === OFFER_ALL) ? { ...s0, awaiting: null } : s0; // (another choice gives up the one that waited, `in_951`; the "⋯" of the offers is no other choice for Align, whose bubbles it opens) // i18n:ok code, not a text: check_i18n reads the quoted why-prefix above as a field
  if (id === "repeat:independent") return { ...s, menu: null, makeIndependent: true }; // (the page makes the copies: chosen with nothing selected it waited for a click, and the click that came ran nothing, `in_2689`, `multi-make-independent-flow`)
  if (id === "tool:sculpt" || id === "tool:cage" || id === "tool:slash" || id === "tool:molding" || id === "tool:carve" || id === "tool:deform" || id === "tool:meshdetail" || id === "tool:paint" || id === "tool:connect" || id === "mesh:repair" || id === "mesh:cad") return { ...s, menu: null, pageRun: id }; // (the page's own tools, not figures to draw: one chosen before its selection waited, and was then taken for a drawing tool)
  if (id === "repeat:path") return { ...s, menu: null, pageRun: id }; // (their windows are the page's: waited for a selection, nothing ran, `in_3176`)
  // a sketch begun on the round side of a body (selected): the flat plane that touches it where the pointer was last on it, else the part of it nearest the eye (`in_2400`)
  if (!s.menu?.curve && (id === "sketch:open" || /^tool:(rect|circle|polygon|line|arc|spline)$/.test(id)) && (selectionOf(s.session).length === 1 || (!selectionOf(s.session).length && !s.sketchOn && s.menu?.touch)) && !s.tool && !s.op) {
    const sc = sceneOf(s.session), face = selectionOf(s.session)[0] ?? s.menu!.touch!.face, fp = sc.parts[face];
    if (fp?.kind === "plane" && fp.origin === "body" && (fp.curved || fp.rounded)) {
      const eye = position(s.cam), mesh = (fp as { mesh?: number[] }).mesh ?? [];
      let near: Vec3 | null = null, best = Infinity;
      for (let k = 0; k + 2 < mesh.length; k += 3) { const q: Vec3 = [mesh[k]!, mesh[k + 1]!, mesh[k + 2]!]; const d = Math.hypot(q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]); if (d < best) { best = d; near = q; } }
      const point = s.menu?.touch?.face === face ? s.menu.touch.at : s.hoverPoint && s.session.hover === face ? s.hoverPoint : near;
      const made = point ? planeTouchingFace(sc, face, point) : null;
      if (!made) return { ...s, menu: null, session: { ...s.session, message: "this round surface cannot be sketched on: click a flat face, or an edge" } };
      const next = run({ ...s.session, click: { ...s.session.click, selection: [] } }, made.command);
      return doRunAction({ ...s, session: { ...next, click: { ...next.click, selection: [made.plane] } }, menu: s.menu ? { ...s.menu, touch: null, plane: made.plane } : s.menu }, id, now);
    }
  }
  // a sketch begun from the ring on a curve: the plane square to the curve at the point clicked is made, and the sketch is on it (`in_2400`)
  if (s.menu?.curve && !(s.sketchOn && !selectionOf(s.session).length) /* (not out of an open sketch with nothing selected: it stays the sketch, `in_2691`, question 4 a) */ && (id === "sketch:open" || /^tool:(rect|circle|polygon|line|arc|spline)$/.test(id)) && selectionOf(s.session).every((r) => r === s.menu!.curve!.ref)) {
    const { plane, command } = planeAcrossCurve(sceneOf(s.session), s.menu.curve);
    const made = run({ ...s.session, click: { ...s.session.click, selection: [] } }, command);
    return doRunAction({ ...s, session: { ...made, click: { ...made.click, selection: [plane] } }, menu: { ...s.menu, curve: null, plane } }, id, now);
  }
  if (id === "op:lock" && s.op) { // the lock by an operation's number (`in_2066`): its step keeps the number, or lets it go
    const wall = wallLockCommand(sceneOf(s.session), s.op); // (a wall pulled through its sketch: the lock is the circle's diameter, `dec_sketch_body_link`)
    if (wall) return withSession(s, run(s.session, wall, { watchAll: true })); // (the same way the sketch's bubble locks and sets its dimension: a step made from the sketch that cannot take it refuses, `in_2913`)
    const sc = sceneOf(s.session), step = lockStepOf(sc, s.op);
    const own = wallRelationLock(sc, s.op); // (a round wall of a body that is not linked: its lock is a diameter relation like any other, `in_2936`)
    if (own && (wallRelation(sc, s.op, true) || !step)) return withSession(s, run(s.session, own, { watchAll: true }));
    if (s.op.made && !s.op.edit && (s.op.kind === "edge" || s.op.kind === "hollow" || s.op.kind === "pushpull" || s.op.kind === "extrude")) { // (a step a drag has just made, its operation still open: it is made again with the lock, so the history keeps one command for the next drag or number to replace)
      const locked = { ...s.op, locked: !isLocked(sc, s.op) };
      const back = takeBackLast(s.session);
      const made = runOp(back, locked);
      return made && made.session.history !== back.history ? { ...withSession(s, made.session), op: locked } : s;
    }
    if (!step) return { ...s, session: { ...s.session, message: "make the step first, then its number can be locked" } };
    return withSession(s, run(s.session, { type: "setStepParams", id: step, params: { locked: isLocked(sc, s.op) ? 0 : 1 } }));
  }
  if (id.startsWith("say:")) return { ...s, session: { ...s.session, message: id.slice(4) } }; // (a dimmed row of the ⋯ list pressed: what is said, `in_541`)
  if (id.startsWith("why:")) { // a dimmed option of the menu pressed (`in_538`): it can be chosen; what it needs is said as what to select, and it runs by itself once that is selected (`in_951`)
    const find = (items: readonly { id: string; label: string; icon?: string; why: string | null; children?: readonly unknown[] }[]): { id: string; label: string; icon?: string; why: string | null } | undefined => { for (const it of items) { if (it.id === id.slice(4)) return it; const k = it.children ? find(it.children as never) : undefined; if (k) return k; } return undefined; };
    const hit = s.menu ? find(s.menu.items) : undefined;
    if (!hit?.why) return s;
    if (!/^select/i.test(hit.why)) return { ...s, menu: null, session: { ...s.session, message: `${hit.label}: ${hit.why}` } }; // (nothing to select: the ring steps aside, so the reason can be read, `in_3176`)
    return { ...s, menu: null, picking: null, awaiting: { id: hit.id, label: hit.label, icon: hit.icon ?? hit.id, why: hit.why, ...(needsMany(hit.id) ? { many: true as const } : {}), ...(hit.id.startsWith("c:") || hit.id === "select:group" || hit.id === "assembly:screw" ? { adds: true as const } : {}) }, session: { ...s.session, message: hit.id.startsWith("c:") ? addsSaid(sceneOf(s.session), hit.label, selectionOf(s.session)) : null } }; // (what to select is said once, by the bar, `in_3176`; a constraint takes its parts by clicks, one after another, and says so, `in_2691` question 6 a, `precise-dimension-tool-one-click`)
  }
  // the pencil of the ring opened (`in_1385`, `in_1387`): sketch mode begins at once on the plane under the right click, else the plane or face selected: the view square to it (cut along it only if the cut icon is on, `in_2143`), the ring staying open on the tools; with neither it says so
  if (id === "section:sketch" || (id === "sketch:open" && !s.op && !s.repeat && sectionToSketchOn(s))) { // Sketch with a cross section plane chosen (the bar's button, or the ring's pencil): the sketch is on that plane (`in_2704`)
    if (s.op || s.repeat) return { ...s, session: { ...s.session, message: "finish or cancel what is open first" } };
    const on = onSectionSketchPlane({ ...s, tool: null });
    if (!on) return { ...s, session: { ...s.session, message: "click a cross section plane's edge, then Sketch on this plane" } };
    return doRunAction(on, "sketch:open", now);
  }
  if (id === "sketch:open") {
    const get = lookup(sceneOf(s.session));
    const into = !s.op && !s.repeat ? otherSketch(s) : null;
    if (into) { const opened = doSketchEdit({ ...s, menu: null, tool: null }, into.id, now); if (opened.sketchOn?.edit) return { ...opened, menu: s.menu }; } // (part of one sketch selected: the pencil goes into that sketch, as a drawing tool does, `in_2021`)
    const sketchIds = new Set(selectionOf(s.session).map((r) => sceneOf(s.session).parts[r]).filter((p) => p?.origin === "drawn" && p.sketch).map((p) => p!.sketch));
    if (sketchIds.size > 1) return { ...s, session: { ...s.session, message: "the selection spans several sketches: select one sketch's parts to edit" } };
    const sel = selectionOf(s.session).map((r) => planeOf(get, r)).find((p) => p);
    // a plane that is selected (the Offset plane just made) is the one sketched on, as for a sketch tool chosen from the ring (`sketchPlane`): the surface the right click was on is only the choice when no plane is selected (`in_2201`: the sketch went on the face behind the plane that had just been made)
    // (a selected world plane gives way to the face of a body or the drawn plane the right click was on, as in `sketchPlane`, `in_2689`, `change-z-view-key-leaves-ground-plane-selected-sketch-lands-on-it`)
    const under = s.menu?.plane ? planeOf(get, s.menu.plane) : null;
    const pl = selectionOf(s.session).length === 1 && sel && !worldGivesWay(sel, under) ? sel : s.menu?.plane ? under : sel ?? null;
    // a sketch that is open, with nothing selected, stays the sketch: the ring's Sketch goes on in it wherever the right click landed (`in_2691`, question 4 a; `in_2689`, `sw-ring-sketch-closes-open-sketch`,
    // `precise-ring-offbody-closes-sketch`: it was closed for a new one on the ground plane, and a circle landed 6 mm under the face). A plane selected on purpose still leaves it.
    if (s.sketchOn && !selectionOf(s.session).length && !s.op && !s.repeat) return s;
    if (s.sketchOn?.edit && !s.op && !s.repeat && (!pl || pl.ref === s.sketchOn.ref || !sel || sel.ref === s.sketchOn.ref)) return s; // (`in_2901`: with a plane chosen only by where the right click landed (a face of the body behind the sketch) and what is selected on the sketch's own plane or nothing of a plane, the pencil still goes on in the sketch that is open: it was made a new sketch on that face, which left the opened sketch's figures dashed and without their bubbles) // (a sketch opened again is open already: the pencil goes on in it, the ring staying open on the tools; it was made a new sketch of the plane, which put the opened one away and hid the figures an extrusion had used, `in_2640`)
    if (!pl) return { ...s, session: { ...s.session, message: "select a plane or a face, or right-click on one, to sketch on" } };
    const on = turnToPlane({ ...s, session: { ...s.session, click: { ...s.session.click, selection: [pl.ref] }, message: null } }, pl, false, now);
    return on; // (the view is cut only when the cut icon has been turned on, `in_2143`)
  }
  // the eye (`in_1387`): one thing. In sketch mode it turns the cut along the plane on and off; otherwise it puts a cross section plane on what is selected
  if (id === "view:eye") {
    // something selected: the cross section goes on it, sketch mode or not (`in_2397`: it does not disturb the sketch; the bar's cut icon is the sketch's own cut); nothing selected while sketching: the sketch's cut is turned
    if (s.sketchOn && !selectionOf(s.session).length) return { ...s, menu: null, sketchOn: s.sketchOn.off ? (({ off: _off, ...rest }) => rest)(s.sketchOn) : { ...s.sketchOn, off: true } };
    return doPlaneNew({ ...s, menu: null }, true);
  }
  const closed = { ...s, menu: null };
  if (id === "normalTo") return squareUp(s, now);
  if (id === "select:similar") return doSimilar(closed);
  if (id === "select:surface") return doSameSurface(closed);
  if (id === "select:group") return doGroup(closed);
  if (id === "select:drag") return { ...closed, dragSelect: !s.dragSelect, session: { ...closed.session, message: null } }; // (a finger's drag select, `in_1281`; the bar's words say what to do, once, `in_2814`)
  if (id === "select:bodies") return doSelectBodies(closed);
  if (id === "undo") return doUndo(closed); // (undo, redo and delete are the Actions of the ring, `in_538`)
  if (id === "redo") return doRedo(closed);
  if (id === "select:faces" || id === "select:edges" || id === "select:vertices") return doSelectAll(closed, id.slice(7) as "faces" | "edges" | "vertices");
  if (id === "c:fixed" && selectionOf(closed.session).some((r) => sceneOf(closed.session).parts[r]?.kind === "body")) return doRunAction(closed, "body:fixed", now); // (Fix on a body, `in_2108`)
  if (id.startsWith("body:hard:")) { // the mark of a hard body pressed: it is soft again (`in_476`)
    const sc = sceneOf(closed.session);
    const p = sc.parts[id.slice(10) as never] as { kind?: string; id?: string } | undefined;
    return p?.kind === "body" && p.id ? { ...closed, session: { ...run(closed.session, { type: "setHard", body: p.id, on: false }), message: null } } : closed;
  }
  if (id === "body:hard") { // a body made hard or soft (`in_473`): all the bodies selected, to hard unless every one already is
    const sc = sceneOf(closed.session);
    const bodies = selectionOf(closed.session).filter((r) => sc.parts[r]?.kind === "body" && !!(sc.parts[r] as { id?: string }).id);
    if (!bodies.length) return { ...closed, session: { ...closed.session, message: "select a body" } };
    const on = !bodies.every((r) => isHard(sc, r));
    const session = run(closed.session, { type: "batch", commands: bodies.map((r): Command => ({ type: "setHard", body: (sc.parts[r] as { id: string }).id, on })) });
    return { ...closed, session: { ...session, message: on ? (bodies.length === 1 ? "hard: this body will not go into other hard bodies when moved by hand" : "hard: these bodies will not go into other hard bodies when moved by hand") : null } };
  }
  if (id === "body:fixed") { // a body made fixed or free (`in_1049`): all the bodies selected, to fixed unless every one already is
    const sc = sceneOf(closed.session);
    const bodies = selectionOf(closed.session).filter((r) => sc.parts[r]?.kind === "body" && !!(sc.parts[r] as { id?: string }).id);
    if (!bodies.length) return { ...closed, session: { ...closed.session, message: "select a body" } };
    const on = !bodies.every((r) => isFixed(sc, r));
    const session = run(closed.session, { type: "batch", commands: bodies.map((r): Command => ({ type: "setFixed", body: (sc.parts[r] as { id: string }).id, on })) });
    return { ...closed, session: { ...session, message: on ? (bodies.length === 1 ? "fixed: this body stays where it is when a moving body pushes on it" : "fixed: these bodies stay where they are when a moving body pushes on them") : null } };
  }
  if (id === "split:screen") return splitPart(s);
  if (id === "hard:clearance") { // the clearance of the whole model, round a few values (`in_473`)
    const sc = sceneOf(closed.session);
    const steps = units.system === "in" ? [0, 0.005, 0.01, 0.015, 0.02, 0.04].map((v) => lengthIn(v)) : [0, 0.1, 0.2, 0.3, 0.5, 1]; // (the same few small values, in the number system in use, `in_677`)
    const now = sc.clearance ?? 0;
    const next = steps.find((v) => v > now + 1e-9) ?? 0;
    const ran = run(closed.session, { type: "setClearance", value: next });
    const shown = lengthSetWithUnit(next); // (a value the app sets: never coarser than Standard, or three presses would all say "clearance 0 mm" with Decimals at 0)
    return { ...closed, session: { ...ran, message: `clearance ${shown}: the gap kept between fitted parts (press again to step it)` } };
  }
  if (id === "combine:parts") return doCutBegin(closed);
  if (id === "combine:subtract" || id === "combine:intersect") return openBoolean(closed, id.slice(8) as "subtract" | "intersect");
  if (id === "combine:add") return openBoolean(closed, "add");
  if (id === "select:ungroup") return doUngroup(closed);
  if (id === "mover:idle") return { ...orientApply(s), handleSel: null, session: { ...s.session, message: null } }; // (the orient mode left unused ends, and the orb stays where it is, `in_3499`)
  if (id === "mover:orient") { // the icon on the orb, from turning: the mover itself is oriented, as a click on the orb began it (`in_2020`)
    const mover = s.op ?? activeOp(s);
    if (!mover || !hasOrb(mover.kind) || (mover.kind === "scale" && !scalesBody(mover))) return s; // (a drawn figure's scale has no orb: it is about the figure's middle)
    if (mover.target === "sheet") return { ...s, menu: null, op: null, moverSphere: true, handleSel: null, lockAxes: [], session: { ...s.session, message: "click a corner, edge or face to put the plane there (the sphere again to stop)" } }; // (a cross section plane: the plane is put on what is clicked, `in_2368`)
    const op0: Op = s.op ?? { ...mover, auto: false };
    if (s.moverSphere && op0.kind === "scale") return { ...orientApply(s), menu: null, handleSel: null }; // (the bar's "Picked point" pressed while a point is being picked: the point stays as placed, as a click on the orb does)
    return { ...s, menu: null, moverSphere: true, moverWas: { pivot: op0.pivot, ...(op0.frame ? { frame: op0.frame } : {}), ...(op0.frameKept ? { frameKept: op0.frameKept } : {}) }, op: op0, handleSel: null, lockAxes: [], ...(op0.kind === "scale" ? { session: { ...s.session, message: SCALE_POINT_WORDS.picking } } : {}) };
  }
  if (id === "mover:middle") { // Scale about the middle again (`in_2705` point 8): the point that was picked is let go, and the picking with it
    if (!scalesBody(s.op)) return s;
    return { ...s, menu: null, moverSphere: false, moverWas: null, handleSel: null, op: aboutMiddle(sceneOf(s.session), s.op), session: { ...s.session, message: SCALE_POINT_WORDS.toMiddle } };
  }
  if (id === "mover:move") { const a = s.moverSphere ? orientApply(s) : s; return a.op?.kind === "move" ? { ...a, menu: null } : doBegin(a, "move", now); } // (a move that is open stays open: beginning it again would put it away) // (and round again: the orientation is kept, and the arrows move the body)
  if (id === "hollow:invert" && s.op?.kind === "hollow" && s.op.hollowMode && s.op.hollowMode !== "closed") return { ...s, op: { ...s.op, hollowMode: s.op.hollowMode === "keep" ? "open" : "keep" }, session: { ...s.session, message: null } };
  if (id === "view:section") return doPlaneNew(closed, true);
  if (id === "section:cut") { // the plane chosen cuts the view or not (the button of the bottom bar, `in_2670`)
    // (none chosen and one plane cutting: that one, the button of the bar while nothing is selected, `in_2689`, `onshape-section-no-off-switch`)
    const cutting = selectionOf(s.session).length ? [] : Object.values(sceneOf(s.session).parts).filter((p) => p.kind === "plane" && !!p.section && !!p.cut && p.extent !== undefined);
    const now = sectionNow(s) ?? (cutting.length === 1 ? { ref: cutting[0]!.ref } : null), part = now ? sceneOf(s.session).parts[now.ref] : undefined;
    if (!now || part?.kind !== "plane") return s;
    return { ...s, session: run(s.session, { type: "placePlane", ref: now.ref, at: part.at, u: part.u, v: part.v, cut: !part.cut }) };
  }
  if (id === "world:toggle") return { ...closed, worldHidden: !s.worldHidden };
  if (id.startsWith("body:play:")) return doBodyPlay(closed, id.slice(10) as Ref); // (the play button on a body that is hooked up to an animation, `in_876`)
  if (id.startsWith("body:sketch:")) { const st = id.slice(12); return { ...closed, showSketch: s.showSketch === st ? null : st }; } // (the pencil on a body: the sketch it was made from is shown, or put away again, `in_1954`)
  if (id.startsWith("body:eye:")) return doBodyEye(closed, id.slice(9) as Ref); // (the eye on a body, `dec_hidden_bodies`)
  if (id === "view:showhidden") return doBodiesAction(closed, "bodies:show");
  if (id.startsWith("view:hideSketch:")) { // the Hide eye of the bottom line, for a sketch that is selected: hidden at once, and let go of, or its selection would show it still (`in_2963`)
    if (s.partCut?.id === id.slice(16)) return { ...s, menu: null, session: { ...s.session, message: "That cut is open, so it stays shown. Exit it, then hide it" } };
    const hid = withSession({ ...closed, showSketch: null, peekSketch: null }, { ...run(s.session, { type: "sketchEyes", set: { [id.slice(16)]: false } }), message: null });
    return { ...withSession(hid, clearSelection(hid.session)), justHid: { sketch: id.slice(16) } };
  }
  if (id === "view:unhide") { // the Show button that stands where Hide was, until something else is selected (`in_2967`)
    const h = s.justHid;
    if (!h) return closed;
    if (h.bodies) return { ...doHideBodies(closed, h.bodies, false), justHid: null };
    const back = withSession({ ...closed, showSketch: null, peekSketch: null }, { ...run(s.session, { type: "sketchEyes", set: { [h.sketch!]: true } }), message: null });
    return { ...back, justHid: null };
  }
  if (id.startsWith("colour:")) { // the selected bodies are given a colour of their own, or the usual grey (`dec_body_colours`, `in_3036`)
    const sc = sceneOf(s.session), refs = selectedBodies(sc, selectionOf(s.session));
    if (!refs.length) return { ...closed, session: { ...s.session, message: "select a body to colour" } };
    const hex = id === "colour:usual" ? null : `#${id.slice(7)}`;
    return withSession({ ...closed, menu: null }, { ...run(s.session, { type: "colorBodies", refs, color: hex }), message: hex ? "coloured: Colour, Usual grey takes it back" : "back to the usual grey" });
  }
  if (id.startsWith("gloss:")) { // the selected bodies are made matte or glossy, in a hundred steps, or usual again (`dec_look_controls`)
    const sc = sceneOf(s.session), refs = selectedBodies(sc, selectionOf(s.session));
    if (!refs.length) return { ...closed, session: { ...s.session, message: "select a body first" } };
    const gloss = id === "gloss:usual" ? null : Number(id.slice(6)) / 100;
    return withSession({ ...closed, menu: null }, { ...run(s.session, { type: "glossBodies", refs, gloss }), message: gloss === null ? "back to the usual finish" : "finish changed: Ctrl+Z takes it back" });
  }
  if (id.startsWith("glass:")) { // glass keeps the colour the body has and lets the light through; clear glass has none (`dec_body_colours`, `in_3040`)
    const sc = sceneOf(s.session), refs = selectedBodies(sc, selectionOf(s.session));
    if (!refs.length) return { ...closed, session: { ...s.session, message: "select a body first" } };
    const kind = id.slice(6), glass = kind === "tint" || kind === "clear" ? kind : null;
    return withSession({ ...closed, menu: null }, { ...run(s.session, { type: "glassBodies", refs, glass }), message: glass === "clear" ? "clear glass: Solid again takes it back" : glass ? "tinted glass: Solid again takes it back" : "solid again" });
  }
  if (id === "view:hide") { // the selected bodies are hidden (the eye of a body is in the View menu, `in_697`)
    const sc = sceneOf(s.session);
    const under = s.menu?.over && !selectionOf(s.session).length && sc.parts[s.menu.over]?.origin === "body" ? [s.menu.over] : []; // (nothing selected: the body the right click was on, as Copy takes it, `view-13`, `in_4151`)
    const refs = selectedBodies(sc, [...selectionOf(s.session), ...under]);
    if (refs.length) return { ...doHideBodies(closed, refs, true), justHid: { bodies: refs } };
    return Object.values(sc.parts).some((p) => p.kind === "body") ? waitFor(closed, "view:hide", "Hide body", "eyeOff", "select a body to hide") : { ...closed, session: { ...s.session, message: "no bodies yet" } };
  }
  if (id === "fit:tool") return s.panel === "fits" ? { ...closed, panel: null } : { ...closed, panel: "fits", tape: false };
  if (id === "view:triangles") return { ...closed, triangles: !s.triangles };
  if (id === "view:wireframe") return { ...closed, wireframe: !s.wireframe, session: { ...closed.session, message: s.wireframe ? "solid view" : "wireframe view: the faces of bodies are not drawn, to see what is inside" } };
  if (id === "tape:measure") return { ...closed, tape: !s.tape, panel: s.tape ? (s.panel === "measure" ? null : s.panel) : "measure", session: { ...closed.session, message: s.tape ? "tape measure off" : "tape measure on: select a face, or two (Shift adds the second), to see what they are to each other" } };
  if (id.startsWith("mate:stand:")) { // a mate is made standing (it puts itself back after a change) or not (`in_321`)
    const rel = sceneOf(s.session).relations.find((r) => r.id === id.slice(11));
    if (!rel?.params) return closed;
    const on = (rel.params.stand ?? 0) === 1;
    const next = run(s.session, { type: "batch", commands: [{ type: "removeRelation", id: rel.id }, { type: "addRelation", relation: { ...rel, params: { ...rel.params, stand: on ? 0 : 1 } } }] });
    return { ...closed, session: next.message ? next : { ...next, message: on ? "the mate is placed once: it no longer puts itself back" : "the mate is standing: it puts itself back after a change" } };
  }
  if (id.startsWith("mate:reapply:")) { // the mark of a mate that is not true was clicked: just that one is put back
    const back = putMatesBack(sceneOf(s.session), id.slice(13));
    if (!back) return { ...closed, session: { ...s.session, message: "that mate is true, or its faces are not found" } };
    const next = run(s.session, back.command);
    return { ...closed, session: next.message ? next : { ...next, message: "the mate was put back" } };
  }
  if (id === "step:suppress") { // the keyboard action (`dec_feature_history_rows`, `in_2704`): the step chosen in the History list is suppressed, or unsuppressed, as by the icon on its row
    if (!s.stepSel || !sceneOf(s.session).steps.some((x) => x.id === s.stepSel)) return { ...closed, session: { ...s.session, message: SUPPRESS_WORDS.nothing } };
    return doSuppress(closed, s.stepSel);
  }
  if (id === "construction:toggle") { // Construction (`dec_feature_construction_geometry`, `in_2704`): the switch of the drawing tool that is on, else what is selected made construction or ordinary again
    if (s.tool && drawsConstruction(s.tool.kind)) {
      const { construction: was, ...rest } = s.tool;
      return { ...closed, tool: was ? rest : { ...rest, construction: true }, session: { ...s.session, message: was ? "Construction is off: ordinary lines are drawn" : "Construction is on: what is drawn now is dashed, for reference, and is never part of a profile" } };
    }
    if (s.tool || s.op || s.repeat) return closed; // (another tool or an operation is open: it is not a time to change lines)
    const made = constructionCommand(sceneOf(s.session), selectionOf(s.session));
    if (!made) return { ...closed, session: { ...s.session, message: CONSTRUCTION_WORDS.nothing } };
    const next = run(s.session, made.command);
    return next.message ? { ...closed, session: next } : { ...closed, session: { ...next, click: { ...next.click, selection: made.refs.filter((r) => r in sceneOf(next).parts) } } }; // (the lines stay selected: a closed figure made construction has no face to stay selected)
  }
  if (id === "view:cuts") return { ...closed, showCuts: !s.showCuts }; // (View: the tools of the cuts as ghost bodies, `dec_cut_tools`)
  if (id.startsWith("cut:both:")) { // a cut goes through both ways from its plane, or one way again (`dec_cut_tools`, `in_1348`)
    const st = sceneOf(s.session).steps.find((x) => x.id === id.slice(9));
    return st ? withSession(closed, run(s.session, { type: "setStepParams", id: st.id, params: { both: Number(st.params.both ?? 0) === 1 ? 0 : 1 } })) : closed;
  }
  if (id === "view:applied") return { ...closed, hideApplied: !s.hideApplied }; // (the green "⋯" among the bubbles, `in_3499`)
  if (id === "view:constraints") return { ...closed, showAllConstraints: !s.showAllConstraints }; // (View: every constraint of the whole world, `in_1157`)
  if (id.startsWith("body:constraints:")) { const r = id.slice(17) as Ref; return { ...closed, bodyConstraints: s.bodyConstraints.includes(r) ? s.bodyConstraints.filter((x) => x !== r) : [...s.bodyConstraints, r] }; } // (the half eye, half lock icon on a body: all the constraints that have to do with it, `in_1157`)
  if (id.startsWith("tool:disc:")) return beginTool(closed, "cam", now, s.menu?.plane ?? null, "gear", "disc", id.slice(10) as CamLaw); // (a disc cam of this law, `dec_spline_and_cams`)
  if (id === "tool:geneva:assembled" || id === "tool:geneva:model") return beginTool(closed, "cam", now, s.menu?.plane ?? null, "gear", "geneva", undefined, id === "tool:geneva:model" ? "model" : "assembled"); // (a Geneva drive drawn in place, as a sketch or as bodies, `dec_geneva`)
  if (id === "tool:eccentric" || id === "tool:snail" || id === "tool:ratchet" || id === "tool:geneva" || id === "tool:linear") return beginTool(closed, "cam", now, s.menu?.plane ?? null, "gear", id === "tool:snail" ? "snail" : id === "tool:ratchet" ? "ratchet" : id === "tool:geneva" ? "geneva" : id === "tool:linear" ? "linear" : "eccentric"); // (an eccentric cam and a snail cam, `dec_spline_and_cams`)
  if (id === "tool:worm" || id === "tool:wormwheel") return beginTool(closed, "gear", now, s.menu?.plane ?? null, id === "tool:worm" ? "worm" : "wormwheel"); // (a worm, and the wheel for one, `in_608`)
  if (id === "tool:spiral") return beginTool(closed, "gear", now, s.menu?.plane ?? null, "spiral"); // (a spiral bevel gear, `dec_spiral_bevel_gears`)
  if (id === "tool:hypoid") { // a hypoid spiral bevel gear: the spiral tool with the offset field already holding a usual offset (3 mm; the tool refuses one too large for the gear, `in_1129`)
    const r = beginTool(closed, "gear", now, s.menu?.plane ?? null, "spiral");
    const g = r.tool?.gear;
    if (!r.tool || !g) return r;
    const i = gearFields(g).findIndex((f) => f.key === "hypoid");
    const typed = [...g.typed]; while (typed.length <= i) typed.push("");
    if (i >= 0) typed[i] = lengthTypedText(3);
    return { ...r, tool: { ...r.tool, gear: { ...g, typed } } };
  }
  if (id === "tool:face") return beginTool(closed, "gear", now, s.menu?.plane ?? null, "face"); // (a face gear, `dec_crown_gear_set`)
  if (id === "tool:crown") return beginTool(closed, "gear", now, s.menu?.plane ?? null, "crown"); // (a crown gear, `dec_crown_gears`)
  if (id === "tool:bevel") return beginTool(closed, "gear", now, s.menu?.plane ?? null, "bevel"); // (a straight bevel gear, an approximation, `in_735`)
  if (id.startsWith("model:")) return beginTool(closed, "model", now, s.menu?.plane ?? null, "gear", undefined, undefined, undefined, id.slice(6) as ModelKind); // (a gear assembly model: the first click is its middle, `dec_gear_models`)
  if (id === "tool:planetary") return beginTool(closed, "gear", now, s.menu?.plane ?? null, "planetary"); // (a planetary gear set, `dec_planetary_gears`)
  if (id === "tool:ring") return beginTool(closed, "gear", now, s.menu?.plane ?? null, "ring"); // (a gear with its teeth pointing in)
  if (id === "tool:rack") return beginTool(closed, "gear", now, s.menu?.plane ?? null, "rack");
  if (id === "tool:clock" || id === "tool:clockring" || id === "tool:clockrack") return beginTool(closed, "gear", now, s.menu?.plane ?? null, id === "tool:clock" ? "clock" : id === "tool:clockring" ? "clockring" : "clockrack"); // (a cycloidal clock gear, `in_585`)
  if (id === "tool:sprocket" || id === "tool:isosprocket") return beginTool(closed, "gear", now, s.menu?.plane ?? null, id === "tool:sprocket" ? "sprocket" : "isosprocket"); // (a roller chain sprocket, `in_584`)
  if (id === "tool:gt2" || id === "tool:gt3" || id === "tool:htd5" || id === "tool:htd8") return beginTool(closed, "gear", now, s.menu?.plane ?? null, id === "tool:gt2" ? "gt2" : id === "tool:gt3" ? "gt3" : id === "tool:htd8" ? "htd8" : "htd5"); // (a timing pulley, `in_583`)
  if (id === "keyway:meshshaft" || id === "keyway:meshbore") { // a mesh on a bore makes the shaft that fits it, a mesh on a shaft makes the bore (the hub) that fits it (`dec_keyway_maker`, `in_1298`, `in_2115`)
    const sc = sceneOf(s.session), want = id === "keyway:meshshaft" ? "hole" : "shaft", rec = selectionOf(s.session).map((r) => keywayOf(sc, r)).find((k) => !!k && k.role === want);
    if (!rec) return { ...closed, session: { ...s.session, message: want === "hole" ? "select a keyed bore made with the keyway maker first" : "select a keyed shaft made with the keyway maker first" } };
    for (const r of selectionOf(s.session)) { // (a round body selected too: the keyway is cut into it at once: the hole's shape into a rod, the shaft's into a body, `in_1287`)
      const got = cutFillOf(sc, r);
      if (typeof got === "string" || got.cut.host === rec.host || (rec.role === "hole" && got.cut.bore > 0)) continue;
      const conv = meshConvert(meshTool(rec), rec, got);
      if (conv) return { ...closed, tool: conv, op: null };
    }
    return { ...closed, tool: meshTool(rec), op: null };
  }
  if (id === "keyway:key") { // the key of a keyed hole or shaft, as a body of its own (`in_1298`)
    const sc = sceneOf(s.session), rec = selectionOf(s.session).map((r) => keywayOf(sc, r)).find((k) => !!k);
    if (!rec) return { ...closed, session: { ...s.session, message: "select a keyed hole or a keyed shaft made with the keyway maker first" } };
    const tool = keyTool(rec);
    return typeof tool === "string" ? { ...closed, session: { ...s.session, message: tool } } : { ...closed, tool, op: null };
  }
  if (id === "gear:mesh" || id === "gear:meshrack" || id === "gear:meshring") { // a gear, a rack or a ring round it, that meshes with the one selected (`in_579`, `in_686`)
    const sc = sceneOf(s.session);
    const rec = selectionOf(s.session).map((r) => gearOfSelection(sc, r)).find((g) => !!g);
    return rec ? { ...closed, tool: meshGearTool(rec, id === "gear:meshrack", id === "gear:meshring"), op: null } : { ...closed, session: { ...s.session, message: "select a gear first" } };
  }
  if (id === "motion:pivot") return doMakeTurn(closed); // (any body made to turn about an axis of its own, `in_912`)
  if (id === "motion:unpivot") return doStopTurning(closed);
  if (id === "motion:align") return startAlign(closed); // (the Align tool: two clicks, or the rows of the whole bodies selected, `dec_body_alignment`)
  if (id === MATES_ID) return { ...closed, panel: "constraints" }; // (the mates are rows of the Constraints list, named by their kind and their two bodies, `dec_feature_assembly_aids`)
  if (id === ISOLATE_ID) { // (nothing selected: the body the right click was on is the one kept in view, as Copy takes it, and nothing is left selected, `view-13`, `in_4151`)
    const over = s.menu?.over;
    if (!over || selectionOf(s.session).length || isolatedNow(s).length || sceneOf(s.session).parts[over]?.origin !== "body") return doIsolate(closed);
    const done = doIsolate({ ...closed, session: { ...closed.session, click: { ...closed.session.click, selection: [over] } } });
    return { ...done, session: { ...done.session, click: { ...done.session.click, selection: [] } } };
  }
  if (id === EXPLODE_ID) return doExplode(closed);
  if (id === REASSEMBLE_ID) return doReassemble(closed);
  if (id === ROOM_ID) return doMakingRoom(closed);
  if (id === SCREW_ID) return doScrewIn(closed);
  if (id === "motion:glue") return doGlue(closed);
  if (id === "motion:unglue") return doUnglue(closed);
  if (id === "motion:link") return doLink(closed); // (a ratio between two joints, `in_838`)
  if (id === "cam:follow") return doCamFollow(closed); // (the rod that rides the cam, `dec_mechanism_motion` stage 3)
  if (id === "motion:play") return doMotionPlay(closed); // (the joint of the selected body played, `dec_mechanism_motion`)
  if (id === "cam:edit") { // the numbers of the cam or the ratchet that is selected, in the number box (`in_768`)
    const sc = sceneOf(s.session);
    const rec = selectionOf(s.session).map((r) => gearOfPart(sc, r)).find((g) => !!g?.spec.cam);
    return rec ? { ...closed, tool: editCamTool(rec), op: null } : { ...closed, session: { ...s.session, message: "select a cam or a ratchet first" } };
  }
  if (id === "gear:helix") { // the number box of the selected gear, at its Helix field (`in_693`: the helix is a number of every plain gear, 0 for none)
    const sc = sceneOf(s.session);
    const rec = selectionOf(s.session).map((r) => gearOfSelection(sc, r)).find((g) => !!g);
    if (!rec) return { ...closed, session: { ...s.session, message: "select a gear first" } };
    if (!canHelix(rec.spec)) return { ...closed, session: { ...s.session, message: "a helix goes on a plain gear only, not a pulley, sprocket, clock gear or worm" } };
    const open = editGearTool(rec, "helix");
    const at = gearFields(open.gear!).findIndex((f) => f.key === "helix");
    return { ...closed, tool: rec.spec.helix === undefined && at >= 0 ? gearTyped(open, at, "15") : open, op: null }; // (a gear with no helix is given 15 degrees at once, and the box opens on the number, `in_771`)
  }
  if (id === "gear:edit") { // the numbers of the gear that is selected, in the number box (`in_577`); a gear of a planetary set opens the whole set (`dec_planetary_gears`)
    const sc = sceneOf(s.session);
    const set = selectionOf(s.session).map((r) => planetaryOfPart(sc, r)).find((p) => !!p);
    if (set) return { ...closed, tool: editPlanetaryTool(set), op: null };
    const rec = selectionOf(s.session).map((r) => gearOfSelection(sc, r)).find((g) => !!g);
    return rec ? { ...closed, tool: rec.spec.cam ? editCamTool(rec) : editGearTool(rec), op: null } : { ...closed, session: { ...s.session, message: "select a gear first" } };
  }
  if (id.startsWith("solid:")) {
    const armed = beginTool({ ...closed, tool: null }, "solid", now, s.menu?.plane ?? null);
    return armed.tool ? { ...armed, tool: { ...armed.tool, solid: armedSolid(id.slice(6) as SolidShape) } } : armed;
  }
  if (id.startsWith("tool:")) return beginTool(closed, id.slice(5) as ToolKind, now, s.menu?.plane ?? null);
  if (s.repeat && (id === "op:linear" || id === "op:circular") && !s.repeat.op.editStep && !s.repeat.op.editPattern) return doRepeatSwitch(closed, id === "op:linear" ? "linear" : "circular"); // (a repeat that is open changes kind, `in_382`)
  if (id === "op:copy" || id === "clipboard:copy") return doCopyCapture(closed, s.menu?.over ?? null);
  if (id === "clipboard:paste") return doPaste(closed);
  if (id === "op:linear" || id === "op:circular") return doRepeatBegin(closed, id.slice(3) as "linear" | "circular");
  if (id.startsWith("op:")) {
    const kind = id.slice(3) as OpKind, over = s.menu?.over;
    // nothing selected and the right click was on a part this can start from: it is that one, not asked for again (`solids-right-click-does-not-take-the-face`)
    if (!selectionOf(s.session).length && over && startOp(sceneOf(s.session), [over], kind, viewAxes(s.cam)).ok) return beginOp({ ...closed, session: { ...closed.session, click: { ...closed.session.click, selection: [over] } } }, kind, now, s.menu?.plane ?? null);
    return beginOp(closed, kind, now, s.menu?.plane ?? null);
  }
  if (id === OFFER_ALL) return { ...s, offersAll: !s.offersAll }; // (the "⋯" of the offers: everything that fits the selection, `in_1926`)
  if (id.startsWith("recent:")) { // (an offer made for a part just drawn or moved: nothing need be selected, `in_1917`)
    const cmd = recentCommand(sceneOf(s.session), id, nearTolMm(s.cam), seenIn(s.cam, sceneOf(s.session), { w: 800, h: 600 }));
    return cmd ? { ...withSession(s, run(s.session, cmd)), menu: null } : closed;
  }
  if (id.startsWith("near:")) {
    const cmd = nearCommand(sceneOf(s.session), selectionOf(s.session), id, nearTolMm(s.cam), seenIn(s.cam, sceneOf(s.session), { w: 800, h: 600 }));
    return cmd ? { ...withSession(s, run(s.session, cmd)), menu: null } : closed;
  }
  // (an alignment whose lock is made stays remembered while its body is selected: its padlock hides by itself, the mate being made (`suggest.ts` `lockOffers`), and is there again when the lock is undone)
  if (id === LOCK_ALL) { // "Lock all" (`dec_body_alignment` section 4, rule 2): every alignment that is held and can be kept, kept at once, as one change; one that was not made, refused or held by something, keeps its own padlock, where its reason is said
    const cmd = lockAllCommand(sceneOf(s.session), s.aligned);
    return cmd ? { ...withSession(s, run(s.session, cmd)), menu: null } : closed;
  }
  if (id.startsWith("align:lock:")) { // the second stage of an alignment's bubble, its padlock (`dec_body_alignment` section 4): the mate that keeps what was applied, made where the faces stand; it is then the mate's own bubble
    const e = s.aligned.find((x) => lockId(x) === id); // (by its own name, not its place in a list that may have shrunk since the bubble was drawn)
    const cmd = e ? lockCommand(sceneOf(s.session), e) : null;
    return cmd ? { ...withSession(s, run(s.session, cmd)), menu: null } : closed;
  }
  if (id.startsWith("align:")) { // the first stage: a row of the table of alignments made true for what is selected, as move and turn steps; nothing is kept (`dec_body_alignment`, `in_2662`). What was applied is remembered while the body stays selected, for its padlock
    const sc = sceneOf(s.session), sel = selectionOf(s.session), pair = alignPair(sc, sel);
    const held = pair && !sel.every((r) => sc.parts[r]?.kind === "body") ? alignedAfter(sc, s.aligned, id.slice(6), pair[0], pair[1]) : null;
    const done = run(s.session, alignSelected(sc, sel, id.slice(6), s.aligned));
    return { ...withSession(s, done), menu: null, ...(held && done.history !== s.session.history ? { aligned: held } : {}) };
  }
  const acts = actionsFor(sceneOf(s.session), selectionOf(s.session));
  const entry = CONSTRAINT_ENTRIES.find((e) => e.id === id); // (an entry of the constraints list stands for the action the selection fits, `in_975`)
  const a = entry ? resolveEntry(entry, acts) : acts.find((x) => x.id === id);
  if (!a && entry && eachAlone(sceneOf(s.session), selectionOf(s.session), entry)) {
    // several lines (or points) selected and a constraint of one part chosen: it is made on each, as one step (`in_2689`, `onshape-hv-multiselect-refused-with-wrong-prompt`). Each is tried in turn, so one the others already
    // make true is left out and said (`constraints-09`), and the names the rest are given do not collide
    let trial = s.session, left = 0;
    const commands: Command[] = [];
    for (const r of selectionOf(s.session)) {
      const one = resolveEntry(entry, actionsFor(sceneOf(trial), [r]));
      const c = one?.enabled ? one.run() : null;
      const t = c ? run(trial, c) : null;
      if (!c || !t || t.message || t.history === trial.history) { left++; continue; }
      trial = t;
      commands.push(c);
    }
    if (!commands.length) return { ...closed, session: { ...s.session, message: `${entry.label}: that is already true of everything selected, so nothing was added` } };
    const made = run(s.session, commands.length === 1 ? commands[0]! : { type: "batch", commands });
    return { ...withSession(s, made.message || !left ? made : { ...made, message: `${entry.label} made on ${commands.length} of ${commands.length + left}: the rest already were or could not be` }), menu: null };
  }
  if (!a || !a.enabled) return closed;
  const done = run(s.session, a.run());
  return { ...withSession(s, a.id.startsWith("mate:") ? swapped(s, a, done) : done), menu: null };
}
/**
 * The command of an alignment for what is selected (`dec_body_alignment`): whole bodies take a row between bodies (their boxes); else two parts, the first selected being of the body that moves (`in_229`) and a part
 * of the world always what it moves to. The two halves of one rim count as one part. What cannot be made is a refusal that says why; when hard bodies stopped it, their hardness can be taken away and it is made
 * as asked, as for a mate (`inv_constraint_uniformity`).
 */
function alignSelected(sc: ReturnType<typeof sceneOf>, sel0: readonly Ref[], row: string, held: AppState["aligned"] = []): Command {
  const made = (r: { command: Command } | { why: string; into?: Ref[] }, again: () => { command: Command } | { why: string }): Command => ("command" in r ? r.command : refusal(sc, r, again));
  if (sel0.length && sel0.every((r) => sc.parts[r]?.kind === "body")) return made(alignBodiesCommand(sc, row, sel0), () => alignBodiesCommand(sc, row, sel0, true));
  const pair = alignPair(sc, sel0);
  if (!pair) return { type: "refuse", why: "select a part of the moving body, then Shift-select a part of what it goes to" };
  const [mover, target] = pair;
  return made(alignCommand(sc, row, mover, target, undefined, false, false, held), () => alignCommand(sc, row, mover, target, undefined, true, false, held));
}
/**
 * A mate of two bodies moves the first face selected to the second (`in_229`). When that is refused because the first body is held where it is, the same mate is tried the other way round, the second body moving to the first,
 * and only when neither can move is it refused (`in_1109`, the swap): the faces' bodies are said, so it is clear which one moved. A mate with a world plane has nothing to swap.
 */
function swapped(s: AppState, a: ReturnType<typeof actionsFor>[number], first: Session): Session {
  const sc = sceneOf(s.session);
  const sel = selectionOf(s.session);
  const refused = first.history === s.session.history && !!first.message && !first.already; // (nothing was made, and it says why)
  if (!refused || a.parts.length !== 2 || sel.length !== 2 || a.parts.some((r) => sc.parts[r]?.origin === "world")) return first;
  const back = actionsFor(sc, [...sel].reverse()).find((x) => x.id === a.id && x.enabled);
  if (!back) return first;
  const other = run(s.session, back.run());
  const bodyOf = (r: Ref): string => { const p = sc.parts[r] as { of?: string; id?: string } | undefined; return p?.of ? `${(sc.parts[p.of as Ref] as { id?: string } | undefined)?.id ?? "the body"}` : "the body"; };
  if (other.history !== s.session.history && !other.message) return { ...other, message: `${bodyOf(a.parts[0]!)} is held where it is, so ${bodyOf(a.parts[1]!)} moved to it` };
  return { ...first, message: `${first.message}; the other way round (${bodyOf(a.parts[1]!)} moving to ${bodyOf(a.parts[0]!)}) it cannot be done either` };
}
export function doDelete(s: AppState): AppState {
  if (s.tool || s.op || s.repeat) return s;
  if (s.panel === "history" && s.stepSel && s.session.history.scene.steps.some((x) => x.id === s.stepSel)) return doPanelRow(s, s.stepSel, "remove"); // (a step lit in the History list: Delete takes it out, as its cross does, asking once when later steps use it, `in_2670`)
  // an edge, a face or a corner of a body is no thing of its own: Delete on it takes nothing away (and never the body with its steps); the body is selected to be deleted (`in_2578`, `inspect-delete-edge-destroys-body`)
  { const sc = sceneOf(s.session), sel = selectionOf(s.session); if (sel.length && sel.every((r) => sc.parts[r]?.origin === "body" && sc.parts[r]?.kind !== "body")) return { ...s, session: { ...s.session, message: "an edge or face cannot be deleted: select the body, or change its steps in History" } }; }
  const a = actionsFor(sceneOf(s.session), selectionOf(s.session)).find((x) => x.id === "delete");
  if (a && !a.enabled && a.why) {
    const both = actionsFor(sceneOf(s.session), selectionOf(s.session)).find((x) => x.id === "delete-copies"); // (the body has linked copies: Delete asks once, and a second Delete takes them too, `in_2686`)
    if (both && s.deleteAsk === "copies") return { ...withSession({ ...s, deleteAsk: null }, run(s.session, both.run())), menu: null };
    if (both) return { ...s, menu: null, deleteAsk: "copies", session: { ...s.session, message: `${a.why}. Press Delete again to delete the copies with it` } };
    return { ...s, menu: null, session: { ...s.session, message: a.why } };
  }
  if (!a) return s;
  const cmd = a.run();
  // (a delete that would take nothing away is said, not recorded as a change that does nothing, `in_2689`, `multi-independent-repeat-copy-cannot-be-deleted`)
  if (cmd.type === "batch" && !cmd.commands.length) return { ...s, menu: null, session: { ...s.session, message: "nothing deleted: it shares its step with other bodies; hide it in History instead" } };
  return { ...withSession(s, run(s.session, cmd)), menu: null };
}
/** The pivot parts of a circular repeat (a point at the middle, the pivot point and the line between) that are in the scene while no repeat is open: they are only there for the setting up, so history that lands on them goes on past (`in_384`: undoing an applied repeat left the line). */
const strayPivot = (s: AppState): boolean => !s.repeat && Object.keys(sceneOf(s.session).parts).some((r) => /\.rp$/.test(r));
const settle = (s: AppState, step: (x: Session) => Session): AppState => { let next = s; for (let k = 0; k < 200 && strayPivot(next); k++) next = withSession(next, step(next.session)); return next; };
export const doUndo = (s0: AppState): AppState => {
  let s = s0;
  if (s.repeat) return { ...s, menu: null, session: { ...s.session, message: "apply or cancel the repeat that is open first" } };
  // a step opened again with its pencil: Ctrl+Z is Esc, the edit is given up and the model goes back to the end of the history (`history-ctrlz-during-step-edit-leaves-rollback`, `in_2670`)
  if (s.op && (s.op.stepOpen || s.op.roundStep) && !s.op.made) return doEscape(s);
  // a tool that waits for what to click (Subtract, Align, an operation waiting for its part) has made nothing yet: the first undo puts it away, as Esc does. It undid the step before, a lock, with the tool's prompt still up
  // (`in_2689`, `multi-mate-bubble-steals-clicks-on-the-part`)
  if ((s.awaiting || s.picking) && !s.op && !s.tool) return doEscape(s);
  // Subtract or Intersect asking which bodies to keep (`in_2705`, after review): its bubbles are an open edit as well. On a new Intersect nothing is made yet, so the first undo puts it away, as it does Subtract's
  // prompt; on a step opened again by its pencil it is Esc, and the model goes back to the end of the history. It undid the step before with the bubbles still up, and left the model rolled back.
  if (s.cut && !s.op && !s.tool) { const left: AppState = { ...s, menu: null, cut: null, session: { ...s.session, message: null } }; return s.cut.edit ? doStepEnd(left) : left; }
  // an operation that is open and has made nothing yet (an arrow was dragged, nothing was applied, or it was refused) is not on the history: the first undo puts it away, it does not undo the step before (`in_229`)
  if (s.op && !s.op.made && !s.op.stepped && !s.op.auto) return { ...s, menu: null, op: null, drag: null, gizmoHover: null, session: { ...s.session, message: null, conflict: null } };
  // a figure half drawn (its first point is placed): the first undo takes that point back, not the figure that was finished before it, `sketch-undo-mid-figure`
  if (s.tool && s.tool.points.length && ["rect", "circle", "line", "arc", "spline", "polygon"].includes(s.tool.kind)) { const points = s.tool.points.slice(0, -1); return { ...s, menu: null, tool: { ...s.tool, points, cursor: points.at(-1) ?? s.tool.cursor, typed: ["", ""], ends: s.tool.ends?.slice(0, points.length) }, session: { ...s.session, message: null, conflict: null } }; }
  // undo past where the sketch was begun closes the sketch and goes on back (it stopped there, `in_2670`; the owner now has it go on, `in_3772`)
  if (s.sketchOn?.from !== undefined && s.session.history.cursor <= s.sketchOn.from && s.session.history.cursor > 0) s = { ...s, sketchOn: null, tool: null, resume: null };
  return settle({ ...withSession(s, undoUser(s.session)), menu: null, op: s.op?.made || s.op?.stepped ? null : s.op }, undoUser);
};
// (a Subtract or Intersect step opened again by its pencil stands at the step it changes: Redo would move the model on under its bubbles, so it is asked to be applied or left first, as a repeat is, `in_2705` after review)
export const doRedo = (s: AppState): AppState => s.cut?.edit ? { ...s, menu: null, session: { ...s.session, message: `${BOOLEAN_LABEL[s.cut.preset]}: apply it (Enter) or leave it (Esc) before Redo` } } : s.repeat ? { ...s, menu: null, session: { ...s.session, message: "apply or cancel the repeat that is open first" } } : settle({ ...withSession(s, redoUser(s.session)), menu: null, op: s.op?.made ? null : s.op }, redoUser);

/** A constraint shown on a selected part: open or close it, delete it, lock or unlock its number, give it a new number, or lock the measure of the selection. */
/** The value of a name or a formula of named parameters as the model has them now, or why it has none (a name nobody gave, a mistake): for the box of a dimension's bubble, which says it where it is typed (`in_2691` question 12 a). */
export const formulaValue = (s: AppState, text: string, kind: ParamKind = "length"): number | string => evaluate(text, valuesOf(learn(sceneOf(s.session), text, kind)));
/** The dimension a command makes or sets the number of (the last, if several): what a formula typed for the measure of the selection is tied to. */
const dimensionOf = (c: Command): string | null => (c.type === "batch" ? c.commands.map(dimensionOf).filter((x): x is string => !!x).at(-1) ?? null : c.type === "setRelationValue" ? c.id : c.type === "addRelation" && c.relation.value !== undefined ? c.relation.id : null);
/**
 * A name or a formula typed into the box of a dimension's bubble (`dec_named_parameters`, `in_2691` question 12 a): the dimension's number is tied to it (`linkRelation`) and follows when a parameter changes. With no
 * dimension yet (the measure of what is selected), the dimension is made at the formula's value and tied in the same command, so one undo takes both back. Refused in words, as a number is, when the sketch or a step
 * made from it cannot take the size.
 */
function linkDimension(s: AppState, id: string | null, typed: string): AppState {
  const text = typed.trim().replace(/^=/, "");
  if (!text) return s;
  const sc = sceneOf(s.session);
  const rel = id ? sc.relations.find((r) => r.id === id) : undefined;
  if (rel) return rel.link === text ? s : withSession(s, run(s.session, { type: "linkRelation", id: rel.id, expr: text }, { watchAll: true }));
  if (id) return s;
  const a = measureAction(actionsFor(sc, selectionOf(s.session)), (x) => x.enabled);
  const v = formulaValue(s, text, relationKind(a?.id ?? ""));
  if (typeof v === "string") return { ...s, session: { ...s.session, message: v } };
  const cmd = a && v > 0 ? a.run(v) : null;
  const made = cmd ? dimensionOf(cmd) : null;
  if (!cmd || !made) return { ...s, session: { ...s.session, message: v > 0 ? `"${text}" was not taken: only a dimension of a sketch (a length, a distance, a diameter, a radius, an angle) can follow a parameter; type a number here` : `${text} is ${roundedText(v)}: a size is above 0` } };
  return withSession(s, run(s.session, { type: "batch", commands: [cmd, { type: "linkRelation", id: made, expr: text }] }, { watchAll: true }));
}
export function doRelation(s: AppState, i: Extract<Intent, { type: "relation" }>): AppState {
  if (i.act === "hover") return i.id === s.hoverMark ? s : { ...s, hoverMark: i.id };
  if (i.act === "shift") { const was = (i.id && s.bubbleShift[i.id]) || [0, 0]; return i.id && i.by ? { ...s, bubbleShift: { ...s.bubbleShift, [i.id]: [was[0] + i.by[0], was[1] + i.by[1]] } } : s; }
  const sc = sceneOf(s.session);
  if (i.act === "focus") {
    // a mate that is not true is put back by a click on its bubble (`in_338`); any other bubble opens, and a second click closes it
    const m = i.id ? mateStatus(sc).find((x) => x.id === i.id) : undefined;
    if (m && m.state === "off" && !m.unsure) return doRunAction(s, `mate:reapply:${m.id}`);
    const doubt = m ? mateDoubtWords(m) : null;
    if (doubt) return { ...s, ...(i.id === s.focus ? {} : { panel: "constraints" as const }), focus: i.id === s.focus ? null : i.id, session: { ...s.session, message: i.id === s.focus ? null : doubt } }; // (nothing is put back by a click on a lost or unsure mate: the list opens, where the person picks or keeps)
    // a constraint that was let go when its body moved (`in_1969`) is put back the same way, by a click on its broken bubble (`in_1980`): it holds again and the sketch goes where it is true; when it cannot, that is said and it stays let go
    const let_go = i.id ? sc.relations.find((r) => r.id === i.id && r.lapsed) : undefined;
    if (let_go) {
      const next = run(s.session, { type: "restoreRelations", ids: [let_go.id] }, { watchAll: true });
      const held = sceneOf(next).relations.some((r) => r.id === let_go.id && !r.lapsed);
      return withSession(s, held ? { ...next, message: next.message ?? "the constraint holds again" } : { ...next, message: next.message ?? "the constraint cannot hold as things are: move what it ties, or delete it" });
    }
    return { ...s, focus: i.id === s.focus ? null : i.id };
  }
  if (i.act === "measure") {
    const sel = selectionOf(s.session);
    const named = i.id && i.id.startsWith("measure:") ? i.id.slice(8) : null; // (the arc's angle, beside its radius: `in_463`)
    const a = named ? actionsFor(sc, sel).find((x) => x.id === named && x.dimensional && x.enabled) : measureAction(actionsFor(sc, sel), (x) => x.enabled);
    if (a) return i.value !== undefined && i.value > 0 ? withSession(s, run(s.session, a.run(i.value), { watchAll: true })) : s; // (a sketch the body was made from: a size the steps cannot take is refused)
    // a line of the body: its length is made by pushing or pulling the face at its end
    const cmd = sel.length === 1 && i.value !== undefined ? setLineLength(sc, sel[0]!, i.value) : null;
    return cmd ? withSession({ ...s, op: null }, run(s.session, cmd)) : s;
  }
  if (i.act === "link") return linkDimension(s, i.id, i.text ?? "");
  const rel = i.id ? sc.relations.find((r) => r.id === i.id) : undefined;
  if (!rel) return s;
  if (i.act === "remove") return { ...withSession(s, run(s.session, { type: "removeRelation", id: rel.id })), focus: null };
  if (i.act === "axis") { // the way a distance between two points is taken, one button (`in_2116`): straight between them, along the plane's across, along its up; the number is what the points measure the new way
    const order = ["distance", "hdistance", "vdistance"], at = order.indexOf(rel.kind);
    if (at < 0 || rel.parts.length !== 2) return s;
    for (let k = 1; k <= order.length; k++) {
      const next = actionsFor(sc, rel.parts).find((x) => x.id === order[(at + k) % order.length] && x.dimensional && x.enabled);
      const value = next?.measure();
      if (next && value !== null && value !== undefined && value > 0) return withSession(s, run(s.session, { type: "batch", commands: [{ type: "removeRelation", id: rel.id }, next.run(value)] }, { watchAll: true }));
    }
    return s;
  }
  if (i.act === "set" && rel.kind === "mate") { // a mate's number, typed over on its bubble: the mate is made again at it (`in_338`)
    const cmd = i.value !== undefined ? setMateValue(sc, rel.id, i.value) : null;
    return cmd ? withSession(s, run(s.session, cmd)) : s;
  }
  if (i.act === "set") return rel.value !== undefined && i.value !== undefined && i.value > 0 ? withSession(s, run(s.session, { type: "setRelationValue", id: rel.id, value: i.value, locked: true }, { watchAll: true })) : s;
  if (rel.value === undefined) return s;
  const action = actionsFor(sc, rel.parts).find((x) => x.id === rel.kind && x.dimensional);
  const value = rel.locked === false ? (action?.measure() ?? rel.value) : rel.value; // locking takes the value it measures now
  return withSession(s, run(s.session, { type: "setRelationValue", id: rel.id, value, locked: rel.locked === false }));
}

/** The ⋯ menu's lists: choosing one opens it, choosing it again closes it. */
export const doPanel = (s: AppState, name: "bodies" | "history" | "sketches" | "groups" | "parameters" | "constraints" | "measure" | "fits"): AppState => ({ ...s, panel: s.panel === name ? null : name, tape: s.panel === "measure" ? false : s.tape, menu: null }); // (the Measure panel left takes the tape with it, `in_3176`)
/** A press in the clearance list, or a pull let go of: a change is a step of undo like any other. */
function fitDone(s: AppState, r: FitChange): AppState {
  const next = { ...s, fitting: r.state };
  const session = r.command ? run(s.session, r.command) : s.session;
  return { ...next, session: r.note ? { ...session, message: r.note } : session };
}
export function doFit(s: AppState, op: string, name?: string): AppState {
  if (op === "done") { // (the list's button: what is typed by the arrow is taken, then the tool is put away; a question it raises keeps it up)
    if (!s.fitting) return s;
    const typed = s.fitting.typed !== undefined ? fitDone(s, typedDone(sceneOf(s.session), s.fitting)) : s;
    return typed.fitting?.ask && !s.fitting.ask ? typed : { ...typed, fitting: null, panel: null };
  }
  return s.fitting ? fitDone(s, fitAct(sceneOf(s.session), s.fitting, op, name)) : s;
}
export function doFitPull(s: AppState): AppState {
  const pull = s.fitting?.pull;
  if (!pull) return s;
  const state = { ...s.fitting!, pull: null };
  return fitDone({ ...s, fitting: state }, pullDone(sceneOf(s.session), state, pull.value));
}
/** A row of the open list: a body is selected, a step is taken out of the history. */
/** Choose a sketch (`in_621`): its drawn parts (the outer lines or the circle, and the figures inside it) are selected and it is shown in the picture, so it can be looked at, measured and held by constraints as any drawn figure. `id` is `fig:<step>:<which figure of the step>`, or the face of a figure no step has taken. */
/** The first step made from the sketch `kid`, by its id (what shows a sketch is a step's id, `showSketch`). */
const stepOfSketch = (sc: ReturnType<typeof sceneOf>, kid: string): string | null => sc.steps.find((st) => sketchesOfStep(sc, st).includes(kid))?.id ?? null;
/**
 * A sketch is opened again to be drawn in (`in_1978`): from its pencil in the lists, or from the ring's Edit sketch with any part of it selected. The view goes square to its plane and is cut along it,
 * the sketch is shown if a step had hidden it, and what is drawn from now belongs to it, until Exit sketch (or Escape with nothing else open, or a body made from it).
 */
/** A tool that was armed stays armed when its sketch is changed to the one it was offered (`in_2151`): it goes on in that sketch's plane. */
/** the sketch the selection is part of when it is not the one open now: going into it leaves the open one (`in_2397`; the open sketch is never entered again) */
function otherSketch(s: AppState): { id: string; plane: Ref } | null {
  const k = sketchOfSelection(sceneOf(s.session), selectionOf(s.session));
  return k && k.id !== (s.sketchOn?.edit?.id ?? (s.sketchOn ? s.session.sketchNow?.id : undefined)) ? k : null;
}
function keepTool(before: AppState, after: AppState): AppState { return before.tool && after.sketchOn?.edit && !after.tool ? { ...after, tool: { ...before.tool, plane: after.sketchOn.ref, points: [] } } : after; }
export function doSketchEdit(s: AppState, kid: string, now: number): AppState {
  const sc = sceneOf(s.session);
  const say = (message: string): AppState => ({ ...s, menu: null, session: { ...s.session, message } });
  if (s.op || s.repeat) return say("finish or cancel what is open first");
  if (isCutSketch(kid)) return reopenCut(s, kid); // (a cut of the Part cutter is opened in the cutter, not as a sketch)
  const ref = planeOfSketch(sc, kid), pl = ref ? sc.parts[ref] : undefined;
  if (!ref || pl?.kind !== "plane") return say("nothing is drawn in this sketch any more");
  const st = stepOfSketch(sc, kid);
  const turned = turnToPlane({ ...s, menu: null, tool: null }, pl, false, now);
  if (!turned.sketchOn) return say("the plane of this sketch cannot be looked at");
  return { ...turned, sketchOn: { ...turned.sketchOn, edit: { id: kid, shown: st && s.showSketch !== st ? st : null } }, showSketch: st ?? s.showSketch,
    session: { ...(sc.sketchEyes?.[kid] === false ? run(turned.session, { type: "sketchEyes", set: { [kid]: true } }) : turned.session), sketchNow: { id: kid, plane: ref }, message: `${sketchLabel(kid, sc)} is open: what is drawn now belongs to it. Exit sketch closes it.` } };
}
function doSketchPick(s: AppState, id: string): AppState {
  const sc = sceneOf(s.session);
  let parts: Ref[] = [];
  let show: string | null = null;
  if (id.startsWith("sk:")) { // (a sketch's own row of the Model panel, `dec_normal_cad_sketches` stage 7: everything drawn in it is selected, and it is shown when a step has hidden it)
    const kid = id.slice(3);
    parts = Object.values(sc.parts).filter((p) => p.origin === "drawn" && p.sketch === kid && (p.kind === "line" || p.kind === "circle") && !("derived" in p && p.derived)).map((p) => p.ref);
    show = stepOfSketch(sc, kid);
  } else if (id.startsWith("fig:")) {
    const [, stepId, k] = id.split(":");
    const st = sc.steps.find((x) => x.id === stepId);
    const fig = st ? figuresOf(st).filter((f) => f.outer.length)[Number(k)] : undefined;
    if (!st || !fig) return s;
    parts = [...fig.outer, ...fig.holes.flat()];
    show = st.id;
  } else {
    const f = sc.parts[id];
    if (f?.kind !== "face") return s;
    parts = f.disk ? [f.disk, ...(f.holes ?? [])] : [...f.loop];
  }
  parts = parts.filter((q) => q in sc.parts);
  // (a sketch that is hidden is shown while its row is chosen; its eye is not changed: only the eye keeps it shown, `in_2007`)
  return withSession({ ...s, peekSketch: show && show !== s.showSketch ? show : null, stepSel: null, menu: null }, { ...s.session, click: { ...s.session.click, selection: parts }, message: s.session.outcome.doubts?.[id] ?? null }); // (an unsure sketch says why when its row is chosen: touch has no hover)
}
/** "Keep it" on a row with a "?" (`keep.ts`). */
function doKeep(s: AppState, id: string): AppState {
  if (s.session.outcome.kernel?.stale) return { ...s, session: { ...s.session, message: "the model is still being worked out: try again in a moment" } };
  const h = s.session.history; // (as a number is changed: here it would drop the steps after this point)
  if (h.cursor < h.commands.length && !h.inserting) return { ...s, session: { ...s.session, message: "steps are undone: redo, or go to a step, first" } };
  const c = keepCommand(s.session, id);
  return c ? withSession(s, run(s.session, c)) : s;
}
export function doPanelRow(s: AppState, id: string, act: "select" | "remove" | "sketch" | "edit" | "hide" | "pick" | "suppress" | "link" | "unisolate" | "doctor" | "repick" | "keep", now = 0, add = false): AppState {
  if (act === "unisolate") return isolatedNow(s).length ? doIsolate(s) : s; // (the row's Exit Isolation, `in_3093`)
  if (act === "pick") return doSketchPick(s, id);
  const mate = sceneOf(s.session).relations.some((r) => r.id === id && r.kind === "mate"); // (a mate's row has its own "Pick again" and "Keep it", `matepick.ts`)
  if (act === "repick") return mate ? startMatePick(s, id) : startRepick(s, id);
  if (act === "keep") return mate ? doMateKeep(s, id) : doKeep(s, id);
  if (id.startsWith("gear:") && act === "select") { // (the row of a flat gear whose face is lost: its outline is selected and the row says why)
    const parts = Object.values(sceneOf(s.session).parts).filter((p) => p.origin === "drawn" && p.ref.startsWith(`d/${id.slice(5)}.`) && (p.kind === "line" || p.kind === "circle")).map((p) => p.ref);
    return withSession({ ...s, stepSel: null, menu: null }, { ...s.session, click: { ...s.session.click, selection: parts }, message: GEAR_ADRIFT });
  }
  if (s.panel === "fits") { // (the rows of the clearance list: a group or a clearance, `dec_clearance_tool`)
    const [kind, name] = [id.slice(0, 5), id.slice(5)];
    if (act === "remove") return doFit(s, kind === "fitg:" ? "removeGroup" : "removeClearance", name);
    return act === "select" ? doFit(s, kind === "fitg:" ? "group" : "clearance", name) : s;
  }
  if (act === "select" && add) { // (Shift or Ctrl on a body's row of the Bodies list: the body is added to the bodies selected, or taken out, as Shift + click does in the view, `in_2689`, `multi-bodies-list-no-multi-select`)
    const sc = sceneOf(s.session);
    const made = sc.parts[id]?.kind === "body" ? [id as Ref] : sc.steps.some((x) => x.id === id) ? Object.values(sc.parts).filter((p) => p.kind === "body" && p.id === `x_${id}`).map((p) => p.ref) : [];
    if (made.length) {
      const had = selectionOf(s.session).filter((r) => sc.parts[r]?.kind === "body");
      return withSession(s, { ...s.session, click: { ...s.session.click, selection: made.every((r) => had.includes(r)) ? had.filter((r) => !made.includes(r)) : [...had, ...made.filter((r) => !had.includes(r))] }, message: null });
    }
  }
  if (act === "edit" && id.startsWith("sk:") && s.partCut?.id === id.slice(3)) return exitCut(s); // (the pencil of the open cut closes it, as a sketch's does)
  if (act === "sketch" && s.partCut && id === `sk:${s.partCut.id}`) return { ...s, session: { ...s.session, message: "That cut is open, so it stays shown. Exit it, then hide it" } };
  if (act === "remove" && id.startsWith("sk:") && isCutSketch(id.slice(3))) { // (a cut's cross: the cut itself goes, and then what it was drawn with)
    if (s.partCut) { // (the cutter is put away first: the open cut as it was before, another one kept as it stands)
      const left: AppState = s.partCut.id === id.slice(3) ? { ...s, partCut: null, tool: null, session: s.partCut.editing ?? s.session } : exitCut(s);
      if (left.partCut) return left;
      s = left;
    }
    const step = sceneOf(s.session).steps.find((x) => x.params.cutsketch === id.slice(3));
    if (step) { const session = run(s.session, { type: "removeStep", id: step.id }); if (session.message) return { ...s, session }; s = { ...s, session }; }
  }
  if (act === "edit" && id.startsWith("sk:")) return s.sketchOn?.edit?.id === id.slice(3) ? { ...s, sketchOn: null, tool: null, resume: null } : keepTool(s, doSketchEdit(s, id.slice(3), now)); // (a sketch's pencil: it is opened to be drawn in, or, open already, closed, `in_1978`)
  if (act === "remove" && s.panel === "parameters") return doParamRemove(s, id); // (the cross of a parameter, `dec_named_parameters`)
  const isRel = sceneOf(s.session).relations.some((rel) => rel.id === id); // (a constraint's row: in the list of constraints, or under its sketch, `in_1986`)
  if (act === "remove" && (s.panel === "constraints" || isRel)) return withSession(s, run(s.session, { type: "removeRelation", id })); // (the cross of a constraint)
  if (act === "edit" && sceneOf(s.session).parts[id]?.kind === "body") { // (a body's pencil, `in_1986`: the numbers of the step that made it, in the list of all steps)
    const b = sceneOf(s.session).parts[id] as { id?: string }, st = typeof b.id === "string" ? stepOfBody(b.id) : null;
    return st && sceneOf(s.session).steps.some((x) => x.id === st) ? doStepPencil({ ...s, panel: "history" }, st, now) : s;
  }
  if (act === "select" && (s.panel === "constraints" || isRel || id.startsWith("rels:"))) { // (a constraint, or the constraints of a step: the parts they tie are selected)
    const sc = sceneOf(s.session);
    const rels = id.startsWith("rels:") ? sc.relations.filter((rel) => constraintOwners(sc).get(rel.id) === id.slice(5)) : sc.relations.filter((rel) => rel.id === id);
    const parts = [...new Set(rels.flatMap((rel) => (rel.kind === "mate" ? rel.parts.map((q) => bodyPart(sc, q)?.ref ?? q) : rel.parts)))].filter((q) => q in sc.parts); // (a mate names its bodies in a way that stays when a second body comes: the body as the scene has it now is what is selected, so the row of a mate with the world lights its one body too, `dec_feature_assembly_aids`)
    return withSession(s, { ...s.session, click: { ...s.session.click, selection: parts }, message: null });
  }
  if (act === "select" && sceneOf(s.session).steps.some((x) => x.id === id)) { // (a step's row is chosen, `in_2007`: it is lit and what the step is about is selected, so it is lit in the view)
    const sc = sceneOf(s.session);
    // a step that could not be made says why when its row is chosen, in the same words as its row (`in_2689`, `change-broken-step-gives-no-reason-and-no-repair`; `dec_broken_and_rolled_back_say_so` point 2)
    const name = sc.names?.[cutHead(sc, id)] ?? cutLabel(sc, sc.steps.find((x) => x.id === id)!), bad = brokenError(s.session.outcome.errors[id], canRepick(s.session.history, id), sc), out = plainError(s.session.outcome.skipped?.[id], sc);
    if (isSuppressed(sc.steps.find((x) => x.id === id))) return withSession({ ...s, stepSel: id, peekSketch: null }, { ...s.session, click: { ...s.session.click, selection: [] }, message: `${name} is suppressed: the model is made without it. Its row's icon restores it` }); // (a suppressed step made nothing that could be lit, `dec_feature_history_rows`)
    return withSession({ ...s, stepSel: id, peekSketch: null }, { ...s.session, click: { ...s.session.click, selection: [...new Set(cutMates(sc, id).flatMap((m) => partsOfStep(sc, m)))] }, message: bad && s.session.outcome.passed?.includes(id) ? skippedNamed(sc, [id], s.session.outcome.errors[id]!) : bad ? `${name} could not be made: ${bad}` : out ? `${name} was left out, the model goes on without it: ${out}` : doubtOf(sc, s.session.outcome.doubts, id) ?? null }); // (and an unsure one why it is unsure)
  }
  if (act === "link") return doLinkStep(s, id);
  if (act === "suppress") return doSuppress(s, id); // (the suppress icon of a step's row, `dec_feature_history_rows`, `in_2704`)
  if (act === "hide") return doBodyEye(s, id as Ref); // (the eye of a row of the Bodies list, `dec_hidden_bodies`)
  if (act === "remove" && sceneOf(s.session).parts[id]?.kind === "body") return doDeleteBody(s, id as Ref); // (the cross of a row of the Bodies list: the body is deleted)
  if (act === "remove" && id.startsWith("sk:")) return doDeleteSketch(s, id.slice(3)); // (the cross of a sketch's row, `in_2251`)
  if (act === "edit") return doRepeatEditStep(s, id); // (a step that is a repeat of the body: its numbers are set again, `in_257`)
  if (act === "sketch" && id.startsWith("sk:")) { // (the eye of a sketch's row, `in_2079`: every sketch has one, whether or not a step took it; it is the person's, kept with the model; a sketch shown through its step is kept shown, then this one is turned)
    const sc = sceneOf(s.session), k = id.slice(3), via = s.showSketch ? sc.steps.find((x) => x.id === s.showSketch) : undefined;
    if (s.sketchOn && k === (s.sketchOn.edit?.id ?? s.session.sketchNow?.id)) s = { ...s, sketchOn: null, tool: null, resume: null }; // (the open sketch is closed and then hidden: a hidden sketch left open had nothing to draw on, `in_2849`, `in_2850`)
    const rev = via ? sketchesOfStep(sc, via) : [];
    const on = rev.includes(k) || sketchShown(sc, k);
    const set: Record<string, boolean> = { ...Object.fromEntries(rev.map((r) => [r, true])), [k]: !on };
    return withSession({ ...s, showSketch: null, peekSketch: null }, { ...run(s.session, { type: "sketchEyes", set }), message: null });
  }
  if (act === "sketch") return { ...s, showSketch: s.showSketch === id ? null : id }; // (the sketch of an extrusion shown, or put away again)
  if (groupsOf(sceneOf(s.session)).some((g) => g.id === id)) {
    // a row of the Groups list: select what is in it, or break it
    if (act === "select") return withSession(s, { ...s.session, click: { ...s.session.click, selection: membersOf(sceneOf(s.session), id) }, message: null });
    return withSession(s, run(s.session, { type: "ungroup", id }));
  }
  if (act === "select") return id in sceneOf(s.session).parts ? withSession(s, { ...s.session, click: { ...s.session.click, selection: [id as never] } }) : s;
  // the cross of a step (`in_2006`): the step is taken out. Later steps that work on what it made cannot be made without it: they stay in the list, marked, and the cross has to be pressed twice
  const sc = sceneOf(s.session), at = sc.steps.findIndex((x) => x.id === id);
  const mates = cutMates(sc, id);
  const held = whyExplosionHeld(sc, id);
  if (held) return { ...s, deleteAsk: null, session: { ...s.session, message: held } };
  if (at >= 0 && s.deleteAsk !== id) {
    const of = mates.map((m) => usersOfStep(sc, m, sc.steps.findIndex((x) => x.id === m), mates));
    const u = { steps: Math.max(...of.map((x) => x.steps)), sketches: Math.max(...of.map((x) => x.sketches)) };
    const parts = [u.steps === 1 ? t("1 later step") : u.steps ? t("{0} later steps", u.steps) : "", u.sketches === 1 ? t("1 sketch") : u.sketches ? t("{0} sketches", u.sketches) : ""].filter((w) => w), what = parts.length > 1 ? t("{0} and {1}", parts[0]!, parts[1]!) : parts[0] ?? "";
    if (what) return { ...s, deleteAsk: id, session: { ...s.session, message: u.steps + u.sketches === 1 ? t("{0} depends on this step: press delete again to remove it anyway", what) : t("{0} depend on this step: press delete again to remove it anyway", what) } };
  }
  if (sc.steps[at]?.params.fcut !== undefined) return withSession({ ...s, op: null, deleteAsk: null }, run(s.session, cutGone(sc, mates)));
  if (mates.length > 1) return withSession({ ...s, op: null, deleteAsk: null }, run(s.session, { type: "batch", commands: mates.map((m): Command => ({ type: "removeStep", id: m })) }));
  return withSession({ ...s, op: null, deleteAsk: null }, run(s.session, { type: "removeStep", id }));
}
/** A Cut of the Fastener tool taken out whole: its steps, and what the tool drew for them, which is nothing of the person's to be left behind as sketches. */
export function cutGone(sc: ReturnType<typeof sceneOf>, mates: string[]): Command {
  const sketches = toolSketches(sc, mates, [...new Set(sc.steps.filter((x) => mates.includes(x.id)).flatMap((x) => sketchesOfStep(sc, x)))]);
  const steps: Command = { type: "batch", commands: mates.map((id): Command => ({ type: "removeStep", id })) };
  const after = apply(sc, steps);
  if (!after.ok) return steps;
  const drawn = Object.values(after.value.parts).filter((p) => p.origin === "drawn" && p.kind !== "plane" && sketches.includes((p as { sketch?: string }).sketch ?? "")).map((p) => p.ref);
  const gone = drawn.length ? actionsFor(after.value, drawn).find((x) => x.id === "delete") : undefined;
  return gone ? { type: "batch", commands: [steps, gone.run()] } : steps;
}

/**
 * A step suppressed, or unsuppressed (`dec_feature_history_rows`, `in_2704`): one command, so one undo takes it back. The step stays chosen in the list. Nothing is asked first, as the cross asks: nothing is
 * lost, and the same icon puts it back. The later steps that cannot be made without it are kept and marked, as after any change they cannot follow (`in_2006`), and how many is said: at once when the kernel's
 * answer is at hand, and when it comes where it answers later (the page; `suppressTold`, `refresh`). A mate, a constraint or a sketch the change left hanging is said after it and flashes. Not while an operation, a
 * tool or a repeat is open: the model they work on would change under them.
 */
/** The link icon of a sketch's row, or the button of the bar's note: an extrusion is linked to its sketch or not, one step of the history, and the bar says which it is now (`dec_sketch_body_link`, `in_2862`). */
function doLinkStep(s: AppState, id: string): AppState {
  const sc = sceneOf(s.session);
  const st = sc.steps.find((x) => x.id === id);
  if (!st) return s;
  if (s.op || s.tool?.points.length || s.repeat || s.stepEdit) return { ...s, session: { ...s.session, message: "finish or close what is open first, then link or unlink the body" } };
  const was = isLinked(st);
  const made = linkCommand(sc, id, !was, false, () => lastMadeFigures(s.session.history, id));
  if ("why" in made) return { ...s, session: { ...s.session, message: made.why, ...(made.offer ? { conflict: { culprits: [], victims: made.offer.victims, retry: made.offer.retry } } : {}) } };
  const next = run(s.session, made.cmd);
  const now = sceneOf(next).steps.find((x) => x.id === id);
  if (!now || isLinked(now) === was) return withSession(s, next); // (refused: what `run` said is said)
  return withSession({ ...s, linkNote: { step: id, text: was ? (made.kept ? LINK_WORDS.kept : LINK_WORDS.unlinked) : linkedWords(made.dropped ?? 0), to: was ? "link" : "unlink" } }, next);
}
export function doSuppress(s: AppState, id: string): AppState {
  const sc = sceneOf(s.session);
  const st = sc.steps.find((x) => x.id === id);
  if (!st) return s;
  if (s.op || s.tool?.points.length || s.repeat || s.stepEdit) return { ...s, session: { ...s.session, message: "finish or close what is open first, then suppress the step" } };
  const held = whyExplosionHeld(sc, id);
  if (held) return { ...s, session: { ...s.session, message: held } };
  const made = suppressCommand(sc, id);
  if (!made.ok) return { ...s, session: { ...s.session, message: made.why } };
  const mates = cutMates(sc, id), head = cutHead(sc, id);
  const name = sc.names?.[head] ?? cutLabel(sc, st);
  const next = run(s.session, mates.length > 1 ? { type: "batch", commands: mates.map((m): Command => ({ type: "suppressStep", id: m, on: made.on })) } : made.command);
  if (!sceneOf(next).steps.some((x) => x.id === id && isSuppressed(x) === made.on)) return withSession(s, next); // (refused: what `run` said is said)
  // what is said, and what flashes (`suppressTold`): the count of later steps, and whatever the change left hanging (a mate, a constraint, a sketch on a face), which `run` said or would have said
  const told = suppressTold(standingOf(s.session), next, { id, name, on: made.on });
  return withSession({ ...s, deleteAsk: null, stepSel: id, peekSketch: null }, { ...told, click: { ...told.click, selection: made.on ? [] : told.click.selection.filter((r) => r in sceneOf(told).parts) } });
}

/**
 * A step's row dragged to another place in the History list (`dec_feature_history_rows`, `in_2705`: "ordinary drag for reorder"): the step, or the steps of the gear, cam or planetary set it is one of, is put
 * before the step `before` (at the end when that is null) by one command, so one undo takes it back. A move that would put a step before what it needs is refused in words and nothing is made
 * (`reorder.ts`; the row said the same while it was held). A later step that cannot be made in the new order is kept and marked, and that is said, as after any change (`run`). The step stays chosen in the
 * list. Only at the last step of the history, and not while an operation, a tool, a repeat or a step's numbers are open: the model they work on would change under them.
 */
export function doStepMove(s: AppState, id: string, before: string | null): AppState {
  const sc = sceneOf(s.session), h = s.session.history;
  if (!sc.steps.some((x) => x.id === id)) return s;
  const say = (message: string): AppState => ({ ...s, session: { ...s.session, message } });
  if (h.cursor < h.commands.length) return say(REORDER_WORDS.notAtEnd);
  if (s.op || s.tool?.points.length || s.repeat || s.stepEdit) return say(REORDER_WORDS.busy);
  const made = moveCommand(sc, id, before);
  if (!made.ok) return say(made.why);
  if (!made.command) return s; // (let go where it stood)
  const next = run(s.session, made.command);
  if (sceneOf(next).steps.map((x) => x.id).join("|") === sc.steps.map((x) => x.id).join("|")) return withSession(s, next); // (refused: what `run` said is said)
  // what the change itself said (a later step that cannot be made any more, a mate no longer true, a sketch whose face is gone) is said after where the step went, never dropped
  const said = moveSaid(sc, id, made.ids, before);
  return withSession({ ...s, deleteAsk: null, stepSel: id, peekSketch: null }, { ...next, message: next.message ? `${said}. Also: ${next.message}` : said, click: { ...next.click, selection: next.click.selection.filter((r) => r in sceneOf(next).parts) } });
}

/**
 * What later in the model stands on what a step made (`in_2689`, `change-delete-step-with-dependants-never-asks`, `f360-delete-step-one-click-no-warning`), read from the names the model keeps: a later step that works on a
 * body this step made, or names a body, a face or an edge of this step (`x_<step>` in its parts, in the edges and the body its numbers name), or is drawn on a face this step made; and a sketch no such step has taken that
 * is drawn on such a face. (It was only the later steps on a body this step made, found in the scene as it is now: a boss, a cut or a hollow makes no body, and an edge a round has used up is not in the scene, so the
 * question of the step's cross was never asked.)
 */
function usersOfStep(sc: ReturnType<typeof sceneOf>, id: string, at: number, own: readonly string[] = [id]): { steps: number; sketches: number } {
  const named = new RegExp(`(^|[^A-Za-z0-9_])x_${id.replace(/[^A-Za-z0-9_]/g, "\\$&")}(?![A-Za-z0-9_])`);
  const mine = new Set(Object.values(sc.parts).filter((p) => p.kind === "body" && typeof p.id === "string" && (p.id === `x_${id}` || p.id.startsWith(`x_${id}.`))).map((p) => p.ref));
  const on = new Set<string>(Object.values(sc.parts).filter((p) => p.kind === "plane" && p.origin === "drawn" && (named.test(String((p as { face?: string }).face ?? "")) || named.test(String((p as { body?: string }).body ?? "")))).map((p) => p.ref)); // (the sketch planes on a face it made, or on its body)
  const planeOf = (r: string): string | null => (sc.parts[r] as { plane?: string | null } | undefined)?.plane ?? null;
  const later = sc.steps.slice(at + 1).filter((st) => !own.includes(st.id)).filter((st) => [...bodiesOfSelection(sc, st.parts)].some((b) => mine.has(b)) || named.test(JSON.stringify(withoutSides(st.params))) || st.parts.some((r) => named.test(r) || on.has(planeOf(r) ?? "")));
  const self = sc.steps[at];
  const taken = new Set([...later, ...(self ? [self] : [])].flatMap((st) => sketchesOfStep(sc, st)));
  const sketches = new Set(Object.values(sc.parts).flatMap((p) => { const k = (p as { sketch?: string }).sketch; return p.origin === "drawn" && p.kind !== "plane" && k && !taken.has(k) && !toolSketchIds(sc).has(k) && on.has(planeOf(p.ref) ?? "") ? [k] : []; }));
  return { steps: later.length, sketches: sketches.size };
}

/**
 * The pencil of a step (`in_2006`): the model goes to that step, in the view and in the list, and the step is opened again as it was made, its arrow on the face it moves and its number in the bubble, to be
 * pulled or typed (an extrusion's end, a push / pull's, a round's or a chamfer's face). A step with no such face has its numbers opened in the list instead. The pencil again closes the numbers.
 */
/**
 * HOW EACH KIND OF STEP IS OPENED AGAIN BY ITS PENCIL (`in_2009`): the one table. The rule is the same for all: the model goes to the step, what the step is about is selected and brought into view, and
 * the step's own editor is opened in its state. A body that is a gear, a cam or a planetary set opens its box whatever step made it. A kind of step that is added does not compile until it is in here.
 *   arrow:   the face the step made or moved, with its arrow and its number in the bubble (pulled or typed)
 *   repeat:  the repeat's bubbles
 *   numbers: its numbers in the list (it has no editor of its own in the view yet)
 */
const STEP_EDITOR: Record<ReturnType<typeof sceneOf>["steps"][number]["type"], "arrow" | "repeat" | "numbers"> = {
  extrude: "arrow", pushPull: "arrow", edgeMod: "arrow",
  cage: "numbers", molding: "numbers", deform: "numbers", meshDetail: "numbers",
  pattern: "repeat",
  move: "numbers", rotate: "numbers", scale: "numbers", revolve: "numbers", loft: "numbers", sweep: "numbers", hollow: "numbers", split: "numbers", combine: "numbers", reshape: "numbers",
  toothChamfer: "numbers", chamferBody: "numbers", chamferEnds: "numbers", sewBodies: "numbers", delete: "numbers", import: "numbers", importMesh: "numbers", carve: "numbers", lip: "numbers", sculpt: "numbers", solid: "numbers",
};
/** What a step is about, to be lit when its row is chosen (`in_2007`): the faces it made when it has faces of its own (a round's, a chamfer's), else the bodies it made, else what it worked on. */
/** What a row of the History, Bodies or Sketches list is about (`in_3179`), by the row's key: a sketch (`sk:`), one figure of a step (`fig:`), a body or a figure, or a step (with the other steps of its Cut). */
export function partsOfRow(sc: ReturnType<typeof sceneOf>, key: string): Ref[] {
  if (key.startsWith("sk:")) { const k = key.slice(3); return Object.values(sc.parts).filter((p) => p.origin === "drawn" && (p.kind === "line" || p.kind === "circle") && (p.sketch ?? sketchIdOf(sc, p.ref)) === k).map((p) => p.ref); }
  if (key.startsWith("fig:")) {
    const [, id, n] = key.split(":");
    const st = sc.steps.find((x) => x.id === id);
    const fig = st ? figuresOf(st).filter((f) => f.outer.length)[Number(n)] : undefined;
    return fig ? [...fig.outer, ...fig.holes.flat()].filter((r) => r in sc.parts) : [];
  }
  const part = sc.parts[key];
  if (part) return part.kind !== "face" ? [part.ref] : (part.disk ? [part.disk, ...(part.holes ?? [])] : [...part.loop]).filter((r) => r in sc.parts);
  if (!sc.steps.some((x) => x.id === key) || isSuppressed(sc.steps.find((x) => x.id === key))) return []; // (a suppressed step made nothing to light)
  return [...new Set(cutMates(sc, key).flatMap((m) => partsOfStep(sc, m)))];
}
function partsOfStep(sc: ReturnType<typeof sceneOf>, id: string): Ref[] {
  const st = sc.steps.find((x) => x.id === id);
  if (!st) return [];
  const faces = Object.values(sc.parts).filter((p) => p.kind === "plane" && p.origin === "body" && (() => { const e = faceEdit(sc, p.ref); return !!e && e.kind === "edgeSize" && e.step === id; })()).map((p) => p.ref);
  if (faces.length) return faces;
  const bodies = Object.values(sc.parts).filter((p) => p.kind === "body" && typeof p.id === "string" && (p.id === `x_${id}` || p.id.startsWith(`x_${id}.`))).map((p) => p.ref);
  if (bodies.length) return bodies;
  // a step that made no body of its own (a cut): the faces it made, as far as they say so (the floor of a pocket is the end of its step, a flat wall stands on a side of its figure), so its row lights a shape too (`in_2031`)
  const ends = new Set<Ref>(st.parts.flatMap((r) => { const l = sc.parts[r]; return l?.kind === "line" ? [l.a, l.b] : []; }));
  // (and the round wall of an extrusion, by the name the kernel gave it, `<step>:side:<the circle or arc>`: a pull tells it by its circle and not by a step, so the row of a hole that went through lit no wall, `in_2803`)
  const made = Object.values(sc.parts).filter((p) => p.kind === "plane" && p.origin === "body" && ((st.type === "extrude" && (!!p.curved || !!p.rounded) && !!p.stable?.startsWith(`x_${id}:side:`)) || (() => { const e = faceEdit(sc, p.ref) as { kind: string; step?: string; corners?: Ref[] } | null; return !!e && (e.step === id || (e.kind === "side" && !!e.corners?.length && e.corners.every((c) => ends.has(c)))); })())).map((p) => p.ref);
  if (made.length) return made;
  const on = [...bodiesOfSelection(sc, st.parts)];
  if (on.length) return on;
  // (a hollow is made of no figure and its step names no part: the body it says it hollows, else the only body, `in_3179`)
  if (st.type === "hollow") { const all = Object.values(sc.parts).filter((p) => p.kind === "body"), own = all.filter((p) => p.kind === "body" && p.id === st.params.fbody); return (own.length ? own : all.length === 1 ? all : []).map((p) => p.ref); }
  return st.parts.filter((r) => r in sc.parts);
}
/** What is said while a step's pencil shows the model as it was at that step: the bodies and steps made after it are out of view, and how they come back. */
export const SHOWN_AT_STEP = "Shown as it was at this step. Enter or Esc brings the later steps back";
/**
 * The pencil of a step (`dec_history_navigation`): the model goes to that step and the step is opened again as it was made, or its numbers in the list. While it is open at an earlier step the later steps and
 * the bodies they made are not in view; the bar of the list and the badge showed that, and no words did, so a second body was "gone" (`in_3017`, row 21 of `docs/reviews/modelling_session_2026-12-17.md`).
 * It is said, with the way back, wherever closing what was opened brings the model back to the end: an operation (`stepBack`) and the numbers in the list (Enter there, `doStepNumber`; Esc, `doEscape`).
 */
export function doStepPencil(s: AppState, id: string | null, now = 0): AppState {
  const out = openStep(s, id, now);
  const h = out.session.history;
  return id !== null && (out.stepBack || out.stepEdit !== null) && h.cursor < h.commands.length && !out.session.message ? { ...out, session: { ...out.session, message: SHOWN_AT_STEP } } : out;
}
/**
 * After a number of a step was given in its box of the list. Entered (Enter, not the box merely left: another number of the step may be next) and made: the numbers are closed and, opened at an earlier step,
 * the model goes back to the end, as it does when a step opened as an operation is kept (`dec_history_navigation`: "When that is closed, kept or given up, the model goes back to the end"). It stayed as it
 * was at that step until Esc (`in_3017`, row 21). A change that was refused leaves the box open with the reason; a box that was left stays open, and what is shown is still said.
 */
export function doStepNumber(was: AppState, s: AppState, id: string, entered: boolean): AppState {
  const h = s.session.history;
  // (Enter on the number the step has, written another way, "40.0" for 40, changes nothing and is nothing refused: it closes too, as Enter on the text unchanged does, `ui/panel.ts`)
  if (entered && s.stepEdit === id && (h !== was.session.history || s.session === was.session)) { const message = h !== was.session.history ? s.session.message : null; // (what the change said is kept; what was on the bar before is of the step shown, and goes with it)
    const end = doStepPencil(s, id); return message ? { ...end, session: { ...end.session, message } } : end; }
  return s.stepEdit !== null && h.cursor < h.commands.length && !s.session.message ? { ...s, session: { ...s.session, message: SHOWN_AT_STEP } } : s;
}
function openStep(s: AppState, id: string | null, now = 0): AppState {
  // (the pencil again closes the numbers; and when they were open at a step gone back to, the model goes back to the end, as it does when a step opened as an operation is closed, `in_2689`, `change-esc-from-broken-step-pencil-leaves-model-rolled-back`)
  if (id === null || id === s.stepEdit) return s.stepEdit ? { ...doStepEnd(s), stepEdit: null } : { ...s, stepEdit: null };
  if (s.repeat) return doStepGo(s, id); // (a repeat is open: said)
  if (sceneOf(s.session).steps.some((x) => x.id === id && isExplosionStep(x))) return { ...s, stepEdit: null, stepSel: id, session: { ...s.session, message: "an Explode or Reassemble step has no numbers to change" } };
  // (a step changed again later is opened as it is now, at the end, and its change goes after the others: the pencil showed the step without them and its change was undone by them, `in_2022`)
  // (opened at the end, a message still on screen from before is not a refusal of the going: at the end already nothing is gone to and it stayed, so the pencil did nothing; a step the bar cannot be put at after a
  // move of steps is opened this way too, `dec_feature_history_rows` after review)
  const gone = stepChangedLater(s, id) ? ((e: AppState): AppState => ({ ...e, session: { ...e.session, message: null } }))(doStepEnd(s)) : doStepGo(s, id);
  if (gone.session.message) return gone;
  const sc = sceneOf(gone.session);
  // the step is opened again the way it was made, by its kind (`in_2007`): a gear, a cam or a planetary set in its box of numbers, a repeat with its bubbles, a step with a face of its own by that face's arrow
  const about = partsOfStep(sc, id);
  const chosen: AppState = { ...gone, grab: null, stepSel: id, session: { ...gone.session, click: { ...gone.session.click, selection: about }, message: null } };
  const set = about.map((r) => planetaryOfPart(sc, r)).find((p) => !!p);
  if (set) return { ...chosen, tool: editPlanetaryTool(set), op: null, stepEdit: null };
  const gear = about.map((r) => gearOfSelection(sc, r)).find((g) => !!g);
  if (gear) return { ...chosen, tool: gear.spec.cam ? editCamTool(gear) : editGearTool(gear), op: null, stepEdit: null };
  const kind = sc.steps.find((x) => x.id === id)?.type;
  const editor = kind ? STEP_EDITOR[kind] : "numbers";
  { // hollow, loft, sweep and the mirror of a body: back as the operation that made them, with its options (`in_2141`)
    const op = kind === "hollow" ? reopenHollow(gone.session, id, s.cam) : kind === "loft" ? reopenLoft(gone.session, id, s.cam) : kind === "sweep" ? reopenSweep(gone.session, id, s.cam) : kind === "pattern" ? reopenMirror(gone.session, id, s.cam) : null;
    if (op) return { ...chosen, op, stepEdit: null, stepBack: gone.session.history.cursor < gone.session.history.commands.length };
  }
  if (editor === "repeat") return doRepeatEditStep(chosen, id);
  if (kind === "move" || kind === "rotate" || kind === "scale") { // a move, turn or scale of a body: back as that operation with its total, one step (`in_2140`)
    const op = reopenMotion(gone.session, id, s.cam);
    if (op) return { ...chosen, op, stepEdit: null, stepBack: gone.session.history.cursor < gone.session.history.commands.length };
  }
  if (kind === "revolve") { // a revolve: back as the revolve operation on its figure, with its angle, spiral and line (`in_2139`)
    const op = reopenRevolve(gone.session, id, s.cam);
    if (op) return { ...chosen, op, stepEdit: null, stepBack: gone.session.history.cursor < gone.session.history.commands.length };
  }
  if (kind === "combine") { // a Subtract or an Intersect: back with its plus and minus bubbles on the bodies, as it was left (`in_2705`, `dec_boolean_cut`)
    const asked = reopenBoolean(chosen, id);
    if (asked) return { ...asked, stepBack: gone.session.history.cursor < gone.session.history.commands.length };
  }
  if (editor === "numbers") return { ...chosen, stepEdit: id };
  if (kind === "edgeMod") { // a fillet or chamfer: back as the operation it was made by, in the state it was left in (`in_2139`)
    const op = reopenRound(gone.session, id, s.cam);
    if (op) return { ...chosen, op, stepEdit: null, stepBack: gone.session.history.cursor < gone.session.history.commands.length };
  }
  if (kind === "extrude") { // an extrusion: back as the extrude operation on its figure, with its depth (`in_2139`)
    const op = reopenExtrude(gone.session, id, s.cam);
    if (op) return { ...chosen, op, stepEdit: null, stepBack: gone.session.history.cursor < gone.session.history.commands.length };
  }
  const rank = (ref: Ref): number => { const e = faceEdit(sc, ref); return !e || !("step" in e) || e.step !== id ? 0 : e.kind === "depth" ? (e.along === 1 ? 3 : 2) : 1; };
  let face: Ref | null = null, best = 0;
  for (const p of Object.values(sc.parts)) if (p.kind === "plane" && p.origin === "body") { const k = rank(p.ref); if (k > best) { best = k; face = p.ref; } }
  if (face) {
    const begun = beginOp({ ...gone, grab: null, session: { ...gone.session, click: { ...gone.session.click, selection: [face] }, message: null } }, "pushpull", now);
    // The number of the arrow is the step's own, the one its row shows (`asStepNumber`; `in_3017`, the recommendation taken): it was the thickness behind the face's middle, so 10 typed at "Push / pull 5 mm" cut the
    // block down to 10 mm in front of a hole (row 7 of `docs/reviews/modelling_session_2026-12-17.md`), and 10 typed at a step cut 5 deep left 10 mm under it (row 19). An extrusion or a push / pull whose end
    // face no longer changes this step (the pull would be a step of its own on top, `inOrder`) is not opened as that other thing under this step's pencil: its number is in its box in the list.
    const own = begun.op ? asStepNumber(begun.op, id) : null;
    if (own && (own.stepNumber || (kind !== "extrude" && kind !== "pushPull"))) return { ...begun, op: own, stepEdit: null, stepBack: begun.session.history.cursor < begun.session.history.commands.length };
  }
  return { ...gone, stepSel: id, stepEdit: id }; // (the step whose numbers are opened is the chosen one, as on every other way out of here: a row chosen before, a step just moved, stayed the chosen one, and Delete in the list would have taken that one out, `in_2740`)
}

// ---- a repeat being set up (`in_141`): it is its own state, not an operation, so Move and the rest can still be used while it is up ----
/** Start a repeat of what is selected (a copy is a repeat of two). A circular one gets its pivot parts: a point, a point at the middle of what is repeated, a line between. */
/** A quick copy (`in_386`, Ctrl+C / Ctrl+V): one copy beside the thing, at the distance a repeat starts with, made at once with nothing to set; the arrows of a repeat are there to change it. */
function doQuickCopy(s: AppState): AppState {
  const say = (message: string): AppState => ({ ...s, menu: null, session: { ...s.session, message } });
  if (s.repeat) return say("apply or cancel the repeat that is open first");
  const sc = sceneOf(s.session);
  const r = startOp(sc, selectionOf(s.session), "copy", viewAxes(s.cam));
  if (!r.ok) return say(r.why);
  const cmd = patternCommand(sc, r.op);
  if (!cmd) return say("nothing to copy");
  const next = run(s.session, cmd);
  return { ...s, menu: null, op: null, tool: null, session: next.message ? next : { ...next, message: null } };
}
/** Ctrl+C and the menu's Copy (`in_435`): what is selected is captured, nothing is made; Ctrl+V pastes it. */
/** A ring item chosen with nothing selected waits for what to click, then runs (`in_951`, `in_3181`). */
const waitFor = (s: AppState, id: string, label: string, icon: string, why: string): AppState => ({ ...s, menu: null, picking: null, awaiting: { id, label, icon, why }, session: { ...s.session, message: null } });
/** A whole body named by its own id, which stays the same when a second body is made (a lone body is `b/body/o`, with others it is `b/<id>/o`: the clipboard lost the first after the first paste, `bodies-04`). */
const canonical = (sc: ReturnType<typeof sceneOf>, r: Ref): Ref => { const p = sc.parts[r]; return p?.kind === "body" && p.id && r === "b/body/o" ? (`b/${p.id}/o` as Ref) : r; };
const inScene = (sc: ReturnType<typeof sceneOf>, r: Ref): Ref | null => { if (sc.parts[r]) return r; const m = /^b\/(.+)\/o$/.exec(r); const b = m ? Object.values(sc.parts).find((p) => p.kind === "body" && p.id === m[1]) : undefined; return b ? b.ref : null; };
function doCopyCapture(s: AppState, /** the part the right click was on, when the ring's Copy is what was chosen: with nothing selected its body is copied, as the other items of Repeat take it (`view-08`) */ over: Ref | null = null): AppState {
  // (a face, an edge or a corner of a body is enough to copy the body: Ctrl+C with a pin's round face selected was answered with the sentence about holes, and a flat face left a copy that did not paste, `in_2689`, `multi-copy-with-face-selected-says-hole`)
  const under = over && !selectionOf(s.session).length && sceneOf(s.session).parts[over]?.origin === "body" ? [over] : [];
  const sel = [...new Set([...selectionOf(s.session), ...under].map((r) => { const p = sceneOf(s.session).parts[r]; return p && p.kind !== "body" && p.origin === "body" ? objectOf(sceneOf(s.session), r) : r; }))];
  if (!sel.length) return waitFor(s, "op:copy", "Copy", "copy", "select something to copy");
  const r = startOp(sceneOf(s.session), sel, "copy", viewAxes(s.cam));
  if (!r.ok) return { ...s, menu: null, session: { ...s.session, message: r.why } };
  return { ...s, menu: null, clipboard: sel.map((r) => canonical(sceneOf(s.session), r)), session: { ...s.session, message: drawnFigure(sceneOf(s.session), sel.map((r) => sceneOf(s.session).parts[r]).filter((p): p is Part => !!p)).length ? "copied: Ctrl+V pastes it beside the original, or onto a face or sketch plane you select first" : "copied: Ctrl+V puts a copy of the body beside it, and each next one beside the one before" } }; // (a body is always pasted beside, `bodies-07`)
}
/** Ctrl+V and the menu's Paste (`in_435`): a drawn figure is pasted as parts of its own, at the distance a copy begins with, or onto the surface that is selected; a body is copied beside itself. */
const pastes = new WeakMap<object, number>(); // (how many times what was copied has been pasted: each paste goes one step further on, not on top of the one before, `sketch-paste-stacks-copies`)
/** A paste of whole bodies is made by the page, which holds the kernel: the bodies to copy and how far beside them the copy stands, or null when what was copied is not bodies (`in_2685`). */
export function pasteBodiesPlan(s: AppState): { ids: string[]; shift: Vec3; label: string } | null {
  if (!s.clipboard?.length || s.repeat) return null;
  const sc = sceneOf(s.session);
  const clip = s.clipboard.map((r) => inScene(sc, r)).filter((r): r is Ref => !!r);
  const parts = clip.map((r) => sc.parts[r]).filter((p): p is Part => !!p);
  if (!parts.length || parts.some((p) => p.kind !== "body" || !p.id) || drawnFigure(sc, parts).length) return null;
  const r = startOp(sc, clip, "copy", viewAxes(s.cam));
  const move = r.ok ? placements("linear", patternValues(r.op))[0]?.move ?? [0, 0, 0] : ([0, 0, 0] as Vec3);
  return { ids: parts.map((p) => (p as { id?: string }).id!), shift: [move[0]!, move[1]!, move[2]!], label: parts.length === 1 ? `${bodyLabel(sc, parts[0]!.ref)} copy` : "Copy" };
}
function doPaste(s: AppState): AppState {
  const say = (message: string): AppState => ({ ...s, menu: null, session: { ...s.session, message } });
  if (!s.clipboard?.length) return say("nothing is copied: select something and press Ctrl+C");
  if (s.repeat) return say("apply or cancel the repeat that is open first");
  const sc = sceneOf(s.session);
  const clip = s.clipboard.map((r) => inScene(sc, r)).filter((r): r is Ref => !!r);
  const parts = clip.map((r) => sc.parts[r]).filter((p): p is Part => !!p);
  if (!parts.length) return say("what was copied is gone");
  const drawn = drawnFigure(sc, parts);
  if (!drawn.length) { // a body: a copy beside it (its own, as before)
    const before = new Set(Object.keys(sc.parts));
    const done = doQuickCopy({ ...s, session: { ...s.session, click: { ...s.session.click, selection: [...clip] } } });
    // the next paste copies the copy just made, so each one stands beside the one before it and not on it (`bodies-04`)
    const fresh = Object.values(sceneOf(done.session).parts).find((p) => p.kind === "body" && !before.has(p.ref));
    return fresh ? { ...done, clipboard: [canonical(sceneOf(done.session), fresh.ref)] } : done;
  }
  const r = startOp(sc, drawn, "copy", viewAxes(s.cam));
  const move = r.ok ? placements("linear", patternValues(r.op))[0]?.move ?? [0, 0, 0] : ([0, 0, 0] as Vec3);
  // a surface selected (a face, a sketch's plane) takes the paste, unless it is the thing copied itself
  const sel = selectionOf(s.session);
  const here = sel.length === 1 && !s.clipboard.includes(sel[0]!) && !drawn.includes(sel[0]!) ? surfaceOf(sc, sel[0]!) : null;
  const n = pastes.get(s.clipboard) ?? 0;
  const made = pasteFigure(sc, drawn, [move[0]! * (n + 1), move[1]! * (n + 1), move[2]! * (n + 1)] as Vec3, here);
  if (!made) return say("nothing to paste");
  const next = run(s.session, made.command);
  if (next.message) return say(next.message);
  pastes.set(s.clipboard, n + 1);
  return { ...s, menu: null, op: null, tool: null, session: { ...next, message: null, click: { ...next.click, selection: made.made.filter((q) => q in sceneOf(next).parts) } } };
}
function doRepeatBegin(s: AppState, kind: "linear" | "circular"): AppState {
  const say = (message: string): AppState => ({ ...s, menu: null, session: { ...s.session, message } });
  if (s.repeat) return say("apply or cancel the repeat that is open first");
  const r = startOp(sceneOf(s.session), selectionOf(s.session), kind, viewAxes(s.cam), { row: s.stepSel }); // (it may be of one feature: a face of it, or its row chosen in the History list, `dec_feature_feature_repeat`, `in_2704`)
  if (!r.ok) return !selectionOf(s.session).length && s.stepSel === null ? waitFor(s, `op:${kind}`, kind === "linear" ? "Line repeat" : "Round repeat", kind, r.why) : say(r.why);
  let session = s.session;
  let pivot = null;
  if (r.op.kind === "circular") {
    const made = pivotCommands(sceneOf(session), r.op);
    const next = run(session, made.command);
    if (next.message) return say(next.message);
    session = next;
    pivot = made.parts;
  }
  const what = featureSaid(sceneOf(s.session), r.op); // (which of the two is repeated, or why the whole body is: never chosen without a word)
  return { ...s, menu: null, op: null, tool: null, session: { ...session, message: [what, kind === "circular" ? "Round repeat: type the number of copies and press Enter. To turn them about another point, click the ball at the centre, click that point and press Enter" /* (it began with no word of how its centre is set, `in_2689`, `onshape-sketch-round-repeat-centre-hidden`) */ : null].filter((x) => !!x).join(". ") || null }, repeat: { op: r.op, pivot, chosen: kind === "linear" ? repeatArrow(r.op) : null, help: null } };
}
/** The arrow of a line repeat that is in use as it opens: the one that counts the copies along the direction they go. */
const repeatArrow = (op: Op): string => `cnt:${"xyz"[op.along ?? 0]}`;
/** Change an open repeat to the other kind (`in_382`): what was set for the one it leaves is kept, so coming back finds it as it was; a circular one's pivot parts go and come back with it. */
function doRepeatSwitch(s: AppState, to: "linear" | "circular"): AppState {
  const r = s.repeat!;
  const from = r.op.kind === "circular" ? "circular" : "linear";
  if (from === to) return s;
  const sc = sceneOf(s.session);
  const left = liveRepeat(sc, r); // (the pivot as it is now)
  const stash = { ...r.stash, [from]: left };
  let op = stash[to];
  if (!op) {
    const st = startOp(sc, left.target === "plane" ? left.parts : selectionOf(s.session), to, viewAxes(s.cam), left.feat ? { row: left.feat.step } : null);
    if (!st.ok) return { ...s, session: { ...s.session, message: st.why } };
    op = st.op;
  }
  if (left.feat && op.feat) op = repeatWhat(sc, op, left.feat.on); // (the other kind of repeat is of the same thing, this feature or the whole body, also when it was set aside before the choice was changed)
  let session = s.session;
  if (r.pivot) session = run(session, { type: "deleteParts", refs: [r.pivot.centre, r.pivot.point, r.pivot.line].filter((x) => x in sceneOf(session).parts) });
  let pivot = null;
  if (to === "circular") {
    const made = pivotCommands(sceneOf(session), op);
    const next = run(session, made.command);
    if (next.message) return { ...s, session: next };
    session = next;
    pivot = made.parts;
  }
  return { ...s, session: { ...session, message: featureSaid(sc, op) /* (which of the two the other kind repeats is said again; nothing for a repeat with no feature to offer) */ }, handleSel: null, repeat: { op, pivot, chosen: null, help: null, stash } };
}
/** Reopen the repeat of the body that is a step of the history (from its row in the History list). */
function doRepeatEditStep(s: AppState, id: string): AppState {
  const say = (message: string): AppState => ({ ...s, menu: null, session: { ...s.session, message } });
  if (s.repeat) return say("apply or cancel the repeat that is open first");
  const sc = sceneOf(s.session);
  const st = sc.steps.find((x) => x.id === id && x.type === "pattern");
  if (!st) return say("that step is not a repeat");
  if (st.params.mode === "path") return say("select the body and press Path repeat to change this one"); // (a repeat along a path has its own rules, `dec_path_repeat`)
  const kind = st.params.mode === "circular" ? "circular" : "linear";
  const r = startOp(sc, [st.parts[0] && sc.parts[st.parts[0]] ? st.parts[0] : BODY_OBJECT], kind, viewAxes(s.cam)); // (the body the repeat was made of, when it was one of several)
  if (!r.ok) return say(r.why);
  const names = kind === "linear" ? ["nx", "dx", "ny", "dy", "nz", "dz"] : ["count", "angle", "axis", "px", "py", "pz"];
  const start = names.map((n, i) => Number(st.params[n] ?? r.op.patStart?.[i] ?? 0));
  const along = [0, 1, 2].find((i) => kind === "linear" && (start[2 * i] ?? 1) > 1) ?? r.op.along ?? 0;
  const feat = featOfStep(sc, st); // (a repeat of one feature: the bar shows which it is of, and can turn it to the whole body, `dec_feature_feature_repeat`)
  return openRepeat({ ...s, panel: null }, { ...r.op, patStart: start, pat: start.map(() => ""), along: along as 0 | 1 | 2, editStep: id, ...(feat ? { feat } : {}) });
}
/** The repeat state for an operation that is already made (the circular one needs its pivot parts). */
function openRepeat(s: AppState, op: Op): AppState {
  let session = s.session;
  let pivot = null;
  if (op.kind === "circular") {
    const made = pivotCommands(sceneOf(session), op);
    const next = run(session, made.command);
    if (next.message) return { ...s, menu: null, session: next };
    session = next;
    pivot = made.parts;
  }
  // (a line repeat opened again stands as it did when it was made (`doRepeatBegin`): the arrow along which its copies go is the one in use, so its two number bubbles are up, Tab goes between them and the bar says
  // which number a typed one is. It opened with no arrow in use: no bubbles, and a number typed went to the distance without a word, `in_3017`, row 23 of `docs/reviews/modelling_session_2026-12-17.md`)
  const r: Repeat = { op, pivot, chosen: op.kind === "linear" ? repeatArrow(op) : null, help: null };
  return { ...s, menu: null, op: null, tool: null, session: { ...session, message: null }, repeat: advanceHelp(r) };
}
const COPIES_FLAT = "copies 0 apart would lie on each other: give the distance between them";
export function doRepeatApply(s: AppState): AppState {
  if (!s.repeat) return s;
  const vals = patternValues(liveRepeat(sceneOf(s.session), s.repeat));
  const linear = s.repeat.op.kind === "linear";
  const countAt = linear ? [0, 2, 4] : [0];
  const badCount = countAt.find((k) => vals[k] === undefined || !Number.isFinite(vals[k]!) || vals[k]! < 1 || Math.abs(vals[k]! - Math.round(vals[k]!)) > 1e-9);
  if (badCount !== undefined) return { ...s, session: { ...s.session, message: `a number of copies is a whole number, 1 or more (it is ${vals[badCount] ?? "not a number"})` } }; // (said, not made into another number: -3 was 1 and 2.5 was 3, `bodies-10`)
  const flat = linear ? [[0, 1], [2, 3], [4, 5]].find(([n, d]) => vals[n!]! > 1 && Math.abs(vals[d!]!) < 1e-9) : vals[0]! > 1 && Math.abs(vals[1] ?? 0) < 1e-9 ? [0, 1] : undefined; // (round: copies spread over 0 degrees lie on each other too, it made a step of nothing, `view-09`, `in_4151`)
  if (flat) return { ...s, repeat: { ...s.repeat, typing: undefined }, session: { ...s.session, message: COPIES_FLAT } }; // (the next number typed begins anew)
  const total = linear ? countAt.reduce((n, k) => n * vals[k]!, 1) : vals[0]!;
  if (total > MOST) return { ...s, session: { ...s.session, message: `Limit of ${MOST} copies before invalid geometry: lower the number of copies` } }; // (it made nothing and said nothing, `view-03`, `in_2670`)
  const hard = hardCopies(sceneOf(s.session), liveRepeat(sceneOf(s.session), s.repeat)); // (copies of hard bodies that would run into hard bodies are refused, `in_475`)
  if (hard) return { ...s, session: { ...s.session, message: hard.why } };
  if (s.repeat.independent && s.repeat.op.target !== "plane" && !s.repeat.op.feat?.on) { // (copies that stand alone: the pivot parts go now, the copies are made from the body's exact shape by main, `in_2685`)
    const sc = sceneOf(s.session);
    const live = liveRepeat(sc, s.repeat);
    const parts = live.parts.map((r) => sc.parts[r]).filter((p): p is Part => !!p);
    const ids = parts.filter((p) => p.kind === "body").map((p) => (p as { id?: string }).id).filter((x): x is string => !!x);
    const places = placements(live.kind === "circular" ? "circular" : "linear", vals);
    if (!ids.length || !places.length) return { ...s, session: { ...s.session, message: "there is nothing to repeat yet: more than one copy" } };
    const drop = repeatCancel(sc, s.repeat);
    const dropped = drop ? run(s.session, drop) : s.session;
    return { ...s, session: { ...dropped, message: null, click: { ...dropped.click, selection: [] } }, repeat: null, op: null, spread: null, hoverPoint: null, freezeRepeat: { ids, places, label: parts.length === 1 ? `${bodyLabel(sc, parts[0]!.ref)} copy` : "Copy" } };
  }
  const cmd = repeatApply(sceneOf(s.session), s.repeat);
  if (!cmd) return { ...s, session: { ...s.session, message: "there is nothing to repeat yet: more than one copy" } };
  const next = run(s.session, cmd, { typed: repeatTyped(s.repeat.op) });
  if (next.message) return { ...s, session: next };
  return { ...s, session: { ...next, click: { ...next.click, selection: [] } }, repeat: null, op: null, spread: null, hoverPoint: null };
}
export function doRepeatCancel(s: AppState): AppState {
  if (!s.repeat) return s;
  const cmd = repeatCancel(sceneOf(s.session), s.repeat);
  const next = cmd ? run(s.session, cmd) : s.session;
  return { ...s, session: { ...next, message: null }, repeat: null, op: null };
}
/** A click on a ring of a circular repeat makes that axis the one the copies turn about (it does not need to be dragged). */
export function setRepeatAxis(s: AppState, axis: number): AppState {
  if (!s.repeat) return s;
  const pat = [...s.repeat.op.pat];
  pat[2] = String(axis);
  return { ...s, repeat: { ...s.repeat, op: { ...s.repeat.op, pat } } };
}

