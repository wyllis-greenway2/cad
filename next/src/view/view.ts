// The world view's state and every change of it, as pure functions: (state, what is known now, what happened) in, the next state out.
// No DOM, no clock of its own, no three.js: the controller (main.ts) feeds it intents and the time and draws what it says, so each change can
// be tried on its own.
import { TOL } from "../geometry/tolerance.ts";
import * as cam from "./camera.ts";
import { type Axis, type Cam, type Go, type LensGo } from "./camera.ts";
import { hitThings, type Scene } from "./scene.ts";
import { focusOf, frontDepth, gridLevel, lastSeen, nothingInView, paneAt, planeHit, resetTarget, scaleAmong } from "./sense.ts";
import { settings } from "../settings.ts";
import { add, clamp, dot, ease, len, scale, sub, type V3 } from "../geometry/vec.ts";

/** A drag of the view in progress: the point it turns or grabs about, how deep what is grabbed is, and how far it has gone while a straight view holds on. */
export interface Drag {
  pivot: V3;
  depth: number;
  debt: number;
}
export interface ViewState {
  c: Cam;
  go: Go | null; // a change of view playing out: the lens going to or from a straight view (and the direction turning to a plane), or the view flying to another (Reset camera)
  plane: Axis; // the world plane that is on: its grid shows, its pane is lit (the floor, at the start)
  worldHidden: boolean;
  seen: string | null; // the last thing that was in view, for Reset camera
  held: V3 | null; // the point a straight view was entered about, then left about (the drag's pivot) and entered about again: a round trip holds the one point, so it leaves the zoom as it was whatever the scene; given up when the hands zoom or slide
  drag: Drag | null;
}
/** What is known now. `gameOn`: the pointer is held at the middle of the view, so the world's pointer is there. */
export interface Env {
  model: Scene;
  w: number;
  h: number;
  now: number;
  gameOn: boolean;
  /** whether a body's own surface hides a place from the eye (the letters and the origin dot are not shown through a body); the boxes of bodies are not surfaces */
  hidden?(p: V3): boolean;
  /** the plane that is drawn on (the sketch plane, or the world plane that is on): a straight view looking at it is looking at a surface, whether or not a body is in view */
  plane?: { origin: V3; normal: V3 };
}
export interface Pointer {
  x: number;
  y: number;
}
export interface FlightInput {
  ahead: number;
  side: number;
  dx: number;
  dy: number;
}

export const initial = (model: Scene): ViewState => ({
  c: cam.home(),
  go: null,
  plane: 2,
  worldHidden: false,
  seen: null,
  held: null,
  drag: null,
});
/** A change of view is playing: flight waits for it, and so does the Reset pill. */
export const busy = (s: ViewState): boolean => s.go !== null;
/** Fully perspective and not changing: the one state flight starts from. */
export const flightReady = (s: ViewState): boolean => !busy(s) && s.c.ortho === null && s.c.lens >= 1;

const focus = (s: ViewState, e: Env): V3 => focusOf(e.model, s.c, e.w, e.h);
/** The point at the middle of the screen at the depth of the point looked at: what a change of view holds when the middle of the screen is to stay where it is. */
const focusOnAxis = (s: ViewState, e: Env): V3 => toFront(s, e, cam.onAxis(s.c, focus(s, e)));
/**
 * What a straight view is left holding (`in_1760`, `in_1762`): a point keeps its place on the screen and its size while the view turns into a perspective one, which puts the eye
 * `picture height / 0.83` before it. In a straight view the eye has no place along the way it looks (there is no depth to go through), so the depth held must come from what is looked at: the
 * nearest thing in view (its nearest corner), and the plane the view looks straight at (the sketch plane, or the world plane that is on) which is a thing looked at when nothing else is in view
 * (a sketch alone). The point is moved along its line of sight to the nearest of them: that keeps it at its size, the rest goes back, and the eye never ends past what is looked at. Held at the
 * middle of a part (the point looked at) a straight view zoomed in on a detail left the eye inside the part, and held at a depth that is only "ahead of the eye" a sketch alone left it on the wrong side
 * of the plane. A perspective view is as it was.
 */
