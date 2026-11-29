// The camera as pure maths: an eye looking in a direction, seen either in perspective or orthographically. No target, no stored distance.
//   Move  the eye along a ray, or across the view.          (zoom, walk, pan)
//   Turn  the camera about a point.                          (orbit: the point is a pivot; look: the point is the eye)
//   View  perspective, or orthographic with a size (how tall the picture is in mm). A straight view is the orthographic one.
// The lens (how much perspective) exists only while the view changes between the two, an eased dolly-zoom that keeps what is held the same size.
import { TOL } from "../geometry/tolerance.ts";
import { settings } from "../settings.ts";
import { add, clamp, cross, dot, len, lerp, rotate, scale, shortest, sub, unit, type V3 } from "../geometry/vec.ts";

/** a camera and the size of the screen it is seen on (px): what everything that turns a pointer into a place, or a place into a pixel, is given */
export interface Viewport {
  cam: Cam;
  w: number;
  h: number;
}
export interface Cam {
  eye: V3;
  yaw: number; // radians, the direction looked in, about Z (0 = along +X, counter-clockwise from above)
  pitch: number; // radians above the horizon, in [-PI/2, PI/2]; there is no roll: Z is always up
  ortho: number | null; // null: perspective; otherwise orthographic, and how tall the picture is, in mm, at every depth
  lens: number; // how much perspective, 1 = all: it is 1 at rest, and between 1 and `morphLens` only while the view changes between perspective and orthographic
}

const HALF_PI = Math.PI / 2;
export const home = (): Cam => {
  // from the +X +Y corner, a little above, looking at the origin from the home distance
  const az = settings.view.homeAzimuth,
    el = settings.view.homeElevation,
    d = settings.view.homeDistance;
  const toward: V3 = [-Math.cos(el) * Math.cos(az), -Math.cos(el) * Math.sin(az), -Math.sin(el)];
  return {
    eye: scale(toward, -d),
    yaw: Math.atan2(toward[1], toward[0]),
    pitch: Math.asin(toward[2]),
    ortho: null,
    lens: 1,
  };
};

export const forward = (c: Cam): V3 => [
  Math.cos(c.pitch) * Math.cos(c.yaw),
  Math.cos(c.pitch) * Math.sin(c.yaw),
  Math.sin(c.pitch),
];
export const upOf = (c: Cam): V3 => [
  -Math.sin(c.pitch) * Math.cos(c.yaw),
  -Math.sin(c.pitch) * Math.sin(c.yaw),
  Math.cos(c.pitch),
];
export const rightOf = (c: Cam): V3 => cross(forward(c), upOf(c));
const tanHalf0 = (): number => Math.tan((settings.view.fovDeg * Math.PI) / 360);
/** The lens's vertical field of view, in radians. */
export const fovOf = (c: Cam): number => 2 * Math.atan(tanHalf0() * c.lens);
/** How tall the view is, in mm, `depth` in front of the eye: the same at every depth in an orthographic view. */
export const viewHeight = (c: Cam, depth: number): number => c.ortho ?? 2 * depth * tanHalf0() * c.lens;
/** The distance at which a perspective picture would be as tall as this view: how far in or out the view is, in the one unit both kinds of view share. */
export const reachOf = (c: Cam): number => (c.ortho !== null ? c.ortho / (2 * tanHalf0()) : len(c.eye));

/** The ray through a point of the view, (nx, ny) in -1..1 across it, y up: from the eye in perspective; in an orthographic view parallel to the view, from the point of the plane through the eye. */
export function rayFrom(c: Cam, nx: number, ny: number, aspect: number): { o: V3; d: V3 } {
  if (c.ortho !== null)
    return {
      o: add(c.eye, add(scale(rightOf(c), (nx * c.ortho * aspect) / 2), scale(upOf(c), (ny * c.ortho) / 2))),
      d: forward(c),
    };
  const t = tanHalf0() * c.lens;
  return { o: c.eye, d: unit(add(forward(c), add(scale(rightOf(c), nx * t * aspect), scale(upOf(c), ny * t)))) };
}

