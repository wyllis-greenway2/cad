// Text in a sketch (`dec_feature_text`, `in_2703`, `in_2704`): the scene keeps a record of what was typed (the words, the font, the height, where it stands on its plane and how it is turned), and the
// outlines of its letters are made from the record each time the scene is derived, as a gear's parts are made from its numbers. So a text stays a text: its words, font and size can be changed later, and
// nothing of it is frozen into lines. The outlines are ordinary lines of the sketch that close figures (a straight side is a line, a curved side an exact Bezier side, `dec_sketch_exact_curve`), so a letter
// is extruded into the body or out of it like any drawn figure. They are the text's, not drawn by hand: they cannot be dragged or deleted one by one.
// Where it stands is kept in the plane's own numbers, so a text on a face goes with its plane wherever the body takes it.
// Pure: scenes in, scenes out.
import type { Ref } from "../shared/ref.ts";
import { drawnRef } from "../shared/ref.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Scene, Step, Figure } from "./scene.ts";
import { figuresOf, figureParams, figureRefs, usesFigures } from "./scene.ts";
import type { Part, Plane, Line, ExactSide } from "./part.ts";
import { liftOf } from "./part.ts";
import type { Contour, V2, TextSpec } from "./textfont.ts";
import { textOutline, letterFigures } from "./textfont.ts";

/**
 * A text as the scene keeps it: the plane it lies on and the sketch it belongs to, the words, the font (the id of one the app ships), the height of a capital letter in mm, where the line it stands on begins
 * (`at`, in the plane's own numbers: along `u` and along `v`) and how far it is turned from the plane's `u`, counter-clockwise, in degrees.
 */
export interface TextRecord extends TextSpec { id: string; plane: Ref; sketch?: string; at: [number, number]; angle: number }
/** What can be changed of a text after it is made. */
export interface TextChange { words?: string; font?: string; height?: number; at?: [number, number]; angle?: number }

export const textsOf = (s: Scene): readonly TextRecord[] => s.texts ?? [];
const stem = (id: string): string => `d/${id}.`;
const isMade = (id: string, ref: Ref): boolean => ref.startsWith(stem(id));
/** Whether a drawn part is made by a text (never saved: it is made again from the record). */
export const madeByAText = (s: Scene, ref: Ref): boolean => textsOf(s).some((t) => isMade(t.id, ref));
/** The text a part is of: one of its lines or corners, or the figure of one of its letters. */
export function textOfPart(s: Scene, ref: Ref): TextRecord | undefined {
  if (!textsOf(s).length) return undefined;
  const p = s.parts[ref];
  const r = p?.kind === "face" ? p.disk ?? p.loop[0] : ref;
  return r ? textsOf(s).find((t) => isMade(t.id, r)) : undefined;
}
/** Every part a text made. */
export const partsOfText = (s: Scene, id: string): Ref[] => (Object.keys(s.parts) as Ref[]).filter((r) => isMade(id, r));

/** The names of a letter's outline: outline `c` of letter `g` has the sides `s0`, `s1`, ... and the corners `p0`, `p1`, ...; side `k` runs from corner `k` to the next. */
const sideRef = (id: string, g: number, c: number, k: number): Ref => drawnRef(`${id}.g${g}c${c}s${k}`);
const cornerRef = (id: string, g: number, c: number, k: number): Ref => drawnRef(`${id}.g${g}c${c}p${k}`);

/** A point as an exact side keeps it: along the chord from `a` to `b` and out from it to the left, both as a fraction of the chord's length. */
const alongChord = (a: V2, b: V2, q: V2): V2 => {
  const d: V2 = [b[0] - a[0], b[1] - a[1]], w: V2 = [q[0] - a[0], q[1] - a[1]], l2 = d[0] * d[0] + d[1] * d[1];
  return [(w[0] * d[0] + w[1] * d[1]) / l2, (d[0] * w[1] - d[1] * w[0]) / l2];
};
/** A Bezier curve from `a` to `b` with these control points as an exact side: a B-spline of one span, which is that curve exactly. */
function bezierSide(a: V2, b: V2, controls: readonly V2[]): ExactSide {
  const degree = controls.length + 1;
  return { kind: "spline", degree, poles: [[0, 0], ...controls.map((q) => alongChord(a, b, q)), [1, 0]], knots: [0, 1], mults: [degree + 1, degree + 1], first: 0, last: 1 };
}