function toFront(s: ViewState, e: Env, p: V3): V3 {
  if (s.c.ortho === null) return p;
  const f = cam.forward(s.c),
    depths: number[] = [];
  const front = frontDepth(e.model, s.c, e.w, e.h);
  if (front !== null) depths.push(front);
  if (e.plane && Math.abs(dot(f, e.plane.normal)) > Math.cos(settings.view.normalToleranceRad))
    depths.push(cam.forwardDepth(s.c, e.plane.origin));
  return depths.length ? add(p, scale(f, Math.min(...depths) - cam.forwardDepth(s.c, p))) : p;
}
/** The ray through a point of the view (the middle of it in game mode, where the pointer is held). */
export function rayAt(s: ViewState, e: Env, x: number, y: number) {
  const px = e.gameOn ? e.w / 2 : x,
    py = e.gameOn ? e.h / 2 : y;
  return cam.rayFrom(s.c, (px / e.w) * 2 - 1, -((py / e.h) * 2 - 1), e.w / e.h);
}
/** A move that would take the eye farther than the world reaches, and farther than it is, is not made. */
const reach = (from: Cam, to: Cam): Cam =>
  cam.reachOf(to) > settings.view.maxDistanceMm && cam.reachOf(to) > cam.reachOf(from) ? from : to;

// ---- going forward: the wheel and flight ----
/** The one way the camera goes forward (a negative share: back): the wheel's notches and W and S in flight both call it. The step is a share of `scaleAmong`, the scale of what the eye is among. */
function goForward(s: ViewState, e: Env, share: number, nx = 0, ny = 0): ViewState {
  // along the ray through the point of the view being zoomed toward: the cursor, or in flight the middle (where the cursor is held), so the
  // point stays where it is on the screen.
  // An orthographic view has no depth to move through: it is zoomed (its size changes) about that point.
  const c =
    s.c.ortho !== null
      ? cam.zoomOrtho(s.c, 1 - share, nx, ny, e.w / e.h)
      : cam.moveAlong(s.c, cam.rayFrom(s.c, nx, ny, e.w / e.h).d, share * scaleAmong(e.model, s.c));
  return { ...s, c: reach(s.c, c), held: null };
}
/** Flight: the same moves as the wheel and the pan, driven by time; and turning about the eye. There are no walls: the eye goes through a thing and looks round inside it (`in_1411`). */
export function fly(s: ViewState, e: Env, dt: number, g: FlightInput): ViewState {
  const n = goForward(s, e, g.ahead * dt);
  let c = reach(n.c, cam.moveAlong(n.c, cam.rightOf(n.c), g.side * dt * scaleAmong(e.model, n.c)));
  const mag = Math.hypot(g.dx, g.dy),
    k = settings.view.orbitRadPerPx * settings.input.flyLookScale * cam.fineGain(mag);
  if (mag > 0) c = cam.turnAbout(c, c.eye, -g.dx * k, -g.dy * k);
  return { ...n, c };
}

// ---- changes of view ----
/**
 * Start a change of lens about `hold`, a point of the world that keeps its place on the screen and its size while the lens opens or shuts and
 * the eye goes back or forward, so nothing jumps;
 * a point behind the eye is replaced by the one looked at. With `dir` the view also turns to that direction about the point. An orthographic
 * view is first made the perspective view that looks the same.
 */
function lensGo(
  s: ViewState,
  e: Env,
  hold: V3,
  lens: number,
  ms: number,
  dir?: { yaw: number; pitch: number },
): ViewState & { go: LensGo } {
  const h = inFront(s.c, hold) ? hold : focusOnAxis(s, e);
  const c = cam.leaveOrtho(s.c, h);
  return { ...s, c, held: null, go: { t0: e.now, ms, from: c, lens, hold: h, ...(dir ? { dir } : {}) } };
}
/**
 * The hands take the view while a change is playing (any drag, wheel or pan): a change toward a straight view, or a flight to another view, is
 * given up and the perspective comes back smoothly from where it is,
 * never staying half shut (`in_471`); a change that is already bringing it back goes on, with the direction now the hands'.
 */
