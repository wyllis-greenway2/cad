// The number system lengths are shown and typed in (`dec_settings_page`, `in_661`). The model is always millimetres, exactly: only what the person reads and types is converted, here and nowhere else.
import { appendTyped, placesText, boxText, typedNumber, toPlaces } from "./numbers.ts";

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
export const lengthIn = (v: number): number => (units.system === "in" ? v * MM_PER_INCH : v);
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
export const lengthExactText = (mm: number): string => toPlaces(lengthOut(mm), 9);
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
/** The units a length may carry after its number, as the model's millimetres (`in_2578`; read in every length box, not only a dimension's, `in_2691` question 11 a). */
const UNIT_MM: Record<string, number> = { mm: 1, cm: 10, m: 1000, in: MM_PER_INCH, '"': MM_PER_INCH };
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
  if (/'/.test(s) || /^-?\s*\d+\s+\d+\s*\/\s*\d+\s*"?$/.test(s.trim())) { const inch = feetInches(s); return inch === null ? null : inch * MM_PER_INCH; } // (`5'-3 1/2"`, `5'`, `1 3/8`: always inches, whatever the system, `dec_length_formats`)
  const m = /^(.*?)\s*(mm|cm|m|in|")$/i.exec(s.trim());
  if (m) { const n = typedNumber(m[1]!); return n === null ? null : n * UNIT_MM[m[2]!.toLowerCase()]!; }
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
  if (/^[A-Za-z"]$/.test(key)) return /[0-9.)]$/.test(num) && ["m", "mm", "c", "cm", "i", "in", '"'].includes(unit + key.toLowerCase()) ? cur + key.toLowerCase() : null;
  return unit !== "" ? null : appendTyped(cur, key);
}