/** Turn the whole camera about `point`, by a yaw about Z and a pitch about its own right side: the eye swings round the point, and the point stays where it is on screen. With the eye as the point, the eye stays and the view turns. The pitch stops at straight up and down, and the eye stops with it. */
export function turnAbout(c: Cam, point: V3, dyaw: number, dpitch: number): Cam {
  const pitch = clamp(c.pitch + dpitch, -HALF_PI, HALF_PI);
  const dp = pitch - c.pitch;
  const yaw = c.yaw + dyaw;
  let v = sub(c.eye, point);
  v = rotate(v, [0, 0, 1], dyaw);
  const right: V3 = rightOf({ ...c, yaw });
  v = rotate(v, right, dp);
  return { ...c, eye: add(point, v), yaw, pitch };
}
/** Move the eye by `dist` mm along the unit direction `dir`. */
export const moveAlong = (c: Cam, dir: V3, dist: number): Cam => ({ ...c, eye: add(c.eye, scale(dir, dist)) });
/** Slide the view so that what is `depth` ahead follows the pointer's movement in pixels. */
export function pan(c: Cam, dxPx: number, dyPx: number, depth: number, heightPx: number): Cam {
  const wpp = viewHeight(c, depth) / heightPx;
  return { ...c, eye: add(c.eye, add(scale(rightOf(c), -dxPx * wpp), scale(upOf(c), dyPx * wpp))) };
}
// ---- the world's planes: where the straight views look from ----
export type Axis = 0 | 1 | 2;
export const AXIS_NAME = ["X", "Y", "Z"] as const;
/** The direction a straight view looks in, for the plane across `axis`, looked at from its positive (+1) or negative (-1) side. The first axis of the plane runs to the right: Z top has X to the right and Y up; X has Y to the right; Y has X to the right. */
export function straightDirection(axis: Axis, side: 1 | -1): { yaw: number; pitch: number } {
  if (axis === 2) return { yaw: HALF_PI, pitch: side === 1 ? -HALF_PI : HALF_PI };
  if (axis === 0) return { yaw: side === 1 ? Math.PI : 0, pitch: 0 };
  return { yaw: side === 1 ? -HALF_PI : HALF_PI, pitch: 0 };
}
/** The yaw and pitch of a view looking along `dir` (a unit vector). Straight up or down it has no yaw of its own: it takes the one the Z button's view has (Y up). */
export function directionOf(dir: V3): { yaw: number; pitch: number } {
  const pitch = Math.asin(clamp(dir[2], -1, 1));
  return Math.hypot(dir[0], dir[1]) < TOL.tight ? { yaw: HALF_PI, pitch } : { yaw: Math.atan2(dir[1], dir[0]), pitch };
}
/** The side of the plane across `axis` that the eye is on, as it looks at `focus` (the side whose view shows the face). */
export const sideOn = (c: Cam, focus: V3, axis: Axis): 1 | -1 => (c.eye[axis] - focus[axis] >= 0 ? 1 : -1);
/** The axis the view is nearest to coming along, how near (0 at the diagonal, 1 along it) and from which side (`in_295`). */
export function facing(c: Cam): { axis: Axis; sign: 1 | -1; strength: number } {
  const o = scale(forward(c), -1);
  let k: Axis = 0;
  for (const i of [1, 2] as const) if (Math.abs(o[i]) > Math.abs(o[k])) k = i;
  return {
    axis: k,
    sign: o[k] >= 0 ? 1 : -1,
    strength: clamp((Math.abs(o[k]) - settings.view.facingFrom) / (1 - settings.view.facingFrom), 0, 1),
  };
}
/** Whether the view is looking straight along `axis` (within the tolerance), from which side. */
export function straightAlong(c: Cam, tol = settings.view.normalToleranceRad): { axis: Axis; sign: 1 | -1 } | null {
  const f = facing(c);
  return Math.abs(forward(c)[f.axis]) > Math.cos(tol) ? { axis: f.axis, sign: f.sign } : null;
}

/** How much of a mouse movement of `mag` pixels turns the view (`in_420`): a little less than all of it for the smallest movements, so a fine edge can be taken without the view slipping, rising to all of it as the movement grows. */
export const fineGain = (mag: number): number =>
  1 - (1 - settings.input.fineGain) * Math.exp(-Math.max(0, mag) / settings.input.fineFadePx);

// ---- zoom of an orthographic view, and eased changes of view ----
/** Zoom an orthographic view by `factor` (below 1 = closer): the picture's size changes, and the point at (nx, ny) across the view (-1..1, y up) stays where it is on the screen. */
export function zoomOrtho(c: Cam, factor: number, nx = 0, ny = 0, aspect = 1): Cam {
  if (c.ortho === null) return c;
  const ortho = clamp(c.ortho * factor, settings.view.minOrthoMm, 2 * tanHalf0() * settings.view.maxDistanceMm);
  const slide = add(scale(rightOf(c), (nx * c.ortho * aspect) / 2), scale(upOf(c), (ny * c.ortho) / 2));
  return { ...c, ortho, eye: add(c.eye, scale(slide, 1 - ortho / c.ortho)) };
}
/**
 * Change the lens of a perspective view. The picture's size goes as 1 over the eye's distance times the lens, so the eye goes forward or back
 * by what keeps a point `holdDepth` in front of it the same size:
 * nothing jumps while the perspective comes in or goes out.
 */
