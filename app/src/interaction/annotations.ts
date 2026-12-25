// What is applied to the selected parts, shown on the parts themselves (`in_058`..`in_061`, `in_118`). Constraints belong to the thing they constrain: a line has line constraints
// (horizontal, vertical, length, parallel, perpendicular, equal, angle, distances), a vertex has vertex constraints (fixed, coincident, same height, distances); a plane or a
// face has none, it is only what its lines fill in. Each constraint is one annotation placed where it means something:
//   on the line (horizontal, vertical, a length), at the vertex (fixed, coincident), between the two lines (parallel, equal), where the lines meet if extended (perpendicular),
//   as a small arc between the two lines (an angle), and as the segment it measures (a distance between two things).
// Pure: derived from the scene and the selection; the UI places a bubble at `at` and draws `lines`.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { settings } from "../shared/settings.ts";
import { add, scale, sub, dot, cross, normalize, mid, length } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { lookup, splitRefs } from "../operation/scene.ts";
import { buildMap, structuralRelations } from "../operation/ownership.ts";
import { sketchOfEdge } from "../operation/edgesource.ts";
import type { Lookup } from "../operation/part.ts";
import { pointOf, segmentOf, roundOf, relationKind, curveMid, planeOfParts, normalOfPlane } from "../operation/part.ts";
import { actionsFor, measureAction } from "./actions.ts";
import type { MateMode } from "../operation/mates.ts";
import { mateStatus, faceMiddle, isPartMode } from "../operation/mates.ts";
import { mateDoubtWords } from "./matewords.ts";
import { alignPartOf } from "../operation/alignparts.ts";
import { lengthEditable } from "./lengths.ts";
import { ROWS, REFERENCES_ONLY } from "./rows.ts";
import { faceEdges } from "./offsetbody.ts";

export interface Annotation {
  /** the relation id, or "measure" for a number that could be locked */
  id: string;
  relationId: string | null;
  kind: string;
  label: string;
  /** where its bubble goes */
  at: Vec3;
  /** the number shown: the locked value, or what the parts measure now */
  value: number | null;
  unit: "mm" | "deg" | "mm²" | null;
  locked: boolean;
  /** a read-only (driven) dimension: its number is in brackets and is not typed over (`in_3488` question 19) */
  driven?: true;
  /** its sketch cannot hold it with the others: red (`in_3488` question 19) */
  clash?: true;
  /** a number you can type over */
  editable: boolean;
  /** a measurement of references only (a line of the body): it cannot be locked */
  readOnly: boolean;
  broken: boolean;
  /** which face it is on is not sure: its bubble carries a "?" */
  unsure?: true;
  open: boolean;
  /** a distance between two points: the way it is taken now (the bubble has a button for the next, `in_2116`) */
  axis?: "distance" | "hdistance" | "vdistance";
  /** a mark shown before the number: Ø for a diameter, R for a radius */
  symbol?: string;
  /** a number of the selection that is not a relation (a mate's gap or angle): the action a typed value is for (`in_318`) */
  measureId?: string;
  /** the dimension's number follows this formula of named parameters (`Relation.link`, `dec_named_parameters`): its box opens with it, and its title says so */
  formula?: string;
  /** a few words before the number (gap, distance, offset, angle) and a place in a column of such numbers: the numbers of a mate that stand over one spot are told apart and set one under the other (`in_320`) */
  tag?: string;
  stack?: number;
  /** the parts it ties the selection to (shown amber while it is open) */
  others: Ref[];
  /** polylines drawn with it: the arc of an angle, the segment a distance measures */
  lines: Vec3[][];
  /** polylines drawn dashed with it: the lines from an arc's centre to its ends, that the mark of its angle is drawn between (`in_463`) */
  dashed?: Vec3[][];
  /** what a length or a diameter measures between (`in_1889`): its dashed arrow is drawn from this while the bubble is pointed at or open */
  span?: Span;
  /** a square corner it is about (two lines held square): where they meet and the way along each; a small square is drawn there while it is pointed at or open (`in_1919`) */
  corner?: Corner;
  /** the two things an alignment ties (two points level, two lines parallel or as long as each other, two points mirrored): a dashed line between them while it is pointed at or open (`in_1919`) */
  link?: [Vec3, Vec3];
  /** a locked dimension of the open sketch in the detailed display (`dec_detailed_display`, `in_2694`): its dimension line and its witness lines are drawn all the time, not only while it is pointed at or open */
  always?: true;
  /** shown only because the detailed display is on (not of what is selected or dragged): it is drawn and takes no click, so a click where it stands does what it does in the simple display (`dec_detailed_display`: only what is drawn changes) */
  through?: true;
  /** how much of it is left while it fades away (an offer for what was just drawn, `in_1917`) */
  alpha?: number;
  /** a constraint on offer for the selection, not yet made (`in_1889`: an amber bubble on the part, in place of the bar's button): the action a click runs */
  offer?: string;
  /**
   * an offer that is an alignment of two bodies (`dec_body_alignment` section 4, `in_2662`: one bubble, two stages), which shows its NAME beside its icon: `move`, a click moves the body so that it is true and makes
   * nothing (no padlock); `lock`, it was applied and a click on its padlock keeps it as a constraint
   */
  stage?: "move" | "lock";
  /** the green "⋯" that puts the applied constraints away and brings them back (`in_3499`); `hidden`: they are away */
  toggle?: { hidden: boolean };
  /**
   * a button of what is selected, not a constraint (`in_1952`: what the helpful bar held is bubbles too): the eye of a body, the lock that shows its constraints, a sheet's four, the gear and its short list, select similar.
   * `id`: the action a click runs; `on`: what it switches is on; `amber`: a constraint or a mate on offer; `menu`: a click opens this short list instead, each row an action on `part`; `row`: its place in the row of them.
   */
  act?: { id: string; icon: string; on?: true; amber?: true; row: number; of: number; menu?: { part: Ref; items: { id: string; label: string; icon: string; enabled: boolean; why: string | null }[] } };
}
/** A constraint that is made and holds: what the green "⋯" puts away. One that is broken, or a number only measured, is not one. */
const holds = (a: Annotation): boolean => !!a.relationId && !a.broken && !a.unsure /* (a "?" is not put away: it is waiting to be answered) */ && !a.offer && (a.value === null || a.locked);
/** With two or more applied constraints on show, a green "⋯" among them puts them all away and brings them back (`in_3499`); one whose bubble is open stays. A single one is shown as it is. Pure. */
export function withAppliedToggle(list: Annotation[], hidden: boolean): Annotation[] {
  const applied = list.filter(holds);
  if (applied.length < 2) return list;
  const at = [0, 1, 2].map((k) => applied.reduce((n, a) => n + a.at[k]!, 0) / applied.length) as unknown as Vec3;
  const toggle: Annotation = { id: "applied:toggle", relationId: null, kind: "offers:all", label: hidden ? "Show the constraints" : "Hide the constraints", at, value: null, unit: null, locked: false, editable: false, readOnly: false, broken: false, open: false, others: [], lines: [], toggle: { hidden } };
  return [...(hidden ? list.filter((a) => !holds(a) || a.open) : list), toggle];
}
/** The buttons of what is selected as bubbles (`in_1952`): one annotation each, in the order given. `at` is only where the row is anchored; the page puts the row beside the part. Pure. */
export function actAnnotations(items: readonly { id: string; icon: string; title: string; on?: true; amber?: true; menu?: NonNullable<Annotation["act"]>["menu"] }[], at: Vec3): Annotation[] {
  return items.map((it, row): Annotation => ({
    id: `act:${it.id}`, relationId: null, kind: it.icon, label: it.title, at, value: null, unit: null, locked: false, editable: false, readOnly: false, broken: false, open: false, others: [], lines: [],
    act: { id: it.id, icon: it.icon, row, of: items.length, ...(it.on ? { on: true as const } : {}), ...(it.amber ? { amber: true as const } : {}), ...(it.menu ? { menu: it.menu } : {}) },
  }));
}
/** The two ends a number measures between, the normal of the plane they lie in (null: not known, the view's own is used), and whether the arrow stands off the line (a length) or lies on it (a diameter). */
export interface Span { a: Vec3; b: Vec3; n: Vec3 | null; off: boolean; /** a tip only at `b` (a radius: from the centre out to the rim) */ heads?: 1; /** the solid lines of the annotation are the plain form of the same thing: the arrow takes their place while it is shown */ plain?: true; /** the arrow stands on the side away from this point (the middle of the figure the line belongs to, `in_1909`) */ from?: Vec3 }

