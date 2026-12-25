// Dragging the helper handles (`in_117`): the arrows of Move, the double arrow of Fillet / chamfer, the curved arrows and the centre of Rotate. A drag that starts on a handle
// works the handle and does not turn the camera; letting go does it (one step, one undo) and leaves the operation open for another drag. Esc or Enter ends it.
import { cutting, cutterDrag, cutterDrop } from "./cutter.ts";
import { fitArrow } from "../fits.ts";
import { pullSnap, moveSnap } from "../bodysnap.ts";
import { heldRoom, heldBroken } from "../align.ts";
import type { Rigid } from "../../operation/frames.ts";
import { jointOf, compose, inverse, laterMotion } from "../../operation/frames.ts";
import { bodyPart } from "../../operation/mates.ts";
import { bodyOfPart } from "../../operation/roundbody.ts";
import type { Intent } from "../../shared/input.ts";
import type { Vec3 } from "../../math/vec.ts";
import { sub, add, scale, normalize, dot, cross } from "../../math/vec.ts";
import { aboutDir } from "../../math/rotation.ts";
import { takeBackLast, scene as sceneOf, selection as selectionOf, run, undoLast } from "../session.ts";
import { faceEdit } from "../faceedit.ts";
import type { Session } from "../session.ts";
import type { Command } from "../../operation/commands.ts";
import type { Ref } from "../../shared/ref.ts";
import { settings } from "../../shared/settings.ts";
import type { Drag, Handle } from "../gizmo.ts";
import { snapOnPlane, pointOnPlane, guidesOf } from "../tools.ts";
import { lineHint, pointHint, hintRelations, tangentCentre, isPlace } from "../hints.ts";
import { madeItself } from "../snapmap.ts";
import { guidesMade, guidesOn, shownCorners } from "./guides.ts";
import type { Hint } from "../hints.ts";
import type { Scene } from "../../operation/scene.ts";
import { circleOf } from "../../operation/part.ts";
import { nextId } from "../../operation/scene.ts";
import { apply } from "../../operation/commands.ts";
import { WHOLE_BODY_CUT, autoOp, isLive, isHeld, takesOld, motionOpen, isLocked, startOp, valueOf, stationSizes, edgeIsChamfer, setStop, bodyMotion } from "../operations.ts";
import { advanceOf } from "../revolve.ts";
import { roundOpOf } from "../roundedit.ts";
import { orbSpotsOf, snapOrb } from "../orbsnap.ts";
import { objectOf, bodyCentre } from "../objects.ts";
import { runOp } from "../runop.ts";
import { withPose, hasOrb, moverOp, putMover } from "./pose.ts";
import { sizesAfterStep } from "../scalepoint.ts";
import { patternBase, dragPattern, panePattern, liveRepeat, advanceHelp } from "../pattern.ts";
import type { Op } from "../operations.ts";
import { typedLength, lengthBoxText } from "../../shared/units.ts";
import { gizmoFor, hasGizmo, hitHandle, startDrag, dragTo, followed, jointHandles, moveOffset, axisPanes } from "../gizmo.ts";
import { jointOfBody, jointRoom, driveCommand, hardDrive } from "../mate.ts";
import type { Gizmo } from "../gizmo.ts";
import { candidatesAt } from "../picking.ts";
import { projector, basis, viewAxes, nearTolMm } from "../camera.ts";
import { lookup } from "../../operation/scene.ts";
import { splineSetCommand } from "../../operation/splinering.ts";
import { splineWorld, splineStored, normalOfPlane } from "../../operation/part.ts";
import { doOrbit } from "./viewing.ts";
import { finishBox } from "./box.ts";
import type { AppState, Env } from "./state.ts";
import { pickOpts, foreignPart, foreignSelection } from "./state.ts";

/** The operation whose handles are up: the one you started (menu or key), else the one the selection brings up by itself (a figure's pull arrow, a face's push / pull, an edge's double arrow, the body's move arrows). */
export function activeOp(s: AppState): Op | null {
  if (s.repick) return null; // (what is selected while an edge or face is picked again brings up no arrow of its own)
  if (s.op) return hasGizmo(s.op.kind) ? s.op : null;
  if (s.awaiting?.project) return null; // (the faces and edges clicked for Project are what is projected: they bring up no arrows of their own while it waits, `dec_feature_project_edges`)
  if (s.repeat) return liveRepeat(sceneOf(s.session), s.repeat); // a repeat being set up shows its handles until another operation is started
  if (foreignSelection(s)) return null; // (another sketch's figure while a sketch is open brings up no arrow: it can only be offered Edit, `in_2816`)
  { // a round's or chamfer's face selected: the fillet / chamfer operation it was made by, in the state it was left in (`in_2139`)
    const sel = selectionOf(s.session), sc = sceneOf(s.session), p = sel.length === 1 ? sc.parts[sel[0]!] : undefined;
    if (p && p.kind === "plane" && p.origin === "body" && (p.rounded || (p.mesh && !p.curved))) { // (a flat chamfer face too: it is not marked rounded, the step is found by its size)
      const e = faceEdit(sc, p.ref);
      const op = e && e.kind === "edgeSize" ? roundOpOf(s.session, e.step, s.cam) : null;
      if (op) return withPose(s, { ...op, auto: true });
    }
  }
  return withPose(s, autoOp(sceneOf(s.session), selectionOf(s.session))); // (an oriented mover stays as oriented while the part is selected, `in_439`)
}

const beforeMemo = new WeakMap<object, ReturnType<typeof undoLast>>();
/** The session one step back, kept for the session it was asked of (asked every frame while an operation that made its step stays open). */
function beforeStep(session: Parameters<typeof undoLast>[0]): ReturnType<typeof undoLast> {
  let b = beforeMemo.get(session);
  if (!b) { b = undoLast(session); beforeMemo.set(session, b); }
  return b;
}
/** The handles to show and work, or null. */
export function gizmoOf(s: AppState): Gizmo | null {
  if (s.fitting) return fitArrow(sceneOf(s.session), s.fitting, s.cam.distance * settings.gizmo.sizeOfView); // (the clearance tool's arrow, `dec_clearance_tool`)
  if (s.cut) return null; // (bodies are being chosen for a boolean: the move orb and arrows are not in the way)
  if (s.tool && !s.op) return null; // (a sketch tool is on: what is selected does not offer its handles under it)
  const op = activeOp(s);
  // looking straight at a plane (orthographic) the push / pull arrow points at you: it goes away (`in_137`)
  if (op && s.cam.straight && (op.kind === "pushpull" || op.kind === "extrude") && (!op.normal || Math.abs(dot(basis(s.cam).forward, normalize(op.normal))) > 0.9)) return null; // (only when it points at you: the arrow of a wall seen from the side is still there, `in_2064`)
  const g00 = op ? gizmoFor(sceneOf(s.session), op, s.cam, s.moverSphere && hasOrb(op.kind)) : null; // (the sphere selected: its own arrows are there, `in_416`)
  // an offset plane's arrow stands in the plane at about the middle of the view, not at the middle of the plane (which can be hidden behind the world's own arrows or off the screen, `in_2179`)
  const g0 = g00 && op?.kind === "offsetplane" && op.origin && op.normal ? (() => { const n = normalize(op.normal), by = scale(n, -dot(n, sub(s.cam.target, op.origin))), to = add(s.cam.target, by); const mv = sub(to, op.origin); return { centre: add(g00.centre, mv), handles: g00.handles.map((h) => ({ ...h, points: h.points.map((q) => add(q, mv)) })) }; })() : g00;
  // the arrow stands where the part was clicked (`in_1946`, `in_1950`, as in the rebuild), not in its middle: on a flat face of a push / pull or an extrude, moved across the face; on a round wall, turned about the wall's axis and slid
  // along it; on an edge to round or chamfer, slid along a straight edge or turned round a rim. The pull is the same wherever the arrow stands. A part picked another way (a box, the step list) has no such place and keeps the
  // middle. The operation's own origin is left alone: the step is made from it.
  const sceneNow = sceneOf(s.session);
  const grabOk = !!g0 && !!op && !!s.grab && (!!s.op || selectionOf(s.session).includes(s.grab.ref));
  const tol = Math.max(1e-3, s.cam.distance * 1e-4);
  const movedBy = (g: Gizmo, f: (q: Vec3) => Vec3): Gizmo => ({ centre: f(g.centre), handles: g.handles.map((h) => ({ ...h, points: h.points.map(f) })) });
  /** A turn about the line through `c` along `n` that takes the way `from` to the way `to` (both across `n`). */
  const turn = (c: Vec3, n: Vec3, from: Vec3, to: Vec3) => {
    const [cs, sn] = [dot(from, to), dot(n, cross(from, to))];
    return (q: Vec3): Vec3 => { const r = sub(q, c), k = dot(n, r), x = cross(n, r); return [0, 1, 2].map((i) => c[i]! + r[i]! * cs + x[i]! * sn + n[i]! * k * (1 - cs)) as unknown as Vec3; };
  };
  const grabMove = ((): ((q: Vec3) => Vec3) | null => {
    if (!grabOk || !g0 || !op || !s.grab) return null;
    const p = s.grab.point;
    const face = op.kind === "pushpull" ? sceneNow.parts[op.parts[0]!] : undefined;
    if (op.kind === "pushpull" && op.rounded && op.origin && op.normal && face?.kind === "plane" && face.rounded && face.mesh && s.grab.ref === face.ref) {
      // the face of a round or of a chamfer round a rim (`in_1980`): the arrow goes to the triangle of the face that was clicked and points out of that triangle, as it does where it stands by itself
      const m = face.mesh, o = op.origin, n1 = op.normal;
      const body = Object.values(sceneNow.parts).filter((q): q is Extract<typeof q, { kind: "corner" }> => q.kind === "corner" && q.origin === "body").map((q) => q.at);
      const middle: Vec3 = body.length ? (scale(body.reduce((t, q) => add(t, q), [0, 0, 0] as Vec3), 1 / body.length) as Vec3) : [0, 0, 0];
      let best: { g: Vec3; n: Vec3; d: number } | null = null;
      for (let i = 0; i + 8 < m.length; i += 9) {
        const a: Vec3 = [m[i]!, m[i + 1]!, m[i + 2]!], b: Vec3 = [m[i + 3]!, m[i + 4]!, m[i + 5]!], c: Vec3 = [m[i + 6]!, m[i + 7]!, m[i + 8]!];
        const t = cross(sub(b, a), sub(c, a)), g = scale(add(add(a, b), c), 1 / 3) as Vec3, d = Math.hypot(...sub(g, p));
        if (Math.hypot(...t) < 1e-12 || (best && d >= best.d)) continue;
        best = { g, n: normalize(dot(t, sub(g, middle)) < 0 ? (scale(t, -1) as Vec3) : t), d };
      }
      if (!best) return null;
      const n2 = best.n, k = cross(n1, n2), by = sub(p, o);
      if (Math.hypot(...k) < 1e-9) return dot(n1, n2) > 0 ? (q) => add(q, by) : null;
      const spin = turn(o, normalize(k), n1, n2);
      return (q) => add(spin(q), by);
    }
    if ((op.kind === "pushpull" || op.kind === "extrude") && op.origin && op.normal && op.face?.kind !== "wall" && !(face?.kind === "plane" && face.rounded)) { // (a flat chamfer face too: its arrow is moved across it)
      const d = sub(p, op.origin), off = dot(d, op.normal);
      // (the face's own click is on it by the pick, whatever its plane's rounded numbers say: `at` and the normal of a tilted face are rounded for its name, and the click is on its single precision triangles, so
      // they stand more than `tol` apart on a turned body and the arrow stayed in the middle; a click on another part is still left alone)
      if (s.grab.ref !== op.parts[0] && Math.abs(off) > tol) return null; // (not on this face's plane: a click from before, on something else)
      const by = sub(d, scale(op.normal, off));
      return (q) => add(q, by);
    }
    if (op.kind === "pushpull" && (op.face?.kind === "wall" || op.face?.kind === "turned") && op.curved && op.origin) {
      const c = op.curved, n: Vec3 = c.dir ? normalize(c.dir) : [c.axis === 0 ? 1 : 0, c.axis === 1 ? 1 : 0, c.axis === 2 ? 1 : 0]; // (a turned wall's axis is its own way, `dir`)
      const across = (q: Vec3): Vec3 => { const r = sub(q, c.center); return sub(r, scale(n, dot(n, r))); };
      const [a, b] = [across(op.origin), across(p)];
      const [la, lb] = [Math.hypot(...a), Math.hypot(...b)];
      if (la < 1e-9 || Math.abs(lb - c.radius) > Math.max(tol, c.radius * 0.02)) return null; // (not on this wall; a wall's triangles lie a hair inside it)
      const spin = turn(c.center, n, scale(a, 1 / la), scale(b, 1 / lb)), slide = scale(n, dot(n, sub(p, op.origin)));
      return (q) => add(spin(q), slide);
    }
    if (op.kind === "edge" && op.edges?.length) {
      // (after the round or chamfer is made the edge that was clicked is gone from the body: it is looked for in the model before the step, so the arrow stays where it was clicked and does not jump to the middle of the edge when the pointer is let go, `in_1996`)
      const from = s.grab.ref in sceneNow.parts || !op.made ? sceneNow : sceneOf(beforeStep(s.session));
      const e = op.edges.at(-1)!, l = from.parts[s.grab.ref];
      if (!l) return null;
      if (l.kind === "plane" && l.origin === "body") {
        // the face of a round or chamfer that was clicked (its step opened again, `in_2139`): the operation is the edge's, and the face is not one of its edges, so the arrow slides along the straight edge to where the face was clicked
        if (e.circle) { // (the rim of a post or a hole: the arrow is turned about its axis to the click, as on a rim that is clicked itself)
          const n = normalize(e.circle.normal), across = (q: Vec3): Vec3 => { const r = sub(q, e.circle!.center); return sub(r, scale(n, dot(n, r))); };
          const [a, b] = [across(e.mid), across(p)];
          if (Math.hypot(...a) < 1e-9 || Math.hypot(...b) < 1e-9) return null;
          return turn(e.circle.center, n, normalize(a), normalize(b));
        }
        if (!e.ends) return null;
        const u = normalize(sub(e.ends[1], e.ends[0]));
        return (q) => add(q, scale(u, dot(sub(p, e.mid), u)));
      }
      if (l.kind !== "line") return null;
      if (l.circle) {
        // (the circle's centre, axis and radius are rounded for the part's name, `exact` is what the kernel has, and the arrow's middle comes from the kernel: on a turned body the rounded numbers stand further from it than a
        // thousandth, and the arrow was refused for being "on another edge". The check is kept, to a hundredth of the radius)
        const n = normalize(l.circle.normal), c = l.circle.exact?.center ?? l.circle.center, rad = l.circle.exact?.radius ?? l.circle.radius, loose = Math.max(tol, rad * 0.01);
        const across = (q: Vec3): Vec3 => { const r = sub(q, c); return sub(r, scale(n, dot(n, r))); };
        const [a, b] = [across(e.mid), across(p)];
        if (Math.abs(dot(sub(e.mid, c), n)) > loose || Math.abs(Math.hypot(...a) - rad) > loose || Math.hypot(...b) < 1e-9) return null; // (the arrow is on another edge)
        return turn(c, n, normalize(a), normalize(b));
      }
      const [pa, pb] = [from.parts[l.a], from.parts[l.b]];
      if (l.mid || l.path || pa?.kind !== "corner" || pb?.kind !== "corner") return null;
      const u = normalize(sub(pb.at, pa.at)), off = sub(e.mid, pa.at);
      if (Math.hypot(...sub(off, scale(u, dot(off, u)))) > tol) return null; // (the arrow is on another edge)
      const by = scale(u, dot(sub(p, e.mid), u));
      return (q) => add(q, by);
    }
    return null;
  })();
  const g = g0; // (a linear repeat shows all three arrows from the start, `in_382`; the helper bubbles only point at one)
  // the arrow of a push / pull or an extrude stands where the face is now: out by the value so far (it stays there when you let go, until the operation ends)
  const shown0 = g && op?.twoWay && op.normal ? eachWay(g, op.normal, Math.abs(op.value ?? 0)) : g && op && op.normal && (op.kind === "pushpull" || op.kind === "extrude" || op.kind === "offset" || op.kind === "hollow" || op.kind === "offsetplane") ? followed(g, { dir: op.normal, kind: "arrow", id: "pull" }, op.value) : g;
  const fixedArrows = !!g && g.handles.some((h) => h.id === "edge:d0" || h.id === "edge:end"); // (the two arrows of two distances stand at the edge's middle and stay there: sliding them to the click came and went with the drag and made them jump, `in_2186`; the arrows of a size that changes stand at their places along the edge)
  const shown = shown0 && grabMove && !fixedArrows ? movedBy(shown0, grabMove) : shown0; // (after it has gone out by the value: a round wall's arrow is turned with that, so it goes out its own way)
  // a body that is free to turn and slide on a mate has the ring and the arrow of its joint as well (`in_323`)
  const sel = selectionOf(s.session);
  const joint = !s.op && !s.repeat && sel.length === 1 ? jointHandles(sceneOf(s.session), sel[0]!, s.cam) : [];
  const all = joint.length ? { centre: shown?.centre ?? joint[0]!.points[0]!, handles: [...(shown?.handles ?? []), ...joint] } : shown;
  return all && op ? freeHandles(s, op, all) : all;
}

