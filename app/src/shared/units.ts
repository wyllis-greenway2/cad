// The number system lengths are shown and typed in (`dec_settings_page`, `in_661`). The model is always millimetres, exactly: only what the person reads and types is converted, here and nowhere else.
import { appendTyped, placesText, boxText, typedNumber, toPlaces, decimals } from "./numbers.ts";

export type NumberSystem = "mm" | "in";
const MM_PER_INCH = 25.4;
/** The system in use (the settings page changes it; the choice is kept). */
export const units: { system: NumberSystem } = { system: "mm" };

/**
 * How a length is written (`dec_length_formats`): in decimals (the number system in use, at the Decimals choice), in fractional inches (`1 3/8"`), or in feet and inches (`5'-3 1/2"`). The two that
 * use fractions round to the nearest 1/`denom` of an inch and are inch formats: they are in force only while the number system is inches. Only what is shown changes; the model keeps every size exactly.
 */
export type NumberKind = "decimal" | "fractional" | "feet";
/** The smallest fraction a fractional format rounds to: 1/8, 1/16, 1/32 or 1/64 of an inch. */
export type Denominator = 8 | 16 | 32 | 64;
export const DENOMINATORS: readonly Denominator[] = [8, 16, 32, 64];
export const NUMBER_KINDS: readonly NumberKind[] = ["decimal", "fractional", "feet"];
/** A way of writing lengths: a number system, a kind and (for the fractional kinds) the smallest fraction. A sheet of a drawing may have one of its own (`Drawing.style`). */
export interface NumberStyle { system: NumberSystem; kind: NumberKind; denom: Denominator }
/** The format in use (the settings page changes it; the choice is kept). */
export const lengthFormat: { kind: NumberKind; denom: Denominator } = { kind: "decimal", denom: 16 };
/** The style in use: a fractional kind is only in force in inches, so in millimetres it is the decimal style. */
export const styleNow = (): NumberStyle => ({ system: units.system, kind: units.system === "in" ? lengthFormat.kind : "decimal", denom: lengthFormat.denom });
/** Whether lengths are being written with inch marks (a fractional or a feet-inches format is in force): the unit is then part of the text. */
export const marked = (): boolean => styleNow().kind !== "decimal";
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
/** A length in inches as fractional inches (`1 3/8"`, `3/8"`, `0"`) or as feet and inches (`5'-3 1/2"`, `1'-0"`; under a foot as inches only), rounded to the nearest 1/`denom`: the fraction is written in its lowest terms. */
export function fractionText(inches: number, denom: Denominator, feet: boolean): string {
  const total = Math.round(Math.abs(inches) * denom + 1e-9);
  if (total === 0) return `0"`;
  const sign = inches < 0 ? "-" : "", whole = Math.floor(total / denom);
  let num = total % denom, den: number = denom;
  if (num) { const g = gcd(num, den); num /= g; den /= g; }
  const frac = num ? `${num}/${den}` : "";
  const inchesOf = (w: number): string => (w ? (frac ? `${w} ${frac}` : `${w}`) : frac || "0");
  if (!feet || whole < 12) return `${sign}${inchesOf(whole)}"`;
  return `${sign}${Math.floor(whole / 12)}'-${inchesOf(whole % 12)}"`;
}
/** A length of the model (mm) as text in the style `s`; `places` is the Decimals choice (null: Standard). The one writer of a length: the settings page's and a sheet's own style both come here. */
export function formatLength(mm: number, s: NumberStyle, places: number | null): string {
  if (s.system === "in" && s.kind !== "decimal") return fractionText(mm / MM_PER_INCH, s.denom, s.kind === "feet");
  return toPlaces(s.system === "in" ? mm / MM_PER_INCH : mm, places ?? (s.system === "in" ? 4 : 2));
}
/** `formatLength` with the unit after it unless the style writes it itself (the inch and foot marks). */
export const formatLengthWithUnit = (mm: number, s: NumberStyle, places: number | null): string => {
  const t = formatLength(mm, s, places);
  return s.system === "in" && s.kind !== "decimal" ? t : `${t} ${s.system === "in" ? "in" : "mm"}`;
};
/** What is kept in the browser for the format, and read back ("decimal", "fractional:16", "feet:32"); anything else kept there is decimal. */
export const formatToText = (f: { kind: NumberKind; denom: Denominator }): string => (f.kind === "decimal" ? "decimal" : `${f.kind}:${f.denom}`);
export function formatFromText(t: string | null): { kind: NumberKind; denom: Denominator } {
  const m = /^(fractional|feet)(?::(\d+))?$/.exec(t ?? "");
  const denom = DENOMINATORS.find((d) => d === Number(m?.[2])) ?? 16;
  return m ? { kind: m[1] as NumberKind, denom } : { kind: "decimal", denom };
}

