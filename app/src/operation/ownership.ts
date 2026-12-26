// Who uses whom (`dec_constraint_ownership`): derived from the scene, never stored. Answers without a screen:
// what relations touch this part (so they can be shown when it is clicked), what a deletion would take with it, and which relations or steps point at something gone.
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "./scene.ts";
import { hasPart, figureRefs, figuresOf, usesFigures, splitRefs } from "./scene.ts";
import { anchorsOf } from "./part.ts";
import { dependentParts } from "./commands.ts";

export interface Use { ref: Ref; exists: boolean }
export interface OwnedItem { id: string; type: "relation" | "step"; kind: string; uses: Use[]; broken: boolean }
export interface OwnershipMap {
  items: Map<string, OwnedItem>;
  /** item ids that name this part directly */
  byPart: Map<Ref, string[]>;
}

export function buildMap(s: Scene): OwnershipMap {
  const items = new Map<string, OwnedItem>();
  const byPart = new Map<Ref, string[]>();
  const add = (id: string, type: OwnedItem["type"], kind: string, parts: Ref[]) => {
    const uses = parts.map((ref) => ({ ref, exists: hasPart(s, ref) }));
    items.set(id, { id, type, kind, uses, broken: uses.some((u) => !u.exists) });
    for (const u of uses) byPart.set(u.ref, [...(byPart.get(u.ref) ?? []), id]);
  };
  for (const r of s.relations) add(r.id, "relation", r.kind, r.parts);
  for (const st of s.steps) add(st.id, "step", st.type, st.parts);
  return { items, byPart };
}

/** Items that touch a part: those naming it directly, and those naming the corners a line or circle is made of. */
export function touching(s: Scene, map: OwnershipMap, ref: Ref): { id: string; type: "relation" | "step"; kind: string; others: Ref[] }[] {
  const part = s.parts[ref];
  const mine = new Set<Ref>([ref, ...(part ? anchorsOf(part) : [])]);
  const ids = new Set<string>();
  for (const m of mine) for (const id of map.byPart.get(m) ?? []) ids.add(id);
  return [...ids].map((id) => {
    const it = map.items.get(id)!;
    return { id, type: it.type, kind: it.kind, others: it.uses.map((u) => u.ref).filter((r) => !mine.has(r)) };
  });
}

/** What deleting a part would take with it: the parts built on it and the relations that use any of them. */
export function deletionEffect(s: Scene, ref: Ref): { parts: Ref[]; relations: string[]; steps: string[] } {
  const parts = dependentParts(s, ref);
  const gone = new Set(parts);
  return {
    parts,
    relations: s.relations.filter((r) => r.parts.some((p) => gone.has(p))).map((r) => r.id),
    steps: s.steps.filter((st) => st.parts.some((p) => gone.has(p))).map((st) => st.id),
  };
}

/** Relations and steps that refer to something that is gone. */
export const broken = (map: OwnershipMap): OwnedItem[] => [...map.items.values()].filter((i) => i.broken);

/**
 * The drawn parts an extrude has used up: its lines or circle, their corners, and the closed figure's face. They stay in the scene (undo and deleting the step bring them
 * back, and relations on them still hold) but are not drawn or picked while the step uses them, as in the prototype.
 */
/**
 * The drawn corners that nothing is drawn on: no line or arc ends or is centred there and no circle is centred there (`in_363`). Such a corner is not drawn (a corner shows only as the end of a line or the middle of a circle or
 * arc), so it must not be snapped to, lined up with or offered a constraint: it is what is left behind when the lines that stood on it are taken away. Worked out once for a scene, as `consumed` is.
 */
const looseMemo = new WeakMap<Scene, ReadonlySet<Ref>>();
function looseCorners(s: Scene): ReadonlySet<Ref> {
  const known = looseMemo.get(s);
  if (known) return known;
  const stood = new Set<Ref>();
  for (const p of Object.values(s.parts)) {
    if (p.kind === "line") { stood.add(p.a); stood.add(p.b); if (p.center) stood.add(p.center); }
    else if (p.kind === "circle") stood.add(p.center);
  }
  const loose = new Set<Ref>();
  for (const p of Object.values(s.parts)) if (p.kind === "corner" && p.origin === "drawn" && !p.derived && !stood.has(p.ref)) loose.add(p.ref);
  looseMemo.set(s, loose);
  return loose;
}

