// What is in view, and where to go when nothing is (`in_303`): the things of the model (each body, else the drawing as one) with the box round each; the one last seen is remembered, so that a "Reset camera" can go back to it,
// or, if it is gone, to the last one there is.
import type { Vec3 } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { partIndex } from "../operation/partindex.ts";
import { consumed } from "../operation/ownership.ts";
import type { Camera } from "./camera.ts";
import { basis, position } from "./camera.ts";
import type { AppState } from "./control/state.ts";
import { scene as sceneOf } from "./session.ts";

export interface Thing { id: string; lo: Vec3; hi: Vec3 }
const SKETCH = "sketch";

/** The bodies in the order they were made, each with its box; with no body, the drawing (its corners) as one thing; none for an empty model. */
const thingsKept = new WeakMap<Scene, Thing[]>();
function thingsOf(sc: Scene): Thing[] {
  const known = thingsKept.get(sc); // (asked for at every frame: worked out once for a scene, `in_784`)
  if (known) return known;
  const out = thingsFor(sc);
  thingsKept.set(sc, out);
  return out;
}
function thingsFor(sc: Scene): Thing[] {
  const bodies: Thing[] = [];
  for (const p of partIndex(sc).bodies) if (p.bbox) bodies.push({ id: p.id ?? p.ref, lo: p.bbox.min, hi: p.bbox.max });
  if (bodies.length) return bodies;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  let any = false;
  for (const p of Object.values(sc.parts)) if (p.kind === "corner" && p.origin === "drawn") { any = true; for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i]!, p.at[i]!); hi[i] = Math.max(hi[i]!, p.at[i]!); } }
  // a drawn circle is as wide as its radius: a drawing of one circle is not a point to frame (`in_3082`)
  for (const p of Object.values(sc.parts)) {
    if (p.kind !== "circle" || p.origin !== "drawn") continue;
    const c = sc.parts[p.center];
    if (c?.kind !== "corner") continue;
    any = true;
    for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i]!, c.at[i]! - p.radius); hi[i] = Math.max(hi[i]!, c.at[i]! + p.radius); }
  }
  return any ? [{ id: SKETCH, lo: lo as unknown as Vec3, hi: hi as unknown as Vec3 }] : [];
}

/** The box round everything of the model (every body, else the drawing), as a centre and a radius; null for an empty model. What a file opened is framed to (`in_2578`, `camera-07`). */
export const allBounds = (sc: Scene): { centre: Vec3; radius: number } | null => boundsOf(thingsOf(sc));
/**
 * The box "Zoom to fit" frames (Home, the double middle click; `in_2691` question 25): the bodies and what is drawn and shown, together. With the things of Reset camera a rectangle typed larger than the
 * body, or away from it, stayed off the page: the drawing counted only in a model with no body (`in_2689`, `f360-typed-size-off-screen-no-fit`). A sketch a step used up and hid is not counted.
 */
export function fitBounds(sc: Scene): { centre: Vec3; radius: number } | null {
  const things = thingsOf(sc);
  if (!partIndex(sc).bodies.length) return boundsOf(things); // (no body: the drawing is the thing already)
  const used = consumed(sc);
  const drawn: Thing[] = [];
  for (const p of partIndex(sc).all) if (p.kind === "corner" && p.origin === "drawn" && !used.has(p.ref)) drawn.push({ id: SKETCH, lo: p.at, hi: p.at });
  return boundsOf(drawn.length ? [...things, ...drawn] : things);
}
function boundsOf(things: readonly Thing[]): { centre: Vec3; radius: number } | null {
  if (!things.length) return null;
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const t of things) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i]!, t.lo[i]!); hi[i] = Math.max(hi[i]!, t.hi[i]!); }
  return { centre: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], radius: Math.max(1, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2) };
}

/** Does any of the box show in a view of this size? Its corners are taken to the screen (those in front of the eye); the box shows when the rectangle they make meets the screen. */
function inView(cam: Camera, w: number, h: number, t: Thing, project: (p: Vec3) => [number, number]): boolean {
  const eye = position(cam);
  const f = basis(cam).forward;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  let front = 0;
  for (const x of [t.lo[0], t.hi[0]]) for (const y of [t.lo[1], t.hi[1]]) for (const z of [t.lo[2], t.hi[2]]) {
    const depth = (x - eye[0]) * f[0] + (y - eye[1]) * f[1] + (z - eye[2]) * f[2];
    if (depth <= 1e-3 && !cam.straight) continue; // (behind the eye)
    const [px, py] = project([x, y, z]);
    front++;
    x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
  }
  return front > 0 && x1 >= 0 && x0 <= w && y1 >= 0 && y0 <= h && (Math.hypot(t.hi[0] - t.lo[0], t.hi[1] - t.lo[1], t.hi[2] - t.lo[2]) < 1e-6 || Math.max(x1 - x0, y1 - y0) >= 6); // (a lone point, like the first thing drawn, is in view when it is on the screen, `in_382`; a speck of a few pixels is not in view: it could not be found by eye)
}

/** The thing to go to: the one last seen, else the last there is. */
export function resetTarget(s: AppState): Thing | null {
  const things = thingsOf(sceneOf(s.session));
  return things.find((t) => t.id === s.lastSeen) ?? things[things.length - 1] ?? null;
}

/** Whether the model has things and none of them is in view now. */
export function nothingInView(s: AppState, w: number, h: number, project: (p: Vec3) => [number, number]): boolean {
  const things = thingsOf(sceneOf(s.session));
  return things.length > 0 && !things.some((t) => inView(s.cam, w, h, t, project));
}

/** Remember the last thing that is in view (kept while none is). */
export function noteSeen(s: AppState, w: number, h: number, project: (p: Vec3) => [number, number]): AppState {
  const things = thingsOf(sceneOf(s.session));
  const seen = [...things].reverse().find((t) => inView(s.cam, w, h, t, project));
  return seen && seen.id !== s.lastSeen ? { ...s, lastSeen: seen.id } : s;
}