/** The parts of a text on its plane: for each outline of each letter its corners and its sides. Nothing when the text cannot be laid out (`textOutline` says why; `addText` and `setText` refuse such a text). */
export function textParts(rec: TextRecord, plane: Plane): Part[] {
  const laid = textOutline(rec);
  if (!laid.ok) return [];
  const turn = (rec.angle * Math.PI) / 180, [cs, sn] = [Math.cos(turn), Math.sin(turn)];
  const lift = (q: V2) => liftOf(plane, [rec.at[0] + q[0] * cs - q[1] * sn, rec.at[1] + q[0] * sn + q[1] * cs]);
  const base = { origin: "drawn" as const, plane: rec.plane, movable: false, ...(rec.sketch ? { sketch: rec.sketch } : {}) };
  const out: Part[] = [];
  laid.value.letters.forEach((letter, g) => letter.forEach((ct, c) => {
    const n = ct.sides.length;
    let from = ct.start;
    ct.sides.forEach((sd, k) => {
      out.push({ ...base, ref: cornerRef(rec.id, g, c, k), kind: "corner", at: lift(from) });
      const line: Line = { ...base, ref: sideRef(rec.id, g, c, k), kind: "line", a: cornerRef(rec.id, g, c, k), b: cornerRef(rec.id, g, c, (k + 1) % n) };
      out.push(sd.k === "line" ? line : { ...line, exact: bezierSide(from, sd.to, sd.k === "quad" ? [sd.c] : [sd.c1, sd.c2]) });
      from = sd.to;
    });
  }));
  return out;
}

/** The parts of a text, kept while its record and its plane are the same ones (as a gear's are): what is worked out from them (a figure's points, its face) is then not worked out again at every change. */
const madeKept = new WeakMap<TextRecord, { plane: Part | undefined; parts: Part[] }>();
function madeParts(s: Scene, rec: TextRecord): Part[] {
  const plane = s.parts[rec.plane];
  const kept = madeKept.get(rec);
  if (kept && kept.plane === plane) return kept.parts;
  const parts = plane?.kind === "plane" ? textParts(rec, plane) : [];
  madeKept.set(rec, { plane, parts });
  return parts;
}
/** The scene with the outlines of its texts made again from their records (the old ones taken out first). */
export function withTexts(s: Scene): Scene {
  const recs = textsOf(s);
  if (!recs.length) return s;
  const parts: Record<string, Part> = {};
  const stems = recs.map((r) => stem(r.id));
  for (const p of Object.values(s.parts)) if (!(p.origin === "drawn" && p.kind !== "face" && stems.some((x) => p.ref.startsWith(x)))) parts[p.ref] = p;
  for (const r of recs) for (const p of madeParts({ ...s, parts }, r)) parts[p.ref] = p;
  return { ...s, parts };
}

