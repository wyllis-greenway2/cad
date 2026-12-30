// The camera intents: orbit, pan, zoom, look at a plane (X Y Z N), home, the animation, and which plane's grid to show.
import { refusedNow } from "../operations.ts";
import { turnToPlane, sectionNow } from "./section.ts";
import type { Intent } from "../../shared/input.ts";
import type { Vec3 } from "../../math/vec.ts";
import { sub, add, scale, dot } from "../../math/vec.ts";
import { settings } from "../../shared/settings.ts";
import { fineGain } from "../../shared/fine.ts";
import { worldRef } from "../../shared/ref.ts";
import type { Plane } from "../../operation/part.ts";
import type { Scene } from "../../operation/scene.ts";
import type { Ref } from "../../shared/ref.ts";
import { normalOfPlane } from "../../operation/part.ts";
import { lookup } from "../../operation/scene.ts";
import { outlineOf } from "../../operation/part.ts";
import { scene as sceneOf, selection as selectionOf } from "../session.ts";
import type { Session } from "../session.ts";
import { initialClick } from "../selection.ts";
import { candidatesAt } from "../picking.ts";
import { homeCamera, position, basis, orbit, pan, zoomAt, frame, blend, easeInOut, projector, sideOf, lookStraight, nearestStraight, standardView } from "../camera.ts";
import { pivotOf, planeOf } from "../objects.ts";
import type { AppState, Env } from "./state.ts";
import { resetTarget, fitBounds } from "../lastseen.ts";
import { pickOpts, stop, surfacePoint, planeView, animateTo, withSession } from "./state.ts";

const WORLD_PLANE = { X: "YZ", Y: "XZ", Z: "XY" } as const; // X looks along the X axis: at the plane across it

const withoutMix = (c: AppState["cam"]): AppState["cam"] => { const { mix: _unused, ...rest } = c; return rest; };

export function doOrbit(s: AppState, i0: Extract<Intent, { type: "orbit" }>): AppState {
  const g = fineGain(Math.hypot(i0.dx, i0.dy)); // (the finest movements turn the view a little less, `in_420`)
  const i = { ...i0, dx: i0.dx * g, dy: i0.dy * g };
  // the view turns about the body in view when there are several, kept for the whole drag (`in_291`)
  const held = s.drag && "camera" in s.drag ? s.drag.pivot : undefined;
  const pivot = held ?? pivotOf(s.session, { from: position(s.cam), dir: basis(s.cam).forward });
  s = { ...s, drag: s.drag && "camera" in s.drag ? { camera: true, ...(pivot ? { pivot } : {}) } : s.drag };
  if (s.cam.straight && !s.anim) {
    // a straight view holds on: the drag is kept back until it is a little way (the perspective is not let in by accident), and then the view turns on from there
    const debt = s.orthoDebt + Math.hypot(i.dx, i.dy);
    if (debt < settings.view.leaveStraightPx) return { ...s, orthoDebt: debt, menu: null };
    const k = Math.min(1, (debt - settings.view.leaveStraightPx) / Math.max(1e-9, Math.hypot(i.dx, i.dy))); // (only what is past the hold turns the view)
    const cam = orbit(s.cam, -i.dx * k * settings.view.orbitRadPerPx, i.dy * k * settings.view.orbitRadPerPx, pivot);
    return { ...stop(s), cam: { ...cam, mix: 0.03 }, orthoDebt: 0, mixT0: -1, mixBase: 0.03, menu: null };
  }
  return { ...stop(s), cam: orbit(s.cam, -i.dx * settings.view.orbitRadPerPx, i.dy * settings.view.orbitRadPerPx, pivot), orthoDebt: 0, menu: null };
}