/** A length of the model (mm) as the number to show. */
export const lengthOut = (mm: number): number => (units.system === "in" ? mm / MM_PER_INCH : mm);
/** A length the person typed, in the system in use, as the model's millimetres. */
export const lengthIn = (v: number): number => (units.system === "in" ? fromInch(v) : v);
/** Inches as millimetres. A box in inches is filled with six decimals at most, which cannot tell sizes nearer than about 13 nanometres apart: a result that near a size of four decimals in millimetres is that size (so 10 mm shown as 0.393701 reads back as 10). */
function fromInch(inch: number): number {
  const mm = inch * MM_PER_INCH, round = Math.round(mm * 1e4) / 1e4;
  return Math.abs(mm - round) <= 1.3e-5 ? round + 0 : mm;
}
/** The places a length has while the Decimals choice is Standard: two in mm, four in inches (a hundredth of an inch is a quarter of a millimetre). */
const usualPlaces = (): number => (units.system === "in" ? 4 : 2);
/** A length of the model as text, in the number system in use and at the places of the Decimals choice (`dec_feature_tolerances_decimals`); Standard is two places in mm, four in inches. */
export const lengthText = (mm: number): string => (marked() ? fractionText(mm / MM_PER_INCH, lengthFormat.denom, lengthFormat.kind === "feet") : placesText(lengthOut(mm), usualPlaces()));
/** A length as the text of a box that is read back: as `lengthText`, and never coarser than Standard (see `boxText`). */
export const lengthBoxText = (mm: number): string => boxText(lengthOut(mm), usualPlaces());
/**
 * A value the app sets itself or a limit it states (the Clearance steps, the least size a figure or a fillet can be, the most an edge can take): as `lengthText`, and never coarser than Standard. These are not
 * measurements to be read at a glance: with fewer places 0.1, 0.2 and 0.3 mm would all read "0 mm", and "under 0.05 mm" would read "under 0 mm". More places chosen are shown.
 */
export const lengthSetText = (mm: number): string => lengthBoxText(mm);
/** A length as the text a box is filled with when what it holds is to be read back unchanged (the further sizes of a step opened again): all its figures, in the system in use. */
export const lengthExactText = (mm: number): string => toPlaces(lengthOut(mm), units.system === "in" ? 6 : 9);
/** `lengthSetText` with its unit after it. */
export const lengthSetWithUnit = (mm: number): string => `${lengthSetText(mm)} ${unitName("mm")}`;
/** A length said roughly in a note ("about 12.3 mm apart"): one place fewer than `lengthText` while the Decimals choice is Standard (one in mm, three in inches), and the places chosen otherwise. */
export const roughLengthText = (mm: number): string => (marked() ? lengthText(mm) : placesText(lengthOut(mm), usualPlaces() - 1));
/** `roughLengthText` with its unit after it. */
export const roughLength = (mm: number): string => (marked() ? roughLengthText(mm) : `${roughLengthText(mm)} ${unitName("mm")}`);
/** A length with its unit after it, as a sentence says it: "12.5 mm", "0.4921 in". */
export const lengthWithUnit = (mm: number): string => (marked() ? lengthText(mm) : `${lengthText(mm)} ${unitName("mm")}`);
/** The name of a unit as shown: "mm" is "in" while inches are in use; angles and counts are as they are. */
export const unitName = (unit: string): string => (units.system === "in" ? (unit === "mm" ? "in" : unit === "mm²" ? "in²" : unit) : unit);
/** The unit to write after a number box whose unit is `unit`: as `unitName`, and none while the format writes the inch marks itself (a length shown as `1 3/8"` has its unit in it). */
export const unitAfter = (unit: string): string => (unit === "mm" && marked() ? "" : unitName(unit));
/** An area of the model (mm²) as text: square inches in inches, at the places of a length. */
export const areaText = (mm2: number): string => placesText(units.system === "in" ? mm2 / (MM_PER_INCH * MM_PER_INCH) : mm2, usualPlaces());
/**
 * The live value of a length in a box of the gear, cam and model panels, as a text of millimetres: two places while millimetres are in use; all of it (noise cleaned) in inches, where it is turned and rounded
 * afterwards (`inUnits`): rounded first, the inch would come out of a number already rounded.
 */