function takeOver(s: ViewState, e: Env, pivot?: V3): ViewState {
  if (!s.go) return s;
  if (!("eyeTo" in s.go) && s.go.lens === 1) {
    const { dir: _unused, ...keep } = s.go;
    return { ...s, go: keep };
  }
  const ms = Math.max(
    settings.view.minChangeMs,
    (settings.view.perspectiveMs * (1 - s.c.lens)) / (1 - settings.view.morphLens),
  );
  return s.c.lens < 1 ? lensGo(s, e, pivot ?? focus(s, e), 1, ms) : { ...s, go: null };
}
/** The point a straight view was left holding, at the middle of the screen at its depth, while it is still in view and in front of the eye. */
/** A point is in front of the eye. In a straight view there is no behind: the eye only stands where the view is held (on the plane of the point it was entered about), so any point is. */
const inFront = (c: Cam, p: V3): boolean => c.ortho !== null || cam.forwardDepth(c, p) > settings.view.minSurfaceMm;
function heldOnAxis(s: ViewState, e: Env): V3 | null {
  if (!s.held) return null;
  const q = cam.project(s.c, s.held, e.w, e.h);
  return (s.c.ortho !== null || q.depth > settings.view.minSurfaceMm) &&
    q.x >= 0 &&
    q.x <= e.w &&
    q.y >= 0 &&
    q.y <= e.h
    ? cam.onAxis(s.c, s.held)
    : null;
}
/** Look straight at the plane across `axis` (again: from the other side). It becomes the plane that is on. */
export function lookAt(s: ViewState, e: Env, axis: Axis): ViewState {
  const f = heldOnAxis(s, e) ?? focusOnAxis(s, e),
    along = cam.straightAlong(s.c);
  const side: 1 | -1 = along && along.axis === axis ? (-along.sign as 1 | -1) : cam.sideOn(s.c, f, axis);
  return lensGo(
    { ...s, plane: axis },
    e,
    f,
    settings.view.morphLens,
    settings.view.transitionMs,
    cam.straightDirection(axis, side),
  );
}
/** Look straight along `dir` (the way the eye looks, as the caller has taken the eye's side): the view turns to that direction and becomes orthographic, as for a world plane. Straight up or down it has no yaw of its own, so it takes the one the Z button's view has (Y up). */
export function lookAlong(s: ViewState, e: Env, dir: V3): ViewState {
  return lensGo(s, e, focusOnAxis(s, e), settings.view.morphLens, settings.view.transitionMs, cam.directionOf(dir));
}
/** The view flies to look at `hold` (a place it ends with in the middle) along `dir`, perspective, from `away` mm away, the way a straight view is left to see a pull (`in_1566`). */
export function lookObliqueAt(s: ViewState, e: Env, hold: V3, dir: V3, away = 0): ViewState {
  const c = cam.leaveOrtho(s.c, focusOnAxis(s, e)),
    dist = Math.max(away, settings.view.minSurfaceMm * 10); // (not the depth it had: in a straight view the eye is far back)
  return {
    ...s,
    c,
    held: null,
    go: {
      t0: e.now,
      ms: settings.view.transitionMs,
      from: c,
      lens: 1,
      dir: cam.directionOf(dir),
      eyeTo: [hold[0] - dir[0] * dist, hold[1] - dir[1] * dist, hold[2] - dir[2] * dist],
    },
  };
}
/** The Reset camera button: the view flies to the thing last seen (else the last there is), framed whole; with nothing, home. */
export function reset(s: ViewState, e: Env): ViewState {
  const t = resetTarget(e.model, s.seen);
  const to = t.id === "world" ? cam.home() : cam.frameBox(t.lo, t.hi, e.w / e.h);
  const c = cam.leaveOrtho(s.c, focusOnAxis(s, e));
  return {
    ...s,
    c,
    held: null,
    go: {
      t0: e.now,
      ms: settings.view.transitionMs,
      from: c,
      lens: 1,
      dir: { yaw: to.yaw, pitch: to.pitch },
      eyeTo: to.eye,
    },
  };
}
/** Game mode is about to start: the view is made fully perspective first if it is not (flight never starts in a half-straight view). */
export function startGame(s: ViewState, e: Env): ViewState {
  return s.c.ortho !== null || s.go || s.c.lens < 1
    ? lensGo(s, e, focusOnAxis(s, e), 1, settings.view.perspectiveMs)
    : s;
}
export const toggleWorld = (s: ViewState): ViewState => ({ ...s, worldHidden: !s.worldHidden });

