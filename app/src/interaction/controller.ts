// The controller: applies one intent to the app state. All behaviour of the pointer, the click grammar, the camera and the menu is decided here, in plain
// functions (`inv_no_logic_in_ui`): the UI only draws the state and the platform only reports devices. The work is in `control/`, one file per concern:
// `viewing` (camera), `pointer` (hover, click, menu), `modal` (tools, operations, typing, edits).
import { cutting } from "./control/cutter.ts";
import { openFit } from "./fits.ts";
import type { BodySnap } from "./bodysnap.ts";
import { settleSnaps } from "./bodysnap.ts";
import { snapAligned, settleAligned } from "./align.ts";
import { planeCutOf, planeOfTool } from "./control/section.ts";
import { droppedBy } from "./dropped.ts";
import { repickOf, repickReduce } from "./repick.ts";
import type { Intent } from "../shared/input.ts";
import { figureRefs, isLinked } from "../operation/scene.ts";
import { LINK_WORDS } from "./linkstate.ts";
import { rejoined } from "./relinkline.ts";
import { sketchIdOf, sketchOfSelection, planeOfSketch, sketchesOfStep, toolSketchIds, sketchShown } from "../operation/ownership.ts";
import { linePairs } from "./linepairs.ts";
import { endsOperation } from "./opfamily.ts";
import { refusedNow, isLive, setSections, sectionsOf, planeMadeBy } from "./operations.ts";
import type { Ref } from "../shared/ref.ts";
import type { AppState, Env } from "./control/state.ts";
import { animateTo, foreignSelection } from "./control/state.ts";
import { doFitDrag, doHover, doClick, doMenu, doHold, doTapAim, doMovePoint, settleAwaiting } from "./control/pointer.ts";
import { doCut } from "./control/select.ts";
import { roundReach } from "./pattern.ts";
import { bringIntoView, zoomOutToShow, doPan, doWalk, doSwivel, doTurn, arrowsTurnView, doZoom, doLook, doStandardView, doHome, doFitAll, doResetView } from "./control/viewing.ts";
import { doDragMove, doDragEnd, activeOp } from "./control/handles.ts";
import { doSimilarRule, doGroup, doUngroup, alignAgain } from "./control/select.ts";
import { doBodiesAction } from "./control/bodies.ts";
import { doMotionKind, doMotionKeep, doMotionLink, doMotionRest, doMotionFix } from "./control/motion.ts";
import { setPlaying, reverseMotion, motionHolds, setSpeed } from "./motion.ts";
import { solveContact } from "./contact.ts";
import { doStepGo, doStepInsert, doStepSet, doStepLink, doParamSet, doParamRemove } from "./control/history.ts";
import { sketchLabel } from "./panels.ts";
import { turnToPlane } from "./control/section.ts";
import { doFit, doFitPull, formulaTyping, formulaValue, numberTyping, doStepPencil, doStepNumber, doApply, doBegin, doTyped, doEntry, doPanel, doPanelRow, doStepMove, doRepeatApply, doRepeatCancel, doEscape, doBuildNext, doRunAction, squareUp, doDelete, doUndo, doRedo, doRelation } from "./control/modal.ts";
import { bodiesOfSelection } from "./objects.ts";
import { dropRedo, goToCursor, hoverOn, run, scene as sceneOf, selection as selectionOf } from "./session.ts";
import { whileExploded, doExplodeAt, doExplodeReset, doExplodeApply } from "./control/assembly.ts";
import { repeatWhat, featureSaid } from "./featurerepeat.ts";
import { stepOption, activateOption, similarOf } from "./options.ts";
import { loftChoice } from "./loft.ts";
import { orientApply, storePose } from "./control/pose.ts";
import { settings } from "../shared/settings.ts";
import { guideSnaps, OFFER_ALL } from "./suggest.ts";
import type { Command } from "../operation/commands.ts";
import { projector, frame, sideOf, homeCamera, basis, orbit } from "./camera.ts";
import { noteSeen } from "./lastseen.ts";
import type { Vec3 } from "../math/vec.ts";
import { gizmoOf } from "./control/handles.ts";
import { offsetNear } from "./offset.ts";
import { armTool, armText } from "./tools.ts";
import { PROJECT_WORDS } from "./project.ts";
import { normalOfPlane } from "../operation/part.ts";
import { add, sub, scale, dot } from "../math/vec.ts";
import { bodyLabel, plainBodyName } from "../operation/bodynames.ts";
import { withCanceled } from "./control/canceled.ts";
import { pickOf } from "./control/state.ts";
import { RADIUS_LEAST, RADIUS_MOST } from "./pickarea.ts";
/** The wheel turned up makes the brush wider, turned down narrower. */
const brushSized = (radius: number | undefined, factor: number): number => Math.min(RADIUS_MOST, Math.max(RADIUS_LEAST, (radius ?? 30) * (factor < 1 ? 1.15 : 1 / 1.15)));

/** Whether another body than `id` (a body's) goes by this name, given or its own number. */
const bodyNameTaken = (sc: ReturnType<typeof sceneOf>, id: string, name: string): boolean => {
  const bodies = Object.values(sc.parts).filter((p) => p.kind === "body");
  return name !== "" && bodies.some((p) => p.id === id) && bodies.some((p) => p.id !== id && plainBodyName(bodyLabel(sc, p.ref)) === plainBodyName(name));
};

export { createState } from "./control/state.ts";
/**
 * The alignments that were applied, looked at again in the model as it is now (`align.ts` `settleAligned`). The part of the body that moved has another name after the move: it is selected again under it, when
 * nothing else was chosen meanwhile (`before`: what was selected before this input).
 */
function alignedSettled(next: AppState, before: readonly Ref[]): AppState {
  const [sel, parts] = [selectionOf(next.session), sceneOf(next.session).parts];
  const steady = sel.every((r) => before.includes(r)) && before.every((r) => sel.includes(r) || !(r in parts));
  // (an arrow of a Move that is open, dragged: the step it makes empties the selection, `handles.ts` `doDragEnd`, while the body is still the one being moved. The bodies of that operation count as selected
  // while nothing else is, so what holds the body holds it for its arrows too; selecting something else, Esc or a click on blank ends the operation or fills the selection, and the entries go, below)
  const op = next.op;
  const moved = !sel.length && op && op.target === "body" && (op.kind === "move" || op.kind === "rotate") ? op.parts.filter((q) => parts[q]?.kind === "body") : [];
  const r = settleAligned(sceneOf(next.session), next.aligned, sel, !!next.session.outcome.kernel?.stale, steady, moved);
  return r.held === next.aligned && r.selection === sel ? next : { ...next, aligned: [...r.held], session: r.selection === sel ? next.session : { ...next.session, click: { ...next.session.click, selection: [...r.selection] } } };
}
/**
 * The kernel's answer for the last step was an error and the step was taken back (the cursor is before where it was): an operation that goes on after the drag (a pull, a revolve, a fillet) stays open, as it does
 * when the step is refused at once, so the arrow can be taken again; anything else is over (`in_648`: a spiral arrow pulled a little made too small an advance and the whole revolve was dropped).
 */
export function afterTakenBack(s: AppState, before: number, now = 0): AppState {
  if (s.snapsDue) s = snapsSettled(s, s.snapsDue, now); // (the snaps of a drag that ended before this answer: only now are the dragged parts where the drag put them)
  if (s.aligned.length) s = alignedSettled(s, selectionOf(s.session)); // (the kernel's answer has come, outside any input: the parts of an alignment applied meanwhile have their new names only now, and its padlock is shown from them)
  if (s.session.history.cursor >= before) return s;
  s = { ...s, session: dropRedo(s.session) };
  if (s.session.message) s = { ...s, tookBack: { why: s.session.message, at: now } }; // (the reason stays when the next click clears the message line, `in_2031`)
  return { ...s, drag: null, op: s.op && isLive(s.op) ? { ...s.op, made: false } : null };
}
/** The snaps of a drag, settled in the model that has the drag's step (`bodysnap.ts` `settleSnaps`), as alignments that were applied: added to those held, but not one that is held already (the same row between the same two parts; another row between them, Centred after Touching, is another alignment). */
function withSnapsAligned(next: AppState, settled: ReturnType<typeof settleSnaps>): AppState {
  const had = (e: { row: string; a: { ref: Ref }; b: { ref: Ref } }) => next.aligned.some((x) => x.row === e.row && x.a.ref === e.a.ref && x.b.ref === e.b.ref);
  const more = settled.length ? snapAligned(next.session.history.scene, settled).filter((e) => !had(e)) : [];
  return more.length ? { ...next, aligned: [...next.aligned, ...more] } : next;
}
/**
 * The snaps a drag held when it ended before the model's answer for its step had come (`AppState.snapsDue`), settled now that the kernel has answered: offered and remembered exactly as `reduce` does at once
 * when the answer is already there. A step that was taken back (the cursor is before where the drag left it) had no snaps; an answer that is still not this model's leaves them waiting.
 */
function snapsSettled(s: AppState, due: { snaps: BodySnap[]; cursor: number }, now: number): AppState {
  if (s.session.history.cursor < due.cursor) return { ...s, snapsDue: null };
  if (s.session.outcome.kernel?.stale) return s;
  const settled = settleSnaps(s.session.history.scene, due.snaps);
  const mates = settled.filter((m) => m.kind.startsWith("mate:"));
  const next: AppState = mates.length ? { ...s, recent: { refs: s.recent?.refs ?? [], at: now, snaps: [...mates, ...(s.recent?.snaps ?? [])] } } : s; // (the offer stands from when it can first be seen, not from the end of the drag)
  return { ...withSnapsAligned(next, settled), snapsDue: null };
}
export type { AppState } from "./control/state.ts";
export { advance, gridPlaneOf } from "./control/viewing.ts";
export { stop as stopView } from "./control/state.ts";
export { pivotOf, planeOf, objectOf } from "./objects.ts";