export const liveLength = (mm: number): string => String(units.system === "in" ? Math.round(mm * 1e6) / 1e6 + 0 : Math.round(mm * 100) / 100);
/** A length the app puts into a box as typed (a model meshed with another, a usual offset): a text that reads back as `mm` in the system in use. */
export const lengthTypedText = (mm: number): string => (units.system === "in" ? lengthExactText(mm) : String(Math.round(mm * 1e6) / 1e6));
const PLAIN_NUMBER = /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
/** A kept number of millimetres that may be a formula (a clearance's parameter), as its box shows it: a plain number in the system in use, a formula as it is. */
export const exprShown = (expr: string): string => (units.system === "in" && PLAIN_NUMBER.test(expr.trim()) ? lengthBoxText(Number(expr)) : expr);
/** What is typed in such a box, as what is kept: a length (in the system in use, or with its unit) as a number of millimetres, anything else (a formula of names) as typed. */
export function exprTyped(text: string): string {
  if (units.system === "mm" && !/["']|\d\s*(mm|cm|m|in)$/i.test(text.trim())) return text;
  const mm = typedLength(text);
  return mm === null ? text : String(Math.round(mm * 1e9) / 1e9 + 0);
}
/**
 * What is typed for a named parameter, as the command takes it. A plain number typed in inches is kept as typed until a use says whether it is a length or an angle (`as: "in"`, `paramtypes.ts`), so an angle is never
 * multiplied by 25.4; one with a unit is a length. `type` is what the parameter is known to be (null: not known yet); `pending`: it still holds a number as it was typed in inches.
 */
export function paramEntry(text: string, type: string | null = null, pending = false): { expr: string; as?: "in" | "length" } {
  const t = text.trim().replace(/^=\s*/, "");
  if (type === "angle" || type === "number") return { expr: t };
  if (typedNumber(t) !== null && !MIXED.test(t)) { // (`1 1/2` is one and a half inches, as in every length box; as a sum of digits it read 11/2)
    if (pending || (units.system === "in" && type === null)) return { expr: String(typedNumber(t)), as: "in" };
    return { expr: exprTyped(t) };
  }
  const expr = exprTyped(t);
  return expr !== t ? { expr, as: "length" } : { expr };
}
/** The units a length may carry after its number, as the model's millimetres (`in_2578`; read in every length box, not only a dimension's, `in_2691` question 11 a). */
const UNIT_MM: Record<string, number> = { mm: 1, cm: 10, m: 1000, in: MM_PER_INCH, '"': MM_PER_INCH };
/** A mixed number (`1 3/8`, with or without the inch mark). */
const MIXED = /^-?\s*\d+\s+\d+\s*\/\s*\d+\s*"?$/;
/** Feet and inches typed (`5'-3 1/2"`, `5'3`, `5'`, `-2'`) or a mixed number (`1 3/8"`) as inches; null when it is not one yet. The inches part may be a number, a fraction, a mixed number or a sum. */
function feetInches(raw: string): number | null {
  let s = raw.trim().replace(/"$/, "").trim(), neg = false;
  if (s.startsWith("-")) { neg = true; s = s.slice(1).trim(); }
  const m = /^(\d+(?:\.\d+)?)\s*'\s*-?\s*(.*)$/.exec(s);
  const feet = m ? Number(m[1]) : 0, rest = m ? m[2]!.trim() : s;
  let inch = 0;
  if (rest !== "") {
    const mixed = /^(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(rest);
    if (mixed) { if (Number(mixed[3]) === 0) return null; inch = Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]); }
    else { const n = typedNumber(rest); if (n === null) return null; inch = n; }
  } else if (!m) return null;
  const v = feet * 12 + inch;
  return neg ? -v : v;
}
/**
 * A number typed for a length as the model's millimetres: a plain number is in the system in use, one with a unit after it (`2in`, `20 mm`, `1cm`, `3"`) is in that unit whatever the system; null while it is not a number
 * yet (see `typedNumber`). `1in` typed for a push, a chamfer or a drawn side was 1 mm without a word (`in_2689`, `precise-units-dropped-in-tool-fields`).
 */
export const typedLength = (s: string): number | null => {
  if (/'/.test(s) || MIXED.test(s.trim())) { const inch = feetInches(s); return inch === null ? null : fromInch(inch); } // (`5'-3 1/2"`, `5'`, `1 3/8`: always inches, whatever the system, `dec_length_formats`)
  const m = /^(.*?)\s*(mm|cm|m|in|")$/i.exec(s.trim());
  if (m) { const n = MIXED.test(m[1]!) ? feetInches(m[1]!) : typedNumber(m[1]!), u = UNIT_MM[m[2]!.toLowerCase()]!; return n === null ? null : u === MM_PER_INCH ? fromInch(n) : n * u; } // (a mixed number before a unit is one and a half of it: `1 1/2 in` was read as 11/2, `in_4151`)
  const v = typedNumber(s);
  return v === null ? null : lengthIn(v);
};
/** `typedLength` with the noise of the conversion cleaned off (to a millionth of a millimetre): a size the app itself put in a box in inches reads back as the same millimetres, so 8 mm stays on 8 mm's side of a table's limit. */
export const typedLengthClean = (s: string): number | null => { const mm = typedLength(s); return mm === null ? null : Math.round(mm * 1e6) / 1e6 + 0; };
/** The text of a length box without the unit after it, whole or half typed (`m`, `mm`, `c`, `cm`, `i`, `in`, `"`): what is left is a number's text. */
export const withoutUnit = (s: string): string => s.replace(/\s*(mm|cm|m|c|in|i|")$/i, "");
/** What a length box says after a key: as `appendTyped`, and the letters of a unit after the number; once a unit stands there only Backspace is taken. Null when the key is not taken. */
export function appendLength(cur: string, key: string): string | null {
  if (key === "Backspace") return cur.slice(0, -1);
  const num = withoutUnit(cur), unit = cur.slice(num.length).trim().toLowerCase();
  if (key === "'") return unit === "" && /[0-9.]$/.test(cur) && !cur.includes("'") ? cur + key : null; // (the foot mark: `5'`, then `-3` or `3`)
  if (key === " ") return unit === "" && /[0-9']$/.test(cur) ? cur + key : null; // (a mixed number, or feet then inches: `1 1/2`, `5' 3`; typed by the keys it made 11/2 and 16 inches, `in_4151`)
  if (/^[A-Za-z"]$/.test(key)) return /[0-9.)] ?$/.test(num) && ["m", "mm", "c", "cm", "i", "in", '"'].includes(unit + key.toLowerCase()) ? cur + key.toLowerCase() : null;
  return unit !== "" ? null : appendTyped(cur, key);
}

// ---- the sentences of the app, in inches (`dec_settings_page`, `in_3488` answer 8) ----
// Messages, hints, tooltips and lines about a model are written by the app in millimetres ("2.5 mm"); in inches the page turns the lengths in them as it shows them (`ui/translate.ts`), so no sentence has two units.
/** Words the person named (a body, a material): never turned, even where they hold "mm". */
export const asTyped = new Set<string>();
const NUM = "-?\\d+(?:[.,]\\d+)?";
const JOIN = "(?:\\s?(?:,|×|x|to|and|or|±|–|à|bis|a|até|〜|~|至|到)\\s?)";
/** "5 mm", "from 1 to 5 mm", "10 × 20 × 3 mm". A number glued to its unit ("40mm") is one to be typed as written, and is left. */
const RANGE = new RegExp(`(?<![A-Za-z\\d_.,])((?:${NUM}${JOIN})*${NUM})\\s(mm³|mm²|mm/min|mm)(?![A-Za-z²³])`, "g");
const MODULE = new RegExp(`\\b([Mm]odule )(${NUM})(?![\\d]| ?mm| ?in\\b| ?°)`, "g");
/** "mm" said with no number before it: "mm across the shaft", "(mm)", "the diameter, mm.", "in mm". */
const BARE_MM = /(?:^mm(?=[:;,]| [a-z])|(?<=\()mm|(?<=, )mm(?!, (?:cm|in)\b| cm)|(?<= or )mm(?= )|(?<=\bdiameter )mm)(?![A-Za-z²³])/g;
const bare = (text: string): boolean => text.search(BARE_MM) >= 0 || /\bin mm\b/.test(text);
/** The usual sizes such a hint gives with no unit of their own: "(6 if left)", "0: 0.45", "at least 3"; not a share ("0.3 of the bore", "0.04, 0.03 or 0.04 of the bore") or a count of times. */
const END = "(?![\\d]|[.,]\\d| of\\b| times| ?°| ?%| ?mm| ?in\\b)";
const BARE_SIZE = new RegExp(`(?:(?<=\\b0: |\\bat least |\\bat most |\\bless |\\bbore over |\\()${NUM}(?! *(?:(?:,|or|and|to) *${NUM} *)+of\\b)${END}|${NUM}(?= if left| is a loose fit))`, "g");
/** Numbers that are millimetres with no unit after them, in a sentence that says millimetres elsewhere: Honda's figures, a usual range, a DIN 6885 key's width and depth, a list of modules, and what a message leaves bare. */
const UNSAID_SIZE = new RegExp(`(?<![\\d.,])(?:${[
  `(?<=\\bHonda |\\bHonda's |\\bHonda ${NUM} to )${NUM}${END}`, // i18n:ok a pattern
  `(?<=\\(${NUM} to )${NUM}(?= is usual)`,
  `(?<=\\bkey is )${NUM}(?= wide)`, `(?<=\\bkeyway )${NUM}(?= deep\\b)`,
  `(?<=\\bbore )${NUM}(?= wide)`, `(?<=\\bto ${NUM} mm )${NUM}(?=[,.](?!\\d))`,
  `(?<=\\bCommon: (?:${NUM}, )*)${NUM}(?![\\d]|[.,]\\d)`,
  `(?<=\\bmm, near (?:${NUM}, )*)${NUM}(?![\\d]|[.,]\\d)`,
  `(?<=\\(the pitch radius is )${NUM}(?=\\))`, `(?<=\\bmm across, the cage )${NUM}(?![\\d]|[.,]\\d)`,
  `${NUM}(?= outside the outer\\b| across corners\\b)`, // i18n:ok a pattern
].join("|")})`, "g");
/** The words for millimetres that the translations write after a number. */
const MM_WORD = "(?:mm³|mm²|mm/min|mm(?![A-Za-z²³])|मिमी|মিমি|มม\\.|毫米|公厘|ミリ|밀리)";
const INCH_UNIT: Record<string, [number, string]> = { "mm³": [MM_PER_INCH ** 3, "in³"], "mm²": [MM_PER_INCH ** 2, "in²"], "mm/min": [MM_PER_INCH, "in/min"], mm: [MM_PER_INCH, "in"] };
/** A number of a sentence in inches: the Decimals choice (Standard: four), and never so few places that a small size reads 0; six at most. */
function inchNumber(text: string, per: number): string {
  const v = Number(text.replace(",", ".")) / per, places = decimals.places ?? 4;
  return toPlaces(v, v === 0 ? places : Math.min(6, Math.max(places, 1 - Math.floor(Math.log10(Math.abs(v))))));
}
/** A length in a sentence in inches, without the unit; in a fraction format it carries its inch mark (a size under the smallest fraction stays a decimal). */
const inchLength = (text: string): string => {
  const mm = Number(text.replace(",", "."));
  return marked() && Math.abs(mm) >= MM_PER_INCH / lengthFormat.denom ? fractionText(mm / MM_PER_INCH, lengthFormat.denom, lengthFormat.kind === "feet") : inchNumber(text, MM_PER_INCH);
};
const numbersIn = new RegExp(NUM, "g");
/** The sizes of an English sentence that have no unit after them (none in a sentence that says no millimetres). */
function unsaidSizes(english: string): RegExpMatchArray[] {
  const said = bare(english);
  if (!said && english.search(RANGE) < 0) return [];
  return [...english.matchAll(UNSAID_SIZE), ...(said ? [...english.matchAll(BARE_SIZE)] : [])];
}
function turnEnglish(text: string): string {
  const t = text.replace(/ \(-?[\d.]+ cm³\)/g, "");
  // (every change is found in the sentence as written and made at once, so no number is turned twice)
  const edits: [number, number, string][] = [];
  const edit = (at: number, length: number, said: string): void => { if (!edits.some(([a, b]) => at < b && at + length > a)) edits.push([at, at + length, said]); };
  for (const m of t.matchAll(RANGE)) {
    const unit = m[2]!, [per, name] = INCH_UNIT[unit]!;
    const said = m[1]!.replace(numbersIn, (n) => (unit === "mm" ? inchLength(n) : inchNumber(n, per)));
    edit(m.index, m[0].length, unit === "mm" && said.endsWith('"') ? said : `${said} ${name}`);
  }
  for (const m of t.matchAll(MODULE)) { const said = inchLength(m[2]!); edit(m.index, m[0].length, `${m[1]}${said}${said.endsWith('"') ? "" : " in"}`); }
  for (const m of unsaidSizes(t)) edit(m.index!, m[0].length, inchLength(m[0]));
  if (bare(t)) {
    for (const m of t.matchAll(/\bin mm\b/g)) edit(m.index, m[0].length, "in inches"); // i18n:ok the English page only: a translation keeps its own words and has its unit word replaced
    for (const m of t.matchAll(BARE_MM)) edit(m.index, m[0].length, "in");
  }
  return edits.sort((a, b) => b[0] - a[0]).reduce((out, [a, b, said]) => out.slice(0, a) + said + out.slice(b), t);
}
/** The translation of a sentence, turned by what the English says: a translation joins a range with its own words, so the numbers that are lengths are read off the English. */
function turnTranslated(english: string, shown: string): string {
  const lengths = new Map<string, { said: string; count: number }>();
  const note = (n: string, said: string): void => { const k = n.replace(",", "."); const had = lengths.get(k); if (had) had.count++; else lengths.set(k, { said, count: 1 }); };
  let any = false;
  for (const m of english.matchAll(RANGE)) { any = true; const unit = m[2]!; for (const n of m[1]!.match(numbersIn)!) note(n, unit === "mm" ? inchLength(n) : inchNumber(n, INCH_UNIT[unit]![0])); }
  for (const m of english.matchAll(MODULE)) { any = true; note(m[2]!, inchLength(m[2]!)); }
  const unsaid = bare(english);
  for (const m of unsaidSizes(english)) note(m[0], inchLength(m[0]));
  if (!any && !unsaid) return shown;
  const total = new Map<string, number>();
  for (const n of english.match(numbersIn) ?? []) total.set(n.replace(",", "."), (total.get(n.replace(",", ".")) ?? 0) + 1);
  let t = shown.replace(/ \(-?[\d.]+ cm³\)/g, "").replace(new RegExp(`(?<![A-Za-z\\d_.,])${NUM}(?![\\d]|[.,]\\d)`, "g"), (n: string, at: number, all: string) => {
    const k = n.replace(",", "."), l = lengths.get(k);
    // a number that is also a count in the sentence is a length only where its unit follows
    return l && (l.count >= (total.get(k) ?? 0) || new RegExp(`^\\s?${MM_WORD}`).test(all.slice(at + n.length))) ? l.said : n;
  });
  t = t.replace(new RegExp(`(?<![A-Za-z])${MM_WORD}`, "g"), (u) => INCH_UNIT[u]?.[1] ?? "in");
  return t.replace(/" in\b/g, '"');
}
/** A sentence as the page shows it while inches are in use: `english` as the app wrote it, `shown` as it is to be drawn (the same, or its translation). In millimetres it is `shown`. */
export function unitsSaid(english: string, shown: string = english): string {
  if (units.system !== "in" || !/mm|[Mm]odule/.test(english)) return shown;
  const kept = [...asTyped].filter((w) => english.includes(w) || shown.includes(w)).sort((a, b) => b.length - a.length);
  const hide = (s: string): string => kept.reduce((t, w, i) => t.split(w).join(`\u0001${String.fromCharCode(65 + i)}\u0001`), s);
  const out = english === shown ? turnEnglish(hide(english)) : turnTranslated(hide(english), hide(shown));
  return kept.reduce((t, w, i) => t.split(`\u0001${String.fromCharCode(65 + i)}\u0001`).join(w), out);
}
