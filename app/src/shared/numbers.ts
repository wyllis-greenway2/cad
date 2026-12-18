// Small number helpers that more than one layer needs (one copy each, `in_282`).
import { language } from "./i18n.ts";

/**
 * The decimal mark (`dec_number_marks`, `in_3063`): the point or the comma a number is SHOWN with. Auto follows the language chosen (a comma for the languages that write one), Point and Comma are the person's own choice.
 * Only what is shown changes: files, exports and the model keep the point, and typing reads both (`typedNumber`).
 */
export type MarkChoice = "auto" | "point" | "comma";
export const decimalMark: { choice: MarkChoice } = { choice: "auto" };
const COMMA_LANGUAGES: ReadonlySet<string> = new Set(["es", "fr", "de", "pt", "it", "nl", "pl", "tr", "id", "vi", "sv", "da", "fi", "cs"]);
export const markNow = (): "." | "," => (decimalMark.choice === "comma" || (decimalMark.choice === "auto" && COMMA_LANGUAGES.has(language.code)) ? "," : ".");
export const markToText = (c: MarkChoice): string => c;
export const markFromText = (t: string | null): MarkChoice => (t === "point" || t === "comma" ? t : "auto");
/** A number already written with a point (`12.5`) written with the mark in use (`12,5`); every number in the text is changed, and text with none is as it was. */
export const withMark = (s: string): string => (markNow() === "," ? s.replace(/(\d)\.(\d)/g, "$1,$2") : s);

/** The value of typed arithmetic: `10+5`, `20*2`, `1/2`, `(3+4)*2`, a decimal comma as `12,5`; null when it is not a whole sum yet (`10/`, `(3`) or not arithmetic at all. */
export function arithmetic(text: string): number | null {
  const src = text.replace(/,/g, ".").replace(/\s+/g, "");
  if (!/^[0-9.+\-*/()]+$/.test(src)) return null;
  let i = 0;
  const fail = Symbol("bad");
  const primary = (): number => {
    if (src[i] === "(") { i++; const v = sum(); if (src[i] !== ")") throw fail; i++; return v; }
    const m = /^(\d+\.?\d*|\.\d+)/.exec(src.slice(i));
    if (!m) throw fail;
    i += m[0].length;
    return Number(m[0]);
  };
  const unary = (): number => { if (src[i] === "-") { i++; return -unary(); } if (src[i] === "+") { i++; return unary(); } return primary(); };
  const product = (): number => { let a = unary(); while (src[i] === "*" || src[i] === "/") { const o = src[i++]; const b = unary(); a = o === "*" ? a * b : a / b; } return a; };
  const sum = (): number => { let a = product(); while (src[i] === "+" || src[i] === "-") { const o = src[i++]; const b = product(); a = o === "+" ? a + b : a - b; } return a; };
  try { const v = sum(); return i === src.length && Number.isFinite(v) ? v : null; } catch (e) { if (e === fail) return null; throw e; }
}
/** The number typed into a field, or null while it is not one yet (empty, a lone minus or a lone point, a sum that is not finished). A decimal comma and simple arithmetic are read (`12,5`, `10+5`, `20*2`). */
export const typedNumber = (s: string): number | null => {
  const v = Number(s);
  if (s !== "" && s !== "-" && s !== "." && Number.isFinite(v)) return v;
  return /[,+\-*/()]/.test(s.slice(1)) || /^[(,]/.test(s) ? arithmetic(s) : null;
};
/** What a typed field says after a key: digits, one decimal point (or comma) in each number, `+ - * /` between numbers and brackets; null when the key is not for a number or would not make sense here (`+` first, two operators in a row, a second point). */
export function appendTyped(cur: string, key: string): string | null {
  if (key === "Backspace") return cur.slice(0, -1);
  const last = cur.slice(-1);
  const operator = (c: string): boolean => c === "+" || c === "-" || c === "*" || c === "/";
  if (/^[0-9]$/.test(key)) return cur + key;
  if (key === "." || key === ",") { const seg = cur.split(/[-+*/()]/).pop() ?? ""; return seg.includes(".") ? null : cur + (seg === "" ? "0." : "."); }
  if (key === "-") return last === "+" || last === "-" ? null : cur + key; // (first, after ( * or /: a minus sign; after a number: take away)
  if (key === "+" || key === "*" || key === "/") return cur !== "" && last !== "(" && !operator(last) ? cur + key : null;
  if (key === "(") return cur === "" || last === "(" || operator(last) ? cur + key : null;
  if (key === ")") { const open = (cur.match(/\(/g) ?? []).length - (cur.match(/\)/g) ?? []).length; return open > 0 && (/[0-9.)]/.test(last)) ? cur + key : null; }
  return null;
}
/** The text of a number box as it may stand while being typed or pasted (digits, a point or comma, `+ - * /` and brackets): anything else is refused. */
export const typingText = (s: string): boolean => /^[0-9.,+\-*/() ']*$/.test(s); // (the ' is a foot mark, `dec_length_formats`: a number box that is not a length reads no such text)
/** A number as shown to the person: rounded to two places, no trailing zeros. For a number that is neither a length nor an angle (a scale, a ratio, a count): those do not follow the Decimals choice. */
export const roundedText = (v: number): string => String(Math.round(v * 100) / 100);

