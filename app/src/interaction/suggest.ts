// Suggested constraints (`in_195`): with one or two parts of a drawing selected, the constraints that could be put on them (and are not on them yet) are offered as little buttons by the selection; a click applies one.
// The first selected part moves to meet the one selected after it, as for the same constraint from the menu (`in_229`).
import type { Plane } from "../operation/part.ts";
import { anchorRounds, anchorLines, anchorCorners } from "../operation/anchors.ts";
import type { Vec3 } from "../math/vec.ts";
import { dot, sub, length, scale, normalize } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { pointOf, segmentOf, circleOf, localOf, roundOf } from "../operation/part.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import { lookup, nextId } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { settings } from "../shared/settings.ts";
import { formatId, worldRef } from "../shared/ref.ts";
import { actionsFor, partMateAction } from "./actions.ts";
import type { PartBodies } from "./mate.ts";
import { similarTo } from "./similar.ts";
import { breakable, topItems } from "../operation/groups.ts";
import type { MateMode } from "../operation/mates.ts";
import { impliedMate } from "./implied.ts";
import { featureOf, existingMate, mateStatus, isPartMode, isWorldPlane, mateModeOf } from "../operation/mates.ts";
import { apply as applyCommand } from "../operation/commands.ts";
import { solveScene } from "./engine.ts";
import { HOW_OFFERED, GUIDE_SNAPS } from "./snapmap.ts";
import type { AlignPart } from "../operation/alignparts.ts";
import { alignPartOf, bodyBox } from "../operation/alignparts.ts";
import type { AlignRow } from "../operation/aligntable.ts";
import { ALIGN_ROWS, rowsFor, rowName, bodyRows } from "../operation/aligntable.ts";
import type { Aligned } from "./align.ts";
import { alignPair, lockKind, alignBodiesShifts } from "./align.ts";

export interface Suggestions { at: Vec3; items: { id: string; label: string; /** what it would tie, the selection and whatever else it reaches for (a corner close by): lit while its bubble is pointed at, and where the bubble stands (`in_1908`) */ parts?: Ref[]; /** the constraint it makes, when the id is not its name (one found by nearness) */ kind?: string }[] }
/** The offer that opens everything that fits the selection (`in_1926`): the "⋯" bubble. */
export const OFFER_ALL = "offers:all";

/** What could be applied to this selection: geometric constraints only (a number is asked for where it is shown), those not already holding, and where to put the buttons. Null for nothing to offer. */
/** Whether a point of the model can be seen from the view while sketching on a plane (`in_312`): the parts of the body that cannot are not offered by proximity. */
export type Seen = (plane: Plane, p: Vec3) => boolean;
const optsFor = (plane: Plane, seen?: Seen) => (seen ? { seen: (p: Vec3) => seen(plane, p) } : {});

export function suggestionsFor(scene: Scene, selection: readonly Ref[], tol = 0, seen?: Seen, all = false): Suggestions | null {
  const constraints = constraintsFor(scene, selection, tol, seen, all);
  // "select similar" is offered when two or more like things are selected and there are more like them (`in_268`, `in_381`); "group" for two or more things, "ungroup" when a whole group is selected (`in_269`, `in_381`: they are offered like a suggested icon), after the constraints
  const more = [similarOffer(scene, selection), groupOffer(scene, selection), ungroupOffer(scene, selection)].filter((o): o is { at: Vec3; item: { id: string; label: string } } => !!o);
  if (!more.length) return constraints;
  const items = [...(constraints?.items ?? []), ...more.map((o) => o.item)];
  return { at: constraints?.at ?? more[0]!.at, items };
}

