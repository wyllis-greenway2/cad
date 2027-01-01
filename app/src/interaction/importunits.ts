// What units a file to import says it is in, when it says (`in_2664`): read from the bytes, so the import dialog can open with the right units already chosen. A format that has no units of its own
// (STL, OBJ, BREP) gives null. Pure: bytes in, a unit out.
export type Unit = "mm" | "cm" | "in" | "m";
export const UNIT_NAMES: Record<Unit, string> = { mm: "millimetres", cm: "centimetres", in: "inches", m: "metres" };
export const UNIT_IN_MM: Record<Unit, number> = { mm: 1, cm: 10, in: 25.4, m: 1000 };
const HEAD = 400_000; // (the units stand near the top of every file that has them)
const latin = (b: Uint8Array): string => new TextDecoder("latin1").decode(b.subarray(0, HEAD));

function stepUnits(t: string): Unit | null {
  if (/CONVERSION_BASED_UNIT\(\s*'(INCH|IN)'/i.test(t)) return "in"; // (first: an inch file also has a millimetre line, the base its inch is stated in, `in_4151`)
  const m = /LENGTH_UNIT\(\)[^;]*?SI_UNIT\(\s*(\.(MILLI|CENTI|KILO|MICRO)\.|\$)\s*,\s*\.METRE\.\s*\)/i.exec(t);
  if (m) return m[2]?.toUpperCase() === "MILLI" ? "mm" : m[2]?.toUpperCase() === "CENTI" ? "cm" : m[2] ? null : "m";
  return null;
}
/** The units flag of an IGES global section (its 14th parameter): 1 inches, 2 millimetres, 6 metres, 10 centimetres. */
function igesUnits(t: string): Unit | null {
  const g = t.split(/\r?\n/).filter((l) => l[72] === "G").map((l) => l.slice(0, 72)).join("");
  if (!g) return null;
  const fields: string[] = [];
  let sep = ",", i = 0;
  // the first two parameters say the separators (`1H,` and `1H;`), then each parameter ends at the separator; a Hollerith string (`nHtext`) is skipped over by its length
  if (g.startsWith("1H")) { sep = g[2]!; i = 3; }
  let cur = "";
  while (i < g.length && fields.length < 16) {
    const h = /^(\d+)H/.exec(g.slice(i));
    if (cur === "" && h) { const n = Number(h[1]); cur = g.slice(i, i + h[0].length + n); i += h[0].length + n; continue; }
    const ch = g[i++]!;
    if (ch === sep) { fields.push(cur.trim()); cur = ""; } else cur += ch;
  }
  // (fields[0] is parameter 1, the delimiter; the units flag is parameter 14, so index 13)
  const flag = Number(fields[13]);
  return flag === 1 ? "in" : flag === 2 ? "mm" : flag === 6 ? "m" : flag === 10 ? "cm" : null;
}
function dxfUnits(t: string): Unit | null {
  const m = /\$INSUNITS\s*\r?\n\s*70\s*\r?\n\s*(\d+)/.exec(t);
  const code = m ? Number(m[1]) : 0;
  return code === 1 ? "in" : code === 4 ? "mm" : code === 5 ? "cm" : code === 6 ? "m" : null;
}
function svgUnits(t: string): Unit | null {
  const m = /<svg[^>]*\swidth\s*=\s*"[\d.]+\s*(mm|cm|in)"/i.exec(t);
  return m ? (m[1]!.toLowerCase() as Unit) : null;
}
/** The units the file says its numbers are in, or null when it says nothing (or says something this does not read). `kind` is `KIND_OF`'s answer. */
export function detectUnits(kind: string | null, bytes: Uint8Array): Unit | null {
  if (!kind) return null;
  const t = latin(bytes);
  if (kind === "step") return stepUnits(t);
  if (kind === "iges") return igesUnits(t);
  if (kind === "dxf") return dxfUnits(t);
  if (kind === "svg") return svgUnits(t);
  return null;
}