/**
 * The Decimals choice of the settings page (`dec_feature_tolerances_decimals`, `in_2704`): how many decimal places a length or an angle is shown with. `null` is "Standard", what the app showed before the choice
 * existed: up to 2 places in millimetres, 4 in inches, 2 for an angle. Trailing zeros are never written. It changes what is read on the screen and nothing the model keeps.
 */
export const decimals: { places: number | null } = { places: null };
/** The choices offered, in the order shown; the most is 4 because the app's measurements are cleaned of arithmetic noise at 4 places before they are shown (`tape.ts`, `measure.ts`). */
export const DECIMAL_CHOICES: readonly (number | null)[] = [null, 0, 1, 2, 3, 4];
/** What is kept in the browser for the choice, and read back; anything else kept there is Standard. */
export const decimalsToText = (p: number | null): string => (p === null ? "standard" : String(p));
export const decimalsFromText = (t: string | null): number | null => { const n = t === null || t === "" ? NaN : Number(t); return DECIMAL_CHOICES.includes(n) ? n : null; };
export const toPlaces = (v: number, places: number): string => { const k = 10 ** places; return withMark(String(Math.round(v * k) / k + 0)); }; // (+ 0: a small negative that rounds to nothing is 0, not -0)
/** A number at the places chosen, `usual` places while the choice is Standard. Shown only: use `boxText` for text that is read back. */
export const placesText = (v: number, usual: number): string => toPlaces(v, decimals.places ?? usual);
/**
 * A number as the text of a box that is read back when the person presses Enter or changes another box: never coarser than the usual places, however few are chosen for showing. A box that opened at "13" for
 * 12.5 would make the size 13 by an Enter alone; so the Decimals choice may add places to a box and never takes them away.
 */
export const boxText = (v: number, usual: number): string => toPlaces(v, Math.max(decimals.places ?? usual, usual));
/** An angle in degrees as shown: two places unless the Decimals choice says otherwise. */
export const angleText = (deg: number): string => placesText(deg, 2);
/** An angle in degrees as the text of a box that is read back (see `boxText`). */
export const angleBoxText = (deg: number): string => boxText(deg, 2);

/**
 * How an angle is written (`dec_settings_more`, `in_3034`): decimal degrees, or degrees, minutes and seconds (`30°15'30"`). Only what is shown: a box that is read back stays in decimal degrees (as the length
 * boxes stay in decimals), and the model keeps every angle exactly.
 */
export const angleFormat: { kind: "decimal" | "dms" } = { kind: "decimal" };
/** An angle in degrees as degrees, minutes and seconds to the nearest second, the parts that are nothing left off the end (`30°`, `30°15'`, `30°0'30"`); the minus before all of it. */
export function dmsText(deg: number): string {
  const total = Math.round(Math.abs(deg) * 3600);
  if (total === 0) return "0°";
  const d = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return `${deg < 0 ? "-" : ""}${d}°${m || s ? `${m}'` : ""}${s ? `${s}"` : ""}`;
}
/** An angle as its number is shown: decimal at the Decimals choice, or all of `dmsText`, which has its degree sign (see `angleMark`). */
export const angleShown = (deg: number): string => (angleFormat.kind === "dms" ? dmsText(deg) : angleText(deg));
/** The sign to write after a shown angle: the degree sign, and none after degrees-minutes-seconds, which carry theirs. */
export const angleMark = (): string => (angleFormat.kind === "dms" ? "" : "°");
/** An angle with its degree sign, in whichever format. */
export const angleWithUnit = (deg: number): string => `${angleShown(deg)}${angleMark()}`;
export const angleFormatToText = (k: "decimal" | "dms"): string => k;
export const angleFormatFromText = (t: string | null): "decimal" | "dms" => (t === "dms" ? "dms" : "decimal");

/** A number at fixed places as part of a shown text (`${fx(x, 2)}`), with the mark in use; the places are kept (2.50). */
export const fx = (x: number, places: number): string => withMark(x.toFixed(places));
/** As `fx`, but a trailing zero is dropped (`+x.toFixed(2)`: 2.5). */
export const fxn = (x: number, places: number): string => withMark(String(+x.toFixed(places)));