/** W A S D (`in_300`): the view moves along where it looks and across it; the faster the further out it is, so a small part and a big one both go at a pace that can be steered. */
export function doWalk(s: AppState, i: Extract<Intent, { type: "walk" }>): AppState {
  const { forward, right } = basis(s.cam);
  const by = s.cam.distance * settings.input.flySpeed * i.dt;
  const at = (k: 0 | 1 | 2): number => s.cam.target[k] + (forward[k] * i.forward + right[k] * i.right) * by;
  const target: Vec3 = [at(0), at(1), at(2)];
  return { ...stop(s), cam: { ...s.cam, target, straight: false }, menu: null };
}
/** The view turns about where the eye is, as in a game: the pointer to the right turns it right, up turns it up. */
export function doSwivel(s: AppState, i: Extract<Intent, { type: "swivel" }>): AppState {
  const k = settings.view.orbitRadPerPx;
  return { ...stop(s), cam: orbit(s.cam, -i.dx * k, i.dy * k, position(s.cam)), menu: null, orthoDebt: 0 };
}
/** An operation, a tool, a menu or a box that has the arrow keys for itself (they step its numbers or its rows): the view is not turned by them then, outside game mode (`in_2672`). */
export const arrowsTurnView = (s: AppState): boolean => !s.op && !s.tool && !s.repeat && !s.cut && !s.picking && !s.awaiting && !s.fieldFocus && !s.menu && !s.motion && !s.preview && !s.similar;
/**
 * The arrow keys held (`dec_game_mode_hold_space`, `in_2697`, `in_2698`): in game mode the eye turns in place to look that way, as the mouse turns it there (the right arrow looks right, the up arrow up); outside it
 * the view goes round what it looks at, the way one press of an arrow turned it (`in_2672`), when nothing is being made or typed.
 */
export function doTurn(s: AppState, i: Extract<Intent, { type: "turn" }>): AppState {
  if (i.eye) return { ...stop(s), cam: orbit(s.cam, -i.right, -i.up, position(s.cam)), menu: null, orthoDebt: 0 };
  if (!arrowsTurnView(s)) return s;
  // about the same point as a drag of the view (`in_2703`): the body in view when there are several, chosen when the turn begins and kept while the arrow is held, as the drag keeps it (`in_291`)
  const pivot = (i.start ? undefined : s.turnPivot) ?? pivotOf(s.session, { from: position(s.cam), dir: basis(s.cam).forward });
  const { turnPivot: _was, ...rest } = s;
  return { ...rest, ...(pivot ? { turnPivot: pivot } : {}), cam: orbit(s.cam, i.right, i.up, pivot), orthoDebt: 0 };
}
export const doPan = (s: AppState, i: Extract<Intent, { type: "pan" }>, env: Env): AppState => ({ ...stop(s), cam: pan(s.cam, i.dx, i.dy, env.h), menu: null });

