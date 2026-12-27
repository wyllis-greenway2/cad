// Where a connector's parts stand (`dec_connect_tool`): the Fastener tool's own rows (`holerows.ts`: the outline stepped in, one edge, the middle; by number or spacing; several rows), then each part moved or taken out by hand, and
// the angle of those that have one. A rail is a line across the face. What the step keeps is each place from the middle of its face in the face's own two numbers (`flatten`), so it moves with the body.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { dot } from "../math/vec.ts";
import { ok, err } from "../shared/result.ts";
import type { Result } from "../shared/result.ts";
import type { Scene } from "../operation/scene.ts";
import { planeBasis, readFaceOutline } from "../operation/pathmaps.ts";
import { lengthOf, offsetPath, pointAt } from "../operation/pathrepeat.ts";
import type { Path, Rules } from "../operation/pathrepeat.ts";
import { rowsFromEdges } from "./holerows.ts";
import type { RowSurface } from "./holerows.ts";
import { guideLines } from "./holepreview.ts";
import type { ToolpathView } from "./toolpathview.ts";
import { faceEdges } from "./offsetbody.ts";
import { flatten } from "./engine.ts";

export interface Layout {
  pattern: "outline" | "midline" | "edge"; by: "count" | "distance"; count: number; every: number; inset: number; rows: number; rowGap: number; /** deg, of hooks and rails */ angle: number;
  /** places moved by hand (a rail: how far it is shifted across) and taken out, by their number */ moved: Record<number, number[]>; removed: number[];
}
/** A face the parts are laid on, read from the model as it was before the connector: its rows surface, its way out, the middle everything is kept from, and whether it has an opening. */
export interface LayFace { surf: RowSurface; n: Vec3; middle: Vec3; rim: boolean; /** its corners in space */ points: Vec3[] }
export interface Spot { index: number; at: Vec3; /** the way a hook is turned, or a rail runs */ dir: Vec3; /** a rail: its two ends, for the view and the pointer */ line?: [Vec3, Vec3] }
export interface Laid { spots: Spot[]; guide: Vec3[][]; /** the text the step keeps */ at: string }

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const spin = (v: Vec3, n: Vec3, deg: number): Vec3 => { const r = (deg * Math.PI) / 180; return add(add([0, 0, 0], v, Math.cos(r)), cross(n, v), Math.sin(r)); };

export function layFace(s: Scene, ref: Ref, rim: boolean): LayFace | null {
  const face = s.parts[ref];
  if (face?.kind !== "plane" || !face.mesh?.length || !face.kernelPlane) return null;
  const b = planeBasis(face), n = unit(face.kernelPlane.n as unknown as Vec3);
  const points: Vec3[] = [];
  for (let i = 0; i + 2 < face.mesh.length; i += 3) points.push([face.mesh[i]!, face.mesh[i + 1]!, face.mesh[i + 2]!]);
  const middle = [0, 1, 2].map((k) => (Math.min(...points.map((p) => p[k]!)) + Math.max(...points.map((p) => p[k]!))) / 2) as unknown as Vec3;
  const spot = { plane: ref, centre: middle, u: b.u as Vec3, v: b.v as Vec3 };
  const surf: RowSurface = { outline: readFaceOutline(s, face, faceEdges(s, face)), map: (q) => ok({ ...spot, centre: [b.at[0] + b.u[0] * q[0] + b.v[0] * q[1], b.at[1] + b.u[1] * q[0] + b.v[1] * q[1], b.at[2] + b.u[2] * q[0] + b.v[2] * q[1]] }) };
  return { surf, n, middle, rim, points };
}

const longSide = (p: Path): { dir: [number, number]; length: number } => {
  let best = { dir: [1, 0] as [number, number], length: 0 };
  for (const s of p.segs) { const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); if (l > best.length) best = { dir: [(s.b[0] - s.a[0]) / l, (s.b[1] - s.a[1]) / l], length: l }; }
  return best;
};

/** A new layout: round the middle of a rim's wall, or along the middle of a solid face. */
export function defaultLayout(f: LayFace, kind: string, count: number, width: number, wall: number | null): Layout {
  const long = f.surf.outline.ok ? longSide(f.surf.outline.value).length : width * 8;
  const tenth = (v: number): number => Math.round(v * 10) / 10;
  const rail = kind === "rail";
  return { pattern: wall !== null ? "outline" : "midline", by: "count", count: rail ? 1 : count, every: tenth(width * 3), inset: tenth(wall !== null ? wall / 2 : Math.min(long / 4, Math.max(width, long / 10))), // (a solid face: the end margin, the number spread between the two)
    rows: 1, rowGap: tenth(width * (rail ? 2.5 : 2)), angle: 0, moved: {}, removed: [] };
}