/** The two halves of an extrusion that goes both ways, each out at its own end. */
const eachWay = (g: Gizmo, n: Vec3, by: number): Gizmo => ({ centre: g.centre, handles: g.handles.map((h) => ({ ...h, points: h.points.map((p) => add(p, scale(n, h.id === "pull:in" ? -by : by))) })) });
export const isPull = (id: string): boolean => id === "pull" || id === "pull:in";
/**
 * A click on a half of an extrusion's arrow (`in_3240`). With Shift the other half chosen already makes both, and on both it lets the one clicked go; without, that half alone is chosen. A step already made
 * by the arrow is made again the new way.
 */
export function chooseHalf(s: AppState, op0: Op, id: string, shift: boolean): AppState {
  const had = s.handleSel && isPull(s.handleSel) ? s.handleSel : null;
  const two = shift && !op0.twoWay && !!had && had !== id;
  const one = shift && op0.twoWay ? (id === "pull" ? "pull:in" : "pull") : two || (shift && had === id) ? null : id;
  const size = Math.abs(op0.value ?? 0);
  const changed = two !== !!op0.twoWay;
  const op: Op = { ...op0, auto: false, ...(op0.auto ? { byArrow: true } : {}), twoWay: two, ...(changed && op0.value !== null ? { value: !two && one === "pull:in" ? -size : size, typed: "" } : {}) };
  const next: AppState = { ...s, op, handleSel: two ? null : one, gizmoHover: id };
  if (!changed || !op0.made) return next;
  const sess = takeBackLast(s.session, takesOld(op));
  const made = runOp(sess, op);
  return made ? { ...next, session: { ...made.session, hover: undefined } } : s;
}

/** The bodies an operation on whole bodies moves. */
const bodiesOf = (sc: Scene, op: Op): Ref[] => op.parts.filter((r) => sc.parts[r]?.kind === "body");
/**
 * What the alignments that are held leave the bodies of a move free to go along (`dec_body_alignment` section 4, rule 1, `in_2662`; `align.ts` `heldRoom`): null when none holds them. `within`: the arrows the
 * move is asked along (one, or the two of a pane; none: any way).
 */
const roomOf = (s: AppState, op: Op, within?: readonly Vec3[]): Vec3[] | null => (s.aligned.length && op.target === "body" ? heldRoom(sceneOf(s.session), s.aligned, bodiesOf(sceneOf(s.session), op), within) : null);
/** The part of a move that lies in what is free (the rest of it would undo an alignment that is held). */
const into = (room: readonly Vec3[], v: Vec3): Vec3 => room.reduce<Vec3>((sum, e) => add(sum, scale(e, dot(v, e))), [0, 0, 0]).map((x) => Math.round(x * 1e6) / 1e6) as unknown as Vec3;
/**
 * Only the handles of what is still free (rule 3: "after Touching, the arrow through the face is gone"): of a body's move, the arrows along which it can go with every alignment held staying true; of its
 * turn, the rings about which a turn leaves them true (the one about a face's normal, after Touching). Not the orb's own arrows and rings, which place and turn the mover and move no body.
 */
function freeHandles(s: AppState, op: Op, g: Gizmo): Gizmo {
  if (!s.aligned.length || op.target !== "body" || (op.kind !== "move" && op.kind !== "rotate") || s.moverSphere || s.repeat /* (a repeat being set up: its arrows set its numbers, no body is moved by them) */) return g;
  const sc = sceneOf(s.session), bodies = bodiesOf(sc, op);
  const free = (h: Handle): boolean => (h.kind === "arrow" && h.id.startsWith("move:") && h.points.length > 1 ? heldRoom(sc, s.aligned, bodies, [sub(h.points[1]!, h.points[0]!)])?.length !== 0 : h.kind === "ring" && h.id.startsWith("rot:") && h.dir ? !heldBroken(sc, s.aligned, bodies, jointOf("turn", g.centre, h.dir, 37)) /* (any turn that is not a part of a whole one: what a quarter turn leaves true by chance does not count) */ : true);
  const handles = g.handles.filter(free);
  return handles.length === g.handles.length ? g : { ...g, handles };
}
/**
 * Why a move or a turn of whole bodies that is about to be made (a number typed for it) is not: it would undo an alignment that is held while the body stays selected; null when it may be made. A drag never
 * asks: it is kept to what is free as it goes. Not a step opened again from the history, whose body stands where that step put it.
 */
export function heldWhy(s: AppState, op: Op): string | null {
  if (!s.aligned.length || op.target !== "body" || (op.kind !== "move" && op.kind !== "rotate") || motionOpen(op)) return null;
  const sc = sceneOf(s.session), bodies = bodiesOf(sc, op);
  // (an operation that made its step by a drag: the step is taken out and made again with the whole value, `commitOp`, so the whole is from where the body stood before it, while what is held was found where
  // the body stands now; what is asked is only what the new step adds to the one there. Without this the step already made was counted twice, and Enter after a drag that snapped was refused)
  const before = op.made ? sceneOf(beforeStep(s.session)) : sc, whole = bodyMotion(before, op);
  const soFar = (of: Scene): Rigid => { const id = bodies[0] ? bodyPart(sc, bodies[0])?.id : undefined; return laterMotion(of.steps, -1, (x) => x === id, true, id); };
  const motion = whole && op.made ? compose(inverse(compose(inverse(soFar(before)), soFar(sc))), whole) : whole;
  const name = motion ? heldBroken(sc, s.aligned, bodies, motion) : null;
  return name ? `"${name}" holds this body while it stays selected, and this would undo it: it goes only where that stays true (click away from the body to let go of it)` : null;
}

export function doGizmoHover(s: AppState, x: number, y: number, env: Env): AppState {
  const g = gizmoOf(s);
  if (!g) return s.gizmoHover === null ? s : { ...s, gizmoHover: null };
  const h = hitHandle(g, projector(s.cam, env.w, env.h).project, x, y);
  const id = h?.id ?? null;
  return id === s.gizmoHover ? s : { ...s, gizmoHover: id };
}

