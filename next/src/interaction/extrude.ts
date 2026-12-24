// Extruding a region of a sketch (`in_1566`): what a click inside a drawing picks, what the pull of the arrow comes to, and the recipe steps that make it. Pure: the definition and a place in the plane in, descriptions out. The arrow and the ghost are drawn by
// the screen; the engine's worker makes the body (`engine/steps/steps.ts` `extrude`); a pick is the point inside the region, which the sketch step keeps (`pick`, E63) so the region is found again when the drawing changes.
import { TOL } from "../geometry/tolerance.ts";
import { unit, type V2, type V3 } from "../geometry/vec.ts";
import { segsOf, solveDefinition } from "../engine/sketch/definition.ts";
import type { EdgeRef, Id } from "../engine/kernel/id.ts";
import { regions, type Loop } from "../engine/sketch/region.ts";
import type { SketchParams } from "../engine/sketch/sketchstep.ts";
import type { Step } from "../engine/steps/steps.ts";
import type { Frame } from "../view/planes.ts";
import { vOf } from "../view/planes.ts";

export interface Region {
  /** the point inside it that the sketch keeps to find it again */ pick: V2;
  /** the outline first, then the holes: closed polylines in the plane (arcs as short lines) */ loops: V2[][];
  /** the middle of the region, for the arrow: its centre of area, or, when that is not inside it (a ring, an L), the middle of the widest stretch of it across that height */ centre: V2;
  area: number;
}
const TAU = 2 * Math.PI;
/** a loop as a closed polyline of points (an arc is sampled at most 3 degrees to the piece) */
export function loopPoints(l: Loop): V2[] {
  if (l.whole) {
    const { c, r } = l.whole;
    return Array.from(
      { length: 121 },
      (_, k) => [c[0] + r * Math.cos((k / 120) * TAU), c[1] + r * Math.sin((k / 120) * TAU)] as V2,
    );
  }
  const out: V2[] = [];
  for (const p of l.pieces) {
    out.push(p.a);
    if (p.arc) {
      const { c, r } = p.arc,
        mid = p.mid!,
        a0 = Math.atan2(p.a[1] - c[1], p.a[0] - c[0]),
        a1 = Math.atan2(p.b[1] - c[1], p.b[0] - c[0]),
        am = Math.atan2(mid[1] - c[1], mid[0] - c[0]);
      const norm = (x: number) => ((x % TAU) + TAU) % TAU,
        ccw = norm(am - a0) < norm(a1 - a0) || norm(a1 - a0) < TOL.noise,
        sweep = ccw ? norm(a1 - a0) || TAU : -(norm(a0 - a1) || TAU),
        n = Math.max(2, Math.ceil(Math.abs(sweep) / ((3 * Math.PI) / 180)));
      for (let k = 1; k < n; k++)
        out.push([c[0] + r * Math.cos(a0 + (sweep * k) / n), c[1] + r * Math.sin(a0 + (sweep * k) / n)]);
    }
  }
  out.push(out[0]!);
  return out;
}
/** whether a place is inside the outline and not inside a hole (even and odd crossings of all the loops) */
export const insideLoops = (loops: readonly (readonly V2[])[], p: V2): boolean => {
  let inside = false;
  for (const l of loops)
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
      const a = l[i]!,
        b = l[j]!;
      if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0])
        inside = !inside;
    }
  return inside;
};
/** The middle of a region: its centre of area (the outline's, less the holes'); when that is not inside it (a ring, an L), the middle of the widest stretch of the region across that height. */
export function regionCentre(loops: readonly (readonly V2[])[]): V2 {
  let area = 0,
    cx = 0,
    cy = 0;
  loops.forEach((l, k) => {
    let a = 0,
      x = 0,
      y = 0;
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
      const f = l[j]![0] * l[i]![1] - l[i]![0] * l[j]![1];
      a += f;
      x += (l[j]![0] + l[i]![0]) * f;
      y += (l[j]![1] + l[i]![1]) * f;
    }
    const sign = k === 0 ? 1 : -1, // (the holes take away)
      w = (Math.abs(a) / 2) * sign;
    if (a !== 0) {
      area += w;
      cx += (x / (3 * a)) * w;
      cy += (y / (3 * a)) * w;
    }
  });
  if (!(area > 0)) return loops[0]![0]!;
  const c: V2 = [cx / area, cy / area];
  if (insideLoops(loops, c)) return c;
  const xs: number[] = [];
  for (const l of loops)
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
      const a = l[i]!,
        b = l[j]!;
      if (a[1] > c[1] !== b[1] > c[1]) xs.push(((b[0] - a[0]) * (c[1] - a[1])) / (b[1] - a[1]) + a[0]);
    }
  xs.sort((p, q) => p - q);
  let best: V2 = c,
    widest = -1;
  for (let i = 0; i + 1 < xs.length; i += 2)
    if (xs[i + 1]! - xs[i]! > widest) {
      widest = xs[i + 1]! - xs[i]!;
      best = [(xs[i]! + xs[i + 1]!) / 2, c[1]];
    }
  return best;
}
/** the region a place in the plane is inside (null: none, or the drawing does not solve) */
export function regionAt(def: SketchParams, q: V2): Region | null {
  try {
    const s = solveDefinition(def),
      segs = segsOf(def, s.points, s.radii),
      found = regions(segs, { pick: [q] });
    const prof = found.profiles[0];
    if (!prof) return null;
    const face = found.faces.find((f) => f.filled && Math.abs(f.area) > 0) ?? null;
    const loops = [loopPoints(prof.outer), ...prof.holes.map(loopPoints)];
    return {
      pick: q,
      loops,
      centre: regionCentre(loops),
      area: face?.area ?? 0,
    };
  } catch {
    return null;
  }
}
/** the sketch's plane as the engine takes one: an origin, the way local x runs, and the normal */
const frameParams = (f: Frame) => ({ origin: f.origin, xDir: f.u, normal: f.normal });
void vOf;