/** The scene without what an extrude has used up (and what a deleted body took with it) and without the corners nothing is drawn on: the drawing as it is to work on. Snapping, alignment and suggested constraints look here, so nothing hidden is suggested or snapped to. */
/** Kept for each scene: the pointer asks at every move, and what is kept by scene (what can be seen, the places to snap to) was thrown away with each new copy. */
const LIVE = new WeakMap<Scene, Scene>();
export function live(s: Scene): Scene {
  let got = LIVE.get(s);
  if (!got) LIVE.set(s, (got = liveMade(s)));
  return got;
}
function liveMade(s: Scene): Scene {
  const used = consumed(s);
  const loose = looseCorners(s);
  if (!used.size && !loose.size) return s;
  return { ...s, parts: Object.fromEntries(Object.entries(s.parts).filter(([r]) => !used.has(r as Ref) && !loose.has(r as Ref))) };
}

/** The hidden parts of the sketch plane being sketched in (`in_211`): what the caller must not count as used up. */
function revealedOn(s: Scene): (r: Ref) => boolean {
  const plane = s.reveal, only = s.revealSketch;
  // (one sketch asked for by its body or its row: only that one of the plane, `in_1960`; a part with no sketch of its own, drawn before sketches were things, goes with the plane as before)
  const tools = toolSketchIds(s);
  return (r) => !!plane && (s.parts[r] as { plane?: Ref | null } | undefined)?.plane === plane && !tools.has(sketchIdOf(s, r) ?? "") && (!only || only.split("|").includes(sketchIdOf(s, r) ?? only.split("|")[0]!));
}

/** The sketches a step is made from (`dec_normal_cad_sketches` stage 7): those of its figures, in their order, each once. None for a step that takes no figures, or whose figures belong to no sketch. */
export function sketchesOfStep(s: Scene, st: Scene["steps"][number]): string[] {
  if (!usesFigures(st)) return [];
  // (the first side that says: a figure can begin with an edge of the body, which is of no sketch, `in_2031`; then the curves the step's own copies were cut from, `params.used`)
  const usedUp = typeof st.params.used === "string" ? (splitRefs(st.params.used) as Ref[]) : [];
  // (every sketch a side of the figure comes from, not only the first: a region made of the body's edges and a new arc is of the arc's sketch too, and that sketch is shown through this step, `in_2074`)
  const found = figuresOf(st).flatMap((f): string[] => [...f.outer, ...f.holes.flat()].flatMap((r) => { const k = sketchIdOf(s, r); return k ? [k] : []; })); // (the holes too: a ring from a body's edge in to a sketch is made from that sketch)
  if (!found.length) for (const r of usedUp) { const k = sketchIdOf(s, r); if (k) { found.push(k); break; } }
  return [...new Set<string>(found)];
}
/**
 * The sketch a drawn thing belongs to (`dec_normal_cad_sketches` stage 1): its own mark; for a figure, that of its circle or its first side; for a piece or a crossing the plane's curves were cut into, that of the curve
 * it was cut from. Undefined for what was made another way (a gear's outline, a hand-made scene).
 */
/** The one sketch the drawn parts of a selection belong to (`in_1978`): null with none drawn in it, or with parts of two sketches. */
export function sketchOfSelection(s: Scene, sel: readonly Ref[]): { id: string; plane: Ref } | null {
  let found: { id: string; plane: Ref } | null = null;
  for (const r of sel) {
    const p = s.parts[r];
    if (!p) continue;
    let id: string | undefined, plane: Ref | undefined;
    if (p.origin === "drawn" && p.sketch && p.plane) { id = p.sketch; plane = p.plane; }
    else if (p.kind === "face") { id = sketchIdOf(s, r); plane = id ? planeOfSketch(s, id) ?? undefined : undefined; } // (an enclosed sketch, its face: part of the sketch too)
    if (!id || !plane) continue;
    if (found && found.id !== id) return null;
    found = { id, plane };
  }
  return found;
}
/** The plane a sketch is on: that of the first part drawn in it. */
export function planeOfSketch(s: Scene, kid: string): Ref | null {
  for (const p of Object.values(s.parts)) if (p.origin === "drawn" && p.sketch === kid && p.plane) return p.plane;
  return null;
}
export function sketchIdOf(s: Scene, r: Ref): string | undefined {
  const p = s.parts[r];
  if (!p) { const src = r.includes("@") ? sourcesOf(s, r)[0] : undefined; return src ? s.parts[src]?.sketch : undefined; } // (a piece that is no longer there still says in its name what it was cut from: the step that named it used it up, `in_2031`)
  if (p.sketch) return p.sketch;
  if (p.kind === "face") { const first = p.disk ?? p.loop[0]; return first && first !== r ? sketchIdOf(s, first) : undefined; }
  if (r.includes("@")) { const src = sourcesOf(s, r)[0]; return src ? s.parts[src]?.sketch : undefined; }
  return undefined;
}
/** The start of the id of a sketch a tool draws for itself (`in_3323`): its number is counted apart, so the person's "Sketch N" do not count them. */
export const TOOL_SKETCH = "kf_";
const toolMemo = new WeakMap<Scene, ReadonlySet<string>>();
/**
 * The sketches the Fastener tool drew for itself (`in_3323`): the outlines of its holes, of the hardware it puts in them and of the screws, nuts and washers added from the library. They are no sketches to the
 * person: no list has them, they are not drawn or named. A sketch is one by its id (`TOOL_SKETCH`), or, in a file made before the mark, by holding nothing but the figures of the steps of a Cut.
 */