/** The operations that make a body: beginning one ends the sketch (`in_1938`). */
/** operations that leave sketch mode when they work on a body or a plane (`in_2398`) */
const LEAVES_ON_BODY = new Set<string>(["move", "rotate", "scale", "hollow", "split", "edge", "mirror", "linear", "circular", "copy"]);
const ENDS_SKETCH = new Set<string>(["extrude", "pushpull", "revolve", "loft", "sweep"]);
const RESUMING = new Set<Intent["type"]>(["hover", "hoverEnd", "click", "orbit", "pan", "zoom", "dragEnd", "look", "standardView", "typed", "entry"]);

/** Apply one intent. A command that was refused for breaking constraints starts the flash. */
/**
 * The point under the middle of the view on the sketch's plane. A straight view does not show how deep its target lies (a pan stays in the screen's plane, a zoom at the pointer keeps the depth), so turning about a
 * target off the plane threw what had been drawn towards an edge of the screen (`in_3154`). Moving the target there along the line of sight changes nothing in a straight view and makes the turn hold on the plane.
 */
function aimOnPlane(cam: AppState["cam"], on: NonNullable<AppState["sketchOn"]>): Vec3 {
  const f = basis(cam).forward,
    to = sub(on.centre, cam.target),
    fn = dot(f, on.n),
    t = Math.abs(fn) > 0.2 ? dot(to, on.n) / fn : dot(to, f); // (a plane seen all but edge on: the depth of its middle)
  return [cam.target[0] + f[0] * t, cam.target[1] + f[1] * t, cam.target[2] + f[2] * t];
}
/**
 * The 3D view a sketch seen straight on is left for: the view that was held when the sketch was entered (`in_2691` question 27, `in_2689`, `change-view-thrown-to-home-angle-after-every-sketch`). `back` (Exit sketch):
 * its target and distance too, so it is that view again; else (a body begun in the sketch) the target and distance of now, the target on the sketch's plane. When that view was itself straight, or all but along
 * the sketch's normal (the arrow of the figure would point at the eye, `firstrun-04`, `in_2682`), or none was kept: the home angle, from the view of now.
 */
function leftSketchView(cam: AppState["cam"], on: AppState["sketchOn"], back = false): AppState["cam"] {
  const v = on?.view, home = homeCamera();
  const along = v && on ? Math.abs(dot(basis({ ...cam, azimuth: v.azimuth, elevation: v.elevation }).forward, on.n)) : 1;
  const kept = v && !v.straight && along < Math.sin(1.3) ? v : null; // (1.3 rad off the plane, as the tilt of `in_2682`)
  const to = kept ?? home;
  const where = back && kept?.target && kept.distance ? { target: kept.target, distance: kept.distance } : on ? { target: aimOnPlane(cam, on) } : {};
  return { ...cam, ...where, straight: false, mix: undefined, azimuth: to.azimuth, elevation: to.elevation };
}
/** A straight view about to turn: its target goes onto the sketch's plane first (nothing moves on the screen), so the turn holds what is drawn. */
const holdOnPlane = (s: AppState, on: NonNullable<AppState["sketchOn"]>): AppState => (s.cam.straight ? { ...s, cam: { ...s.cam, target: aimOnPlane(s.cam, on) } } : s);
/** Exit sketch: where the view goes. Judged by where it is going, so a press while it is still turning into the sketch is not missed. */
function exitSketchView(s: AppState, out: AppState, now: number): AppState {
  const cam = s.anim?.to ?? s.cam, on = s.sketchOn;
  if (cam.straight) { // (the view was straight at the sketch: it turns back to 3D, else the figure's arrow points at the eye and is not seen, `firstrun-04`)
    const from = on && s.cam.straight ? { ...s.cam, target: aimOnPlane(s.cam, on) } : s.cam;
    return animateTo({ ...out, cam: from }, leftSketchView(cam, on, true), now);
  }
  if (Math.abs(cam.elevation) <= 1.3) return out;
  // looking all but straight down on the plane: the arrow of the figure would point at the eye, so the view tilts to the 3D angle too, about what is on the plane in the middle of the view (`in_2682`)
  const tilt = Math.sign(cam.elevation) * homeCamera().elevation - cam.elevation;
  return animateTo(out, orbit(cam, 0, tilt, on ? aimOnPlane(cam, on) : undefined), now);
}
/** The middle of a sketch's lines, where the notice that it was hidden comes from (null: it has none). */
function middleOfSketch(sc: ReturnType<typeof sceneOf>, k: string): Vec3 | null {
  const others = new Set(Object.values(sc.parts).filter((p) => sketchIdOf(sc, p.ref) !== k).map((p) => p.ref));
  const pts = linePairs(sc, others), n = pts.length / 3;
  return n ? ([0, 1, 2].map((a) => pts.reduce((sum, v, j) => (j % 3 === a ? sum + v : sum), 0) / n) as unknown as Vec3) : null;
}

