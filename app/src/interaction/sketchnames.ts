// The names of the sketches written beside them, on their own planes (`in_3240`): where each name stands and how its plane lies on the screen. A name is outside the box of its sketch's lines, so it never covers it.
import type { Scene } from "../operation/scene.ts";
import { consumed } from "../operation/ownership.ts";
import { linePairsBySketch, sketchKeyOf } from "./linepairs.ts";
import { sketchLabel } from "./panels.ts";
import { dot, cross, scale, add, sub } from "../math/vec.ts";
import type { Vec3 } from "../math/vec.ts";

export interface SketchNamed { id: string; name: string; u: Vec3; v: Vec3; pts: Vec3[] }
/** A name on the page: the CSS matrix of its plane at the middle of its top edge, one unit a pixel where the plane faces the eye. */
export interface SketchNamePlaced { id: string; name: string; matrix: [number, number, number, number, number, number]; grey: boolean }

/** The sketches in view, each with the points of its lines and the two ways of its plane. */
export function namedSketches(s: Scene): SketchNamed[] {
  const planes = new Map<string, { u: Vec3; v: Vec3 }>();
  for (const p of Object.values(s.parts)) {
    if (p.origin !== "drawn" || (p.kind !== "line" && p.kind !== "circle") || !p.plane) continue;
    const key = sketchKeyOf(s, p.ref), pl = s.parts[p.plane];
    if (key && !planes.has(key) && pl?.kind === "plane") planes.set(key, { u: pl.u, v: pl.v });
  }
  const out: SketchNamed[] = [];
  for (const [id, list] of linePairsBySketch(s, consumed(s))) {
    const plane = planes.get(id);
    if (!plane || !list.length) continue;
    const pts: Vec3[] = [];
    for (let i = 0; i + 2 < list.length; i += 3) pts.push([list[i]!, list[i + 1]!, list[i + 2]!]);
    out.push({ id, name: sketchLabel(id, s), ...plane, pts });
  }
  return out;
}

const GAP_PX = 16; // (room for the little arrow that points from the name to the sketch)
/**
 * Each name set down for this view. The text runs along whichever way of the plane is nearest the screen's right, the right way round, and hangs under the sketch's lowest line (under the middle of what is lowest, which its arrow points to). `focus`: the open or picked
 * sketch, the others grey (undefined: none). A plane seen nearly edge on has no name: it could not be read.
 */
export function placeSketchNames(list: readonly SketchNamed[], view: { forward: Vec3; right: Vec3; up: Vec3 }, project: (p: Vec3) => [number, number] | null | undefined, focus: string | null | undefined): SketchNamePlaced[] {
  const out: SketchNamePlaced[] = [];
  for (const k of list) {
    let normal = cross(k.u, k.v);
    if (dot(normal, view.forward) > 0) normal = scale(normal, -1);
    const right = [k.u, k.v, scale(k.u, -1), scale(k.v, -1)].reduce((a, b) => (dot(b, view.right) > dot(a, view.right) ? b : a));
    const up = cross(normal, right);
    const ups = k.pts.map((p) => dot(p, up)), low = Math.min(...ups), near = low + (Math.max(...ups) - low) * 0.005 + 1e-6;
    // (a line along the bottom: its middle; a circle or a point of a triangle: that point)
    const along = k.pts.filter((_, i) => ups[i]! <= near).map((p) => dot(p, right)), lo = Math.min(...along), hi = Math.max(...along);
    const p0 = k.pts[0]!, middle = add(p0, add(scale(right, (lo + hi) / 2 - dot(p0, right)), scale(up, low - dot(p0, up))));
    // how long a pixel is there, in the model: from a step across the screen
    const a = project(middle), b = project(add(middle, view.right));
    if (!a || !b) continue;
    const perUnit = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!(perUnit > 0)) continue;
    const px = 1 / perUnit, at = sub(middle, scale(up, GAP_PX * px));
    const o = project(at), x = project(add(at, scale(right, 20 * px))), y = project(sub(at, scale(up, 20 * px)));
    if (!o || !x || !y) continue;
    const m: SketchNamePlaced["matrix"] = [(x[0] - o[0]) / 20, (x[1] - o[1]) / 20, (y[0] - o[0]) / 20, (y[1] - o[1]) / 20, o[0], o[1]];
    if (Math.abs(m[0] * m[3] - m[1] * m[2]) < 0.2) continue;
    out.push({ id: k.id, name: k.name, matrix: m, grey: focus !== undefined && focus !== k.id });
  }
  return out;
}