/** The middle of what is selected, where the buttons stand. */
function spotOf(scene: Scene, selection: readonly Ref[]): Vec3 | null {
  const get = lookup(scene);
  const spots = selection.slice(0, 60).map((r): Vec3 | null => {
    const p = scene.parts[r];
    if (p?.kind === "corner") return pointOf(get, r);
    if (p?.kind === "line") { const s = segmentOf(get, r); return s ? [(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2, (s[0][2] + s[1][2]) / 2] : null; }
    if (p?.kind === "circle") return circleOf(get, r)?.center ?? null;
    if (p?.kind === "body" && p.bbox) return [(p.bbox.min[0] + p.bbox.max[0]) / 2, (p.bbox.min[1] + p.bbox.max[1]) / 2, (p.bbox.min[2] + p.bbox.max[2]) / 2];
    if (p?.kind === "plane" && p.mesh && p.mesh.length >= 9) { let x = 0, y = 0, z = 0, n = 0; for (let i = 0; i + 2 < p.mesh.length; i += 3) { x += p.mesh[i]!; y += p.mesh[i + 1]!; z += p.mesh[i + 2]!; n++; } return [x / n, y / n, z / n]; }
    return null;
  }).filter((q): q is Vec3 => !!q);
  if (!spots.length) return null;
  return [spots.reduce((a, q) => a + q[0], 0) / spots.length, spots.reduce((a, q) => a + q[1], 0) / spots.length, spots.reduce((a, q) => a + q[2], 0) / spots.length];
}
function groupOffer(scene: Scene, selection: readonly Ref[]): { at: Vec3; item: { id: string; label: string } } | null {
  if (selection.length < 2 || selection.some((r) => scene.parts[r]?.origin === "world") || topItems(scene, selection).length < 2) return null;
  const at = spotOf(scene, selection);
  const count = (k: (p: Scene["parts"][string]) => boolean): number => selection.filter((r) => { const p = scene.parts[r]; return !!p && k(p); }).length;
  const faces = count((p) => p.kind === "face"), edges = count((p) => p.kind === "line" || p.kind === "circle"), bodies = count((p) => p.kind === "body");
  const said = [faces === 1 ? "1 face" : faces ? `${faces} faces` : "", edges === 1 ? "1 edge" : edges ? `${edges} edges` : "", bodies === 1 ? "1 body" : bodies ? `${bodies} bodies` : ""].filter((w) => w).join(", "); // (what is in the selection, so it can be told what Delete or a constraint would act on, `in_2673`)
  return at ? { at, item: { id: "select:group", label: said ? `Group (${said})` : "Group" } } : null;
}
function ungroupOffer(scene: Scene, selection: readonly Ref[]): { at: Vec3; item: { id: string; label: string } } | null {
  if (!breakable(scene, selection).length) return null;
  const at = spotOf(scene, selection);
  return at ? { at, item: { id: "select:ungroup", label: "Ungroup" } } : null;
}

const offers = new WeakMap<Scene, Map<string, { count: number } | null>>();
/** Select similar as a button, when what is selected has others like it (the same body or sketch): where it stands (the middle of what is selected) and the button. */
function similarOffer(scene: Scene, selection: readonly Ref[]): { at: Vec3; item: { id: string; label: string } } | null {
  if (selection.length < 2 || selection.length > 8) return null; // (only once two like things are already selected: one alone is not asking for more, `in_381`)
  const memo = offers.get(scene) ?? offers.set(scene, new Map()).get(scene)!;
  const key = selection.join("|");
  let found = memo.get(key);
  if (found === undefined) {
    const r = similarTo(scene, selection);
    found = r.ok && r.refs.length > selection.length ? { count: r.refs.length - selection.length } : null;
    memo.set(key, found);
  }
  if (!found) return null;
  const at = spotOf(scene, selection);
  if (!at) return null;
  return { at, item: { id: "select:similar", label: `Select similar (${found.count} more)` } };
}

/**
 * How far a constraint is from being true as drawn (`in_1925`, `in_1926`): the furthest any drawn corner would go, or a circle's radius would change, if it were made, in mm. Infinity when it cannot be made,
 * when it would clash, or when what is already made implies it (nothing to offer: it holds). The one measure of "nearly true": the command is tried on the scene, the sketch solved, and nothing kept.
 */
const shiftMemo = new WeakMap<Scene, Map<string, number>>();
function shiftOf(scene: Scene, key: string, make: () => Command | null): number {
  const memo = shiftMemo.get(scene) ?? new Map<string, number>();
  shiftMemo.set(scene, memo);
  const had = memo.get(key);
  if (had !== undefined) return had;
  let far = Infinity;
  const cmd = make();
  const tried = cmd ? applyCommand(scene, cmd) : null;
  if (cmd && tried?.ok) {
    const solved = solveScene(tried.value);
    const id = cmd.type === "addRelation" ? cmd.relation.id : null;
    if (!solved.planes.some((p) => p.status === "conflict" || (id !== null && p.redundant.includes(id)))) {
      const [get0, get1] = [lookup(scene), lookup(solved.scene)];
      far = 0;
      for (const p of Object.values(scene.parts)) {
        const q = solved.scene.parts[p.ref];
        if (p.kind === "corner" && q?.kind === "corner") far = Math.max(far, Math.hypot(q.at[0] - p.at[0], q.at[1] - p.at[1], q.at[2] - p.at[2]));
        if (p.kind === "circle" && q?.kind === "circle") { const [a, b] = [circleOf(get0, p.ref), circleOf(get1, p.ref)]; if (a && b) far = Math.max(far, Math.abs(a.radius - b.radius)); }
      }
    }
  }
  memo.set(key, far);
  return far;
}

/**
 * The constraints on offer for a selection (`in_1926`, which changed `dec_refactor_old_app`'s "what is offered stays the old app's"): only what is nearly true as drawn and not yet held, the nearest first,
 * `settings.sketch.offerMax` at most, and one "⋯" (`OFFER_ALL`) when more fit than are shown. `all`: the "⋯" was pressed: everything that fits, as the old app offered it.
 */
function constraintsFor(scene: Scene, selection: readonly Ref[], tol = 0, seen?: Seen, all = false): Suggestions | null {
  if (selection.length < 1 || selection.length > 2) return null;
  const get = lookup(scene);
  const parts = selection.map((r) => scene.parts[r]);
  // Which code offers is told by what is selected, not by a list of what is allowed (`in_2069`, `in_2071`): anything with a drawn part of a sketch in it is the sketch's constraints (what each can share with the body's edges,
  // corners or faces is what `actionsFor` says; nothing, if nothing); only bodies, their faces and edges and the world are the mates of bodies. Before, a drawn part with anything of a body went to the mates, which
  // cannot take it, and was offered nothing.
  const drawnOne = (p: (typeof parts)[number]) => !!p && p.origin === "drawn" && p.movable && (p.kind === "corner" || p.kind === "line" || p.kind === "circle");
  if (!parts.some(drawnOne)) return matesFor(scene, selection, tol, all);
  if (!parts.every((p) => p && (drawnOne(p) || p.origin === "body" || p.origin === "world"))) return null; // (faces and edges of bodies, and the world's planes, are offered the mates that fit them: `inv_constraint_uniformity`)
  const have = (id: string, refs: readonly Ref[]) => scene.relations.some((r) => r.kind === id && r.parts.length === refs.length && refs.every((x) => r.parts.includes(x)));
  const fits = actionsFor(scene, selection).filter((a) => a.group === "relation" && !a.dimensional && a.enabled && !have(a.id, a.parts));
  const near: Suggestions["items"] = nearItems(scene, selection, tol, seen).map((n) => ({ id: n.id, label: n.label, kind: n.kind, parts: n.kind === "onCircle" || n.kind === "onLine" ? [...n.corners, n.target] : [...selection, n.target] }));
  // what the snaps left belongs to the part, not to the moment after the draw (`in_1930`): an end of a selected line, the centre of a selected circle or a selected corner that still stands exactly level or upright
  // with another corner, or at the middle of a line, is offered that for as long as it is so and not made; read from the sketch as it is, so it is there after a reload too
  const ends = [...new Set(parts.flatMap((p) => (p?.kind === "line" ? [p.a, p.b] : p?.kind === "circle" ? [p.center] : p?.kind === "corner" ? [p.ref] : [])))];
  for (const sn of guideSnaps(scene, ends, () => true)) { const a = sn.parts.every((r) => selection.includes(r)) ? null : snapAction(scene, sn); if (a) near.push({ id: `recent:snap|${sn.kind}|${sn.parts.join("|")}`, label: a.label, kind: sn.kind, parts: [...sn.parts] }); }
  for (const e of ends) for (const line of middleOf(scene, e)) if (!selection.includes(line)) near.push({ id: `recent:${e}|mid:${line}`, label: "At the middle", kind: "midpoint", parts: [e, line] });
  const asItem = (a: (typeof fits)[number]): Suggestions["items"][number] => ({ id: a.id, label: a.label, parts: a.parts });
  const items = offerRows(near, fits.map((a) => ({ item: asItem(a), far: shiftOf(scene, `${a.id}|${a.parts.join(",")}`, () => a.run()), listOnly: HOW_OFFERED[a.id]?.by === "list" })), tol, all);
  if (!items.length) return null;
  // by the selection: the middle of what is selected
  const spots = selection.map((r): Vec3 | null => {
    const p = scene.parts[r];
    if (p?.kind === "corner") return pointOf(get, r);
    if (p?.kind === "line") { const s = segmentOf(get, r); return s ? [(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2, (s[0][2] + s[1][2]) / 2] : null; }
    const c = circleOf(get, r);
    return c ? c.center : null;
  }).filter((q): q is Vec3 => !!q);
  if (!spots.length) return null;
  const at: Vec3 = [spots.reduce((a, q) => a + q[0], 0) / spots.length, spots.reduce((a, q) => a + q[1], 0) / spots.length, spots.reduce((a, q) => a + q[2], 0) / spots.length];
  return { at, items };
}

/**
 * Which offers are shown, the one rule for a sketch's constraints and for the mates of bodies alike (`in_2047`, `in_2048`: they were two pieces of code, and each rule the human gave reached one of them). `near`: what was
 * found by nearness, always first. `fits`: everything that fits the selection and is not made, each with how far it is from being so already (`far`; Infinity: the try says it cannot be made, and it is not offered at
 * all, `in_2020`). Shown at once: what is nearly so (within `tol`), the nearest first, up to `offerMax`. The rest that can be made is behind the "⋯", which hides two or more, never one (`in_1928`): pressed, it stays
 * where it is and the rest come out beside what was shown, in the same order, and a second press puts them back.
 */
function offerRows(near: Suggestions["items"], fits: { item: Suggestions["items"][number]; far: number; /** offered in the list of all that fit only, however nearly so */ listOnly?: boolean }[], tol: number, all: boolean): Suggestions["items"] {
  const reach = Math.max(tol, 1e-6);
  const can = fits.filter((x) => x.far !== Infinity);
  const true_ = can.filter((x) => !x.listOnly && x.far <= reach).sort((x, y) => x.far - y.far);
  const first = [...near, ...true_.map((x) => x.item)].slice(0, settings.sketch.offerMax);
  const rest = [...near, ...[...can].sort((x, y) => x.far - y.far).map((x) => x.item)].filter((x) => !first.some((f) => f.id === x.id));
  // everything that fits, grouped (`in_2219`): a line beside a dozen others fits "parallel" a dozen times, and a row of a dozen chips that look the same cannot be told apart. One chip for each kind, the nearest of its kind (the rest of
  // that kind are chosen by selecting the other part), its label saying how many there are
  const grouped = ((): Suggestions["items"] => {
    const kinds = new Map<string, { item: Suggestions["items"][number]; n: number }>();
    for (const x of rest) { const k = x.kind ?? x.id.split(/[|:]/)[0]!; const have = kinds.get(k); if (have) have.n++; else kinds.set(k, { item: x, n: 1 }); }
    return [...kinds.values()].slice(0, 8).map(({ item, n }) => (n > 1 ? { ...item, label: `${item.label} (the nearest of ${n}: select the other part to choose)` } : item));
  })();
  return grouped.length < 2 ? [...first, ...grouped] /* (one alone is shown: behind a "⋯" it saved no room, `in_1928`, `in_3499`) */ : all ? [...first, ...grouped, { id: OFFER_ALL, label: "Fewer: only what is nearly so" }] : [...first, { id: OFFER_ALL, label: `${rest.length} more that fit` }];
}

const UP: Vec3 = [0, 0, 1];
/** The angle between two directions taken as lines, in degrees (0 to 90). */
const lineDeg = (a: Vec3, b: Vec3): number => { const [la, lb] = [Math.hypot(...a), Math.hypot(...b)]; return la < 1e-12 || lb < 1e-12 ? 90 : (Math.acos(Math.min(1, Math.abs(dot(a, b)) / (la * lb))) * 180) / Math.PI; };
/**
 * How far a mate is from being so already, as a sketch's constraint is tried (`shiftOf`): within reach when its faces or axes are within `settings.sketch.hintDeg` of the way it wants them (how far apart they are
 * does not count, it only orders them); beyond any reach when they are not, so it is offered behind the "⋯" only. A mate with a number of its own, or one this does not know, is behind the "⋯" too.
 */
function mateFar(scene: Scene, id: string, parts: readonly Ref[]): number {
  const FAR = 1e9, deg = settings.sketch.hintDeg;
  const one = id === "mate:horizontal" || id === "mate:vertical";
  if (one) {
    const f = parts[0] ? featureOf(scene, parts[0], "parallel") ?? featureOf(scene, parts[0], "parallelAxes") : null;
    if (!f) return FAR;
    const flat = !!featureOf(scene, parts[0]!, "parallel");
    const off = lineDeg(f.dir, UP); // (a flat face is level when its normal is upright; a round one when its axis lies level)
    const level = flat ? off : 90 - off;
    // (the opposite of what is nearly so is not offered at all, not even behind the "⋯": a level face is never offered Vertical, `in_2065`)
    const mine = id === "mate:horizontal" ? level : 90 - level, other = 90 - mine;
    return mine <= deg ? 0 : other <= deg ? Infinity : FAR;
  }
  if (parts.length !== 2) return FAR;
  const mode = id.slice(5) as MateMode;
  const [a, b] = [featureOf(scene, parts[0]!, mode), featureOf(scene, parts[1]!, mode)];
  if (!a || !b) return FAR;
  const off = lineDeg(a.dir, b.dir), w = sub(a.point, b.point);
  // (nearly so is said of the way the faces stand, not of how far apart they are: bringing a pin to its hole from across the model is what a mate is for; the nearer pair is only offered first)
  const first = (d: number): number => Math.min(1e-7, d * 1e-12);
  if (mode === "flush") return off <= deg && dot(a.dir, b.dir) < 0 ? first(Math.abs(dot(w, b.dir))) : FAR; // (faces that would touch look at each other)
  if (mode === "parallel" || mode === "parallelAxes") return off <= deg ? 0 : 90 - off <= deg ? Infinity : FAR; // (nearly square to each other: Parallel is not offered, `in_2065`)
  if (mode === "perpendicular" || mode === "perpendicularAxes") return 90 - off <= deg ? 0 : off <= deg ? Infinity : FAR;
  if (mode === "coaxial") { if (off > deg) return FAR; const along = dot(w, b.dir) / Math.max(1e-12, dot(b.dir, b.dir)); return first(Math.hypot(w[0] - b.dir[0] * along, w[1] - b.dir[1] * along, w[2] - b.dir[2] * along)); }
  return FAR;
}

/** Faces and circular edges of bodies, and the world's planes: the mates that fit the selection and are not made yet, as the Constraints ring offers them (`in_1086`: a pin's wall and a hole's wall offered no coaxial mate, nor any other). A mate with an angle is not offered here: its number is asked for on its bubble. */
function matesFor(scene: Scene, selection: readonly Ref[], tol = 0, all = false): Suggestions | null {
  const mateable = selection.every((r) => { const p = scene.parts[r]; return !!p && ((p.kind === "plane" && (p.origin === "body" || p.origin === "world")) || (p.kind === "line" && p.origin === "body" && !!p.circle)); });
  if (!mateable) return null;
  // (a face held level or upright already is offered neither, as a line held horizontal is not offered vertical, `in_2046`)
  const one = selection.length === 1 ? featureOf(scene, selection[0]!, "flush") ?? featureOf(scene, selection[0]!, "coaxial") : null;
  // (only a mate of faces says so: a corner, an edge or a face's middle kept on the world's XY plane, a lock of an alignment, `dec_body_alignment` stage 4, leaves every face free to be made level or upright)
  const held = !!one && scene.relations.some((r) => r.kind === "mate" && !isPartMode(mateModeOf(r)) && r.parts.includes(one.body) && r.parts.includes(worldRef("XY")));
  const fits = actionsFor(scene, selection).filter((a) => a.id.startsWith("mate:") && a.enabled && !(held && (a.id === "mate:horizontal" || a.id === "mate:vertical")) && a.id !== "mate:angle" && a.id !== "mate:angleAxes" && !isPartMode(a.id.slice(5) as MateMode) /* (a mate of points, lines and planes is the lock of an alignment: offered by its bubble, `alignOffers`, not here) */ && !mateMade(scene, a.id.slice(5) as MateMode, a.parts) && !(a.parts.length === 2 && impliedMate(scene, a.id.slice(5) as MateMode, a.parts[0]!, a.parts[1]!).length));
  // (shown by the same rule as a sketch's constraints, `in_2048`: what is nearly so at once, the rest that fits behind the "⋯"; they were all shown, whatever way the faces stood, `in_2046`)
  const items = offerRows([], fits.map((a) => ({ item: { id: a.id, label: a.label, parts: [...selection] }, far: mateFar(scene, a.id, a.parts) })), tol, all);
  const at = items.length ? spotOf(scene, selection) : null;
  return at ? { at, items } : null;
}
/** Whether a mate of this kind already holds between the bodies of these parts (a second one would only replace it). `of`: the bodies the two are taken as parts of, where their names do not say (`mate.ts` `PartBodies`). */
function mateMade(scene: Scene, mode: MateMode, parts: readonly Ref[], of?: PartBodies): boolean {
  const [f, g] = parts.length === 2 ? [featureOf(scene, parts[0]!, mode, 0, of?.[0]), featureOf(scene, parts[1]!, mode, 1, of?.[1])] : [null, null];
  const [a, b] = f && g && !f.bodyId && g.bodyId ? [g, f] : [f, g]; // (a plane of the world is always the other, whichever was chosen first: as the row that makes the mate orders them, `actions.ts`)
  // (the one between these faces: a second touching pair of faces of the same two bodies is another mate, `dec_body_alignment` "lock all". With a plane of the world too, as its row makes it, `actions.ts`:
  // another face of the body on the same world plane is another mate there, so it is not said to be made here)
  const id = a && b ? existingMate(scene, mode, a.body, b.body, [a, b]) : null;
  return !!(a && b && id && mateStatus(scene).some((m) => m.mode === mode && m.state === "ok" && (m.id === id || mode === "tangent") && [m.mover?.body, m.other?.body].includes(a.body) && [m.mover?.body, m.other?.body].includes(b.body)));
}

/**
 * Corners that lie close to a selected circle, arc or line without being on it (`in_244`): "coincident with circle" / "on line" for them is offered too, though they are not in the selection (a circle drawn by eye
 * lands near the ends of lines, and the pair would otherwise have to be selected one by one). One suggestion puts every near corner on it; each moves to the curve, which stays.
 */
function nearItems(scene: Scene, selection: readonly Ref[], tol = 0, seen?: Seen): { id: string; label: string; corners: Ref[]; target: Ref; kind: "onCircle" | "onLine" | "tangent" | "concentric" }[] {
  if (selection.length !== 1) return [];
  const target = selection[0]!;
  const part = scene.parts[target];
  if (!part || part.origin !== "drawn" || !part.movable) return [];
  if (part.kind === "corner") return nearCurves(scene, part, tol, seen);
  // the ends of a selected line or arc that lie on another curve (the snap that put them there offered it, and the part remembers it, `in_2622`), and a circle or an arc whose centre is another's
  const ends = part.kind === "line" ? [part.a, part.b].flatMap((r) => { const c = scene.parts[r]; return c?.kind === "corner" && c.origin === "drawn" && c.movable ? nearCurves(scene, c, tol, seen) : []; }) : [];
  const joined = [...new Map(ends.map((e) => [e.id, { ...e, corners: ends.filter((x) => x.id === e.id).flatMap((x) => x.corners) }])).values()];
  const extra = [...joined, ...concentricNear(scene, part, tol)];
  const m = curveGap(scene, part);
  if (!m) return extra;
  const touching = [...(part.kind === "circle" ? touchingCircles(scene, part, tol, seen) : []), ...touchingLines(scene, part, tol)];
  const plane = part.plane ? scene.parts[part.plane] : undefined;
  const bodyCorners = plane?.kind === "plane" ? anchorCorners(scene, plane, optsFor(plane, seen)) : []; // (the corners of the body in this plane: the curve can be held to them, `in_310`)
  const closeEnough = (at: Vec3) => m.gap(at) <= Math.max(settings.sketch.nearFrac * m.size, tol); // (exactly on it counts: nothing ties it there yet)
  const tied = (ref: Ref) => scene.relations.some((r) => r.kind === m.kind && r.parts.includes(ref) && r.parts.includes(target));
  const near = [
    ...Object.values(scene.parts).filter((p) => p.kind === "corner" && p.origin === "drawn" && !p.derived && p.movable && p.plane === part.plane && !m.own.has(p.ref) && closeEnough(p.at) && !tied(p.ref)).map((p) => p.ref),
    ...bodyCorners.filter((c) => closeEnough(c.at) && !tied(c.ref)).map((c) => c.ref),
  ];
  if (!near.length) return [...touching, ...extra];
  const what = m.kind === "onCircle" ? "Coincident with circle" : "On line";
  return [...touching, ...extra, { id: `near:${m.kind}`, label: near.length === 1 ? `${what}: the corner close to it` : `${what}: the ${near.length} corners close to it`, corners: near, target, kind: m.kind }];
}

/** The centre and radius of a drawn circle, or of a drawn arc about a centre of its own. */
function roundOfDrawn(scene: Scene, p: Scene["parts"][string]): { center: Vec3; radius: number } | null {
  const get = lookup(scene);
  if (p.origin !== "drawn") return null; // (one an earlier step has used up cannot move, but the other can move to it: tangent is offered to it, so is this, `in_2660`)
  if (p.kind === "circle") return circleOf(get, p.ref);
  if (p.kind !== "line" || !p.center || p.derived) return null;
  const [c, a] = [pointOf(get, p.center), pointOf(get, p.a)];
  return c && a ? { center: c, radius: Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) } : null;
}
/** A selected circle or arc and another drawn circle or arc of its plane whose centres are one point, or nearly, and not held so yet: "concentric" is offered, as the snap offered it when the centre was put there (`in_2620`, `in_2622`). */
function concentricNear(scene: Scene, part: Scene["parts"][string], tol = 0): { id: string; label: string; corners: Ref[]; target: Ref; kind: "concentric" }[] {
  const a = roundOfDrawn(scene, part);
  if (!a || (part.kind !== "circle" && part.kind !== "line")) return [];
  const own = part.kind === "circle" ? part.center : part.kind === "line" ? part.center : undefined;
  const out: { id: string; label: string; corners: Ref[]; target: Ref; kind: "concentric"; g: number }[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.ref === part.ref || (p.kind !== "circle" && p.kind !== "line") || p.plane !== part.plane) continue;
    const b = roundOfDrawn(scene, p);
    if (!b || !(part.movable || p.movable)) continue; // (a constraint between two that cannot move would hold nothing)
    const d = Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1], a.center[2] - b.center[2]);
    const theirs = p.kind === "circle" ? p.center : p.center;
    if (d > Math.max(settings.sketch.nearFrac * Math.min(a.radius, b.radius), tol) || (own && own === theirs)) continue;
    if (scene.relations.some((r) => r.kind === "concentric" && r.parts.includes(part.ref) && r.parts.includes(p.ref))) continue;
    out.push({ id: `near:concentric:${p.ref}`, label: `Concentric: the ${p.kind === "circle" ? "circle" : "arc"} whose centre is close`, corners: [], target: p.ref, kind: "concentric", g: d });
  }
  return out.sort((x, y) => x.g - y.g).slice(0, 2).map(({ g: _g, ...rest }) => rest);
}