export function toolSketchIds(s: Scene): ReadonlySet<string> {
  const known = toolMemo.get(s);
  if (known) return known;
  const own = new Set<string>(s.steps.filter((x) => x.params.fcut !== undefined).flatMap((x) => figureRefs(x)));
  for (const r of [...own]) { const p = s.parts[r as Ref]; if (p?.kind === "line") { own.add(p.a); own.add(p.b); if (p.center) own.add(p.center); } else if (p?.kind === "circle") own.add(p.center); }
  const all = new Set<string>(), drawn = new Set<string>(), others = new Set<string>();
  for (const p of Object.values(s.parts)) {
    if (p.origin !== "drawn" || !p.sketch) continue;
    if (p.sketch.startsWith(TOOL_SKETCH)) all.add(p.sketch);
    else if (p.kind !== "plane" && p.kind !== "face") (own.has(p.ref) ? drawn : others).add(p.sketch);
  }
  for (const k of drawn) if (!others.has(k)) all.add(k);
  toolMemo.set(s, all);
  return all;
}
const bySketchMemo = new WeakMap<Scene, Map<string, Ref[]>>();
/** Every drawn part of each sketch, worked out once for a scene. */
function bySketch(s: Scene): Map<string, Ref[]> {
  const known = bySketchMemo.get(s);
  if (known) return known;
  const m = new Map<string, Ref[]>();
  for (const p of Object.values(s.parts)) if (p.sketch) { const l = m.get(p.sketch); if (l) l.push(p.ref); else m.set(p.sketch, [p.ref]); }
  bySketchMemo.set(s, m);
  return m;
}


/**
 * What the extrusions have used up. Worked out once for a scene (a scene is never changed, a change makes a new one) and shared: it is asked for many times in one picture, by what is drawn,
 * what is picked, what is suggested, and working it out walks every face (`in_246`: it was 60 % of the time of a frame on a sketch with a few dozen curves). Callers must not change the set.
 */
export function consumed(s: Scene, eyes = true): ReadonlySet<Ref> {
  const all = eyes ? consumedAll(s) : consumedProfile(s);
  if (!s.reveal) return all;
  const memo = eyes ? revealedMemo : revealedProfileMemo;
  const hide = revealedOn(s);
  const shown = memo.get(s);
  if (shown) return shown;
  const some = new Set(all);
  for (const r of all) if (hide(r)) some.delete(r);
  memo.set(s, some);
  return some;
}
/** What the steps have used, whatever the eyes of the sketches say: the solver and the changes that are refused or said look here (an eye is how the model is looked at, it changes nothing that is held). */
export const usedBySteps = (s: Scene): ReadonlySet<Ref> => consumed(s, false);
/** Whether a sketch is shown (`in_2079`): the person's eye if it was turned, else shown until a step takes it. */
export function sketchShown(s: Scene, k: string): boolean {
  if (toolSketchIds(s).has(k)) return false;
  const eye = s.sketchEyes?.[k];
  if (typeof eye === "boolean") return eye;
  if (s.steps.some((st) => st.params.cutsketch === k)) return false; // (a cut that is made is put away, as a sketch is by its extrusion, `dec_part_cutter`)
  const taken = [...s.steps].reverse().find((st) => sketchesOfStep(s, st).includes(k)); // (the newest step made from it)
  return !taken || (eye === "untilCut" && !s.cutOf?.[taken.id]?.length); // (shown by hand and extruded again: it stays shown, but not after a cut, whose cavity it would lie over)
}
const consumedMemo = new WeakMap<Scene, Set<Ref>>();
const consumedProfileMemo = new WeakMap<Scene, Set<Ref>>();
const revealedMemo = new WeakMap<Scene, Set<Ref>>();
const revealedProfileMemo = new WeakMap<Scene, Set<Ref>>();

