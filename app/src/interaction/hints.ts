// Constraint hints while a line is being drawn (`in_152`, `q_snap_suggestions`): when the end of the line is close to being level, upright, parallel or square to another line,
// on another line, tangent to a circle, or as long as another line, the end takes that exactly and says so; a click then makes the line with that constraint.
import { holdsAt, alignPoints, bisectors } from "./hold.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { add, scale, sub, dot, dist } from "../math/vec.ts";
import type { PointerView, Plane } from "../operation/part.ts";
import { segmentOf, circleOf, pointOf, normalOfPlane, localOf, liftOf } from "../operation/part.ts";
import type { Scene } from "../operation/scene.ts";
import { live } from "../operation/ownership.ts";
import { anchorRounds, anchorLines, anchorCorners, anchorCutCorners } from "../operation/anchors.ts";
import { seer } from "./picking.ts";
import { settings } from "../shared/settings.ts";
import { exactAt } from "../math/exactcurve.mjs";

export interface Hint { /** (an arc's tangent: which end of the arc touches the circle) */ end?: 0 | 1; kind: "horizontal" | "vertical" | "parallel" | "perpendicular" | "onLine" | "onCircle" | "midpoint" | "concentric" | "tangent" | "equalLength"; ref?: Ref }
/** A hint that is about where a point is put (on a line, on a circle, at the middle of a line), not about the line being drawn. */
export const isPlace = (h: Hint): boolean => h.kind === "onLine" || h.kind === "onCircle" || h.kind === "midpoint";
type V2 = [number, number];

const lenOf = (v: V2) => Math.hypot(v[0], v[1]);
const unit = (v: V2): V2 => { const l = lenOf(v) || 1; return [v[0] / l, v[1] / l]; };