/** The circles that almost touch this one, outside it or inside it: "tangent" is offered for each (`in_292`). */
function touchingCircles(scene: Scene, circle: Extract<Scene["parts"][string], { kind: "circle" }>, tol = 0, seen?: Seen): { id: string; label: string; corners: Ref[]; target: Ref; kind: "tangent" | "concentric" }[] {
  const get = lookup(scene);
  const a = circleOf(get, circle.ref);
  if (!a) return [];
  const out: { id: string; label: string; corners: Ref[]; target: Ref; kind: "tangent" | "concentric"; g: number }[] = [];
  // the circular edges of the body in this circle's plane are circles too, read-only (`in_308`): tangent when they almost touch, concentric when the centres are almost one
  const plane = circle.plane ? scene.parts[circle.plane] : undefined;
  for (const an of plane?.kind === "plane" ? anchorRounds(scene, plane, optsFor(plane, seen)) : []) {
    const d = Math.hypot(a.center[0] - an.center[0], a.center[1] - an.center[1], a.center[2] - an.center[2]);
    const g = Math.min(Math.abs(d - (a.radius + an.radius)), Math.abs(d - Math.abs(a.radius - an.radius)));
    if (g <= Math.max(settings.sketch.nearFrac * Math.min(a.radius, an.radius), tol) && !scene.relations.some((r) => r.kind === "tangent" && r.parts.includes(circle.ref) && r.parts.includes(an.ref))) out.push({ id: `near:tangent:${an.ref}`, label: "Tangent: the edge of the body that nearly touches it", corners: [], target: an.ref, kind: "tangent", g });
    if (d > 1e-6 && d <= Math.max(settings.sketch.nearFrac * Math.min(a.radius, an.radius), tol) && !scene.relations.some((r) => r.kind === "concentric" && r.parts.includes(circle.ref) && r.parts.includes(an.ref))) out.push({ id: `near:concentric:${an.ref}`, label: "Concentric: the edge of the body whose centre is close", corners: [], target: an.ref, kind: "concentric", g: d });
  }
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "circle" || p.ref === circle.ref || p.origin !== "drawn" || !p.movable || p.plane !== circle.plane) continue;
    const b = circleOf(get, p.ref);
    if (!b) continue;
    const d = Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1], a.center[2] - b.center[2]);
    const g = Math.min(Math.abs(d - (a.radius + b.radius)), Math.abs(d - Math.abs(a.radius - b.radius)));
    if (!(g <= Math.max(settings.sketch.nearFrac * Math.min(a.radius, b.radius), tol))) continue;
    if (scene.relations.some((r) => r.kind === "tangent" && r.parts.includes(circle.ref) && r.parts.includes(p.ref))) continue;
    out.push({ id: `near:tangent:${p.ref}`, label: "Tangent: the circle that nearly touches it", corners: [], target: p.ref, kind: "tangent", g });
  }
  return out.sort((x, y) => x.g - y.g).slice(0, 2).map(({ g: _g, ...rest }) => rest);
}

