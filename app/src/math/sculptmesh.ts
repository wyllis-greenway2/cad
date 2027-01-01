// A triangle mesh that can be sculpted (`dec_sculpt`): a closed body, or the sheet of one flat face, whose rim stays where it is and whose corners move only off the face (`up`). Its triangles are split, joined and turned under the brush, and every change can be taken back stroke by stroke. Pure numbers: no kernel, no page.
//
// How fine it gets (`dec_sculpt`): the finest edge follows the brush size and has a floor; flat areas stay much coarser than bent ones; the count is capped.

import { polishMoves, rebuildMoves, type Surface } from "./fairing.ts";
import { cubicAtMiddle, fitSurface, type FitShape, type Fitted } from "./fitsurface.ts";
import { ridgeMoves, type RidgePoint } from "./ridge.ts";
import { edgeReader, type Corner } from "./edge.ts";
import { measure, thicknessOf } from "./magic.ts";
import { edgeMoves, type EdgePoint } from "./cleanedge.ts";
import { centreLine, crossSection, type Along } from "./tube.ts";

export type Point = [number, number, number];
/** What one touch does. The second of each pair is what Ctrl gives (`sub`, `deflate`, `ridge`, `spread`). Grab is not a touch but a drag (`grabStart`, `grabTo`). */
export type Brush = "add" | "sub" | "smooth" | "flat" | "inflate" | "deflate" | "crease" | "ridge" | "pinch" | "spread" | "fit" | "form" | "tension" | "polish" | "rebuild" | "magic" | "edge" | "line"; // ("edge": a drag along a ragged edge, worked when it ends; "line": a line added to a smooth cage's net, which `interaction/cage.ts` takes)
/** What the Fit brush is to fit, and whether one stroke keeps the surface it began with. */
export interface FitChoice { /** `ridge`: a drag along a ridge, worked when it ends */ shape: FitShape | "ridge"; keep: boolean; /** how round a ridge's crest is left, mm */ round: number; /** Smooth form: how far round a point its patch looks, mm */ broad: number; /** Polish: waves in the bending shorter than this go, mm */ wave: number; /** Magic, Smooth form and Polish: how much ridges and edges are protected, 0 (rounded off) to 100 (gentle ones kept too) */ protect?: number; /** ... and the radius a protected edge is rounded to, mm; 0 is a knife edge */ soft?: number }
/** The brush's radius over the finest edge of the triangles it makes: more is finer. */
export type Detail = number;

/** The most triangles a sculpted body keeps. */
export const MAX_SCULPT_TRIANGLES = 500_000;
/** No edge is made finer than this, mm, however small the brush. */
const FINEST = 0.05;

/** What a stroke changed, as it was before. */
interface Journal { P: Map<number, Point>; V: Map<number, number[]>; T: Map<number, Point>; nV: number; nT: number; freeV: number[]; freeT: number[]; live: number }

export interface SculptMesh {
  P: number[]; T: number[];
  /** the triangles round each corner */
  vt: number[][];
  freeV: number[]; freeT: number[]; live: number;
  journal: Journal | null;
  /** the last dab wanted more triangles than the cap allows */
  capped: boolean;
  /** what the add or remove stroke being made lays down (nothing for the other brushes) */
  laying?: Laying;
  /** the corners the smooth stroke being made has been over, and the edge length it is to leave them with */
  smoothed?: { of: Set<number>; size: number };
  /** the surfaces the fit stroke being made began with, one a side, and where each touched last */
  fitted?: { at: Point; surface: Fitted }[];
  /** the drags of the ridge stroke being made, one a side */
  ridged?: { paths: Point[][]; radius: number; strength: number; round: number };
  /** the drags of the edge stroke being made, one a side */
  edged?: { paths: Point[][]; radius: number; strength: number; round: number };
  /** where the rebuild stroke being made has painted */
  rebuilt?: { spots: Point[]; radius: number };
  /** where the corners the polish stroke being made has moved stood when it began */
  polished?: Map<number, Point>;
  /** how thick the part is at each corner the magic stroke being made has read, what that is read with, and the corners it has laid on a tube */
  magicked?: { u: number; ask: (from: Point, out: Point) => number; thick: Map<number, number>; laid: Set<number>; at: Point[]; size?: number; edges?: ReturnType<typeof edgeReader>; /** the ridges last read, and for where */ ridge?: { c: Point; radius: number; protect: number; on: (v: number) => boolean } };
  /** why the last ridge or rebuild stroke did nothing */
  unridged?: "short" | "nosides" | "wide";
  /** where each side of the pinch stroke being made touched last */
  pinched?: Point[];
  /** for the sheet of a face: the way out of the face */
  up?: Point;
}

/** Where a corner stood when the stroke first reached it, its way out from there, and how high the stroke has raised (or sunk) it. */
interface Laid { at: Point; way: Point; h: number }
/**
 * An add or remove stroke. A corner's place is worked out from where the stroke found it and how near the brush has gone by, never from where the last touch left it, so the single touches leave no marks. A stroke builds
 * to one height however often it passes, and the next stroke lays another layer.
 */
interface Laying { of: Map<number, Laid>; routes: Point[][]; radius: number; top: number; sign: number; size: number; /** a crease: the height falls away from the line itself, so the line is sharp */ sharp?: boolean; /** a grab: what was taken hold of, and how far it has been drawn */ grabs?: Grab[] }
export interface Grab { at: Point; by: Point }

export function sculptMesh(vertices: ArrayLike<number>, triangles: ArrayLike<number>): SculptMesh {
  const m: SculptMesh = { P: [], T: [], vt: [], freeV: [], freeT: [], live: 0, journal: null, capped: false };
  const at = new Map<string, number>(), map: number[] = [];
  for (let i = 0; i < vertices.length; i += 3) {
    const k = `${Math.round(vertices[i]! * 1e5)},${Math.round(vertices[i + 1]! * 1e5)},${Math.round(vertices[i + 2]! * 1e5)}`;
    let v = at.get(k);
    if (v === undefined) { at.set(k, (v = m.vt.length)); m.P.push(vertices[i]!, vertices[i + 1]!, vertices[i + 2]!); m.vt.push([]); }
    map.push(v);
  }
  for (let i = 0; i < triangles.length; i += 3) {
    const a = map[triangles[i]!]!, b = map[triangles[i + 1]!]!, c = map[triangles[i + 2]!]!;
    if (a !== b && b !== c && a !== c) addTri(m, a, b, c);
  }
  return m;
}

// ---------- the changes, each written in the journal first ----------
function keepV(m: SculptMesh, v: number): void {
  const j = m.journal;
  if (!j || v >= j.nV || j.V.has(v)) return;
  j.V.set(v, m.vt[v]!.slice());
  j.P.set(v, [m.P[3 * v]!, m.P[3 * v + 1]!, m.P[3 * v + 2]!]);
}
function keepT(m: SculptMesh, t: number): void {
  const j = m.journal;
  if (j && t < j.nT && !j.T.has(t)) j.T.set(t, [m.T[3 * t]!, m.T[3 * t + 1]!, m.T[3 * t + 2]!]);
}
function addTri(m: SculptMesh, a: number, b: number, c: number): number {
  const t = m.freeT.length ? m.freeT.pop()! : m.T.length / 3;
  keepT(m, t); keepV(m, a); keepV(m, b); keepV(m, c);
  m.T[3 * t] = a; m.T[3 * t + 1] = b; m.T[3 * t + 2] = c;
  m.vt[a]!.push(t); m.vt[b]!.push(t); m.vt[c]!.push(t); m.live++;
  return t;
}
function dropTri(m: SculptMesh, t: number): void {
  keepT(m, t);
  for (let k = 0; k < 3; k++) { const v = m.T[3 * t + k]!; keepV(m, v); const list = m.vt[v]!; list.splice(list.indexOf(t), 1); }
  m.T[3 * t] = -1; m.freeT.push(t); m.live--;
}
function put(m: SculptMesh, v: number, x: number, y: number, z: number): void {
  keepV(m, v);
  m.P[3 * v] = x; m.P[3 * v + 1] = y; m.P[3 * v + 2] = z;
}
function addVert(m: SculptMesh, p: Point): number {
  const v = m.freeV.length ? m.freeV.pop()! : m.vt.length;
  keepV(m, v);
  m.P[3 * v] = p[0]; m.P[3 * v + 1] = p[1]; m.P[3 * v + 2] = p[2]; m.vt[v] = [];
  return v;
}

export function beginStroke(m: SculptMesh): void {
  m.laying = undefined;
  m.smoothed = undefined;
  m.pinched = undefined;
  m.fitted = undefined;
  m.ridged = undefined;
  m.edged = undefined;
  m.rebuilt = undefined;
  m.polished = undefined;
  m.magicked = undefined;
  m.unridged = undefined;
  m.journal = { P: new Map(), V: new Map(), T: new Map(), nV: m.vt.length, nT: m.T.length / 3, freeV: m.freeV.slice(), freeT: m.freeT.slice(), live: m.live };
}
export function endStroke(m: SculptMesh): Journal | null { const j = m.journal; m.journal = null; m.laying = undefined; m.smoothed = undefined; return j; }
export type Stroke = Journal;
/** Takes a stroke back; the answer takes that back again (Redo). */
export function undoStroke(m: SculptMesh, j: Stroke): Stroke {
  m.journal = null;
  const back: Stroke = { P: new Map(), V: new Map(), T: new Map(), nV: m.vt.length, nT: m.T.length / 3, freeV: m.freeV.slice(), freeT: m.freeT.slice(), live: m.live };
  const corner = (v: number): void => { if (v < back.nV) { back.V.set(v, m.vt[v]!.slice()); back.P.set(v, [m.P[3 * v]!, m.P[3 * v + 1]!, m.P[3 * v + 2]!]); } };
  const tri = (t: number): void => { if (t < back.nT) back.T.set(t, [m.T[3 * t]!, m.T[3 * t + 1]!, m.T[3 * t + 2]!]); };
  for (const v of j.V.keys()) corner(v);
  for (let v = j.nV; v < back.nV; v++) corner(v);
  for (const t of j.T.keys()) tri(t);
  for (let t = j.nT; t < back.nT; t++) tri(t);
  m.vt.length = j.nV; m.P.length = 3 * j.nV; m.T.length = 3 * j.nT;
  for (const [v, list] of j.V) m.vt[v] = list.slice();
  for (const [v, p] of j.P) { m.P[3 * v] = p[0]; m.P[3 * v + 1] = p[1]; m.P[3 * v + 2] = p[2]; }
  for (const [t, c] of j.T) { m.T[3 * t] = c[0]; m.T[3 * t + 1] = c[1]; m.T[3 * t + 2] = c[2]; }
  m.freeV = j.freeV.slice(); m.freeT = j.freeT.slice(); m.live = j.live; m.capped = false;
  return back;
}

// ---------- reading ----------
const pos = (m: SculptMesh, v: number): Point => [m.P[3 * v]!, m.P[3 * v + 1]!, m.P[3 * v + 2]!];
const corners = (m: SculptMesh, t: number): Point => [m.T[3 * t]!, m.T[3 * t + 1]!, m.T[3 * t + 2]!];
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: Point): number => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); // (Math.hypot is many times slower, and this is asked for everywhere)
const unit = (a: Point): Point => { const l = length(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dist = (m: SculptMesh, a: number, b: number): number => length(sub(pos(m, a), pos(m, b)));
const triNormal = (m: SculptMesh, t: number): Point => { const [a, b, c] = corners(m, t); return unit(cross(sub(pos(m, b), pos(m, a)), sub(pos(m, c), pos(m, a)))); };
function vertNormal(m: SculptMesh, v: number): Point {
  const n: Point = [0, 0, 0];
  for (const t of m.vt[v]!) {
    const [a, b, c] = corners(m, t);
    const x = cross(sub(pos(m, b), pos(m, a)), sub(pos(m, c), pos(m, a)));
    n[0] += x[0]; n[1] += x[1]; n[2] += x[2];
  }
  return unit(n);
}
function neighbours(m: SculptMesh, v: number): number[] {
  const out: number[] = [];
  for (const t of m.vt[v]!) for (const u of corners(m, t)) if (u !== v && !out.includes(u)) out.push(u);
  return out;
}
/** The cosine of the widest angle between the faces round a corner and the first of them. */
function spreadAt(m: SculptMesh, v: number): number {
  const list = m.vt[v]!;
  const first = triNormal(m, list[0]!);
  let least = 1;
  for (const t of list) least = Math.min(least, dot(first, triNormal(m, t)));
  return least;
}
const CREASE = Math.cos((40 * Math.PI) / 180), BENT = Math.cos((6 * Math.PI) / 180), FLAT = Math.cos((2 * Math.PI) / 180), NEARLY_FLAT = Math.cos((15 * Math.PI) / 180);
/** A sharp corner or edge: it is neither evened out nor joined away. */
const creased = (m: SculptMesh, v: number): boolean => spreadAt(m, v) < CREASE;

/** Whether a corner is on the open rim of a sheet (a closed mesh has none). */
const rim = (m: SculptMesh, v: number): boolean => !!m.up && neighbours(m, v).some((u) => m.vt[v]!.filter((t) => m.vt[u]!.includes(t)).length < 2);

/** The distance from a point to a triangle. */
function toTriangle(p: Point, a: Point, b: Point, c: Point): number {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return length(ap);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return length(bp);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const t = d1 / (d1 - d3); return length([ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t]); }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return length(cp);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const t = d2 / (d2 - d6); return length([ap[0] - ac[0] * t, ap[1] - ac[1] * t, ap[2] - ac[2] * t]); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const t = (d4 - d3) / (d4 - d3 + (d5 - d6)); return length([bp[0] - (c[0] - b[0]) * t, bp[1] - (c[1] - b[1]) * t, bp[2] - (c[2] - b[2]) * t]); }
  const n = unit(cross(ab, ac));
  return Math.abs(dot(ap, n));
}
const touches = (m: SculptMesh, t: number, c: Point, r: number): boolean => { const [a, b, d] = corners(m, t); return toTriangle(c, pos(m, a), pos(m, b), pos(m, d)) < r; };