export function doZoom(s: AppState, i: Extract<Intent, { type: "zoom" }>, env: Env): AppState {
  // A scroll while the perspective is still coming in after a straight view (`in_4001`): the eye then stands many times the distance back, which the zoom below does not
  // reckon with, and the view was thrown tens of metres off the model. The perspective is brought all the way in first; what is at the target keeps its size.
  if (!s.cam.straight && s.cam.mix !== undefined) s = { ...s, mixT0: null, cam: withoutMix(s.cam) };
  let anchor: Vec3 | undefined;
  let from = s.cam; // (the camera the zoom is worked out from: the same eye, with its target put at the depth of the model when the pointer is over empty space, `in_415`)
  if (settings.input.zoomToCursor) {
    // zoom toward (and away from) the surface under the cursor, so that the same number of clicks back returns the view to where it was (`in_200`); with none under it, about the view centre
    const pv = projector(s.cam, env.w, env.h).view(i.x, i.y);
    const sc = sceneOf(s.session);
    const c = candidatesAt(sc, pv, pickOpts(s)).find((x) => x.rank === 2 && sc.parts[x.ref]?.origin !== "world"); // (the floor is under every pointer: zooming toward it walked the view across the floor with every wheel click, `in_200`)
    const p = c ? surfacePoint(pv, c.score) : null;
    if (p) anchor = p;
    else { // (nothing under the pointer: the point of the pointer's line at the depth of the model, so the view still zooms at the cursor and not at its centre, `in_2761`)
      const eye = position(s.cam), fw = basis(s.cam).forward, mid = pivotOf(s.session, { from: eye, dir: fw }) ?? [0, 0, 0], ahead = dot(sub(mid as Vec3, eye), fw), depth = ahead > 1e-6 ? ahead : s.cam.distance, ray = projector(s.cam, env.w, env.h).ray(i.x, i.y), along = dot(ray.d, fw);
      if (along > 1e-6) {
        anchor = add(ray.o, scale(ray.d, (depth - dot(sub(ray.o, eye), fw)) / along));
        // the target is put at the depth of the model, the eye staying where it is, so the pan and the clipping fit what is there: with the target left in empty space, a wheel notch over it left the view as shallow as it may be (0.3 mm) while the eye went on toward a model 100 mm away, and the world could be cut off (`in_415`, `dolly` 1)
        if (!s.cam.straight) { const d = Math.min(settings.view.maxDistance, Math.max(settings.view.minDistance, depth)); from = { ...s.cam, distance: d, target: add(eye, scale(fw, d)) }; }
      }
    } // (any surface under the pointer, however far from the target: with the target left in empty space the view could not zoom up to the model, which was far past it, `in_368`)
  }
  const content: Vec3 = pivotOf(s.session, { from: position(s.cam), dir: basis(s.cam).forward }) ?? [0, 0, 0]; // (the point the orbit turns about, else the origin)
  const cam = zoomAt(from, i.factor, anchor, content);
  return { ...stop(s), cam };
}

/** X, Y, Z select that axis's plane and look along it; N looks at the plane of the selection; while a move or rotate is being set up they choose its axis. */
/** Look at a world plane (X, Y, Z) or normal to what is selected (N). Looking along an axis leaves sketch mode; going normal to a plane or a sketch takes it (`in_1376`, `in_1375`). */
export function doLook(s: AppState, i: Extract<Intent, { type: "look" }>, env: Env): AppState {
  if (i.plane === "N" && !(s.op && (s.op.kind === "move" || s.op.kind === "rotate"))) {
    const pl = selectionOf(s.session).map((q) => planeOf(lookup(sceneOf(s.session)), q)).find((p) => p) ?? (s.sketchOn ? (lookup(sceneOf(s.session))(s.sketchOn.ref) as Plane | undefined) : undefined); // (nothing selected while sketching: the sketch plane, as the Normal to action does, `in_2183`)
    return pl ? turnToPlane(s, pl, true, env.now) : doLook0(s, i, env);
  }
  const r = doLook0(s, i, env);
  if (s.op && (s.op.kind === "move" || s.op.kind === "rotate") && i.plane !== "N") return r; // (those buttons pick the axis of the move or turn)
  return r; // (X, Y, Z only turn the view: sketch mode and its cut stay, `in_1385`, which took back `in_1376`)
}
/**
 * A standard view (front, back, left, right, top, bottom, isometric; Ctrl or Shift with 1 to 7 at first, `in_2705`): the view turns to it about what it looks at, and that is all. Nothing is selected, no world
 * plane is switched, a sketch or a cross section that is open stays as it is, and an open Move or Rotate keeps its axis (X, Y and Z choose that).
 */
export const doStandardView = (s: AppState, i: Extract<Intent, { type: "standardView" }>, env: Env): AppState => animateTo(s, standardView(s.cam, i.view), env.now);
/**
 * The view of a world plane from its pane, its button or its key (X, Y, Z): from its front, where its first axis runs to the right, when it is not yet looked at straight; pressed again, from the back, and back
 * again. "The side you are on" put the home view behind the XZ plane, X ran to the left and what was drawn to the right was at negative X (`in_2689`, `onshape-front-view-x-points-left`). A face, a double
 * click and a sketch tool begun on a plane still turn to the side the eye is on (`planeView`, `dec_interaction_spec`), and so do X, Y, Z while a sketch is open, a tool is in hand or a section cuts.
 */
