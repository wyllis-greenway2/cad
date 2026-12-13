// The number system lengths are shown and typed in (`dec_settings_page`, `in_661`). The model is always millimetres, exactly: only what the person reads and types is converted, here and nowhere else.
import { appendTyped, roundedText, typedNumber } from "./numbers.ts";

export type NumberSystem = "mm" | "in";
const MM_PER_INCH = 25.4;
/** The system in use (the settings page changes it; the choice is kept). */
export const units: { system: NumberSystem } = { system: "mm" };

/** A length of the model (mm) as the number to show. */
export const lengthOut = (mm: number): number => (units.system === "in" ? mm / MM_PER_INCH : mm);
/** A length the person typed, in the system in use, as the model's millimetres. */
export const lengthIn = (v: number): number => (units.system === "in" ? v * MM_PER_INCH : v);
/** A length of the model as text: two places in mm, four in inches (a hundredth of an inch is a quarter of a millimetre). */
export const lengthText = (mm: number): string => (units.system === "in" ? String(Math.round((mm / MM_PER_INCH) * 1e4) / 1e4) : roundedText(mm));
/** The name of a unit as shown: "mm" is "in" while inches are in use; angles and counts are as they are. */
export const unitName = (unit: string): string => (units.system === "in" ? (unit === "mm" ? "in" : unit === "mm²" ? "in²" : unit) : unit);
/** An area of the model (mm²) as text: square inches are four places in inches, as for a length. */
export const areaText = (mm2: number): string => (units.system === "in" ? String(Math.round((mm2 / (MM_PER_INCH * MM_PER_INCH)) * 1e4) / 1e4) : roundedText(mm2));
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