/** How far a point is from a drawn circle, arc or straight line, the size that is judged against, and what its own points are (a corner of its own is never offered to it). */
/**
 * A straight line you drew and a circle or an arc you drew that nearly touch (`in_1924`: a line drawn to the tangent snap, then selected, was offered level and upright only): the line asks for the rounds it
 * nearly touches, a circle or an arc for the straight lines. The touching place has to be on the line's own length. The two nearest.
 */
function touchingLines(scene: Scene, part: Scene["parts"][string], tol = 0): { id: string; label: string; corners: Ref[]; target: Ref; kind: "tangent" }[] {
  if ((part.kind !== "line" && part.kind !== "circle") || part.origin !== "drawn") return [];
  const get = lookup(scene);
  const roundOf = (p: Scene["parts"][string]): { center: Vec3; radius: number } | null => {
    if (p.kind === "circle") return circleOf(get, p.ref);
    if (p.kind !== "line" || !p.center) return null;
    const [c, a] = [pointOf(get, p.center), pointOf(get, p.a)];
    return c && a ? { center: c, radius: Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) } : null;
  };
  const gapOf = (line: Ref, R: { center: Vec3; radius: number }): number => {
    const sg = segmentOf(get, line);
    if (!sg) return Infinity;
    const d: Vec3 = [sg[1][0] - sg[0][0], sg[1][1] - sg[0][1], sg[1][2] - sg[0][2]];
    const len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    if (len2 < 1e-18) return Infinity;
    const t = ((R.center[0] - sg[0][0]) * d[0] + (R.center[1] - sg[0][1]) * d[1] + (R.center[2] - sg[0][2]) * d[2]) / len2;
    if (t < -0.05 || t > 1.05) return Infinity; // (the line would touch it past its own end; a line drawn to the touching place ends there, so a little past counts)
    return Math.abs(Math.hypot(sg[0][0] + d[0] * t - R.center[0], sg[0][1] + d[1] * t - R.center[1], sg[0][2] + d[2] * t - R.center[2]) - R.radius);
  };
  const mine = roundOf(part);
  const out: { id: string; label: string; corners: Ref[]; target: Ref; kind: "tangent"; g: number }[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.ref === part.ref || p.origin !== "drawn" || p.plane !== part.plane || (p.kind !== "line" && p.kind !== "circle") || (p.kind === "line" && p.derived)) continue;
    const other = roundOf(p);
    if (!!mine === !!other) continue; // (one straight line and one round: two rounds are `touchingCircles`, two lines never touch this way)
    const [line, R] = mine ? [p.ref, mine] : [part.ref, other!];
    const g = gapOf(line, R);
    if (!(g <= Math.max(settings.sketch.nearFrac * R.radius, tol))) continue;
    if (scene.relations.some((r) => r.kind === "tangent" && r.parts.includes(part.ref) && r.parts.includes(p.ref))) continue;
    out.push({ id: `near:tangent:${p.ref}`, label: mine ? "Tangent: the line that nearly touches it" : p.kind === "circle" ? "Tangent: the circle it nearly touches" : "Tangent: the arc it nearly touches", corners: [], target: p.ref, kind: "tangent", g });
  }
  return out.sort((x, y) => x.g - y.g).slice(0, 2).map(({ g: _g, ...rest }) => rest);
}
function curveGap(scene: Scene, part: Scene["parts"][string]): { gap: (q: Vec3) => number; size: number; kind: "onCircle" | "onLine"; own: Set<Ref> } | null {
  if (part.kind !== "line" && part.kind !== "circle") return null;
  const get = lookup(scene);
  const own = new Set<Ref>(part.kind === "line" ? [part.a, part.b, ...(part.center ? [part.center] : [])] : [part.center]);
  const arc = part.kind === "line" && part.center ? pointOf(get, part.center) : null;
  if (part.kind === "circle" || arc) {
    const c = part.kind === "circle" ? circleOf(get, part.ref) : null;
    const [centre, radius] = c ? [c.center, c.radius] : [arc!, Math.hypot(...(pointOf(get, (part as { a: Ref }).a)!.map((v, i) => v - arc![i]!) as [number, number, number]))];
    return { gap: (q) => Math.abs(Math.hypot(q[0] - centre[0], q[1] - centre[1], q[2] - centre[2]) - radius), size: radius, kind: "onCircle", own };
  }
  const sg = segmentOf(get, part.ref);
  if (!sg) return null;
  const d = [sg[1][0] - sg[0][0], sg[1][1] - sg[0][1], sg[1][2] - sg[0][2]];
  const len = Math.hypot(d[0]!, d[1]!, d[2]!);
  if (len < 1e-9) return null;
  return {
    size: len, kind: "onLine", own,
    gap: (q) => {
      const t = ((q[0] - sg[0][0]) * d[0]! + (q[1] - sg[0][1]) * d[1]! + (q[2] - sg[0][2]) * d[2]!) / (len * len);
      if (t < 0 || t > 1) return Infinity; // (beside the line, not on its length)
      return Math.hypot(sg[0][0] + d[0]! * t - q[0], sg[0][1] + d[1]! * t - q[1], sg[0][2] + d[2]! * t - q[2]);
    },
  };
}