/** A circle or an arc: what a line can end on or be tangent to. An arc's ends say which part of its circle is there (`in_230`: an arc is a circle too, and lit when it is the one the end is on). */
interface Round { ref: Ref; center: Vec3; radius: number; arc?: { a: Vec3; b: Vec3; ccw: boolean } }
/** Whether a point of the model can be seen from the view the pointer is in, while sketching on this plane: what the hints and snaps may offer of the body (`in_312`). */
const seenFrom = (scene: Scene, pv: PointerView, pl: Plane) => seer(scene, pv, { at: pl.at, n: normalOfPlane(pl) });
function roundsOf(scene: Scene, get: (r: Ref) => Scene["parts"][string] | undefined, pl?: Plane, seen?: (p: Vec3) => boolean): Round[] {
  const out: Round[] = [];
  if (pl) for (const a of anchorRounds(scene, pl, { seen })) { // (the circular edges of the body in this plane: anchors, `in_308`)
    // an edge that is part of a circle (the quarter round of a filleted corner) is an arc, the part of its circle between its ends that its middle point is on: a point is put on that part only. With no ends it was a
    // whole circle, and a click near the far side of it, inside the face, went 0.76 mm away onto a circle that is not drawn there (`in_2689`, `change-sketch-click-snaps-to-point-nothing-shows`)
    const e = scene.parts[a.ref];
    const [ea, eb, em] = e?.kind === "line" && e.a !== e.b ? [pointOf(get, e.a), pointOf(get, e.b), e.mid ?? null] : [null, null, null];
    let arc: Round["arc"];
    if (ea && eb && em) {
      const m = localOf(pl, a.center);
      const ang = (q: Vec3) => { const l = localOf(pl, q); return Math.atan2(l[1] - m[1], l[0] - m[0]); };
      const wrap = (x: number) => ((x % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      arc = { a: ea, b: eb, ccw: wrap(ang(em) - ang(ea)) <= wrap(ang(eb) - ang(ea)) };
    }
    out.push({ ref: a.ref, center: a.center, radius: a.radius, ...(arc ? { arc } : {}) });
  }
  for (const c of Object.values(scene.parts)) {
    if (c.kind === "circle") { const ci = circleOf(get, c.ref); if (ci) out.push({ ref: c.ref, ...ci }); continue; }
    if (c.kind === "line" && c.origin === "drawn" && c.center && !c.derived) { // (a piece an extrusion cut from the arc is not the arc: the arc is what constraints name)
      const [m, a, b] = [pointOf(get, c.center), pointOf(get, c.a), pointOf(get, c.b)];
      if (m && a && b) out.push({ ref: c.ref, center: m, radius: dist(m, a), arc: { a, b, ccw: c.ccw !== false } });
    }
  }
  return out;
}
/** The circles and arcs whose edge this point (in the plane's own numbers) lies on: what a line or an arc that starts or ends there can meet smoothly. */
function roundsThrough(scene: Scene, pl: Plane, P: V2): Round[] {
  const n = normalOfPlane(pl);
  const get = (r: Ref) => scene.parts[r];
  return roundsOf(scene, get, pl).filter((R) => {
    if (Math.abs(dot(sub(R.center, pl.at), n)) > 1e-3) return false;
    const Rc = localOf(pl, R.center);
    return Math.abs(Math.hypot(P[0] - Rc[0], P[1] - Rc[1]) - R.radius) <= 1e-4 * Math.max(1, R.radius) && withinArc(pl, R, P);
  });
}
/** Is this point (in the plane's own numbers) on the part of the circle the arc covers? */
function withinArc(pl: Plane, r: Round, p: V2): boolean {
  if (!r.arc) return true;
  const m = localOf(pl, r.center);
  const ang = (q: V2) => Math.atan2(q[1] - m[1], q[0] - m[0]);
  const TAU = Math.PI * 2;
  const wrap = (x: number) => ((x % TAU) + TAU) % TAU;
  const [a, b] = [ang(localOf(pl, r.arc.a)), ang(localOf(pl, r.arc.b))];
  const span = r.arc.ccw ? wrap(b - a) : wrap(a - b);
  const at = r.arc.ccw ? wrap(ang(p) - a) : wrap(a - ang(p));
  return at <= span + 1e-6;
}


/**
 * The nearest point on a drawn straight line, or on a circle or an arc, within the snap distance of the pointer on the screen (`e` is the pointer on the plane, in the plane's own numbers):
 * where a point being placed would lie on it, and the constraint that says so (`onLine`, `onCircle`). A line `skip` says does not count (the one that starts at the point already placed).
 */
/** `moving`: the corner that is being dragged: where it was is nothing to line up with (`in_1920`). */
function outlineSnap(scene: Scene, pl: Plane, pv: PointerView, e: V2, skip: (ref: Ref) => boolean = () => false, moving?: Ref): { at: V2; hint: Hint } | null {
  const get = (r: Ref) => scene.parts[r];
  const n = normalOfPlane(pl);
  const onPlane = (p: Vec3) => Math.abs(dot(sub(p, pl.at), n)) < 1e-3;
  const seen = seenFrom(scene, pv, pl);
  const projected = new Map(anchorLines(scene, pl, { seen }).map((l) => [l.ref, [l.a, l.b] as [Vec3, Vec3]])); // (the straight edges of the body as they fall on this plane are lines too, read-only, `in_310`, `in_311`; the ones out of sight are not offered, `in_312`)
  const lines = Object.values(scene.parts).filter((p) => (p.kind === "line" && ((p.origin === "drawn" && !p.center && !p.exact && !p.derived) || projected.has(p.ref))) || (p.kind === "plane" && p.origin === "body" && projected.has(p.ref))); // (a flat face the plane cuts is a line where it does, `in_313`, `in_397`)
  // on a line: close to a line (not one that starts here)
  let best: { at: V2; ref: Ref; px: number; q: [V2, V2] } | null = null;
  for (const l of lines) {
    const qs = projected.get(l.ref) ?? segmentOf(get, l.ref);
    if (!qs || !onPlane(qs[0]) || !onPlane(qs[1]) || skip(l.ref)) continue;
    const q: [V2, V2] = [localOf(pl, qs[0]), localOf(pl, qs[1])];
    const ab: V2 = [q[1][0] - q[0][0], q[1][1] - q[0][1]];
    const t = Math.max(0, Math.min(1, ((e[0] - q[0][0]) * ab[0] + (e[1] - q[0][1]) * ab[1]) / (dot([ab[0], ab[1], 0], [ab[0], ab[1], 0]) || 1)));
    const c: V2 = [q[0][0] + ab[0] * t, q[0][1] + ab[1] * t];
    if (t < 0.02 || t > 0.98) continue; // at an end: that is a corner, not "on line"
    const [px, py] = pv.project(liftOf(pl, c));
    const px2 = Math.hypot(px - pv.x, py - pv.y);
    if (px2 <= settings.sketch.snapPx && (!best || px2 < best.px)) best = { at: c, ref: l.ref, px: px2, q };
  }
  // a point on a line or a circle that is also nearly level or upright with a corner or a centre goes to where the two meet (`in_1898`, `dec_refactor_old_app` 4a): it stays on the line or the circle and is exactly in line; `guidesOf` then draws the guide
  const aligns = alignPoints(scene, pv, pl, moving).map((q) => localOf(pl, q));
  // the perpendicular bisectors of the lines, as lines on the plane (the middle and the direction, in the plane's own numbers): a point on a line or a circle that is near one goes to where they meet (`in_2149`)
  const bis = bisectors(scene, pl).map((b) => { const m = localOf(pl, b.mid); const o = localOf(pl, pl.at); const d = localOf(pl, add(pl.at, b.dir)); return { m, d: [d[0] - o[0], d[1] - o[1]] as V2 }; });
  const nearest = (cands: V2[]): V2 | null => {
    let got: { at: V2; px: number } | null = null;
    for (const c of cands) { const [x, y] = pv.project(liftOf(pl, c)); const px = Math.hypot(x - pv.x, y - pv.y); if (px <= settings.sketch.alignPx && (!got || px < got.px)) got = { at: c, px }; }
    return got ? got.at : null;
  };
  if (best) {
    const [a, b] = best.q;
    const ab: V2 = [b[0] - a[0], b[1] - a[1]];
    const meets: V2[] = [];
    for (const [qx, qy] of aligns) for (const t of [Math.abs(ab[0]) > 1e-9 ? (qx - a[0]) / ab[0] : NaN, Math.abs(ab[1]) > 1e-9 ? (qy - a[1]) / ab[1] : NaN]) if (t >= 0.02 && t <= 0.98) meets.push([a[0] + ab[0] * t, a[1] + ab[1] * t]);
    // the point was taken to the middle of a line you drew (`hold.ts` holds it there): it is "at the middle", which keeps it there, not only "on the line" (`in_1921`)
    for (const B of bis) { const den = ab[0] * B.d[1] - ab[1] * B.d[0]; if (Math.abs(den) < 1e-9) continue; const t = ((B.m[0] - a[0]) * B.d[1] - (B.m[1] - a[1]) * B.d[0]) / den; if (t >= 0.02 && t <= 0.98) meets.push([a[0] + ab[0] * t, a[1] + ab[1] * t]); }
    const half: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const drawn = scene.parts[best.ref];
    if (drawn?.kind === "line" && drawn.origin === "drawn" && Math.hypot(e[0] - half[0], e[1] - half[1]) < 1e-6) return { at: half, hint: { kind: "midpoint", ref: best.ref } };
    return { at: nearest(meets) ?? best.at, hint: { kind: "onLine", ref: best.ref } };
  }
  // on a circle: the point is at the edge of a circle or an arc
  let onCircle: { at: V2; ref: Ref; px: number; round: Round } | null = null;
  for (const c of roundsOf(scene, get, pl, seen).filter((r) => onPlane(r.center) && !skip(r.ref))) {
    const m = localOf(pl, c.center);
    const w: V2 = [e[0] - m[0], e[1] - m[1]];
    const D = lenOf(w);
    if (D < 1e-9) continue;
    const q: V2 = [m[0] + (w[0] / D) * c.radius, m[1] + (w[1] / D) * c.radius];
    if (!withinArc(pl, c, q)) continue;
    const [px, py] = pv.project(liftOf(pl, q));
    const px2 = Math.hypot(px - pv.x, py - pv.y);
    if (px2 <= settings.sketch.snapPx && (!onCircle || px2 < onCircle.px)) onCircle = { at: q, ref: c.ref, px: px2, round: c };
  }
  if (!onCircle) return null;
  const R = onCircle.round;
  const m = localOf(pl, R.center);
  const meets: V2[] = [];
  for (const [qx, qy] of aligns) {
    const [hx, hy] = [R.radius * R.radius - (qx - m[0]) ** 2, R.radius * R.radius - (qy - m[1]) ** 2];
    if (hx > 1e-12) for (const sg of [-1, 1]) meets.push([qx, m[1] + sg * Math.sqrt(hx)]);
    if (hy > 1e-12) for (const sg of [-1, 1]) meets.push([m[0] + sg * Math.sqrt(hy), qy]);
  }
  for (const B of bis) { // (a bisector crosses the circle where |m + s d - centre| = radius)
    const w: V2 = [B.m[0] - m[0], B.m[1] - m[1]];
    const dd = B.d[0] ** 2 + B.d[1] ** 2, bb = w[0] * B.d[0] + w[1] * B.d[1], disc = bb * bb - dd * (w[0] ** 2 + w[1] ** 2 - R.radius ** 2);
    if (dd < 1e-12 || disc < 1e-12) continue;
    for (const sg of [-1, 1]) { const s = (-bb + sg * Math.sqrt(disc)) / dd; meets.push([B.m[0] + B.d[0] * s, B.m[1] + B.d[1] * s]); }
  }
  return { at: nearest(meets.filter((p) => withinArc(pl, R, p))) ?? onCircle.at, hint: { kind: "onCircle", ref: onCircle.ref } };
}

/** A point of an arc being drawn (an end): on a line or on a circle, if the pointer is near one (`base` is the pointer already snapped to corners and the rounding). */
export function pointHint(spent: Scene, pl: Plane, pv: PointerView, base: Vec3, skip: (ref: Ref) => boolean = () => false, moving?: Ref): { at: Vec3; hints: Hint[] } {
  if (!settings.sketch.snapOn) return { at: base, hints: [] }; // (snapping is off in Settings: the point is where the pointer is, `in_2660`)
  const scene = live(spent);
  const cc = anchorCutCorners(scene, pl).find((c) => dist(c.at, base) < 1e-6); // (a corner of the cut of the cross section plane: on each of the cut edges that meet there, `in_398`)
  if (cc) return { at: base, hints: cc.refs.map((ref): Hint => ({ kind: "onLine", ref })) };
  if (holdsAt(scene, pv, pl).some((h) => h.kind !== "mid" && dist(h.at, base) < 1e-6)) return { at: base, hints: [] }; // (at a corner of the plane, or of the body as it falls on it, `in_311`: that is its own constraint; one reference set, `hold.ts`)
  const snapped = outlineSnap(scene, pl, pv, localOf(pl, base), skip, moving);
  return snapped ? { at: liftOf(pl, snapped.at), hints: [snapped.hint] } : { at: base, hints: [] };
}

/**
 * The other end of an arc being drawn from `start`: on a line or a circle if it is near one, else level or upright with the first end when the chord is close to that (`in_381`; the arc is then made with that constraint on it).
 */
export function arcEndHint(spent: Scene, pl: Plane, start: Vec3, pv: PointerView, base: Vec3): { at: Vec3; hints: Hint[] } {
  const on = pointHint(spent, pl, pv, base);
  if (on.hints.length) return on;
  // level or upright with the first end is tried on its own: a line's hint is the nearest of many (parallel, square, tangent), and one of those winning must not take the level snap away from the chord
  const [s0, e0] = [localOf(pl, start), localOf(pl, base)];
  const [dx, dy] = [e0[0] - s0[0], e0[1] - s0[1]];
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return on;
  const tol = (settings.sketch.hintDeg * Math.PI) / 180;
  const [offLevel, offUpright] = [Math.atan2(Math.abs(dy), Math.abs(dx)), Math.atan2(Math.abs(dx), Math.abs(dy))];
  if (Math.min(offLevel, offUpright) > tol) return on;
  return offLevel <= offUpright ? { at: liftOf(pl, [e0[0], s0[1]]), hints: [{ kind: "horizontal" }] } : { at: liftOf(pl, [s0[0], e0[1]]), hints: [{ kind: "vertical" }] };
}

/**
 * The edge of a circle being drawn about `center`, at the pointer (`raw`): where that makes it touch another circle (outside it, or inside it, or with the other circle inside it) the radius is taken exactly and says "tangent" (`in_296`).
 * The same snap as dragging the edge of a circle that is already drawn.
 */
export function circleRadiusHint(spent: Scene, pl: Plane, center: Vec3, pv: PointerView, raw: Vec3): { at: Vec3; hints: Hint[] } | null {
  if (!settings.sketch.snapOn) return null; // (snapping is off in Settings: the point is where the pointer is, `in_2660`)
  const scene = live(spent);
  const n = normalOfPlane(pl);
  const w = sub(raw, center);
  const D = Math.hypot(w[0], w[1], w[2]);
  if (D < 1e-9) return null;
  let best: { at: Vec3; ref: Ref; px: number } | null = null;
  for (const o of Object.values(scene.parts)) {
    if (o.kind !== "circle" || o.origin !== "drawn") continue;
    const oc = scene.parts[o.center];
    if (oc?.kind !== "corner" || Math.abs(dot(sub(oc.at, pl.at), n)) > 1e-3) continue;
    const d = dist(center, oc.at);
    if (d < 1e-9) continue; // (the same centre: concentric, not tangent)
    for (const want of [d + o.radius, Math.abs(d - o.radius), o.radius - d]) { // (outside it, or one inside the other)
      if (want < 1e-6) continue;
      const at = add(center, scale(w, want / D));
      const [x, y] = pv.project(at);
      const px = Math.hypot(x - pv.x, y - pv.y);
      if (px <= settings.sketch.snapPx && (!best || px < best.px)) best = { at, ref: o.ref, px };
    }
  }
  if (best) return { at: best.at, hints: [{ kind: "tangent", ref: best.ref }] };
  // no circle to touch: where the edge would go through a corner, or just touch a straight line, the radius is taken exactly and says so (`in_1913`: the same snaps as dragging the edge of a circle already drawn, `moveRim`)
  let met: { at: Vec3; hint: Hint; px: number } | null = null;
  const tryAt = (want: number, hint: Hint) => {
    if (want < 1e-6) return;
    const at = add(center, scale(w, want / D));
    const [x, y] = pv.project(at);
    const px = Math.hypot(x - pv.x, y - pv.y);
    if (px <= settings.sketch.snapPx && (!met || px < met.px)) met = { at, hint, px };
  };
  for (const o of Object.values(scene.parts)) {
    if (o.origin !== "drawn") continue;
    if (o.kind === "corner" && !o.derived && Math.abs(dot(sub(o.at, pl.at), n)) <= 1e-3) tryAt(dist(center, o.at), { kind: "onCircle", ref: o.ref });
    if (o.kind === "line" && !o.center && !o.exact && !o.derived) {
      const [a, b] = [scene.parts[o.a], scene.parts[o.b]];
      if (a?.kind !== "corner" || b?.kind !== "corner" || Math.abs(dot(sub(a.at, pl.at), n)) > 1e-3 || Math.abs(dot(sub(b.at, pl.at), n)) > 1e-3) continue;
      const ab = sub(b.at, a.at);
      const L2 = dot(ab, ab);
      if (L2 < 1e-12) continue;
      const k = dot(sub(center, a.at), ab) / L2;
      if (k >= 0 && k <= 1) tryAt(dist(center, add(a.at, scale(ab, k))), { kind: "tangent", ref: o.ref });
    }
  }
  const got = met as { at: Vec3; hint: Hint; px: number } | null;
  return got ? { at: got.at, hints: [got.hint] } : null;
}

/**
 * The centre of a circle of `radius` taken to `at`: where that makes its edge touch another circle drawn on the plane (outside, or one inside the other) within `tolMm`, the centre goes exactly there and the circle is named (`in_294`, `in_300`:
 * the same for a circle being moved as it is drawn and one already drawn). `skip`: the circle that is being moved.
 */
export function tangentCentre(spent: Scene, pl: Plane, radius: number, at: Vec3, tolMm: number, skip: Ref | null = null): { at: Vec3; ref: Ref } | null {
  const scene = live(spent);
  const n = normalOfPlane(pl);
  let best = tolMm;
  let out: { at: Vec3; ref: Ref } | null = null;
  for (const o of Object.values(scene.parts)) {
    if (o.kind !== "circle" || o.ref === skip || o.origin !== "drawn" || o.plane !== pl.ref) continue;
    const oc = scene.parts[o.center];
    if (oc?.kind !== "corner" || Math.abs(dot(sub(oc.at, pl.at), n)) > 1e-3) continue;
    const dc = dist(at, oc.at);
    if (dc < 1e-9) continue;
    for (const want of [radius + o.radius, Math.abs(radius - o.radius)]) {
      if (want > 1e-6 && Math.abs(dc - want) < best) { best = Math.abs(dc - want); out = { at: add(oc.at, scale(sub(at, oc.at), want / dc)), ref: o.ref }; }
    }
  }
  return out;
}

/** The end of a line from `start` that the pointer is at, `base` (already snapped to corners and the rounding), made to satisfy any constraint it is close to. */
export function lineHint(spent: Scene, pl: Plane, start: Vec3, pv: PointerView, base: Vec3, moving?: Ref): { at: Vec3; hints: Hint[] } {
  if (!settings.sketch.snapOn) return { at: base, hints: [] }; // (snapping is off in Settings: the point is where the pointer is, `in_2660`)
  const scene = live(spent); // (what an extrude used up, or a deleted body took, is not there to suggest a constraint to)
  const none = { at: base, hints: [] as Hint[] };
  const n = normalOfPlane(pl);
  const onPlane = (p: Vec3) => Math.abs(dot(sub(p, pl.at), n)) < 1e-3;
  const cut = anchorCutCorners(scene, pl).find((c) => dist(c.at, base) < 1e-6);
  if (cut) return { at: base, hints: cut.refs.map((ref): Hint => ({ kind: "onLine", ref })) }; // (the end is a corner of the cross section's cut: on each cut edge there, `in_398`)
  for (const p of Object.values(scene.parts)) if (p.kind === "corner" && onPlane(p.at) && dist(p.at, base) < 1e-6) return none; // it is at a corner: that is its own constraint
  if (anchorCorners(scene, pl).some((c) => dist(c.at, base) < 1e-6)) return none; // (a corner of the body as it falls on the plane: the same, `in_311`)
  const s = localOf(pl, start);
  const e = localOf(pl, base);
  const d: V2 = [e[0] - s[0], e[1] - s[1]];
  const len = lenOf(d);
  if (len < 1e-6) return none;
  const get = (r: Ref) => scene.parts[r];
  const tol = (settings.sketch.hintDeg * Math.PI) / 180;
  const seen = seenFrom(scene, pv, pl);
  const projected = new Map(anchorLines(scene, pl, { seen }).map((l) => [l.ref, [l.a, l.b] as [Vec3, Vec3]])); // (the straight edges of the body as they fall on this plane, `in_310`, `in_311`; the ones out of sight are not offered, `in_312`)
  const lines = Object.values(scene.parts).filter((p) => (p.kind === "line" && ((p.origin === "drawn" && !p.center && !p.derived) || projected.has(p.ref))) || (p.kind === "plane" && p.origin === "body" && projected.has(p.ref))); // (a flat face the plane cuts is a line where it does, `in_313`, `in_397`) // (a piece a crossing cut from a line is not the line: constraints name the line, and the piece goes when the crossing does, `in_251`)
  const ends = (ref: Ref): [Vec3, Vec3] | null => projected.get(ref) ?? segmentOf(get, ref);
  const seg = (ref: Ref): [V2, V2] | null => { const q = ends(ref); return q && onPlane(q[0]) && onPlane(q[1]) ? [localOf(pl, q[0]), localOf(pl, q[1])] : null; };
  const touchesStart = (ref: Ref) => { const q = ends(ref); return !!q && (dist(q[0], start) < 1e-6 || dist(q[1], start) < 1e-6); };

  // on a line, or on a circle or an arc: the end takes the nearest point on it
  const snapped = outlineSnap(scene, pl, pv, e, (ref) => touchesStart(ref), moving);
  const rounds = roundsOf(scene, get, pl, seen).filter((r) => onPlane(r.center));

  // directions the end could take: level, upright, parallel or square to a line, tangent to a circle; the nearest one inside the tolerance wins
  const cands: { dir: V2; err: number; hint: Hint }[] = [];
  const angleTo = (dir: V2) => Math.acos(Math.max(-1, Math.min(1, Math.abs(dot([d[0], d[1], 0], [dir[0], dir[1], 0]) / len))));
  cands.push({ dir: [1, 0], err: angleTo([1, 0]), hint: { kind: "horizontal" } }, { dir: [0, 1], err: angleTo([0, 1]), hint: { kind: "vertical" } });
  const own = (ref: Ref): boolean => { const p = scene.parts[ref]; return !!moving && p?.kind === "line" && (p.a === moving || p.b === moving); }; // (the line whose end is being dragged, as it was: nothing to be square to or as long as, `in_1920`)
  for (const l of lines) {
    const q = seg(l.ref);
    if (!q || own(l.ref) || (l.kind === "line" && l.exact)) continue; // (an exact curve is not parallel or square to anything: its chord says nothing)
    const ld = unit([q[1][0] - q[0][0], q[1][1] - q[0][1]]);
    if (!touchesStart(l.ref)) cands.push({ dir: ld, err: angleTo(ld), hint: { kind: "parallel", ref: l.ref } });
    const perp: V2 = [-ld[1], ld[0]];
    cands.push({ dir: perp, err: angleTo(perp), hint: { kind: "perpendicular", ref: l.ref } });
  }
  // starting on a circle or an arc: the line along the edge there (tangent at its start, as an arc that ends on a circle can meet it smoothly)
  for (const R of roundsThrough(scene, pl, s)) {
    const Rc = localOf(pl, R.center);
    const t0 = unit([-(s[1] - Rc[1]), s[0] - Rc[0]]);
    const dir: V2 = dot([d[0], d[1], 0], [t0[0], t0[1], 0]) >= 0 ? t0 : [-t0[0], -t0[1]];
    cands.push({ dir, err: angleTo(dir), hint: { kind: "tangent", ref: R.ref, end: 0 } });
  }
  for (const c of rounds) {
    const w: V2 = [localOf(pl, c.center)[0] - s[0], localOf(pl, c.center)[1] - s[1]];
    const D = lenOf(w);
    if (D <= c.radius * 1.001) continue;
    const a0 = Math.atan2(w[1], w[0]);
    const off = Math.asin(c.radius / D);
    for (const sgn of [-1, 1]) {
      const dir: V2 = [Math.cos(a0 + sgn * off), Math.sin(a0 + sgn * off)];
      cands.push({ dir, err: Math.acos(Math.max(-1, Math.min(1, dot([d[0], d[1], 0], [dir[0], dir[1], 0]) / len))), hint: { kind: "tangent", ref: c.ref } }); // (the signed direction: a tangent is one way only)
    }
  }
  // an exact curve of the sketch (`dec_sketch_exact_curve` stage 5): the lines from the start that touch it, as for a circle; a start on the curve gives the curve's own direction there
  for (const E of lines) {
    if (E.kind !== "line" || !E.exact || own(E.ref)) continue;
    const q = seg(E.ref);
    if (!q) continue;
    const ex = E.exact, ch: V2 = [q[1][0] - q[0][0], q[1][1] - q[0][1]];
    const at = (t: number): V2 => { const z = exactAt(ex, t); return [q[0][0] + z[0] * ch[0] - z[1] * ch[1], q[0][1] + z[0] * ch[1] + z[1] * ch[0]]; };
    // the places where the curve's tangent points at the start (the cross product of the tangent and the way to the start changes sign), closed in by halving
    const gap = (t: number): number => { const [u, v] = [at(Math.max(0, t - 1e-6)), at(Math.min(1, t + 1e-6))]; const x = at(t); return (v[0] - u[0]) * (s[1] - x[1]) - (v[1] - u[1]) * (s[0] - x[0]); };
    const N = 96, g = Array.from({ length: N + 1 }, (_, i) => gap(i / N));
    for (let i = 0; i < N; i++) {
      if (!((g[i]! < 0 && g[i + 1]! >= 0) || (g[i]! > 0 && g[i + 1]! <= 0))) continue;
      let [lo, hi] = [i / N, (i + 1) / N];
      for (let it = 0; it < 50; it++) { const m = (lo + hi) / 2; if ((gap(m) < 0) === (g[i]! < 0) && gap(m) !== 0) lo = m; else hi = m; }
      const x = at((lo + hi) / 2), w: V2 = [x[0] - s[0], x[1] - s[1]], D = lenOf(w);
      if (D < 1e-9) { const [u, v] = [at(Math.max(0, (lo + hi) / 2 - 1e-6)), at(Math.min(1, (lo + hi) / 2 + 1e-6))]; const t0 = unit([v[0] - u[0], v[1] - u[1]]); const dir: V2 = dot([d[0], d[1], 0], [t0[0], t0[1], 0]) >= 0 ? t0 : [-t0[0], -t0[1]]; cands.push({ dir, err: angleTo(dir), hint: { kind: "tangent", ref: E.ref } }); continue; }
      const dir: V2 = [w[0] / D, w[1] / D];
      cands.push({ dir, err: Math.acos(Math.max(-1, Math.min(1, dot([d[0], d[1], 0], [dir[0], dir[1], 0]) / len))), hint: { kind: "tangent", ref: E.ref } });
    }
  }
  const ok = cands.filter((c) => c.err <= tol).sort((a, b) => a.err - b.err);
  let dir: V2 = unit(d);
  const hints: Hint[] = [];
  if (ok.length) {
    const first = ok[0]!;
    dir = first.hint.kind === "tangent" ? first.dir : (dot([d[0], d[1], 0], [first.dir[0], first.dir[1], 0]) >= 0 ? first.dir : [-first.dir[0], -first.dir[1]]);
    hints.push(first.hint);
    for (const o of ok.slice(1)) if (Math.abs(dot([dir[0], dir[1], 0], [o.dir[0], o.dir[1], 0])) > Math.cos(1e-3) && !hints.some((h) => h.kind === o.hint.kind)) hints.push(o.hint); // another that gives the same direction: one of each kind (a body cut into a hundred short edges had a line level or upright with dozens of them, and a row of dozens of chips, `in_2253`)
  }
  // the end on a circle or a line takes the place; when the line is also level, upright, parallel, square or tangent from where it starts, and the end is where that direction meets the circle, it keeps that too (`in_301`: a line tangent to one circle that ends on another)
  if (snapped) {
    const R = snapped.hint.kind === "onCircle" ? rounds.find((r) => r.ref === snapped.hint.ref) : undefined;
    const toEnd = unit([snapped.at[0] - s[0], snapped.at[1] - s[1]]);
    if (R && hints.length && Math.acos(Math.max(-1, Math.min(1, dot([toEnd[0], toEnd[1], 0], [dir[0], dir[1], 0])))) <= tol) {
      const C = localOf(pl, R.center);
      const f: V2 = [s[0] - C[0], s[1] - C[1]];
      const b = 2 * (f[0] * dir[0] + f[1] * dir[1]);
      const disc = b * b - 4 * (f[0] * f[0] + f[1] * f[1] - R.radius * R.radius);
      if (disc >= 0) {
        const want = lenOf([snapped.at[0] - s[0], snapped.at[1] - s[1]]);
        const t = [(-b - Math.sqrt(disc)) / 2, (-b + Math.sqrt(disc)) / 2].filter((x) => x > 1e-6).sort((x, y) => Math.abs(x - want) - Math.abs(y - want))[0];
        if (t !== undefined) return { at: liftOf(pl, [s[0] + dir[0] * t, s[1] + dir[1] * t]), hints: [snapped.hint, ...hints] };
      }
    }
    // a line that is level, upright, parallel, square or tangent keeps that on reaching another line: the end is where its direction meets the line (a level end moved to a vertical line stayed level, not slid to the pointer's place on it, `in_1374`)
    const L = snapped.hint.kind === "onLine" ? seg(snapped.hint.ref as Ref) : null;
    if (L && hints.length) {
      const ld: V2 = [L[1][0] - L[0][0], L[1][1] - L[0][1]];
      const den = dir[0] * ld[1] - dir[1] * ld[0];
      if (Math.abs(den) > 1e-9) {
        const t = ((L[0][0] - s[0]) * ld[1] - (L[0][1] - s[1]) * ld[0]) / den; // along the direction from the start
        const u = ((L[0][0] - s[0]) * dir[1] - (L[0][1] - s[1]) * dir[0]) / den; // along the line (0 to 1)
        if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9) {
          const hit: V2 = [s[0] + dir[0] * t, s[1] + dir[1] * t];
          const [hx, hy] = pv.project(liftOf(pl, hit));
          if (Math.hypot(hx - pv.x, hy - pv.y) <= settings.sketch.snapPx * 2) return { at: liftOf(pl, hit), hints: [snapped.hint, ...hints] };
        }
      }
    }
    return { at: liftOf(pl, snapped.at), hints: [snapped.hint] };
  }
  // as long as another line (within 2 %)
  let length = hints.length ? Math.abs(dot([d[0], d[1], 0], [dir[0], dir[1], 0])) : len;
  let equal: { L: number; hint: Hint } | null = null;
  for (const l of lines) {
    const q = seg(l.ref);
    if (!q || touchesStart(l.ref) || own(l.ref)) continue;
    const L = lenOf([q[1][0] - q[0][0], q[1][1] - q[0][1]]);
    if (Math.abs(L - length) <= 0.02 * L) { equal = { L, hint: { kind: "equalLength", ref: l.ref } }; break; }
  }
  // a line held to a direction whose end is also nearly level or upright with a corner or a centre ends exactly in line with it (`in_1892`, `dec_refactor_old_app` 4a: two things held at one point, as the rebuild does):
  // the end is where the direction crosses that level or upright line, when that is within the aligning distance of the pointer (`alignPx`, as for any point); the guide to it is then drawn as for any point (`guidesOf`)
  const pxAt = (t: number): number => { const [hx, hy] = pv.project(liftOf(pl, [s[0] + dir[0] * t, s[1] + dir[1] * t])); return Math.hypot(hx - pv.x, hy - pv.y); };
  let best: { t: number; px: number } | null = null;
  if (hints.length) for (const q of alignPoints(scene, pv, pl, moving)) {
    const [qx, qy] = localOf(pl, q);
    for (const t of [Math.abs(dir[0]) > 1e-6 ? (qx - s[0]) / dir[0] : NaN, Math.abs(dir[1]) > 1e-6 ? (qy - s[1]) / dir[1] : NaN]) {
      if (!(t > 1e-6)) continue;
      const px = pxAt(t);
      if (px <= settings.sketch.alignPx && (!best || px < best.px)) best = { t, px };
    }
  }
  // (both in reach: the one whose end is nearer the pointer is taken, `in_1898`; a length cannot be two things)
  if (best && (!equal || best.px <= pxAt(equal.L))) length = best.t;
  else if (equal) { length = equal.L; hints.push(equal.hint); }
  if (!hints.length) return none;
  return { at: liftOf(pl, [s[0] + dir[0] * length, s[1] + dir[1] * length]), hints };
}


/**
 * The bow of an arc being drawn (`cursor` is the pointer, and its distance from the chord is how far the middle stands out): when an end of the arc is on a circle or an arc and the bow is close to the one that makes
 * the two meet smoothly there (the same direction), the bow takes it exactly and says "tangent" (`in_280`).
 */
export function arcBulgeHint(spent: Scene, pl: Plane, a: Vec3, b: Vec3, cursor: Vec3): { at: Vec3; hints: Hint[] } {
  if (!settings.sketch.snapOn) return { at: cursor, hints: [] }; // (snapping is off in Settings: the point is where the pointer is, `in_2660`)
  const scene = live(spent);
  const none = { at: cursor, hints: [] as Hint[] };
  const A = localOf(pl, a), B = localOf(pl, b), q = localOf(pl, cursor);
  const chord: V2 = [B[0] - A[0], B[1] - A[1]];
  const L = lenOf(chord);
  if (L < 1e-9) return none;
  const u = unit(chord);
  const perp: V2 = [-u[1], u[0]]; // (the side `arcOf` measures on: the plane's normal crossed with the chord)
  const M: V2 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const h = (q[0] - M[0]) * perp[0] + (q[1] - M[1]) * perp[1];
  if (Math.abs(h) < 1e-9) return none;
  const tol = (settings.sketch.hintDeg * Math.PI) / 180;
  const cross = (p: V2, r: V2) => p[0] * r[1] - p[1] * r[0];
  const centreNow: V2 = ((): V2 => { const t = (h * h - (L / 2) * (L / 2)) / (2 * h); return [M[0] + perp[0] * t, M[1] + perp[1] * t]; })();
  const found: { err: number; h: number; end: 0 | 1; hint: Hint }[] = [];
  const straight = linesThrough(scene, pl);
  for (const end of [0, 1] as const) {
    const P = end === 0 ? A : B;
    // the way from P to the centre of an arc that would meet smoothly there: towards the centre of a round, square to a straight line
    const ways: { ref: Ref; way: V2 }[] = [
      ...roundsThrough(scene, pl, P).map((R) => { const Rc = localOf(pl, R.center); return { ref: R.ref, way: unit([Rc[0] - P[0], Rc[1] - P[1]]) }; }),
      ...straight.filter((l) => onSegment(P, l.a, l.b)).map((l) => { const d = unit([l.b[0] - l.a[0], l.b[1] - l.a[1]]); return { ref: l.ref, way: [-d[1], d[0]] as V2 }; }),
    ];
    for (const { ref, way } of ways) {
      const den = cross(perp, way);
      if (Math.abs(den) < 1e-9) continue; // (the line or round is met smoothly only by a flat arc)
      const t = cross([P[0] - M[0], P[1] - M[1]], way) / den; // (where the centre of the arc that meets it smoothly at P stands on the chord's bisector)
      const root = Math.sqrt(t * t + (L / 2) * (L / 2));
      const target = h > 0 ? t + root : t - root;
      const r1 = unit([P[0] - centreNow[0], P[1] - centreNow[1]]);
      const err = Math.acos(Math.max(-1, Math.min(1, Math.abs(r1[0] * way[0] + r1[1] * way[1]))));
      if (err <= tol) found.push({ err, h: target, end, hint: { kind: "tangent", ref, end } });
    }
  }
  const best = found.sort((x, y) => x.err - y.err)[0];
  if (!best) return none;
  // the other end too, when the same arc meets it smoothly (a half round on two parallel sides)
  const other = found.find((x) => x.end !== best.end && Math.abs(x.h - best.h) <= 1e-6 * Math.max(1, L));
  return { at: liftOf(pl, [M[0] + perp[0] * best.h, M[1] + perp[1] * best.h]), hints: other ? [best.hint, other.hint] : [best.hint] };
}

/** The straight lines of this plane an arc can run on smoothly from: the drawn ones and the body's straight edges as they fall on it. */
function linesThrough(scene: Scene, pl: Plane): { ref: Ref; a: V2; b: V2 }[] {
  const get = (r: Ref) => scene.parts[r];
  const n = normalOfPlane(pl);
  const out: { ref: Ref; a: V2; b: V2 }[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "line" || p.origin !== "drawn" || p.center || p.bulge || p.spline || p.exact || p.derived) continue;
    const q = segmentOf(get, p.ref);
    if (q && q.every((x) => Math.abs(dot(sub(x, pl.at), n)) <= 1e-3)) out.push({ ref: p.ref, a: localOf(pl, q[0]), b: localOf(pl, q[1]) });
  }
  for (const l of anchorLines(scene, pl, {})) out.push({ ref: l.ref, a: localOf(pl, l.a), b: localOf(pl, l.b) });
  return out;
}
const onSegment = (p: V2, a: V2, b: V2): boolean => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return false;
  const along = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len;
  return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len <= 1e-4 && along >= -1e-4 && along <= len + 1e-4;
};