/** The pivot point of a circular repeat moved to this coordinate along an axis (a drag of its arrow, or a number typed for it): its vertex in the scene is the truth (`in_384`). */
export function movePivot(s: AppState, k: number, value: number): AppState {
  const p = s.repeat?.pivot ? sceneOf(s.session).parts[s.repeat.pivot.point] : undefined;
  if (!s.repeat?.pivot || p?.kind !== "corner" || k < 0 || Math.abs(p.at[k]! - value) < 1e-9) return s;
  const to = p.at.map((c, j) => (j === k ? value : c)) as unknown as Vec3;
  const next = run(s.session, { type: "movePart", ref: s.repeat.pivot.point, to });
  return next.message ? s : { ...s, session: next };
}

/** The pivot point of a circular repeat put at this place (one change of the point: the copies turn about it): its vertex in the scene is the truth (`in_384`, `in_440`). */
export function movePivotTo(s: AppState, to: Vec3): AppState {
  const p = s.repeat?.pivot ? sceneOf(s.session).parts[s.repeat.pivot.point] : undefined;
  if (!s.repeat?.pivot || p?.kind !== "corner") return s;
  const next = run(s.session, { type: "movePart", ref: s.repeat.pivot.point, to });
  return next.message ? s : { ...s, session: next };
}

/** The handle already chosen: the ring of the axis a turn is set up about, else the arrow that was selected. */
export const chosenId = (s: AppState): string | undefined => (s.op?.kind === "rotate" ? `rot:${"xyz"[s.op.axis]}` : s.handleSel ?? undefined);