/** How far a point is from the stretch between two points (not beside it), and how long it is. */
function segmentGap(a: Vec3, b: Vec3): { gap: (q: Vec3) => number; size: number } | null {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(d[0]!, d[1]!, d[2]!);
  if (len < 1e-9) return null;
  return { size: len, gap: (q) => { const t = ((q[0] - a[0]) * d[0]! + (q[1] - a[1]) * d[1]! + (q[2] - a[2]) * d[2]!) / (len * len); return t < 0 || t > 1 ? Infinity : Math.hypot(a[0] + d[0]! * t - q[0], a[1] + d[1]! * t - q[1], a[2] + d[2]! * t - q[2]); } };
}

/** A selected point (the centre of a circle, a corner) that lies close to the edge of a circle or arc, or a line, that it is not on: "on circle" / "on line" is offered for it (`in_290`). */
function nearCurves(scene: Scene, corner: Extract<Scene["parts"][string], { kind: "corner" }>, tol = 0, seen?: Seen): { id: string; label: string; corners: Ref[]; target: Ref; kind: "onCircle" | "onLine" }[] {
  const out: { id: string; label: string; corners: Ref[]; target: Ref; kind: "onCircle" | "onLine"; g: number }[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.origin !== "drawn" || !p.movable || p.plane !== corner.plane || (p.kind !== "line" && p.kind !== "circle") || (p.kind === "line" && p.derived)) continue;
    const m = curveGap(scene, p);
    if (!m || m.own.has(corner.ref)) continue;
    const g = m.gap(corner.at);
    if (!(g <= Math.max(settings.sketch.nearFrac * m.size, tol))) continue;
    if (scene.relations.some((r) => r.kind === m.kind && r.parts.includes(corner.ref) && r.parts.includes(p.ref))) continue;
    out.push({ id: `near:${m.kind}:${p.ref}`, label: m.kind === "onCircle" ? "On the circle close to it" : "On the line close to it", corners: [corner.ref], target: p.ref, kind: m.kind, g });
  }
  // the straight edges and the circular edges of the body in this plane are curves too, read-only (`in_310`)
  const plane = corner.plane ? scene.parts[corner.plane] : undefined;
  if (plane?.kind === "plane") {
    const consider = (ref: Ref, g: number, size: number, kind: "onCircle" | "onLine") => {
      if (!(g <= Math.max(settings.sketch.nearFrac * size, tol))) return;
      if (scene.relations.some((r) => r.kind === kind && r.parts.includes(corner.ref) && r.parts.includes(ref))) return;
      out.push({ id: `near:${kind}:${ref}`, label: "On the edge of the body close to it", corners: [corner.ref], target: ref, kind, g });
    };
    for (const l of anchorLines(scene, plane, optsFor(plane, seen))) { const g = segmentGap(l.a, l.b); if (g) consider(l.ref, g.gap(corner.at), g.size, "onLine"); } // (the edge as it falls on the plane, `in_311`)
    for (const r of anchorRounds(scene, plane, optsFor(plane, seen))) consider(r.ref, Math.abs(Math.hypot(corner.at[0] - r.center[0], corner.at[1] - r.center[1], corner.at[2] - r.center[2]) - r.radius), r.radius, "onCircle");
  }
  return out.sort((x, y) => x.g - y.g).slice(0, 2).map(({ g: _g, ...rest }) => rest);
}

/**
 * What a part that was just drawn or moved could be tied to because it is close to it (`in_1917`, as the rebuild offers for a short time after a part is made or moved, selected or not): the nearness offers
 * this part would get if it alone were selected, and nothing else (a line anywhere at all is not offered "horizontal" unasked). The id carries the part, so the offer can be made with nothing selected.
 */