/**
 * The constraints (kind and parts) to add once a line or an arc is made with the hints it took (`in_280`, `in_281`: one function for both): `ends` are what each end was put on (an on-line or on-circle hint for the
 * first and for the second end), `hints` the rest (level, upright, parallel, square, as long as, tangent). A tangent that is at an end also puts that end on the circle, if it was not already.
 */
const isStraight = (p: Scene["parts"][string] | undefined): boolean => p?.kind === "line" && !p.center && !p.circle && !p.spline && !p.bulge;
export function hintRelations(scene: Scene, curve: Ref, ends: readonly (readonly Hint[])[], hints: readonly Hint[]): { kind: Hint["kind"]; parts: Ref[] }[] {
  const part = scene.parts[curve];
  if (part?.kind !== "line") return [];
  const corner = (i: number) => (i === 0 ? part.a : part.b);
  const out: { kind: Hint["kind"]; parts: Ref[] }[] = [];
  const on = new Set<string>();
  ends.forEach((hs, i) => { for (const h of hs) if (h.ref && isPlace(h)) { on.add(`${i}:${h.ref}`); out.push({ kind: h.kind, parts: [corner(i), h.ref] }); } });
  for (const h of hints) {
    if (isPlace(h)) continue; // (an end's: they are in `ends`)
    if (h.kind === "tangent" && h.ref && h.end !== undefined && !isStraight(scene.parts[h.ref]) && !on.has(`${h.end}:${h.ref}`)) { on.add(`${h.end}:${h.ref}`); out.push({ kind: "onCircle", parts: [corner(h.end), h.ref] }); }
    out.push({ kind: h.kind, parts: h.kind === "horizontal" || h.kind === "vertical" ? [curve] : [curve, h.ref!] });
  }
  return out;
}