const setLens = (c: Cam, lens: number, holdDepth: number): Cam => ({
  ...c,
  lens,
  eye: add(c.eye, scale(forward(c), holdDepth * (1 - c.lens / lens))),
});
/** An orthographic view as the perspective view of `morphLens` that looks the same at `hold` (a point of the world): the start of a change away from it. The eye goes to where that lens needs it. */
export function leaveOrtho(c: Cam, hold: V3): Cam {
  if (c.ortho === null) return c;
  const lens = settings.view.morphLens,
    d = c.ortho / (2 * tanHalf0() * lens);
  return { ...c, ortho: null, lens, eye: add(c.eye, scale(forward(c), forwardDepth(c, hold) - d)) };
}
/** The end of a change to a straight view: the perspective view of `morphLens` becomes the orthographic one that looks the same at `hold`, and the eye comes to the plane through `hold`. */
export function enterOrtho(c: Cam, hold: V3): Cam {
  const d = Math.max(forwardDepth(c, hold), TOL.normal);
  return { ...c, ortho: 2 * d * tanHalf0() * c.lens, lens: 1, eye: add(c.eye, scale(forward(c), d)) };
}

/** A change of view that plays out over time. */
interface Change {
  t0: number;
  ms: number;
  from: Cam;
}
/** The lens goes to `lens`, and the direction to `dir` (turning about `hold`, a point of the world that keeps its place and size). */
export interface LensGo extends Change {
  lens: number;
  dir?: { yaw: number; pitch: number };
  hold: V3;
}
/** The whole view flies to `eyeTo` and `dir` (Reset, a look at a pull), and ends in full perspective. */
export interface Flight extends Change {
  lens: 1;
  dir: { yaw: number; pitch: number };
  eyeTo: V3;
}
export type Go = LensGo | Flight;
/** The camera `k` of the way through the change (already eased), from `c`, which may have been moved by hand since. */
export function stepGo(g: Go, k: number, c: Cam): Cam {
  if ("eyeTo" in g)
    return blend(g.from, { eye: g.eyeTo, yaw: g.dir.yaw, pitch: g.dir.pitch, ortho: null, lens: g.lens }, k);
  let n = c;
  if (g.dir)
    n = turnAbout(
      n,
      g.hold,
      shortest(n.yaw, g.from.yaw + shortest(g.from.yaw, g.dir.yaw) * k),
      lerp(g.from.pitch, g.dir.pitch, k) - n.pitch,
    );
  return setLens(n, lerp(g.from.lens, g.lens, k), forwardDepth(n, g.hold));
}

// ---- seeing ----
/** A point taken to the screen: pixels from the top left, and how far in front of the eye it is (negative: behind it). */
export function project(c: Cam, p: V3, w: number, h: number): { x: number; y: number; depth: number } {
  const rel = sub(p, c.eye);
  const depth = dot(rel, forward(c));
  const k = c.ortho !== null ? 2 / c.ortho : depth > TOL.tight ? 1 / (depth * tanHalf0() * c.lens) : 0; // (screen heights per mm across the view, at this depth)
  return { x: (dot(rel, rightOf(c)) * k * (h / w) * 0.5 + 0.5) * w, y: (0.5 - dot(rel, upOf(c)) * k * 0.5) * h, depth };
}
/** How far in front of the eye a point is, along the view (negative: behind it). */
export const forwardDepth = (c: Cam, p: V3): number => dot(sub(p, c.eye), forward(c));
/** The point on the line of sight (the middle of the screen) at the same depth as `p`: what is held when the view is to change about the middle and not about `p`. */
export const onAxis = (c: Cam, p: V3): V3 => add(c.eye, scale(forward(c), forwardDepth(c, p)));
/** The camera that frames a box whole from the home direction. */
export function frameBox(lo: V3, hi: V3, aspect: number): Cam {
  const centre: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const radius = Math.max(1, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2);
  const h0 = home();
  const t = tanHalf0();
  const d = (radius * 1.15) / Math.min(t, t * aspect); // (the sphere round the box fits the narrower side)
  return { ...h0, eye: sub(centre, scale(forward(h0), d)) };
}

/** The cameras blended, k from 0 to 1 (eased by the caller): the eye goes straight, the direction turns the short way, the lens opens or shuts. */
function blend(a: Cam, b: Cam, k: number): Cam {
  return {
    eye: [lerp(a.eye[0], b.eye[0], k), lerp(a.eye[1], b.eye[1], k), lerp(a.eye[2], b.eye[2], k)],
    yaw: a.yaw + shortest(a.yaw, b.yaw) * k,
    pitch: lerp(a.pitch, b.pitch, k),
    ortho: null,
    lens: lerp(a.lens, b.lens, k),
  };
}