export function recentOffers(scene: Scene, refs: readonly Ref[], tol = 0, seen?: Seen, snaps: readonly { kind: string; parts: Ref[] }[] = []): Suggestions["items"] {
  const out: Suggestions["items"] = [];
  const had = new Set<string>();
  // first, exactly what the snaps did (`in_1926`): the record of the click or the drag, not what is found close by afterwards
  for (const sn of snaps) {
    const a = snapAction(scene, sn);
    const key = `${sn.kind}|${[...sn.parts].sort().join("|")}`;
    if (!a || had.has(key)) continue;
    had.add(key);
    out.push({ id: `recent:snap|${sn.kind}|${sn.parts.join("|")}`, label: sn.kind === "coincident" ? (sn.parts.includes(worldRef("O")) ? "Fix to origin" : "Join corners") : a.label, kind: sn.kind, parts: [...sn.parts] }); // (a figure started on the origin: its one offer, `in_2691` question 2 b)
  }
  for (const ref of refs) {
    for (const n of nearItems(scene, [ref], tol, seen)) {
      const parts = n.kind === "onCircle" || n.kind === "onLine" ? [...n.corners, n.target] : [ref, n.target];
      const key = `${n.kind}|${[...parts].sort().join("|")}`; // (a corner near a line and that line near the corner are one offer)
      if (had.has(key)) continue;
      had.add(key);
      out.push({ id: `recent:${ref}|${n.id}`, label: n.label, kind: n.kind, parts });
    }
  }
  // a corner that was put at the middle of a line (the snap takes it there exactly, `hold.ts`) is offered "at the middle", first: it is the stronger of the two things that are true there (`in_1921`)
  const mids = refs.flatMap((ref) => middleOf(scene, ref).map((line): Suggestions["items"][number] => ({ id: `recent:${ref}|mid:${line}`, label: "At the middle", kind: "midpoint", parts: [ref, line] })));
  return [...mids, ...out].slice(0, 6);
}
/**
 * The level and upright guides as snaps (`in_1927`): a corner that was put exactly level or upright with another corner you drew (the dashed guide was showing: nothing but the snap puts it there to the last
 * digit) is paired with "same height" or "same position across" between the two. `corners`: the ones the click made or the drag moved; `others`: which corners count (not the ones of the same figure: a level
 * line's two ends are level, and that is Horizontal). The nearest one each way for each corner.
 */
export function guideSnaps(scene: Scene, corners: readonly Ref[], others: (ref: Ref) => boolean): { kind: string; parts: Ref[] }[] {
  const out: { kind: string; parts: Ref[] }[] = [];
  for (const ref of corners) {
    const c = scene.parts[ref];
    const pl = c?.kind === "corner" && c.plane ? scene.parts[c.plane] : undefined;
    if (c?.kind !== "corner" || c.origin !== "drawn" || c.derived || !c.movable || pl?.kind !== "plane") continue;
    const [cx, cy] = localOf(pl, c.at);
    const ownEnds = new Set<Ref>(Object.values(scene.parts).flatMap((p) => (p.kind === "line" && (p.a === ref || p.b === ref) ? [p.a, p.b] : []))); // (the other end of a line of its own: that is the line being level, Horizontal)
    const best: Record<string, { ref: Ref; d: number } | undefined> = {};
    for (const q of Object.values(scene.parts)) {
      if (q.kind !== "corner" || q.ref === ref || q.origin !== "drawn" || q.derived || q.plane !== c.plane || corners.includes(q.ref) || ownEnds.has(q.ref) || !others(q.ref)) continue;
      const [qx, qy] = localOf(pl, q.at);
      const [level, upright] = [Math.abs(qy - cy) < 1e-6, Math.abs(qx - cx) < 1e-6];
      if (level === upright) continue; // (neither, or the same place)
      const kind = level ? GUIDE_SNAPS.level : GUIDE_SNAPS.upright;
      const d = Math.abs(qx - cx) + Math.abs(qy - cy);
      if (!best[kind] || d < best[kind]!.d) best[kind] = { ref: q.ref, d };
    }
    for (const [kind, b] of Object.entries(best)) if (b) out.push({ kind, parts: [ref, b.ref] });
  }
  return out;
}
/** The action that makes the constraint a snap is paired with, if it can still be made and is not made yet. */
function snapAction(scene: Scene, sn: { kind: string; parts: readonly Ref[] }) {
  if (sn.kind.startsWith("mate:")) { // a snap between bodies (`in_2018`): its mate, made at what the faces are; level faces are a parallel mate nothing apart
    if (!sn.parts.every((r) => r in scene.parts)) return null;
    const level = sn.kind === "mate:level";
    const mode: MateMode = level ? "parallel" : (sn.kind.slice(5) as MateMode);
    const a = actionsFor(scene, sn.parts).find((x) => x.id === `mate:${mode}` && x.group === "relation" && x.enabled);
    if (!a || mateMade(scene, mode, sn.parts)) return null;
    return level ? { ...a, label: "Level with it", run: () => a.run(0) } : mode === "flush" ? { ...a, label: "Touching" } : a;
  }
  if (!sn.parts.every((r) => r in scene.parts) || scene.relations.some((r) => r.kind === sn.kind && r.parts.length === sn.parts.length && sn.parts.every((x) => r.parts.includes(x)))) return null;
  return actionsFor(scene, sn.parts).find((x) => x.id === sn.kind && x.group === "relation" && x.enabled) ?? null;
}
/** The command that makes the constraint a snap is paired with, as a click on its bubble does; null when it is made already or cannot be made. For a kind the person has set to be made by itself (`dec_auto_constraint_toggles`). */
export const snapCommand = (scene: Scene, sn: { kind: string; parts: readonly Ref[] }): Command | null => snapAction(scene, sn)?.run() ?? null;
/** The straight lines you drew that a drawn corner is exactly at the middle of, and is not yet held there (nor is one of their ends). */
function middleOf(scene: Scene, ref: Ref): Ref[] {
  const c = scene.parts[ref];
  if (!c || c.kind !== "corner" || c.origin !== "drawn" || c.derived || !c.movable) return [];
  const get = lookup(scene);
  return Object.values(scene.parts).filter((l) => {
    if (l.kind !== "line" || l.origin !== "drawn" || l.center || l.derived || l.plane !== c.plane || l.a === ref || l.b === ref) return false;
    const q = segmentOf(get, l.ref);
    if (!q) return false;
    const len = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]);
    const off = Math.hypot((q[0][0] + q[1][0]) / 2 - c.at[0], (q[0][1] + q[1][1]) / 2 - c.at[1], (q[0][2] + q[1][2]) / 2 - c.at[2]);
    return len > 1e-9 && off <= 1e-6 * Math.max(1, len) && !scene.relations.some((r) => r.kind === "midpoint" && r.parts.includes(ref) && r.parts.includes(l.ref));
  }).map((l) => l.ref);
}
/**
 * What making an offer would move (`in_1918`, the rebuild's movement arrows): each drawn corner that would go somewhere else, from where it is to where it would be. The command is tried on the scene and the
 * sketch solved, nothing is kept; worked out once for a scene and an offer. Empty when nothing would move, or the constraint cannot be made.
 */
const movesMemo = new WeakMap<Scene, Map<string, [Vec3, Vec3][]>>();
export function offerMoves(scene: Scene, selection: readonly Ref[], id: string, tol = 0, seen?: Seen): [Vec3, Vec3][] {
  const memo = movesMemo.get(scene) ?? new Map<string, [Vec3, Vec3][]>();
  movesMemo.set(scene, memo);
  const key = `${id}|${selection.join(",")}`;
  const had = memo.get(key);
  if (had) return had;
  const cmd = id.startsWith("recent:") ? recentCommand(scene, id, tol, seen) : id.startsWith("near:") ? nearCommand(scene, selection, id, tol, seen) : actionsFor(scene, selection).find((a) => a.id === id && a.group === "relation" && a.enabled)?.run() ?? null;
  const out: [Vec3, Vec3][] = [];
  const tried = cmd ? applyCommand(scene, cmd) : null;
  if (tried?.ok) {
    const after = solveScene(tried.value).scene.parts;
    for (const p of Object.values(scene.parts)) {
      const q = after[p.ref];
      if (p.kind === "corner" && p.origin === "drawn" && q?.kind === "corner" && Math.hypot(q.at[0] - p.at[0], q.at[1] - p.at[1], q.at[2] - p.at[2]) > MOVES_MIN_MM) out.push([p.at, q.at]);
    }
  }
  memo.set(key, out);
  return out;
}
const MOVES_MIN_MM = 1e-4; // (a corner that goes less far than this does not move)

