// The one table of relations between two bodies (`dec_body_alignment` section 2, `in_2662`): each relation is written once, over a point, a line or a plane of the body that moves and one of what it moves to
// (`alignparts.ts`), and says how far from true it is and the SMALLEST motion of the first body that makes it true (it turns only when it must, about a point of its own part, which so stays where it is under
// the turn). The drag's helpers, the bubbles of a selection, the Align tool and the history's words all read this, so they cannot disagree. The first part named is of the body that moves (`in_229`).
// Pure: parts in, numbers out. One row to a line, `id` and `mate` written out, so a check can read them as `tools/check_snaps.py` reads the mates.
import type { Vec3 } from "../math/vec.ts";
import { sub, add, scale, dot, length, mid, dist } from "../math/vec.ts";
import type { Mat } from "../math/turn.ts";
import { turnAbout, turnBetween, turnToAngle, turned, flat, across, offPlane, lineAngle } from "../math/turn.ts";
import type { Rigid } from "./frames.ts";
import { applyPoint } from "./frames.ts";
import type { MateMode } from "./mates.ts";
import { isPartMode } from "./mates.ts";
import type { AlignPart } from "./alignparts.ts";

type Kind = AlignPart["kind"];
type Point = Extract<AlignPart, { kind: "point" }>;
type Line = Extract<AlignPart, { kind: "line" }>;
type Plane = Extract<AlignPart, { kind: "plane" }>;

export interface AlignRow {
  id: string;
  label: string;
  /** what it is called between the axes of two round faces or rims (the same row: "In one line" is "Same axis" there) */
  axisLabel?: string;
  /** the kind of the part that moves, then of the part it moves to */
  kinds: readonly [Kind, Kind];
  /** more that the two parts must have (their ends, for the middles) */
  fits?(a: AlignPart, b: AlignPart): boolean;
  /** how far from true: mm; degrees for a row that only turns; for a row that turns and moves the two are added (nothing but "is it true" and "which is nearer" is read from it). `gap`: null for none given. */
  off(a: AlignPart, b: AlignPart, gap: number | null): number;
  /** the smallest motion of the first body that makes it true */
  motion(a: AlignPart, b: AlignPart, gap: number | null): Rigid;
  /** `snap`: a helper while a body is dragged, and an offer for a selection; `list`: only for a selection */
  offered: "snap" | "list";
  /** the mate that keeps it (the lock), where there is one: a mate of faces (flat or round) is for two faces only; a mate of points, lines and planes (`mates.ts` `isPartMode`) is for corners, straight edges and flat faces (`mateOf`) */
  mate: MateMode | null;
  /** the mate that keeps it between two straight edges, when `mate` is the one of two round faces' axes (in one line: the coaxial mate of two axes, `lineOnLine` of two edges) */
  edgeMate?: MateMode;
  /** it takes a typed number: the gap between two faces, the distance of parallel ones */
  hasGap?: true;
}

const SAME: Mat = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const neg = (v: Vec3): Vec3 => [-v[0], -v[1], -v[2]];
/** A turn about `pivot` (which stays where it is), then a move. */
const pose = (turn: Mat, pivot: Vec3, move: Vec3): Rigid => ({ turn: flat(turn), shift: add(sub(pivot, turned(turn, pivot)), move), k: 1 });
const slide = (move: Vec3): Rigid => pose(SAME, [0, 0, 0], move);
/** The way round of `to` that is nearer to `d` (a line has no way round: it is turned the shorter way). */
const nearer = (d: Vec3, to: Vec3): Vec3 => (dot(d, to) >= 0 ? to : neg(to));
/** The angle between two unit directions, with their way round (0 to 180 degrees). */
const between = (a: Vec3, b: Vec3): number => (Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * 180) / Math.PI;
/**
 * The turn of a face's normal onto `to` (the other face's normal, or its opposite), the shortest way. A turn of exactly half a turn has no shortest way: any line lying in the face serves, and which one says
 * how the body ends up round its normal. It is taken from the face that moves and not from how the model lies in the world (`turnBetween` takes a line across the world's X or Y, which the mates keep): the
 * way its own straight sides run (`sideOf`), so the body is turned over about its own length and stays square to where it lay. (It was the line from the face's middle toward the middle of the other face: a bar
 * lying along X, turned over to touch a post standing off to one side, came out turned about 50 degrees in plan, `in_2689`, `multi-touching-flips-twists-and-floats`.) A face with no straight side, or one whose
 * triangles are not known (a plane of the world), is turned about that line toward the other's middle as before; where the two middles are over each other there is no such line, and the turn is `turnBetween`'s.
 */