/** The circle whose centre is exactly here, on this plane: drawing a circle's centre on it asks to make them concentric. */
export function circleCentredAt(spent: Scene, pl: Plane, at: Vec3): Ref | null {
  const scene = live(spent);
  for (const a of anchorRounds(scene, pl)) if (dist(a.center, at) < 1e-6) return a.ref; // (the centre of a circular edge of the body)
  for (const c of Object.values(scene.parts)) {
    if (c.kind !== "circle" || c.origin !== "drawn" || c.plane !== pl.ref) continue;
    const centre = scene.parts[c.center];
    if (centre?.kind === "corner" && dist(centre.at, at) < 1e-6) return c.ref;
  }
  return null;
}

/**
 * The centre of a circular edge of the body that the pointer is at (`in_308`): the point of a circle being drawn is taken to it, and the circle is then concentric with the edge. A centre of a drawn circle is a corner and
 * is snapped to like one; the edge of a body has no corner there, so it is found here.
 */
export function anchorCentreAt(spent: Scene, pl: Plane, pv: PointerView): { at: Vec3; ref: Ref } | null {
  let best: { at: Vec3; ref: Ref; px: number } | null = null;
  for (const a of anchorRounds(live(spent), pl, { seen: seenFrom(live(spent), pv, pl) })) {
    const [x, y] = pv.project(a.center);
    const px = Math.hypot(x - pv.x, y - pv.y);
    if (px <= settings.sketch.snapPx && (!best || px < best.px)) best = { at: a.center, ref: a.ref, px };
  }
  return best ? { at: best.at, ref: best.ref } : null;
}