/**
 * The alignments on offer for two selected parts of two bodies, or a part of a body and one of the world (`dec_body_alignment` section 4, "by a selection", `in_2662`): the rows of the one table that fit the pair
 * and are not so already, in the table's own order (`rowsFor`), each a bubble of its own with its name; `settings.align.offerMax` at once, the rest behind the "⋯" (`OFFER_ALL`; `all`: it was pressed). The first
 * part is of the body that moves (`in_229`); the bubbles stand by the part moved to (`at`). A click moves the body and makes nothing (`dec_hints_place_only`). Beside `suggestionsFor`, not in it: the mates of the
 * same faces are still offered there as they were, and nothing with a drawn part comes here (it is no point, line or plane of a body: the sketch's constraints are its own).
 */
export function alignOffers(scene: Scene, selection: readonly Ref[], all = false): Suggestions | null {
  if (selection.length < 2 || selection.length > 4) return null; // (two parts; a rim picked as its two halves is one)
  const memo = alignMemo.get(scene) ?? new Map<string, Suggestions | null>();
  alignMemo.set(scene, memo);
  const key = `${all ? 1 : 0}|${selection.join(",")}`;
  if (!memo.has(key)) { if (memo.size > 8) memo.clear(); memo.set(key, alignOffersOf(scene, selection, all)); } // (asked for every frame: the same scene and selection have the same answer)
  return memo.get(key) ?? null;
}
const alignMemo = new WeakMap<Scene, Map<string, Suggestions | null>>();
function alignOffersOf(scene: Scene, selection: readonly Ref[], all: boolean): Suggestions | null {
  const pair = alignPair(scene, selection);
  const [a, b] = pair ? [alignPartOf(scene, pair[0]), alignPartOf(scene, pair[1])] : [null, null];
  if (!pair || !a || !b || !a.body || a.body === b.body) return null;
  const rows = rowsFor(a, b).filter((r) => r.off(a, b, null) > TRUE_MM);
  if (!rows.length) return null;
  const item = (r: AlignRow): Suggestions["items"][number] => ({ id: `align:${r.id}`, kind: alignKind(r, a, b), label: rowName(r, a, b).label, parts: [...pair] });
  const [first, rest] = [rows.slice(0, settings.align.offerMax), rows.slice(settings.align.offerMax)];
  return { at: b.at, items: rest.length < 2 ? rows.map(item) : all ? [...rows.map(item), { id: OFFER_ALL, label: "Fewer: only the first" }] : [...first.map(item), { id: OFFER_ALL, label: `${rest.length} more that fit` }] };
}
/**
 * The rows of the Align tool for whole bodies, no part chosen (`dec_body_alignment` section 4, "by the tool": "the rows with no pair of parts ... are here", `in_2662`), as bubbles by the LAST body selected, which
 * the others are moved to (the first selected moves, `in_229`; with more than two, all but the last). At once: the low side, the middle and the high side level along the two axes of the world the bodies are NOT
 * most apart on (levelling along the axis they are apart on puts one into the other), "Middle to middle", "Down to the ground" (for one body too) and "Equal gaps" (three or more); the levels along the axis
 * they are most apart on are behind the "⋯" (`all`: it was pressed). A row that would move
 * nothing is so already and is not offered. Null when the selection is not whole bodies only, or nothing is left to offer.
 */
export function bodyAlignOffers(scene: Scene, selection: readonly Ref[], all = false): Suggestions | null {
  if (!selection.length || !selection.every((r) => scene.parts[r]?.kind === "body")) return null;
  const memo = alignMemo.get(scene) ?? new Map<string, Suggestions | null>();
  alignMemo.set(scene, memo);
  const key = `b${all ? 1 : 0}|${selection.join(",")}`;
  if (!memo.has(key)) { if (memo.size > 8) memo.clear(); memo.set(key, bodyAlignOffersOf(scene, selection, all)); }
  return memo.get(key) ?? null;
}
function bodyAlignOffersOf(scene: Scene, bodies: readonly Ref[], all: boolean): Suggestions | null {
  const boxes = bodies.map((r) => bodyBox(scene, r));
  const last = boxes[boxes.length - 1];
  if (!last || boxes.some((box) => !box)) return null;
  const spread = ([0, 1, 2] as const).map((k) => Math.max(...boxes.map((box) => box!.mid[k])) - Math.min(...boxes.map((box) => box!.mid[k])));
  const axis = "XYZ"[spread[0]! >= spread[1]! && spread[0]! >= spread[2]! ? 0 : spread[1]! >= spread[2]! ? 1 : 2]!;
  const behind = (id: string): boolean => /^(low|mid|high)[XYZ]$/.test(id) && id.endsWith(axis); // (level along the axis the bodies are apart on moves one along it into the other: there, but not at once; bodies in a row along X are lined up along Y and Z)
  const rows = bodyRows(bodies.length).filter((r) => !!alignBodiesShifts(scene, r.id, bodies)?.some((v) => length(v) > TRUE_MM));
  if (!rows.length) return null;
  const item = (r: (typeof rows)[number]): Suggestions["items"][number] => ({ id: `align:${r.id}`, kind: `align:${r.id}`, label: rowName(r).label, parts: [...bodies] });
  const [first, rest] = [rows.filter((r) => !behind(r.id)), rows.filter((r) => behind(r.id))];
  return { at: [last.mid[0], last.mid[1], last.high[2]] /* (on top of the body the others are moved to, not inside it) */, items: rest.length < 2 ? rows.map(item) : all ? [...rows.map(item), { id: OFFER_ALL, label: "Fewer: only the first" }] : [...first.map(item), { id: OFFER_ALL, label: `${rest.length} more that fit` }] };
}
/** The icon of a row for this pair (`ui/icons.ts`): its own, but between two axes "In one line" is "Same axis" and has that picture (one name and one icon for a relation, rule 4 of the decision). */
const alignKind = (r: AlignRow, a: AlignPart, b: AlignPart): string => (!!r.axisLabel && rowName(r, a, b).label === r.axisLabel ? "align:sameAxis" : `align:${r.id}`);
const TRUE_MM = 1e-3; // (a row nearer to true than this is so already and is not offered: mm, or degrees for a row that only turns)
/**
 * The mate that keeps an alignment that was applied, as a drag's snap is kept (`snapAction`); null when it has none, or it is made. A mate of faces (touching, level, same axis) only between two faces of bodies;
 * a mate of points, lines and planes (`dec_body_alignment` stage 4: corners together, a corner on an edge or a face, edges in one line, an edge lying in a face, faces centred) between the parts it is for,
 * which it finds again after an edit as a face is found (`mates.ts` `findFeature`), the other of which may be of the world.
 */