/** The triangles the brush reaches. */
function reached(m: SculptMesh, c: Point, r: number): Set<number> {
  const out = new Set<number>(), P = m.P, T = m.T;
  for (let t = 0; t < T.length / 3; t++) {
    const a = T[3 * t]!;
    if (a < 0) continue;
    const b = T[3 * t + 1]!, d = T[3 * t + 2]!;
    let off = false;
    for (let k = 0; k < 3 && !off; k++) {
      const x = P[3 * a + k]!, y = P[3 * b + k]!, z = P[3 * d + k]!;
      off = (x < c[k]! - r && y < c[k]! - r && z < c[k]! - r) || (x > c[k]! + r && y > c[k]! + r && z > c[k]! + r);
    }
    if (!off && touches(m, t, c, r)) out.add(t);
  }
  return out;
}

// ---------- splitting, turning, joining ----------
/** A corner made halfway between two (`p` and `q` are where they are now) started halfway between where they started. */
function blend(m: SculptMesh, v: number, a: number, b: number, p: Point, q: Point): void {
  const of = m.laying?.of;
  if (!of) return;
  const x = of.get(a), y = of.get(b);
  if (!x && !y) return void of.delete(v);
  const from = x?.at ?? p, to = y?.at ?? q, one = x?.way ?? y!.way, two = y?.way ?? x!.way;
  of.set(v, { at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], way: unit([one[0] + two[0], one[1] + two[1], one[2] + two[2]]), h: ((x?.h ?? 0) + (y?.h ?? 0)) / 2 });
}
function splitEdge(m: SculptMesh, a: number, b: number): { v: number; made: number[] } | null {
  const both = m.vt[a]!.filter((t) => m.vt[b]!.includes(t));
  if (both.length !== 2 && !(m.up && both.length === 1)) return null;
  const p = pos(m, a), q = pos(m, b);
  const v = addVert(m, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]);
  blend(m, v, a, b, p, q);
  const made: number[] = [];
  for (const t of both) {
    const c = corners(m, t);
    dropTri(m, t);
    const one = c.map((u) => (u === b ? v : u)) as Point, two = c.map((u) => (u === a ? v : u)) as Point;
    made.push(addTri(m, ...one), addTri(m, ...two));
  }
  return { v, made };
}
/**
 * Cut every edge longer than `longest`, the longest first, and turn edges so that no long thin triangle is left for a brush to tear: an exact round wall comes as strips as tall as the body. With the surface's own normals
 * (`normals`, three to a triangle in the order the mesh was made from) a new corner is put on the curve the two ends lie on, so a round wall stays round; without them it is in the middle of its edge and the shape does
 * not change.
 */
export function evenOut(m: SculptMesh, longest: number, cap = 200_000, normals?: ArrayLike<number>): void {
  const of = new Map<number, Point[]>(); // (the normals at each triangle's corners, in the order of its corners)
  if (normals) for (let t = 0; t < m.T.length / 3; t++) of.set(t, [0, 1, 2].map((k) => unit([normals[9 * t + 3 * k]!, normals[9 * t + 3 * k + 1]!, normals[9 * t + 3 * k + 2]!])));
  const at = (t: number, v: number): Point => of.get(t)![corners(m, t).indexOf(v)]!;
  const same = (x: Point, y: Point): boolean => dot(x, y) > FLAT;
  /** how far from the middle of its edge the curve through the two ends runs, as one side's normals say */
  const bulge = (t: number, a: number, b: number): Point => {
    const na = at(t, a), nb = at(t, b), d = sub(pos(m, b), pos(m, a));
    if (dot(na, nb) < CREASE) return [0, 0, 0];
    const x = dot(d, na), y = -dot(d, nb);
    return [-(x * na[0] + y * nb[0]) / 8, -(x * na[1] + y * nb[1]) / 8, -(x * na[2] + y * nb[2]) / 8];
  };
  const turn = (a: number, b: number): void => {
    const both = m.vt[a]!.filter((t) => m.vt[b]!.includes(t));
    if (both.length !== 2) return;
    if (!normals) return void flip(m, a, b);
    const [one, two] = [both[0]!, both[1]!];
    if (!same(at(one, a), at(two, a)) || !same(at(one, b), at(two, b))) return; // (two faces meet here: the edge is theirs)
    const had = new Map<number, Point>();
    for (const t of both) for (const v of corners(m, t)) had.set(v, at(t, v));
    for (const t of flip(m, a, b)) of.set(t, corners(m, t).map((v) => had.get(v)!));
  };
  for (let round = 0; round < 40 && m.live < cap; round++) {
    const long: [number, number, number][] = [], seen = new Set<string>();
    for (let t = 0; t < m.T.length / 3; t++) {
      if (m.T[3 * t]! < 0) continue;
      const v = corners(m, t);
      for (let k = 0; k < 3; k++) {
        const a = v[k]!, b = v[(k + 1) % 3]!, key = a < b ? `${a},${b}` : `${b},${a}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const l = dist(m, a, b);
        if (l > longest) long.push([a, b, l]);
      }
    }
    if (!long.length) return;
    // (only the longest of this round: a shorter edge of a triangle just cut may not need cutting, and cutting it first would make a thinner one)
    long.sort((x, y) => y[2] - x[2]);
    const least = long[0]![2] / Math.SQRT2;
    for (const [a, b, l] of long) {
      if (l < least || m.live >= cap) break;
      const both = m.vt[a]!.filter((t) => m.vt[b]!.includes(t));
      if (!both.length) continue; // (turned away by a cut before it)
      const was = both.map((t) => ({ c: corners(m, t), n: of.get(t) }));
      let off: Point = [0, 0, 0];
      if (normals && both.length === 2) {
        const x = bulge(both[0]!, a, b), y = bulge(both[1]!, a, b);
        // (one surface: both sides say the same curve. Two faces: each bends the edge its own way, and a flat one not at all)
        const one = same(at(both[0]!, a), at(both[1]!, a)) && same(at(both[0]!, b), at(both[1]!, b));
        off = [0, 1, 2].map((k) => (x[k]! + y[k]!) / (one ? 2 : 1)) as Point;
      }
      const cut = splitEdge(m, a, b);
      if (!cut) continue;
      const p = pos(m, cut.v);
      put(m, cut.v, p[0] + off[0], p[1] + off[1], p[2] + off[2]);
      if (normals) was.forEach(({ c, n }, i) => {
        const na = n![c.indexOf(a)]!, nb = n![c.indexOf(b)]!, mid = unit([na[0] + nb[0], na[1] + nb[1], na[2] + nb[2]]);
        of.set(cut.made[2 * i]!, n!.map((x, k) => (c[k] === b ? mid : x)));
        of.set(cut.made[2 * i + 1]!, n!.map((x, k) => (c[k] === a ? mid : x)));
      });
      for (const t of cut.made) {
        if (m.T[3 * t]! < 0) continue;
        const rest = corners(m, t).filter((u) => u !== cut.v);
        if (rest.length === 2) turn(rest[0]!, rest[1]!);
      }
    }
  }
}

/** Two triangles whose faces are turned further apart than this are a fold; a true edge of a part is seldom so sharp. */
const FOLDED = -0.6;
/** Where a stroke has folded the surface back on itself (a dark notch, a hole to look at), the corners there are drawn to the middle of their neighbours until it opens. */
function unfold(m: SculptMesh, verts: Iterable<number>): void {
  const round = new Set<number>();
  for (const v of verts) if (m.vt[v]?.length) { round.add(v); for (const u of neighbours(m, v)) round.add(u); }
  let near = [...round];
  for (let pass = 0; pass < 30; pass++) {
    const bad = new Set<number>();
    for (const v of near) {
      if (!m.vt[v]?.length) continue;
      const list = m.vt[v]!, n = list.map((t) => triNormal(m, t));
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const shared = corners(m, list[i]!).filter((u) => corners(m, list[j]!).includes(u)).length;
        if (shared === 2 && dot(n[i]!, n[j]!) < FOLDED) for (const t of [list[i]!, list[j]!]) for (const u of corners(m, t)) bad.add(u);
      }
    }
    if (!bad.size) return;
    if (pass >= 3) for (const v of [...bad]) for (const u of neighbours(m, v)) bad.add(u); // (a fold that will not open: more of what is round it is drawn in)
    for (const v of bad) {
      if (rim(m, v)) continue;
      const around = neighbours(m, v), mid: Point = [0, 0, 0];
      for (const u of around) { const q = pos(m, u); for (let k = 0; k < 3; k++) mid[k]! += q[k]! / around.length; }
      put(m, v, mid[0], mid[1], mid[2]);
    }
    near = [...bad];
  }
}

/** Turn an edge between two triangles that lie nearly flat, where the other diagonal makes better shaped ones, or where `wanted` (given the two far corners) says so. */
function flip(m: SculptMesh, a: number, b: number, wanted?: (c: number, d: number) => boolean): number[] {
  const both = m.vt[a]!.filter((t) => m.vt[b]!.includes(t));
  if (both.length !== 2 || m.vt[a]!.length <= 3 || m.vt[b]!.length <= 3) return [];
  // (`first` is the one that goes a -> b)
  const goes = (t: number): boolean => { const c = corners(m, t); return c[(c.indexOf(a) + 1) % 3] === b; };
  const [first, second] = goes(both[0]!) ? [both[0]!, both[1]!] : [both[1]!, both[0]!];
  const c = corners(m, first).find((u) => u !== a && u !== b)!, d = corners(m, second).find((u) => u !== a && u !== b)!;
  if (c === d || m.vt[c]!.some((t) => corners(m, t).includes(d))) return [];
  const n1 = triNormal(m, first), n2 = triNormal(m, second);
  if (dot(n1, n2) < NEARLY_FLAT) return [];
  const angle = (at: number): number => { const u = unit(sub(pos(m, a), pos(m, at))), w = unit(sub(pos(m, b), pos(m, at))); return Math.acos(Math.max(-1, Math.min(1, dot(u, w)))); };
  if (!wanted?.(c, d) && angle(c) + angle(d) <= Math.PI + 0.02) return [];
  const faces = (x: number, y: number, z: number): boolean => dot(unit(cross(sub(pos(m, y), pos(m, x)), sub(pos(m, z), pos(m, x)))), n1) > NEARLY_FLAT;
  if (!faces(a, d, c) || !faces(d, b, c)) return [];
  dropTri(m, first); dropTri(m, second);
  return [addTri(m, a, d, c), addTri(m, d, b, c)];
}
/** Draw the two ends of an edge together, where the surface stays closed, nothing folds over and no edge gets longer than `longest`. */
function join(m: SculptMesh, a: number, b: number, longest: number, sharp = false): boolean {
  const both = m.vt[a]!.filter((t) => m.vt[b]!.includes(t));
  if (both.length !== 2 || (!sharp && (creased(m, a) || creased(m, b))) || rim(m, a) || rim(m, b)) return false;
  const na = neighbours(m, a), nb = neighbours(m, b);
  const shared = na.filter((u) => nb.includes(u));
  if (shared.length !== 2 || shared.some((u) => m.vt[u]!.length <= 3) || na.length + nb.length - 4 < 3) return false;
  const p = pos(m, a), q = pos(m, b), at: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  if (na.concat(nb).some((u) => u !== a && u !== b && length(sub(pos(m, u), at)) > longest)) return false;
  for (const [end, other] of [[a, b], [b, a]] as const) for (const t of m.vt[end]!) {
    if (m.vt[other]!.includes(t)) continue;
    const c = corners(m, t).map((u) => (u === end ? at : pos(m, u)));
    const after = unit(cross(sub(c[1]!, c[0]!), sub(c[2]!, c[0]!)));
    if (dot(triNormal(m, t), after) < 0.3 || (m.up && dot(after, m.up) <= 1e-3)) return false;
  }
  for (const t of both) dropTri(m, t);
  blend(m, a, a, b, p, q);
  for (const t of m.vt[b]!.slice()) {
    const c = corners(m, t).map((u) => (u === b ? a : u)) as Point;
    dropTri(m, t);
    addTri(m, ...c);
  }
  put(m, a, at[0], at[1], at[2]);
  m.freeV.push(b);
  return true;
}

/** Fit the triangles under the brush to it: `fine` is the finest edge (bent places), a flat place keeps edges up to a third of the brush. Returns the triangles reached. */
function fit(m: SculptMesh, c: Point, r: number, fine: number, cap: number, all = false): Set<number> {
  const near = reached(m, c, r), wide = Math.max(fine * 4 / 3, r / 3);
  m.capped = false;
  for (let round = 0; round < 24; round++) {
    const seen = new Set<string>(), long: [number, number, number][] = [];
    for (const t of near) {
      if (m.T[3 * t]! < 0) continue;
      const v = corners(m, t);
      for (let k = 0; k < 3; k++) {
        const a = v[k]!, b = v[(k + 1) % 3]!, key = a < b ? `${a},${b}` : `${b},${a}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const l = dist(m, a, b);
        if (l <= fine * 4 / 3) continue;
        if (!all && l <= wide) { // (only a bent place goes finer; a sharp corner is not a bend. A pushing brush makes the triangles even first: what it pushes is about to be bent)
          const both = m.vt[a]!.filter((x) => m.vt[b]!.includes(x));
          const bend = both.length === 2 ? dot(triNormal(m, both[0]!), triNormal(m, both[1]!)) : 1;
          if (bend > BENT || bend < CREASE) continue;
        }
        const p = pos(m, a), q = pos(m, b), d = sub(q, p), s = Math.max(0, Math.min(1, dot(sub(c, p), d) / (dot(d, d) || 1)));
        if (length(sub(c, [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s])) < r) long.push([a, b, l]);
      }
    }
    if (!long.length) break;
    long.sort((x, y) => y[2] - x[2]);
    for (const [a, b] of long) {
      if (m.live >= cap) { m.capped = true; break; }
      const cut = splitEdge(m, a, b);
      if (!cut) continue;
      for (const t of cut.made) near.add(t);
      // (the edges across from the new corner are turned where that makes better triangles)
      for (const t of cut.made) {
        if (m.T[3 * t]! < 0) continue;
        const rest = corners(m, t).filter((u) => u !== cut.v);
        if (rest.length === 2) for (const n of flip(m, rest[0]!, rest[1]!)) near.add(n);
      }
    }
    if (m.capped) break;
  }
  // too fine: very short edges, and flat places a brush has smoothed, are joined again
  const tried = new Set<number>();
  for (const t of [...near]) {
    if (m.T[3 * t]! < 0) continue;
    for (const v of corners(m, t)) {
      if (tried.has(v) || !m.vt[v]!.length || length(sub(pos(m, v), c)) >= r) continue;
      tried.add(v);
      const flat = spreadAt(m, v) > FLAT;
      for (const u of neighbours(m, v)) {
        const l = dist(m, v, u);
        if (l < fine * (all ? 0.6 : 0.4) && join(m, v, u, wide)) break;
        if (flat && l < wide * 0.3 && spreadAt(m, u) > FLAT && join(m, v, u, wide)) break;
      }
    }
  }
  const out = new Set<number>();
  for (const t of near) if (m.T[3 * t]! >= 0) out.add(t);
  // (a turned or joined edge can have taken a slot that was free: any still there is a live triangle)
  return out;
}

