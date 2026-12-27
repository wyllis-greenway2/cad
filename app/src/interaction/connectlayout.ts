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
import { rowsFromEdges, autoRows } from "./holerows.ts";
import { settings } from "../shared/settings.ts";
import type { RowSurface } from "./holerows.ts";
import { guideLines } from "./holepreview.ts";
import type { ToolpathView } from "./toolpathview.ts";
import { faceEdges } from "./offsetbody.ts";
import { flatten, spin as turned, turnsOf, placeOn, type PlaceSpec } from "./engine.ts";

export interface Layout {
  pattern: "auto" | "outline" | "midline" | "edge"; by: "count" | "distance"; count: number; every: number; inset: number; rows: number; rowGap: number; /** deg, of hooks and rails */ angle: number;
  /** places moved by hand (a rail: how far it is shifted across) and taken out, by their number */ moved: Record<number, number[]>; removed: number[];
}
/** A face the parts are laid on, read from the model as it was before the connector: its rows surface, its way out, the middle everything is kept from, and whether it has an opening. */
export interface LayFace { surf: RowSurface; n: Vec3; middle: Vec3; rim: boolean; /** its corners in space */ points: Vec3[] }
export interface Spot { index: number; at: Vec3; /** the way a hook is turned, or a rail runs */ dir: Vec3; /** a rail: its two ends, for the view and the pointer */ line?: [Vec3, Vec3] }
export interface Laid { spots: Spot[]; guide: Vec3[][]; /** the text the step keeps */ at: string; /** half the face's size along its two numbers then: the places are stretched when it changes (`facefit.mjs`) */ sized: string }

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
  const shared = { count: rail ? 1 : count, rows: 1, rowGap: tenth(width * (rail ? 2.5 : 2)), angle: 0, moved: {}, removed: [] };
  // (a solid face starts as the Fastener tool does: Automatic, with its spacing and inset; a rim goes round the middle of its wall, which Automatic would find too thin)
  if (wall === null && !rail) return { ...shared, pattern: "auto", by: "distance", every: settings.fastener.spacing, inset: settings.fastener.inset, rowGap: settings.fastener.rowGap };
  return { ...shared, pattern: wall !== null ? "outline" : "midline", by: "count", every: tenth(width * 3), inset: tenth(wall !== null ? wall / 2 : Math.min(long / 4, Math.max(width, long / 10))) };
}

export function layOut(f: LayFace, kind: string, l: Layout, width: number): Result<Laid> {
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
    if (l.pattern === "auto") { rules.corners = "each"; rules.ends = "fit"; }
    if (l.pattern === "midline" || l.pattern === "edge") { rules.startInset = l.inset; rules.endInset = l.inset; }
    else if (kind === "hook" && l.by === "count") { const o = offsetPath(outline, l.inset); if (o.ok) rules.shift = lengthOf(o.value) / (2 * l.count); } // (hooks stand between the corners)
    const rows = Math.round(l.rows);
    let got = l.pattern === "auto" ? autoRows(f.surf, rules, rows, l.rowGap, width / 2, width) : rowsFromEdges(f.surf, l.pattern, null, l.pattern === "outline" && kind !== "hook" ? { ...rules, corners: "each" } : rules, rows, l.rowGap);
    if (!got.ok && l.pattern === "outline") got = rowsFromEdges(f.surf, l.pattern, null, rules, rows, l.rowGap); // (fewer than one a corner: evenly round)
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
  const lo = [0, 1, 2].map((i) => Math.min(...f.points.map((q) => q[i]!))), hi = [0, 1, 2].map((i) => Math.max(...f.points.map((q) => q[i]!)));
  const around = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => flatten(f.n, [0, 1, 2].map((i) => ((k >> i) & 1 ? hi : lo)[i]!)));
  const sized = [0, 1].map((i) => round(Math.max(...around.map((q) => Math.abs(q[i]! - c[i]!))))).join(",");
  return ok({ spots, guide, at, sized });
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

/** A face of a different size put on a larger one (`facefit.mjs`): the larger face's corners in its own two numbers, and the smaller one's in space about its middle. */
export interface Placing { n: Vec3; d: number; outline: number[][]; small: Vec3[]; smallN: Vec3 }
export interface Placed { /** the point of the larger face the smaller one's middle goes to */ anchor: Vec3; /** the smaller face's outline where it goes, on the larger */ footprint: Vec3[]; /** the larger face's corners */ around: Vec3[]; /** the line of each distance, from its side to the outline */ dims: [Vec3, Vec3][]; put: ReturnType<typeof placeOn> }