function lockAction(scene: Scene, e: Aligned) {
  const kind = lockKind(e.row, e.a, e.b);
  const ofParts = !!kind && kind !== "mate:level" && isPartMode(kind.slice(5) as MateMode);
  if (kind && ofParts) { // (made between the parts as the alignment has them, each with its body: two corners that were brought together are ONE part by now, whose name says only one of the two bodies)
    const [mode, of]: [MateMode, PartBodies] = [kind.slice(5) as MateMode, [e.a.body ?? undefined, e.b.body ?? undefined]];
    const a = partMateAction(scene, mode, [e.a.ref, e.b.ref], of);
    return a?.enabled && !mateMade(scene, mode, a.parts, of) ? a : null;
  }
  // (the other may be a plane of the world: a face set touching the ground, or level with a plane of the world, is kept by the flush or the parallel mate with that plane, which exists, `mates.ts` `isWorldPlane`, `in_977`)
  // (a rim, the circular edge of a hole or a post, stands for the round wall it is the end of: "Same axis" against a hole's rim moved the body and then offered no padlock and no word why, while against the hole's
  // wall it did, `in_2689`, `multi-align-on-rim-edge-has-no-padlock`. The mate is made with that wall; a rim with no round wall of its own, a chamfer's or a cone's, still has none.)
  const [ra, rb] = [wallOfRim(scene, e.a.ref) ?? e.a.ref, wallOfRim(scene, e.b.ref) ?? e.b.ref];
  const faces = [ra, rb].every((r, i) => { const p = scene.parts[r]; return p?.kind === "plane" && (p.origin === "body" || (i === 1 && isWorldPlane(scene, r))); });
  return kind && faces ? snapAction(scene, { kind, parts: [ra, rb] }) : null;
}
/** The round wall of the same body that a circular edge is the end of: its axis through the rim's centre, along the rim's normal, and its radius the rim's. Null for any other part, or when there is no such wall. */
function wallOfRim(scene: Scene, ref: Ref): Ref | null {
  const p = scene.parts[ref];
  if (p?.kind !== "line" || p.origin !== "body" || !p.circle) return null;
  const rim = roundOf(lookup(scene), ref);
  const body = bodyOfPart(scene, ref);
  if (!rim?.normal || !body) return null;
  const n = normalize(rim.normal);
  for (const q of Object.values(scene.parts)) {
    if (q.kind !== "plane" || q.origin !== "body" || !(q.curved || (q.round && q.radius)) || bodyOfPart(scene, q.ref) !== body) continue;
    const w = alignPartOf(scene, q.ref);
    const r = q.curved?.radius ?? q.radius;
    if (!w || w.kind !== "line" || r === undefined || Math.abs(r - rim.radius) > 1e-6 || Math.abs(Math.abs(dot(w.dir, n)) - 1) > 1e-6) continue;
    const off = sub(rim.center, w.at);
    if (length(sub(off, scale(w.dir, dot(off, w.dir)))) < 1e-6) return q.ref;
  }
  return null;
}
/**
 * The name of an alignment's padlock, its own: the row, the two bodies and where the two parts stand (to a thousandth). Not its place in the list: the list shrinks outside any input (an entry that no longer
 * stands is dropped when the kernel answers, `controller.ts` `afterTakenBack`), and a click already aimed at the second padlock must not keep the third alignment, nor a bubble that was moved stand by another.
 * Two entries cannot share it (the same row between the same two parts is one entry, `align.ts` `settleAligned`).
 */
export const lockId = (e: Aligned): string => `align:lock:${e.row}|${e.mover}|${e.target}|${[...e.a.at, ...e.b.at].map((x) => (Math.round(x * 1e3) / 1e3 || 0).toString()).join(",")}`;
const lockMemo = new WeakMap<Scene, { held: readonly Aligned[]; items: Suggestions["items"] }>();
/**
 * The second stage of an alignment's bubble (`dec_body_alignment` section 4: "the same bubble then shows a padlock, and a click on that keeps the relation as a constraint"): for each alignment that was applied
 * and can be kept, an offer (`lockId`) with the row's name and icon, by the same part. One whose mate is made has none, and has it again when the mate is undone or deleted (the entry stays while its body is
 * selected). Asked for every frame while something is held: kept for the scene and the list, which are other objects whenever something changed (as the first stage's are, `alignMemo`).
 */
export function lockOffers(scene: Scene, held: readonly Aligned[]): Suggestions["items"] {
  const had = lockMemo.get(scene);
  if (had && had.held === held) return had.items;
  const each = held.flatMap((e): Suggestions["items"] => {
    const row = ALIGN_ROWS.find((r) => r.id === e.row);
    return row && lockAction(scene, e) ? [{ id: lockId(e), kind: alignKind(row, e.a, e.b), label: rowName(row, e.a, e.b).label, parts: [e.a.ref, e.b.ref] }] : [];
  });
  // several are held and can be kept: one more bubble that keeps them all (rule 2 of the decision: "one lock all bubble when several are held, beside each one's padlock"), by the one applied last
  const items = each.length < 2 ? each : [...each, { id: LOCK_ALL, kind: LOCK_ALL, label: "Lock all", parts: each[each.length - 1]!.parts! }];
  lockMemo.set(scene, { held, items });
  return items;
}
/** The offer that keeps every alignment that is held and can be kept, at once. */
export const LOCK_ALL = "align:lockAll";
/**
 * The command of the "Lock all" offer: the mate of each alignment that is held and can be kept, each made in the model the one before it left (so each has its own name, and two of one kind between the same
 * two bodies are told apart by their faces, `mates.ts` `existingMate`), all as one change (one undo). Null when none can be made.
 */
export function lockAllCommand(scene: Scene, held: readonly Aligned[]): Command | null {
  let sc = scene;
  const made: Command[] = [];
  for (const e of held) {
    const c = lockAction(sc, e)?.run();
    if (!c || c.type === "held" || c.type === "refuse") continue; // (one that cannot be made is left as it is, with its own padlock, where its reason is said)
    const next = applyCommand(sc, c);
    if (!next.ok) continue;
    sc = next.value;
    made.push(...(c.type === "batch" ? c.commands : [c]));
  }
  return made.length ? { type: "batch", commands: made } : null;
}
/**
 * The mate that keeps an alignment of two flat faces whose lock was made (its padlock clicked: the flush or the parallel mate between those two faces, found as `mateMade` finds it), or null when it is not locked.
 * A number typed for the alignment's gap is then the mate's own number (`dec_body_alignment` section 4 rule 6, "at either stage"; `control/modal.ts` `typedGap`).
 */
export function lockMate(scene: Scene, e: Aligned): string | null {
  const kind = lockKind(e.row, e.a, e.b);
  const mode = kind && kind !== "mate:level" ? (kind.slice(5) as MateMode) : null;
  if (!mode || isPartMode(mode)) return null;
  const [f, g] = [featureOf(scene, e.a.ref, mode, 0), featureOf(scene, e.b.ref, mode, 1)];
  const [a, b] = f && g && !f.bodyId && g.bodyId ? [g, f] : [f, g];
  const id = a && b ? existingMate(scene, mode, a.body, b.body, [a, b]) : null;
  return id && mateStatus(scene).some((m) => m.id === id && m.mode === mode && m.state === "ok" && !!m.mover && !!m.other) ? id : null;
}
/** The command of one of `lockOffers`: the mate, made where the faces stand (it moves nothing: they were aligned), or null if it no longer applies. */
export const lockCommand = (scene: Scene, e: Aligned): Command | null => lockAction(scene, e)?.run() ?? null;

/** The command of one of `recentOffers`, or null if it no longer applies. */
export function recentCommand(scene: Scene, id: string, tol = 0, seen?: Seen): Command | null {
  const cut = id.indexOf("|");
  if (id.startsWith("recent:snap|")) { const [, kind, ...parts] = id.split("|"); return snapAction(scene, { kind: kind!, parts: parts as Ref[] })?.run() ?? null; }
  if (id.startsWith("recent:") && cut > 0 && id.slice(cut + 1).startsWith("mid:")) {
    const corner = id.slice(7, cut) as Ref, line = id.slice(cut + 5) as Ref;
    return middleOf(scene, corner).includes(line) ? { type: "addRelation", relation: { id: nextId(scene, "r"), kind: "midpoint", parts: [corner, line] } } : null;
  }
  return id.startsWith("recent:") && cut > 0 ? nearCommand(scene, [id.slice(7, cut) as Ref], id.slice(cut + 1), tol, seen) : null;
}

/** The command for a "near" suggestion: each corner close to the selected circle, arc or line is put on it (the corner moves, the curve stays), as one step. */
export function nearCommand(scene: Scene, selection: readonly Ref[], id: string, tol = 0, seen?: Seen): Command | null {
  const item = nearItems(scene, selection, tol, seen).find((n) => n.id === id);
  if (!item) return null;
  if (item.kind === "tangent" || item.kind === "concentric") return { type: "addRelation", relation: { id: nextId(scene, "r"), kind: item.kind, parts: [selection[0]!, item.target] } }; // (the solver puts the circles touching, or their centres together)
  const first = Number(/_(\d+)$/.exec(nextId(scene, "r"))?.[1] ?? 0);
  const commands: Command[] = [];
  for (const [i, corner] of item.corners.entries()) {
    const a = actionsFor(scene, [corner, item.target]).find((x) => x.id === item.kind && x.enabled);
    const cmd = a?.run();
    if (cmd && cmd.type === "addRelation") commands.push({ type: "addRelation", relation: { ...cmd.relation, id: formatId("r", first + i) } });
  }
  return commands.length ? { type: "batch", commands } : null;
}