/** Slide corners along the surface toward the middle of their neighbours, so the triangles stay even. */
function relax(m: SculptMesh, verts: readonly number[], share: number): void {
  for (const v of verts) {
    if (creased(m, v) || rim(m, v)) continue;
    const around = neighbours(m, v), n = m.up ?? vertNormal(m, v), p = pos(m, v), d: Point = [-p[0], -p[1], -p[2]];
    for (const u of around) { const q = pos(m, u); d[0] += q[0] / around.length; d[1] += q[1] / around.length; d[2] += q[2] / around.length; }
    const out = dot(d, n);
    put(m, v, p[0] + share * (d[0] - out * n[0]), p[1] + share * (d[1] - out * n[1]), p[2] + share * (d[2] - out * n[2]));
  }
}

/**
 * Each corner drawn toward one gentle surface laid through all of them: bumps wider than the neighbours' averaging reaches go, and the surface keeps its overall bend, so no flat place is made. The surface may bend
 * both ways (cubic): where a raised stroke runs beside a sunk one, a surface with one bend only pressed a corner into them. Where the surface under the brush turns too far to be one surface (round a sharp edge) nothing
 * is done.
 */
function fair(m: SculptMesh, verts: readonly number[], weight: readonly number[]): void {
  if (verts.length < 20) return;
  const normals = verts.map((v) => vertNormal(m, v)), mid: Point = [0, 0, 0], sum: Point = [0, 0, 0];
  let total = 0;
  verts.forEach((v, i) => { const p = pos(m, v), w = weight[i]!; for (let k = 0; k < 3; k++) { mid[k]! += p[k]! * w; sum[k]! += normals[i]![k]! * w; } total += w; });
  if (!total) return;
  const n = m.up ?? unit(sum), at = mid.map((x) => x / total) as Point;
  const u = unit(cross(Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0], n)), v = cross(n, u);
  const use = normals.map((x, i) => weight[i]! > 0 && dot(x, n) > 0.55);
  if (use.filter(Boolean).length < 0.8 * verts.length) return;
  const rows = verts.map((c) => { const d = sub(pos(m, c), at), a = dot(d, u), b = dot(d, v); return { term: [1, a, b, a * a, a * b, b * b, a * a * a, a * a * b, a * b * b, b * b * b], h: dot(d, n) }; });
  // (the best h = a sum of the ten terms of a and b up to the third power, by least squares)
  const A = Array.from({ length: 10 }, () => new Array<number>(11).fill(0));
  rows.forEach((r, i) => { if (!use[i]) return; for (let x = 0; x < 10; x++) { for (let y = 0; y < 10; y++) A[x]![y]! += weight[i]! * r.term[x]! * r.term[y]!; A[x]![10]! += weight[i]! * r.term[x]! * r.h; } });
  for (let x = 0; x < 10; x++) {
    let best = x;
    for (let y = x + 1; y < 10; y++) if (Math.abs(A[y]![x]!) > Math.abs(A[best]![x]!)) best = y;
    [A[x], A[best]] = [A[best]!, A[x]!];
    if (Math.abs(A[x]![x]!) < 1e-12) return;
    for (let y = 0; y < 10; y++) if (y !== x) { const f = A[y]![x]! / A[x]![x]!; for (let k = x; k < 11; k++) A[y]![k]! -= f * A[x]![k]!; }
  }
  const curve = A.map((row, x) => row[10]! / row[x]!);
  verts.forEach((c, i) => {
    if (!use[i]) return;
    const by = weight[i]! * (rows[i]!.term.reduce((a, t, k) => a + t * curve[k]!, 0) - rows[i]!.h), p = pos(m, c);
    put(m, c, p[0] + n[0] * by, p[1] + n[1] * by, p[2] + n[2] * by);
  });
}

/** The way out at each corner, on the surface as the stroke found it, averaged with its neighbours' a few times over: round an edge it turns gradually, and a small bump does not point its own way and grow. */
function ways(m: SculptMesh, verts: readonly number[]): Point[] {
  const found = (v: number): Point => m.laying?.of.get(v)?.at ?? pos(m, v);
  const normal = (v: number): Point => {
    const n: Point = [0, 0, 0];
    for (const t of m.vt[v]!) {
      const [a, b, c] = corners(m, t).map(found) as [Point, Point, Point];
      const x = cross(sub(b, a), sub(c, a));
      n[0] += x[0]; n[1] += x[1]; n[2] += x[2];
    }
    return unit(n);
  };
  let at = new Map(verts.map((v) => [v, normal(v)]));
  const around = new Map(verts.map((v) => [v, neighbours(m, v).filter((u) => at.has(u))]));
  for (let pass = 0; pass < 6; pass++) at = new Map(verts.map((v) => { const n = at.get(v)!; return [v, unit(around.get(v)!.reduce((a, u) => { const q = at.get(u)!; return [a[0] + q[0], a[1] + q[1], a[2] + q[2]] as Point; }, n))]; }));
  return verts.map((v) => at.get(v)!);
}

/** The way out of the surface under one touch, for each of the corners it reaches; one that faces the other way (the far side of a thin wall) keeps its own. */
function oneWay(m: SculptMesh, verts: readonly number[]): Point[] {
  const own = verts.map((v) => vertNormal(m, v)), sum: Point = [0, 0, 0];
  for (const n of own) for (let k = 0; k < 3; k++) sum[k]! += n[k]!;
  const area = unit(sum);
  return own.map((n) => (dot(n, area) > -0.3 ? area : n));
}

/** How much of a push reaches a point: all of it on the brush's path, none a radius away. */
function dome(p: Point, a: Point, b: Point, radius: number): number {
  const d = sub(b, a), s = Math.max(0, Math.min(1, dot(sub(p, a), d) / (dot(d, d) || 1)));
  const t = length(sub(p, [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s])) / radius;
  return Math.max(0, 1 - t * t) ** 2; // (both slope and bend die away at the rim: a harder rim shows as a line)
}

/** The way the brush went with the hand's wobble taken out of it: the ends stay. */
function steadied(route: Point[]): Point[] {
  let at = route;
  for (let pass = 0; pass < 6; pass++) at = at.map((p, i) => (i === 0 || i === at.length - 1 ? p : (p.map((x, k) => 0.5 * x + 0.25 * (at[i - 1]![k]! + at[i + 1]![k]!)) as Point)));
  return at;
}

/**
 * Make the triangles a stroke reached one size and one shape, as near as they can be: long edges are cut, short ones are drawn together, edges are turned until about six triangles meet at each corner, and each corner
 * slides to the middle of its neighbours. A brush that lays soft forms is to leave no bunches of small triangles: they show as lumps. All of it is done to where the corners stood before the stroke, and every height is
 * then taken from the brush's way again, so none of it can mark the shape.
 */
function remesh(m: SculptMesh, lay: Laying, height: (at: Point, way: Point) => number): void {
  const found = (v: number): Point => lay.of.get(v)?.at ?? pos(m, v);
  const set = (v: number): void => {
    const c = lay.of.get(v);
    if (!c) return;
    if (lay.grabs) return put(m, v, ...drawn(lay, c.at));
    c.h = height(c.at, c.way);
    const by = lay.sign * c.h;
    put(m, v, c.at[0] + c.way[0] * by, c.at[1] + c.way[1] * by, c.at[2] + c.way[2] * by);
  };
  const inside = (): number[] => [...lay.of.keys()].filter((v) => m.vt[v]?.length && !rim(m, v));
  const edges = (): [number, number][] => {
    const out: [number, number][] = [];
    for (const a of inside()) for (const b of neighbours(m, a)) if (lay.of.has(b) && a < b) out.push([a, b]);
    return out;
  };
  const joined = (a: number, b: number): boolean => !!m.vt[a]!.length && !!m.vt[b]!.length && m.vt[a]!.some((t) => m.vt[b]!.includes(t));
  const off = (v: number, more: number): number => (m.vt[v]!.length + more - 6) ** 2;
  for (const v of inside()) set(v);
  if (lay.sharp) return lineUp(m, lay, edges, inside, set); // (a crease keeps its triangles as they were cut: cutting, joining and sliding them again roughened what was creased before)
  for (let pass = 0; pass < 10; pass++) {
    if (pass < 7) {
      // (the longest first, so that no long thin triangle is made on the way)
      for (const [a, b] of edges().map(([a, b]) => [a, b, dist(m, a, b)] as const).filter((e) => e[2] > (lay.size * 4) / 3).sort((x, y) => y[2] - x[2])) {
        if (m.live >= MAX_SCULPT_TRIANGLES || !joined(a, b)) continue;
        const cut = splitEdge(m, a, b);
        if (cut) set(cut.v);
      }
      for (const [a, b] of edges()) if (joined(a, b) && dist(m, a, b) < (lay.size * 4) / 5 && join(m, a, b, (lay.size * 4) / 3)) { lay.of.delete(b); set(a); }
    }
    for (const [a, b] of edges()) if (joined(a, b)) flip(m, a, b, (c, d) => off(a, -1) + off(b, -1) + off(c, 1) + off(d, 1) < off(a, 0) + off(b, 0) + off(c, 0) + off(d, 0) && dist(m, c, d) < 1.5 * dist(m, a, b));
    const next = inside().map((v) => {
      if (creased(m, v)) return null;
      const around = neighbours(m, v), p = pos(m, v), n = vertNormal(m, v), mid: Point = [-p[0], -p[1], -p[2]];
      for (const u of around) { const q = pos(m, u); mid[0] += q[0] / around.length; mid[1] += q[1] / around.length; mid[2] += q[2] / around.length; }
      // (the slide is along the surface as it is, and is made where the corner stood: there it rises or falls with the bend, read from how high the neighbours stand for how far off they are)
      const c = lay.of.get(v)!, out = dot(mid, n), along: Point = [mid[0] - out * n[0], mid[1] - out * n[1], mid[2] - out * n[2]];
      const lift = dot(along, c.way), t: Point = [along[0] - lift * c.way[0], along[1] - lift * c.way[1], along[2] - lift * c.way[2]];
      let high = 0, far = 0;
      for (const u of around) { const e = sub(found(u), c.at), h = dot(e, c.way); high += h; far += dot(e, e) - h * h; }
      const rise = far ? (0.25 * dot(t, t) * high) / far : 0;
      return { v, at: [c.at[0] + 0.5 * t[0] + rise * c.way[0], c.at[1] + 0.5 * t[1] + rise * c.way[1], c.at[2] + 0.5 * t[2] + rise * c.way[2]] as Point };
    });
    for (const x of next) if (x) { lay.of.get(x.v)!.at = x.at; set(x.v); }
  }
}

/**
 * The triangles are cut along a crease's line, so that edges run along it and it does not come out saw-toothed: corners that nearly lie on the line are slid onto it, and every edge that crosses it is cut there.
 */
function lineUp(m: SculptMesh, lay: Laying, edges: () => [number, number][], inside: () => number[], set: (v: number) => void): void {
  const on = new Set<number>();
  const move = (v: number, to: Point): void => { lay.of.get(v)!.at = to; on.add(v); set(v); };
  for (const v of inside()) {
    const c = lay.of.get(v)!, to = onLine(lay, c.at, c.way, lay.size * 0.3);
    if (to) move(v, to);
  }
  /** which side of the line a corner near it is on (0: on it, or past its ends) */
  const side = (v: number): number => {
    const c = lay.of.get(v)!;
    let best = lay.size * 1.5, out = 0;
    for (const route of lay.routes) for (let i = 1; i < route.length; i++) {
      const a = route[i - 1]!, d = sub(route[i]!, a), s = dot(sub(c.at, a), d) / (dot(d, d) || 1), k = Math.max(0, Math.min(1, s));
      const off = sub(c.at, [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k]), far = length(off);
      if (far >= best) continue;
      best = far;
      out = (i === 1 && s < 0) || (i === route.length - 1 && s > 1) ? 0 : Math.sign(dot(cross(d, off), c.way));
    }
    return out;
  };
  for (const [a, b] of edges()) {
    if (on.has(a) || on.has(b) || m.live >= MAX_SCULPT_TRIANGLES || side(a) * side(b) >= 0) continue;
    const cut = splitEdge(m, a, b);
    if (!cut || !lay.of.has(cut.v)) continue;
    const c = lay.of.get(cut.v)!;
    move(cut.v, onLine(lay, c.at, c.way, lay.size) ?? c.at);
  }
}