const worldView = (cam: AppState["cam"], pl: Plane): AppState["cam"] => (sideOf(cam, normalOfPlane(pl)) === 0 ? lookStraight(cam, normalOfPlane(pl), pl.u, 1) : planeView(cam, pl, true));
function doLook0(s: AppState, i: Extract<Intent, { type: "look" }>, env: Env): AppState {
  const get = lookup(sceneOf(s.session));
  if (s.op && (s.op.kind === "move" || s.op.kind === "rotate") && i.plane !== "N" && !i.view) return { ...s, op: { ...s.op, axis: ({ X: 0, Y: 1, Z: 2 } as const)[i.plane] } };
  if (i.plane === "N") {
    const pl = selectionOf(s.session).map((r) => planeOf(get, r)).find((p) => p);
    return animateTo(s, pl ? planeView(s.cam, pl, true) : nearestStraight(s.cam), env.now);
  }
  const ref = worldRef(WORLD_PLANE[i.plane]);
  // (sketching or a cross section in hand: the buttons only turn the view: nothing is selected, the world plane that is on stays, `in_1385`. From the side the eye is on, not the plane's front (`worldView`): a sketch on a
  // face that looks to +Y, squared up again with Y, went to the far side of its body and was seen mirrored)
  if (s.sketchOn || s.tool || s.op || sectionNow(s)) return animateTo(s, planeView(s.cam, get(ref) as Plane, true), env.now);
  const selected: Session = { ...s.session, click: { ...initialClick(), selection: [ref] }, message: null };
  return animateTo({ ...withSession(s, selected), world: WORLD_PLANE[i.plane] }, worldView(s.cam, get(ref) as Plane), env.now); // (the plane that is on changes with it, `in_190`)
}

/**
 * The camera comes to what a row of a list is about (`in_2009`), so that what is chosen is not chosen out of view: only when some of it is off the page or it is very small on it, and from the direction
 * the view has. What is in view already is left alone: the view does not jump at every row.
 */
