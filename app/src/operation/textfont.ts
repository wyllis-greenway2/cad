// The letters of the Text tool (`dec_feature_text`, `in_2703`, `in_2704`): the fonts that come with the app and a line of text as closed outlines, in mm, on a flat page of its own (x along the line from
// where it starts, y up from the line the letters stand on). The fonts are data files (`fonts/`, made by `tools/fonts/make_font_data.mjs`; their licence is in `docs/licenses.md`): nothing is read from a
// font file and no font library is used when the app runs. Pure: text in, outlines out.
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import { settings } from "../shared/settings.ts";
import { DEJAVU_SANS } from "./fonts/dejavusans.ts";
import { DEJAVU_SERIF } from "./fonts/dejavuserif.ts";
import { DEJAVU_MONO } from "./fonts/dejavumono.ts";

export type V2 = [number, number];
/** A font as the app keeps it: the id a text is saved with, its name, the size of its design square, the height of its capital letters, and for each character how far the pen moves on and the outline (`M x y`, `L x y`, `Q cx cy x y`, `C c1x c1y c2x c2y x y`, `Z`, in the font's units, y up). */
export interface FontData { id: string; name: string; unitsPerEm: number; capHeight: number; glyphs: Readonly<Record<string, readonly [number, string]>> }
/** One side of an outline, from where the side before it ended: a straight line, or a Bezier curve with one control point (as a TrueType font has them) or two. */
export type Side = { k: "line"; to: V2 } | { k: "quad"; c: V2; to: V2 } | { k: "cubic"; c1: V2; c2: V2; to: V2 };
/** A closed outline: where it starts and its sides in order; the last side ends where the first begins. */
export interface Contour { start: V2; sides: Side[] }

/** The fonts shipped with the app, the first being the one a new text begins with unless `settings.text.font` says another. */
export const TEXT_FONTS: readonly FontData[] = [DEJAVU_SANS, DEJAVU_SERIF, DEJAVU_MONO];
export const textFont = (id: string): FontData | undefined => TEXT_FONTS.find((f) => f.id === id);

const same = (a: V2, b: V2): boolean => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;

/**
 * The closed outlines of an outline's text (a glyph's, or any path written the same way), in its own units. Sides of no length are left out (a font repeats a point where an outline begins), an outline left open is
 * closed with a straight side, and an outline of fewer than two sides is nothing.
 */
export function contoursOf(path: string): Contour[] {
  const out: Contour[] = [];
  let cur: Contour | null = null;
  let at: V2 = [0, 0];
  const close = (): void => {
    if (!cur) return;
    if (!same(at, cur.start)) cur.sides.push({ k: "line", to: [cur.start[0], cur.start[1]] });
    if (cur.sides.length >= 2) out.push(cur);
    cur = null;
  };
  for (const m of path.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const v = m[2]!.trim() === "" ? [] : m[2]!.trim().split(/[\s,]+/).map(Number);
    if (v.some((x) => !Number.isFinite(x))) return [];
    const k = m[1]!;
    if (k === "M") { close(); if (v.length < 2) return []; at = [v[0]!, v[1]!]; cur = { start: at, sides: [] }; continue; }
    if (k === "Z") { close(); continue; }
    if (!cur) return [];
    const need = k === "L" ? 2 : k === "Q" ? 4 : 6;
    if (v.length < need) return [];
    const to: V2 = [v[need - 2]!, v[need - 1]!];
    if (same(to, at)) continue; // (a side of no length; a curve that comes back to where it began is a loop no font draws)
    if (k === "L") cur.sides.push({ k: "line", to });
    else if (k === "Q") cur.sides.push({ k: "quad", c: [v[0]!, v[1]!], to });
    else cur.sides.push({ k: "cubic", c1: [v[0]!, v[1]!], c2: [v[2]!, v[3]!], to });
    at = to;
  }
  close();
  return out;
}

const glyphKept = new Map<string, Contour[]>();
/** The outlines of one character of a font, in the font's units; null when the font has no such character. A space is a character with no outline. */
function glyphOf(font: FontData, ch: string): { advance: number; contours: Contour[] } | null {
  const g = Object.prototype.hasOwnProperty.call(font.glyphs, ch) ? font.glyphs[ch] : undefined;
  if (!g) return null;
  const key = `${font.id}|${ch}`;
  let contours = glyphKept.get(key);
  if (!contours) { contours = contoursOf(g[1]); glyphKept.set(key, contours); }
  return { advance: g[0], contours };
}

/** What a text is made from: its words, the font (by its id) and the height of a capital letter, in mm. */
export interface TextSpec { words: string; font: string; height: number }
/** A text laid out: the outlines of each character in turn (none for a space), and how long the line is, in mm. */
export interface TextOutline { letters: Contour[][]; width: number; height: number }

const kept = new Map<string, Result<TextOutline>>();
/**
 * A line of text as outlines, in mm: the letters stand on the line y = 0 and begin at x = 0, a capital letter is `height` tall, and each letter follows the one before by the font's own spacing (no kerning).
 * Refused, in plain words: no text, a text of only spaces, a text that is too long, a height out of range, a font this app does not have, a font with no outlines, a character the font has no outline for.
 */
