// A DRAWING AS A DXF (`dec_drawings`, `in_2717`): one sheet as the plain-text exchange format the CAD and CNC programs read (the oldest version everything opens, R12), in millimetres: the lines, circles and arcs of the
// sheet's operations (`sheetops.ts`), each on a layer (BORDER, VISIBLE, HIDDEN, TEXT, DIM), and its words. The hidden lines are on a layer with a dashed line type. Pure data in, text out.
import type { Layer, Op } from "./sheetops.ts";

const LAYERS: Record<Layer, { colour: number; type: string }> = { border: { colour: 7, type: "CONTINUOUS" }, visible: { colour: 7, type: "CONTINUOUS" }, hidden: { colour: 8, type: "DASHED" }, text: { colour: 7, type: "CONTINUOUS" }, dim: { colour: 4, type: "CONTINUOUS" } };
const NAME: Record<Layer, string> = { border: "BORDER", visible: "VISIBLE", hidden: "HIDDEN", text: "TEXT", dim: "DIM" };
const num = (v: number): string => (Math.round(v * 10000) / 10000).toString();
/** A word in the DXF's own codes: the diameter, degree and plus-minus signs have theirs, any other letter is written by its number (`\U+XXXX`, the old versions' way to carry every script, `in_3324`: whether it is drawn depends on the reading program's font); a letter past the first 65536 is a question mark. */
const word = (t: string): string => { let out = ""; for (const ch of t) out += ch === "Ø" ? "%%c" : ch === "°" ? "%%d" : ch === "±" ? "%%p" : ch >= " " && ch <= "~" ? ch : ch === "×" ? "x" : ch === "·" ? "." : ch > "~" && ch.length === 1 && ch >= "\u00a0" ? `\\U+${ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}` : "?"; return out; };

export function dxfOf(ops: readonly Op[]): string {
  const g: string[] = [];
  const put = (code: number, value: string | number): void => { g.push(String(code), String(value)); };
  put(0, "SECTION"); put(2, "HEADER"); put(9, "$ACADVER"); put(1, "AC1009"); put(0, "ENDSEC");
  put(0, "SECTION"); put(2, "TABLES");
  put(0, "TABLE"); put(2, "LTYPE"); put(70, 2);
  put(0, "LTYPE"); put(2, "CONTINUOUS"); put(70, 0); put(3, "Solid line"); put(72, 65); put(73, 0); put(40, 0);
  put(0, "LTYPE"); put(2, "DASHED"); put(70, 0); put(3, "Dashed"); put(72, 65); put(73, 2); put(40, 4.2); put(49, 3); put(49, -1.2);
  put(0, "ENDTAB");
  put(0, "TABLE"); put(2, "LAYER"); put(70, 5);
  for (const [k, v] of Object.entries(LAYERS)) { put(0, "LAYER"); put(2, NAME[k as Layer]); put(70, 0); put(62, v.colour); put(6, v.type); }
  put(0, "ENDTAB"); put(0, "ENDSEC");
  put(0, "SECTION"); put(2, "ENTITIES");
  const line = (layer: Layer, a: readonly [number, number], b: readonly [number, number]): void => { put(0, "LINE"); put(8, NAME[layer]); put(10, num(a[0])); put(20, num(a[1])); put(30, 0); put(11, num(b[0])); put(21, num(b[1])); put(31, 0); };
  for (const o of ops) {
    if (o.k === "line") line(o.layer, o.a, o.b);
    else if (o.k === "poly") for (let i = 1; i < o.pts.length; i++) line(o.layer, o.pts[i - 1]!, o.pts[i]!);
    else if (o.k === "circle") { put(0, "CIRCLE"); put(8, NAME[o.layer]); put(10, num(o.c[0])); put(20, num(o.c[1])); put(30, 0); put(40, num(o.r)); }
    else if (o.k === "arc") { put(0, "ARC"); put(8, NAME[o.layer]); put(10, num(o.c[0])); put(20, num(o.c[1])); put(30, 0); put(40, num(o.r)); put(50, num(((o.a0 % 360) + 360) % 360)); put(51, num(((o.a1 % 360) + 360) % 360)); }
    else if (o.k === "dot") continue; // (a mark of the page only)
    else if (o.k === "fill") for (let i = 0; i < o.pts.length; i++) line(o.layer, o.pts[i]!, o.pts[(i + 1) % o.pts.length]!); // (an arrow's tip is its outline: a closed figure of lines)
    else {
      put(0, "TEXT"); put(8, NAME[o.layer]); put(10, num(o.at[0])); put(20, num(o.at[1])); put(30, 0); put(40, num(o.size)); put(1, word(o.text));
      if (o.rot) put(50, num(o.rot));
      if (o.anchor !== "start") { put(72, o.anchor === "middle" ? 1 : 2); put(11, num(o.at[0])); put(21, num(o.at[1])); put(31, 0); }
    }
  }
  put(0, "ENDSEC"); put(0, "EOF");
  return g.join("\n") + "\n";
}