export function bringIntoView(s: AppState, refs: readonly Ref[], env: Env): AppState {
  if (!refs.length || s.sketchOn || s.cam.straight) return s;
  const sc = sceneOf(s.session), get = lookup(sc);
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const add = (p: readonly number[]): void => { for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, p[a]!); hi[a] = Math.max(hi[a]!, p[a]!); } };
  for (const r of refs) {
    const p = sc.parts[r] as { bbox?: { min: readonly number[]; max: readonly number[] }; mesh?: readonly number[] } | undefined;
    if (!p) continue;
    if (p.bbox) { add(p.bbox.min); add(p.bbox.max); }
    else if (p.mesh && p.mesh.length >= 3) for (let k = 0; k + 2 < p.mesh.length; k += 3) add([p.mesh[k]!, p.mesh[k + 1]!, p.mesh[k + 2]!]);
    else { const o = outlineOf(get, sc.parts[r]!); if (o.shape === "segment") { add(o.a); add(o.b); } else if (o.shape === "polyline") o.pts.forEach(add); else if (o.shape === "circle") { add(o.center.map((v) => v - o.radius)); add(o.center.map((v) => v + o.radius)); } }
  }
  if (!Number.isFinite(lo[0]) || !Number.isFinite(hi[0])) return s;
  const pr = projector(s.cam, env.w, env.h);
  let [x0, y0, x1, y1, out] = [Infinity, Infinity, -Infinity, -Infinity, false];
  for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) {
    const c = pr.project([x, y, z]);
    if (!c || c[0] < 0 || c[1] < 0 || c[0] > env.w || c[1] > env.h) { out = true; continue; }
    x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[0]); y1 = Math.max(y1, c[1]);
  }
  if (!out && Math.max(x1 - x0, y1 - y0) >= settings.view.bringMinPx) return s;
  const centre: Vec3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const radius = Math.max(1, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2);
  return animateTo(s, frame(s.cam, centre, radius * 1.6), env.now); // (with room round it: it is looked at among what is beside it, not filling the page)
}
/** Zoom out just enough for these points to be on the screen, clear of the bar at the bottom; a view that shows them all already is left alone (`view-04`, `in_3176`). The view's direction and target stay. */
export function zoomOutToShow(s: AppState, pts: readonly Vec3[], env: Env): AppState {
  if (!pts.length || s.sketchOn || s.cam.straight) return s;
  const shown = (cam: AppState["cam"]): boolean => { const pr = projector(cam, env.w, env.h); return pts.every((p) => { const [x, y] = pr.project(p); return x >= 30 && y >= 30 && x <= env.w - 30 && y <= env.h - 110; }); };
  if (shown(s.cam)) return s;
  let distance = s.cam.distance;
  while (distance < settings.view.maxDistance) { distance = Math.min(settings.view.maxDistance, distance * 1.1); if (shown({ ...s.cam, distance })) break; }
  return animateTo(s, { ...s.cam, distance }, env.now);
}
/** The Reset camera button: the view goes to the thing that was last in view (else the last there is), looked at from the home direction (`in_303`). */
export function doResetView(s: AppState, env: Env): AppState {
  const t = resetTarget(s);
  if (!t) return doHome(s, env);
  const centre: Vec3 = [(t.lo[0] + t.hi[0]) / 2, (t.lo[1] + t.hi[1]) / 2, (t.lo[2] + t.hi[2]) / 2];
  const radius = Math.max(1, Math.hypot(t.hi[0] - t.lo[0], t.hi[1] - t.lo[1], t.hi[2] - t.lo[2]) / 2);
  return animateTo({ ...s, lastSeen: t.id }, frame(homeCamera(), centre, radius), env.now);
}
/** The camera comes to the whole model, what is drawn beside its bodies too, from the direction it looks from now. */
export function doFitAll(s: AppState, env: Env): AppState {
  const b = fitBounds(sceneOf(s.session));
  return b ? animateTo(s, frame(s.cam, b.centre, b.radius), env.now) : s;
}
export const doHome = (s: AppState, env: Env): AppState => animateTo(s, { ...homeCamera(), target: pivotOf(s.session) ?? [0, 0, 0] }, env.now);