const lift = (n: Vec3, d: number, q: readonly number[]): Vec3 => {
  const axes = [0, 1, 2].map((i) => flatten(n, [0, 1, 2].map((j) => (i === j ? 1 : 0))));
  return [0, 1, 2].map((i) => axes[i]![0]! * q[0]! + axes[i]![1]! * q[1]! + n[i]! * d) as unknown as Vec3;
};
const corners = (s: Scene, ref: Ref): { n: Vec3; d: number; loop: number[][]; middle: Vec3 } | null => {
  const f = s.parts[ref];
  const laid = layFace(s, ref, false);
  if (f?.kind !== "plane" || !f.kernelPlane || !laid || !laid.surf.outline.ok) return null;
  const n = unit(f.kernelPlane.n as unknown as Vec3), d = f.kernelPlane.d;
  // (a curved side in short pieces)
  const loop = laid.surf.outline.value.segs.flatMap((x) => {
    const one: Path = { segs: [x], closed: false }, parts = x.bulge ? 8 : 1;
    return Array.from({ length: parts }, (_, i) => { const r = laid.surf.map(pointAt(one, (lengthOf(one) * i) / parts).at); return flatten(n, r.ok ? r.value.centre : laid.middle); });
  });
  return { n, d, loop, middle: laid.middle };
};
export function placingOf(s: Scene, small: Ref, big: Ref): Placing | null {
  const a = corners(s, small), b = corners(s, big);
  return a && b ? { n: b.n, d: b.d, outline: b.loop, smallN: a.n, small: a.loop.map((q) => add(lift(a.n, a.d, q), a.middle, -1)) } : null;
}
export function placed(p: Placing, spec: PlaceSpec): Placed {
  const turns = turnsOf(p.smallN, p.n, spec.deg);
  const profile = p.small.map((v) => flatten(p.n, turns.reduce<number[]>((q, t) => turned(q, t.axis, t.deg), [...v])));
  const put = placeOn(p.outline.map((q, i) => [q, p.outline[(i + 1) % p.outline.length]!]), profile, spec);
  const at3 = (t1: number, t2: number): Vec3 => lift(p.n, p.d, [put.e1[0] * t1 + put.e2[0] * t2, put.e1[1] * t1 + put.e2[1] * t2]);
  const dims: [Vec3, Vec3][] = [spec.x, spec.y].map((s, i): [Vec3, Vec3] => {
    const other = put.t[1 - i]! + (put.small[1 - i]![0] + put.small[1 - i]![1]) / 2;
    const from = s.mode === "lo" ? put.big[i]![0] : s.mode === "hi" ? put.big[i]![1] : (put.big[i]![0] + put.big[i]![1]) / 2;
    const to = put.t[i]! + (s.mode === "lo" ? put.small[i]![0] : s.mode === "hi" ? put.small[i]![1] : (put.small[i]![0] + put.small[i]![1]) / 2);
    return i === 0 ? [at3(from, other), at3(to, other)] : [at3(other, from), at3(other, to)];
  });
  return { anchor: lift(p.n, p.d, put.at), footprint: profile.map((q) => lift(p.n, p.d, [q[0]! + put.at[0], q[1]! + put.at[1]])), around: p.outline.map((q) => lift(p.n, p.d, q)), dims, put };
}
const hundredth = (v: number): number => Math.round(v * 100) / 100 + 0;
/** The distances of the outline's middle moved to a point of the larger face: centred when near the middle (`tol`), else measured from the nearer side. */
export function dragPlace(p: Placing, spec: PlaceSpec, hit: Vec3, tol: number): PlaceSpec {
  const { put } = placed(p, spec), q = flatten(p.n, hit);
  const way = [put.e1, put.e2];
  const [x, y] = [0, 1].map((i) => {
    const t = q[0]! * way[i]![0] + q[1]! * way[i]![1], [lo, hi] = put.big[i]!, [a, b] = put.small[i]!;
    const off = t + (a + b) / 2 - (lo + hi) / 2;
    if (Math.abs(off) <= tol) return { mode: "c" as const, d: 0 };
    return off < 0 ? { mode: "lo" as const, d: hundredth(t + a - lo) } : { mode: "hi" as const, d: hundredth(hi - t - b) };
  });
  return { x: x!, y: y!, deg: spec.deg };
}
/** A side of the larger face clicked: that way is measured from it, the outline staying where it is. */
export function measureFrom(p: Placing, spec: PlaceSpec, axis: 0 | 1, side: "lo" | "hi"): PlaceSpec {
  const { put } = placed(p, spec);
  const [lo, hi] = put.big[axis], [a, b] = put.small[axis];
  const d = hundredth(side === "lo" ? put.t[axis] + a - lo : hi - put.t[axis] - b);
  return axis === 0 ? { ...spec, x: { mode: side, d } } : { ...spec, y: { mode: side, d } };
}
/** The four sides of the larger face's frame, as lines of the view. */
export function sidesOf(p: Placing, spec: PlaceSpec): { axis: 0 | 1; side: "lo" | "hi"; line: [Vec3, Vec3] }[] {
  const { put } = placed(p, spec);
  const at3 = (t1: number, t2: number): Vec3 => lift(p.n, p.d, [put.e1[0] * t1 + put.e2[0] * t2, put.e1[1] * t1 + put.e2[1] * t2]);
  const [[x0, x1], [y0, y1]] = put.big;
  return [{ axis: 0, side: "lo", line: [at3(x0, y0), at3(x0, y1)] }, { axis: 0, side: "hi", line: [at3(x1, y0), at3(x1, y1)] }, { axis: 1, side: "lo", line: [at3(x0, y0), at3(x1, y0)] }, { axis: 1, side: "hi", line: [at3(x0, y1), at3(x1, y1)] }];
}
/** The footprint and its two distances in the view. */
export function placeLines(p: Placing, spec: PlaceSpec): { wire: number[]; dims: number[] } {
  const got = placed(p, spec), wire: number[] = [], dims: number[] = [];
  const lifted = (v: Vec3): Vec3 => add(v, p.n, 0.08);
  got.footprint.forEach((a, i) => wire.push(...lifted(a), ...lifted(got.footprint[(i + 1) % got.footprint.length]!)));
  for (const [a, b] of got.dims) dims.push(...guideLines([lifted(a), lifted(b)], 2, 1.5), ...lifted(a), ...lifted(b));
  return { wire, dims };
}