export function reduce(s: AppState, i: Intent, env: Env): AppState {
  return withCanceled(s, i, (a, b) => reduceAll(a, b, env));
}
function reduceAll(s: AppState, i: Intent, env: Env): AppState {
  if (!s.repick) return cutting(s, i, env, reduceOpen);
  const picking = repickOf(s); // (Pick again takes every intent, `repick.ts`; one left over from another project is let go)
  return picking ? repickReduce(s, picking, i, env, reduceOpen) : reduceOpen({ ...s, repick: null }, i, env);
}
function reduceOpen(s: AppState, i: Intent, env: Env): AppState {
  if ((s.keys.shift || s.keys.ctrl) && i.type === "click" && !i.shift && !s.tool && !s.op && !s.repeat && !s.cut && !s.picking) i = { ...i, shift: true }; // (a latched Shift or Ctrl key on a phone: a tap is a Shift click, as Ctrl click is with the mouse, `in_2815`)
  if (i.type === "click" && refusedNow(s.op)) s = { ...s, op: null, drag: null, flash: null, session: { ...s.session, message: null } }; // (a click after a refused number lets it go: it is not tried again)
  // a press outside an operation that is open ends it, as a click in the view does: what the operation made is kept (applied, as the check does), and then the press does what it does.
  // What is inside an operation's family and what is outside is one table (`opfamily.ts`, `in_2007`).
  const outside = !!s.op && endsOperation(i);
  const applied = outside ? doApply(s) : s;
  let next = apply(outside && !applied.op ? { ...applied, drag: null, gizmoHover: null } : s, i, env);
  if (next.bodyConstraints.length) { // (the constraints of a body or a face that is no longer selected go back off, `in_1177`)
    const sel = selectionOf(next.session), bodies = bodiesOfSelection(sceneOf(next.session), sel);
    const kept = next.bodyConstraints.filter((r) => bodies.has(r) || sel.includes(r));
    if (kept.length !== next.bodyConstraints.length) next = { ...next, bodyConstraints: kept };
  }
  if (next.consFor && !selectionOf(next.session).includes(next.consFor)) next = { ...next, consFor: null }; // (the constraints icon of a double clicked body goes when it is no longer selected, `in_1160`)
  // the clearance tool asked for from a sketch: the sketch is closed for it, as for any operation that needs it closed
  if (next.panel === "fits" && s.panel !== "fits" && (next.sketchOn || next.tool) && !next.op && !next.repeat && !next.cut && !next.picking && !next.awaiting) next = { ...next, sketchOn: null, sketchBack: null, tool: null, resume: null };
  // the clearance tool is open while its list is: another tool taken up puts both away, for its clicks would be caught (`dec_clearance_tool`)
  if (next.panel === "fits" && (next.tool || next.op || next.repeat || next.cut || next.sketchOn || next.picking || next.awaiting)) next = { ...next, panel: null, fitting: null, ...(s.panel === "fits" ? {} : { session: { ...next.session, message: "finish or cancel what is open first" } }) };
  else if (next.panel === "fits" && !next.fitting) next = { ...next, fitting: openFit(sceneOf(next.session), selectionOf(next.session)), session: { ...next.session, click: { ...next.session.click, selection: [] } } };
  else if (next.panel !== "fits" && next.fitting) next = { ...next, fitting: null };
  if (next.motion && sceneOf(next.session) !== sceneOf(s.session)) { const held = motionHolds(sceneOf(next.session), next.motion); next = held === next.motion ? next : { ...next, motion: held }; } // (what a motion moves is deleted or undone: it stops, `in_1129`)
  if (i.type === "sizeKind" || i.type === "loftKind" || i.type === "similarRule" || i.type === "cut") next = { ...next, optionAt: null }; // (an option chosen by the pointer: the keyboard's place in the bar starts from there again, `in_664`)
  if (next.cam !== s.cam || next.session.history.scene !== s.session.history.scene || next.lastSeen === null) next = noteSeen(next, env.w, env.h, projector(next.cam, env.w, env.h).project as (p: Vec3) => [number, number]); // (what was last in view, for Reset camera, `in_303`)
  if (next.awaiting && next.session.click.selection.join("|") !== s.session.click.selection.join("|")) next = settleAwaiting(next, env.now); // (what a pressed, dimmed item waited for is selected: it runs, `in_951`)
  // a sketch tool begun on a plane takes the plane: the view stays cut along it until Exit sketch (`in_1375`)
  if (next.tool) { // (a tool on another plane than the one the cut is along takes the cut to its plane: the cut follows what is being drawn on, `in_1377`)
    const on = planeCutOf(next, planeOfTool(next), false);
    const same = (a: { centre: Vec3; n: Vec3 }, b: { centre: Vec3; n: Vec3 }) => Math.abs(dot(a.n, b.n)) > 1 - 1e-6 && Math.abs(dot(sub(a.centre, b.centre), b.n)) < 1e-4;
    if (on && (!next.sketchOn || !same(next.sketchOn, on))) { const from = next.sketchOn && same(next.sketchOn, on) ? next.sketchOn.from : next.session.history.cursor; next = { ...next, sketchOn: !next.sketchOn || next.sketchOn.off ? { ...on, off: true, from } : { ...on, from } }; } // (the view is not cut by default, `in_2143`; the choice of the cut icon is kept, `in_1378`)
  }
  if (next.sketchOn && !(next.sketchOn.ref in sceneOf(next.session).parts)) next = { ...next, sketchOn: null }; // (the plane is gone: undone or deleted)
  // the plane being sketched on was made from another plane (`Plane.from`: a sketch on a cross section plane, `in_2704`) and went with it when that plane was moved or turned: sketch mode, and its cut, go with it
  if (next.sketchOn && sceneOf(next.session) !== sceneOf(s.session)) {
    const q = sceneOf(next.session).parts[next.sketchOn.ref], on = next.sketchOn;
    if (q?.kind === "plane" && q.origin === "drawn" && q.from && !q.onBody) {
      const n = normalOfPlane(q);
      if (Math.abs(dot(n, on.n)) < 1 - 1e-9 || Math.abs(dot(sub(q.at, on.centre), n)) > 1e-9) next = { ...next, sketchOn: { ...on, centre: q.at, n: dot(n, on.n) >= 0 ? n : [-n[0], -n[1], -n[2]] } };
    }
  }
  // making a body ends the sketch (`in_1936`, `in_1938`): when an extrude, a push / pull, a revolve, a loft or a sweep begins, sketch mode, its plane and its cut go. The cut is for seeing the plane that is drawn
  // on; a body pulled into the space it took away was clipped by it, and a pull into a body that it hid is a cut nobody could see. The view stays where it is. Esc on that operation, with nothing left
  // made, puts the sketch back as it was; the other shapes of the sketch stay drawn and can be picked and extruded from outside it.
  // any operation that is not sketching or viewing leaves sketch mode (`in_2398`): a move, turn, scale or hollow of a body or plane (of a drawn figure it is sketching), and the gear and model tools
  const ofBody = (o: NonNullable<typeof next.op>) => !!o.parts.length && !o.parts.every((r) => sceneOf(next.session).parts[r]?.origin === "drawn");
  const leaves = (o: NonNullable<typeof next.op>) => ENDS_SKETCH.has(o.kind) || (LEAVES_ON_BODY.has(o.kind) && ofBody(o));
  // a loft or a sweep waiting for what to click (`picking`) has begun too: the sketch is left then and not when the options open (`in_2664`), and what is clicked is picked from outside it
  const waiting = !!next.picking && !s.picking && !next.op && (ENDS_SKETCH.has(next.picking.kind) || next.picking.kind === "hollow" || next.picking.kind === "split"); // (a hollow and a split are only of a body)
  const begun = waiting || (!!next.op && (!s.op || s.op.kind !== next.op.kind) && leaves(next.op));
  if (next.sketchOn && !next.op && next.tool && (next.tool.kind === "gear" || next.tool.kind === "model" || next.tool.kind === "solid")) next = { ...next, sketchOn: null, sketchBack: null };
  // a boolean, and a repeat of a body, begun from a sketch close it too (a repeat of a drawn figure is part of the sketch); the "Sketch ended" note below offers the way back
  if (next.sketchOn && ((!!next.cut && !s.cut) || (!!next.repeat && !s.repeat && ofBody(next.repeat.op)))) next = { ...next, sketchOn: null, sketchBack: null, tool: null };
  // the view held when a sketch is entered is kept with it, for Exit sketch to go back to (`in_2691` question 27): it is the view before the press that began the sketch, and it stays through a change of the sketch's plane or cut
  if (next.sketchOn && !next.sketchOn.view) { const c = s.anim?.to ?? s.cam; next = { ...next, sketchOn: { ...next.sketchOn, view: s.sketchOn?.view ?? s.sketchBack?.view ?? { azimuth: c.azimuth, elevation: c.elevation, straight: c.straight, target: c.target, distance: c.distance } } }; }
  if (begun && next.sketchOn) {
    // an extrude or a pull begun in a sketch seen straight on: the view turns to 3D as Exit sketch turns it, else the new body is a flat outline and its arrow points at the eye (`in_2689`, `f360-view-stays-top-after-extrude`;
    // this path never passed through Exit sketch, `firstrun-04`). Not while something is dragged (the drag is worked out from the view), and not for a revolve, a loft or a sweep, which are set up by clicks in the flat view. Esc on it, with nothing made, puts the sketch back and the flat view with it.
    const turn = !!next.op && (next.op.kind === "extrude" || next.op.kind === "pushpull") && !next.drag && (next.anim?.to ?? next.cam).straight && sideOf(next.anim?.to ?? next.cam, next.sketchOn.n) !== 0; // (straight at the sketch's plane: a straight view from its side shows the height as it is)
    const flat = turn ? { azimuth: (next.anim?.to ?? next.cam).azimuth, elevation: (next.anim?.to ?? next.cam).elevation } : null;
    const left: AppState = { ...next, sketchBack: flat ? { ...next.sketchOn, flat } : next.sketchOn, sketchOn: null, tool: null };
    next = turn ? animateTo(holdOnPlane(left, next.sketchOn), leftSketchView(next.anim?.to ?? next.cam, next.sketchOn), env.now) : left;
  } else if (next.sketchBack && !next.sketchBack.flat && !next.sketchOn && !!next.op && !s.op && !!s.picking && ENDS_SKETCH.has(s.picking.kind) && (next.op.kind === "extrude" || next.op.kind === "pushpull") && !next.drag && (next.anim?.to ?? next.cam).straight && sideOf(next.anim?.to ?? next.cam, next.sketchBack.n) !== 0) {
    // the same turn when the extrude opens out of a wait that ended the sketch (E with nothing to extrude selected, then a click on the figure): the sketch was left at E, with no operation to turn for yet
    const c = next.anim?.to ?? next.cam, on = next.sketchBack;
    next = animateTo(holdOnPlane({ ...next, sketchBack: { ...on, flat: { azimuth: c.azimuth, elevation: c.elevation } } }, on), leftSketchView(c, on), env.now);
  } else if (next.sketchBack && !next.op && !next.picking) {
    const back = i.type === "escape" && !next.sketchOn && !next.tool && next.sketchBack.ref in sceneOf(next.session).parts && s.opBase !== null && next.session.history.cursor <= s.opBase;
    const { flat, ...kept } = next.sketchBack;
    next = { ...next, sketchBack: null, ...(back ? { sketchOn: kept } : {}) };
    if (back && flat) next = animateTo(next, { ...next.cam, mix: undefined, azimuth: flat.azimuth, elevation: flat.elevation, straight: true }, env.now); // (the sketch is back, seen straight on as it was)
  }
  // a sketch that was opened again is left (`in_1978`): if opening it had shown it through its step, it is put away as it was
  { const was = s.sketchOn?.edit ?? s.sketchBack?.edit, is = next.sketchOn?.edit ?? next.sketchBack?.edit;
    if (was && is?.id !== was.id && was.shown && next.showSketch === was.shown) next = { ...next, showSketch: null }; }
  // Project is a tool of the open sketch (`dec_feature_project_edges`): when the sketch is left, however it is left (Finish sketch, the sketch's pencil, Esc, its plane gone, an operation that ends it), Project stops
  // waiting with nothing made, so its bar goes and the next click is an ordinary click
  if (next.awaiting?.project && !next.sketchOn) next = { ...next, awaiting: null, session: next.session.message === PROJECT_WORDS.ask ? { ...next.session, message: null } : next.session };
  // a measurement that has just been locked is a constraint with a name of its own: how far its bubble was dragged goes with it (`in_3471`)
  if (i.type === "relation" && i.act === "measure" && s.bubbleShift.measure) {
    const had = new Set(s.session.history.scene.relations.map((r) => r.id)), made = next.session.history.scene.relations.find((r) => !had.has(r.id));
    if (made) { const { measure, ...rest } = next.bubbleShift; next = { ...next, bubbleShift: { ...rest, [made.id]: measure! } }; }
  }
  if (next.bubbleShift.measure && next.session.click.selection.join("|") !== s.session.click.selection.join("|")) { const { measure: _gone, ...rest } = next.bubbleShift; next = { ...next, bubbleShift: rest }; } // (the measurement of another selection stands where it stands by itself, `in_1910`)
  // what was just drawn or moved in a sketch is remembered for a short time, for what it is close to to be offered (`in_1917`); any other change of the model forgets it
  if (next.session.history.scene !== s.session.history.scene) {
    const [was, now] = [s.session.history.scene.parts, next.session.history.scene.parts];
    const d = s.drag as { corner?: Ref; line?: Ref; rim?: Ref } | null;
    const moved = i.type === "dragEnd" && d ? [d.corner, d.line, d.rim].filter((r): r is Ref => !!r && r in now) : [];
    const made = i.type === "click" || i.type === "dragEnd" ? Object.values(now).filter((p) => !(p.ref in was) && p.origin === "drawn" && p.movable && (p.kind === "corner" || p.kind === "circle" || (p.kind === "line" && !p.derived))).map((p) => p.ref) : [];
    const refs = [...new Set([...moved, ...made])].slice(0, 12);
    // the level and upright guides are snaps too (`in_1927`): a corner the click made, level or upright with one that was there before; a dragged corner, with any that is not the other end of one of its own lines
    const fresh = i.type === "click" ? made.filter((r) => now[r]?.kind === "corner") : [];
    const guided = fresh.length ? guideSnaps(next.session.history.scene, fresh, (r) => r in was) : i.type === "dragEnd" && d?.corner && d.corner in now ? guideSnaps(next.session.history.scene, [d.corner], () => true) : [];
    // (with the kernel on its own thread the answer for the drag's step has not come: the body parts are those from before the drag, and nothing would be found where the drag put it. The snaps are then kept
    // and settled when the answer comes, `afterTakenBack`; any other change of the model forgets them)
    const due = i.type === "dragEnd" && s.bodySnap.length > 0, late = due && !!next.session.outcome.kernel?.stale;
    const settled = due && !late ? settleSnaps(next.session.history.scene, s.bodySnap) : []; // (the snaps of a pulled face or a dragged body, each as the row of the table it is, `dec_body_alignment`)
    const mates = settled.filter((m) => m.kind.startsWith("mate:")); // (the ones paired with a mate are offered, `in_2018`; a row with no mate is only remembered below)
    const typedFig = i.type !== "click" && i.type !== "dragEnd" && next.snapped !== s.snapped && next.snapped.length > 0; // (a figure finished by a typed number and Enter: its snaps are offered as a click's are, `in_2691` questions 1 and 2, `commitFigure`)
    const snaps = [...mates, ...(i.type === "dragEnd" ? s.snapped : (i.type === "click" || typedFig) && next.snapped !== s.snapped ? next.snapped : []), ...guided]; // (a drag's are those of its last move; a click's are set by the click itself)
    next = { ...next, recent: refs.length || snaps.length ? { refs, at: env.now, snaps } : null };
    next = withSnapsAligned(next, settled); // (what a drag's snaps left is an alignment that was applied, as a clicked bubble's is: it can be kept while the body stays selected, after its offer has faded, `dec_body_alignment` section 4)
    if (late || next.snapsDue) next = { ...next, snapsDue: late ? { snaps: s.bodySnap, cursor: next.session.history.cursor } : null };
  }
  // an alignment that was applied holds while its body stays selected and stands as it was left (`dec_body_alignment` section 4, rule 1, `in_2662`): looked at again when the model or the selection changes
  if (next.aligned.length && (next.session.history.scene !== s.session.history.scene || next.session.click.selection !== s.session.click.selection || next.aligned !== s.aligned || !next.op !== !s.op /* (an operation closed with nothing selected lets go of its body) */ || next.aligned.some((e) => e.picked))) next = alignedSettled(next, selectionOf(s.session));
  if ((i.type === "click" || i.type === "dragEnd" || (next.snapped !== s.snapped && !next.drag && !s.drag)) && next.snapped.length) next = { ...next, snapped: [] };
  if (next.bodySnap.length && !next.drag) next = { ...next, bodySnap: [] };
  if (next.session.message?.endsWith("Exit sketch closes it.") && next.session.click.selection.join("|") !== s.session.click.selection.join("|")) next = { ...next, session: { ...next.session, message: null } }; // (the note that a sketch is open gives way to what is selected, which may offer another sketch, `in_2397`)
  if (next.fieldFocus && !next.op && !selectionOf(next.session).length) next = { ...next, fieldFocus: false }; // (the box is gone with what it was for: a pull that is only offered has no operation open yet, so it is the selection that tells)
  if (next.alignBodies && (next.session.click.selection.join("|") !== s.session.click.selection.join("|") || i.type === "begin" || (i.type === "runAction" && !i.id.startsWith("align:") && i.id !== OFFER_ALL && i.id !== "motion:align" && !i.id.startsWith("why:")) || next.tool || next.op || next.repeat || next.cut /* (opened by a key or by an arrow of what is selected, with no `begin`: as for the wait below) */)) next = { ...next, alignBodies: false }; // (the Align tool's rows were for those bodies, and stay while they are applied one after another; another choice puts them away, `dec_body_alignment`)
  if (next.awaiting?.align && (next.tool || next.op || next.repeat || next.cut)) next = { ...next, awaiting: null }; // (something else was opened while Align waited for a click, by a key or by an arrow of what is selected: Align is given up, so its prompt does not come back when that is closed and take the next click)
  if (next.awaiting?.align?.mover) next = alignAgain(next); // (the first pick went with an undo, or something else was selected meanwhile: it is asked for again)
  if (next.recent && next.recent === s.recent && !next.tool && !next.drag && next.session.click.selection.join("|") !== s.session.click.selection.join("|")) next = { ...next, recent: null }; // (a tap that selects something else lets go of the offer a part was just near, though its sketch is open: it would hang by the old circle; not a figure just made, which sets `recent` in this same step; `dec_offer_rank` `in_2675`, `in_2819`)
  if (next.offersAll && next.session.click.selection.join("|") !== s.session.click.selection.join("|")) next = { ...next, offersAll: false }; // (the whole list was asked for that selection, `in_1926`)
  if (next.resume && !RESUMING.has(i.type)) next = { ...next, resume: null }; // only a click, or moving the view, keeps "sketching goes on" waiting for a vertex
  // the hidden sketch of a plane is shown while a tool begun on the edge of a body sketches in it (`in_211`)
  // a row of the list that is chosen shows what it is about while it is chosen, without its eye being changed (`in_2007`): a sketch looked at this way, and the step that is chosen, go when something else is selected
  if ((next.peekSketch || next.stepSel) && i.type !== "panelRow" && i.type !== "stepEdit" && i.type !== "stepMove" && !(i.type === "runAction" && i.id === "step:suppress") /* (the key that suppresses the chosen step leaves it chosen, to be pressed again, `dec_feature_history_rows`) */ && next.session.click.selection.join("|") !== s.session.click.selection.join("|")) next = { ...next, peekSketch: null, stepSel: null };
  const seen = next.showSketch ?? next.peekSketch;
  const shownStep = seen ? next.session.history.scene.steps.find((x) => x.id === seen) : undefined;
  const shownPlane = shownStep ? (next.session.history.scene.parts[figureRefs(shownStep)[0] ?? ""] as { plane?: Ref | null } | undefined)?.plane ?? null : null; // (the plane the extrusion's sketch is on, now: it may have been carried with the body)
  // (a plane's hidden sketches that a tool revealed stay shown while the sketch is still open on that plane and the tool is only put away: pressing Esc after drawing must not make the figures of the sketch vanish, nor unpickable, which left nothing to select for a constraint between two of them)
  const kept = !next.tool && next.sketchOn && s.session.reveal && s.session.reveal === next.sketchOn.ref ? s.session.reveal : null;
  const reveal = next.tool?.reveal ? next.tool.plane : shownPlane ?? kept;
  // (asked for by its body's pencil or its row: that one sketch of the plane, and what is drawn while it is shown belongs to it, `dec_normal_cad_sketches` stage 1)
  const opened = next.sketchOn?.edit ?? next.sketchBack?.edit; // (a sketch opened again with its pencil: that one, not the first of the step it is shown through, `in_1978`)
  const shownKs = shownStep && !next.tool?.reveal ? (opened && opened.shown === next.showSketch ? [opened.id] : sketchesOfStep(next.session.history.scene, shownStep).length ? sketchesOfStep(next.session.history.scene, shownStep) : [sketchIdOf(next.session.history.scene, figureRefs(shownStep)[0] ?? ("" as Ref))].flatMap((k) => (k ? [k] : []))).filter((k) => !toolSketchIds(next.session.history.scene).has(k)) : [];
  const shownSketch = shownKs[0] ?? null, shownAll = shownKs.length ? shownKs.join("|") : null; // (a step made from the sketches of several: all of them are shown, `in_2074`)
  if ((next.session.reveal ?? null) !== reveal || (next.session.revealSketch ?? null) !== shownAll) next = { ...next, session: { ...next.session, reveal, revealSketch: shownAll } };
  if (next.showSketch !== s.showSketch) next = { ...next, session: { ...next.session, sketchNow: shownSketch && shownPlane ? { id: shownSketch, plane: shownPlane } : null } }; // (a sketch opened again is the one drawn in; put away, none is)
  if (s.sketchOn && !next.sketchOn && !next.sketchBack && next.session.sketchNow && next.showSketch === s.showSketch) next = { ...next, session: { ...next.session, sketchNow: null } }; // (sketching was left: the sketch is ended, and what is drawn next begins a new one)
  // the view turned to another plane than the one being sketched on: the open sketch is closed, and what is drawn next on the new plane begins a new one (`in_2143`; a sketch ends when its plane is left, stage 1)
  if (s.sketchOn && next.sketchOn && s.sketchOn.ref !== next.sketchOn.ref && next.session.sketchNow && !next.sketchOn.edit && !next.sketchBack && sketchOfSelection(sceneOf(s.session), selectionOf(s.session))?.id !== next.session.sketchNow.id) next = /* (not when what was selected is a figure of the open sketch: the Sketch item of the ring then goes on in that sketch, and is no other plane, `gaps-05`, `in_2586`) */ { ...next, session: { ...next.session, sketchNow: null, message: `${sketchLabel(next.session.sketchNow.id, sceneOf(next.session))} closed` } };
  // an Offset plane that was accepted: the plane it made is selected and sketched on, the view square to it (`in_2143`, `in_2144`; it stays in the model as a plane of its own)
  if (s.op?.kind === "offsetplane" && !next.op && !next.tool) {
    const [was, now2] = [s.session.history, next.session.history];
    const last = now2.commands[now2.cursor - 1];
    const made = planeMadeBy(sceneOf(next.session), last);
    if (made && (s.op.made || now2.commands.length > was.commands.length)) {
      if (made) next = turnToPlane({ ...next, session: { ...next.session, click: { ...next.session.click, selection: [made.ref] }, message: null } }, made, false, env.now);
    }
  }
  // a sketch that is open is the one drawn in, whatever else was shown or put away meanwhile (`in_1978`); a sketch tool begun with something of one sketch selected goes on in that sketch
  if (next.sketchOn?.edit && next.session.sketchNow?.id !== next.sketchOn.edit.id) { const pl = planeOfSketch(sceneOf(next.session), next.sketchOn.edit.id); if (pl) next = { ...next, session: { ...next.session, sketchNow: { id: next.sketchOn.edit.id, plane: pl } } }; }
  else if (next.tool && !s.tool && !next.sketchOn?.edit) { const k = sketchOfSelection(sceneOf(s.session), selectionOf(s.session)); if (k && next.session.sketchNow?.id !== k.id) next = { ...next, session: { ...next.session, sketchNow: k } };
    else if (!k && !s.sketchOn && !next.sketchOn && next.session.sketchNow) next = { ...next, session: { ...next.session, sketchNow: null } }; } // (begun with nothing of a sketch selected and no sketch open: what is drawn is a new sketch, `in_2022`)
  // the name typed for a new sketch is given to it when its first figure makes the id (a rename outside the part history, `in_2816`); an id that was already there, or a sketch opened again, drops it
  if (next.sketchOn?.pending !== undefined) {
    const kid = next.session.sketchNow?.id;
    if (kid) next = { ...next, session: !s.session.sketchNow?.id && !next.sketchOn.edit ? run(next.session, { type: "rename", id: kid, name: next.sketchOn.pending }) : next.session, sketchOn: { ...next.sketchOn, pending: undefined } };
  }
  // a step made from a sketch puts the sketch away, and that is said every time, with a way to see it again (`in_1997`, `in_1998`): the sketch's lines, as they stood, fade out, and a notice with
  // Show stays for a few seconds after the operation is closed. Not for a step that came back (redo, a step gone to), nor while the sketch stays shown through another step.
  if (next.session.history.scene.steps !== s.session.history.scene.steps && i.type !== "undo" && i.type !== "stepGo") { // (a redo of the step says it again, as its undo took it back, `in_2003`)
    const was = s.session.history.scene, now = next.session.history.scene;
    const had = new Set(was.steps.map((x) => x.id));
    const st = now.steps.length === was.steps.length + 1 ? now.steps.find((x) => !had.has(x.id)) : undefined;
    const k = st ? sketchesOfStep(now, st).find((x) => Object.values(was.parts).some((p) => sketchIdOf(was, p.ref) === x)) : undefined; // (the first that was there before: a step can draw copies of its own)
    const fresh = now.steps.filter((x) => !had.has(x.id)), made = fresh.length === 1 && fresh[0]!.type === "extrude" ? fresh[0]! : undefined; // (an extrude pulled by dragging is made while the arrow is pulled and made again when it is let go: the step that is new, not only the one that makes the list longer by one)
    if (made && i.type !== "redo") next = { ...next, linkNote: { step: made.id, text: isLinked(made) ? LINK_WORDS.linked : LINK_WORDS.fresh, to: isLinked(made) ? "unlink" : "link" } }; // (said after every extrusion, with the button for the other state, `in_2862`)
    if (st && k && next.showSketch !== st.id) { // (whether it is in fact hidden is asked as it is drawn: a pencil may still be showing it now)
      // (a sketch looked at through an earlier step is put away by the step made from it: left revealed it lay over a cut)
      const looked = next.showSketch && !next.sketchOn ? now.steps.find((x) => x.id === next.showSketch) : undefined;
      if (looked && sketchesOfStep(now, looked).includes(k)) next = { ...next, showSketch: null, session: { ...next.session, reveal: null, revealSketch: null, sketchNow: null } };
      next = { ...next, sketchHid: { step: st.id, sketch: k, after: st.type === "pushPull" ? "extrude" : st.type, said: null, centre: middleOfSketch(sceneOf(s.session), k) } };
    }
  }
  // a lost line of a linked extrusion drawn again (`relinkline.ts`): it is said, with the way to keep the body as it is
  if (next.session.history !== s.session.history && next.session.history.derive === s.session.history.derive && i.type !== "undo" && i.type !== "redo" && i.type !== "stepGo") {
    const back = rejoined(s.session.history.scene, next.session)[0];
    if (back) next = { ...next, linkNote: { step: back.id, text: LINK_WORDS.rejoined, to: "unlink" } };
  }
  // a sketch the person hides by hand is said the same way (the bar's eye and the one by its name); not from the History list, where it is seen to go
  if (i.type === "runAction" && i.id.startsWith("view:hideSketch:")) {
    const k = i.id.slice("view:hideSketch:".length);
    next = { ...next, sketchHid: { step: null, sketch: k, after: null, said: null, centre: middleOfSketch(sceneOf(s.session), k) } };
  }
  // sketch mode ended by Exit sketch, Esc or a click off its plane, not for an operation: said, with the way back in (`in_3576`)
  if (s.sketchOn && !next.sketchOn && !next.op && !next.picking && !next.sketchBack && i.type !== "undo" && i.type !== "redo") {
    const kid = s.sketchOn.edit?.id ?? s.session.sketchNow?.id;
    const sc = sceneOf(next.session);
    if (kid && Object.values(sc.parts).some((p) => sketchIdOf(sc, p.ref) === kid)) next = { ...next, sketchEnded: { sketch: kid, said: env.now, centre: middleOfSketch(sc, kid) } };
  }
  if (next.sketchEnded && (next.sketchOn || next.op || next.tool || next.picking || (next.panel !== s.panel && (next.panel === "history" || next.panel === "sketches")))) next = { ...next, sketchEnded: null };
  if (next.sketchEnded && next.session.history.scene !== s.session.history.scene && !Object.values(sceneOf(next.session).parts).some((p) => sketchIdOf(sceneOf(next.session), p.ref) === next.sketchEnded!.sketch)) next = { ...next, sketchEnded: null }; // (the sketch is gone)
  if (next.linkNote && next.linkNote === s.linkNote && selectionOf(next.session).length > 0 && selectionOf(next.session).join(" ") !== selectionOf(s.session).join(" ")) next = { ...next, linkNote: null }; // (said right after the body is made, and while it is the one thing selected: another pick takes it away)
  if (next.justHid && (selectionOf(next.session).length > 0 || next.op || next.tool || next.sketchOn !== s.sketchOn)) next = { ...next, justHid: null }; // (the Show button stays until something else is chosen, `in_2967`)
  if (next.linkNote && (i.type === "undo" || i.type === "redo" || i.type === "stepGo")) next = { ...next, linkNote: null }; // (what the note says may be what was just undone)
  if (next.linkNote && !next.session.history.scene.steps.some((x) => x.id === next.linkNote!.step)) next = { ...next, linkNote: null }; // (the step is gone: undone or deleted)
  if (next.sketchHid) {
    const h = next.sketchHid;
    const stepsNow = next.session.history.scene.steps, at = stepsNow.findIndex((x) => x.id === h.step);
    if (h.step !== null && (at === -1 || at < stepsNow.length - 1)) next = { ...next, sketchHid: null }; // (the step was taken back, or another step was made after it: a chamfer made before the notice was said must not bring it up after, as if it were the chamfer's, `in_2775`)
    else if ((h.step !== null && next.showSketch === h.step) || (h.step === null && sketchShown(sceneOf(next.session), h.sketch)) || next.sketchOn?.edit?.id === h.sketch) next = { ...next, sketchHid: null }; // (the sketch is shown again)
    else if (next.panel !== s.panel && (next.panel === "history" || next.panel === "sketches")) next = { ...next, sketchHid: null }; // (the list was opened: it has been found, `in_2003`)
    else if (h.said === null && !next.op) next = { ...next, sketchHid: { ...h, said: env.now } };
  }
  // what a row of a list is about is brought into view when it is out of it (`in_2009`): a row chosen, a step's pencil. Not while the bar is dragged: the model is changing under it
  if (((i.type === "panelRow" && (i.act === "select" || (i.act === "pick" && !i.still))) || i.type === "stepEdit") && !next.anim) next = bringIntoView(next, selectionOf(next.session), env);
  if (next.repeat?.op.kind === "circular" && s.repeat?.op.kind !== "circular" && !next.anim) next = zoomOutToShow(next, roundReach(sceneOf(next.session), next.repeat.op), env); // (a round repeat opens with its turning point and its copies in view, `view-04`)
  if ((i.type === "panelRow" && (i.act === "select" || (i.act === "pick" && !i.still))) || i.type === "stepEdit") next = { ...next, through: selectionOf(next.session).length ? env.now : null };
  else if (next.through !== null && next.session.click.selection !== s.session.click.selection) next = { ...next, through: null };
  // a change to something that has a row already adds no row: the row flashes, so it is seen where the change went (`in_2014`): a sketch whose parts changed, a step whose numbers changed
  if (next.session.history.scene !== s.session.history.scene && next.panel && i.type !== "stepGo") {
    const was = s.session.history.scene, now = next.session.history.scene;
    const ids = new Set<string>();
    if (was.steps !== now.steps) for (const st of now.steps) { const b = was.steps.find((x) => x.id === st.id); if (b && b !== st && JSON.stringify(b.params) !== JSON.stringify(st.params)) ids.add(st.id); }
    if (was.parts !== now.parts) for (const p of Object.values(now.parts)) { if (p.origin !== "drawn" || !p.sketch || ids.has(`sk:${p.sketch}`)) continue; const b = was.parts[p.ref]; if (b && b !== p && JSON.stringify(b) !== JSON.stringify(p)) ids.add(`sk:${p.sketch}`); }
    if (ids.size && ids.size <= 3) next = { ...next, rowFlash: { ids: [...ids], at: env.now } };
  }
  // bubbles that are up (the Parts tool's, Intersect's, a Subtract or Intersect step opened again) are about the model as it stood when they were opened: when the place in the history moves under them (a step
  // gone to in the list, an undo, a redo, anything made meanwhile) they are given up, and nothing is made. An Intersect begun on every body (nothing selected) had no change of selection to give it up by,
  // and Enter after a jump to an earlier step added it there, naming bodies that may not be there (review of `in_2705`). One opened or made by this very input is not touched.
  if (next.cut && next.cut === s.cut && next.session.history.cursor !== s.session.history.cursor) next = { ...next, cut: null };
  // a step opened again with its pencil at an earlier point (`in_2006`): when its operation is closed (kept or given up) the model goes back to the end of the history, where it was
  if (next.stepBack && !next.op && !next.cut?.edit) { // (a Subtract or Intersect opened again has its bubbles up, not an operation, `in_2705`)
    const h = next.session.history;
    next = { ...next, stepBack: false, ...(i.type !== "stepGo" && i.type !== "undo" && i.type !== "redo" && h.cursor < h.commands.length ? { session: { ...goToCursor(next.session, h.commands.length), click: next.session.click, message: next.session.message } } : {}) };
  }
  // a later step that could not be made again after a change before it is kept and marked, and that is said (`in_2006`)
  { const was = s.session.history.failed?.size ?? 0, now = next.session.history.failed?.size ?? 0;
    if (now > was && !next.session.message) next = { ...next, session: { ...next.session, message: (now === 1 ? `1 later step could not be made (marked in History): Undo, or change it to fit` : `${now} later steps could not be made (marked in History): Undo, or change them to fit`) } }; }
  if (next.deleteAsk && next.deleteAsk === s.deleteAsk && i.type !== "hover" && i.type !== "hoverEnd" && i.type !== "orbit") next = { ...next, deleteAsk: null }; // (the question about a step's cross is for the next press only)
  if (next.cut && next.cut === s.cut && next.session.click.selection.join("|") !== s.session.click.selection.join("|")) next = { ...next, cut: null }; // (one that was opened or changed by this very input stays: a step opened again by its pencil comes with its own selection, `in_2705`) // (a cut is about the bodies that were selected: choosing something else gives it up)
  if (next.handleSel && (i.type === "begin" || (i.type === "runAction" && i.id !== "op:lock" && i.id !== "mover:idle" && i.id !== "view:applied"))) next = { ...next, handleSel: null }; // (a new operation starts with its arrows alone; the lock click on the number is part of the pull, it must not close the bubble, `in_2856`)
  if (next.tookBack && (i.type === "escape" || next.session.history.cursor > s.session.history.cursor)) next = { ...next, tookBack: null }; // (read, or something was made: the reason a step was taken back goes)
  // the axes chosen for a free drag belong to the body selected and the move: choosing something else, or a new operation, drops them (`in_299`)
  if (next.lockAxes.length && (next.session.click.selection.join("|") !== s.session.click.selection.join("|") || i.type === "begin" || (i.type === "runAction" && i.id !== "op:lock" && i.id !== "mover:idle" && i.id !== "view:applied"))) next = { ...next, lockAxes: [] };
  // the tape measure shows what it measured for the thing it was applied to, and goes when that is let go or another is chosen (`in_391`)
  // (with the Measure panel open the tape stays on, to measure the next thing; the two are closed together, by Esc or the panel's cross, `in_3176`)
  if (next.tape && s.tape && next.panel !== "measure" && next.session.click.selection.join("|") !== s.session.click.selection.join("|")) next = { ...next, tape: false };
  // the mover's sphere is selected only while the mover is up for the same selection (`in_416`)
  if (next.moverSphere && (next.session.click.selection.join("|") !== s.session.click.selection.join("|") || i.type === "begin" || (i.type === "runAction" && !i.id.startsWith("op:") && !i.id.startsWith("mover:")))) next = { ...next, moverSphere: false, moverWas: null }; // (the icon on the orb is the mover's own: the orient mode it went to stayed up for no frame at all, `in_2027`)
  // the orient mode counts from when it was last used; the pointer only passing over is no use of it (`in_3499`)
  if (next.moverSphere && (!s.moverSphere || (i.type !== "hover" && i.type !== "hoverEnd"))) next = { ...next, orbUsedAt: env.now };
  // the orb's own point of reference and its pin last only as long as the orb is up (`in_2247`)
  if (next.orbPinned && next.op?.kind !== "revolve") next = { ...next, orbPinned: false };
  if (next.orbRef && !next.op && !next.moverSphere && !next.repeat) next = { ...next, orbRef: null };
  // the oriented mover stays while its part is selected, and goes when something else is (`in_439`)
  if (next.moverPose && next.session.click.selection.join("|") !== next.moverPose.key) next = { ...next, moverPose: null };
  // a selected arrow stays selected while what it belongs to does: not when the selection changes or the operation ends (`in_238`)
  if (next.handleSel && (!next.op && !next.repeat && next.session.click.selection.join("|") !== s.session.click.selection.join("|") || (s.op && !next.op && !next.repeat) || (s.repeat && !next.repeat))) next = { ...next, handleSel: null };
  // an offset starts with its arrow on the outline where you were pointing when you chose it (or at the middle of the view), not wherever the figure's own first side is: zoomed in, that could be out of sight (`in_244`)
  if (next.op?.kind === "offset" && !s.op && next.op.off) next = { ...next, op: anchoredOffset(next, s.menu, env) };
  // what is open can only be about what is there (`in_251`): a part deleted or undone out from under an operation or a repeat ends it, and a tool whose plane is gone waits for its first click again
  const there = (r: Ref) => r in sceneOf(next.session).parts;
  const drawn = (r: Ref) => r.startsWith("d/") && !r.includes("@"); // (a part you drew has a name that stays; a piece cut by crossings or a body's face is named by where it is, and may be named differently after a step)
  if (next.op && next.op.parts.some((r) => drawn(r) && !there(r))) next = { ...next, op: null, drag: null, gizmoHover: null, handleSel: null };
  if (next.repeat && [...next.repeat.op.parts, ...Object.values(next.repeat.pivot ?? {})].some((r) => typeof r === "string" && drawn(r as Ref) && !there(r as Ref))) next = { ...next, repeat: null, drag: null, gizmoHover: null, handleSel: null };
  if (next.tool?.plane && !there(next.tool.plane) && next.tool.kind === "text") next = { ...next, tool: next.tool.text && !next.tool.text.editing ? armText(next.tool.text) : null }; // (the words asked for are kept; a text that was being put somewhere else on a plane that is gone is let go, `dec_feature_text`)
  else if (next.tool?.plane && !there(next.tool.plane)) next = { ...next, tool: { ...armTool(next.tool.kind), ...(next.tool.construction ? { construction: true as const } : {}) } }; // (its Construction switch stays as the person set it, `dec_feature_construction_geometry`)
  // the operation that is open remembers where the history stood, so Esc can cancel what it made (`in_244`)
  // (an operation begun while another is still open, such as a chamfer started from the body an extrusion just made, is a new one: Esc takes back only what it made, `in_264`)
  const fresh = !!next.op && (!s.op || next.op.kind !== s.op.kind || next.op.parts.join("|") !== s.op.parts.join("|"));
  if (next.op && fresh) next = { ...next, opBase: i.type === "stepEdit" || i.type === "panelRow" ? next.session.history.cursor : s.session.history.cursor }; // (a step opened again with its pencil: from where the model went to, `in_2006`)
  else if (!next.op && next.opBase !== null) next = { ...next, opBase: null };
  // a refusal's offer ("Delete constraint to proceed") and the constraint it flashes go with the next click in the view, and when the sketch is left: they stayed for their whole time through a click on empty space, where one
  // more click would delete a dimension the person had moved on from (`in_2689`, `sw-stale-delete-constraint-offer`). Untouched, the offer stays its time as before (`in_366`); its own button is no click in the view.
  if ((i.type === "click" || i.type === "exitSketch") && next.flash && next.flash === s.flash && (next.flash.victims.length || next.flash.soften?.length || next.flash.readOnly)) next = { ...next, flash: null };
  if ((next.keys.shift || next.keys.ctrl) && (next.op || next.tool || next.repeat || next.cut)) next = { ...next, keys: { shift: false, ctrl: false } }; // (an operation or a tool opened: a latched key would turn a tap on its arrow into a Shift click, `in_2815`)
  const c = next.session.conflict;
  const al = next.session.already; // (a constraint that already held: it flashes green, `in_1103`)
  if (al && al !== s.session.already) return { ...next, flash: { culprits: [], victims: [], green: al, at: env.now } };
  if (c && c !== s.session.conflict) return { ...next, flash: { ...c, at: env.now } };
  const gone = !c && !al && next.session.history.scene !== s.session.history.scene ? droppedBy(s.session.history.scene, next.session.history.scene) : null; // (constraints that went with a deleted part: the parts that stayed flash and the bubbles pop, `in_1168`)
  return gone ? { ...next, flash: { culprits: [], victims: [], parts: gone.parts, popped: gone.ids, ghosts: gone.ghosts, at: env.now } } : next;
}