/** Advance the camera animation to time `now`. */
export function advance(s: AppState, now: number): AppState {
  if (s.flash && now - s.flash.at >= settings.flash.ms) s = { ...s, flash: null, ...(refusedNow(s.op) ? { op: null, session: { ...s.session, message: null } } : {}) }; // the flash has faded, and a refused number with it
  if (s.tool?.gear?.bad && now - s.tool.gear.bad.at >= settings.flash.ms) s = { ...s, tool: { ...s.tool, gear: { ...s.tool.gear, bad: undefined } } }; // (so has a gear's number that was put right, `in_690`)
  if (s.recent && !s.sketchOn && now - s.recent.at >= settings.sketch.recentStayMs + settings.sketch.recentFadeMs) s = { ...s, recent: null }; // (what was just drawn is no longer just drawn, `in_1917`)
  if (s.rowFlash && now - s.rowFlash.at >= settings.sketch.rowFlashMs) s = { ...s, rowFlash: null };
  if (s.through !== null && now - s.through >= settings.view.throughMs) s = { ...s, through: null };
  if (s.tookBack && now - s.tookBack.at >= settings.view.tookBackMs) s = { ...s, tookBack: null };
  if (s.canceled?.note) s = s.canceled.said === undefined ? { ...s, canceled: { ...s.canceled, said: now } } : now - s.canceled.said >= settings.sketch.hiddenStayMs ? { ...s, canceled: { ...s.canceled, note: false } } : s; // (the words go; Ctrl+Z still brings it back)
  if (s.linkNote) s = s.linkNote.said === undefined ? { ...s, linkNote: { ...s.linkNote, said: now } } : now - s.linkNote.said >= settings.sketch.hiddenStayMs ? { ...s, linkNote: null } : s;
  if (s.sketchEnded && now - s.sketchEnded.said >= settings.sketch.hiddenStayMs) s = { ...s, sketchEnded: null };
  if (s.sketchHid && s.sketchHid.said !== null && now - s.sketchHid.said >= settings.sketch.hiddenStayMs) s = { ...s, sketchHid: null }; // (the notice of a sketch put away has been read, `in_1997`)
  if (s.explodeIn) { // the bodies coming apart (not begun while the kernel is still making them, as for the pieces of a cut)
    const t0 = s.explodeIn.t0 < 0 ? now : s.explodeIn.t0, k = Math.min(1, (now - t0) / settings.view.explodeMs);
    if (!s.session.outcome.kernel?.stale) s = { ...s, explodeIn: k >= 1 ? null : { t0, k: easeInOut(k) } };
  }
  if (s.explodeOut && !s.session.outcome.kernel?.stale) { // and coming back together
    const t0 = s.explodeOut.t0 < 0 ? now : s.explodeOut.t0, k = Math.min(1, (now - t0) / settings.view.explodeMs);
    s = { ...s, explodeOut: k >= 1 ? null : { ...s.explodeOut, t0, k: easeInOut(k) } };
  }
  if (s.mixT0 !== null) {
    // the perspective coming in after a straight view was left
    const t0 = s.mixT0 < 0 ? now : s.mixT0;
    const k = Math.min(1, (now - t0) / settings.view.perspectiveMs);
    s = k >= 1 ? { ...s, mixT0: null, cam: withoutMix(s.cam) } : { ...s, mixT0: t0, cam: { ...s.cam, mix: s.mixBase + (1 - s.mixBase) * easeInOut(k) } };
  }
  if (!s.anim) return s;
  const k = Math.min(1, (now - s.anim.t0) / settings.view.transitionMs);
  if (k >= 1) return { ...s, cam: s.anim.to, anim: null };
  return { ...s, cam: blend(s.anim.from, s.anim.to, easeInOut(k)) };
}

/** The plane whose grid is shown: when looking straight at a plane, the selected plane (or a part on it) if it faces the camera, else the world plane that does. */
/** The plane of a face (or a drawn plane) that is selected, not a world plane: a sketch that is started goes onto it wherever the click lands, out in the clear space too (`in_384`). */
export function selectedSurface(sc: Scene, sel: readonly Ref[]): Ref | null {
  const get = lookup(sc);
  for (const r of sel) { const pl = planeOf(get, r); if (pl && pl.origin !== "world") return pl.ref; }
  return null;
}

export function gridPlaneOf(s: AppState): Plane | null {
  const get = lookup(sceneOf(s.session));
  // a sketch is open (a tool armed or not): its plane has the grid, from any side, so turning the view shows where the sketch is, not the world plane (`in_2165`)
  if (s.sketchOn) { const open = get(s.sketchOn.ref) as Plane | undefined; if (open && open.kind === "plane") return open; }
  // sketching on a face: its plane has the grid, as a world plane has its own, so it shows where the sketch will go, out past the face too; the world plane's grid is let go (`in_385`)
  if (s.tool && s.tool.kind !== "trim" && s.tool.kind !== "construction") {
    const own = s.tool.plane ?? selectedSurface(sceneOf(s.session), selectionOf(s.session));
    const pl = own ? (get(own) as Plane | undefined) : undefined;
    if (pl && pl.kind === "plane" && pl.origin !== "world") return pl;
  }
  const facing = (pl: Plane) => sideOf(s.cam, normalOfPlane(pl)) !== 0;
  if (s.cam.straight) {
    for (const r of selectionOf(s.session)) {
      const pl = planeOf(get, r);
      if (pl && facing(pl)) return pl;
    }
  }
  return (get(worldRef(s.world)) as Plane | undefined) ?? null; // (the world plane that is on always has its grid, `in_190`)
}