function consumedAll(s: Scene): Set<Ref> {
  const known = consumedMemo.get(s);
  if (known) return known;
  const made = consumedFresh(s, true);
  consumedMemo.set(s, made);
  return made;
}
function consumedProfile(s: Scene): Set<Ref> {
  const known = consumedProfileMemo.get(s);
  if (known) return known;
  const made = consumedFresh(s, false);
  consumedProfileMemo.set(s, made);
  return made;
}

/** The drawn curves and corners a made name speaks of (a piece `d/arc@e_003.k@...`, a crossing `d/x@e_003.k@e_004.s0@0`): what it was cut from and what it ends on. */
const TOKEN = /e_\d+\.[a-z0-9]+/g;
export const sourcesOf = (s: Scene, r: Ref): Ref[] => [...new Set((r.match(TOKEN) ?? []).map((t) => `d/${t}` as Ref))].filter((q) => q in s.parts);
const partNo = (r: Ref): number => { const m = /e_(\d+)/.exec(r); return m ? Number(m[1]) : -1; };

/** What ties drawn things into one sketch, worked out once for a scene: what stands on each corner, the relations of each part, and the curves that cross, touch or end on each other (read from the names of the pieces). */
interface Ties { on: Map<Ref, Ref[]>; rel: Map<Ref, { n: number; parts: Ref[] }[]>; meet: Map<Ref, Ref[]> }
const tiesMemo = new WeakMap<Scene, Ties>();
function tiesOf(s: Scene): Ties {
  const known = tiesMemo.get(s);
  if (known) return known;
  const on = new Map<Ref, Ref[]>(), rel = new Map<Ref, { n: number; parts: Ref[] }[]>(), meet = new Map<Ref, Ref[]>();
  const push = <T>(m: Map<Ref, T[]>, k: Ref, v: T) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  for (const p of Object.values(s.parts)) {
    if (p.origin !== "drawn") continue;
    if (p.ref.includes("@")) { const src = sourcesOf(s, p.ref); for (const a of src) for (const b of src) if (a !== b) push(meet, a, b); continue; }
    if (p.kind === "line" || p.kind === "circle") for (const a of anchorsOf(p)) push(on, a, p.ref);
  }
  for (const r of s.relations) { const e = { n: numberOf(r.id), parts: r.parts }; for (const q of r.parts) push(rel, q, e); }
  const made: Ties = { on, rel, meet };
  tiesMemo.set(s, made);
  return made;
}

/**
 * The whole sketch a step was made from (`q_sketch_whole_after_extrude`, approved `in_1954`): the figures the step names, and everything drawn in the same plane before the step that is joined to them, by a shared corner, by
 * a constraint made before the step, or by crossing, touching or ending on one of them. A sketch is hidden and shown whole, never part by part. What is drawn after the step is not of it (it would otherwise be hidden the
 * moment it was tied to an edge of the body, which is the hidden sketch's part). A step whose name has no number (a hand-made test) takes everything joined.
 * Since `dec_normal_cad_sketches` stage 1 (`in_1960`) a drawn part says which sketch it belongs to: a figure that does brings every part of its sketch, whenever it was drawn, and the joining above is only for figures
 * that do not say (a gear's outline, a scene made by hand).
 */