const labelOf = (kind: string): string => ROWS.find((r) => r.id === kind)?.label ?? kind;
const isPart = (scene: Scene, r: Ref) => ["corner", "line", "circle"].includes(scene.parts[r]?.kind ?? "");

/** The nearest points of two infinite lines (a through p, b through q), or null if parallel. */
function closestOfLines(p: Vec3, u: Vec3, q: Vec3, v: Vec3): [Vec3, Vec3] | null {
  const w = sub(p, q);
  const [a, b, c, d, e] = [dot(u, u), dot(u, v), dot(v, v), dot(u, w), dot(v, w)];
  const den = a * c - b * b;
  if (den < 1e-9) return null;
  const s = (b * e - c * d) / den;
  const t = (a * e - b * d) / den;
  return [add(p, scale(u, s)), add(q, scale(v, t))];
}
/** The foot of the perpendicular from p on the infinite line through a and b. */
const footOn = (p: Vec3, a: Vec3, b: Vec3): Vec3 => {
  const u = normalize(sub(b, a));
  return add(a, scale(u, dot(sub(p, a), u)));
};
/** A small arc at `v` from the direction to p to the direction to q, through the smaller angle. */
function arcBetween(v: Vec3, p: Vec3, q: Vec3): { points: Vec3[]; middle: Vec3 } {
  const a = normalize(sub(p, v));
  const b = normalize(sub(q, v));
  const r = Math.min(length(sub(p, v)), length(sub(q, v))) * 0.3;
  const cos = Math.max(-1, Math.min(1, dot(a, b)));
  const angle = Math.acos(cos);
  const n = normalize(cross(a, b));
  const perp = length(n) < 1e-9 ? cross(a, [0, 0, 1]) : cross(n, a); // in the plane of both, at a right angle to a
  const at = (t: number): Vec3 => add(v, scale(add(scale(a, Math.cos(angle * t)), scale(normalize(perp), Math.sin(angle * t))), r));
  const points = Array.from({ length: 17 }, (_, i) => at(i / 16));
  const bisector = length(add(a, b)) < 1e-9 ? normalize(perp) : normalize(add(a, b));
  return { points, middle: add(v, scale(bisector, r * 1.3)) };
}