// ---- the hands: drags, wheel, clicks ----
/** A drag of the view begins at (x, y): the pivot is the point looked at; what is grabbed is the surface under the pointer, else the pivot. */
export function startDrag(s: ViewState, e: Env, x: number, y: number): ViewState {
  const r = rayAt(s, e, x, y),
    hit = hitThings(e.model, r.o, r.d),
    pivot = (s.c.ortho !== null ? heldOnAxis(s, e) : null) ?? focus(s, e); // (a straight view is left about the point it was entered about, while that is in view)
  const depth = Math.max(
    settings.view.minSurfaceMm,
    hit ? hit.t * dot(r.d, cam.forward(s.c)) : cam.forwardDepth(s.c, pivot),
  );
  return { ...s, drag: { pivot, depth, debt: 0 } };
}
export const endDrag = (s: ViewState): ViewState => ({ ...s, drag: null });
/** Turn the view about the pivot. A straight view holds on: the drag is kept back until it is a little way, and the view then turns on from there. */
export function orbit(s: ViewState, e: Env, dx: number, dy: number): ViewState {
  if (e.gameOn || !s.drag) return s;
  const k = settings.view.orbitRadPerPx,
    d = s.drag;
  let n = s;
  if (s.c.ortho !== null && !s.go) {
    const debt = d.debt + Math.hypot(dx, dy);
    if (debt < settings.view.leaveStraightPx) return { ...s, drag: { ...d, debt } };
    const past = Math.min(1, (debt - settings.view.leaveStraightPx) / Math.max(TOL.tight, Math.hypot(dx, dy)));
    dx *= past;
    dy *= past;
    // (the view turns about the pivot; the size that is kept is that of what is nearest, unless the view is on its round trip, which holds the point it was entered about)
    const leaving = lensGo({ ...s, drag: { ...d, debt } }, e, heldOnAxis(s, e) ? d.pivot : toFront(s, e, d.pivot), 1, settings.view.perspectiveMs);
    n = { ...leaving, held: leaving.go.hold };
  } else n = takeOver(s, e, d.pivot);
  return { ...n, c: cam.turnAbout(n.c, d.pivot, -dx * k, -dy * k) };
}
export function pan(s: ViewState, e: Env, dx: number, dy: number): ViewState {
  if (e.gameOn || !s.drag) return s;
  const n = takeOver(s, e);
  return { ...n, held: null, c: cam.pan(n.c, dx, dy, s.drag.depth, e.h) };
}
/** The wheel: the camera goes forward or back toward the cursor, by the same rule as in flight. */
export function zoom(s: ViewState, e: Env, factor: number, x: number, y: number): ViewState {
  if (e.gameOn) return s;
  const [lo, hi] = settings.input.zoomStepClamp;
  return goForward(takeOver(s, e), e, 1 - clamp(factor, lo, hi), (x / e.w) * 2 - 1, -((y / e.h) * 2 - 1));
}
/**
 * Two fingers (a touch screen, or a trackpad's scroll and pinch): the view is slid by (dx, dy) and zoomed by `factor` about (x, y), together. What is grabbed for the slide is chosen when the gesture begins (`startDrag`),
 * or, with none, is the point looked at.
 */
export function gesture(s: ViewState, e: Env, dx: number, dy: number, factor: number, x: number, y: number): ViewState {
  if (e.gameOn) return s;
  let n = takeOver(s, e);
  if (dx !== 0 || dy !== 0) n = { ...n, held: null, c: cam.pan(n.c, dx, dy, grabDepth(n, e), e.h) };
  if (factor !== 1) n = zoom(n, e, factor, x, y);
  return n;
}
/** What a slide follows: the surface or point chosen when the drag began, else the point looked at. */
const grabDepth = (s: ViewState, e: Env): number =>
  s.drag?.depth ?? Math.max(settings.view.minSurfaceMm, cam.forwardDepth(s.c, focus(s, e)));
/** The panes have faded in enough to be pointed at and clicked. */
const paneUsable = (s: ViewState): boolean => paneLevel(s.c) > settings.world.paneUsableLevel;
/** A click: on a pane (not on a face that is not in the pane's own plane, `in_1409`) it is to look straight at that plane. */
export function click(s: ViewState, e: Env, x: number, y: number): ViewState {
  if (s.worldHidden) return s;
  const r = rayAt(s, e, x, y),
    p = paneAt(e.model, r.o, r.d, gizmoScale(s));
  return p && paneUsable(s) ? lookAt(s, e, p.axis) : s;
}

// ---- time ----
/** Time passes: the change of view playing out goes on, the axes' scale eases over, and what is in view is noted. */
export function advance(s: ViewState, e: Env, dt: number): ViewState {
  let { c, go, held } = s;
  if (go) {
    const k = Math.min(1, (e.now - go.t0) / go.ms);
    c = cam.stepGo(go, ease(k), c);
    if (k >= 1) {
      if ("eyeTo" in go || go.lens === 1) c = { ...c, lens: 1 };
      else {
        c = cam.enterOrtho({ ...c, lens: go.lens }, go.hold);
        held = go.hold; // (the point the straight view was entered about: it is the one to leave it about, so going out and in again changes nothing)
      }
      go = null;
    }
  }
  return { ...s, c, go, held, seen: lastSeen(e.model, c, e.w, e.h) ?? s.seen };
}

// ---- what to show ----
/** How much of the little panes there is: all while the view is perspective, fading out as it goes straight. */
export const paneLevel = (c: Cam): number =>
  c.ortho !== null ? 0 : clamp((c.lens - settings.world.paneFadeLens) / (1 - settings.world.paneFadeLens), 0, 1);