/** "Delete constraint to proceed" (`in_366`): the constraints that stopped a change are deleted and the change is made, as one step (one undo takes both back). */
function overrideRefusal(s: AppState): AppState {
  const f = s.flash;
  if (!f) return s;
  const there = new Set(sceneOf(s.session).relations.map((r) => r.id));
  const drop: Command[] = f.victims.filter((id) => there.has(id)).map((id): Command => ({ type: "removeRelation", id }));
  const sc = sceneOf(s.session);
  for (const b of f.soften ?? []) { // (the hardness that stopped it is the constraint: a hard and a fixed body are each made soft)
    if (sc.hard?.includes(b)) drop.push({ type: "setHard", body: b, on: false });
    if (sc.fixed?.includes(b)) drop.push({ type: "setFixed", body: b, on: false });
  }
  if (!drop.length) return { ...s, flash: null };
  const done = run(s.session, f.retry ? { type: "batch", commands: [...drop, f.retry] } : { type: "batch", commands: drop }); // (no change to go on with: the constraint alone is deleted)
  if (done.message) return { ...s, session: done, flash: null };
  const was = sceneOf(s.session).steps, now = sceneOf(done).steps;
  const linkedNow = now.find((x) => x.type === "extrude" && isLinked(x) && was.some((w) => w.id === x.id && !isLinked(w))); // (the button was a Link: the same note as after the Link button, `in_2862`)
  return { ...s, session: done, flash: null, op: null, drag: null, ...(linkedNow ? { linkNote: { step: linkedNow.id, text: LINK_WORDS.linked, to: "unlink" as const } } : {}) };
}