/** The end of a stroke: each corner it reached is laid again by the whole way the brush went, and the triangles there are made even. Nothing is averaged with its neighbours' heights: on uneven triangles that itself makes lumps. */
export function polish(m: SculptMesh): void {
  if (m.ridged) return layRidge(m);
  if (m.edged) return layEdge(m);
  if (m.rebuilt) return rebuildBlend(m);
  if (m.magicked) return tidyTube(m);
  let lay = m.laying;
  const over = m.smoothed;
  m.laying = m.smoothed = undefined;
  if (!lay && !over) return;
  lay ??= { of: new Map(), routes: [], radius: 1, top: 0, sign: 1, size: over!.size };
  if (over) for (const v of over.of) if (m.vt[v]?.length && !lay.of.has(v)) lay.of.set(v, { at: pos(m, v), way: vertNormal(m, v), h: 0 });
  // (the ways out are taken again for all of the stroke at once: taken touch by touch, each had only the neighbours the brush had reached by then)
  if (!m.up && lay.routes.length && !lay.grabs && !lay.sharp) {
    const all = [...lay.of.keys()].filter((v) => m.vt[v]?.length);
    m.laying = lay;
    const out = ways(m, all);
    all.forEach((v, i) => { lay.of.get(v)!.way = out[i]!; });
  }
  const routes = lay.routes.map(steadied), { top, radius } = lay;
  lay.routes = routes;
  m.laying = lay; // (so that a corner made or merged here is given its place as one made by a touch is)
  remesh(m, lay, (at, way) => {
    let h = 0;
    const shape = lay.sharp ? crest : dome;
    for (const route of routes) for (let i = 1; i < route.length; i++) h = Math.max(h, top * shape(at, route[i - 1]!, route[i]!, radius, way));
    return h;
  });
  m.laying = undefined;
  unfold(m, lay.of.keys());
}

/** The most points a patch of Smooth form is fitted to: a broad one takes every so many, so that its cost does not grow with it. */
const PATCH = 140;

/**
 * Smooth form: each point of `share` is drawn that far (0 to 1) onto a cubic patch fitted to the points within `reach` of it, all read before any is moved. A cubic follows the shape's own curve, so bumps go without the
 * shrinking that averaging brings. Where the patch holds a sharp edge only the point's own face is fitted, and a point on the edge stays.
 */
/** How far a surface has to turn, at this protection (1 to 100), to count as an edge. */
const turnedAt = (protect: number): number => ((70 - 0.5 * Math.min(100, protect)) * Math.PI) / 180;
/** What is kept sharp at this protection round a touch: only what is on a ridge that runs on, not a shard by itself. Nothing at no protection. Without a touch, the whole body's ridges. */
export function keeping(m: SculptMesh, protect: number, c?: Point, radius = 0): ((v: number) => boolean) | false {
  if (protect <= 0) return false;
  const had = strokeHad(m), u = had.u, was = had.ridge;
  // (read a little wider than the touch, and serving the touches near it)
  if (c && was && was.protect === protect && length(sub(c, was.c)) < 0.4 * was.radius && radius <= was.radius) return was.on;
  had.edges ??= edgeReader(m.P.slice(), m.T.slice(), u);
  // (with no touch: a ball round all of it)
  let at = c, wide = 1.4 * radius;
  if (!at) {
    const lo: Point = [Infinity, Infinity, Infinity], hi: Point = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < m.vt.length; v++) if (m.vt[v]!.length) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, m.P[3 * v + k]!); hi[k] = Math.max(hi[k]!, m.P[3 * v + k]!); }
    at = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    wide = length(sub(hi, lo)) / 2;
  }
  const found = had.edges(at, wide, turnedAt(protect), c ? Math.max(8 * u, radius) : 8 * u);
  const on = (v: number): boolean => !!found?.on(pos(m, v));
  if (c) had.ridge = { c, radius, protect, on };
  return on;
}
export function smoothForm(m: SculptMesh, share: ReadonlyMap<number, number>, reach: number, edges: boolean | ((v: number) => boolean) = true): void {
  const joined = new Map<number, number[]>(), ways = new Map<number, Point>();
  const next = (v: number): number[] => { let n = joined.get(v); if (!n) joined.set(v, (n = neighbours(m, v))); return n; };
  const way = (v: number): Point => { let n = ways.get(v); if (!n) ways.set(v, (n = vertNormal(m, v))); return n; };
  const moves: [number, Point][] = [];
  // (nothing moves until all are read, so a triangle's facing is worked out once)
  const faces = new Map<number, Point>();
  const faced = (t: number): Point => { let n = faces.get(t); if (!n) faces.set(t, (n = triNormal(m, t))); return n; };
  for (const [v, by] of share) {
    if (by <= 0 || !m.vt[v]!.length || rim(m, v)) continue;
    const at = pos(m, v), own = way(v), patch = [v], seen = new Set(patch);
    const P = m.P, far = reach * reach;
    for (let k = 0; k < patch.length; k++) for (const u of next(patch[k]!)) {
      if (seen.has(u)) continue;
      const dx = P[3 * u]! - at[0], dy = P[3 * u + 1]! - at[1], dz = P[3 * u + 2]! - at[2];
      if (dx * dx + dy * dy + dz * dz > far) continue;
      seen.add(u);
      if (dot(way(u), own) > 0.2) patch.push(u); // (not the far side of a thin wall)
    }
    const step = Math.max(1, Math.floor(patch.length / PATCH)), some = patch.filter((_, i) => i % step === 0);
    // (two faces of a patch are an edge only where a ridge line runs through it)
    const sides = edges === true || (edges && patch.some(edges)) ? edgeUnder(m, [...new Set(some.flatMap((u) => m.vt[u]!))], faced) : null;
    let mine = some, face: Point | null = null;
    if (sides) {
      const onSide = (u: number, s: Point): boolean => m.vt[u]!.every((t) => dot(faced(t), s) > OWN_SIDE);
      face = sides.find((s) => onSide(v, s)) ?? null;
      if (!face) continue; // (on the edge itself: left where it is)
      const s = face;
      mine = some.filter((u) => onSide(u, s));
    }
    if (mine.length < 14) continue;
    const n = face ?? unit(mine.reduce((sum, u): Point => { const q = way(u); return [sum[0] + q[0], sum[1] + q[1], sum[2] + q[2]]; }, [0, 0, 0] as Point));
    const a = unit(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), b = cross(n, a);
    const x: number[] = [], y: number[] = [], h: number[] = [], w: number[] = [];
    for (const u of mine) {
      const d = sub(pos(m, u), at), r = Math.min(1, length(d) / reach);
      x.push(dot(d, a) / reach); y.push(dot(d, b) / reach); h.push(dot(d, n)); w.push((1 - r * r) ** 2 + 0.02);
    }
    const middle = cubicAtMiddle(x, y, h, w);
    if (middle === null) continue;
    const to = Math.max(-reach * 0.25, Math.min(reach * 0.25, middle)) * Math.min(1, by);
    let move: Point = [n[0] * to, n[1] * to, n[2] * to];
    if (m.up) { const along = dot(move, m.up); move = [m.up[0] * along, m.up[1] * along, m.up[2] * along]; }
    moves.push([v, [at[0] + move[0], at[1] + move[1], at[2] + move[2]]]);
  }
  for (const [v, p] of moves) put(m, v, ...p);
}

/** One pass of Smooth form over everything, as part of the stroke begun. */
export function smoothWhole(m: SculptMesh, reach: number, strength: number, edges: boolean | ((v: number) => boolean) = true): void {
  const share = new Map<number, number>();
  for (let v = 0; v < m.vt.length; v++) if (m.vt[v]!.length) share.set(v, strength);
  smoothForm(m, share, reach, edges);
}

/** How many rounds a dab of surface tension runs, and how many times the facings are run into one another in each. */
const FLOWS = 4, SPREAD = 4;

/**
 * Surface tension: the ways the triangles face are run into one another, as a liquid's skin evens out, and each point of `share` is moved that far (0 to 1) to suit them. The points also slide apart evenly, and after
 * every round the volume is put back, so that a thin handle does not shrink away. No edge is spared: what is under the brush flows.
 */
export function tension(m: SculptMesh, share: ReadonlyMap<number, number>): void {
  const mine = [...share].filter(([v, by]) => by > 0 && m.vt[v]!.length);
  const touched = [...new Set(mine.flatMap(([v]) => m.vt[v]!))];
  if (!touched.length) return;
  const near = new Map(touched.map((t) => [t, [...new Set(corners(m, t).flatMap((v) => m.vt[v]!))]]));
  const joined = new Map(mine.map(([v]) => [v, neighbours(m, v)]));
  const twice = (t: number): Point => { const [a, b, c] = corners(m, t); return cross(sub(pos(m, b), pos(m, a)), sub(pos(m, c), pos(m, a))); };
  const holds = (): number => touched.reduce((sum, t) => { const [a, b, c] = corners(m, t); return sum + dot(pos(m, a), cross(pos(m, b), pos(m, c))) / 6; }, 0);
  const along = (d: Point): Point => { if (!m.up) return d; const k = dot(d, m.up); return [m.up[0] * k, m.up[1] * k, m.up[2] * k]; };
  const shift = (moves: Point[]): void => mine.forEach(([v], i) => { const p = pos(m, v), d = along(moves[i]!); put(m, v, p[0] + d[0], p[1] + d[1], p[2] + d[2]); });
  const whole = holds();
  for (let round = 0; round < FLOWS; round++) {
    let way = new Map<number, Point>();
    const area = new Map<number, number>();
    const look = (t: number): Point => {
      let n = way.get(t);
      if (!n) { const x = twice(t); area.set(t, length(x) / 2); way.set(t, (n = unit(x))); }
      return n;
    };
    for (const list of near.values()) for (const t of list) look(t);
    for (let s = 0; s < SPREAD; s++) {
      const next = new Map(way);
      for (const [t, list] of near) {
        const sum: Point = [0, 0, 0];
        for (const u of list) { const n = way.get(u)!, w = area.get(u)! + 1e-6; sum[0] += n[0] * w; sum[1] += n[1] * w; sum[2] += n[2] * w; }
        next.set(t, unit(sum));
      }
      way = next;
    }
    for (let step = 0; step < 3; step++) {
      shift(mine.map(([v, by]): Point => {
        const p = pos(m, v), sum: Point = [0, 0, 0];
        let total = 0;
        for (const t of m.vt[v]!) {
          const [a, b, c] = corners(m, t), pa = pos(m, a), pb = pos(m, b), pc = pos(m, c), size = length(twice(t)) / 2, n = way.get(t)!;
          const off = size * dot(n, sub([(pa[0] + pb[0] + pc[0]) / 3, (pa[1] + pb[1] + pc[1]) / 3, (pa[2] + pb[2] + pc[2]) / 3], p));
          sum[0] += n[0] * off; sum[1] += n[1] * off; sum[2] += n[2] * off; total += size;
        }
        const k = total ? by / total : 0;
        return [sum[0] * k, sum[1] * k, sum[2] * k];
      }));
    }
    const facing = (v: number): Point => unit(m.vt[v]!.reduce((sum, t): Point => { const n = way.get(t)!; return [sum[0] + n[0], sum[1] + n[1], sum[2] + n[2]]; }, [0, 0, 0] as Point));
    // each point slides toward the middle of its neighbours, along the surface only, so that pinched places open out
    shift(mine.map(([v, by]): Point => {
      const p = pos(m, v), list = joined.get(v)!, n = facing(v), middle: Point = [0, 0, 0];
      for (const u of list) { const q = pos(m, u); middle[0] += q[0] / list.length; middle[1] += q[1] / list.length; middle[2] += q[2] / list.length; }
      const d = sub(middle, p), out = dot(d, n), k = 0.5 * by;
      return [(d[0] - n[0] * out) * k, (d[1] - n[1] * out) * k, (d[2] - n[2] * out) * k];
    }));
    // what the flow took from the volume is given back, evenly over what flowed
    const skin = mine.reduce((sum, [v, by]) => sum + (by * m.vt[v]!.reduce((s, t) => s + length(twice(t)) / 2, 0)) / 3, 0);
    const lift = skin ? (whole - holds()) / skin : 0;
    shift(mine.map(([v, by]): Point => { const n = facing(v); return [n[0] * lift * by, n[1] * lift * by, n[2] * lift * by]; }));
  }
}

/** The furthest a stroke of Polish takes a corner from where it found it, mm. */
const POLISH_MOST = 0.6;

const surfaceOf = (m: SculptMesh): Surface => ({ at: (v) => pos(m, v), faces: (v) => m.vt[v]!, corners: (t) => corners(m, t), near: (v) => neighbours(m, v) });

/** A corner drawn to `to`; on the sheet of a face, only out of or into the face. */
function draw(m: SculptMesh, v: number, to: Point): void {
  if (!m.up) return put(m, v, ...to);
  const p = pos(m, v), by = dot(sub(to, p), m.up);
  put(m, v, p[0] + m.up[0] * by, p[1] + m.up[1] * by, p[2] + m.up[2] * by);
}

/** Polish: each corner of `share` moved so that the surface bends evenly there (`fairing.ts`). */
export function polishBend(m: SculptMesh, share: ReadonlyMap<number, number>, wave: number, edges: boolean | ((v: number) => boolean) = true): void {
  const had = (m.polished ??= new Map());
  const mine = new Map([...share].filter(([v, by]) => by > 0 && m.vt[v]!.length));
  for (const [v, to] of polishMoves(surfaceOf(m), mine, wave, (u) => rim(m, u), edges)) {
    const from = had.get(v) ?? pos(m, v), gone = sub(to, from), far = length(gone), k = far > POLISH_MOST ? POLISH_MOST / far : 1;
    had.set(v, from);
    draw(m, v, [from[0] + gone[0] * k, from[1] + gone[1] * k, from[2] + gone[2] * k]);
  }
}