export interface Corner { v: Vec3; a: Vec3; b: Vec3 }
interface Placed { at: Vec3; lines: Vec3[][]; dashed?: Vec3[][]; span?: Span; corner?: Corner; link?: [Vec3, Vec3] }
/** Where a constraint of this kind between these parts is shown, and the lines drawn with it. Null if its parts are gone. */
function place(get: Lookup, kind: string, parts: readonly Ref[]): Placed | null {
  const pl = planeOfParts(get, [...parts]);
  const kinds = parts.map((r) => (get(r) ? relationKind(get, r, pl) : undefined)); // (a circular edge of a body is a circle: an anchor, `in_308`)
  const corners = parts.filter((_, i) => kinds[i] === "corner");
  const lines = parts.filter((_, i) => kinds[i] === "line");
  const circles = parts.filter((_, i) => kinds[i] === "circle");
  const pt = (r: Ref | undefined) => (r ? pointOf(get, r) : null);
  const seg = (r: Ref | undefined) => (r ? segmentOf(get, r, pl) : null);
  const [c1, c2] = [pt(corners[0]), pt(corners[1])];
  const [s1, s2] = [seg(lines[0]), seg(lines[1])];
  switch (kind) {
    case "length":
      return s1 ? { at: mid(s1[0], s1[1]), lines: [], span: { a: s1[0], b: s1[1], n: pl ? normalOfPlane(pl) : null, off: true } } : null;
    case "horizontal": case "vertical":
      return s1 ? { at: mid(s1[0], s1[1]), lines: [] } : null;
    case "fixed": case "coincident":
      return c1 ? { at: c1, lines: [] } : null;
    case "sameHeight": case "sameAcross":
      return c1 && c2 ? { at: mid(c1, c2), lines: [], link: [c1, c2] } : null;
    case "midpoint":
      return c1 ? { at: c1, lines: [] } : null;
    case "symmetric":
      return c1 && c2 ? { at: mid(c1, c2), lines: [], link: [c1, c2] } : null;
    case "hdistance": case "vdistance": {
      // the measured way is drawn solid, across or up from the first corner; the rest of the way to the second corner is dashed
      if (!c1 || !c2 || !pl) return null;
      const way = kind === "hdistance" ? pl.u : pl.v;
      const foot = add(c1, scale(way, dot(sub(c2, c1), way)));
      return { at: mid(c1, foot), lines: [[c1, foot]], dashed: [[foot, c2]], span: { a: c1, b: foot, n: normalOfPlane(pl), off: false, plain: true } };
    }
    case "diameter": {
      const c = circles[0] ? roundOf(get, circles[0]) : null;
      // a circle's size stands on a dashed line from its centre out to its edge, up and to the right (`in_1919`, as the rebuild draws it)
      if (!c) return null;
      if (!pl) return { at: c.center, lines: [] };
      const rim = add(c.center, scale(normalize(add(pl.u, pl.v)), c.radius));
      // (`in_2021`, `in_2022`: the number is a diameter, so its arrow goes right across the circle, a head at each end; from the centre out it read as a radius)
      const far = add(c.center, scale(normalize(add(pl.u, pl.v)), -c.radius));
      return { at: mid(c.center, rim), lines: [], span: { a: far, b: rim, n: normalOfPlane(pl), off: false } };
    }
    case "concentric": {
      const c = circles[0] ? roundOf(get, circles[0]) : null;
      return c ? { at: c.center, lines: [] } : null;
    }
    case "equalRadius": {
      // between the two centres: a circle's, or an arc's own (`dec_equal_radius_arcs`)
      const [a, b] = parts.map((r) => { const p = get(r); return p?.kind === "line" && p.center ? pt(p.center) : roundOf(get, r)?.center ?? null; });
      return a && b ? { at: mid(a, b), lines: [] } : null;
    }
    case "equalLength": case "parallel":
      return s1 && s2 ? { at: mid(mid(s1[0], s1[1]), mid(s2[0], s2[1])), lines: [], link: [mid(s1[0], s1[1]), mid(s2[0], s2[1])] } : null; // in the space between them
    case "perpendicular": {
      if (!s1 || !s2) return null;
      const hit = closestOfLines(s1[0], normalize(sub(s1[1], s1[0])), s2[0], normalize(sub(s2[1], s2[0])));
      if (!hit) return { at: mid(mid(s1[0], s1[1]), mid(s2[0], s2[1])), lines: [] };
      const v = mid(hit[0], hit[1]); // where they meet if extended
      const away = (sg: [Vec3, Vec3]): Vec3 => normalize(sub(length(sub(sg[0], v)) >= length(sub(sg[1], v)) ? sg[0] : sg[1], v)); // (along each line, towards its far end)
      return { at: v, lines: [], corner: { v, a: away(s1), b: away(s2) } };
    }
    case "arcAngle": return lines[0] ? arcAngleMarks(get, lines[0]) : null;
    case "angle": {
      if (!s1 || !s2) return null;
      const [la, lb] = [get(lines[0]!), get(lines[1]!)];
      if (la?.kind !== "line" || lb?.kind !== "line") return null;
      const sharedRef = [la.a, la.b].find((r) => r === lb.a || r === lb.b);
      const v = pt(sharedRef);
      if (!v || !sharedRef) return null;
      const p = pt(sharedRef === la.a ? la.b : la.a);
      const q = pt(sharedRef === lb.a ? lb.b : lb.a);
      if (!p || !q) return null;
      const arc = arcBetween(v, p, q);
      return { at: arc.middle, lines: [arc.points] };
    }
    case "distance": {
      // (the way measured is a thin line; pointed at, the dashed arrow takes its place, `in_1909`)
      const between = (a: Vec3, b: Vec3): Placed => ({ at: mid(a, b), lines: [[a, b]], span: { a, b, n: pl ? normalOfPlane(pl) : null, off: false, plain: true } });
      if (c1 && c2) return between(c1, c2);
      if (c1 && s1) return between(c1, footOn(c1, s1[0], s1[1]));
      if (s1 && s2) { const m = mid(s1[0], s1[1]); return between(m, footOn(m, s2[0], s2[1])); }
      return null;
    }
    case "radius": {
      // an arc's radius: from its centre out to the middle of the arc, where the number stands (`in_1909`)
      const l = lines[0] ? get(lines[0]) : undefined;
      if (l?.kind !== "line" || !l.center) return null;
      const [o, m] = [pt(l.center), curveMid(get, l)];
      return o && m ? { at: m, lines: [], span: { a: o, b: m, n: pl ? normalOfPlane(pl) : null, off: false, heads: 1 } } : null;
    }
    case "tangent": {
      // where the line touches the circle or the arc: the foot of its centre on the line (an arc is a line part that has a centre: the straight one is the other)
      const c = circles[0] ? roundOf(get, circles[0]) : null;
      const isArc = (r: Ref) => { const l = get(r); return l?.kind === "line" && !!l.center; };
      const arc = lines.map((r) => get(r)).find((l) => l?.kind === "line" && !!l.center);
      const arcCentre = arc?.kind === "line" && arc.center ? pt(arc.center) : null;
      // two circles that touch: where the line between their centres crosses the first one's edge
      if (circles.length === 2) {
        const [c1, c2] = [roundOf(get, circles[0]!), roundOf(get, circles[1]!)];
        if (!c1 || !c2) return null;
        const dv: Vec3 = [c2.center[0] - c1.center[0], c2.center[1] - c1.center[1], c2.center[2] - c1.center[2]];
        const dl = Math.hypot(...dv) || 1;
        const sign = dl >= Math.abs(c1.radius - c2.radius) + 1e-9 && Math.abs(dl - (c1.radius + c2.radius)) <= Math.abs(dl - Math.abs(c1.radius - c2.radius)) ? 1 : c1.radius >= c2.radius ? 1 : -1;
        return { at: [c1.center[0] + (dv[0] / dl) * c1.radius * sign, c1.center[1] + (dv[1] / dl) * c1.radius * sign, c1.center[2] + (dv[2] / dl) * c1.radius * sign], lines: [] };
      }
      // an arc with a circle: they meet at the end of the arc that is on the circle (the end whose distance from the circle's centre is nearest its radius)
      if (arc && arc.kind === "line" && (c || lines.filter(isArc).length === 2)) {
        const [pa, pb] = [pt(arc.a), pt(arc.b)];
        if (!pa || !pb) return null;
        if (!c) return { at: pa, lines: [] };
        const off = (p: Vec3) => Math.abs(Math.hypot(p[0] - c.center[0], p[1] - c.center[1], p[2] - c.center[2]) - c.radius);
        return { at: off(pa) <= off(pb) ? pa : pb, lines: [] };
      }
      const straight = seg(lines.find((r) => !isArc(r)));
      const centre = c ? c.center : arcCentre;
      return straight && centre ? { at: footOn(centre, straight[0], straight[1]), lines: [] } : null;
    }
    case "onCircle": case "onLine":
      return c1 ? { at: c1, lines: [] } : null;
    default:
      return null;
  }
}