function sketchOf(s: Scene, st: Scene["steps"][number]): Set<Ref> {
  const out = new Set<Ref>();
  const before = numberOf(st.id);
  const ties = tiesOf(s);
  const todo: Ref[] = [];
  const take = (r: Ref, always = false) => {
    if (out.has(r)) return;
    const p = s.parts[r];
    if (!p) { if (always) out.add(r); return; }
    if (!always && (p.origin !== "drawn" || r.includes("@") || (before >= 0 && partNo(r) >= before))) return;
    out.add(r);
    todo.push(r);
  };
  // the figures the step names and the curves a figure copied from the body's edges was cut from (`used`, `in_1365`), with their corners; a piece of a cut shape brings what it was cut from
  const marked = new Set<string>();
  for (const r of [...figureRefs(st), ...(splitRefs(String(st.params.used ?? "")) as Ref[])]) {
    const id = sketchIdOf(s, r);
    if (id) { out.add(r); marked.add(id); continue; } // (its whole sketch, below: nothing is reached by joining)
    take(r, true);
    if (r.includes("@")) for (const q of sourcesOf(s, r)) take(q);
  }
  for (const id of marked) for (const r of bySketch(s).get(id) ?? []) out.add(r);
  while (todo.length) {
    const r = todo.pop()!;
    const p = s.parts[r];
    if (!p) continue;
    for (const a of anchorsOf(p)) take(a, true); // (its own corners, whenever they were made)
    if (r.includes("@")) continue; // (a piece: its ends are taken, nothing is reached through it)
    for (const q of ties.on.get(r) ?? []) take(q);
    for (const q of ties.meet.get(r) ?? []) take(q);
    for (const e of ties.rel.get(r) ?? []) if (before < 0 || e.n < 0 || e.n < before) for (const q of e.parts) if ((s.parts[q] as { plane?: Ref | null } | undefined)?.plane === (p as { plane?: Ref | null }).plane) take(q);
  }
  return out;
}

function consumedFresh(s: Scene, eyes: boolean): Set<Ref> {
  const out = new Set<Ref>();
  for (const st of s.steps) if (usesFigures(st)) for (const r of sketchOf(s, st)) out.add(r);
  // the eyes the person turned (`in_2079`): a sketch that is shown is not used up, and one that is hidden is, whether or not a step took it
  const turned = eyes ? s.sketchEyes : undefined;
  if (turned) {
    for (const r of [...out]) { const k = sketchIdOf(s, r); if (k && turned[k] !== undefined && sketchShown(s, k)) out.delete(r); }
    for (const k of Object.keys(turned)) if (!sketchShown(s, k)) for (const r of bySketch(s).get(k) ?? []) out.add(r);
  }
  if (eyes) for (const st of s.steps) { const k = String(st.params.cutsketch ?? ""); if (k && !sketchShown(s, k)) for (const r of bySketch(s).get(k) ?? []) out.add(r); }
  // what a tool drew for itself is never in view, also while its step is suppressed or cannot be made (`in_3323`)
  if (eyes) for (const k of toolSketchIds(s)) for (const r of bySketch(s).get(k) ?? []) out.add(r);
  if (!out.size) return out;
  // what the plane's curves were cut into goes with what it was cut from: a piece with its curve, a crossing when every curve through it is hidden
  for (const p of Object.values(s.parts)) {
    if (p.origin !== "drawn" || !p.ref.includes("@") || out.has(p.ref)) continue;
    const src = sourcesOf(s, p.ref);
    if (!src.length) continue;
    if (/^d\/(?:arc|seg)@/.test(p.ref) ? out.has(src[0]!) : src.every((q) => out.has(q))) out.add(p.ref);
  }
  // a figure is hidden when its circle is, or every one of its sides. A region that something drawn later bounds together with a hidden curve is still there to be used: the pieces of the hidden curve that bound it are shown
  // again for it, so its outline is whole (what the piece by piece rule of `in_201` did for every piece; now only for what was drawn after the body was made).
  const faces = Object.values(s.parts).filter((p): p is Extract<typeof p, { kind: "face" }> => p.kind === "face");
  const used = (f: (typeof faces)[number]) => (!!f.disk && out.has(f.disk)) || (f.loop.length > 0 && f.loop.every((l) => out.has(l)));
  const usedFaces = new Set(faces.filter(used));
  // (only when something drawn that is still there bounds it too: what a cut left between the used sides and the body's new edge is not a region to be used, and its sides hung in the air, `in_2031`)
  const drawnSide = (l: Ref): boolean => !l.startsWith("b/") && (!l.includes("@") || sourcesOf(s, l).length > 0);
  for (const f of faces) if (!usedFaces.has(f) && f.loop.some((l) => !out.has(l) && drawnSide(l))) for (const l of f.loop) if (l.includes("@") && out.has(l)) {
    out.delete(l);
    const p = s.parts[l];
    if (p) for (const a of anchorsOf(p)) if (a.includes("@")) out.delete(a);
  }
  for (const f of usedFaces) out.add(f.ref);
  // a hole's mouth is filled and lined only for the figure drawn round it: when every such figure has been taken (or is hidden), it goes with it (`in_3210`)
  for (const f of faces) {
    if (!f.disk?.startsWith("d/rim@")) continue;
    const round = faces.filter((g) => g.holes?.includes(f.ref));
    if (round.length && round.every((g) => usedFaces.has(g))) { out.add(f.ref); out.add(f.disk); for (const c of f.corners) out.add(c); }
  }
  // a piece of the body's edges that lies under a side a step has used (the edges copied into the sketch for it) is used with it: it stood lined and hatched where the figure had been
  const onlyBody = (p: (typeof s.parts)[string]): boolean => p.origin === "drawn" && p.ref.includes("@") && !sourcesOf(s, p.ref).length;
  const under = [...out].flatMap((r) => { const q = s.parts[r]; return q?.kind === "line" && q.origin === "drawn" && !r.includes("@") ? [q] : []; });
  for (const p of Object.values(s.parts)) if (p.kind === "line" && onlyBody(p) && !out.has(p.ref) && under.some((q) => q.plane === p.plane && liesOn(s, p, q))) out.add(p.ref);
  for (const f of faces) if (f.loop.length > 0 && f.loop.every((l) => out.has(l))) out.add(f.ref);
  // what is made of the body's edges alone (the ring of a face round a hole) is there to be drawn with: where nothing drawn on its plane is left in view, it goes too, or it stood lined and hatched as a sketch of nobody's
  const live = new Set(Object.values(s.parts).flatMap((p) => (p.origin === "drawn" && !out.has(p.ref) && !p.ref.includes("@") && (p.kind === "line" || p.kind === "circle") ? [p.plane] : [])));
  for (const p of Object.values(s.parts)) if (onlyBody(p) && (p.kind === "line" || p.kind === "circle") && !live.has(p.plane)) { out.add(p.ref); for (const a of anchorsOf(p)) if (a.includes("@")) out.add(a); }
  for (const f of faces) if (!live.has(f.plane) && f.loop.length > 0 && f.loop.every((l) => l.startsWith("b/") || out.has(l))) out.add(f.ref);
  return out;
}