/** One pass of Polish over everything, as part of the stroke begun. */
/** Every ridge of the body gone along with Magic smooth's edge step, so it comes out a clean edge (within a stroke). `only` leaves out those elsewhere. */
export function crispRidges(m: SculptMesh, protect: number, soft: number, only?: (p: Point) => boolean, radius = 8): void {
  const keep = keeping(m, protect);
  if (!keep) return;
  const u = strokeHad(m).u, apart = 4 * u, taken = new Map<string, Point[]>(), along: Point[] = [];
  const cell = (p: Point): number[] => p.map((x) => Math.floor(x / apart));
  for (let v = 0; v < m.vt.length; v++) {
    if (!m.vt[v]!.length || !keep(v)) continue;
    const p = pos(m, v), [x, y, z] = cell(p) as [number, number, number];
    let near = false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) near ||= !!taken.get(`${x + i},${y + j},${z + k}`)?.some((q) => length(sub(q, p)) < apart);
    if (near || (only && !only(p))) continue;
    const at = `${x},${y},${z}`, list = taken.get(at);
    if (list) list.push(p); else taken.set(at, [p]);
    along.push(p);
  }
  for (const p of along) sharpen(m, p, radius * u, 0.6, protect, soft, MAX_SCULPT_TRIANGLES);
}
export function polishWhole(m: SculptMesh, wave: number, edges: boolean | ((v: number) => boolean) = true): void {
  const share = new Map<number, number>();
  for (let v = 0; v < m.vt.length; v++) if (m.vt[v]!.length) share.set(v, 1);
  for (let round = 0; round < 3; round++) polishBend(m, share, wave, edges);
}

/** The triangles among the corners of `area` made about `size` across: long edges split, short ones joined, diagonals turned, corners spread. `area` follows the corners made and lost. */
function evenTriangles(m: SculptMesh, area: Set<number>, size: number, passes: number): void {
  const edges = (): [number, number][] => {
    const out: [number, number][] = [];
    for (const a of area) for (const b of neighbours(m, a)) if (a < b && area.has(b)) out.push([a, b]);
    return out;
  };
  const joined = (a: number, b: number): boolean => m.vt[a]!.some((t) => corners(m, t).includes(b));
  for (let pass = 0; pass < passes; pass++) {
    for (const [a, b] of edges().filter(([a, b]) => dist(m, a, b) > (4 / 3) * size).sort((x, y) => dist(m, y[0], y[1]) - dist(m, x[0], x[1]))) {
      if (!joined(a, b) || dist(m, a, b) <= (4 / 3) * size) continue;
      const cut = splitEdge(m, a, b);
      if (cut) area.add(cut.v);
    }
    for (const [a, b] of edges()) if (area.has(a) && area.has(b) && joined(a, b) && dist(m, a, b) < 0.75 * size && join(m, a, b, 1.5 * size)) area.delete(b);
    for (const [a, b] of edges()) if (joined(a, b)) flip(m, a, b);
    relax(m, [...area], 0.6);
  }
}

/** How far round a point the Magic brush's patch looks, and the waves its Polish takes out, mm on a body about 108 across; a part thinner than `THIN` is read as a tube. */
const MAGIC_REACH = 5, MAGIC_WAVE = 18, THIN = 16, SOFTEN = 0.8, TOWARD = 0.4, EASE = 3, ROUNDING = 0.7, TURN = ((15 * Math.PI) / 180) ** 2, KEPT = Math.cos((45 * Math.PI) / 180), LEVEL = Math.cos((15 * Math.PI) / 180);

function strokeHad(m: SculptMesh): NonNullable<SculptMesh["magicked"]> {
  return (m.magicked ??= ((u) => ({ u, ask: thicknessOf(m.P.slice(), m.T.slice(), u), thick: new Map<number, number>(), laid: new Set<number>(), at: [] as Point[] } as NonNullable<SculptMesh["magicked"]>))(measure(m.P)));
}
/** Whether the heavy work is due: it reaches the whole brush, so it is done each time the brush has moved half its radius, there or back; each mirrored touch moves along its own way. */
function due(at: Point[], c: Point, radius: number): boolean {
  let near = -1;
  at.forEach((p, i) => { if (length(sub(p, c)) < radius && (near < 0 || length(sub(p, c)) < length(sub(at[near]!, c)))) near = i; });
  if (near < 0) at.push(c);
  else if (length(sub(at[near]!, c)) < 0.5 * radius) return false;
  else at[near] = c;
  if (at.length > 8) at.shift();
  return true;
}
/**
 * The Magic brush: each corner of `share` is treated by what it is part of. A thin part (a handle) is laid on a tube (`tube.ts`); a thick one is drawn onto its smooth form and polished, both of which leave
 * sharp edges, a rim, as they are. In between, a share of each. With `wipe`, edges and ridges are rounded off instead.
 */
export function magic(m: SculptMesh, c: Point, radius: number, strength: number, protect: number, soft = 0, cap = MAX_SCULPT_TRIANGLES): void {
  const wipe = protect <= 0;
  const had = strokeHad(m);
  if (!due(had.at, c, radius)) return;
  evenThin(m, c, radius, cap);
  const share = new Map<number, number>();
  for (const t of reached(m, c, radius)) for (const v of corners(m, t)) {
    const k = Math.min(1, Math.max(0, (1 - length(sub(pos(m, v), c)) / radius) * 2));
    if (k > 0 && !rim(m, v)) share.set(v, strength * k);
  }
  const thick = new Map<number, number>();
  let slim = false;
  for (const [v, by] of share) {
    if (!m.vt[v]!.length) continue;
    const k = Math.max(0, Math.min(1, (THIN * had.u - thickAt(m, v)) / (4 * had.u)));
    if (k > 0) slim = true;
    if (k < 1) thick.set(v, by * (1 - k));
  }
  if (slim) { layTube(m, c, radius, strength, wipe); ease(m, c, radius, strength, keeping(m, protect, c, radius)); }
  if (thick.size) {
    for (const v of had.laid) thick.delete(v);
    const keep = keeping(m, protect, c, radius);
    smoothForm(m, thick, MAGIC_REACH * had.u, keep); polishBend(m, thick, MAGIC_WAVE * had.u, keep);
    if (wipe) roundOff(m, [...thick.keys()], [...thick.values()]);
  }
  if (!wipe) sharpen(m, c, radius, strength, protect, soft, cap);
}
/**
 * The edges under the brush made clean, and rounded to the radius `soft`: each corner of the mesh goes onto the sheet of its own side (`edge.ts`), stopping where the two cross, and the triangles that reach across are cut there, so that the
 * edge has sides along it. A thin part, and what is close to one (a handle and where it joins), is left alone.
 */
function sharpen(m: SculptMesh, c: Point, radius: number, strength: number, protect: number, soft: number, cap: number): void {
  const had = strokeHad(m), u = had.u, turned = turnedAt(protect), knife = soft <= 0, r = knife ? 0 : Math.max(ROUNDEST_LEAST, soft) * u; // (a smaller round than that the triangles cannot show: it came out ragged)
  // (the edges are read off the shape as the stroke found it, so going over one again does not creep)
  had.edges ??= edgeReader(m.P.slice(), m.T.slice(), u);
  const find = had.edges(c, radius, turned)?.corner;
  if (!find) return;
  const slim = [...slimUnder(m, c, radius + 4 * u)].map((v) => pos(m, v));
  const under = (): Set<number> => new Set([...reached(m, c, radius)].flatMap((t) => corners(m, t)));
  const meet = new Map<number, Corner>(), full = new Set<number>();
  for (const v of under()) {
    const p = pos(m, v), k = Math.min(1, 3 * strength * Math.max(0, Math.min(1, 5 * (1 - length(sub(p, c)) / radius))));
    if (!k || rim(m, v) || slim.some((q) => length(sub(q, p)) < 4 * u)) continue;
    const corner = find(p);
    if (!corner) continue;
    const to = corner.onto(p, r), move = sub(to, p);
    // (a tooth can stand well off the corner it belongs to; further than this the sheets are not to be believed)
    if (length(move) > 6 * u) continue;
    put(m, v, p[0] + k * move[0], p[1] + k * move[1], p[2] + k * move[2]);
    meet.set(v, corner);
    if (k === 1) full.add(v);
  }
  // (corners already close to the line go onto it; then a side that reaches from one sheet to the other is cut where they cross)
  const onLine = new Set<number>();
  for (const v of knife ? full : []) {
    const p = pos(m, v), q = meet.get(v)!.line(p), round = neighbours(m, v);
    if (q && length(sub(q, p)) < (0.35 * round.reduce((sum, o) => sum + dist(m, v, o), 0)) / round.length) { put(m, v, q[0], q[1], q[2]); onLine.add(v); }
  }
  for (const a of knife ? full : []) for (const b of neighbours(m, a)) {
    if (!full.has(b) || onLine.has(a) || onLine.has(b) || m.live >= cap) continue;
    const corner = meet.get(a)!;
    if (corner.side(pos(m, a)) === corner.side(pos(m, b))) continue;
    const half: Point = [(m.P[3 * a]! + m.P[3 * b]!) / 2, (m.P[3 * a + 1]! + m.P[3 * b + 1]!) / 2, (m.P[3 * a + 2]! + m.P[3 * b + 2]!) / 2], q = corner.line(half);
    if (!q || length(sub(q, half)) > 2 * u) continue;
    const cut = splitEdge(m, a, b);
    if (!cut) continue;
    put(m, cut.v, q[0], q[1], q[2]);
    meet.set(cut.v, corner); onLine.add(cut.v);
  }
  // (needles beside the line are closed up, and the line is evened along itself)
  for (const a of [...meet.keys()]) {
    if (!m.vt[a]?.length) continue;
    for (const b of neighbours(m, a)) {
      if (dist(m, a, b) > 0.55 * u || (onLine.has(b) && !onLine.has(a))) continue;
      if (!join(m, a, b, Infinity, true)) continue;
      meet.delete(b); onLine.delete(b); had.thick.delete(b);
      break;
    }
  }
  // (what is beside the line is spread evenly on its own sheet, so that nothing is left folded over it)
  for (let round = 0; round < 3; round++) for (const v of full) {
    if (onLine.has(v) || !m.vt[v]?.length || !meet.has(v)) continue;
    const around = neighbours(m, v), p = pos(m, v);
    const mean = around.reduce((s, o) => { const q = pos(m, o); return [s[0] + q[0] / around.length, s[1] + q[1] / around.length, s[2] + q[2] / around.length] as Point; }, [0, 0, 0] as Point);
    const to = meet.get(v)!.onto(mean, r);
    if (length(sub(to, p)) < 1.2 * u) put(m, v, to[0], to[1], to[2]);
  }
  for (let round = 0; round < 8; round++) for (const v of onLine) {
    const along = neighbours(m, v).filter((o) => onLine.has(o));
    if (along.length < 2) continue;
    const mean = along.reduce((s, o) => { const q = pos(m, o); return [s[0] + q[0] / along.length, s[1] + q[1] / along.length, s[2] + q[2] / along.length] as Point; }, [0, 0, 0] as Point);
    const p = pos(m, v), q = meet.get(v)!.line(mean);
    if (q && length(sub(q, p)) < u) put(m, v, p[0] + 0.6 * (q[0] - p[0]), p[1] + 0.6 * (q[1] - p[1]), p[2] + 0.6 * (q[2] - p[2]));
  }
  // (where the line is still doubled back on itself, it is opened out and laid on the sheets again)
  for (let round = 0; round < 2; round++) {
    const at = new Map([...meet.keys()].filter((v) => m.vt[v]?.length).map((v) => [v, pos(m, v)]));
    unfold(m, at.keys());
    for (const [v, was] of at) if (length(sub(pos(m, v), was)) > 0.01 * u) {
      const to = meet.get(v)!.onto(pos(m, v), r);
      if (length(sub(to, pos(m, v))) < 2 * u) put(m, v, ...to);
    }
  }
  unfold(m, [...meet.keys()].filter((v) => m.vt[v]?.length));
}

/** The corners of a thin part under the brush. */
function slimUnder(m: SculptMesh, c: Point, radius: number): number[] {
  const had = m.magicked!, out = new Set<number>();
  for (const t of reached(m, c, radius)) for (const v of corners(m, t)) if (!rim(m, v) && length(sub(pos(m, v), c)) < radius && thickAt(m, v) < THIN * had.u) out.add(v);
  return [...out];
}

/**
 * The triangles of a thin part under the brush made about as large as they are there to begin with, by the splitting, joining and turning the other brushes use: a long sliver is cut and a crowded spot thinned,
 * so that there are points where the form wants them. Nothing goes finer or coarser than that size, however long it is brushed.
 */
function evenThin(m: SculptMesh, c: Point, radius: number, cap: number): void {
  const had = m.magicked!, area = new Set(slimUnder(m, c, radius));
  if (area.size < 3 || m.live >= cap) return;
  if (had.size === undefined) {
    const lengths: number[] = [];
    for (const a of area) for (const b of neighbours(m, a)) lengths.push(dist(m, a, b));
    had.size = lengths.sort((x, y) => x - y)[lengths.length >> 1]!;
  }
  const before = new Set(area);
  evenTriangles(m, area, had.size, 1);
  mend(m, area);
  for (const v of before) if (!area.has(v) || !m.vt[v]!.length) { had.thick.delete(v); had.laid.delete(v); }
  // (a corner just made is as thick as those round it: its own reading would be of a shape that has changed)
  for (const v of area) if (!before.has(v) && m.vt[v]!.length) {
    const round = neighbours(m, v).filter((o) => before.has(o));
    if (round.length) had.thick.set(v, round.reduce((sum, o) => sum + thickAt(m, o), 0) / round.length);
    had.laid.add(v);
  }
}

/**
 * The badly made triangles of a thin part under the brush put right, which the other brushes' handling leaves as they are because it takes anything sharp to be meant: a corner with only three triangles, a little
 * pyramid, is taken away, and a side between two triangles is turned to the other diagonal where the surface then bends less there. Only the second can touch a ridge, and along one it makes the ridge run clean.
 */