/** The middle of the figure each drawn line belongs to (the lines joined to it corner to corner), worked out once for a scene: where a length's arrow stands away from (`in_1909`). */
const middles = new WeakMap<Scene, Map<Ref, Vec3>>();
function figureMiddle(scene: Scene, line: Ref): Vec3 | null {
  let m = middles.get(scene);
  if (!m) {
    m = new Map();
    const lines = Object.values(scene.parts).filter((p): p is Extract<typeof p, { kind: "line" }> => p.kind === "line" && p.origin === "drawn" && !p.derived);
    const group = new Map<Ref, Ref>(); // corner -> the corner that stands for its figure
    const find = (r: Ref): Ref => { let x = r; while (group.get(x) !== undefined && group.get(x) !== x) x = group.get(x)!; return x; };
    for (const l of lines) { for (const c of [l.a, l.b]) if (!group.has(c)) group.set(c, c); group.set(find(l.a), find(l.b)); }
    const sums = new Map<Ref, { p: Vec3; n: number }>();
    for (const c of group.keys()) { const q = scene.parts[c]; if (q?.kind !== "corner") continue; const s = sums.get(find(c)) ?? { p: [0, 0, 0] as Vec3, n: 0 }; s.p = add(s.p, q.at); s.n++; sums.set(find(c), s); }
    for (const l of lines) { const s = sums.get(find(l.a)); if (s && s.n > 2) m.set(l.ref, scale(s.p, 1 / s.n)); } // (a line on its own has no outside)
    middles.set(scene, m);
  }
  return m.get(line) ?? null;
}
/** A length's span with the point its arrow stands away from. */
const outward = (scene: Scene, span: Span, parts: readonly Ref[]): Span => { const from = span.off && parts.length === 1 ? figureMiddle(scene, parts[0]!) : null; return from ? { ...span, from } : span; };

/** The annotation of one relation (where it is shown, its number, its state), or null if its parts are gone. */
function annotationOf(scene: Scene, rel: Scene["relations"][number], sel: readonly Ref[], focus: string | null, map: ReturnType<typeof buildMap>): Annotation | null {
  const placed = place(lookup(scene), rel.kind, rel.parts);
  if (!placed) return null;
  const action = actionsFor(scene, rel.parts).find((a) => a.id === rel.kind && a.dimensional);
  const measured = action ? action.measure() : null;
  const locked = rel.value !== undefined && rel.locked !== false;
  return {
    id: rel.id, relationId: rel.id, kind: rel.kind, label: labelOf(rel.kind), ...(["distance", "hdistance", "vdistance"].includes(rel.kind) && rel.parts.length === 2 && rel.parts.every((p) => lookup(scene)(p)?.kind === "corner") ? { axis: rel.kind as "distance" | "hdistance" | "vdistance" } : {}), at: placed.at, ...(rel.kind === "diameter" ? { symbol: "Ø" } : rel.kind === "radius" ? { symbol: "R" } : {}),
    value: rel.value === undefined ? null : locked ? rel.value : measured ?? rel.value,
    unit: rel.value === undefined ? null : action?.unit ?? (rel.kind === "angle" ? "deg" : "mm"),
    locked, editable: rel.value !== undefined && !rel.driven, ...(rel.driven ? { driven: true as const } : {}), readOnly: false,
    broken: (map.items.get(rel.id)?.broken ?? false) || rel.lapsed === true, open: focus === rel.id,
    others: rel.parts.filter((p) => !sel.includes(p)), lines: placed.lines, ...(placed.dashed ? { dashed: placed.dashed } : {}), ...(placed.span ? { span: outward(scene, placed.span, rel.parts) } : {}), ...(placed.corner ? { corner: placed.corner } : {}), ...(placed.link ? { link: placed.link } : {}), ...(rel.link !== undefined ? { formula: rel.link } : {}),
  };
}

