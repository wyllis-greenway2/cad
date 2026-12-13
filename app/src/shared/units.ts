// The number system lengths are shown and typed in (`dec_settings_page`, `in_661`). The model is always millimetres, exactly: only what the person reads and types is converted, here and nowhere else.
import { appendTyped, placesText, boxText, typedNumber } from "./numbers.ts";

export type NumberSystem = "mm" | "in";
const MM_PER_INCH = 25.4;
/** The system in use (the settings page changes it; the choice is kept). */
export const units: { system: NumberSystem } = { system: "mm" };

/** A length of the model (mm) as the number to show. */
export const lengthOut = (mm: number): number => (units.system === "in" ? mm / MM_PER_INCH : mm);
/** A length the person typed, in the system in use, as the model's millimetres. */
export const lengthIn = (v: number): number => (units.system === "in" ? v * MM_PER_INCH : v);
/** The places a length has while the Decimals choice is Standard: two in mm, four in inches (a hundredth of an inch is a quarter of a millimetre). */
const usualPlaces = (): number => (units.system === "in" ? 4 : 2);
/** A length of the model as text, in the number system in use and at the places of the Decimals choice (`dec_feature_tolerances_decimals`); Standard is two places in mm, four in inches. */
export const lengthText = (mm: number): string => placesText(lengthOut(mm), usualPlaces());
/** A length as the text of a box that is read back: as `lengthText`, and never coarser than Standard (see `boxText`). */
export const lengthBoxText = (mm: number): string => boxText(lengthOut(mm), usualPlaces());
/**
 * A value the app sets itself or a limit it states (the Clearance steps, the least size a figure or a fillet can be, the most an edge can take): as `lengthText`, and never coarser than Standard. These are not
 * measurements to be read at a glance: with fewer places 0.1, 0.2 and 0.3 mm would all read "0 mm", and "under 0.05 mm" would read "under 0 mm". More places chosen are shown.
 */
export const lengthSetText = (mm: number): string => lengthBoxText(mm);
/** `lengthSetText` with its unit after it. */
export const lengthSetWithUnit = (mm: number): string => `${lengthSetText(mm)} ${unitName("mm")}`;
/** A length said roughly in a note ("about 12.3 mm apart"): one place fewer than `lengthText` while the Decimals choice is Standard (one in mm, three in inches), and the places chosen otherwise. */
export const roughLengthText = (mm: number): string => placesText(lengthOut(mm), usualPlaces() - 1);
/** `roughLengthText` with its unit after it. */
export const roughLength = (mm: number): string => `${roughLengthText(mm)} ${unitName("mm")}`;
/** A length with its unit after it, as a sentence says it: "12.5 mm", "0.4921 in". */
export const lengthWithUnit = (mm: number): string => `${lengthText(mm)} ${unitName("mm")}`;
/** The name of a unit as shown: "mm" is "in" while inches are in use; angles and counts are as they are. */
export const unitName = (unit: string): string => (units.system === "in" ? (unit === "mm" ? "in" : unit === "mm²" ? "in²" : unit) : unit);
/** An area of the model (mm²) as text: square inches in inches, at the places of a length. */
export const areaText = (mm2: number): string => placesText(units.system === "in" ? mm2 / (MM_PER_INCH * MM_PER_INCH) : mm2, usualPlaces());
/** The units a length may carry after its number, as the model's millimetres (`in_2578`; read in every length box, not only a dimension's, `in_2691` question 11 a). */
const UNIT_MM: Record<string, number> = { mm: 1, cm: 10, m: 1000, in: MM_PER_INCH, '"': MM_PER_INCH };
/**
 * A number typed for a length as the model's millimetres: a plain number is in the system in use, one with a unit after it (`2in`, `20 mm`, `1cm`, `3"`) is in that unit whatever the system; null while it is not a number
 * yet (see `typedNumber`). `1in` typed for a push, a chamfer or a drawn side was 1 mm without a word (`in_2689`, `precise-units-dropped-in-tool-fields`).
 */
export const typedLength = (s: string): number | null => {
  const m = /^(.*?)\s*(mm|cm|m|in|")$/i.exec(s.trim());
  if (m) { const n = typedNumber(m[1]!); return n === null ? null : n * UNIT_MM[m[2]!.toLowerCase()]!; }
  const v = typedNumber(s);
  return v === null ? null : lengthIn(v);
};
/** The text of a length box without the unit after it, whole or half typed (`m`, `mm`, `c`, `cm`, `i`, `in`, `"`): what is left is a number's text. */
export const withoutUnit = (s: string): string => s.replace(/\s*(mm|cm|m|c|in|i|")$/i, "");
/** What a length box says after a key: as `appendTyped`, and the letters of a unit after the number; once a unit stands there only Backspace is taken. Null when the key is not taken. */
export function appendLength(cur: string, key: string): string | null {
  if (key === "Backspace") return cur.slice(0, -1);
  const num = withoutUnit(cur), unit = cur.slice(num.length).trim().toLowerCase();
  if (/^[A-Za-z"]$/.test(key)) return /[0-9.)]$/.test(num) && ["m", "mm", "c", "cm", "i", "in", '"'].includes(unit + key.toLowerCase()) ? cur + key.toLowerCase() : null;
  return unit !== "" ? null : appendTyped(cur, key);
}