/** The figures of a text in reading order: the material of each letter with its holes (`solid`), and the holes by themselves (`counter`: the inside of an O, which is a figure of the sketch too). */
function textFigures(rec: TextRecord): { solid: Figure[]; counter: Figure[]; kind: Map<string, { solid: boolean; rank: number }> } {
  const laid = textOutline(rec);
  const solid: Figure[] = [], counter: Figure[] = [], kind = new Map<string, { solid: boolean; rank: number }>();
  if (!laid.ok) return { solid, counter, kind };
  const sides = (g: number, c: number, ct: Contour): Ref[] => ct.sides.map((_, k) => sideRef(rec.id, g, c, k));
  laid.value.letters.forEach((letter, g) => {
    const figs = letterFigures(letter);
    const outers = new Set(figs.map((f) => f.outer));
    for (const f of figs) { kind.set(`${g}:${f.outer}`, { solid: true, rank: solid.length }); solid.push({ outer: sides(g, f.outer, letter[f.outer]!), holes: f.holes.map((h) => sides(g, h, letter[h]!)) }); }
    letter.forEach((ct, c) => { if (outers.has(c)) return; kind.set(`${g}:${c}`, { solid: false, rank: counter.length }); counter.push({ outer: sides(g, c, ct), holes: [] }); });
  });
  return { solid, counter, kind };
}
/** The sides of the material of each letter of a text, a list for each figure: what is selected when the text is placed, ready to be extruded. */
export const textSolids = (rec: TextRecord): Ref[][] => textFigures(rec).solid.map((f) => f.outer);

/** Whether a step is made from an outline of this text: as a figure of its own (a letter extruded), or as a hole of a figure drawn round the text (a plate with the letters cut through it). */
const usesText = (st: Step, id: string): boolean => usesFigures(st) && figureRefs(st).some((r) => isMade(id, r));
/** The steps of the history that are made from letters of this text: a letter as the step's figure, or as a hole of the figure (a rectangle drawn round the text and extruded, the letters left out of it). */
export const stepsOfText = (s: Scene, id: string): Step[] => s.steps.filter((st) => usesText(st, id));

/** What a change of a text does to the steps made from it: the steps as they are afterwards, and how many holes went out of them with letters that the changed text has not (`gone`). */
export interface TextFollowed { steps: readonly Step[]; gone: number }
/**
 * The steps after a text is changed (`was` to `now`): a step made from a letter of the text follows the text. The figures are matched in reading order (the first figure of the old text is the first of the new,
 * and so on), each taking the new outline and its holes. Refused, with the reason, when a step is made from a figure the new text would not have (the text made shorter under an extruded letter).
 * A letter that is a hole of a figure of other lines (a plate drawn round the text) follows the same way, outline for outline; when the changed text has no such letter the hole goes out of the figure
 * (the plate is whole there), which is counted in `gone` so that it can be said. A hole that is not of this text (a circle drawn inside a letter) stays as it is.
 */
export function textFollowed(s: Scene, was: TextRecord, now: TextRecord): Result<TextFollowed> {
  if (!s.steps.some((st) => usesText(st, was.id))) return ok({ steps: s.steps, gone: 0 });
  const [old, fresh] = [textFigures(was), textFigures(now)];
  const named = new RegExp(`^d/${was.id}\\.g(\\d+)c(\\d+)s\\d+$`);
  /** The outline of the changed text that takes the place of this one (`null`: the changed text has none); `undefined` when the refs are not a whole outline of this text. */
  const follows = (refs: readonly Ref[]): Figure | null | undefined => {
    const m = refs.length ? named.exec(refs[0]!) : null;
    if (!m) return undefined; // (a figure of other lines, or a piece cut from a letter by a line drawn across it, which keeps its own name)
    const k = old.kind.get(`${m[1]}:${m[2]}`);
    return (k ? (k.solid ? fresh.solid : fresh.counter)[k.rank] : undefined) ?? null;
  };
  const out: Step[] = [];
  let gone = 0;
  for (const st of s.steps) {
    if (!usesText(st, was.id)) { out.push(st); continue; }
    const figs: Figure[] = [];
    for (const f of figuresOf(st)) {
      const to = follows(f.outer);
      if (to === null) return err((fresh.solid.length === 1 ? `Text: the step ${st.id} in History is made from a letter the changed text would not have (it would have 1 figure to extrude, and this step is made from one after those). Delete that step first, or keep as many letters` : `Text: the step ${st.id} in History is made from a letter the changed text would not have (it would have ${fresh.solid.length} figures to extrude, and this step is made from one after those). Delete that step first, or keep as many letters`));
      const foreign = (h: readonly Ref[]): boolean => !h.some((r) => isMade(was.id, r));
      if (to) { figs.push({ outer: to.outer, holes: [...to.holes, ...f.holes.filter(foreign)] }); continue; } // (the letter's own holes are the new letter's; a hole drawn inside it by hand stays)
      const holes: Ref[][] = [];
      for (const h of f.holes) {
        const hole = follows(h);
        if (hole === undefined) holes.push(h);
        else if (hole) holes.push(hole.outer);
        else gone++;
      }
      figs.push({ outer: f.outer, holes });
    }
    const { holes: _h, also: _a, ...rest } = st.params;
    out.push({ ...st, parts: figs[0]!.outer, params: { ...rest, ...figureParams(figs) } });
  }
  return ok({ steps: out, gone });
}