function mend(m: SculptMesh, area: Set<number>): void {
  for (const v of [...area]) {
    if (m.vt[v]?.length !== 3 || rim(m, v)) continue;
    const round = neighbours(m, v);
    if (round.length !== 3 || round.some((u) => m.vt[u]!.length <= 3)) continue;
    // (the one triangle that takes their place goes round the way they did: after x, y in the first comes z)
    const next = new Map<number, number>();
    for (const t of m.vt[v]!) { const c = corners(m, t), i = c.indexOf(v); next.set(c[(i + 1) % 3]!, c[(i + 2) % 3]!); }
    const x = round[0]!, y = next.get(x), z = y === undefined ? undefined : next.get(y);
    if (y === undefined || z === undefined || m.vt[x]!.some((t) => { const c = corners(m, t); return !c.includes(v) && c.includes(y) && c.includes(z); })) continue;
    for (const t of m.vt[v]!.slice()) dropTri(m, t);
    addTri(m, x, y, z);
    m.freeV.push(v);
    area.delete(v);
  }
  const normalOf = (x: number, y: number, z: number): Point => unit(cross(sub(pos(m, y), pos(m, x)), sub(pos(m, z), pos(m, x))));
  const bend = (x: Point, y: Point): number => Math.acos(Math.max(-1, Math.min(1, dot(x, y)))) ** 2;
  for (const a of area) for (const b of neighbours(m, a)) {
    if (!area.has(b)) continue;
    const both = m.vt[a]!.filter((t) => m.vt[b]!.includes(t));
    if (both.length !== 2 || m.vt[a]!.length <= 3 || m.vt[b]!.length <= 3) continue;
    const goes = (t: number): boolean => { const c = corners(m, t); return c[(c.indexOf(a) + 1) % 3] === b; };
    const [first, second] = goes(both[0]!) ? [both[0]!, both[1]!] : [both[1]!, both[0]!];
    const c = corners(m, first).find((u) => u !== a && u !== b)!, d = corners(m, second).find((u) => u !== a && u !== b)!;
    if (c === d || m.vt[c]!.some((t) => corners(m, t).includes(d))) continue;
    const n1 = triNormal(m, first), n2 = triNormal(m, second), was = bend(n1, n2);
    if (was < TURN) continue;
    // (what the four triangles beyond face, across a-c, c-b, b-d and d-a)
    const beyond = ([[a, c], [c, b], [b, d], [d, a]] as const).map(([x, y]) => m.vt[x]!.find((t) => !both.includes(t) && m.vt[y]!.includes(t)));
    if (beyond.some((t) => t === undefined)) continue;
    const out = beyond.map((t) => triNormal(m, t!));
    const one = normalOf(a, d, c), two = normalOf(d, b, c);
    const before = was + bend(n1, out[0]!) + bend(n1, out[1]!) + bend(n2, out[2]!) + bend(n2, out[3]!);
    const after = bend(one, two) + bend(one, out[0]!) + bend(two, out[1]!) + bend(two, out[2]!) + bend(one, out[3]!);
    const whole = unit([n1[0] + n2[0], n1[1] + n2[1], n1[2] + n2[2]]);
    if (after > 0.8 * before || dot(one, whole) < 0.3 || dot(two, whole) < 0.3) continue;
    dropTri(m, first); dropTri(m, second);
    addTri(m, a, d, c); addTri(m, d, b, c);
  }
}

/** A little smoothing of a thin part under the brush, in and then out again (Taubin's two steps), which takes the jagged places off its edges without making it any thinner. */
function ease(m: SculptMesh, c: Point, radius: number, strength: number, keep: ((v: number) => boolean) | false): void {
  const had = m.magicked!, verts = slimUnder(m, c, radius);
  const share = verts.map((v) => Math.min(1, Math.max(0, (1 - length(sub(pos(m, v), c)) / radius) * 2)) * Math.min(1, strength));
  const round = verts.map((v) => neighbours(m, v));
  for (let step = 0; step < 2 * EASE; step++) {
    const by = step % 2 ? -0.64 : 0.6;
    const next = verts.map((v, i): Point => {
      const p = pos(m, v), mid: Point = [0, 0, 0];
      for (const o of round[i]!) { const q = pos(m, o); for (let k = 0; k < 3; k++) mid[k]! += q[k]! / round[i]!.length; }
      return [p[0] + by * share[i]! * (mid[0] - p[0]), p[1] + by * share[i]! * (mid[1] - p[1]), p[2] + by * share[i]! * (mid[2] - p[2])];
    });
    verts.forEach((v, i) => put(m, v, ...next[i]!));
  }
  roundOff(m, verts, share, keep);
  verts.forEach((v, i) => { if (share[i]! > 0) had.laid.add(v); });
}

/**
 * Bends are rounded off: each corner on one is drawn toward the middle of its neighbours, the more the sharper it is. A shallow one left as it is would be drawn as teeth, sharp where it is a little over
 * the drawing's angle and soft where it is under. A real edge, sharper than that and on a line (`keep`), is left.
 */
function roundOff(m: SculptMesh, verts: readonly number[], share: readonly number[], keep: ((v: number) => boolean) | false = false): void {
  for (let pass = 0; pass < 2; pass++) {
    const moves: [number, Point][] = [];
    verts.forEach((v, i) => {
      const spread = spreadAt(m, v), bent = Math.max(0, Math.min(1, (LEVEL - spread) / (LEVEL - CREASE)));
      if (!bent || !share[i] || (keep && spread < KEPT && keep(v))) return;
      const p = pos(m, v), round = neighbours(m, v), mid: Point = [0, 0, 0];
      for (const o of round) { const q = pos(m, o); for (let k = 0; k < 3; k++) mid[k]! += q[k]! / round.length; }
      const by = ROUNDING * bent * share[i]!;
      moves.push([v, [p[0] + by * (mid[0] - p[0]), p[1] + by * (mid[1] - p[1]), p[2] + by * (mid[2] - p[2])]]);
    });
    for (const [v, to] of moves) put(m, v, ...to);
  }
}

/** How thick the part is under a corner, read once a stroke. */
function thickAt(m: SculptMesh, v: number): number {
  const had = m.magicked!;
  let t = had.thick.get(v);
  if (t === undefined) {
    t = had.ask(pos(m, v), vertNormal(m, v));
    // (on a little spike the way in misses the other side, and it reads as thick: then it goes by what the corners round it read)
    if (t > THIN * had.u) {
      const round = neighbours(m, v).map((u) => had.ask(pos(m, u), vertNormal(m, u))).sort((x, y) => x - y), middle = round[round.length >> 1]!;
      if (middle < THIN * had.u) t = middle;
    }
    had.thick.set(v, t);
  }
  return t;
}

/**
 * The thin part by the brush eased toward a tube fitted to the piece of it there: each point goes a little of the way, to the middle of its neighbours and toward the tube, by as much as the strength says. So
 * the roughness softens first and the form comes out touch by touch, evenly spread; brushing on brings it all the way.
 */
function layTube(m: SculptMesh, c: Point, radius: number, strength: number, wipe: boolean): void {
  const had = m.magicked!, u = had.u, thin = THIN * u;
  const away = (v: number): number => length(sub(pos(m, v), c));
  const all: number[] = [];
  for (let v = 0; v < m.vt.length; v++) if (m.vt[v]!.length) all.push(v);
  const close = all.filter((v) => away(v) < Math.max(radius, 9 * u) && thickAt(m, v) < thin);
  if (close.length < 30) return;
  const across = close.map((v) => thickAt(m, v)).sort((x, y) => x - y)[close.length >> 1]!, half = Math.max(radius, 1.3 * across);
  const seeds: number[] = [], middles: Point[] = [];
  for (const v of all) {
    if (away(v) > half + 1.5 * across || thickAt(m, v) >= thin) continue;
    const p = pos(m, v), n = vertNormal(m, v), by = thickAt(m, v) / 2, mid: Point = [p[0] - n[0] * by, p[1] - n[1] * by, p[2] - n[2] * by];
    if (length(sub(mid, c)) < half + across / 2) { seeds.push(v); middles.push(mid); }
  }
  const line = seeds.length >= 30 ? centreLine(middles, half, u) : null;
  if (!line) return;
  const reach = new Set(seeds);
  for (let ring = 0; ring < 2; ring++) for (const v of [...reach]) for (const o of neighbours(m, v)) reach.add(o);
  const members: { v: number; at: Along }[] = [];
  for (const v of reach) { const at = line(pos(m, v)); if (Math.abs(at.s) <= 1.1 && at.r < across) members.push({ v, at }); }
  if (members.length < 60) return;
  const want = crossSection(members.map((x) => x.at), 0.3 * u, wipe ? 2 : 3);
  if (!want) return;
  // (only the thin part itself is moved, so that the flare where it meets the body is left; a spike's own thickness cannot be read, so it goes by its neighbours')
  const slim = (v: number): number => Math.max(0, Math.min(1, (thin - thickAt(m, v)) / (4 * u)));
  const on = new Map<number, number>();
  for (const { v, at } of members) {
    const round = neighbours(m, v), among = round.filter((o) => slim(o) > 0.5).length / round.length, k = among > 0.6 ? 1 : slim(v);
    if (k > 0 && at.r < 1.6 * across) on.set(v, k);
  }
  // how far each point stands proud of the tube (in or out), read for all before any is moved
  const proud = new Map<number, number>();
  const stands = (v: number): number => {
    let d = proud.get(v);
    if (d === undefined) { const at = line(pos(m, v)); proud.set(v, (d = at.r - want(at))); }
    return d;
  };
  const moves: [number, Point][] = [];
  for (const [v, part] of on) {
    const k = Math.min(1, Math.max(0, (1 - away(v) / radius) * 2)) * part * Math.min(1, strength);
    if (k <= 0 || rim(m, v)) continue;
    const p = pos(m, v), at = line(p), own = stands(v);
    if (at.r < 1e-6 || Math.abs(own) > 0.6 * across) continue;
    const round = neighbours(m, v);
    let level = 0;
    for (const o of round) level += stands(o) / round.length;
    // (the roughness, a point against its neighbours, goes first and the form slowly)
    const by = -k * (SOFTEN * (own - level) + TOWARD * own);
    moves.push([v, [0, 1, 2].map((i) => p[i]! + by * at.out[i]!) as Point]);
  }
  for (const [v, to] of moves) { put(m, v, ...to); had.laid.add(v); }
}

/** The end of a magic stroke: where points were laid on a tube, the triangles are made even again, which takes out the slivers they were left in. */
function tidyTube(m: SculptMesh): void {
  const had = m.magicked!;
  m.magicked = undefined;
  const area = new Set([...had.laid].filter((v) => m.vt[v]?.length && !rim(m, v)));
  if (!area.size) return;
  const lengths: number[] = [];
  for (const a of area) for (const b of neighbours(m, a)) lengths.push(dist(m, a, b));
  evenTriangles(m, area, lengths.sort((x, y) => x - y)[lengths.length >> 1]!, 2);
  unfold(m, [...area].filter((v) => m.vt[v]?.length));
}

/**
 * The end of a rebuild stroke: the painted area's triangles are first made even, the size of those round it (long edges split, short ones joined, diagonals turned, corners spread), then what is there is solved for
 * again from what is round it.
 */
function rebuildBlend(m: SculptMesh): void {
  const { spots, radius } = m.rebuilt!;
  m.rebuilt = undefined;
  const area = new Set<number>();
  for (let v = 0; v < m.vt.length; v++) {
    if (!m.vt[v]!.length) continue;
    const p = pos(m, v);
    if (spots.some((s) => length(sub(p, s)) < radius) && !rim(m, v)) area.add(v);
  }
  const round: number[] = [];
  for (const a of area) for (const b of neighbours(m, a)) if (!area.has(b)) for (const c of neighbours(m, b)) if (!area.has(c)) round.push(dist(m, b, c));
  if (!round.length) { m.unridged = "wide"; return; } // (nothing round it to grow from)
  const size = round.sort((x, y) => x - y)[round.length >> 1]!;
  evenTriangles(m, area, size, 6);
  const free = [...area].filter((v) => m.vt[v]?.length && !rim(m, v));
  for (const [v, to] of rebuildMoves(surfaceOf(m), free)) draw(m, v, to);
  unfold(m, free);
}

/** The points within `wide` of a dragged line, as a list with which of them are joined. */
function along(m: SculptMesh, path: readonly Point[], wide: number): { list: number[]; points: EdgePoint[] } {
  const lo = [0, 1, 2].map((k) => Math.min(...path.map((p) => p[k]!)) - wide), hi = [0, 1, 2].map((k) => Math.max(...path.map((p) => p[k]!)) + wide);
  const list: number[] = [], place = new Map<number, number>();
  for (let v = 0; v < m.vt.length; v++) {
    if (!m.vt[v]!.length || [0, 1, 2].some((k) => m.P[3 * v + k]! < lo[k]! || m.P[3 * v + k]! > hi[k]!)) continue;
    const p = pos(m, v);
    let close = length(sub(p, path[0]!));
    for (let i = 1; i < path.length; i++) {
      const d = sub(path[i]!, path[i - 1]!), t = Math.max(0, Math.min(1, dot(sub(p, path[i - 1]!), d) / (dot(d, d) || 1)));
      close = Math.min(close, length(sub(p, [path[i - 1]![0] + t * d[0], path[i - 1]![1] + t * d[1], path[i - 1]![2] + t * d[2]])));
    }
    if (close < wide) { place.set(v, list.length); list.push(v); }
  }
  return { list, points: list.map((v) => ({ at: pos(m, v), facing: vertNormal(m, v), next: neighbours(m, v).flatMap((u) => place.get(u) ?? []) })) };
}

/** The end of an edge stroke: the edge under each drag is read and drawn clean (`cleanedge.ts`). */
function layEdge(m: SculptMesh): void {
  const { paths, radius, strength, round } = m.edged!;
  m.edged = undefined;
  for (const path of paths) {
    // (twice: the second reads the sides of an edge that is already nearly clean, and takes what was left)
    for (let pass = 0; pass < 2; pass++) {
      const { list, points } = along(m, path, radius * 1.5);
      const found = edgeMoves(points, path, radius, round, strength);
      if ("why" in found) { if (!pass) m.unridged = found.why; break; }
      const moved: number[] = [];
      found.to.forEach((to, i) => {
        const v = list[i]!;
        if (!to || rim(m, v)) return;
        put(m, v, to[0], to[1], to[2]);
        moved.push(v);
      });
      // (the slivers the move has squeezed together are drawn into one: they would show as specks along the edge)
      let typical = 0, n = 0;
      for (const v of moved) for (const u of neighbours(m, v)) { typical += dist(m, v, u); n++; }
      typical /= n || 1;
      for (const v of moved) for (const u of m.vt[v]!.length ? neighbours(m, v) : []) if (m.vt[v]!.length && m.vt[u]!.length && dist(m, v, u) < 0.3 * typical) join(m, v, u, 2 * typical, true);
      unfold(m, moved);
    }
  }
}