/** What each selected part has applied, one annotation per constraint (a constraint between two selected parts is shown once), then the measure of the selection that could be locked. */
export function annotationsFor(scene: Scene, selection0: readonly Ref[], focus: string | null, all = false): Annotation[] {
  // an edge of the body that lies where a sketch part was says what that part says (its radius, its constraints), and its numbers are shown on the edge (`in_209`)
  const src = selection0.length === 1 ? sketchOfEdge(scene, selection0[0]!) : null;
  const selection = src ? [src.ref] : selection0;
  const base = annotationsOf0(scene, selection, focus, all);
  const out0 = [...base, ...(src && !base.some((a) => a.kind === "radius") ? arcRadius(scene, src.ref) : [])];
  // (shown where the edge is: out along the extrusion and through the moves the body has had since the sketch made it, `dec_normal_cad_sketches` stage 3)
  return src ? out0.map((a) => ({
    ...a, at: src.place(a.at), lines: a.lines.map((ln) => ln.map((q) => src.place(q))),
    // (its arrow, dashed lines, corner mark and link go with it: the length of a top edge was drawn on the edge the body was extruded from, `in_2129`)
    ...(a.span ? { span: { ...a.span, a: src.place(a.span.a), b: src.place(a.span.b), ...(a.span.from ? { from: src.place(a.span.from) } : {}) } } : {}),
    ...(a.dashed ? { dashed: a.dashed.map((ln) => ln.map((q) => src.place(q))) } : {}),
    ...(a.corner ? { corner: { ...a.corner, v: src.place(a.corner.v) } } : {}),
    ...(a.link ? { link: [src.place(a.link[0]), src.place(a.link[1])] as [Vec3, Vec3] } : {}),
  })) : out0;
}
/** The radius of an arc of a sketch (a whole circle already has its radius and diameter among the actions): the number is shown, it cannot be typed over here. */
function arcRadius(scene: Scene, ref: Ref): Annotation[] {
  const l = scene.parts[ref];
  if (l?.kind !== "line" || !l.center) return [];
  const [c, a] = [scene.parts[l.center], scene.parts[l.a]];
  const m = curveMid(lookup(scene), l);
  if (c?.kind !== "corner" || a?.kind !== "corner" || !m) return [];
  return [{ id: "radius", relationId: null, kind: "radius", label: "Radius", at: m, symbol: "R", value: Math.round(Math.hypot(...sub(a.at, c.at)) * 1e4) / 1e4, unit: "mm", locked: false, editable: false, readOnly: true, broken: false, open: false, others: [], lines: [], ...(place(lookup(scene), "radius", [ref])?.span ? { span: place(lookup(scene), "radius", [ref])!.span! } : {}) }];
}
/** The marks of how far an arc goes (`in_463`): the lines from its centre to its two ends, dashed, and a little arc between them on the way the arc goes; where the number stands. */
function arcAngleMarks(get: Lookup, ref: Ref): { at: Vec3; lines: Vec3[][]; dashed: Vec3[][] } | null {
  const l = get(ref);
  if (l?.kind !== "line" || !l.center) return null;
  const [o, a, b, m] = [pointOf(get, l.center), pointOf(get, l.a), pointOf(get, l.b), curveMid(get, l)];
  const pl = planeOfParts(get, [ref]);
  if (!o || !a || !b || !m || !pl) return null;
  const n = normalOfPlane(pl);
  const turn = (p: Vec3, q: Vec3): number => { const [u, v] = [sub(p, o), sub(q, o)]; return Math.atan2(dot(n, cross(u, v)), dot(u, v)); };
  const sweep = turn(a, m) + turn(m, b); // (signed: the way the arc goes about its centre)
  const ra = sub(a, o);
  const r = Math.min(length(ra), length(sub(b, o))) * 0.3;
  const at = (t: number): Vec3 => {
    const th = sweep * t;
    const [u, w] = [ra, cross(n, ra)];
    return add(o, scale(add(scale(u, Math.cos(th)), scale(w, Math.sin(th))), r / (length(ra) || 1)));
  };
  const points = Array.from({ length: 33 }, (_, i) => at(i / 32));
  const out = sub(at(0.5), o);
  return { at: add(o, scale(out, 1.35)), lines: [points], dashed: [[o, a], [o, b]] };
}
/** The measure of an arc's angle as a number that can be typed over (it makes the arc's angle a constraint). */
function arcAngleMeasure(scene: Scene, ref: Ref): Annotation | null {
  const act = actionsFor(scene, [ref]).find((a) => a.id === "arcAngle" && a.dimensional);
  const marks = arcAngleMarks(lookup(scene), ref);
  const v = act?.measure();
  if (!act || !marks || v === null || v === undefined) return null;
  return { id: "measure:arcAngle", relationId: null, kind: "arcAngle", label: act.label, at: marks.at, symbol: "∠", value: v, unit: "deg", locked: false, editable: act.enabled, readOnly: !act.enabled, broken: false, open: false, others: [], lines: marks.lines, dashed: marks.dashed };
}
function annotationsOf0(scene: Scene, selection: readonly Ref[], focus: string | null, all: boolean): Annotation[] {
  const hidden = all ? new Set<string>() : structuralRelations(scene); // (the joins of a body's outline are not shown unless all are asked for, `in_239`)
  const sel = selection.filter((r) => isPart(scene, r)); // planes, faces and the body have no constraints of their own
  const map = buildMap(scene);
  // what a selected line or circle has applied includes what its end points and centre have (a coincident, a point on a circle): selecting the part always shows its constraints (`in_195`)
  const scope = new Set<Ref>(sel);
  for (const r of sel) {
    const p = scene.parts[r];
    if (p?.kind === "line") [p.a, p.b, ...(p.center ? [p.center] : [])].forEach((c) => scope.add(c));
    else if (p?.kind === "circle") scope.add(p.center);
  }
  const arcs = sel.length === 1 ? scene.parts[sel[0]!] : undefined;
  const arcAngle = arcs?.kind === "line" && arcs.center && !scene.relations.some((rel) => rel.kind === "arcAngle" && rel.parts.includes(arcs.ref)) ? arcAngleMeasure(scene, arcs.ref) : null; // (an arc says how far round it goes as well as its radius, `in_463`)
  // one thing selected shows what it has; two show what joins the two; more show none (a box of lines would bring up every constraint in it, `in_1332`)
  const items = sel.filter((r) => { const k = scene.parts[r]?.kind; return k === "line" || k === "circle" || k === "corner"; });
  const own = (r: Ref): Set<Ref> => { const q = scene.parts[r]; const set = new Set<Ref>([r]); if (q?.kind === "line") [q.a, q.b, ...(q.center ? [q.center] : [])].forEach((c) => set.add(c)); else if (q?.kind === "circle") set.add(q.center); return set; };
  const owns = items.length === 2 ? items.map(own) : [];
  const shows = (rel: { parts: readonly Ref[] }): boolean => items.length > 2 ? false : owns.length ? owns.every((o) => rel.parts.some((p) => o.has(p))) : rel.parts.some((p) => scope.has(p));
  const out = scene.relations.filter((rel) => rel.kind !== "arcEnds" && !hidden.has(rel.id) && shows(rel)).map((rel) => annotationOf(scene, rel, sel, focus, map)).filter((a): a is Annotation => !!a);
  const m = measureOf(scene, selection);
  return [...out, ...(m ? [m] : []), ...(arcAngle ? [arcAngle] : []), ...mateAnnotations(scene, selection, focus)];
}