/** Why a plane cannot take a text, or null: a text lies flat. */
export const isRoundFace = (pl: Part | undefined): boolean => pl?.kind === "plane" && !!(pl.curved || pl.round || pl.rounded || pl.sphere || pl.cone);
const whyNotOn = (pl: Part | undefined): string | null => {
  if (pl?.kind !== "plane") return "Text: the plane to put it on does not exist";
  if (isRoundFace(pl)) return ROUND_FACE;
  return null;
};
/** What is said of a text asked for on a round face. */
export const ROUND_FACE = "Text: a round face cannot take text yet (the letters would have to be wrapped round it). Put it on a flat face or on a plane";
const finite = (r: TextRecord): boolean => [r.height, r.at[0], r.at[1], r.angle].every(Number.isFinite);

/** A new text. Refused, in plain words, when it cannot be laid out (`textOutline`) or its plane cannot take it. */
export function addText(s: Scene, rec: TextRecord): Result<Scene> {
  if (textsOf(s).some((t) => t.id === rec.id)) return err(`text ${rec.id} already exists`);
  const why = whyNotOn(s.parts[rec.plane]);
  if (why) return err(why);
  if (!finite(rec)) return err("Text: its place, its angle and its height are numbers");
  const laid = textOutline(rec);
  if (!laid.ok) return laid;
  const kept: TextRecord = { id: rec.id, plane: rec.plane, ...(rec.sketch ? { sketch: rec.sketch } : {}), words: rec.words, font: rec.font, height: rec.height, at: [rec.at[0], rec.at[1]], angle: rec.angle };
  return ok(withTexts({ ...s, texts: [...textsOf(s), kept] }));
}
/** A text changed: its words, its font, its height, its place or its angle. The steps made from its letters follow (`textFollowed`). Refused when the changed text cannot be laid out. */
export function setText(s: Scene, id: string, change: TextChange): Result<Scene> {
  const was = textsOf(s).find((t) => t.id === id);
  if (!was) return err(`text ${id} does not exist`);
  const now: TextRecord = { ...was, ...(change.words !== undefined ? { words: change.words } : {}), ...(change.font !== undefined ? { font: change.font } : {}), ...(change.height !== undefined ? { height: change.height } : {}), ...(change.at ? { at: [change.at[0], change.at[1]] as [number, number] } : {}), ...(change.angle !== undefined ? { angle: change.angle } : {}) };
  if (!finite(now)) return err("Text: its place, its angle and its height are numbers");
  const laid = textOutline(now);
  if (!laid.ok) return laid;
  const reshaped = now.words !== was.words || now.font !== was.font; // (a new place, angle or height keeps every outline's name: the steps name the same sides as before)
  const followed = reshaped ? textFollowed(s, was, now) : ok({ steps: s.steps, gone: 0 });
  if (!followed.ok) return followed;
  return ok(withTexts({ ...s, steps: followed.value.steps, texts: textsOf(s).map((t) => (t.id === id ? now : t)) }));
}