/** The end of a ridge stroke: the corners near each drag are laid on the two sides it was read to have. */
function layRidge(m: SculptMesh): void {
  const { paths, radius, strength, round } = m.ridged!;
  m.ridged = undefined;
  for (const path of paths) {
    const lo = [0, 1, 2].map((k) => Math.min(...path.map((p) => p[k]!)) - radius), hi = [0, 1, 2].map((k) => Math.max(...path.map((p) => p[k]!)) + radius);
    const list: number[] = [], place = new Map<number, number>();
    for (let v = 0; v < m.vt.length; v++) {
      if (!m.vt[v]!.length || [0, 1, 2].some((k) => m.P[3 * v + k]! < lo[k]! || m.P[3 * v + k]! > hi[k]!)) continue;
      const p = pos(m, v);
      let close = length(sub(p, path[0]!));
      for (let i = 1; i < path.length; i++) {
        const d = sub(path[i]!, path[i - 1]!), t = Math.max(0, Math.min(1, dot(sub(p, path[i - 1]!), d) / (dot(d, d) || 1)));
        close = Math.min(close, length(sub(p, [path[i - 1]![0] + t * d[0], path[i - 1]![1] + t * d[1], path[i - 1]![2] + t * d[2]])));
      }
      if (close < radius * 1.1) { place.set(v, list.length); list.push(v); }
    }
    const points: RidgePoint[] = list.map((v) => ({ at: pos(m, v), facing: vertNormal(m, v), next: neighbours(m, v).flatMap((u) => place.get(u) ?? []) }));
    const found = ridgeMoves(points, path, radius, round);
    if ("why" in found) { m.unridged = found.why; continue; }
    const moved: number[] = [];
    found.to.forEach((to, i) => {
      const v = list[i]!;
      if (!to || rim(m, v)) return;
      // (a crest moved part of the way is still ragged: from the strength the brush starts with, it goes the whole way)
      const p = pos(m, v), share = to.share * Math.min(1, 2.5 * strength), d = sub(to.at, p);
      if (m.up) { const by = dot(d, m.up) * share; put(m, v, p[0] + m.up[0] * by, p[1] + m.up[1] * by, p[2] + m.up[2] * by); }
      else put(m, v, p[0] + d[0] * share, p[1] + d[1] * share, p[2] + d[2] * share);
      moved.push(v);
    });
    unfold(m, moved);
  }
}

/** How far apart the touches of a stroke are, as a share of the brush's radius: by the way gone and not by the speed, so a slow drag piles up no higher than a quick one. */
export const DAB_SPACING = 0.2;

/** One touch of a brush at `c`: `radius` in mm, `strength` 0 to 1. */
/** Ridge protection and Edge rounding, mm, where the settings have not been touched. */
export const PROTECT = 60, SOFT = 2;
const ROUNDEST_LEAST = 1.8;
export function dab(m: SculptMesh, brush: Brush, c: Point, radius: number, strength: number, detail: Detail, cap = MAX_SCULPT_TRIANGLES, choice: FitChoice = { shape: "auto", keep: false, round: 0, broad: 5, wave: 20 }): void {
  const line = brush === "crease" || brush === "ridge"; // (a sharp line wants triangles finer than a soft form does)
  const fine = Math.max(FINEST, radius / (line ? Math.min(24, detail * 2.5) : detail));
  const protect = choice.protect ?? PROTECT, soft = choice.soft ?? SOFT;
  const pushing = brush === "add" || brush === "sub" || line, sign = brush === "sub" || brush === "crease" ? -1 : 1;
  if (brush === "form") { // (no triangle is split or joined: the points that are there are drawn onto the form)
    const share = new Map<number, number>();
    for (const t of reached(m, c, radius)) for (const v of corners(m, t)) {
      const k = Math.min(1, Math.max(0, (1 - length(sub(pos(m, v), c)) / radius) * 2));
      if (k > 0) share.set(v, strength * k);
    }
    smoothForm(m, share, choice.broad, keeping(m, protect, c, radius));
    if (protect > 0 && due(strokeHad(m).at, c, radius)) sharpen(m, c, radius, strength, protect, soft, cap);
    return;
  }
  if (brush === "tension") { // (the same: nothing is split or joined)
    const share = new Map<number, number>();
    for (const t of reached(m, c, radius)) for (const v of corners(m, t)) {
      const k = Math.min(1, Math.max(0, (1 - length(sub(pos(m, v), c)) / radius) * 2));
      if (k > 0 && !rim(m, v)) share.set(v, strength * k);
    }
    return tension(m, share);
  }
  if (brush === "magic") return magic(m, c, radius, strength, protect, soft, cap);
  if (brush === "polish") {
    const share = new Map<number, number>();
    for (const t of reached(m, c, radius)) for (const v of corners(m, t)) {
      const k = Math.min(1, Math.max(0, (1 - length(sub(pos(m, v), c)) / radius) * 2));
      if (k > 0) share.set(v, strength * k);
    }
    polishBend(m, share, choice.wave, keeping(m, protect, c, radius));
    if (protect > 0 && due(strokeHad(m).at, c, radius)) sharpen(m, c, radius, strength, protect, soft, cap);
    return;
  }
  if (brush === "rebuild") { // (only the painted places are taken down: it is all grown again when the stroke ends)
    (m.rebuilt ??= { spots: [], radius }).spots.push(c);
    return;
  }
  if (brush === "edge") { // (the triangles are made fine enough to carry a clean edge, and the way is taken down)
    fit(m, c, radius, Math.max(FINEST, radius / Math.min(12, detail * 1.5)), cap, true);
    const e = (m.edged ??= { paths: [], radius, strength, round: choice.round });
    const path = e.paths.find((x) => length(sub(x[x.length - 1]!, c)) < radius * 0.9);
    if (path) path.push(c); else e.paths.push([c]);
    return;
  }
  const near = fit(m, c, radius, fine, cap, pushing || brush === "inflate" || brush === "deflate" || brush === "pinch" || brush === "spread");
  if (brush === "fit" && choice.shape === "ridge") { // (only the way is taken down: the two sides are read from all of it when the stroke ends)
    const r = (m.ridged ??= { paths: [], radius, strength, round: choice.round });
    const path = r.paths.find((x) => length(sub(x[x.length - 1]!, c)) < radius * 0.9);
    if (path) path.push(c); else r.paths.push([c]);
    return;
  }
  if (brush === "fit") return settle(m, c, radius, strength, near, choice);
  const set = new Set<number>();
  for (const t of near) for (const v of corners(m, t)) if (length(sub(pos(m, v), c)) < radius * (pushing ? 1.3 : 1)) set.add(v);
  const verts = [...set].filter((v) => !rim(m, v));
  if (!verts.length) return;
  if (pushing) return lay(m, verts, c, radius, strength, sign, fine, line);
  const fall = verts.map((v) => { const t = length(sub(pos(m, v), c)) / radius; return Math.max(0, 1 - t * t) ** 2; });
  if (brush === "inflate" || brush === "deflate") return inflate(m, verts, fall, (brush === "deflate" ? -1 : 1) * strength * radius * 0.07, fine);
  if (brush === "pinch" || brush === "spread") return pinch(m, verts, c, radius, (brush === "spread" ? -0.6 : 1) * strength * 0.3, fine);
  if (brush === "smooth") {
    // (each touch goes over its place many times, the more the stronger the brush: a ripple goes in a stroke or two. It fades out softly to the rim: full weight far out left a corner there)
    const around = verts.map((v) => neighbours(m, v)), share = fall.map((f) => f * Math.min(0.7, 0.25 + strength));
    for (let pass = Math.round(3 + 12 * strength); pass > 0; pass--) {
      const next = verts.map((v, i) => {
        const p = pos(m, v), near = around[i]!;
        return p.map((x, k) => x + share[i]! * (near.reduce((a, u) => a + m.P[3 * u + k]!, 0) / near.length - x)) as Point;
      });
      const up = m.up;
      verts.forEach((v, i) => {
        if (!up) return put(m, v, ...next[i]!);
        const p = pos(m, v), by = dot(sub(next[i]!, p), up);
        put(m, v, p[0] + up[0] * by, p[1] + up[1] * by, p[2] + up[2] * by);
      });
    }
    fair(m, verts, fall.map((f) => f * Math.min(1, 1.4 * strength)));
    if (!m.up) { const over = (m.smoothed ??= { of: new Set<number>(), size: fine }); for (const v of verts) over.of.add(v); }
    return;
  }
  const n: Point = [0, 0, 0], mid: Point = [0, 0, 0];
  let weight = 0;
  verts.forEach((v, i) => { const q = vertNormal(m, v), p = pos(m, v), w = fall[i]!; for (let k = 0; k < 3; k++) { n[k]! += q[k]! * w; mid[k]! += p[k]! * w; } weight += w; });
  const way = m.up ?? unit(n), centre = mid.map((x) => x / (weight || 1)) as Point;
  verts.forEach((v, i) => {
    const p = pos(m, v), by = -strength * fall[i]! * dot(sub(p, centre), way);
    put(m, v, p[0] + way[0] * by, p[1] + way[1] * by, p[2] + way[2] * by);
  });
  relax(m, verts, 0.5);
}

/** How far the surface may turn from the touched place and still be fitted with it. */
const ROUND_BEND = Math.cos((50 * Math.PI) / 180), ALONG = Math.cos((37 * Math.PI) / 180);

const ONE_SIDE = Math.cos((27 * Math.PI) / 180);
const OWN_SIDE = Math.cos((30 * Math.PI) / 180);

/**
 * Whether the triangles are two faces meeting at a sharp edge: the ways they face then gather round two directions well apart with little between, where a round surface faces every way from one to the other.
 * Answers with the two directions, or null.
 */
function edgeUnder(m: SculptMesh, tris: readonly number[], faced?: (t: number) => Point): [Point, Point] | null {
  if (tris.length < 8) return null;
  const facing = tris.map(faced ?? ((t) => triNormal(m, t)));
  // (all within half of the angle below of the first: no two of them can be that far apart, so there are no two sides, and most patches end here)
  if (facing.every((n) => dot(n, facing[0]!) > ONE_SIDE)) return null;
  const area = tris.map((t) => { const [a, b, d] = corners(m, t); return length(cross(sub(pos(m, b), pos(m, a)), sub(pos(m, d), pos(m, a)))); });
  const total = area.reduce((x, y) => x + y, 0);
  const furthest = (from: Point): Point => facing.reduce((best, n) => (dot(n, from) < dot(best, from) ? n : best), facing[0]!);
  let one = furthest(facing[0]!), two = furthest(one);
  let side: number[] = [];
  for (let round = 0; round < 6; round++) {
    side = facing.map((n) => (dot(n, one) >= dot(n, two) ? 0 : 1));
    const sum: [Point, Point] = [[0, 0, 0], [0, 0, 0]];
    facing.forEach((n, i) => { for (let k = 0; k < 3; k++) sum[side[i]!]![k]! += n[k]! * area[i]!; });
    one = unit(sum[0]); two = unit(sum[1]);
  }
  const apart = Math.acos(Math.max(-1, Math.min(1, dot(one, two))));
  if (apart < (55 * Math.PI) / 180) return null;
  let first = 0, between = 0;
  facing.forEach((n, i) => {
    if (!side[i]) first += area[i]!;
    if (Math.acos(Math.max(-1, Math.min(1, dot(n, side[i] ? two : one)))) > 0.3 * apart) between += area[i]!;
  });
  return first > 0.08 * total && first < 0.92 * total && between < 0.15 * total ? [one, two] : null;
}

/**
 * One touch of the Fit brush: the surface under it is fitted, a little wider than the brush so that it runs on into what is round it, and the corners are drawn onto it. Only what is joined to the touched place without
 * a sharp edge between counts, so an edge stays an edge.
 */
function settle(m: SculptMesh, c: Point, radius: number, strength: number, near: ReadonlySet<number>, choice: FitChoice): void {
  const reach = radius * 1.3, facing = new Map<number, Point>();
  // (the way the surface faces, evened over the neighbours, so that bumps do not count as edges)
  const own = new Map<number, Point>();
  const ownWay = (v: number): Point => { let n = own.get(v); if (!n) own.set(v, (n = vertNormal(m, v))); return n; };
  const way = (v: number): Point => {
    let n = facing.get(v);
    if (!n) {
      const sum: Point = [...ownWay(v)];
      for (const u of neighbours(m, v)) { const q = ownWay(u); sum[0] += q[0]; sum[1] += q[1]; sum[2] += q[2]; }
      facing.set(v, (n = unit(sum)));
    }
    return n;
  };
  let seed = -1, closest = Infinity;
  for (const t of near) for (const v of corners(m, t)) { const d = length(sub(pos(m, v), c)); if (d < closest) { closest = d; seed = v; } }
  if (seed < 0) return;
  const patch = [seed], seen = new Set(patch);
  for (let k = 0; k < patch.length; k++) {
    for (const u of neighbours(m, patch[k]!)) {
      if (seen.has(u) || length(sub(pos(m, u), c)) > reach) continue;
      seen.add(u);
      if (dot(way(u), way(patch[k]!)) > ALONG && dot(way(u), way(seed)) > ROUND_BEND) patch.push(u);
    }
  }
  const far = (v: number): number => length(sub(pos(m, v), c)) / radius;
  const draw = (verts: readonly number[], surface: Fitted): void => {
    for (const v of verts) {
      // full over the middle, dying away over the outer half
      const t = Math.min(1, Math.max(0, (1 - far(v)) * 2)), share = strength * t * t * (3 - 2 * t);
      if (share <= 0 || rim(m, v)) continue;
      const p = pos(m, v), q = surface.near(p), d = sub(q, p);
      if (length(d) > radius * 0.5) continue; // (another part of the body, which the surface says nothing about)
      if (m.up) { const by = dot(d, m.up) * share; put(m, v, p[0] + m.up[0] * by, p[1] + m.up[1] * by, p[2] + m.up[2] * by); }
      else put(m, v, p[0] + d[0] * share, p[1] + d[1] * share, p[2] + d[2] * share);
    }
  };
  const fitted = (verts: readonly number[]): Fitted | null => choice.shape === "ridge" ? null : fitSurface(verts.map((v) => pos(m, v)), verts.map(way), verts.map((v) => 0.25 + Math.max(0, 1 - far(v) ** 2) ** 2), choice.shape);

  // a sharp edge under the brush: each side is fitted by itself, and what lies on the edge is left where it is
  const sides = edgeUnder(m, [...near].filter((t) => m.T[3 * t]! >= 0));
  if (sides) {
    for (const side of sides) {
      const own = new Set<number>();
      for (const t of near) for (const v of corners(m, t)) {
        if (length(sub(pos(m, v), c)) <= reach && m.vt[v]!.every((u) => dot(triNormal(m, u), side) > OWN_SIDE)) own.add(v);
      }
      const surface = fitted([...own]);
      if (surface) draw([...own], surface);
    }
    return;
  }
  const kept = choice.keep ? m.fitted?.find((f) => length(sub(f.at, c)) < radius * 0.6) : undefined;
  const surface = kept?.surface ?? fitted(patch);
  if (!surface) return;
  if (kept) kept.at = c; else if (choice.keep) (m.fitted ??= []).push({ at: c, surface });
  draw(patch, surface);
}