const faceTurn = (a: Plane, b: Plane, to: Vec3): Mat => {
  if (dot(a.normal, to) >= -1 + 1e-12) return turnBetween(a.normal, to);
  const own = a.mesh ? sideOf(a.mesh) : null;
  const side = own ? across(own, a.normal) : null; // (set exactly in the face)
  if (side && length(side) > 0.5) return turnAbout(side, Math.PI);
  const way = across(sub(b.at, a.at), b.normal);
  return length(way) > 1e-6 ? turnAbout(way, Math.PI) : turnBetween(a.normal, to);
};
const sides = new WeakMap<readonly number[], Vec3 | null>();
/**
 * The way the straight sides of a flat face run, read from its triangles: of the edges on the outline (those of one triangle only), the direction that has the most length in all (the two long sides of a bar's
 * face together). Null for a face whose outline has no straight side to speak of (a disc: every piece of its rim is short, and none has more than a twentieth of the outline).
 */
function sideOf(mesh: readonly number[]): Vec3 | null {
  if (sides.has(mesh)) return sides.get(mesh)!;
  const name = (i: number): string => `${Math.round(mesh[i]! * 1e5)},${Math.round(mesh[i + 1]! * 1e5)},${Math.round(mesh[i + 2]! * 1e5)}`;
  const outline = new Map<string, [number, number] | null>(); // an edge by its two ends: where it is in the list, or null once a second triangle has it
  for (let t = 0; t + 8 < mesh.length; t += 9) for (let e = 0; e < 3; e++) {
    const [i, j] = [t + 3 * e, t + 3 * ((e + 1) % 3)];
    const [p, q] = [name(i), name(j)];
    if (p === q) continue;
    const key = p < q ? `${p}|${q}` : `${q}|${p}`;
    outline.set(key, outline.has(key) ? null : [i, j]);
  }
  const ways = new Map<string, { dir: Vec3; sum: number }>();
  let all = 0;
  for (const e of outline.values()) {
    if (!e) continue;
    const d: Vec3 = [mesh[e[1]]! - mesh[e[0]]!, mesh[e[1] + 1]! - mesh[e[0] + 1]!, mesh[e[1] + 2]! - mesh[e[0] + 2]!];
    const l = length(d);
    if (l < 1e-9) continue;
    all += l;
    let u = scale(d, 1 / l);
    const lead = Math.abs(u[0]) > 1e-6 ? u[0] : Math.abs(u[1]) > 1e-6 ? u[1] : u[2];
    if (lead < 0) u = neg(u); // (a side and the one across from it run the same way)
    const key = `${Math.round(u[0] * 1e4)},${Math.round(u[1] * 1e4)},${Math.round(u[2] * 1e4)}`;
    const had = ways.get(key);
    if (had) had.sum += l; else ways.set(key, { dir: u, sum: l });
  }
  let best: { dir: Vec3; sum: number } | null = null;
  for (const w of ways.values()) if (!best || w.sum > best.sum + 1e-9) best = w;
  const found = best && best.sum > all / 20 ? best.dir : null;
  sides.set(mesh, found);
  return found;
}
const middle = (l: Line): Vec3 => (l.ends ? mid(l.ends[0], l.ends[1]) : l.at);
const axisDir = (k: 0 | 1 | 2): Vec3 => (k === 0 ? [1, 0, 0] : k === 1 ? [0, 1, 0] : [0, 0, 1]);
/** One row, written with the kinds of its two parts (the table calls it only with parts of those kinds, `rowsFor`). */
const row = <A extends AlignPart, B extends AlignPart>(r: Omit<AlignRow, "off" | "motion" | "fits" | "kinds"> & { kinds: readonly [A["kind"], B["kind"]]; fits?: (a: A, b: B) => boolean; off: (a: A, b: B, gap: number | null) => number; motion: (a: A, b: B, gap: number | null) => Rigid }): AlignRow => r as unknown as AlignRow;
const level = (k: 0 | 1 | 2): AlignRow => row<Point, Point>({ id: `level${"XYZ"[k]}`, label: `Level along ${"XYZ"[k]}`, kinds: ["point", "point"], offered: "snap", mate: null, off: (a, b) => Math.abs(b.at[k] - a.at[k]), motion: (a, b) => slide(scale(axisDir(k), b.at[k] - a.at[k])) }); // (along the world's axis: the sketch's level and upright, once more)