function anchoredOffset(s: AppState, menu: AppState["menu"], env: Env): NonNullable<AppState["op"]> {
  const op = s.op!;
  const sc = sceneOf(s.session);
  const pl = op.off ? sc.parts[op.off.plane] : undefined;
  if (!op.off || !pl || pl.kind !== "plane") return op;
  const n = normalOfPlane(pl);
  const { o, d } = projector(s.cam, env.w, env.h).ray(menu ? menu.x : env.w / 2, menu ? menu.y : env.h / 2);
  const den = dot(d, n);
  if (Math.abs(den) < 1e-6) return op; // (looking along the plane: no place on it to point at)
  const p = add(o, scale(d, dot(sub(pl.at, o), n) / den));
  const off = offsetNear(sc, op.off, p);
  return { ...op, off, origin: off.origin, normal: off.normal };
}

function apply(s: AppState, i: Intent, env: Env): AppState {
  // in the orient mode a right click on empty space is the apply check: the mover's place is kept, the selection is not touched, and it goes back to the tool that was there (`in_439`)
  if (i.type === "menu" && !i.button && s.moverSphere) return orientApply(s);
  // going to the other tool with the orient mode up applies what was oriented, as the check does
  if (s.moverSphere && (i.type === "begin" || (i.type === "runAction" && i.id.startsWith("op:")))) s = storePose(s);
  // the exploded view is for looking (`dec_feature_assembly_aids`): the bodies are not where they are drawn, so nothing is picked or changed until it is closed
  const looking = whileExploded(s, i, env);
  if (looking && "state" in looking) return looking.state;
  if (looking) i = looking.intent;
  switch (i.type) {
    case "hover": return doHover(s, i, env);
    case "tapAim": return doTapAim(s, i, env);
    case "cut": return doCut(s, i);
    case "movePoint": return doMovePoint(s, i, env);
    case "hoverEnd": return { ...s, session: hoverOn(s.session, undefined), hoverPoint: null };
    case "click": return doClick(s, i, env);
    case "menu": return doMenu(s, i, env);
    case "pickSet": return { ...s, pick: { ...pickOf(s), ...i.set } };
    case "latch": { const on = i.on ?? !s.keys[i.key]; return { ...s, keys: { shift: i.key === "shift" ? on : false, ctrl: i.key === "ctrl" ? on : false } }; } // (the phone's Shift and Ctrl keys beside Undo and Redo: a tap latches one, a second tap lets it go, they are not on together, `in_2815`)
    case "hold": return doHold(s, i, env);
    case "orbit": return doFitDrag(s, i, env) ?? doDragMove(s, i, env);
    case "dragEnd": return s.fitting?.pull ? doFitPull(s) : doDragEnd(s, env);
    // (the round brush, drawn with the wheel's button, comes as a pan)
    case "pan": return s.box ? { ...s, box: { ...s.box, x: s.box.x + i.dx, y: s.box.y + i.dy, path: [...(s.box.path ?? []), [s.box.x + i.dx, s.box.y + i.dy]] } } : doPan(s, i, env);
    case "resetView": return doResetView(s, env);
    case "walk": return doWalk(s, i);
    case "swivel": return doSwivel(s, i);
    case "turn": return doTurn(s, i);
    // (while the round brush is down the wheel sizes it, and the view stays)
    case "zoom": return s.box?.shape === "round" ? { ...s, box: { ...s.box, radius: brushSized(s.box.radius, i.factor) }, pick: { ...pickOf(s), radius: brushSized(s.box.radius, i.factor) } } : doZoom(s, i, env);
    case "look": return i.plane === "N" ? squareUp(s, env.now) : doLook(s, i, env);
    case "standardView": return doStandardView(s, i, env);
    case "home": return doHome(s, env);
    case "fitAll": return doFitAll(s, env);
    case "buildNext": return doBuildNext(s);
    case "runAction": return doRunAction(i.part && i.id.startsWith("gear:") && !s.session.click.selection.includes(i.part as never) ? { ...s, session: { ...s.session, click: { ...s.session.click, selection: [i.part as never] } } } : s, i.id, env.now); // (the icon of a gear that is only pointed at: its Edit, Helix and Mesh are for that gear, `in_864`)
    case "overrideRefusal": return overrideRefusal(s);
    case "addReadOnly": { // (the refused dimension is added as a read-only one, `in_3488` question 19)
      const f = s.flash;
      return f?.readOnly ? { ...s, session: run(s.session, f.readOnly), flash: null, op: null, drag: null } : s;
    }
    case "moveMated": { // ("Move the mated bodies with it", `in_2691` question 18 b, `dec_body_mates`: the move the mates refused is made of the body and every body mated to it, the mates kept; `in_2689`, `multi-base-part-cannot-move-with-mates`)
      const f = s.flash;
      if (!f?.together) return s;
      const done = run(s.session, f.together);
      return done.message ? { ...s, session: done, flash: null } : { ...s, session: done, flash: null, op: null, drag: null };
    }
    case "cancelWork": return doEscape(s); // (the page stops the kernel's job itself)
    case "menuTurn": return s; // (game mode's: the menu is turned by the page, `in_467`)
    case "orbRef": { // (`in_2247`)
      const c = gizmoOf(s)?.centre;
      if (!c) return s;
      if (i.act === "swap") return { ...s, orbRef: s.orbRef ? null : ([c[0], c[1], c[2]] as Vec3), session: { ...s.session, message: s.orbRef ? "the orb's numbers are from the origin" : "the orb's numbers are from here (0, 0, 0)" } };
      return s.orbRef ? { ...s, orbRef: [c[0], c[1], c[2]] as Vec3, session: { ...s.session, message: "the orb's 0, 0, 0 is here now" } } : s;
    }
    case "sweepPlace": return s.op?.kind === "sweep" ? { ...s, op: { ...s.op, sweepPlace: i.id === "sketch" ? "sketch" : "path" } } : s;
    case "loftKind": return s.op?.kind === "loft" ? { ...s, op: loftChoice(sceneOf(s.session), s.op, i.id) } : s;
    case "sizeKind": {
      if (s.op?.kind === "pushpull" && s.op.edit?.kind === "edgeSize" && (i.kind === "fillet" || i.kind === "chamfer")) return { ...s, op: { ...s.op, roundMode: i.kind, value: s.op.value ?? 0 } }; // (a round or chamfer pulled again: its kind is swapped, `in_2138`)
      if (!s.op) { const auto = activeOp(s); if (auto?.kind === "edge" || (auto?.kind === "pushpull" && auto.edit?.kind === "edgeSize")) s = { ...s, op: { ...auto, auto: false } }; } // (the fillet or chamfer a selected edge brings up by itself is set before it is pulled, `in_2135`)
      if (s.op?.kind !== "edge") return s;
      if (i.kind === "swap") return { ...s, op: { ...s.op, dfaceIx: (s.op.dfaceIx ?? 0) + 1 } }; // (the first distance goes to the other face, `dec_chamfer_two_distances`)
      if (i.kind === "fillet" || i.kind === "chamfer") { // (the setting of the bar, `in_2130`: a typed number is of this kind; a number already there changes kind with it)
        const v = s.op.value;
        return { ...s, op: { ...s.op, mode: i.kind, pick: i.kind, twoDist: i.kind === "chamfer" ? s.op.twoDist : false, ...(v ? { value: Math.abs(v) * (i.kind === "chamfer" ? -1 : 1) } : {}) } };
      }
      if (i.kind === "sections") return { ...s, op: setSections(s.op, (sectionsOf(s.op) % 8) + 1) };
      if (i.kind === "evenWall") return { ...s, op: { ...s.op, evenWall: s.op.evenWall === false } }; // (a switch: the inside of a hollow body's edge is rounded with it or left, `in_2691` question 15 b)
      return { ...s, op: { ...s.op, variable: i.kind === "variable", twoDist: i.kind === "twoDistances", ...(i.kind === "twoDistances" ? { mode: "chamfer" as const } : {}), varField: 0 } };
    }
    case "showHidden": return s.sketchHid ? { ...s, session: run(s.session, { type: "sketchEyes", set: { [s.sketchHid.sketch]: true } }), panel: "sketches", showSketch: null, rowFlash: { ids: [`sk:${s.sketchHid.sketch}`, ...(s.sketchHid.step ? [s.sketchHid.step] : [])], at: env.now }, sketchHid: null } : s; // (the Sketches list, with its row flashing and scrolled to; Show on the notice: the list is opened, and the sketch is shown through its step, its row's eye on, `in_1997`)
    case "holdHidden": return { ...s, ...(s.sketchHid && s.sketchHid.said !== null ? { sketchHid: { ...s.sketchHid, said: env.now } } : {}), ...(s.sketchEnded ? { sketchEnded: { ...s.sketchEnded, said: env.now } } : {}) }; // (the note under the pointer stays)
    case "learnRestart": case "learnHold": return s; // (the guide's notice by the ⋯ button: `main.ts` answers them before this)
    case "holdFlash": return s.flash ? { ...s, flash: { ...s.flash, at: env.now - settings.flash.holdMs } } : s;
    case "group": return doGroup(s);
    case "ungroup": return doUngroup(s);
    case "similarRule": return doSimilarRule(s, i.rule);
    case "repeatLink": return s.repeat ? { ...s, repeat: { ...s.repeat, independent: i.independent } } : s;
    case "repeatWhat": { // this feature or the whole body (`dec_feature_feature_repeat`, `in_2704`): the open repeat or mirror is told which, its numbers stay, and what it now repeats is said
      const sc = sceneOf(s.session);
      if (s.repeat && !s.op) { const op = repeatWhat(sc, s.repeat.op, i.feature); return op === s.repeat.op ? s : { ...s, repeat: { ...s.repeat, op, ...(i.feature ? { independent: false } : {}) }, session: { ...s.session, message: featureSaid(sc, op) } }; }
      if (s.op?.kind === "mirror") { const op = repeatWhat(sc, s.op, i.feature); return op === s.op ? s : { ...s, op: { ...op, auto: false }, session: { ...s.session, message: featureSaid(sc, op) } }; }
      return s;
    }
    case "delete": return foreignSelection(s) ? s : doDelete(s); // (another sketch's figure while a sketch is open is not edited, `in_2816`)
    case "undo": return doUndo(s);
    case "redo": return doRedo(s);
    case "escape": return doEscape(s);
    case "sketchCut": return s.sketchOn ? { ...s, sketchOn: s.sketchOn.off ? (({ off: _off, ...rest }) => rest)(s.sketchOn) : { ...s.sketchOn, off: true } } : s; // (the bar's cut icon: the cut view on and off while sketching, `in_1377`)
    case "exitSketch": return exitSketchView(s, { ...s, sketchOn: null, tool: null, resume: null, session: { ...s.session, message: null } }, env.now); // (sketching is left: the cut goes, and the tool with it, `in_1375`; back to the view held before the sketch, `in_2691` question 27)
    case "begin": return doBegin(s, i.name, env.now);
    case "typed": {
      // Tab and Shift+Tab step through the options of the open operation, each step choosing it (`in_664`); the left and right arrows go between its numbers, which Tab does when it has no options or has several numbers to type
      const numbers = s.op?.kind === "edge" && !!(s.op.variable || s.op.twoDist) && !!s.op.round?.vary; // (several numbers to type: Tab goes between them as it always did; Shift+Tab still steps the options)
      if (i.key === "Tab" && (i.shift || !numbers)) { const step = stepOption(s, i.shift ? -1 : 1); if (step) return { ...(step.intent ? reduce(s, step.intent, env) : s), optionAt: step.optionAt }; }
      // Shift+Enter flips the switch the bar's focus is on (Enter applies; a switch is not a choice between ways: Tab only lands on it, `in_670`)
      if (i.key === "Enter" && i.shift) { const act = activateOption(s); if (act) return { ...reduce(s, act, env), optionAt: s.optionAt }; }
      // Enter closes the rules of a Select similar (what is selected stays): the bar's check
      if (i.key === "Enter" && !i.shift && similarOf(s) && !s.op && !s.tool && !s.repeat && !s.cut && !s.picking) return { ...s, similar: null };
      // Enter on a mode that has nothing to apply (the tape measure, Align's rows, a wait for a selection) leaves it, as the bar's check does: a finger needs no key (`in_2808`)
      if (i.key === "Enter" && !i.shift && !s.op && !s.tool && !s.repeat && !s.cut && !s.picking && !s.moverSphere && s.alignGap === undefined && ((s.awaiting && !s.awaiting.manual && !s.awaiting.adds) || (!s.awaiting && (s.alignBodies || s.tape || s.dragSelect)))) return doEscape(s);
      // Enter with a step's numbers open in the list and nothing else under way closes them, as Enter in their box does, and a model shown at that step goes back to the end: the box was left (a click
      // elsewhere, the keypad put away) so it no longer has the keys, and the bar says "Enter or Esc brings the later steps back" (`SHOWN_AT_STEP`; review of `in_3017`, row 21: only Esc did)
      if (i.key === "Enter" && !i.shift && s.stepEdit !== null && !s.op && !s.tool && !s.repeat && !s.cut && !s.picking && !s.awaiting && !s.moverSphere && s.alignGap === undefined) return doStepPencil(s, s.stepEdit, env.now);
      // the arrows turn the view when nothing is being made or typed (inside an operation they step its numbers, `in_2672`): not in steps by this press, but smoothly while they are held, by the `turn` the recogniser sends at each tick (`doTurn`; `in_2697`, `in_2698`)
      if (/^Arrow(Left|Right|Up|Down)$/.test(i.key) && arrowsTurnView(s)) return s;
      return doTyped(s, i.key === "ArrowLeft" || i.key === "ArrowRight" ? "Tab" : i.key);
    }
    case "entry": return doEntry(s, i.field, i.text);
    case "fieldFocus": return s.fieldFocus === i.on ? s : { ...s, fieldFocus: i.on };
    case "repeatApply": return doRepeatApply(s);
    case "repeatCancel": return doRepeatCancel(s);
    case "previewAt": return s.preview ? { ...s, preview: { ...s.preview, at: Math.min(1, Math.max(0, Number.isFinite(i.at) ? i.at : 0)) } } : s;
    case "previewClose": return { ...s, preview: null };
    case "motionAt": return s.motion ? { ...s, motion: solveContact(sceneOf(s.session), { ...s.motion, playing: false, startedAt: null, amount: Math.min(s.motion.hi, Math.max(s.motion.lo, Number.isFinite(i.amount) ? i.amount : 0)) }, s.session.outcome) } : s; // (the scrubber: a hand on it stops the play)
    case "motionPlay": return s.motion ? { ...s, motion: setPlaying(s.motion, !s.motion.playing) } : s;
    case "motionReverse": return s.motion ? { ...s, motion: reverseMotion(s.motion) } : s;
    case "motionShowClash": { const at = s.motion?.contact?.clashAt; return at ? animateTo(s, frame(s.cam, at.centre, at.radius), env.now) : s; }
    case "motionSpeed": return s.motion ? { ...s, motion: setSpeed(s.motion, i.k) } : s;
    case "motionKind": return doMotionKind(s, i.kind);
    case "motionLink": return doMotionLink(s, i);
    case "motionRest": return doMotionRest(s, i);
    case "motionKeep": return doMotionKeep(s);
    case "motionFix": return doMotionFix(s, i.act, env.now);
    case "motionClose": return { ...s, motion: null };
    case "explodeAt": return doExplodeAt(s, i.amount);
    case "explodeReset": return doExplodeReset(s);
    case "explodeApply": return doExplodeApply(s);
    case "panel": return doPanel(s, i.name);
    case "panelRow": return doPanelRow(s, i.id, i.act, env.now, !!i.add);
    case "panelAction": return doBodiesAction(s, i.id);
    case "stepGo": return doStepGo(s, i.id, i.before, i.start);
    case "stepEdit": return doStepPencil(i.list && i.id !== null ? { ...s, panel: "history" } : s, i.id, env.now);
    case "stepInsert": return doStepInsert(s);
    case "stepMove": return doStepMove(s, i.id, i.before);
    case "stepSet": return doStepNumber(s, doStepSet(s, i.id, i.key, i.value), i.id, !!i.entered);
    case "stepLink": return doStepNumber(s, doStepLink(s, i.id, i.key, i.expr), i.id, !!i.entered);
    case "paramSet": return doParamSet(s, i.name, i.expr, i.as);
    case "fit": return doFit(s, i.op, i.name);
    case "sketchNamePending": return s.sketchOn ? { ...s, sketchOn: { ...s.sketchOn, pending: i.name.trim().slice(0, 60) || undefined } } : s; // (the bar's name for a new sketch with no figure yet, `in_2816`)
    case "rename": return i.id.startsWith("fitg:") || i.id.startsWith("fitc:") ? doFit(s, i.id.startsWith("fitg:") ? "renameGroup" : "renameClearance", `${i.id.slice(5)}\n${i.name}`) : (sceneOf(s.session).names?.[i.id] ?? "") === i.name.trim() ? s : bodyNameTaken(sceneOf(s.session), i.id, i.name.trim()) ? { ...s, session: { ...s.session, message: `that name is taken: another body is called "${i.name.trim()}"` } } : { ...s, session: run(s.session, { type: "rename", id: i.id, name: i.name }) }; // (a body or a sketch named in the list, `in_1994`; a body is not given a name in use, `in_3176` question 8)
    case "paramRemove": return doParamRemove(s, i.name);
    case "relation": return doRelation(s, i);
    case "save":
    case "open":
      return s; // files are the platform's business: the composition root handles these
  }
}
/** The value of a name or a formula of the model's parameters, or why it has none: the box of a dimension's bubble asks before it ties the dimension to it (`in_2691` question 12 a). */
export const formulaOf = (s: AppState, text: string, kind: "length" | "angle" = "length"): number | string => formulaValue(s, text, kind);
/** An operation is open, new or of a step opened again, whose number a parameter or a formula can drive: letters are for it (`history-parameters-cannot-drive-steps`; `in_2691` question 12 a). */
export const typingFormula = (s: AppState): boolean => formulaTyping(s);
/** A number is being typed by the keys (an operation's, a figure's sizes, a gap, a repeat's), or an operation is open with its number box: letters are typed into it, where a unit is read and any other letter refused in words (`in_2689`, `precise-hotkeys-fire-inside-typed-number`; `in_2696`). */
export { arrowsTurnView };
export const typingNumber = (s: AppState): boolean => numberTyping(s);