/** One touch of add or remove: the corners under it are raised (or sunk) along the brush's way from the touch before. */
function lay(m: SculptMesh, verts: readonly number[], c: Point, radius: number, strength: number, sign: number, size: number, sharp = false): void {
  const l = (m.laying ??= { of: new Map<number, Laid>(), routes: [], radius, top: strength * radius * (sharp ? 0.5 : 0.4), sign, size, sharp });
  // (the touch is on the surface as it has been raised: the way the brush goes is kept on the surface as the stroke found it)
  const lift: Point = [0, 0, 0];
  let total = 0;
  for (const v of verts) {
    const p = pos(m, v), was = l.of.get(v)?.at ?? p, w = Math.max(0, 1 - (length(sub(p, c)) / (radius / 2)) ** 2);
    for (let k = 0; k < 3; k++) lift[k]! += (p[k]! - was[k]!) * w;
    total += w;
  }
  let from: Point = total ? [c[0] - lift[0] / total, c[1] - lift[1] / total, c[2] - lift[2] / total] : c;
  if (l.sharp) { // (a sharp line is deep and narrow: how far the touch has been moved is read at the nearest corner, not on average, or the line goes up and down)
    let near = Infinity;
    for (const v of verts) {
      const p = pos(m, v), far = length(sub(p, c));
      if (far >= near) continue;
      near = far;
      const was = l.of.get(v)?.at ?? p;
      from = [c[0] - p[0] + was[0], c[1] - p[1] + was[1], c[2] - p[2] + was[2]];
    }
  }
  // (a mirrored stroke has two routes: a touch goes on the one that ends near it)
  let route = l.routes.find((r) => length(sub(r[r.length - 1]!, from)) < radius * 0.6);
  if (!route) l.routes.push((route = [from]));
  const prev = route[route.length - 1]!;
  route.push(from);
  // (on a whole body each corner is pushed its own way out, so a layer goes on, or comes off, evenly round an edge; a face's sheet moves only off its face)
  // (a crease moves all it reaches one way, the way out of the surface there: each wall of a groove pushed its own way, the two cross under it and the surface tears)
  const out = m.up ? null : l.sharp ? oneWay(m, verts) : ways(m, verts);
  verts.forEach((v, i) => {
    let was = l.of.get(v);
    const fall = (l.sharp ? crest : dome)(was?.at ?? pos(m, v), prev, from, radius, was?.way ?? (out ? out[i]! : m.up!));
    if (!was) {
      if (!fall) return;
      l.of.set(v, (was = { at: pos(m, v), way: out ? out[i]! : m.up!, h: 0 }));
    }
    was.h = Math.max(was.h, l.top * fall);
    const by = sign * was.h;
    put(m, v, was.at[0] + was.way[0] * by, was.at[1] + was.way[1] * by, was.at[2] + was.way[2] * by);
  });
}

/**
 * A crease's height: highest on the line, falling straight off it, and dying away softly at the rim. How far a point is from the line is measured along the surface (`way` is out of it): the brush's way is only nearly on the
 * surface, and measured straight across the height would come and go along the line, in beads.
 */
function crest(p: Point, a: Point, b: Point, radius: number, way: Point): number {
  const d = sub(b, a), s = Math.max(0, Math.min(1, dot(sub(p, a), d) / (dot(d, d) || 1)));
  const off = sub(p, [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s]), out = dot(off, way);
  const far = Math.abs(out) > radius ? length(off) : length([off[0] - out * way[0], off[1] - out * way[1], off[2] - out * way[2]]); // (the far side of a thin wall is not near)
  return Math.max(0, 1 - far / radius) ** 2;
}

/** Where on a crease's line a corner goes, when it is within `within` of it along the surface. */
function onLine(lay: Laying, at: Point, way: Point, within: number): Point | null {
  let best = within, to: Point | null = null;
  for (const route of lay.routes) for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!, d = sub(route[i]!, a), s = Math.max(0, Math.min(1, dot(sub(at, a), d) / (dot(d, d) || 1)));
    const off = sub([a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s], at), up = dot(off, way), along: Point = [off[0] - up * way[0], off[1] - up * way[1], off[2] - up * way[2]];
    const far = length(along);
    if (far < best) { best = far; to = [at[0] + along[0], at[1] + along[1], at[2] + along[2]]; }
  }
  return to;
}

/** One touch of inflate (or deflate): each corner goes out its own way, and going over a place again puffs it further. */
function inflate(m: SculptMesh, verts: readonly number[], fall: readonly number[], by: number, size: number): void {
  // (each way out is taken with the neighbours', or a small unevenness grows with every touch)
  const out = m.up ? null : verts.map((v) => { const n = vertNormal(m, v); for (const u of neighbours(m, v)) { const q = vertNormal(m, u); n[0] += q[0]; n[1] += q[1]; n[2] += q[2]; } return unit(n); });
  verts.forEach((v, i) => {
    const p = pos(m, v), way = out ? out[i]! : m.up!, h = by * fall[i]!;
    put(m, v, p[0] + way[0] * h, p[1] + way[1] * h, p[2] + way[2] * h);
  });
  if (m.up) return;
  const over = (m.smoothed ??= { of: new Set<number>(), size }); // (the triangles are evened when the stroke is over)
  for (const v of verts) over.of.add(v);
}

/** One touch of pinch: the surface is drawn along itself toward the stroke's line (`share` of the way there; less than nothing spreads it). */
function pinch(m: SculptMesh, verts: readonly number[], c: Point, radius: number, share: number, size: number): void {
  const last = (m.pinched ??= []);
  let side = last.findIndex((p) => length(sub(p, c)) < radius * 0.6);
  if (side < 0) side = last.length;
  const from = last[side] ?? c, d = sub(c, from);
  last[side] = c;
  const moves = verts.map((v) => {
    const p = pos(m, v), s = Math.max(0, Math.min(1, dot(sub(p, from), d) / (dot(d, d) || 1)));
    const to = sub([from[0] + d[0] * s, from[1] + d[1] * s, from[2] + d[2] * s], p), n = m.up ?? vertNormal(m, v), out = dot(to, n);
    const f = share * Math.max(0, 1 - (length(to) / radius) ** 2) ** 2;
    return [p[0] + f * (to[0] - out * n[0]), p[1] + f * (to[1] - out * n[1]), p[2] + f * (to[2] - out * n[2])] as Point;
  });
  verts.forEach((v, i) => put(m, v, ...moves[i]!));
  // (what has been drawn very close is joined, and edges are turned, so that no needle is left; the corners are not evened out: that would undo the pinch)
  for (const v of verts) for (const u of m.vt[v]!.length ? neighbours(m, v) : []) if (dist(m, v, u) < size * 0.3 && join(m, v, u, size * 3)) break;
  for (const v of verts) for (const u of m.vt[v]!.length ? neighbours(m, v) : []) flip(m, v, u);
  unfold(m, verts.filter((v) => m.vt[v]!.length));
}

/** Where a corner that stood at `at` is once the grabs have drawn it. */
function drawn(lay: Laying, at: Point): Point {
  const p: Point = [at[0], at[1], at[2]];
  for (const g of lay.grabs!) { const f = dome(at, g.at, g.at, lay.radius); for (let k = 0; k < 3; k++) p[k]! += g.by[k]! * f; }
  return p;
}

/** Takes hold of the surface at each of `at` (two when mirrored): what is within `radius` is made of even triangles and follows as `grabTo` draws it. */
export function grabStart(m: SculptMesh, at: readonly Point[], radius: number, detail: Detail, cap = MAX_SCULPT_TRIANGLES): void {
  const size = Math.max(FINEST, radius / detail), of = new Map<number, Laid>();
  for (const c of at) fit(m, c, radius, size, cap, true);
  for (let v = 0; v < m.vt.length; v++) {
    if (!m.vt[v]!.length || rim(m, v)) continue;
    const p = pos(m, v);
    if (at.some((c) => length(sub(p, c)) < radius * 1.2)) of.set(v, { at: p, way: vertNormal(m, v), h: 0 });
  }
  m.laying = { of, routes: [], radius, top: 0, sign: 1, size, grabs: at.map((c) => ({ at: c, by: [0, 0, 0] })) };
}

/** Draws what is held: `by` for each place taken hold of, from where it was. Edges that have grown long are cut as it goes; the rest is evened when the stroke is over (`polish`). */
export function grabTo(m: SculptMesh, by: readonly Point[], cap = MAX_SCULPT_TRIANGLES): void {
  const lay = m.laying;
  if (!lay?.grabs) return;
  lay.grabs.forEach((g, i) => { const d = by[i] ?? [0, 0, 0], off = m.up ? dot(d, m.up) : 0; g.by = m.up ? [m.up[0] * off, m.up[1] * off, m.up[2] * off] : d; });
  const set = (v: number): void => { const c = lay.of.get(v); if (c && m.vt[v]?.length) put(m, v, ...drawn(lay, c.at)); };
  for (const v of lay.of.keys()) set(v);
  const long: [number, number, number][] = [];
  for (const a of lay.of.keys()) if (m.vt[a]?.length) for (const b of neighbours(m, a)) if (a < b && lay.of.has(b)) { const l = dist(m, a, b); if (l > lay.size * 2) long.push([a, b, l]); }
  for (const [a, b] of long.sort((x, y) => y[2] - x[2])) {
    if (m.live >= cap) { m.capped = true; break; }
    const cut = splitEdge(m, a, b);
    if (cut) set(cut.v);
  }
}

/** Where a line of sight (from `eye` along the unit `dir`) first meets the surface from outside. */
export function pick(m: SculptMesh, eye: Point, dir: Point): Point | null {
  const P = m.P, T = m.T;
  let best = Infinity;
  for (let t = 0; t < T.length; t += 3) {
    if (T[t]! < 0) continue;
    const a = 3 * T[t]!, b = 3 * T[t + 1]!, c = 3 * T[t + 2]!;
    const e1x = P[b]! - P[a]!, e1y = P[b + 1]! - P[a + 1]!, e1z = P[b + 2]! - P[a + 2]!, e2x = P[c]! - P[a]!, e2y = P[c + 1]! - P[a + 1]!, e2z = P[c + 2]! - P[a + 2]!;
    const px = dir[1] * e2z - dir[2] * e2y, py = dir[2] * e2x - dir[0] * e2z, pz = dir[0] * e2y - dir[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (det < 1e-12) continue;
    const tx = eye[0] - P[a]!, ty = eye[1] - P[a + 1]!, tz = eye[2] - P[a + 2]!;
    const u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const s = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (s > 0 && s < best) best = s;
  }
  return best < Infinity ? [eye[0] + dir[0] * best, eye[1] + dir[1] * best, eye[2] + dir[2] * best] : null;
}

/** The mesh as plain buffers, unused slots left out; with `normals`, one for each corner. */
export function buffers(m: SculptMesh): { vertices: Float32Array; triangles: Uint32Array; normals: Float32Array } {
  const map = new Int32Array(m.vt.length).fill(-1), verts: number[] = [], tris = new Uint32Array(3 * m.live);
  let at = 0;
  for (let t = 0; t < m.T.length / 3; t++) {
    if (m.T[3 * t]! < 0) continue;
    for (let k = 0; k < 3; k++) {
      const v = m.T[3 * t + k]!;
      if (map[v]! < 0) { map[v] = verts.length / 3; verts.push(m.P[3 * v]!, m.P[3 * v + 1]!, m.P[3 * v + 2]!); }
      tris[at++] = map[v]!;
    }
  }
  const vertices = new Float32Array(verts), normals = new Float32Array(vertices.length);
  for (let t = 0; t < tris.length; t += 3) {
    const a = 3 * tris[t]!, b = 3 * tris[t + 1]!, c = 3 * tris[t + 2]!;
    const ux = vertices[b]! - vertices[a]!, uy = vertices[b + 1]! - vertices[a + 1]!, uz = vertices[b + 2]! - vertices[a + 2]!;
    const wx = vertices[c]! - vertices[a]!, wy = vertices[c + 1]! - vertices[a + 1]!, wz = vertices[c + 2]! - vertices[a + 2]!;
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
    normals[a]! += x; normals[a + 1]! += y; normals[a + 2]! += z;
    normals[b]! += x; normals[b + 1]! += y; normals[b + 2]! += z;
    normals[c]! += x; normals[c + 1]! += y; normals[c + 2]! += z;
  }
  return { vertices, triangles: tris, normals };
}
