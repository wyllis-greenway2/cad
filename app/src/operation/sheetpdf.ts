// A DRAWING AS A PDF (`dec_drawings`, `in_2717`): the sheets of a drawing, one page each at the sheet's real size, written by hand from the sheet's operations (`sheetops.ts`), with no library: lines, circles, arcs and
// words in the standard Helvetica (the words of a sheet are short and Latin). The lines are vectors, so it prints sharp at any size. Pure data in, bytes out.
import type { Op } from "./sheetops.ts";
import { SHEET } from "../shared/style.ts";

const PT = 72 / 25.4; // (points to a millimetre)
const f = (v: number): string => (Math.round(v * 1000) / 1000).toString();
/** Helvetica's widths for the characters 32 to 126, in thousandths of the size (its published metrics): for the words that are centred or end at a point. */
const WIDTHS = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const widthOf = (t: string, size: number): number => { let w = 0; for (const ch of t) { const c = ch.codePointAt(0)!; w += c >= 32 && c <= 126 ? WIDTHS[c - 32]! : c === 0xd8 ? 778 : 556; } return (w * size) / 1000; };
/** A word as the bytes the PDF's own text encoding (WinAnsi, the same as Latin-1 for these) reads, escaped; what it cannot hold is a question mark. */
const textBytes = (t: string): string => { let out = ""; for (const ch of t) { const c = ch.codePointAt(0)!; const b = c < 256 && c >= 32 ? ch : "?"; out += b === "(" || b === ")" || b === "\\" ? "\\" + b : b; } return out; };
const hex = (c: string | undefined): string => { const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c ?? SHEET.inkFull); let h = m ? m[1]! : SHEET.inkFull.slice(1); if (h.length === 3) h = [...h].map((x) => x + x).join(""); return [0, 2, 4].map((i) => f(parseInt(h.slice(i, i + 2), 16) / 255)).join(" "); };
const arcPoints = (c: [number, number], r: number, a0: number, a1: number): [number, number][] => {
  let span = a1 - a0; while (span < 0) span += 360; if (span === 0) span = 360;
  const k = Math.max(4, Math.ceil(span / 4));
  return Array.from({ length: k + 1 }, (_, i) => { const a = ((a0 + (span * i) / k) * Math.PI) / 180; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)] as [number, number]; });
};

/** The content of one page: every operation in points (the sheet's y runs up, as a page's does). */
function contentOf(ops: readonly Op[]): string {
  const out: string[] = ["q 1 J 1 j"];
  const path = (pts: readonly [number, number][], close = false): string => pts.map((p, i) => `${f(p[0] * PT)} ${f(p[1] * PT)} ${i ? "l" : "m"}`).join(" ") + (close ? " h" : "");
  for (const o of ops) {
    if (o.k === "text") {
      const w = widthOf(o.text, o.size), dx = o.anchor === "middle" ? -w / 2 : o.anchor === "end" ? -w : 0;
      const rad = ((o.rot ?? 0) * Math.PI) / 180, [c, s] = [Math.cos(rad), Math.sin(rad)];
      out.push(`BT ${hex(o.color)} rg /F1 ${f(o.size * PT)} Tf ${f(c)} ${f(s)} ${f(-s)} ${f(c)} ${f((o.at[0] + dx * c) * PT)} ${f((o.at[1] + dx * s) * PT)} Tm (${textBytes(o.text)}) Tj ET`);
      continue;
    }
    if (o.k === "dot") { out.push(`${hex(o.color)} rg ${path(arcPoints(o.c, o.r, 0, 360), true)} f`); continue; }
    if (o.k === "fill") { out.push(`${hex(o.color)} rg ${path(o.pts, true)} f`); continue; }
    out.push(`${hex(o.color)} RG ${f(o.w * PT)} w ${o.dash ? `[${f(o.dash[0] * PT)} ${f(o.dash[1] * PT)}] 0 d` : "[] 0 d"}`);
    if (o.k === "line") out.push(path([o.a, o.b]) + " S");
    else if (o.k === "poly") out.push(path(o.pts) + " S");
    else if (o.k === "circle") out.push(path(arcPoints(o.c, o.r, 0, 360), true) + " S");
    else out.push(path(arcPoints(o.c, o.r, o.a0, o.a1)) + " S");
  }
  out.push("Q");
  return out.join("\n");
}

export interface PdfPage { /** the sheet's width and height, millimetres */ size: [number, number]; ops: readonly Op[] }
/** The pages as a PDF file (version 1.4). */
export function pdfOf(pages: readonly PdfPage[], title = "Drawing"): Uint8Array {
  const objs: string[] = [];
  const add = (body: string): number => { objs.push(body); return objs.length; };
  const catalog = add("<< /Type /Catalog /Pages 2 0 R >>"); // (object 1)
  add(""); // (object 2: the page tree, filled in below)
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const info = add(`<< /Title (${textBytes(title)}) /Producer (CAD) >>`);
  const kids: number[] = [];
  for (const pg of pages) {
    const content = contentOf(pg.ops);
    const stream = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(pg.size[0] * PT)} ${f(pg.size[1] * PT)}] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${stream} 0 R >>`));
  }
  objs[1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] >>`;
  let text = "%PDF-1.4\n";
  const at: number[] = [];
  objs.forEach((b, i) => { at.push(text.length); text += `${i + 1} 0 obj\n${b}\nendobj\n`; });
  const xref = text.length;
  text += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 255; // (every character is one byte: Latin-1)
  return bytes;
}