/** How many times its true size the axes and panes are drawn: always the size they have on the screen at the home view, wherever the eye is (`in_1732`: not the world's own size while the model is empty). */
export function gizmoScale(s: ViewState): number {
  const home = cam.home();
  const sFree =
    cam.viewHeight(s.c, Math.max(cam.forwardDepth(s.c, [0, 0, 0]), settings.view.minSurfaceMm)) /
    cam.viewHeight(home, settings.view.homeDistance);
  return sFree;
}
/** What is under the pointer: the pane of a plane, a face of a thing, or the plane that is on, with the hover disc that goes on it. */
export function underPointer(s: ViewState, e: Env, pointer: Pointer | null) {
  const r = pointer || e.gameOn ? rayAt(s, e, pointer?.x ?? 0, pointer?.y ?? 0) : null;
  const hit = r ? hitThings({ things: e.model.things.filter((t) => !t.body) }, r.o, r.d) : null; // (a body's own surface is pointed at by its own orb, `draw/orbfill.ts`)
  const pane = r && !s.worldHidden && paneUsable(s) ? paneAt(e.model, r.o, r.d, gizmoScale(s)) : null;
  const flat = r && !hit && !pane ? planeHit(r.o, r.d, s.plane) : null;
  const radius = (t: number) =>
    (settings.orb.radius * cam.viewHeight(s.c, t)) / (2 * Math.tan((settings.view.fovDeg * Math.PI) / 360)); // (a share of the view's height: the same size on the screen wherever it is)
  const faceNormal = (axis: number): V3 =>
    [0, 1, 2].map((i) => (i === axis ? (s.c.eye[axis]! >= 0 ? 1 : -1) : 0)) as V3;
  const disc =
    r && hit
      ? { point: add(r.o, scale(r.d, hit.t)), normal: hit.normal, radius: radius(hit.t) }
      : r && flat
        ? { point: flat.point, normal: faceNormal(s.plane), radius: radius(flat.t) }
        : null;
  return { pane, disc };
}
/** Everything the drawing needs. */
export function drawing(s: ViewState, e: Env, pointer: Pointer | null) {
  const { pane, disc } = underPointer(s, e, pointer);
  return {
    cam: s.c,
    depth: scaleAmong(e.model, s.c),
    grid: gridLevel(s.c, s.plane),
    w: e.w,
    h: e.h,
    gizmoScale: gizmoScale(s),
    plane: s.plane,
    paneHover: pane ? pane.axis : null,
    paneLevel: paneLevel(s.c),
    axesShown: !s.worldHidden,
    disc,
  };
}
/** Everything the page's own parts need: the axis letters, the origin dot, the buttons, the Reset pill. */
export function pageState(s: ViewState, e: Env) {
  const { c, plane } = s,
    f = cam.forward(c);
  const things = { things: e.model.things.filter((t) => !t.body) }; // (a body is its surface, `e.hidden`, not its box)
  const occluded = (p: V3) => {
    // is a thing between the point and the eye? (orthographic: on the near side of the point along the view)
    if (e.hidden?.(p)) return true;
    if (c.ortho !== null) return !!hitThings(things, p, scale(f, -1));
    const to = sub(p, c.eye),
      l = len(to),
      hh = hitThings(things, c.eye, scale(to, 1 / l));
    return !!hh && hh.t < l - TOL.visible;
  };
  const m = settings.ui.offscreenMarginPx;
  const screen = (p: V3): [number, number] | null => {
    const q = cam.project(c, p, e.w, e.h);
    return q.depth > TOL.visible && q.x > -m && q.x < e.w + m && q.y > -m && q.y < e.h + m && !occluded(p) ? [q.x, q.y] : null;
  };
  const L = (settings.world.axisLengthMm + settings.world.letterGapMm) * gizmoScale(s);
  const letter = (axis: Axis) => {
    const tip: V3 = [0, 0, 0];
    tip[axis] = L;
    return { axis, at: Math.abs(f[axis]!) > settings.world.letterFacing ? null : screen(tip) };
  }; // (the letter of the axis looked along points at you: not drawn)
  return {
    letters: s.worldHidden ? [] : ([0, 1, 2] as const).map(letter),
    origin: screen([0, 0, 0]),
    worldHidden: s.worldHidden,
    plane,
    facing: cam.facing(c),
    lost: !busy(s) && nothingInView(e.model, c, e.w, e.h),
    w: e.w,
    h: e.h,
  };
}