/** Whether a piece runs along a side: the same circle for two arcs; for two straight ones, both ends of the piece on the side. */
function liesOn(s: Scene, p: Extract<Scene["parts"][string], { kind: "line" }>, q: Extract<Scene["parts"][string], { kind: "line" }>): boolean {
  const at = (r: Ref | undefined): readonly number[] | null => { const c = r ? s.parts[r] : undefined; return c?.kind === "corner" ? c.at : null; };
  const [a, b, c, d] = [at(p.a), at(p.b), at(q.a), at(q.b)];
  if (!a || !b || !c || !d || !p.center !== !q.center) return false;
  const near = 1e-4, gap = (x: readonly number[], y: readonly number[]): number => Math.hypot(x[0]! - y[0]!, x[1]! - y[1]!, x[2]! - y[2]!);
  if (p.center) { const [m, n] = [at(p.center), at(q.center)]; return !!m && !!n && gap(m, n) < near && Math.abs(gap(a, m) - gap(c, n)) < near; }
  const long = gap(c, d);
  return long > near && [a, b].every((x) => gap(c, x) + gap(x, d) - long < near);
}

const JOINS = new Set(["coincident", "onLine", "onCircle", "arcEnds"]);
const numberOf = (id: string): number => { const m = /_(\d+)$/.exec(id); return m ? Number(m[1]) : -1; };
/**
 * The relations that only join the pieces of the outline of a sketch a body was made from (`in_238`, `in_239`, `dec_hide_structural_constraints`): a coincident, a corner on a line or a circle, an arc's ends
 * about its centre, among parts of an extruded profile, made before the extrusion (while the outline was drawn). They hold, and the outline is not an outline without them, so they are not offered to be
 * changed; the dimensions, the tangents (always, even where one is the only thing that keeps two curves touching: it is the control of that contact, `in_242`) and everything that ties the profile to something outside it are. Relations made on the sketch afterwards by the human are not here: they were put there on purpose.
 */
export function structuralRelations(s: Scene): Set<string> {
  const profile = consumedProfile(s);
  const out = new Set<string>();
  if (!profile.size) return out;
  const firstStep = Math.min(...s.steps.filter(usesFigures).map((st) => numberOf(st.id)).filter((n) => n >= 0), Infinity);
  for (const rel of s.relations) {
    if (!JOINS.has(rel.kind) || !rel.parts.every((p) => profile.has(p))) continue;
    const n = numberOf(rel.id);
    if (n < 0 || n < firstStep) out.add(rel.id); // (a name with no number, as in a hand-made test, counts as made with the outline)
  }
  return out;
}