/**
 * Every constraint that has to do with these bodies (`in_1157`), whether or not anything is selected: the ones on the body's own corners, edges, circles and faces, on the sketch it was made from, and the mates and other relations it shares with other parts.
 * `null` for every constraint of the whole scene.
 */
export function annotationsOfBodies(scene: Scene, bodies: readonly Ref[] | null, focus: string | null): Annotation[] {
  const map = buildMap(scene);
  const live = bodies === null ? Object.values(scene.parts).filter((p) => p.kind === "body").map((p) => p.ref) : bodies.filter((r) => scene.parts[r]?.kind === "body"); // (the refs may be faces too: their constraints, `in_1177`)
  const scope = new Set<Ref>();
  const single = Object.values(scene.parts).filter((p) => p.kind === "body").length <= 1;
  for (const p of Object.values(scene.parts)) if (p.origin === "body" && p.kind !== "body" && (p.of ? live.includes(p.of) : single)) scope.add(p.ref); // (what the kernel made of it: its corners, edges, circles, faces)
  for (const r of live) {
    const b = scene.parts[r];
    const step = b?.kind === "body" ? scene.steps.find((st) => `x_${st.id}` === b.id) : undefined;
    for (const q of step?.parts ?? []) scope.add(q); // (the sketch it was made from)
    if (typeof step?.params.holes === "string") for (const q of splitRefs(step.params.holes)) scope.add(q as Ref);
  }
  for (const r of (bodies ?? [])) { // (a face: the face itself and its edges and corners, `in_1177`)
    const f = scene.parts[r];
    if (f?.kind === "plane" && f.origin === "body") { scope.add(r); for (const e of faceEdges(scene, f)) scope.add(e); }
  }
  for (const r of [...scope]) { // (a line is held by what holds its ends, a circle by its centre)
    const p = scene.parts[r];
    if (p?.kind === "line") [p.a, p.b, ...(p.center ? [p.center] : [])].forEach((c) => scope.add(c));
    else if (p?.kind === "circle") scope.add(p.center);
  }
  const everywhere = bodies === null;
  const rels = scene.relations.filter((rel) => rel.kind !== "arcEnds" && rel.kind !== "mate" && (everywhere || rel.parts.some((q) => scope.has(q))));
  const out = rels.map((rel) => annotationOf(scene, rel, [], focus, map)).filter((a): a is Annotation => !!a);
  const mates = mateAnnotations(scene, everywhere ? [...live, ...scene.relations.flatMap((rel) => rel.parts)] : [...live, ...scope], focus);
  return [...out, ...mates];
}

/**
 * Every locked dimension and every constraint mark of one sketch, whether or not anything is selected: what the detailed display shows while that sketch is open (`dec_detailed_display`, `in_2692`, `in_2694`; the simple
 * display shows those of what is selected and no more, `in_2691` question 3 b). The relations that name something drawn in the sketch, as `sketchFreedom` takes them; the joins of an outline are left out as they are for
 * a selection (`in_239`). A locked dimension is marked `always`: its line and witness lines are drawn without being pointed at. A number that is kept but not locked (the padlock opened on a dimension,
 * `locked: false`) is shown as its bubble alone, as measured, with no line of its own: left out, a bubble whose padlock was clicked went away under the pointer.
 */
export function annotationsOfSketch(scene: Scene, sketch: string, focus: string | null): Annotation[] {
  const hidden = structuralRelations(scene), map = buildMap(scene);
  const mine = (r: Ref): boolean => { const p = scene.parts[r]; return !!p && p.origin === "drawn" && p.sketch === sketch; };
  return scene.relations
    .filter((rel) => rel.kind !== "arcEnds" && rel.kind !== "mate" && !hidden.has(rel.id) && rel.parts.some(mine))
    .map((rel) => annotationOf(scene, rel, [], focus, map))
    .flatMap((a): Annotation[] => (a ? [a.value !== null && (a.locked || a.driven) ? { ...a, always: true } : a] : []));
}

/**
 * The constraints on offer for the selection as bubbles on the parts (`in_1889`, `in_1899`; what is offered is still decided by `suggest.ts`, the old rules): each stands where the constraint itself would
 * be shown once made (`place`), else at `spot` (the middle of the selection, where the bar stood). A click makes it.
 */
export function offerAnnotations(scene: Scene, selection: readonly Ref[], items: readonly { id: string; label: string; parts?: Ref[]; kind?: string }[], spot: Vec3 | null, alpha = 1): Annotation[] {
  const get = lookup(scene);
  return items.flatMap((it): Annotation[] => {
    // (a mate stands on the face it would move, with a dashed line to the face it would bring it to while it is pointed at, `in_2046`: placed as a sketch's constraint is, it stood off the body and pointed at nothing)
    // (an alignment of two bodies' parts stands by the part that is moved TO, a face, an edge or a corner alike, at the point it is taken at, with a dashed line from the part that moves while it is pointed at, `dec_body_alignment` section 4)
    const ends = !(it.kind ?? it.id).startsWith("align:") ? null : it.parts?.length === 2 ? it.parts.map((r) => alignPartOf(scene, r)?.at ?? null) : [null, null]; // (a row between whole bodies has no part to stand by: it stands at `spot`, by the body the others are moved to)
    const stage = !(it.kind ?? it.id).startsWith("align:") ? null : it.id.startsWith("align:lock") /* (one's padlock, and "Lock all") */ ? "lock" as const : "move" as const;
    const faces = ends ? null : (it.kind ?? it.id).startsWith("mate:") ? (it.parts ?? selection).map((r) => faceMiddle(scene, r)).filter((q): q is Vec3 => !!q) : null;
    const pd: Placed | null = ends ? (ends[1] ? { at: ends[1], lines: [], ...(ends[0] ? { link: [ends[0], ends[1]] as [Vec3, Vec3] } : {}) } : null) : faces ? (faces[0] ? { at: faces[0], lines: [], ...(faces[1] ? { link: [faces[0], faces[1]] as [Vec3, Vec3] } : {}) } : null) : place(get, it.kind ?? it.id, it.parts ?? selection);
    const at = pd?.at ?? spot ?? (it.parts?.[0] ? faceMiddle(scene, it.parts[0]) : null) /* (an offer between faces of bodies stands on the face that came to the other, `in_2018`) */; return !at ? [] : [{
    ...(pd?.corner ? { corner: pd.corner } : {}), ...(pd?.link ? { link: pd.link } : {}), // (what it would look like made: the square of a square corner, the line between what it would line up)
    // (one found by nearness stands where it would be made, between the selection and the part close by, with the icon of what it makes: not at the middle of the selection, `in_1908`)
    id: `offer:${it.id}`, relationId: null, kind: it.kind ?? it.id, label: it.label, at, ...(alpha < 1 ? { alpha } : {}), value: null, unit: null, locked: false, editable: false, readOnly: false,
    broken: false, open: false, others: [], lines: [], offer: it.id, ...(stage ? { stage } : {}),
  }]; });
}