export function textOutline(spec: TextSpec): Result<TextOutline> {
  const key = JSON.stringify([spec.words, spec.font, spec.height]);
  const hit = kept.get(key);
  if (hit) return hit;
  const made = outlineOf(spec);
  if (kept.size > 64) kept.clear();
  kept.set(key, made);
  return made;
}
function outlineOf(spec: TextSpec): Result<TextOutline> {
  const T = settings.text;
  const chars = [...spec.words];
  if (!chars.length) return err("Text: type the text first");
  if (chars.some((c) => c === "\n" || c === "\r" || c === "\t")) return err("Text: one line only (a new line or a tab cannot be drawn): make a second text for the next line");
  if (chars.length > T.maxLetters) return err(`Text: at most ${T.maxLetters} characters in one text (this has ${chars.length}): make it in two`);
  if (!Number.isFinite(spec.height) || spec.height < T.minHeight || spec.height > T.maxHeight) return err(`Text: the height is from ${T.minHeight} to ${T.maxHeight} mm`);
  const font = textFont(spec.font);
  if (!font) return err(`Text: this version of the app has no font called "${spec.font}": choose one of ${TEXT_FONTS.map((f) => f.name).join(", ")}`);
  if (!(font.capHeight > 0) || !Object.values(font.glyphs).some((g) => g[1] !== "")) return err(`Text: the font ${font.name} has no outlines, so its letters cannot be made into figures`);
  const missing = [...new Set(chars.filter((c) => !glyphOf(font, c)))];
  if (missing.length) {
    const shown = missing.slice(0, 6).map((c) => `"${c}"`).join(", ");
    return err(missing.length === 1 ? `Text: ${font.name} has no outline for ${shown}: take it out or choose another font` : missing.length > 6 ? `Text: ${font.name} has no outline for ${shown} and ${missing.length - 6} more: take them out or choose another font` : `Text: ${font.name} has no outline for ${shown}: take them out or choose another font`);
  }
  const k = spec.height / font.capHeight;
  const letters: Contour[][] = [];
  let pen = 0;
  for (const c of chars) {
    const g = glyphOf(font, c)!;
    const x0 = pen;
    const p = (q: V2): V2 => [x0 + q[0] * k, q[1] * k];
    letters.push(g.contours.map((ct): Contour => ({ start: p(ct.start), sides: ct.sides.map((s): Side => (s.k === "line" ? { k: "line", to: p(s.to) } : s.k === "quad" ? { k: "quad", c: p(s.c), to: p(s.to) } : { k: "cubic", c1: p(s.c1), c2: p(s.c2), to: p(s.to) })) })));
    pen += g.advance * k;
  }
  if (!letters.some((l) => l.length)) return err("Text: there is nothing to draw: the text is only spaces");
  return ok({ letters, width: pen, height: spec.height });
}

/** Points along a closed outline (its corners, and `steps` pieces to each curve): for a picture of it and for asking what lies inside what. The first point is not repeated at the end. */
export function contourPoints(c: Contour, steps: number): V2[] {
  const out: V2[] = [];
  let at = c.start;
  const n = Math.max(1, Math.round(steps));
  for (const s of c.sides) {
    out.push(at);
    if (s.k !== "line") for (let i = 1; i < n; i++) {
      const t = i / n, u = 1 - t;
      out.push(s.k === "quad"
        ? [u * u * at[0] + 2 * u * t * s.c[0] + t * t * s.to[0], u * u * at[1] + 2 * u * t * s.c[1] + t * t * s.to[1]]
        : [u * u * u * at[0] + 3 * u * u * t * s.c1[0] + 3 * u * t * t * s.c2[0] + t * t * t * s.to[0], u * u * u * at[1] + 3 * u * u * t * s.c1[1] + 3 * u * t * t * s.c2[1] + t * t * t * s.to[1]]);
    }
    at = s.to;
  }
  return out;
}

const inside = (q: V2, poly: readonly V2[]): boolean => {
  let within = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i]!, poly[j]!];
    if (a[1] > q[1] !== b[1] > q[1] && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) within = !within;
  }
  return within;
};
const areaOf = (poly: readonly V2[]): number => Math.abs(poly.reduce((s, p, i) => s + (poly[(i + 1) % poly.length]![0] - p[0]) * (poly[(i + 1) % poly.length]![1] + p[1]), 0)) / 2;

/**
 * Which outlines of one letter are material and which are the holes in them: an outline inside an even number of the letter's other outlines is material (the stroke of an O, the dot of an i), and the outlines
 * directly inside it are its holes (the counter of the O). For each material outline, in the order the font has them: its place among the letter's outlines and those of its holes.
 */
export function letterFigures(contours: readonly Contour[]): { outer: number; holes: number[] }[] {
  const polys = contours.map((c) => contourPoints(c, 4));
  const areas = polys.map(areaOf);
  const within = (b: number, a: number): boolean => a !== b && areas[b]! < areas[a]! && polys[b]!.every((q) => inside(q, polys[a]!));
  const parents = contours.map((_, b) => contours.map((_, a) => a).filter((a) => within(b, a)));
  const out: { outer: number; holes: number[] }[] = [];
  contours.forEach((_, i) => {
    if (parents[i]!.length % 2 !== 0) return;
    out.push({ outer: i, holes: contours.map((_, b) => b).filter((b) => parents[b]!.length === parents[i]!.length + 1 && parents[b]!.includes(i)) });
  });
  return out;
}