/** What a pull of this size is made of: the steps to add to the recipe, given the steps there are (`recipe`) and the body the last one made (`last`, if any). A pull in the plane's direction adds; against it, when there is a body, cuts. */
export interface FaceSource {
  face: Id;
  body: string;
}
/** a face of the body pushed out (a distance above nothing) or in */
export function pushSteps(
  recipe: readonly Step[],
  face: Id,
  body: string,
  d: number,
  kind: "push" | "moveFace" | "offsetFace" = "push",
): Step[] {
  const prefix = kind === "push" ? "p" : kind === "moveFace" ? "m" : "o";
  let n = 1;
  while (recipe.some((s) => s.id === `${prefix}${n}`)) n++;
  return [{ id: `${prefix}${n}`, kind, params: { face, dist: d }, inputs: [body] }];
}
/** edges of the body rounded (`fillet`) or cut flat (`chamfer`) by `size`; a chamfer may have a `second` distance (measured on the other face of the edge; `swap` takes the sides the other way round) */
export function roundSteps(
  recipe: readonly Step[],
  edges: readonly EdgeRef[],
  body: string,
  size: number,
  kind: "fillet" | "chamfer",
  second?: { d2: number; swap: boolean },
): Step[] {
  let n = 1;
  while (recipe.some((s) => s.id === `r${n}`)) n++;
  return [
    {
      id: `r${n}`,
      kind: "round",
      params: { edges, size, mode: kind, ...(second ? { size2: second.d2, ...(second.swap ? { swap: true } : {}) } : {}) },
      inputs: [body],
    },
  ];
}
/** a copy of a body mirrored in the plane through `point` with the normal `normal` (`of`: which body, when the answer has several) */
export function mirrorSteps(recipe: readonly Step[], body: string, point: V3, normal: V3, of?: Id): Step[] {
  let n = 1;
  while (recipe.some((s) => s.id === `m${n}`)) n++;
  return [{ id: `m${n}`, kind: "mirror", params: { ...(of ? { body: of } : {}), plane: { point, normal: unit(normal) } }, inputs: [body] }];
}
/** a closed figure turned `deg` degrees about the axis through `point` along `dir`, joined to the model as it is now (as `extrudeSteps` does) */
export function revolveSteps(
  recipe: readonly Step[],
  current: string | null,
  def: SketchParams,
  f: Frame,
  pick: V2,
  axis: { point: V3; dir: V3 },
  deg: number,
): Step[] {
  const have = (p: string) => {
    let n = 1;
    while (recipe.some((s) => s.id === `${p}${n}`)) n++;
    return `${p}${n}`;
  };
  const sid = have("s"),
    rid = have("v"),
    steps: Step[] = [
      { id: sid, kind: "sketch", params: { ...def, frame: frameParams(f), pick: [pick] } as never, inputs: [] },
      { id: rid, kind: "revolve", params: { axis: { point: axis.point, dir: unit(axis.dir) }, deg }, inputs: [sid] },
    ];
  if (current) steps.push({ id: have("c"), kind: "combine", params: { mode: "add" }, inputs: [current, rid] });
  return steps;
}
/** a loft through closed figures, in the order given (each with its drawing, plane and a place inside it), joined to the model as it is now: a `sketch` step for each, one `loft` step, a `combine` */
export function loftSteps(
  recipe: readonly Step[],
  current: string | null,
  sections: readonly { def: SketchParams; f: Frame; pick: V2 }[],
  how: { ruled?: boolean; split?: boolean; shift?: readonly number[]; rev?: readonly boolean[] },
): Step[] {
  const taken = new Set(recipe.map((s) => s.id)),
    have = (p: string) => {
      let n = 1;
      while (taken.has(`${p}${n}`)) n++;
      taken.add(`${p}${n}`);
      return `${p}${n}`;
    };
  const ids = sections.map(() => have("s")),
    lid = have("l"),
    steps: Step[] = sections.map((x, i) => ({
      id: ids[i]!,
      kind: "sketch",
      params: { ...x.def, frame: frameParams(x.f), pick: [x.pick] } as never,
      inputs: [],
    }));
  const turned = how.shift?.some((s) => s !== 0) ? { shift: [...how.shift] } : {},
    back = how.rev?.some((r) => r) ? { rev: [...how.rev] } : {};
  steps.push({
    id: lid,
    kind: "loft",
    params: { ...(how.ruled ? { ruled: true } : {}), ...(how.split ? { split: true } : {}), ...turned, ...back },
    inputs: ids,
  });
  if (current) steps.push({ id: have("c"), kind: "combine", params: { mode: "add" }, inputs: [current, lid] });
  return steps;
}
/** a closed figure carried along a path drawn in another sketch (a `sketch` step for each: the shape by a place inside it, the path as all that sketch's lines), one `sweep` step (`place`: "path" stands the shape on the start of the path, "sketch" carries it from where it is drawn), joined to the model as it is now */
export function sweepSteps(
  recipe: readonly Step[],
  current: string | null,
  shape: { def: SketchParams; f: Frame; pick: V2 },
  path: { def: SketchParams; f: Frame },
  place: "path" | "sketch",
): Step[] {
  const taken = new Set(recipe.map((s) => s.id)),
    have = (p: string) => {
      let n = 1;
      while (taken.has(`${p}${n}`)) n++;
      taken.add(`${p}${n}`);
      return `${p}${n}`;
    };
  const { pick: _unpicked, ...whole } = path.def,
    sid = have("s"),
    pid = have("s"),
    wid = have("w"),
    steps: Step[] = [
      { id: sid, kind: "sketch", params: { ...shape.def, frame: frameParams(shape.f), pick: [shape.pick] } as never, inputs: [] },
      { id: pid, kind: "sketch", params: { ...whole, frame: frameParams(path.f) } as never, inputs: [] }, // (no pick: a drawing that makes no closed shape is an open path)
      { id: wid, kind: "sweep", params: { place }, inputs: [sid, pid] },
    ];
  if (current) steps.push({ id: have("c"), kind: "combine", params: { mode: "add" }, inputs: [current, wid] });
  return steps;
}
/** a body made `k` times as large about the point `pivot` (`of`: which body, when the answer has several) */
export function scaleSteps(recipe: readonly Step[], body: string, k: number, pivot: V3, of?: Id): Step[] {
  let n = 1;
  while (recipe.some((s) => s.id === `k${n}`)) n++;
  return [{ id: `k${n}`, kind: "scale", params: { k, pivot, ...(of ? { body: of } : {}) }, inputs: [body] }];
}
/** a body repeated: `count` bodies in all (the original included), each the step `by` from the one before (linear), or turned about the axis through `point` along `dir` (circular, `deg`: the whole turn); `of`: which body, when the answer has several */
export function repeatSteps(
  recipe: readonly Step[],
  body: string,
  how: { by: V3 } | { point: V3; dir: V3; deg: number },
  count: number,
  of?: Id,
): Step[] {
  let n = 1;
  while (recipe.some((s) => s.id === `r${n}`)) n++;
  const where = "by" in how ? { kind: "linear", by: how.by } : { kind: "circular", axis: { point: how.point, dir: unit(how.dir) }, deg: how.deg };
  return [{ id: `r${n}`, kind: "pattern", params: { ...where, count, ...(of ? { body: of } : {}) }, inputs: [body] }];
}
/** a body hollowed: a wall of `t` left, the faces named left open; with none (`closed`, `in`: a face of the body) the wall is all round a cavity */
export function hollowSteps(
  recipe: readonly Step[],
  faces: readonly Id[],
  body: string,
  t: number,
  closed?: { in: Id },
): Step[] {
  let n = 1;
  while (recipe.some((s) => s.id === `h${n}`)) n++;
  return [
    { id: `h${n}`, kind: "shell", params: closed ? { faces: [], closed: true, in: closed.in, t } : { faces, t }, inputs: [body] },
  ];
}
/** a copy of a body cut by one flat plane into pieces that stand beside it (`dec_split_step`) */
export function splitSteps(
  recipe: readonly Step[],
  body: string,
  params: { body?: Id; point: V3; normal: V3; gap: number },
): Step[] {
  let n = 1;
  while (recipe.some((s) => s.id === `sp${n}`)) n++;
  const { point, normal, gap } = params,
    cuts = [{ id: "c1", point, normal }];
  return [{ id: `sp${n}`, kind: "split", params: { ...(params.body ? { body: params.body } : {}), cuts, gap }, inputs: [body] }];
}
export function extrudeSteps(
  recipe: readonly Step[],
  /** the step that made the model as it is now (the engine says: `Engine.current`); null: there is no body */
  current: string | null,
  def: SketchParams,
  f: Frame,
  pick: V2,
  d: number,
  source?: FaceSource,
): Step[] {
  const have = (p: string) => {
    let n = 1;
    while (recipe.some((s) => s.id === `${p}${n}`)) n++;
    return `${p}${n}`;
  };
  const sid = have("s"),
    eid = have("e"),
    steps: Step[] = [
      source
        ? {
            id: sid,
            kind: "sketch",
            params: { ...def, face: source.face, pick: [pick] } as never,
            inputs: [source.body],
          }
        : { id: sid, kind: "sketch", params: { ...def, frame: frameParams(f), pick: [pick] } as never, inputs: [] },
      { id: eid, kind: "extrude", params: { d }, inputs: [sid] },
    ];
  // a new body is joined to the model AS IT IS NOW, whatever step made that (a round, a push, a move, a combine): never an earlier body, which would leave the later steps out (`in_1739`)
  if (current)
    steps.push({ id: have("c"), kind: "combine", params: { mode: d < 0 ? "cut" : "add" }, inputs: [current, eid] });
  return steps;
}
