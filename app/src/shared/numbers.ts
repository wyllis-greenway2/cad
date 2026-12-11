// Small number helpers that more than one layer needs (one copy each, `in_282`).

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
export const typingText = (s: string): boolean => /^[0-9.,+\-*/() ]*$/.test(s);
/** A number as shown to the person: rounded to two places, no trailing zeros. */
export const roundedText = (v: number): string => String(Math.round(v * 100) / 100);