/** The pointer moves while the button is down: it works a handle if the drag began on one, else it turns the camera. */
export function doDragMove(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState {
  if (s.box) return { ...s, box: { ...s.box, x: i.x, y: i.y } }; // the rectangle of a drag select (`in_235`)
  // drag select was chosen in the menu (a finger): this drag draws the rectangle, from where it began, instead of turning the view, and drag select is over (`in_1281`)
  if (s.dragSelect && !s.drag && !s.tool && !s.op && !s.repeat && !i.view) return { ...s, dragSelect: false, menu: null, session: { ...s.session, message: null }, box: { x0: i.x - i.dx, y0: i.y - i.dy, x: i.x, y: i.y, shift: s.keys.shift, ...(s.keys.ctrl && !s.keys.shift ? { remove: true } : {}) /* (a latched Ctrl takes out what the rectangle covers, as Ctrl does with the mouse, `in_2815`) */ } };
  // one press, one drag (`in_1932`): what a press took hold of is decided by its first move. A drag that was ended while the button is still down (a step taken back, anything else) is not begun again on
  // whatever is under the pointer now: a line being dragged turned into a drag of the circle it passed over, and then of the view. The rest of the press does nothing; the next press begins anew.
  if (cutting(s) && !s.drag && !s.op) { const moved = cutterDrag(s, i, env); if (moved) return moved; }
  if (!s.drag && i.cont) return s;
  const pr = projector(s.cam, env.w, env.h);
  if (i.view && !s.drag) return doOrbit({ ...s, drag: { camera: true } }, i); // the right button only turns the view
  if (!s.drag) {
    const g = gizmoOf(s);
    if (!g) return orbitOrCorner(s, i, env);
    // the first move of a drag: where did it begin? (the pointer is at (x, y) now and has moved (dx, dy) since the press)
    let h = hitHandle(g, pr.project, i.x - i.dx, i.y - i.dy, undefined, chosenId(s));
    // two arrows chosen with Shift: taking either of them moves freely in the plane of the two, as the plane of a pane did (`in_1207`)
    if (h && h.kind === "arrow" && h.axis !== null && s.lockAxes.length === 2 && s.lockAxes.includes(h.axis) && /^(move|piv):/.test(h.id) && !s.repeat) {
      const [a, b] = s.lockAxes as [0 | 1 | 2, 0 | 1 | 2];
      const arrows = ([a, b] as const).map((k) => g.handles.find((q) => q.kind === "arrow" && q.axis === k && /^(move|piv):/.test(q.id)));
      if (arrows[0] && arrows[1]) {
        const dirOf = (q: typeof arrows[0]): Vec3 => normalize(sub(q!.points[1]!, q!.points[0]!));
        const ax: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
        ax[a] = dirOf(arrows[0]); ax[b] = dirOf(arrows[1]);
        const len = Math.hypot(...sub(arrows[0].points[1]!, arrows[0].points[0]!));
        h = axisPanes(ax, g.centre, len).find((q) => q.plane && q.plane[0] === a && q.plane[1] === b) ?? h;
      }
    }
    const d0 = h ? startDrag(g, h, pr.ray(i.x - i.dx, i.y - i.dy), s.cam) : null;
    let d = d0 && h ? withScreen(d0, h, pr, i.x - i.dx, i.y - i.dy, env.h) : d0;
    if (!d || (h!.id === "pivot" && ["mirror", "linear", "revolve"].includes((s.op?.kind ?? s.repeat?.op.kind) as string))) return orbitOrCorner(s, i, env); // (one orb for every operation, `in_2190`: on a mirror, a repeat or a revolve it is placed by clicking, so a drag on it turns the view)
    // (the revolve's orb is dragged to move it, `in_468`)
    if (h!.id.startsWith("mir:") && s.op?.kind === "mirror" && s.op.mirrorAt) { const k = d.axis as 0 | 1 | 2; return { ...s, handleSel: h!.id, op: { ...s.op, auto: false, mirrorAxis: k }, drag: { handle: d, base: 0, mir: { k, from: s.op.mirrorAt[k]! } }, gizmoHover: h!.id }; } // (an arrow of the mirror: it chooses the plane across its axis and moves it, `in_437`) // not on a handle (the revolve's orb is only moved by clicking a line): this drag turns the camera (or drags a corner of a drawing)
    if (h!.kind === "pane" && h!.plane && !s.repeat) { // a pane of the mover (`in_1181`): the drag is held to its plane (the two axes are held for the drag and let go after it)
      const [held, lockBefore] = [h!.plane as (0 | 1 | 2)[], s.lockAxes];
      const mover = s.op ?? activeOp(s);
      if (mover && mover.kind === "move" && mover.target === "body" && !s.moverSphere) return { ...s, handleSel: null, lockAxes: held, op: { ...mover, auto: false, free: [0, 0, 0] }, drag: { handle: d, base: 0, paneLock: lockBefore, pane: { centre: g.centre, keep: s.op ?? mover } }, gizmoHover: h!.id }; // (the two axes are held for the drag, so their numbers show, and let go after it, `in_1207`)
      if (s.moverSphere && moverOp(s)) { const started = moverOp(s)!; return { ...putMover(s, { ...started, auto: false }), lockAxes: held, handleSel: null, drag: { handle: d, base: 0, paneLock: lockBefore, piv: { centre: g.centre, offset: started.kind === "move" ? moveOffset(sceneOf(s.session), started) : [0, 0, 0] } }, gizmoHover: h!.id }; }
      if (!(mover && mover.kind === "scale")) return orbitOrCorner(s, i, env); // (the scale's pane goes on in the way of the arrows below)
    }
    if (h!.id.startsWith("joint:")) { // the ring or the arrow of a joint: the amount is the drag; the step is made when it is let go (`in_323`)
      const body = selectionOf(s.session)[0];
      const j = body ? jointOfBody(sceneOf(s.session), body) : null;
      if (!j) return orbitOrCorner(s, i, env);
      return { ...s, handleSel: h!.id, drag: { handle: d, base: 0, joint: { mate: j.mate, kind: h!.id.slice("joint:".length) as "turn" | "slide" | "slide2", amount: 0 } }, gizmoHover: h!.id };
    }
    // an operation whose arrow showed up by itself stays up after the drag (like one you started): push / pull, extrude, fillet / chamfer go on until you click away; a body's move arrows end with the drag
    if (((s.moverSphere && (h!.id.startsWith("rot:") || h!.id.startsWith("piv:"))) || (s.op?.kind === "revolve" && h!.id.startsWith("piv:"))) && moverOp(s)) { // (the revolve's orb has its position arrows up all the time, `in_529`) // an arrow or ring of the selected sphere: it puts or turns the mover itself, not what it works on (`in_416`, `in_417`, `in_440`)
      const started = moverOp(s)!;
      if (h!.id.startsWith("rot:")) return { ...putMover(s, { ...started, auto: false, axis: d.axis ?? started.axis }), drag: { handle: d, base: 0, frameTurn: started.frame ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, gizmoHover: h!.id };
      const g0 = gizmoOf(s);
      if (g0) return { ...putMover(s, { ...started, auto: false }), drag: { handle: d, base: 0, piv: { centre: g0.centre, offset: started.kind === "move" ? moveOffset(sceneOf(s.session), started) : [0, 0, 0] } }, gizmoHover: h!.id };
    }
    if (!s.op && s.repeat) {
      // a handle of the repeat being set up: it sets the repeat's numbers, nothing is made by the drag
      return { ...s, handleSel: h!.id, repeat: { ...s.repeat, chosen: h!.id, typing: undefined }, drag: { handle: d, base: patternBase(liveRepeat(sceneOf(s.session), s.repeat), h!.id), repeat: true }, gizmoHover: h!.id };
    }
    const started = s.op ?? activeOp(s)!;
    const op: Op = started.kind === "revolve" && (h!.id.startsWith("rev:turn:") || h!.id.startsWith("rev:adv:")) ? { ...started, auto: false, ...(started.auto ? { byArrow: true } : {}), axis: d.axis ?? started.axis } : started.kind === "pushpull" || started.kind === "extrude" || started.kind === "offsetplane" || started.kind === "edge" || started.kind === "offset" || started.kind === "hollow" || started.kind === "revolve" ? { ...started, auto: false, ...(started.auto ? { byArrow: true } : {}) } : started; // (`byArrow`: the arrow that showed by itself, kept open by the drag, does not take the tools' letters, `dec_named_parameters` point 5)
    const each = !!op.twoWay && isPull(h!.id);
    if (!each && h!.id === "pull:in") d = { ...d, dir: scale(d.dir, -1), start: -d.start, ...(d.screen ? { screen: { ...d.screen, ux: -d.screen.ux, uy: -d.screen.uy } } : {}) }; // (the inward half is measured the same way as the other: in is below nothing)
    const base = each ? Math.abs(op.value ?? 0) : op.kind === "edge" && h!.id.startsWith("edge:d") ? distanceBase(op, h!.id === "edge:d1") : op.kind === "edge" && (h!.id.startsWith("edge:cut:") || h!.id === "edge:end") ? stationBase(op, h!.id) : op.kind === "revolve" ? (h!.id.startsWith("rev:adv:") ? advanceOf(op) : valueOf(op) ?? 0) : op.kind === "edge" ? Math.abs(op.value ?? 0) * ((edgeIsChamfer(op) ? "chamfer" : "fillet") === (op.pick ?? "fillet") ? 1 : -1) /* (the pull: out is the kind that was chosen, in is the other, `in_2133`) */ : motionOpen(op) && op.kind !== "scale" ? (h!.axis === op.axis ? op.value ?? 0 : 0) /* (opened again: the pull goes on from the total, along the same axis) */ : isLive(op) && op.kind !== "scale" ? op.value ?? 0 : 0; // (a revolve has two numbers: the angle of its ring and the advance of its arrow)
    const taken = h!.id.startsWith("move:") && h!.axis !== null && !s.lockAxes.includes(h!.axis) ? { lockAxes: [h!.axis] as (0 | 1 | 2)[] } : {}; // (an arrow that is taken is the one chosen, as one that is clicked is, `in_2020`)
    s = { ...s, ...taken, handleSel: h!.id, op, drag: { handle: op.curved ? { ...d, step: (settings.op.stepMm ?? settings.op.distanceStep) / 5 } : d, base, ...(h!.id.startsWith("rev:turn") ? { turned: { last: 0, total: 0 } } : {}) }, gizmoHover: h!.id }; // (a round face changes by the radius, so the diameter moves twice as fast: a finer step, 0.02 mm of radius) // a handle that showed up by itself becomes the operation being worked
  }
  if ("handle" in s.drag! && s.drag.frameTurn && moverOp(s)) {
    const r = dragTo(s.drag.handle, pr.ray(i.x, i.y), [i.x, i.y]);
    if (!r || !("value" in r)) return s;
    const base = s.drag.frameTurn;
    const m = aboutDir(base[s.drag.handle.axis as 0 | 1 | 2], r.value);
    const turn = (v: Vec3): Vec3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
    return putMover(s, { ...moverOp(s)!, frame: [turn(base[0]), turn(base[1]), turn(base[2])] });
  }
  if ("handle" in s.drag! && s.drag.mir && s.op?.mirrorAt) {
    const r = dragTo(s.drag.handle, pr.ray(i.x, i.y), [i.x, i.y]);
    if (!r || !("value" in r)) return s;
    const at = [...s.op.mirrorAt] as unknown as [number, number, number];
    at[s.drag.mir.k] = Math.round((s.drag.mir.from + r.value) * 1e3) / 1e3;
    return { ...s, op: { ...s.op, mirrorAt: at } };
  }
  if ("handle" in s.drag! && s.drag.pane && s.op) { // a body moved by a pane: by what the pointer has gone in the pane's plane, one move step when it is let go
    const r = dragTo(s.drag.handle, pr.ray(i.x, i.y), [i.x, i.y]);
    if (!r || !("pivot" in r)) return s;
    const round = (v: number) => Math.round(v * 1000) / 1000;
    const delta = sub(r.pivot, s.drag.pane.centre);
    const free: Vec3 = [round(delta[0]), round(delta[1]), round(delta[2])];
    const axes = s.op.kind === "move" && s.lockAxes.length === 2 ? s.lockAxes.map((k) => (s.op!.frame ?? AXES)[k]!) : undefined;
    const room = s.op.kind === "move" ? roomOf(s, s.op, axes) : null; // (an alignment that is held: only what of the pane's plane it leaves free, rule 1 of `dec_body_alignment` section 4)
    const kept = room ? into(room, free) : free;
    const hit = axes ? snapOfMove(s, kept, room ?? axes, env) : null; // (in the plane of the two arrows the body stops by the same helpers as a free drag, and stays in that plane, `dec_body_alignment` section 3)
    return { ...s, bodySnap: hit ? hit.snaps : s.bodySnap.length ? [] : s.bodySnap, op: { ...s.op, free: hit ? hit.free : kept } };
  }
  if ("handle" in s.drag! && s.drag.piv && moverOp(s)) {
    const r = dragTo(s.drag.handle, pr.ray(i.x, i.y), [i.x, i.y]);
    if (r && "pivot" in r) { // the orb taken by a pane: held to the pane's two axes, sticking to places as the orb does
      const placed = orbPlace(s, r.pivot, s.drag.handle.origin, i.x, i.y, env);
      const mo = moverOp(s)!;
      const centre = placed.at;
      if (mo.kind === "circular" && s.repeat && !s.op) return movePivotTo(s, centre);
      return { ...putMover(s, { ...mo, pivot: sub(centre, s.drag.piv.offset) }), ...(placed.note ? { session: { ...s.session, message: placed.note } } : {}) };
    }
    if (!r || !("value" in r)) return s;
    const u = normalize(s.drag.handle.dir); // (along the arrow as it is drawn: the mover's turned axis, not the world's, `in_442`)
    const centre = add(s.drag.piv.centre, scale(u, r.value));
    const mo = moverOp(s)!;
    if (mo.kind === "circular" && s.repeat && !s.op) return movePivotTo(s, centre); // (a circular repeat's pivot is a point of the drawing: it goes there)
    return putMover(s, { ...mo, pivot: sub(centre, s.drag.piv.offset) });
  }
  if ("handle" in s.drag! && s.drag.joint) {
    const jd = s.drag.joint;
    const r = dragTo(s.drag.handle, pr.ray(i.x, i.y), [i.x, i.y]);
    if (!r || !("value" in r)) return s;
    const room = jointRoom(sceneOf(s.session), jd.mate, jd.kind);
    const driven = hardDrive(sceneOf(s.session), jd.mate, jd.kind, Math.min(room.up, Math.max(room.down, r.value))); // (taken only as far as a hard body lets it, `in_480`)
    return { ...s, drag: { ...s.drag, joint: { ...jd, amount: driven.amount, hit: driven.hit } } };
  }
  if ("corner" in s.drag!) return moveCorner(s, i, env);
  if ("knot" in s.drag!) return moveKnot(s, i, env);
  if ("line" in s.drag!) return moveLine(s, i, env);
  if ("rim" in s.drag!) return moveRim(s, i, env);
  if ("body" in s.drag!) return moveBody(s, i, env);
  if ("handle" in s.drag! && s.drag.repeat && s.repeat) {
    const r = dragTo(s.drag.handle, pr.ray(i.x, i.y), [i.x, i.y]);
    if (r && "pivot" in r && s.drag.handle.kind === "pane" && s.drag.handle.offset) { // a pane of a repeat's orb: the pivot, or the spacing along its two axes
      const hd = s.drag.handle;
      const ax: readonly Vec3[] = s.repeat.op.frame ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      const rel = sub(add(r.pivot, hd.offset!), hd.origin);
      const plane: [0 | 1 | 2, 0 | 1 | 2] = [hd.id[5] === "x" ? 0 : 1, hd.id[6] === "y" ? 1 : 2];
      return { ...s, repeat: advanceHelp({ ...s.repeat, op: panePattern(s.repeat.op, plane, rel, r.pivot, ax) }) };
    }
    if (r && "value" in r && s.drag.handle.id.startsWith("piv:") && s.repeat.pivot) return movePivot(s, "xyz".indexOf(s.drag.handle.id[4]!), Math.round((s.drag.base + r.value) * 1e3) / 1e3); // (the pivot point goes where the arrow is taken)
    return r && "value" in r ? { ...s, repeat: advanceHelp({ ...s.repeat, op: dragPattern(s.repeat.op, s.drag.handle.id, r, s.drag.base) }) } : s;
  }
  if (!("handle" in s.drag!) || !s.op) return doOrbit(s, i);
  const r = dragTo(s.drag.handle, pr.ray(i.x, i.y), [i.x, i.y]);
  if (!r) return s;
  if ("value" in r && (s.op.kind === "pushpull" || s.op.kind === "extrude" || s.op.kind === "edge" || s.op.kind === "hollow") && isLocked(sceneOf(s.session), s.op)) return { ...s, session: { ...s.session, message: "its number is locked: let go of the lock by the number to change it" } }; // (`in_2066`)
  if ("value" in r && s.op.kind === "revolve") {
    if (s.drag.handle.id.startsWith("rev:adv:")) return { ...s, op: { ...s.op, advValue: Math.round((s.drag.base + r.value) * 1e6) / 1e6, advTyped: "", revField: 1 } }; // (the arrow along the axis: the advance)
    // the ring: the turn goes on past one turn, by the change since the last move (each move is under half a turn)
    const t = s.drag.turned ?? { last: 0, total: 0 };
    let dv = r.value - t.last;
    while (dv > 180) dv -= 360;
    while (dv <= -180) dv += 360;
    const total = t.total + dv;
    return { ...s, drag: { ...s.drag, turned: { last: r.value, total } }, op: { ...s.op, value: Math.round((s.drag.base + total) * 1e6) / 1e6, typed: "", revField: 0 } };
  }
  if ("value" in r && s.op.kind === "edge" && s.op.twoDist && (s.drag.handle.id === "edge:d0" || s.drag.handle.id === "edge:d1")) {
    // the arrow lying on a face (`in_2134`): the distance along that face; the other follows the first until it is set, and the first is made if only the second was pulled
    const size = lengthBoxText(Math.max(0.01, Math.round((s.drag.base + r.value) * 100) / 100)); // (a box is read in the number system in use)
    if (s.drag.handle.id === "edge:d0") return { ...s, op: { ...s.op, typed: size, mode: "chamfer", varField: 0 } };
    const none = s.op.typed === "" && !(valueOf(s.op) ?? 0);
    return { ...s, op: { ...s.op, endTyped: size, mode: "chamfer", varField: 1, ...(none ? { typed: size } : {}) } };
  }
  if ("value" in r && s.op.kind === "edge" && (s.drag.handle.id.startsWith("edge:cut:") || s.drag.handle.id === "edge:end")) {
    // the arrow at a cut or at the end of a size that changes along the edge: it sets the size there (out makes it larger for a fillet, smaller for a chamfer, as the arrow at the start does, `in_2130`)
    const chamfer = edgeIsChamfer(s.op), size = Math.max(0.01, Math.round((s.drag.base + (chamfer ? -1 : 1) * r.value) * 100) / 100);
    const id = s.drag.handle.id;
    return { ...s, op: id === "edge:end" ? { ...s.op, endTyped: lengthBoxText(size), varField: 1 } : { ...s.op, stops: setStop(s.op.stops, Number(id.slice(9)), lengthBoxText(size)), varField: 2 + Number(id.slice(9)) } };
  }
  if ("value" in r && s.op.kind === "scale" && (s.op.target === "body" || s.op.target === "shape") && s.drag.handle.id.startsWith("scale:")) {
    // an axis arrow of a scale: only that axis changes, the others stay as they were (`dec_scale_axes`)
    const k = s.drag.handle.axis as 0 | 1 | 2;
    const axes: [number, number, number] = [...(s.op.axes ?? [1, 1, 1])] as [number, number, number];
    for (const j of s.lockAxes.length > 1 && s.lockAxes.includes(k) ? s.lockAxes : [k]) axes[j] = r.value; // (arrows chosen with Shift: all of them by the same factor, `in_2189`)
    return { ...s, op: { ...s.op, axes, axis: k, value: r.value, typed: "" } };
  }
  if ("value" in r && s.op.kind === "scale") return { ...s, op: { ...s.op, axes: undefined, value: Math.round((s.drag.base + r.value) * 1e6) / 1e6, typed: "", rot: ["", "", ""] as [string, string, string] } }; // (the diagonal: all together again)
  if ("value" in r && (s.op.kind === "pushpull" || s.op.kind === "extrude" || s.op.kind === "offsetplane") && s.op.origin && s.op.normal) { // a face that is pulled stops in the plane of another body's face when it is near it (`in_2018`); so does an offset plane, which is pulled to the faces it comes next to (`in_2179`)
    const v0 = Math.round((s.drag.base + r.value) * 1e6) / 1e6, v = s.op.twoWay ? Math.abs(v0) : v0; // (both ways: the number is how far each goes)
    const hit = pullSnap(sceneOf(s.session), s.op.origin, s.op.normal, v, s.op.parts, s.op.made && s.op.kind !== "offsetplane" ? s.drag.base : null, nearTolMm(s.cam), onPage(pr, env));
    return { ...s, bodySnap: hit ? [hit.snap] : [], op: { ...s.op, value: hit ? hit.value : v, typed: "", rot: ["", "", ""] as [string, string, string] } };
  }
  if ("value" in r && s.op.kind === "move" && s.op.target === "body" && s.drag.handle.id.startsWith("move:") && s.drag.handle.axis !== null && !motionOpen(s.op)) {
    // a body on one arrow stops where a face of it comes touching or level with another body's, or a corner or an edge of it lines up with one, and never leaves the arrow's line (`dec_body_alignment` section 3,
    // `bodies-11`: it passed 1.2 mm from a face with no sign). Not a move opened again from the history: its body stands where the step put it, not where the drag began.
    const k = s.drag.handle.axis, a = (s.op.frame ?? AXES)[k]!;
    if (roomOf(s, s.op, [a])?.length === 0) return s; // (an alignment that is held leaves nothing of this arrow free: its arrow is not shown, `gizmoOf`, and a drag that began before it was held goes no further)
    const v = Math.round((s.drag.base + r.value) * 1e6) / 1e6;
    const hit = snapOfMove(s, scale(a, v), [a], env);
    return { ...s, bodySnap: hit ? hit.snaps : s.bodySnap.length ? [] : s.bodySnap, op: { ...s.op, value: hit ? Math.round(dot(hit.free, a) * 1e6) / 1e6 : v /* (the place of the snap, not rounded to the drag's step: the two parts are found in one place once the step is made) */, typed: "", rot: ["", "", ""] as [string, string, string], axis: k } };
  }
  if ("value" in r && s.op.kind === "edge") { // pulled away from the body is the kind that was chosen (a fillet unless the bubble's icon says Chamfer), pulled toward it the other kind (`in_2133`, `in_2897`: the first way pulled used to make the chosen kind, whichever way it was)
    const pick = s.op.pick ?? "fillet",
      pull = Math.round((s.drag.base + r.value) * 1e6) / 1e6; // (the arrow points out of the body: out is more of the chosen kind, in is less of it, and past nothing it is the other kind, `in_2853`)
    const kind = pull < 0 ? (pick === "fillet" ? "chamfer" : "fillet") : pick;
    return { ...s, op: { ...s.op, value: Math.abs(pull) * (kind === "chamfer" ? -1 : 1), ...(pull !== 0 ? { mode: kind } : {}), typed: "", rot: ["", "", ""] as [string, string, string], ...(s.drag.handle.axis !== null ? { axis: s.drag.handle.axis } : {}) } };
  }
  if ("value" in r) return { ...s, op: { ...s.op, value: Math.round((s.drag.base + r.value) * 1e6) / 1e6, ...(s.op.kind === "edge" && s.drag.base + r.value !== 0 ? { mode: s.drag.base + r.value < 0 ? "chamfer" as const : "fillet" as const } : {}), typed: "", rot: ["", "", ""] as [string, string, string], ...(s.drag.handle.axis !== null ? { axis: s.drag.handle.axis } : {}) } };
  if (s.drag.handle.kind === "pane" && s.op.kind === "scale" && s.drag.handle.offset) { // a pane of the scale: both its axes by the same factor, how many times as far from the middle as where it was taken
    const hd = s.drag.handle;
    const far = Math.hypot(...add(r.pivot, hd.offset!).map((v, k) => v - hd.origin[k]!) as [number, number, number]);
    const factor = Math.round(Math.max(0.05, Math.min(20, far / Math.max(1e-6, Math.hypot(...hd.offset!)))) * 100) / 100;
    const axes: [number, number, number] = [...(s.op.axes ?? [1, 1, 1])] as [number, number, number];
    const [a0, b0] = [hd.id[5] === "x" ? 0 : 1, hd.id[6] === "y" ? 1 : 2];
    axes[a0] = factor; axes[b0] = factor;
    return { ...s, op: { ...s.op, axes, axis: a0 as 0 | 1 | 2, value: factor, typed: "" } };
  }
  const placed = orbPlace(s, r.pivot, s.drag.handle.origin, i.x, i.y, env);
  return { ...s, op: { ...s.op, pivot: placed.at }, session: placed.note ? { ...s.session, message: placed.note } : s.session };
}

/** An arrow seen nearly end-on moves its value a lot for a little pointer movement (the pointer's ray meets its line a long way along it): such a drag follows the pointer across the screen at a steady rate instead. */
export function withScreen(d: Drag, h: Handle, pr: ReturnType<typeof projector>, x0: number, y0: number, heightPx: number): Drag {
  if (h.kind !== "arrow" || h.ratio) return d;
  const [a, b] = [pr.project(h.points[0]!), pr.project(h.points[1]!)];
  const world = Math.hypot(h.points[1]![0] - h.points[0]![0], h.points[1]![1] - h.points[0]![1], h.points[1]![2] - h.points[0]![2]);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const steady = settings.gizmo.steadyPxPerMmFactor * (heightPx / (2 * pr.halfH)); // pixels per mm of the view at the target, times a factor
  if (world < 1e-9 || len / world >= steady) return d;
  const [ux, uy] = len > 1 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len] : [1, 0];
  return { ...d, screen: { x0, y0, ux, uy, pxPerMm: steady } };
}

/** A selected whole body dragged free (`in_291`): it goes where the pointer goes on the plane through its middle that faces the camera, as one move step that is made when it is let go (the picture of it moving is the graphics card's). */
/**
 * A body dragged by a press on it stops where a face of it comes into the plane of another body's face, or an axis onto another's (`in_2018`), or a corner, an edge or a face of it lines up with one of another
 * body by a row of the table (`dec_body_alignment` section 3): along the arrows that are chosen (one: their line; two: their plane; all three: free), never off them (`in_2020`).
 */
function moveBody(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState {
  const next = moveBodyFree(s, i, env);
  const free = next.op?.free;
  if (!free || next.op === s.op) return next.bodySnap.length ? { ...next, bodySnap: [] } : next;
  const axes = s.lockAxes.length === 1 || s.lockAxes.length === 2 ? s.lockAxes.map((k) => (next.op!.frame ?? AXES)[k]!) : undefined;
  const room = roomOf(next, next.op!, axes); // (an alignment that is held while the body stays selected: the drag goes only along what it leaves free, so it stays true; after "Touching" the body slides in that plane, `dec_body_alignment` section 4 rule 1)
  const kept = room ? into(room, free) : free;
  const hit = snapOfMove(next, kept, room ?? axes, env);
  if (room) return { ...next, bodySnap: hit ? hit.snaps : next.bodySnap.length ? [] : next.bodySnap, op: { ...next.op!, free: hit ? hit.free : kept } };
  return hit ? { ...next, bodySnap: hit.snaps, op: { ...next.op!, free: hit.free } } : next.bodySnap.length ? { ...next, bodySnap: [] } : next;
}
const AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** The helpers of a body that is being moved by `free` (`bodysnap.ts` `moveSnap`): the bodies moved are those of the operation and of the selection; `held`: the directions it may move along (none: free). */
function snapOfMove(s: AppState, free: Vec3, held: readonly Vec3[] | undefined, env: Env): ReturnType<typeof moveSnap> {
  const sc = sceneOf(s.session);
  const bodies = new Set([...(s.op?.parts ?? []), ...selectionOf(s.session)].map((r) => bodyOfPart(sc, r)).filter((b): b is Ref => !!b));
  if (held && !held.length) return null; // (nothing is left to move along: nothing to stop by)
  return bodies.size ? moveSnap(sc, bodies, free, nearTolMm(s.cam), onPage(projector(s.cam, env.w, env.h), env), held) : null;
}
const onPage = (pr: ReturnType<typeof projector>, env: Env) => (p: Vec3): boolean => { const [x, y] = pr.project(p); return x >= 0 && y >= 0 && x <= env.w && y <= env.h; };
function moveBodyFree(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState {
  const d = s.drag as { body: Ref; from: Vec3; centre: Vec3; planar?: true };
  if (!s.op) return s;
  if (s.lockAxes.length === 2) { // two axes chosen: the body goes freely in the plane of the two, where the pointer's ray meets that plane (not the picture plane: the third axis never moves), `in_1207`
    const c = [0, 1, 2].find((k) => !s.lockAxes.includes(k as 0 | 1 | 2)) as 0 | 1 | 2;
    const f0 = s.op.frame;
    const n: Vec3 = f0 ? f0[c] : [c === 0 ? 1 : 0, c === 1 ? 1 : 0, c === 2 ? 1 : 0];
    const ray = projector(s.cam, env.w, env.h).ray(i.x, i.y);
    const den = ray ? n[0] * ray.d[0] + n[1] * ray.d[1] + n[2] * ray.d[2] : 0;
    if (ray && Math.abs(den) > 1e-6) {
      const t = (n[0] * (d.centre[0] - ray.o[0]) + n[1] * (d.centre[1] - ray.o[1]) + n[2] * (d.centre[2] - ray.o[2])) / den;
      if (t > 0) {
        const hit: Vec3 = [ray.o[0] + ray.d[0] * t, ray.o[1] + ray.d[1] * t, ray.o[2] + ray.d[2] * t];
        if (!d.planar) return { ...s, drag: { ...d, from: hit, planar: true }, op: { ...s.op, free: [0, 0, 0], grab: hit } };
        const r0 = (v: number) => Math.round(v * 1000) / 1000;
        const delta = sub(hit, d.from);
        return { ...s, op: { ...s.op, free: [r0(delta[0]), r0(delta[1]), r0(delta[2])], grab: d.from } };
      }
    }
  }
  const now = onViewPlane(s.cam, d.centre, projector(s.cam, env.w, env.h).ray(i.x, i.y));
  if (!now) return s;
  const r = (v: number) => Math.round(v * 1000) / 1000;
  const go = (k: 0 | 1 | 2) => (s.lockAxes.length && !s.lockAxes.includes(k) ? 0 : r(now[k] - d.from[k])); // (the arrows chosen with Shift: only along those, `in_299`)
  const f = s.op.frame;
  if (f) { // a turned mover: the drag is taken along its own axes (the ones chosen, or all three), `in_418`
    const delta = sub(now, d.from);
    const along = f.map((a, k) => (s.lockAxes.length && !s.lockAxes.includes(k as 0 | 1 | 2) ? 0 : r(a[0] * delta[0] + a[1] * delta[1] + a[2] * delta[2])));
    const free = [0, 1, 2].map((j) => r(f.reduce((acc, a, k) => acc + a[j]! * along[k]!, 0))) as unknown as Vec3;
    return { ...s, op: { ...s.op, free, grab: d.from } };
  }
  return { ...s, op: { ...s.op, free: [go(0), go(1), go(2)], grab: d.from } };
}

/** Where a pointer's ray meets the plane through `centre` that faces the camera. */
function onViewPlane(cam: AppState["cam"], centre: Vec3, ray: { o: Vec3; d: Vec3 } | null): Vec3 | null {
  if (!ray) return null;
  const n = basis(cam).forward;
  const den = n[0] * ray.d[0] + n[1] * ray.d[1] + n[2] * ray.d[2];
  if (Math.abs(den) < 1e-6) return null;
  const t = (n[0] * (centre[0] - ray.o[0]) + n[1] * (centre[1] - ray.o[1]) + n[2] * (centre[2] - ray.o[2])) / den;
  return t > 0 ? [ray.o[0] + ray.d[0] * t, ray.o[1] + ray.d[1] * t, ray.o[2] + ray.d[2] * t] : null;
}

/** A drag that starts on a corner of a drawing drags the corner (the solver keeps the relations: a rectangle stays a rectangle); anywhere else it turns the camera. */
function orbitOrCorner(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState {
  const mover = !!s.op && (s.op.kind === "move" || s.op.kind === "rotate") && s.op.target === "body" && !s.moverSphere && !s.repeat; // (a mover that is open: a body can still be dragged free, along its axes, `in_418`)
  if (!s.tool && (!s.op || mover)) {
    const sc = sceneOf(s.session);
    const pr = projector(s.cam, env.w, env.h);
    const pv = pr.view(i.x - i.dx, i.y - i.dy);
    const c = s.op ? undefined : candidatesAt(sc, pv, { ...pickOpts(s), lineTol: 0, discFirst: false }).find((k) => k.kind === "corner" && sc.parts[k.ref]?.origin === "drawn" && sc.parts[k.ref]?.plane && !foreignPart(s, sc, k.ref) /* (not another sketch's corner while a sketch is open, `in_2816`) */); // (a press that begins a drag takes the middle point of a small circle from the usual distance, as before: `discFirst` is for the click that selects, `in_2689`)
    // a body that is selected whole is dragged free by pressing on it (`in_291`)
    if (!c) {
      const first = candidatesAt(sc, pv, pickOpts(s)).find((k) => sc.parts[k.ref]?.origin === "body" || sc.parts[k.ref]?.kind === "body");
      const body = first ? objectOf(sc, first.ref) : null;
      const sel = selectionOf(s.session);
      // the bodies that are selected are dragged together (`in_345`): pressing on any of them takes them all
      if (body && s.lockAxes.length /* (a body moves only along the arrows that are chosen, all three for a free move, `in_2020`) */ && sc.parts[body]?.kind === "body" && sel.length >= 1 && sel.includes(body) && sel.every((r) => sc.parts[r]?.kind === "body")) {
        const centre = bodyCentre(sc, body);
        const start = centre ? onViewPlane(s.cam, centre, pr.ray(i.x - i.dx, i.y - i.dy)) : null;
        const op = startOp(sc, sel, "move", viewAxes(s.cam));
        const posed = s.op ?? (op.ok ? withPose(s, op.op) : null); // (no operation open but the mover was oriented: its axes and place come from the pose that was kept, `in_2148`; without them the drag took the world axes while the arrows stood on the oriented ones, and the arrows and the body jumped)
        if (centre && start && op.ok) return { ...s, op: { ...op.op, free: [0, 0, 0], ...(posed?.frame ? { frame: posed.frame } : {}), ...(posed?.pivot ? { pivot: posed.pivot } : {}) }, drag: { body, from: start, centre, ...(s.op ? { keep: s.op } : {}) }, hoverPoint: null };
      }
    }
    if (c) return { ...s, drag: { corner: c.ref, base: s.session }, hoverPoint: null };
    const knot = !s.op ? knotAt(sc, foreignSelection(s) ? [] : selectionOf(s.session), (q) => pr.project(q), i.x - i.dx, i.y - i.dy) : null; // (a point of the selected spline: it is moved, the curve follows, `dec_spline_and_cams`)
    if (knot) return { ...s, drag: { knot, base: s.session }, hoverPoint: null };
    if (s.op) return doOrbit({ ...s, drag: { camera: true } }, i);
    // a straight line of the drawing is dragged whole, the edge of a circle changes its size (`in_290`)
    const hit = candidatesAt(sc, pv, { ...pickOpts(s), discFirst: false }).find((k) => { const p = sc.parts[k.ref]; return p?.origin === "drawn" && !!p.plane && !foreignPart(s, sc, k.ref) /* (`in_2816`) */ && ((p.kind === "line" && !p.derived) || p.kind === "circle"); });
    const part = hit ? sc.parts[hit.ref] : undefined;
    const pl = part && "plane" in part && part.plane ? sc.parts[part.plane] : undefined;
    if (hit && part?.kind === "circle") return { ...s, drag: { rim: hit.ref, base: s.session }, hoverPoint: null };
    const from = pl?.kind === "plane" ? pointOnPlane(pv, pl) : null;
    if (hit && part?.kind === "line" && from) return { ...s, drag: { line: hit.ref, base: s.session, from }, hoverPoint: null };
    // a left drag on a line or a circle's edge of the drawing drags it (above); anywhere else, the space between lines and the inside of a figure included, it turns the view as always (`in_2676`: a drag inside a figure did not, `in_2668`, taken back)
  }
  return doOrbit({ ...s, drag: { camera: true } }, i);
}
/** The point of a selected spline under the pointer (the pixel position given), if any: which line and which of its points between the ends. */
function knotAt(sc: Scene, sel: readonly Ref[], project: (p: Vec3) => [number, number], x: number, y: number): { line: Ref; index: number } | null {
  const get = lookup(sc);
  const found: { line: Ref; index: number; d: number }[] = [];
  for (const r of sel) {
    const p = sc.parts[r];
    const w = p?.kind === "line" && p.spline && p.movable ? splineWorld(get, p) : null;
    if (!w) continue;
    w.slice(1, -1).forEach((q, k) => { const [px, py] = project(q); const d = Math.hypot(px - x, py - y); if (d <= settings.pick.pointPx) found.push({ line: r, index: k, d }); });
  }
  const best = found.sort((a, b) => a.d - b.d)[0];
  return best ? { line: best.line, index: best.index } : null;
}
/** A point of a spline follows the pointer on the spline's plane: every move is made again from where the drag began, so the whole drag is one step. */
function moveKnot(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState {
  const d = s.drag as { knot: { line: Ref; index: number }; base: Session };
  const sc = sceneOf(d.base);
  const line = sc.parts[d.knot.line];
  const pl = line?.kind === "line" && line.plane ? sc.parts[line.plane] : undefined;
  if (line?.kind !== "line" || pl?.kind !== "plane") return s;
  const w = splineWorld(lookup(sc), line);
  const at = snapOnPlane(sc, projector(s.cam, env.w, env.h).view(i.x, i.y), pl);
  if (!w || !at) return s;
  const stored = splineStored(w.map((q, k) => (k === d.knot.index + 1 ? at : q)), normalOfPlane(pl));
  if (!stored) return s;
  const next = run(d.base, splineSetCommand(sc, d.knot.line, stored));
  return next.message ? s : { ...s, session: { ...next, click: d.base.click } };
}

/** The corner follows the pointer on its plane: every move is made again from where the drag began, so the whole drag is one step. */
function moveCorner(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState {
  const d = s.drag as { corner: Ref; base: Session };
  const sc = sceneOf(d.base);
  const part = sc.parts[d.corner];
  const pl = part?.plane ? sc.parts[part.plane] : undefined;
  if (!pl || pl.kind !== "plane") return s;
  const pv = projector(s.cam, env.w, env.h).view(i.x, i.y);
  const snapped = snapOnPlane(sc, pv, pl, d.corner);
  if (!snapped) return s;
  // the constraints a hover offers while a figure is drawn (on a line, on a circle, level, upright, parallel, square, tangent) are offered to a point that is dragged, and kept when it is let go (`in_290`)
  const lines = Object.values(sc.parts).filter((p): p is Extract<typeof p, { kind: "line" }> => p.kind === "line" && p.origin === "drawn" && !p.derived && !p.center && (p.a === d.corner || p.b === d.corner));
  const mine = new Set<Ref>(Object.values(sc.parts).filter((p) => (p.kind === "line" && (p.a === d.corner || p.b === d.corner || p.center === d.corner)) || (p.kind === "circle" && p.center === d.corner)).map((p) => p.ref));
  const other = lines.length === 1 ? sc.parts[lines[0]!.a === d.corner ? lines[0]!.b : lines[0]!.a] : undefined;
  let hint = other?.kind === "corner" ? lineHint(sc, pl, other.at, pv, snapped, d.corner) : pointHint(sc, pl, pv, snapped, (r) => mine.has(r), d.corner);
  // the centre of a circle taken to where the circle touches another circle lands there (`in_294`)
  const own = Object.values(sc.parts).filter((q): q is Extract<typeof q, { kind: "circle" }> => q.kind === "circle" && q.center === d.corner);
  let at = hint.hints.length ? hint.at : snapped;
  if (!hint.hints.length && own.length === 1) {
    const pl = sc.parts[own[0]!.plane!];
    const t = pl?.kind === "plane" ? tangentCentre(sc, pl, own[0]!.radius, snapped, nearTolMm(s.cam), own[0]!.ref) : null;
    if (t) { at = t.at; hint = { at, hints: [{ kind: "tangent", ref: t.ref }] }; }
  }
  const line = lines.length === 1 ? lines[0]! : null;
  // what the dragged point lines up with is shown dashed, as it is while a figure is drawn (`in_1890`)
  const lined = guidesOf(sc, pl, at, d.corner);
  const moved = settledWith({ ...s, dragHint: hint.hints.length || lined.length ? { hints: hint.hints, at, guides: lined } : null }, d.base, [{ ref: d.corner, to: at }], (after) => {
    const out: { kind: Hint["kind"] | "coincident"; parts: Ref[] }[] = [];
    // a corner let go exactly on another corner of its figure looks joined and is not: "Join corners" (Coincident) is offered, never made by itself (`in_2617`, `in_2586`)
    const here = after.parts[d.corner];
    if (here?.kind === "corner" && here.plane) {
      const ends = new Set<Ref>(Object.values(after.parts).flatMap((q) => (q.kind === "line" && (q.a === d.corner || q.b === d.corner) ? [q.a, q.b] : [])));
      const there = Object.values(after.parts).find((q) => q.kind === "corner" && q.ref !== d.corner && q.plane === here.plane && q.origin === "drawn" && !q.derived && !ends.has(q.ref) && Math.hypot(q.at[0] - here.at[0], q.at[1] - here.at[1], q.at[2] - here.at[2]) < 1e-6);
      if (there) out.push({ kind: "coincident", parts: [d.corner, there.ref] });
    }
    if (!hint.hints.length) return out;
    if (line) { // the line the point is an end of: its constraints, with the point on a line or circle as its own
      const isStart = line.a === d.corner ? 1 : 0; // (the hints' "start" is the other end of the line)
      const ends: Hint[][] = [[], []];
      ends[line.a === d.corner ? 0 : 1] = hint.hints.filter(isPlace);
      return hintRelations(after, line.ref, ends, hint.hints.filter((x) => !isPlace(x)).map((x) => (x.end !== undefined ? { ...x, end: isStart as 0 | 1 } : x)));
    }
    for (const x of hint.hints) { if (x.ref && isPlace(x)) out.push({ kind: x.kind, parts: [d.corner, x.ref] }); if (x.ref && x.kind === "tangent" && own.length === 1) out.push({ kind: "tangent", parts: [own[0]!.ref, x.ref] }); }
    return out;
  }, d.corner);
  return moved;
}

/** Corners held where the pointer has taken them while the rest is solved (else the solver splits the difference); what the solver then settles on is the one step made. A locked corner or a locked number in the way refuses it, and says so. */
/** `guided`: the one corner the pointer holds (a dragged corner): put exactly on a level or upright guide to another corner, it is kept there with the same step when that guide's switch is on (`in_2706`, `guidesMade`). */
function settledWith(s: AppState, base: Session, pins: { ref: Ref; to: Vec3 }[], extra: (after: Scene) => { kind: Hint["kind"] | "coincident"; parts: Ref[] }[] = () => [], guided?: Ref): AppState {
  const sc = sceneOf(base);
  // a point that is fixed in place is not dragged (`in_290`)
  if (pins.some((p) => sc.relations.some((r) => r.kind === "fixed" && r.locked !== false && r.parts.includes(p.ref)))) return { ...s, session: { ...base, message: "this point is fixed in place: remove the lock to move it" } };
  const hold: Command[] = pins.map((p, k) => ({ type: "addRelation", relation: { id: `drag_pin_${k}`, kind: "fixed", parts: [p.ref] } }));
  const moveTo = pins.map((p): Command => ({ type: "movePart", ref: p.ref, to: p.to }));
  let held = run(base, { type: "batch", commands: [...hold, ...moveTo] });
  // a point the constraints do not let go exactly where the pointer is, but that has room to move (a circle's centre between two tangent lines with its size free: only a curve of centres is allowed) slides to the nearest place they allow;
  // one they hold in place (nothing moved) is refused as before, and says why
  if (held.message && pins.length === 1) {
    const soft = run(base, { type: "batch", commands: [{ type: "addRelation", relation: { id: "drag_soft_0", kind: "fixed", parts: [pins[0]!.ref] } }, ...moveTo] });
    const [was, now] = [sc.parts[pins[0]!.ref], sceneOf(soft).parts[pins[0]!.ref]];
    if (!soft.message && was?.kind === "corner" && now?.kind === "corner" && Math.hypot(...sub(now.at, was.at)) > 1e-3) held = soft;
  }
  // (to go on after its constraints are deleted, the points are simply put where they were taken: the pins were only for settling the rest, `in_366`)
  if (held.message) return { ...s, session: held.conflict?.retry ? { ...held, conflict: { ...held.conflict, retry: { type: "batch", commands: pins.map((p): Command => ({ type: "movePart", ref: p.ref, to: p.to })) } } } : held };
  const after = sceneOf(held).parts;
  const moves: Command[] = [];
  for (const [ref, p] of Object.entries(sc.parts)) {
    const q = after[ref as Ref];
    if (p.kind === "corner" && q?.kind === "corner" && p.movable && (Math.abs(p.at[0] - q.at[0]) + Math.abs(p.at[1] - q.at[1]) + Math.abs(p.at[2] - q.at[2])) > 1e-9) moves.push({ type: "movePart", ref: ref as Ref, to: q.at });
  }
  // the constraints the dragged point took, made with the same step as the move (one drag, one undo)
  const moveAll: Command = { type: "batch", commands: moves };
  const settled = apply(sc, moveAll);
  const kept: Command[] = [];
  // (a kind the person has switched on in Settings is made with the move; the rest are offered, `dec_auto_constraint_toggles`, `in_2693`, `in_2694`: all off unless set, as the one switch of `in_1329` was)
  const took = settled.ok ? extra(settled.value) : [], itself = (r: { kind: string; parts: Ref[] }): boolean => madeItself(settings.sketch.autoConstraints, r);
  if (settled.ok) { let cur = settled.value; for (const r of took.filter(itself)) { const c: Command = { type: "addRelation", relation: { id: nextId(cur, "r"), kind: r.kind, parts: r.parts } }; const n = apply(cur, c); if (!n.ok) break; kept.push(c); cur = n.value; } }
  // what the snaps of the drag are paired with, as it stands now (`in_1926`): offered when the drag ends, but for those the setting has just made
  const snapped = took.filter((r) => !itself(r)).map((r) => ({ kind: r.kind, parts: r.parts }));
  const plain = run(base, { type: "batch", commands: [...moves, ...kept] });
  // the guides' constraints (Same height, Same position across), for a guide whose switch is on: made in this same batch, so the drag is still one step and one undo; with every move the step is made again from
  // where the drag began, so a point taken off the guide again leaves nothing behind. One the sketch refuses is left out and stays the offer it was when the drag ends (`controller.ts`); never forced.
  // (any other corner counts but the other end of a line of the corner's own, as for the offer: `guideSnaps`)
  // Only where the pointer itself has the corner (one the other constraints hold elsewhere was not put on a guide), and only to corners that are shown, as the dashed guide is (`shownCorners`).
  const there = guided ? sceneOf(plain).parts[guided] : undefined, onPointer = there?.kind === "corner" && Math.hypot(...sub(there.at, pins[0]!.to)) < 1e-6;
  const guides = guided && onPointer && guidesOn() && !plain.message && plain.history.commands.length > base.history.commands.length ? guidesMade(plain, [guided], shownCorners(plain)) : null;
  const both = guides?.commands.length ? run(base, { type: "batch", commands: [...moves, ...kept, ...guides.commands] }) : null;
  const withGuides = !!both && !both.message && both.history.commands.length === plain.history.commands.length;
  // (what was made is marked by the pointer while the drag goes on, as the other kinds set to make themselves are: `frame.ts`, `hint`)
  const dragHint = withGuides ? { ...(s.dragHint ?? { hints: [], at: pins[0]!.to }), made: guides!.kinds } : s.dragHint;
  return { ...s, dragHint, snapped, session: withGuides ? both! : plain };
}

/** A whole straight line or arc dragged across its plane (`in_290`, `in_292`): its ends (and an arc's centre) go by the same amount, with the rest solved. */
function moveLine(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState {
  const d = s.drag as { line: Ref; base: Session; from: Vec3 };
  const sc = sceneOf(d.base);
  const line = sc.parts[d.line];
  const pl = line?.kind === "line" && line.plane ? sc.parts[line.plane] : undefined;
  if (line?.kind !== "line" || pl?.kind !== "plane") return s;
  const [a, b] = [sc.parts[line.a], sc.parts[line.b]];
  const now = pointOnPlane(projector(s.cam, env.w, env.h).view(i.x, i.y), pl);
  if (a?.kind !== "corner" || b?.kind !== "corner" || !now) return s;
  let by: Vec3 = [now[0] - d.from[0], now[1] - d.from[1], now[2] - d.from[2]];
  // a line that is dragged near something offers what a vertex or a line near it would (`in_294`): an end of it close to another line or a circle lands on it; a vertex of the drawing close to it is put on it
  const pr = projector(s.cam, env.w, env.h);
  const toPx = (q: Vec3) => pr.project(q);
  const lined = Object.values(sc.parts).filter((q) => q.kind === "line" || q.kind === "circle").map((q) => q.ref);
  const mine = new Set<Ref>([line.ref, line.a, line.b, ...(line.center ? [line.center] : [])]);
  let taken: { corner: Ref; target: Ref; kind: "onLine" | "onCircle" } | null = null;
  let touch: Ref | null = null; // (the circle the dragged line is taken to touch, `in_1924`)
  let best = Infinity;
  for (const [ref, end] of [[line.a, a], [line.b, b]] as const) {
    const p: Vec3 = [end.at[0] + by[0], end.at[1] + by[1], end.at[2] + by[2]];
    const q = toPx(p);
    const h = pointHint(sc, pl, pr.view(q[0], q[1]), p, (r) => mine.has(r) || (lined.includes(r) && sc.parts[r]?.kind === "line" && ((sc.parts[r] as { a: Ref; b: Ref }).a === ref || (sc.parts[r] as { a: Ref; b: Ref }).b === ref)));
    const hint = h.hints[0];
    if (hint?.ref && (hint.kind === "onLine" || hint.kind === "onCircle")) {
      const gap = Math.hypot(h.at[0] - p[0], h.at[1] - p[1], h.at[2] - p[2]);
      if (gap < best) { best = gap; by = [by[0] + h.at[0] - p[0], by[1] + h.at[1] - p[1], by[2] + h.at[2] - p[2]]; taken = { corner: ref, target: hint.ref, kind: hint.kind }; }
    }
  }
  if (!taken) {
    // a vertex of the drawing near the line: the line is taken across to it
    const A: Vec3 = [a.at[0] + by[0], a.at[1] + by[1], a.at[2] + by[2]], B: Vec3 = [b.at[0] + by[0], b.at[1] + by[1], b.at[2] + by[2]];
    const ab: Vec3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1;
    for (const c of Object.values(sc.parts)) {
      if (c.kind !== "corner" || c.origin !== "drawn" || c.derived || c.plane !== line.plane || mine.has(c.ref) || sc.relations.some((r) => r.kind === "onLine" && r.parts.includes(c.ref) && r.parts.includes(line.ref))) continue;
      const t = ((c.at[0] - A[0]) * ab[0] + (c.at[1] - A[1]) * ab[1] + (c.at[2] - A[2]) * ab[2]) / len2;
      if (t < 0.02 || t > 0.98) continue;
      const foot: Vec3 = [A[0] + ab[0] * t, A[1] + ab[1] * t, A[2] + ab[2] * t];
      const [pc, pf] = [toPx(c.at), toPx(foot)];
      const px = Math.hypot(pc[0] - pf[0], pc[1] - pf[1]);
      if (px <= settings.sketch.snapPx && px < best) { best = px; by = [by[0] + c.at[0] - foot[0], by[1] + c.at[1] - foot[1], by[2] + c.at[2] - foot[2]]; taken = { corner: c.ref, target: line.ref, kind: "onLine" }; }
    }
  }
  if (!taken && !line.center) {
    // a straight line dragged close to touching a circle you drew is taken across to touch it (`in_1924`): it goes sideways by the little that is missing, when the touching place is on its own length
    const A: Vec3 = [a.at[0] + by[0], a.at[1] + by[1], a.at[2] + by[2]];
    const ab: Vec3 = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]];
    const len = Math.hypot(ab[0], ab[1], ab[2]) || 1;
    const get = (r: Ref) => sc.parts[r];
    for (const c of Object.values(sc.parts)) {
      if (c.kind !== "circle" || c.origin !== "drawn" || c.plane !== line.plane || sc.relations.some((r) => r.kind === "tangent" && r.parts.includes(c.ref) && r.parts.includes(line.ref))) continue;
      const R = circleOf(get, c.ref);
      if (!R) continue;
      const t = ((R.center[0] - A[0]) * ab[0] + (R.center[1] - A[1]) * ab[1] + (R.center[2] - A[2]) * ab[2]) / (len * len);
      if (t < 0 || t > 1) continue;
      const foot: Vec3 = [A[0] + ab[0] * t, A[1] + ab[1] * t, A[2] + ab[2] * t];
      const out: Vec3 = [foot[0] - R.center[0], foot[1] - R.center[1], foot[2] - R.center[2]];
      const dist = Math.hypot(out[0], out[1], out[2]);
      if (dist < 1e-9) continue; // (through the centre: no side to go to)
      const k = R.radius / dist - 1; // (the foot goes out or in along the line from the centre, to the rim)
      const to: Vec3 = [foot[0] + out[0] * k, foot[1] + out[1] * k, foot[2] + out[2] * k];
      const [pf, pt] = [toPx(foot), toPx(to)];
      const px = Math.hypot(pf[0] - pt[0], pf[1] - pt[1]);
      if (px <= settings.sketch.snapPx && px < best) { best = px; touch = c.ref; by = [by[0] + to[0] - foot[0], by[1] + to[1] - foot[1], by[2] + to[2] - foot[2]]; }
    }
  }
  const go = (q: Vec3): Vec3 => [q[0] + by[0], q[1] + by[1], q[2] + by[2]];
  const centre = line.center ? sc.parts[line.center] : undefined; // (an arc goes with its centre: the whole curve, at its size, `in_292`)
  const kept = taken;
  const touched = touch;
  return settledWith({ ...s, dragHint: kept ? { hints: [{ kind: kept.kind, ref: kept.target }], at: go(a.at) } : touched ? { hints: [{ kind: "tangent", ref: touched }], at: [(go(a.at)[0] + go(b.at)[0]) / 2, (go(a.at)[1] + go(b.at)[1]) / 2, (go(a.at)[2] + go(b.at)[2]) / 2] } : null }, d.base, [{ ref: line.a, to: go(a.at) }, { ref: line.b, to: go(b.at) }, ...(centre?.kind === "corner" && line.center ? [{ ref: line.center, to: go(centre.at) }] : [])], () => (kept ? [{ kind: kept.kind, parts: [kept.corner, kept.target] }] : touched ? [{ kind: "tangent", parts: [line.ref, touched] }] : []));
}

/** The edge of a circle dragged: its radius becomes the pointer's distance from the centre, unless its diameter is locked (`in_290`). */
function moveRim(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState {
  const d = s.drag as { rim: Ref; base: Session };
  const sc = sceneOf(d.base);
  const circle = sc.parts[d.rim];
  const pl = circle?.kind === "circle" && circle.plane ? sc.parts[circle.plane] : undefined;
  const centre = circle?.kind === "circle" ? sc.parts[circle.center] : undefined;
  if (circle?.kind !== "circle" || pl?.kind !== "plane" || centre?.kind !== "corner") return s;
  if (sc.relations.some((r) => r.kind === "diameter" && r.parts.includes(d.rim) && r.locked !== false)) return { ...s, session: { ...d.base, message: "the diameter of this circle is locked: unlock it to change the size" } };
  const now = pointOnPlane(projector(s.cam, env.w, env.h).view(i.x, i.y), pl);
  if (!now) return s;
  let radius = Math.max(0.1, Math.hypot(now[0] - centre.at[0], now[1] - centre.at[1], now[2] - centre.at[2]));
  // a circle taken to the size at which it touches another circle (outside it or inside it) lands there and says so (`in_294`)
  const tol = nearTolMm(s.cam);
  let touch: Ref | null = null;
  let best = tol;
  for (const o of Object.values(sc.parts)) {
    if (o.kind !== "circle" || o.ref === d.rim || o.origin !== "drawn" || o.plane !== circle.plane) continue;
    const oc = sc.parts[o.center];
    if (oc?.kind !== "corner") continue;
    const gap = Math.hypot(oc.at[0] - centre.at[0], oc.at[1] - centre.at[1], oc.at[2] - centre.at[2]);
    for (const want of [gap - o.radius, o.radius - gap, o.radius + gap]) if (want > 0.1 && Math.abs(want - radius) < best) { best = Math.abs(want - radius); touch = o.ref; radius = want; }
  }
  // (and taken to where its edge goes through a corner, or just touches a straight line, it lands there too and lights what it met, `in_1898`: as the rebuild's helpers do for a circle's size; nothing is constrained)
  let met: Hint | null = null;
  if (!touch) {
    const far = (p: Vec3) => Math.hypot(p[0] - centre.at[0], p[1] - centre.at[1], p[2] - centre.at[2]);
    for (const o of Object.values(sc.parts)) {
      if (o.plane !== circle.plane || o.origin !== "drawn") continue;
      if (o.kind === "corner" && o.ref !== circle.center) { const want = far(o.at); if (want > 0.1 && Math.abs(want - radius) < best) { best = Math.abs(want - radius); radius = want; met = { kind: "onCircle", ref: o.ref }; } }
      if (o.kind === "line" && !o.center && !o.derived) {
        const [a, b] = [sc.parts[o.a], sc.parts[o.b]];
        if (a?.kind !== "corner" || b?.kind !== "corner") continue;
        const ab: Vec3 = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]];
        const L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
        if (L2 < 1e-12) continue;
        const k = ((centre.at[0] - a.at[0]) * ab[0] + (centre.at[1] - a.at[1]) * ab[1] + (centre.at[2] - a.at[2]) * ab[2]) / L2;
        const want = far([a.at[0] + ab[0] * k, a.at[1] + ab[1] * k, a.at[2] + ab[2] * k]);
        if (k >= 0 && k <= 1 && want > 0.1 && Math.abs(want - radius) < best) { best = Math.abs(want - radius); radius = want; met = { kind: "tangent", ref: o.ref }; }
      }
    }
  }
  const t = touch;
  // what the size was taken to is paired with its constraint, as every snap is (`snapmap.ts`): touching another circle or a straight line, Tangent; the edge through a corner, Coincident with circle. A kind switched on
  // in Settings is made with the size, in the one step; a kind that is off is offered when the drag ends (`dec_auto_constraint_toggles`, `in_2693`, `in_2694`). One already there is neither made nor offered again.
  const hit: Hint | null = t ? { kind: "tangent", ref: t } : met;
  const pair = hit?.ref ? { kind: hit.kind, parts: hit.kind === "onCircle" ? [hit.ref, d.rim] : [d.rim, hit.ref] } : null;
  const took = pair && !sc.relations.some((r) => r.kind === pair.kind && pair.parts.every((x) => r.parts.includes(x))) ? pair : null;
  const sized: Command = { type: "setRadius", ref: d.rim, radius };
  const plain = (): Session => run(d.base, { type: "batch", commands: [sized] });
  const on = !!took && madeItself(settings.sketch.autoConstraints, took);
  let moved = plain(), refused = false;
  if (took && on) {
    const tied = run(d.base, { type: "batch", commands: [sized, { type: "addRelation", relation: { id: nextId(sc, "r"), kind: took.kind, parts: took.parts } }] });
    if (tied.message) refused = true; else moved = tied; // (one the sketch refuses is not made: the size alone is set, and it stays an offer)
  }
  // (what it met is lit as before, `in_1898`; the mark by the pointer, which `frame.ts` shows for a kind that is switched on, then stands only where the constraint was really made: a refused one is the offer alone)
  return { ...s, dragHint: hit && !refused ? { hints: [hit], at: now } : null, snapped: took && (!on || refused) && !moved.message ? [took] : [], session: moved };
}

/**
 * Where the orb (the mover's, the revolve's) goes while it is dragged (`in_652`): held to the axes chosen with Shift on its position arrows, sticking to a place the pointer is near (a corner, the middle of an edge, a
 * circle's centre, the middle of a face or of a body), else lined up with the places along each axis it may move along (`orbsnap.ts`). `from` is where the drag began.
 */
function orbPlace(s: AppState, free: Vec3, from: Vec3, x: number, y: number, env: Env): { at: Vec3; note: string | null } {
  const pr = projector(s.cam, env.w, env.h);
  const frame = s.op?.frame ?? ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const);
  const worldAligned = frame.every((a, k) => Math.abs(a[k]!) > 1 - 1e-9);
  const mmPerPx = (2 * s.cam.distance * Math.tan((settings.view.fovDeg * Math.PI) / 360)) / env.h;
  return snapOrb(orbSpotsOf(sceneOf(s.session)), free, [x, y], (p) => pr.project(p), { pointPx: settings.sketch.snapPx, alignMm: settings.sketch.alignPx * mmPerPx, held: s.lockAxes.map((k) => frame[k]!), from, worldAligned });
}

/** The pointer went up after a drag: a handle drag that made a value is done as one step and the operation stays open; moving the rotator's centre is not a step. */
export function doDragEnd(s0: AppState, env?: Env): AppState {
  const s = cutting(s0) ? cutterDrop(s0) : s0;
  if (s.box) return env ? finishBox(s, env) : { ...s, box: null };
  const d = s.drag;
  const cleared: AppState = { ...s, drag: null, dragHint: null, orthoDebt: 0, gizmoHover: null, ...(d && "handle" in d && d.paneLock ? { lockAxes: d.paneLock } : {}) };
  if (d && "handle" in d && d.pane && s.op) { // a body moved by a pane: one move step by what it was taken, as a body dragged free is (`in_291`); the mover that was open stays open
    const free = s.op.free;
    const kept = d.pane.keep ?? null;
    if (!free || (!free[0] && !free[1] && !free[2])) return { ...cleared, op: kept };
    const made = runOp(s.session, s.op);
    return made ? { ...cleared, session: made.session, op: kept, spread: null, hoverPoint: null } : { ...cleared, op: kept };
  }
  if (d && "handle" in d && (d.piv || d.frameTurn || d.mir)) return cleared; // (the sphere's arrows and rings only place and orient the mover: nothing is made, `in_416`, `in_417`)
  // (no ring stays lit as hovered after the finger is up, or two look chosen, `in_383`)
  if (d && "handle" in d && d.joint) { // a joint dragged: one drive step, as a typed amount makes (`in_323`)
    const c = d.joint.amount !== 0 ? driveCommand(sceneOf(s.session), d.joint.mate, d.joint.kind, d.joint.amount) : null;
    return c ? { ...cleared, session: run(s.session, c) } : cleared;
  }
  if (d && "body" in d && s.op) {
    // a body dragged free: it is moved by what it was taken, as one step (`in_291`)
    const free = s.op.free;
    if (!free || (!free[0] && !free[1] && !free[2])) return { ...cleared, op: d.keep ?? null };
    const made = runOp(s.session, s.op);
    const kept = d.keep ?? null; // (a mover that was open stays open, with its axes)
    return made ? { ...cleared, session: made.session, op: kept, spread: null, hoverPoint: null } : { ...cleared, op: kept };
  }
  if (!d || !("handle" in d) || !s.op) return cleared; // (a handle of a repeat being set up only set its numbers)
  if (d.handle.kind === "orb") return s.op.auto ? { ...cleared, op: null } : { ...cleared, ...(s.moverSphere && env ? { orbMovedAt: env.now } : {}) }; // (the whole orb moved in the orient mode: its numbers show a while, `in_439`)
  if (isHeld(s.op)) return { ...cleared, spread: null, hoverPoint: null }; // (a heavy operation: the value is set and its picture stays; the step is made when the tool is applied, `dec_work_limits_hold`)
  if (isLive(s.op)) {
    // one step for the whole operation: what was made before is taken out and made again with the total value (so the number does not start over between drags)
    const sess = s.op.made || takesOld(s.op) ? takeBackLast(s.session, takesOld(s.op)) : s.session; // (a move, turn or scale opened again takes its old step out the first time)
    const made = runOp(sess, s.op);
    const old = takesOld(s.op); // (refused: the old step is put back, it was not taken out for nothing)
    if (!made) return { ...cleared, session: old ? s.session : sess, op: { ...s.op, made: false } };
    if (made.gone) return { ...cleared, session: { ...made.session, hover: undefined, click: { ...made.session.click, selection: [] }, message: WHOLE_BODY_CUT }, op: null, spread: null, hoverPoint: null };
    const next = made.session;
    if (next.message && next.history === sess.history) return { ...cleared, session: old ? { ...s.session, message: next.message } : next, op: { ...s.op, made: false } };
    const keepFace = s.op.kind === "pushpull" || s.op.kind === "extrude"; // (a face being pulled stays selected, teal, while its arrow is up: the next drag works the same face, `in_2765`; the other live operations drop the selection as before)
    return { ...cleared, session: { ...next, hover: undefined, ...(keepFace ? {} : { click: { ...next.click, selection: [] } }) }, op: { ...s.op, made: true }, spread: null, hoverPoint: null };
  }
  const once = runOp(s.session, s.op);
  if (!once) return s.op.auto ? { ...cleared, op: null } : cleared;
  const next = once.session;
  if (next.message && next.history === s.session.history) return { ...cleared, session: next, op: s.op.auto ? null : { ...s.op, value: null, typed: "", rot: ["", "", ""], free: undefined } }; // (refused: the arrow or ring goes back to where it was, the degrees do not stay, `in_436`)
  return { ...cleared, session: next, op: s.op.auto ? null : { ...sizesAfterStep(sceneOf(next), { ...s.op, value: null, typed: "" }), stepped: true }, spread: null, hoverPoint: null }; // (a scale that stays open: the body's lengths are measured again, so a size typed next is the size it gets, `in_2705` point 8)
}

/** The distance along a face that its arrow starts a drag from (`in_2134`): the typed one, else the pulled value; the second is the first until it is set. */
function distanceBase(op: Op, second: boolean): number {
  const first = op.typed !== "" ? Math.abs(typedLength(op.typed) ?? 0) : Math.abs(valueOf(op) ?? 0);
  return second && (op.endTyped ?? "") !== "" ? Math.abs(typedLength(op.endTyped!) ?? 0) : first;
}
/** The size at the cut or the end an arrow stands at, as the round has it now: what a drag of the arrow starts from (`in_2130`). */
function stationBase(op: Op, id: string): number {
  const sz = stationSizes(op, Math.abs(valueOf(op) ?? 0));
  return id === "edge:end" ? sz.at(-1)!.size : sz[Number(id.slice(9)) + 1]!.size;
}