const SHORT_SPAN_PX = 90; // (about a bubble and a half: a measured way shorter than this on the screen is under its own bubble)
/**
 * The dashed arrow of a length or a diameter (`in_1889`, as the rebuild draws it): a length's bubble stands off its line, at the middle of where the arrow goes; while the bubble is
 * pointed at or open (`shown`), a dashed line with an open tip at each end is drawn there, each tip a little short of what it points at, with a thin line from each end of what is measured.
 * `mm`: the size of a pixel where it is drawn; `forward`: the way the view looks, the normal used when the plane is not known. Pure.
 */
export function withDimArrows(list: Annotation[], shown: (a: Annotation) => boolean, mm: number, forward: Vec3, shift: (id: string) => Vec3 | null = () => null): Annotation[] {
  return list.map((x0) => {
    // the marks drawn only while it is pointed at or open: the little square of a square corner, the dashed line between two things an alignment ties (`in_1919`)
    const k = settings.sketch.cornerMarkPx * mm;
    let x: Annotation = !shown(x0) || (!x0.corner && !x0.link) ? x0 : {
      ...x0,
      lines: [...x0.lines, ...(x0.corner ? [[add(x0.corner.v, scale(x0.corner.a, k)), add(x0.corner.v, add(scale(x0.corner.a, k), scale(x0.corner.b, k))), add(x0.corner.v, scale(x0.corner.b, k))]] : [])],
      dashed: [...(x0.dashed ?? []), ...(x0.link ? [x0.link] : [])],
    };
    const sp = x.span;
    const len = sp ? length(sub(sp.b, sp.a)) : 0;
    if (!sp || len < 1e-9) return x;
    const dir = normalize(sub(sp.b, sp.a));
    const side0 = normalize(cross(sp.n ?? forward, dir));
    const side = sp.from && dot(side0, sub(mid(sp.a, sp.b), sp.from)) < -1e-9 ? scale(side0, -1) : side0; // (outside the figure, not across it)
    // (`shift`: how far the bubble was dragged, as a move in the scene: the arrow goes out or in with it, square to the line; along the line the bubble stays at the middle of its arrow, `in_1910`)
    // a distance whose way is short on the screen (a hole's centre to the edge beside it) stands off it as a length does, with its thin lines out to it: on the way itself its bubble covered what it measured
    // (`in_2689`, `sw-dimension-bubble-covers-the-hole`); a longer one stays on its line (`in_1909`)
    const off = sp.off || (!!sp.plain && mm > 0 && len / mm < SHORT_SPAN_PX);
    const dragged = off ? shift(x.id) : null;
    const o = off ? add(scale(side, settings.sketch.dimOffsetPx * mm), dragged ? scale(side0, dot(dragged, side0)) : [0, 0, 0]) : ([0, 0, 0] as Vec3);
    const [A, B] = [add(sp.a, o), add(sp.b, o)];
    const at = off ? mid(A, B) : x.at;
    if (off && !sp.off) x = { ...x, span: { ...sp, off: true } }; // (so the bubble is dragged as a length's is: the arrow moves with it)
    if (!shown(x)) return off ? { ...x, at } : x;
    const gap = Math.min(settings.sketch.arrowGapPx * mm, len * 0.3), h = settings.sketch.arrowHeadPx * mm;
    const [from, to] = [add(A, scale(dir, gap)), sub(B, scale(dir, gap))];
    const head = (tip: Vec3, d: Vec3): Vec3[] => [1, -1].map((sg) => add(tip, add(scale(d, -h * Math.cos(0.45)), scale(side, sg * h * Math.sin(0.45))))).flatMap((w, i) => (i === 0 ? [w, tip] : [w]));
    const start = sp.heads === 1 ? A : from; // (a radius starts at the centre itself: no tip there)
    return { ...x, at, lines: [...(sp.plain ? [] : x.lines), ...(off ? [[sp.a, A], [sp.b, B]] : []), head(to, dir), ...(sp.heads === 1 ? [] : [head(from, scale(dir, -1))])], dashed: [...(x.dashed ?? []), [start, to]] };
  });
}

/** The annotations of these relations whether or not their parts are selected (to show what a refused change would have broken). */
export function annotationsOf(scene: Scene, ids: readonly string[]): Annotation[] {
  const map = buildMap(scene);
  return [...scene.relations.filter((r) => ids.includes(r.id) && r.kind !== "mate").map((rel) => annotationOf(scene, rel, [], null, map)).filter((a): a is Annotation => !!a), ...mateAnnotations(scene, [], null, ids)]; // (the mates among them: a refused change flashes them, `in_338`)
}