/** The table. The order is the order of the decision's table; a new row goes where it belongs (what is saved in a step is its place in `SAVED`, not here). */
export const ALIGN_ROWS: readonly AlignRow[] = [
  row<Point, Point>({ id: "together", label: "Together", kinds: ["point", "point"], offered: "snap", mate: "pointOnPoint", off: (a, b) => dist(a.at, b.at), motion: (a, b) => slide(sub(b.at, a.at)) }),
  level(0), level(1), level(2),
  row<Point, Line>({ id: "onLine", label: "On it", kinds: ["point", "line"], offered: "snap", mate: "pointOnLine", off: (a, b) => length(across(sub(a.at, b.at), b.dir)), motion: (a, b) => slide(neg(across(sub(a.at, b.at), b.dir))) }), // (the shortest way: straight across to the line)
  row<Point, Plane>({ id: "onPlane", label: "On it", kinds: ["point", "plane"], offered: "snap", mate: "pointOnPlane", off: (a, b) => Math.abs(offPlane(a.at, b.at, b.normal)), motion: (a, b) => slide(scale(b.normal, -offPlane(a.at, b.at, b.normal))) }), // (the shortest way: along the normal)
  row<Line, Line>({ id: "inLine", label: "In one line", axisLabel: "Same axis", kinds: ["line", "line"], offered: "snap", mate: "coaxial", edgeMate: "lineOnLine", off: (a, b) => length(across(sub(a.at, b.at), b.dir)) + lineAngle(a.dir, b.dir), motion: (a, b) => pose(turnBetween(a.dir, nearer(a.dir, b.dir)), a.at, neg(across(sub(a.at, b.at), b.dir))) }), // (turned the shorter way, then across onto the line: it keeps its place along it)
  row<Line, Line>({ id: "parallelLines", label: "Parallel", kinds: ["line", "line"], offered: "list", mate: "parallelAxes", off: (a, b) => lineAngle(a.dir, b.dir), motion: (a, b) => pose(turnToAngle(a.dir, b.dir, 0), a.at, [0, 0, 0]) }),
  row<Line, Line>({ id: "middles", label: "Middle to middle", kinds: ["line", "line"], fits: (a, b) => !!a.ends && !!b.ends, offered: "list", mate: null, off: (a, b) => dist(middle(a), middle(b)) + lineAngle(a.dir, b.dir), motion: (a, b) => pose(turnBetween(a.dir, nearer(a.dir, b.dir)), middle(a), sub(middle(b), middle(a))) }), // (in one line, and slid along it until the middles meet: the same as its middle carried to the other's)
  row<Line, Plane>({ id: "lyingIn", label: "Lying in it", kinds: ["line", "plane"], offered: "list", mate: "lineInPlane", off: (a, b) => Math.abs(offPlane(a.at, b.at, b.normal)) + (90 - lineAngle(a.dir, b.normal)), motion: (a, b) => pose(turnToAngle(a.dir, b.normal, 90), a.at, scale(b.normal, -offPlane(a.at, b.at, b.normal))) }), // (turned until it is square to the normal, then along the normal onto the plane)
  row<Line, Plane>({ id: "parallelTo", label: "Parallel to it", kinds: ["line", "plane"], offered: "list", mate: null, off: (a, b) => 90 - lineAngle(a.dir, b.normal), motion: (a, b) => pose(turnToAngle(a.dir, b.normal, 90), a.at, [0, 0, 0]) }),
  row<Plane, Plane>({ id: "touching", label: "Touching", kinds: ["plane", "plane"], offered: "snap", mate: "flush", hasGap: true, off: (a, b, gap) => Math.abs(offPlane(a.at, b.at, b.normal) - (gap ?? 0)) + between(a.normal, neg(b.normal)), motion: (a, b, gap) => pose(faceTurn(a, b, neg(b.normal)), a.at, scale(b.normal, (gap ?? 0) - offPlane(a.at, b.at, b.normal))) }), // (facing each other, the planes meeting, or the gap apart)
  row<Plane, Plane>({ id: "level", label: "Level with it", kinds: ["plane", "plane"], offered: "snap", mate: "parallel", off: (a, b) => Math.abs(offPlane(a.at, b.at, b.normal)) + between(a.normal, b.normal), motion: (a, b) => pose(faceTurn(a, b, b.normal), a.at, scale(b.normal, -offPlane(a.at, b.at, b.normal))) }), // (facing the same way, in one plane)
  row<Plane, Plane>({ id: "parallelAt", label: "Parallel", kinds: ["plane", "plane"], offered: "list", mate: "parallel", hasGap: true, off: (a, b, gap) => lineAngle(a.normal, b.normal) + (gap === null ? 0 : Math.abs(Math.abs(offPlane(a.at, b.at, b.normal)) - gap)), motion: (a, b, gap) => { const s = offPlane(a.at, b.at, b.normal); return pose(turnToAngle(a.normal, b.normal, 0), a.at, gap === null ? [0, 0, 0] : scale(b.normal, (s >= 0 ? 1 : -1) * gap - s)); } }), // (only turned, the nearer way; with a number, that far from the plane on the side it is on now)
  row<Plane, Plane>({ id: "centred", label: "Centred", kinds: ["plane", "plane"], offered: "snap", mate: "centred", off: (a, b) => length(across(sub(a.at, b.at), b.normal)), motion: (a, b) => slide(neg(across(sub(a.at, b.at), b.normal))) }), // (only moved, across the other's normal: the middle of the face over the middle of the other)
];