export function layOut(f: LayFace, kind: string, l: Layout): Result<Laid> {
  if (!f.surf.outline.ok) return f.surf.outline;
  const outline = f.surf.outline.value;
  const to3 = (q: readonly [number, number]): Vec3 => { const r = f.surf.map(q); return r.ok ? r.value.centre : f.middle; };
  const along3 = (d: readonly [number, number]): Vec3 => unit(add(to3(d), to3([0, 0]), -1));
  const long = longSide(outline);
  const spots: Spot[] = [];
  let guide: Vec3[][] = [];
  if (kind === "rail") {
    const dir = spin(along3(long.dir), f.n, l.angle), side = cross(f.n, dir);
    const reach = Math.max(...f.points.map((p) => Math.hypot(...add(p, f.middle, -1))));
    for (let i = 0; i < l.count; i++) {
      if (l.removed.includes(i)) continue;
      const mid = add(f.middle, side, (i - (l.count - 1) / 2) * l.rowGap + (l.moved[i]?.[0] ?? 0));
      const ts = f.points.map((p) => dot(add(p, mid, -1), dir));
      const ends: [Vec3, Vec3] = [add(mid, dir, Math.max(-reach, Math.min(...ts))), add(mid, dir, Math.min(reach, Math.max(...ts)))];
      spots.push({ index: i, at: mid, dir, line: ends });
    }
  } else {
    const rules: Rules = { spacing: l.by === "count" ? { by: "count", count: Math.round(l.count) } : { by: "distance", distance: l.every }, offset: l.inset, corners: "ignore", ends: "centre" };
    if (l.pattern !== "outline") { rules.startInset = l.inset; rules.endInset = l.inset; }
    else if (kind === "hook" && l.by === "count") { const o = offsetPath(outline, l.inset); if (o.ok) rules.shift = lengthOf(o.value) / (2 * l.count); } // (hooks stand between the corners)
    const got = rowsFromEdges(f.surf, l.pattern, null, rules, Math.round(l.rows), l.rowGap);
    if (!got.ok) return got;
    guide = got.value.guide;
    const uv = got.value.uv ?? [], total = lengthOf(outline);
    const across = unit(cross(f.n, along3(long.dir)));
    for (const [i, place] of got.value.places.entries()) {
      if (l.removed.includes(i)) continue;
      let out = across;
      if (f.rim && uv[i]) { // (a hook on a rim is turned outwards: away from the nearest side of the outline)
        let best = Infinity, way: readonly [number, number] = [0, 1];
        for (let k = 0; k < 400; k++) { const p = pointAt(outline, (total * (k + 0.5)) / 400); const d = Math.hypot(p.at[0] - uv[i]![0], p.at[1] - uv[i]![1]); if (d < best) { best = d; way = p.across; } }
        out = along3([-way[0], -way[1]]);
      }
      spots.push({ index: i, at: (l.moved[i] as unknown as Vec3 | undefined) ?? place.centre, dir: spin(out, f.n, l.angle) });
    }
  }
  if (!spots.length) return err("every one is taken out: Reset positions puts them back");
  const c = flatten(f.n, f.middle);
  const round = (v: number): number => Math.round(v * 1e4) / 1e4;
  const at = spots.map((s) => { const p = flatten(f.n, s.at), d = flatten(f.n, s.dir); return [p[0]! - c[0]!, p[1]! - c[1]!, d[0]!, d[1]!].map(round).join(","); }).join(";");
  return ok({ spots, guide, at });
}

/** The places marked in the view: a ring each (the one picked in the cut colour), a rail its line; the lines they follow dashed. */
export function layoutView(f: LayFace, laid: Laid, width: number, picked: number | null): ToolpathView {
  const wire: number[] = [], cut: number[] = [];
  for (const s of laid.spots) {
    const out = s.index === picked ? cut : wire;
    const e1 = s.dir, e2 = cross(f.n, e1);
    const push = (a: Vec3, b: Vec3): void => { out.push(...add(a, f.n, 0.05), ...add(b, f.n, 0.05)); };
    if (s.line) { for (const k of [-width / 2, width / 2]) push(add(s.line[0], e2, k), add(s.line[1], e2, k)); continue; }
    const ring = (i: number): Vec3 => add(add(s.at, e1, (width / 2) * Math.cos((i * Math.PI) / 12)), e2, (width / 2) * Math.sin((i * Math.PI) / 12));
    for (let i = 0; i < 24; i++) push(ring(i), ring(i + 1));
    push(s.at, add(s.at, e1, width));
  }
  return { surfaces: [], done: { wire, ...(cut.length ? { cut } : {}), travel: laid.guide.flatMap((g) => guideLines(g)) }, rest: {}, head: null, stock: [] };
}
