// One fastener placed by a click (`dec_feature_fastener_tool`, `in_2704`): the lines of a face its two typed distances are measured from, the place that has a typed distance, and the snaps it is drawn to while it is dragged. All in the
// face's own two directions (the plane of a flat face, or a round face unrolled), so it knows nothing of faces, the camera or the kernel. Pure: numbers in, numbers out.
import type { Vec3 } from "../math/vec.ts";
import type { Path, Pt } from "../operation/pathrepeat.ts";
import { settings } from "../shared/settings.ts";

/** A line of the face a distance is measured from: a point of it, the way in from it (unit; for a side of the outline, toward the inside of the face), and its number: a side of the outline, or -1 and -2 for the two lines through the middle of the face. */
export interface EdgeLine { index: number; a: Pt; n: Pt; label: string; /** a few words before its number in the view */ tag: string; hint: string }
/** One typed distance of the fastener: its name, its number (mm, or degrees round a round face), and the line drawn for it in the view (from what it is measured from to the fastener). */
export interface OneDim { label: string; tag: string; hint: string; value: number; unit: "mm" | "deg"; line: Vec3[] }
/** The line across the middle of the face (-1: distances run along the face's first direction) and the one up it (-2). */
export const MIDDLE_ACROSS = -1, MIDDLE_UP = -2;

const crossOf = (a: Pt, b: Pt): number => a[0] * b[1] - a[1] * b[0];
const parallel = (a: Pt, b: Pt): boolean => Math.abs(crossOf(a, b)) < settings.fastener.parallelSin;
const toSeg = (p: Pt, a: Pt, b: Pt): number => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };

/** The straight sides of an outline as lines to measure from (the outline runs counter-clockwise, so the inside is on the left of each side). */
function sideLines(outline: Path): (EdgeLine & { far(p: Pt): number })[] {
  const out: (EdgeLine & { far(p: Pt): number })[] = [];
  outline.segs.forEach((s, index) => {
    const [dx, dy] = [s.b[0] - s.a[0], s.b[1] - s.a[1]];
    const l = Math.hypot(dx, dy);
    if (Math.abs(s.bulge) > 1e-9 || l < 1e-6) return; // (an arc has no one distance to it; a side with no length is no side)
    out.push({ index, a: s.a, n: [-dy / l, dx / l], label: "", tag: "from the edge", hint: "", far: (p) => toSeg(p, s.a, s.b) });
  });
  return out;
}
const middleLine = (index: number, middle: Pt): EdgeLine => (index === MIDDLE_ACROSS
  ? { index, a: middle, n: [1, 0], label: "Across from the middle", tag: "from the middle", hint: "how far it stands from the middle of the face, across it" }
  : { index, a: middle, n: [0, 1], label: "Up from the middle", tag: "from the middle", hint: "how far it stands from the middle of the face, up it" });
/**
 * The two lines a fastener's distances are measured from. `from` (the numbers chosen when it was placed) is kept while it names two lines that still are and are not parallel; else the edges selected with the face come first (`preferred`), then the
 * straight sides nearest to the place, no two of them parallel; and where the face has fewer than two such sides (a disc, a slot), the lines through its middle fill in.
 */
export function edgeLines(outline: Path | null, middle: Pt, at: Pt, from?: readonly number[], preferred: readonly number[] = []): EdgeLine[] {
  const sides = outline ? sideLines(outline) : [];
  const byIndex = (i: number): EdgeLine | null => (i === MIDDLE_ACROSS || i === MIDDLE_UP ? middleLine(i, middle) : sides.find((s) => s.index === i) ?? null);
  let picked: EdgeLine[] = [];
  const kept = (from ?? []).map(byIndex);
  if (kept.length === 2 && kept[0] && kept[1] && !parallel(kept[0].n, kept[1].n)) picked = [kept[0], kept[1]];
  else {
    const take = (l: EdgeLine | null): void => { if (l && picked.length < 2 && !picked.some((q) => q.index === l.index || parallel(q.n, l.n))) picked.push(l); };
    for (const i of preferred) take(sides.find((s) => s.index === i) ?? null);
    for (const s of [...sides].sort((p, q) => p.far(at) - q.far(at))) take(s);
    take(middleLine(MIDDLE_ACROSS, middle)); take(middleLine(MIDDLE_UP, middle));
  }
  let edge = 0;
  return picked.map((l) => (l.index < 0 ? l : { index: l.index, a: l.a, n: l.n, tag: l.tag, label: `From edge ${++edge}`, hint: "how far its centre stands from the edge the line in the view runs to" }));
}
/** How far a place stands from a line, the way in counted positive. */
export const distanceFrom = (l: EdgeLine, p: Pt): number => (p[0] - l.a[0]) * l.n[0] + (p[1] - l.a[1]) * l.n[1];
/** The place moved so that it stands `value` from line `i`, its distance from the other line kept; null when the lines do not fix a place. */
export function moveToDistance(lines: readonly EdgeLine[], p: Pt, i: number, value: number): Pt | null {
  const l = lines[i];
  if (!l || !Number.isFinite(value)) return null;
  const other = lines[1 - i];
  if (!other) { const d = value - distanceFrom(l, p); return [p[0] + l.n[0] * d, p[1] + l.n[1] * d]; }
  const det = crossOf(l.n, other.n);
  if (Math.abs(det) < 1e-9) return null;
  const [r0, r1] = [value + l.a[0] * l.n[0] + l.a[1] * l.n[1], distanceFrom(other, p) + other.a[0] * other.n[0] + other.a[1] * other.n[1]];
  return [(r0 * other.n[1] - r1 * l.n[1]) / det, (l.n[0] * r1 - other.n[0] * r0) / det];
}
/** The foot of a place on a line it is measured from: where the line drawn for the distance starts. */
const footOn = (l: EdgeLine, p: Pt): Pt => { const d = distanceFrom(l, p); return [p[0] - l.n[0] * d, p[1] - l.n[1] * d]; };
/** A fastener on a face: the two lines, and each distance with the line drawn for it (lifted into space by `to3`). */
export function holeOnFace(lines: readonly EdgeLine[], p: Pt, to3: (q: Pt) => Vec3): OneDim[] {
  return lines.map((l) => ({ label: l.label, tag: l.tag, hint: l.hint, value: distanceFrom(l, p), unit: "mm" as const, line: [to3(footOn(l, p)), to3(p)] }));
}