const isAxis = (p: AlignPart): boolean => p.kind === "line" && !!p.axis;
/**
 * The mate that keeps a row between these two parts (the padlock of its bubble), or null when it has none: between two straight edges the row's `edgeMate`; a mate of points, lines and planes for corners,
 * straight edges and flat faces, never for the axis of a round face or a rim (an axis has the mates of round faces); else the row's mate of faces, which whoever asks makes only between two faces.
 */
export function mateOf(r: AlignRow, a: AlignPart, b: AlignPart): MateMode | null {
  if (r.edgeMate && !isAxis(a) && !isAxis(b)) return r.edgeMate;
  return r.mate && isPartMode(r.mate) && (isAxis(a) || isAxis(b)) ? null : r.mate;
}
/** The row a mate of points, lines and planes keeps: its motion is the mate's (`interaction/mate.ts` `mateCommand`), so the lock moves a body exactly as the alignment did. */
export const rowOfMate = (mode: MateMode): AlignRow | undefined => (isPartMode(mode) ? ALIGN_ROWS.find((r) => r.mate === mode || r.edgeMate === mode) : undefined);

const RANK: Record<Kind, number> = { point: 0, line: 1, plane: 2 };
/** How much a motion is: the degrees it turns and the mm the point `at` travels, added (only to say which of two is the smaller). */
function sizeOf(r: Rigid, at: Vec3): number {
  const cos = (r.turn[0] + r.turn[4] + r.turn[8] - 1) / 2;
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI + dist(applyPoint(r, at), at);
}
/**
 * The rows that fit a pair of parts (the first of the body that moves), in the one fixed order (`dec_helpers_one_rule`): a row that says a point before one that says a line before one that says a plane,
 * then the smallest motion, then the order of the table.
 */
export function rowsFor(a: AlignPart, b: AlignPart): AlignRow[] {
  return ALIGN_ROWS.map((r, i) => ({ r, i })).filter(({ r }) => r.kinds[0] === a.kind && r.kinds[1] === b.kind && (!r.fits || r.fits(a, b)))
    .map((x) => ({ ...x, size: sizeOf(x.r.motion(a, b, null), a.at) }))
    .sort((x, y) => RANK[x.r.kinds[0]] - RANK[y.r.kinds[0]] || (Math.abs(x.size - y.size) > 1e-9 ? x.size - y.size : 0) || x.i - y.i)
    .map((x) => x.r);
}