/** The scene without these texts' records and outlines; `held` are corners of theirs that stay, as ordinary corners of the drawing. */
function dropped(s: Scene, ids: ReadonlySet<string>, held: ReadonlySet<Ref> = new Set()): Scene {
  const parts: Record<string, Part> = {};
  for (const p of Object.values(s.parts)) {
    const mine = p.origin === "drawn" && [...ids].some((id) => isMade(id, p.kind === "face" ? p.disk ?? p.loop[0] ?? p.ref : p.ref));
    if (!mine) parts[p.ref] = p;
    else if (held.has(p.ref)) parts[p.ref] = { ...p, movable: true };
  }
  const rest = textsOf(s).filter((t) => !ids.has(t.id));
  const { texts: _all, ...bare } = s;
  return { ...bare, parts, relations: s.relations.filter((r) => r.parts.every((q) => q in parts)), ...(rest.length ? { texts: rest } : {}) };
}
/**
 * A text taken away, with its outlines. Refused, in plain words, while something is made from it: a step of the History (an extruded letter), a constraint or a dimension to one of its lines or corners, a line
 * drawn from one of its corners. That is deleted first.
 */
export function deleteText(s: Scene, id: string): Result<Scene> {
  if (!textsOf(s).some((t) => t.id === id)) return err(`text ${id} does not exist`);
  const used = stepsOfText(s, id);
  if (used.length) return err(used.length === 1 ? `Text: the step ${used[0]!.id} in History is made from this text: delete that step first` : `Text: ${used.length} steps in History are made from this text: delete those steps first`);
  const gone = new Set(partsOfText(s, id));
  if (s.relations.some((r) => r.parts.some((q) => gone.has(q)))) return err("Text: a constraint or a dimension is to this text: delete that first");
  if (Object.values(s.parts).some((p) => !gone.has(p.ref) && ((p.kind === "line" && !p.derived && (gone.has(p.a) || gone.has(p.b) || (!!p.center && gone.has(p.center)))) || (p.kind === "circle" && !p.derived && gone.has(p.center))))) return err("Text: a line of the drawing starts from a corner of this text: delete that first");
  return ok(dropped(s, new Set([id])));
}
/**
 * The scene without these texts, whatever is made from them (a sketch deleted whole takes its texts with it): their outlines go, and the constraints to them. A corner of one that a line of the drawing still
 * starts from stays, as an ordinary corner of the drawing.
 */
export function withoutTexts(s: Scene, ids: ReadonlySet<string>): Scene {
  if (!textsOf(s).some((t) => ids.has(t.id))) return s;
  const made = new Set((Object.keys(s.parts) as Ref[]).filter((r) => [...ids].some((id) => isMade(id, r))));
  const held = new Set<Ref>();
  for (const p of Object.values(s.parts)) {
    if (made.has(p.ref)) continue;
    if (p.kind === "line" && !p.derived) for (const q of [p.a, p.b, ...(p.center ? [p.center] : [])]) if (made.has(q)) held.add(q);
    if (p.kind === "circle" && made.has(p.center)) held.add(p.center);
  }
  return dropped(s, ids, held);
}
/** After a plane is gone: the texts on it go with it. */
export function textsWithout(s: Scene): Scene {
  const dead = new Set(textsOf(s).filter((t) => s.parts[t.plane]?.kind !== "plane").map((t) => t.id));
  return dead.size ? dropped(s, dead) : s;
}

/**
 * After a figure is moved, turned or scaled (`transformFigure`): a text any of whose outlines was in the figure goes whole, since its letters are one thing. Its plane is the one the figure is on now; on that
 * plane it stands where it stood on the old one (the plane is moved and turned with the figure), and a scale makes it larger or smaller about the plane's own origin.
 */
export function textsMoved(s: Scene, ids: ReadonlySet<string>, plane: Ref, factor: number): Scene {
  if (!ids.size) return s;
  return withTexts({ ...s, texts: textsOf(s).map((t) => (ids.has(t.id) ? { ...t, plane, at: [t.at[0] * factor, t.at[1] * factor] as [number, number], height: t.height * factor } : t)) });
}