/** A part of the drawing or a straight edge of the body as a polygon's edge can be taken along it: its way on the plane. */
function waysOn(scene: Scene, pl: Plane, pv: PointerView): { ref: Ref; way: V2 }[] {
  const seen = seenFrom(scene, pv, pl);
  const projected = new Map(anchorLines(scene, pl, { seen }).map((l) => [l.ref, [l.a, l.b] as [Vec3, Vec3]]));
  return Object.values(scene.parts).flatMap((p) => {
    if (!((p.kind === "line" && ((p.origin === "drawn" && !p.center && !p.derived && !p.exact) || projected.has(p.ref))) || (p.kind === "plane" && p.origin === "body" && projected.has(p.ref)))) return [];
    const q = projected.get(p.ref) ?? segmentOf((r) => scene.parts[r], p.ref);
    if (!q || Math.abs(dot(sub(q[0], pl.at), normalOfPlane(pl))) > 1e-3 || Math.abs(dot(sub(q[1], pl.at), normalOfPlane(pl))) > 1e-3) return [];
    const [a, b] = [localOf(pl, q[0]), localOf(pl, q[1])];
    return Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6 ? [] : [{ ref: p.ref, way: unit([b[0] - a[0], b[1] - a[1]]) }];
  });
}

/** `d` brought to within half of `period` of 0. */
const wrap = (d: number, period: number): number => d - period * Math.round(d / period);