/** The box round a body along the world's axes (`alignparts.ts` `bodyBox`). */
export interface BodyBox { low: Vec3; mid: Vec3; high: Vec3 }
/** A relation between whole bodies, no part chosen: `least` bodies at least; `shifts` is the move of each, in the order given (nothing for one that stays). */
export interface BodyRow { id: string; label: string; least: number; shifts(boxes: readonly BodyBox[]): Vec3[] }
/** All but the last move to the last (with two, the first selected moves, `in_229`). */
const toLast = (boxes: readonly BodyBox[], move: (box: BodyBox, last: BodyBox) => Vec3): Vec3[] => boxes.map((box, i) => (i === boxes.length - 1 ? [0, 0, 0] : move(box, boxes[boxes.length - 1]!)));
const side = (s: "low" | "mid" | "high", k: 0 | 1 | 2): BodyRow => ({ id: `${s}${"XYZ"[k]}`, label: `${s === "low" ? "Low side" : s === "mid" ? "Middle" : "High side"} level along ${"XYZ"[k]}`, least: 2, shifts: (boxes) => toLast(boxes, (box, last) => scale(axisDir(k), last[s][k] - box[s][k])) });
/** Equal gaps: along the world's axis the bodies are most spread on, the outer two stay and the ones between are set so that every gap is the same. */
function equalGaps(boxes: readonly BodyBox[]): Vec3[] {
  const spread = ([0, 1, 2] as const).map((k) => Math.max(...boxes.map((b) => b.mid[k])) - Math.min(...boxes.map((b) => b.mid[k])));
  const k = spread[0]! >= spread[1]! && spread[0]! >= spread[2]! ? 0 : spread[1]! >= spread[2]! ? 1 : 2;
  const order = boxes.map((_, i) => i).sort((i, j) => boxes[i]!.mid[k] - boxes[j]!.mid[k] || i - j);
  const out: Vec3[] = boxes.map(() => [0, 0, 0]);
  if (order.length < 3) return out;
  const [first, last] = [boxes[order[0]!]!, boxes[order[order.length - 1]!]!];
  const inner = order.slice(1, -1);
  const gap = (last.low[k] - first.high[k] - inner.reduce((sum, i) => sum + (boxes[i]!.high[k] - boxes[i]!.low[k]), 0)) / (order.length - 1);
  let at = first.high[k] + gap;
  for (const i of inner) { const box = boxes[i]!; out[i] = scale(axisDir(k), at - box.low[k]); at += box.high[k] - box.low[k] + gap; }
  return out;
}
const BODY_ROWS: readonly BodyRow[] = [
  ...([0, 1, 2] as const).flatMap((k) => [side("low", k), side("mid", k), side("high", k)]),
  { id: "centres", label: "Middle to middle", least: 2, shifts: (boxes) => toLast(boxes, (box, last) => sub(last.mid, box.mid)) },
  { id: "ground", label: "Down to the ground", least: 1, shifts: (boxes) => boxes.map((box): Vec3 => [0, 0, -box.low[2]]) }, // (the lowest point of each to z = 0)
  { id: "gaps", label: "Equal gaps", least: 3, shifts: equalGaps },
];
/** The rows for this many whole bodies, in the order of the table. */
export const bodyRows = (count: number): BodyRow[] => BODY_ROWS.filter((r) => count >= r.least);

// What a step made by an alignment keeps of it (its `align` number, so the history can name it): the place of the row's name in this list, plus one. APPEND ONLY: the numbers are in saved files.
const SAVED: readonly string[] = ["together", "levelX", "levelY", "levelZ", "onLine", "onPlane", "inLine", "parallelLines", "middles", "lyingIn", "parallelTo", "touching", "level", "parallelAt", "centred", "lowX", "midX", "highX", "lowY", "midY", "highY", "lowZ", "midZ", "highZ", "centres", "ground", "gaps", "sameAxis"];
/** A row's name for this pair of parts (one name everywhere, rule 4 of the decision), and the number a step keeps for it. */
export function rowName(r: AlignRow | BodyRow, a?: AlignPart, b?: AlignPart): { label: string; align: number } {
  const axes = "axisLabel" in r && !!r.axisLabel && a?.kind === "line" && b?.kind === "line" && !!a.axis && !!b.axis;
  return axes ? { label: (r as AlignRow).axisLabel!, align: SAVED.indexOf("sameAxis") + 1 } : { label: r.label, align: SAVED.indexOf(r.id) + 1 };
}
/** The words of the history for a step's `align` number ("touching"), or null for none or one this version does not know. */
export function alignWords(align: number): string | null {
  const id = SAVED[Math.round(align) - 1];
  if (!id) return null;
  const label = id === "sameAxis" ? "Same axis" : ALIGN_ROWS.find((r) => r.id === id)?.label ?? BODY_ROWS.find((r) => r.id === id)?.label;
  return label ? label[0]!.toLowerCase() + label.slice(1) : null;
}