/** The measure of the selected pair (or part) when the relation table offers a number for it and no relation of that kind already holds it. */
function measureOf(scene: Scene, selection: readonly Ref[]): Annotation | null {
  if (selection.length < 1 || selection.length > 2 || !selection.every((r) => isPart(scene, r))) return null;
  // a number that only references have (a line of the body, two body corners) is shown as a measurement too, but cannot be locked
  const a = measureAction(actionsFor(scene, selection), (x) => x.enabled || x.why === REFERENCES_ONLY);
  if (!a || !a.unit) return null;
  // the distance between a straight edge and a curved one is no one number (the chord of an arc is not where it is): nothing is measured, no line is drawn
  if (a.id === "distance" && selection.some((r) => { const p = scene.parts[r]; return p?.kind === "line" && (p.mid || p.circle || p.center); })) return null;
  // the length of a block's edge can be set too: the face at its end is pushed or pulled (`lengths.ts`)
  const bodyLine = a.id === "length" && selection.length === 1 && !a.enabled && lengthEditable(scene, selection[0]!);
  const v = a.measure();
  if (v === null) return null;
  if (scene.relations.some((r) => r.kind === a.id && r.value !== undefined && a.parts.length === r.parts.length && a.parts.every((p) => r.parts.includes(p)))) return null;
  const placed = place(lookup(scene), a.id, a.parts);
  const at = placed?.at ?? a.spot();
  if (!at) return null;
  return { id: "measure", relationId: null, kind: a.id, label: a.label, at, ...(a.id === "diameter" ? { symbol: "Ø" } : a.id === "radius" ? { symbol: "R" } : a.id === "length" ? { symbol: "Length" } : {}), /* (the word says what the number is: a length is not the size a fillet would get, `in_2682`) */ value: v, unit: a.unit, locked: false, editable: a.enabled || bodyLine, readOnly: !a.enabled && !bodyLine, broken: false, open: false, others: [], lines: placed?.lines ?? [], ...(placed?.span ? { span: outward(scene, placed.span, a.parts) } : {}) };
}

/** What each kind of mate is called (the tooltip of its icon), and the word before its number when it has one. */
const MATE_WORDS: Record<MateMode, { label: string; tag?: string }> = {
  flush: { label: "Flush faces", tag: "gap" }, coaxial: { label: "Coaxial", tag: "offset" }, parallel: { label: "Parallel faces", tag: "distance" }, parallelAxes: { label: "Parallel axes" },
  perpendicular: { label: "Perpendicular faces" }, perpendicularAxes: { label: "Perpendicular axes" }, angle: { label: "Angle between faces", tag: "angle" }, angleAxes: { label: "Angle between axes", tag: "angle" }, axisToFace: { label: "Axis perpendicular to a face" }, tangent: { label: "Tangent" },
  pointOnPoint: { label: "Corners together" }, pointOnLine: { label: "Corner on an edge" }, pointOnPlane: { label: "Corner on a face" }, lineOnLine: { label: "Edges in one line" }, lineInPlane: { label: "Edge lying in a face" }, centred: { label: "Faces centred" }, // (the locks of corners, edges and faces, `dec_body_alignment` stage 4)
};
/**
 * The mates of the bodies and faces that are selected, shown as any constraint is: a bubble with its icon (and its number when it has one), there only while a body or a face it joins is selected; red when it is not true (`in_338`).
 * A mate's number is typed over on its bubble; a click puts back one that is not true; the cross takes it away.
 */
function mateAnnotations(scene: Scene, selection: readonly Ref[], focus: string | null, ids?: readonly string[]): Annotation[] {
  const sel = new Set(selection);
  const out: Annotation[] = [];
  for (const m of mateStatus(scene)) {
    const rel = scene.relations.find((r) => r.id === m.id);
    if (!rel || !(ids ? ids.includes(m.id) : rel.parts.some((q) => sel.has(q)) || (m.mover && sel.has(m.mover.ref)) || (m.other && sel.has(m.other.ref)))) continue;
    const middle = (b: Ref | undefined): Vec3 | null => { const q = b ? scene.parts[b] : undefined; return q?.kind === "body" && q.bbox ? [(q.bbox.min[0] + q.bbox.max[0]) / 2, (q.bbox.min[1] + q.bbox.max[1]) / 2, (q.bbox.min[2] + q.bbox.max[2]) / 2] : null; };
    const partAt = (f: typeof m.mover): Vec3 | null => (f && isPartMode(m.mode) ? f.point : null); // (a corner, or the middle of an edge or a face, of a mate of points, lines and planes: it has no face to stand on)
    const at = partAt(m.mover) ?? (m.mover ? faceMiddle(scene, m.mover.ref) : null) ?? (m.other?.bodyId ? partAt(m.other) : null) ?? (m.other ? faceMiddle(scene, m.other.ref) : null) ?? middle(rel.parts[0]) ?? middle(rel.parts[1]);
    if (!at) continue;
    const words = MATE_WORDS[m.mode];
    const hasNumber = m.mode === "flush" || m.mode === "coaxial" || m.mode === "angle" || m.mode === "angleAxes" || (m.mode === "parallel" && m.counts);
    out.push({
      id: m.id, relationId: m.id, kind: `mate:${m.mode}`, label: `${words.label}${mateDoubtWords(m) ? `: ${mateDoubtWords(m)}` : m.state === "off" ? ": no longer true (click to put it back)" : ""}`, at, ...(m.unsure && m.state !== "lost" ? { unsure: true as const } : {}),
      value: hasNumber ? m.gap : null, unit: hasNumber ? (m.mode === "angle" || m.mode === "angleAxes" ? "deg" : "mm") : null, locked: true, editable: !!hasNumber && m.state !== "lost" && !m.guess, readOnly: false, broken: m.state !== "ok", open: focus === m.id,
      ...(words.tag ? { tag: words.tag } : {}), others: rel.parts.filter((q) => !sel.has(q) && q in scene.parts), lines: [],
    });
  }
  return out;
}

/** The parts to show in amber: everything the open constraint ties. */
export function focusParts(scene: Scene, focus: string | null): Ref[] {
  const rel = focus ? scene.relations.find((r) => r.id === focus) : undefined;
  return rel ? rel.parts.filter((p) => p in scene.parts) : []; // (every part it ties, the selected ones too: with the pair selected nothing else would light and the constraint would not say what it is for, `in_1129`)
}