/**
 * THE POLYGON'S EDGES WHILE IT IS DRAWN (`in_3536`): `base` is where the pointer has the first corner. The polygon is turned so that an edge is level or upright, else along or square to a line, when it is nearly so;
 * then, with no size typed, it is sized so that such an edge is in line with a point of the drawing, or the first corner level or upright with one. A corner on a line, a circle or another corner stays there; with no
 * edge to take, the corner level or upright with the middle is offered as before (`in_1285`).
 */
export function polygonHint(spent: Scene, pl: Plane, centre: Vec3, pv: PointerView, base: Vec3, sides: number, sized: boolean): { at: Vec3; hints: Hint[] } {
  const corner = lineHint(spent, pl, centre, pv, base);
  if (!settings.sketch.snapOn || corner.hints.some(isPlace)) return corner;
  const scene = live(spent);
  const c = localOf(pl, centre), e = localOf(pl, base);
  const r0 = Math.hypot(e[0] - c[0], e[1] - c[1]);
  const points = alignPoints(scene, pv, pl).map((p) => localOf(pl, p)).filter((p) => Math.hypot(p[0] - c[0], p[1] - c[1]) > 1e-6);
  if (r0 < 1e-6 || points.some((p) => Math.hypot(p[0] - e[0], p[1] - e[1]) < 1e-6)) return corner;
  const first0 = Math.atan2(e[1] - c[1], e[0] - c[0]);
  const step = (2 * Math.PI) / sides;
  const period = sides % 2 ? step / 2 : step; // (the edges' normals, a line having no sense: of an odd polygon they lie half a step apart)
  const tol = Math.min((settings.sketch.hintDeg * Math.PI) / 180, period / 4);
  // the turn that would put the normal of some edge the way `normal` points
  const turnTo = (normal: number): number => wrap(normal - first0 - step / 2, period);
  const best = (list: { turn: number; hint: Hint }[]) => list.filter((x) => Math.abs(x.turn) <= tol).sort((a, b) => Math.abs(a.turn) - Math.abs(b.turn))[0];
  const snap = best([{ turn: turnTo(Math.PI / 2), hint: { kind: "horizontal" } }, { turn: turnTo(0), hint: { kind: "vertical" } }])
    ?? best(waysOn(scene, pl, pv).flatMap(({ ref, way }) => { const a = Math.atan2(way[1], way[0]); return [{ turn: turnTo(a + Math.PI / 2), hint: { kind: "parallel" as const, ref } }, { turn: turnTo(a), hint: { kind: "perpendicular" as const, ref } }]; }));
  if (!snap) return corner;
  const first = first0 + snap.turn;
  const at = (r: number): Vec3 => liftOf(pl, [c[0] + r * Math.cos(first), c[1] + r * Math.sin(first)]);
  let size = r0;
  if (!sized) {
    const apothem = Math.cos(step / 2);
    const px = (r: number): number => { const [a, b] = [pv.project(at(r)), pv.project(at(r0))]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const sizes = points.flatMap((p) => {
      const d: V2 = [p[0] - c[0], p[1] - c[1]];
      const edges = Array.from({ length: sides }, (_, k) => { const n = first + step / 2 + step * k; return (d[0] * Math.cos(n) + d[1] * Math.sin(n)) / apothem; });
      const own = [Math.abs(Math.cos(first)) > 0.1 ? d[0] / Math.cos(first) : 0, Math.abs(Math.sin(first)) > 0.1 ? d[1] / Math.sin(first) : 0];
      return [...edges, ...own].filter((r) => r > 1e-6 && px(r) <= settings.sketch.alignPx);
    });
    size = sizes.sort((a, b) => px(a) - px(b))[0] ?? r0;
  }
  return { at: at(size), hints: [snap.hint] };
}

/** The dashed lines of a polygon being drawn (`in_3536`): from a point of the drawing that an edge is in line with to that edge's far end. `corners` are the polygon's. */
export function polygonInline(spent: Scene, pl: Plane, centre: Vec3, corners: readonly Vec3[]): [Vec3, Vec3][] {
  const scene = live(spent);
  const points = [...Object.values(scene.parts).flatMap((p) => (p.kind === "corner" && Math.abs(dot(sub(p.at, pl.at), normalOfPlane(pl))) <= 1e-3 ? [p.at] : [])), ...anchorCorners(scene, pl).map((x) => x.at)];
  return corners.flatMap((a, k): [Vec3, Vec3][] => {
    const b = corners[(k + 1) % corners.length]!;
    const [p, q] = [localOf(pl, a), localOf(pl, b)];
    const way = unit([q[0] - p[0], q[1] - p[1]]);
    // (the one farthest from the edge: one line an edge)
    const on = points.filter((x) => dist(x, centre) > 1e-6 && dist(x, a) > 1e-6 && dist(x, b) > 1e-6 && Math.abs((localOf(pl, x)[0] - p[0]) * way[1] - (localOf(pl, x)[1] - p[1]) * way[0]) < 1e-6)
      .sort((x, y) => dist(y, a) - dist(x, a))[0];
    return on ? [[on, dist(on, a) > dist(on, b) ? a : b]] : [];
  });
}

/** The constraint a polygon's snapped edge asks for, on the first of its new lines that runs that way (`in_3536`). */
export function polygonRelations(before: Scene, after: Scene, pl: Plane, hints: readonly Hint[]): { kind: Hint["kind"]; parts: Ref[] }[] {
  const get = (r: Ref) => after.parts[r];
  const way = (ref: Ref): V2 | null => { const q = segmentOf(get, ref) ?? anchorLines(after, pl).filter((l) => l.ref === ref).map((l) => [l.a, l.b] as const)[0]; if (!q) return null; const [a, b] = [localOf(pl, q[0]), localOf(pl, q[1])]; return unit([b[0] - a[0], b[1] - a[1]]); };
  const made = Object.values(after.parts).filter((p) => p.kind === "line" && !(p.ref in before.parts));
  return hints.flatMap((h) => {
    const to: V2 | null = h.kind === "horizontal" ? [1, 0] : h.kind === "vertical" ? [0, 1] : (h.kind === "parallel" || h.kind === "perpendicular") && h.ref ? way(h.ref) : null;
    if (!to) return [];
    const line = made.find((p) => { const d = way(p.ref); return !!d && Math.abs(h.kind === "perpendicular" ? d[0] * to[0] + d[1] * to[1] : d[0] * to[1] - d[1] * to[0]) < 1e-6; });
    return line ? hintRelations(after, line.ref, [[], []], [h]) : [];
  });
}