/** A place the fastener is drawn onto, and a line it is drawn into line with (`at` a point of it, `dir` its unit way), each with what it is in words. */
export interface SnapPoint { at: Pt; what: string }
export interface SnapLine { at: Pt; dir: Pt; what: string }
/**
 * Where a dragged fastener is drawn to (`in_2704`: "the app's snaps"; the kinds a drawn point has: onto a point, and into line with one): the nearest point within `tol`, else the nearest line within it (and the crossing of two lines that
 * are both within it); null when nothing is near. `from` is the point the line it took runs from, for the dashed line drawn in the view.
 */
export function holeSnap(p: Pt, points: readonly SnapPoint[], lines: readonly SnapLine[], tol: number): { at: Pt; what: string; from?: Pt } | null {
  let best: { at: Pt; what: string; from?: Pt } | null = null;
  let bd = tol;
  for (const q of points) { const d = Math.hypot(q.at[0] - p[0], q.at[1] - p[1]); if (d <= bd) { bd = d; best = { at: q.at, what: `on ${q.what}` }; } }
  if (best) return best;
  const near = lines.map((l) => { const t = (p[0] - l.at[0]) * l.dir[0] + (p[1] - l.at[1]) * l.dir[1]; const foot: Pt = [l.at[0] + l.dir[0] * t, l.at[1] + l.dir[1] * t]; return { l, foot, d: Math.hypot(foot[0] - p[0], foot[1] - p[1]) }; }).filter((x) => x.d <= tol).sort((a, b) => a.d - b.d);
  const first = near[0];
  if (!first) return null;
  const second = near.find((x) => !parallel(x.l.dir, first.l.dir));
  if (second) { // two lines at once: where they cross
    const det = crossOf(first.l.dir, second.l.dir);
    const t = crossOf([second.l.at[0] - first.l.at[0], second.l.at[1] - first.l.at[1]], second.l.dir) / det;
    const x: Pt = [first.l.at[0] + first.l.dir[0] * t, first.l.at[1] + first.l.dir[1] * t];
    if (Math.hypot(x[0] - p[0], x[1] - p[1]) <= 2 * tol) return { at: x, what: `in line with ${first.l.what} and ${second.l.what}`, from: first.l.at };
  }
  return { at: first.foot, what: `in line with ${first.l.what}`, from: first.l.at };
}
/** Whether a point of a face's plane is on the face: inside one of the triangles it is drawn with (flat xyz, nine numbers to a triangle), a hair's breadth allowed. */
export function insideMesh(mesh: readonly number[], p: Vec3): boolean {
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let i = 0; i + 8 < mesh.length; i += 9) {
    const a: Vec3 = [mesh[i]!, mesh[i + 1]!, mesh[i + 2]!];
    const [v0, v1, v2] = [sub([mesh[i + 3]!, mesh[i + 4]!, mesh[i + 5]!], a), sub([mesh[i + 6]!, mesh[i + 7]!, mesh[i + 8]!], a), sub(p, a)];
    const [d00, d01, d11, d20, d21] = [dot(v0, v0), dot(v0, v1), dot(v1, v1), dot(v2, v0), dot(v2, v1)];
    const den = d00 * d11 - d01 * d01;
    if (Math.abs(den) < 1e-18) continue;
    const [s, t] = [(d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den];
    if (s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6) return true;
  }
  return false;
}
/**
 * How far a press has travelled since it went down, in screen pixels: the larger of how far the pointer now is from where it went down, and the movement added up so far (`gone`, with this event's `dx`, `dy`). With the pointer held at the middle
 * of the screen (game mode) every event is at the same place and only `dx`, `dy` say that the mouse moved; a press there is a click only while this stays within the slop.
 */
export function pressTravel(down: { x: number; y: number }, now: { x: number; y: number; dx?: number; dy?: number }, gone: number): { gone: number; far: number } {
  const next = gone + Math.hypot(now.dx ?? 0, now.dy ?? 0);
  return { gone: next, far: Math.max(Math.hypot(now.x - down.x, now.y - down.y), next) };
}
