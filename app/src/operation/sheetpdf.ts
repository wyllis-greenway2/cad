// A DRAWING AS A PDF (`dec_drawings`, `in_2717`): the sheets of a drawing, one page each at the sheet's real size, written by hand from the sheet's operations (`sheetops.ts`), with no library: lines, circles, arcs and
// words in the standard Helvetica, or, for letters it does not have, as filled outlines: of the shipped DejaVu Sans (Czech, Polish, Turkish), or of the Noto fonts shaped by HarfBuzz (`pdfscripts.ts`: Chinese, Japanese,
// Korean, Hindi, Bengali, Thai, Vietnamese). The lines are vectors, so it prints sharp at any size. Pure data in, bytes out.
import type { Op } from "./sheetops.ts";
import { SHEET } from "../shared/style.ts";
import { DEJAVU_SANS } from "./fonts/dejavusans.ts";
import { contoursOf, type V2 } from "./textfont.ts";
import type { Shaper, Shaped } from "./pdfscripts.ts";

const PT = 72 / 25.4; // (points to a millimetre)
const f = (v: number): string => (Math.round(v * 1000) / 1000).toString();
/** Helvetica's widths for the characters 32 to 126, in thousandths of the size (its published metrics): for the words that are centred or end at a point. */
const WIDTHS = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const widthOf = (t: string, size: number): number => { let w = 0; for (const ch of t) { const c = ch.codePointAt(0)!; w += c >= 32 && c <= 126 ? WIDTHS[c - 32]! : c === 0xd8 ? 778 : 556; } return (w * size) / 1000; };
/** The characters WinAnsi keeps between 128 and 159 (elsewhere it is Latin-1), in order from 128; a space where it has none. */
const HIGH = "€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ";
/** A character's byte in the PDF's text encoding, or null when it has none. */
const winAnsi = (ch: string): number | null => { const c = ch.codePointAt(0)!; if (c >= 32 && c < 256) return c; const i = ch === " " ? -1 : HIGH.indexOf(ch); return i < 0 ? null : 128 + i; };
const glyphs: Readonly<Record<string, readonly [number, string]>> = DEJAVU_SANS.glyphs;
const inWinAnsi = (t: string): boolean => [...t].every((ch) => winAnsi(ch) !== null);
const inDejaVu = (t: string): boolean => [...t].every((ch) => Object.prototype.hasOwnProperty.call(glyphs, ch));
/** Whether a PDF can write this word with no font fetched: with Helvetica or as outlines of DejaVu Sans. With a shaper (`pdfscripts.ts`), the letters of its fonts as well. */
export const pdfCanWrite = (t: string, shaper?: Shaper): boolean => inWinAnsi(t) || inDejaVu(t) || (shaper?.can(t) ?? false);
/** A word of DejaVu Sans as its glyphs, in letter sizes. */
function dejaVu(t: string): Shaped {
  const k = 1 / DEJAVU_SANS.unitsPerEm;
  let pen = 0;
  const out = [...t].map((ch) => { const [advance, path] = glyphs[ch]!; const g = { path, x: pen, y: 0, scale: k }; pen += advance * k; return g; });
  return { width: pen, glyphs: out };
}
/** A word as filled outlines: `size` is the letter size in mm, `at` the point it is anchored to, turned by the angle whose cosine and sine are given. */
function outlined(word: Shaped, at: [number, number], size: number, anchor: "start" | "middle" | "end", c: number, s: number): string {
  const width = word.width * size;
  const start = anchor === "middle" ? -width / 2 : anchor === "end" ? -width : 0;
  const out: string[] = [];
  for (const g of word.glyphs) {
    const path = g.path, k = g.scale * size, x0 = start + g.x * size, y0 = g.y * size;
    const to = (q: V2): string => { const x = x0 + q[0] * k, y = y0 + q[1] * k; return `${f((at[0] + x * c - y * s) * PT)} ${f((at[1] + x * s + y * c) * PT)}`; };
    for (const ct of contoursOf(path)) {
      out.push(`${to(ct.start)} m`);
      let from = ct.start;
      for (const side of ct.sides) {
        if (side.k === "line") out.push(`${to(side.to)} l`);
        else if (side.k === "cubic") out.push(`${to(side.c1)} ${to(side.c2)} ${to(side.to)} c`);
        else { const third = (a: V2): V2 => [a[0] + (2 / 3) * (side.c[0] - a[0]), a[1] + (2 / 3) * (side.c[1] - a[1])]; out.push(`${to(third(from))} ${to(third(side.to))} ${to(side.to)} c`); }
        from = side.to;
      }
      out.push("h");
    }
  }
  return out.length ? `${out.join(" ")} f` : "";
}

/** A word as the bytes the PDF's own text encoding (WinAnsi, the same as Latin-1 for these) reads, escaped; what it cannot hold is a question mark. */
const textBytes = (t: string): string => { let out = ""; for (const ch of t) { const c = winAnsi(ch); const b = c === null ? "?" : String.fromCharCode(c); out += b === "(" || b === ")" || b === "\\" ? "\\" + b : b; } return out; };
const hex = (c: string | undefined): string => { const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c ?? SHEET.inkFull); let h = m ? m[1]! : SHEET.inkFull.slice(1); if (h.length === 3) h = [...h].map((x) => x + x).join(""); return [0, 2, 4].map((i) => f(parseInt(h.slice(i, i + 2), 16) / 255)).join(" "); };
const arcPoints = (c: [number, number], r: number, a0: number, a1: number): [number, number][] => {
  let span = a1 - a0; while (span < 0) span += 360; if (span === 0) span = 360;
  const k = Math.max(4, Math.ceil(span / 4));
  return Array.from({ length: k + 1 }, (_, i) => { const a = ((a0 + (span * i) / k) * Math.PI) / 180; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)] as [number, number]; });
};

/** The content of one page: every operation in points (the sheet's y runs up, as a page's does). */
function contentOf(ops: readonly Op[], shaper?: Shaper): string {
  const out: string[] = ["q 1 J 1 j"];
  const path = (pts: readonly [number, number][], close = false): string => pts.map((p, i) => `${f(p[0] * PT)} ${f(p[1] * PT)} ${i ? "l" : "m"}`).join(" ") + (close ? " h" : "");
  for (const o of ops) {
    if (o.k === "text") {
      const w = widthOf(o.text, o.size), dx = o.anchor === "middle" ? -w / 2 : o.anchor === "end" ? -w : 0;
      const rad = ((o.rot ?? 0) * Math.PI) / 180, [c, s] = [Math.cos(rad), Math.sin(rad)];
      const shaped = inWinAnsi(o.text) ? null : inDejaVu(o.text) ? dejaVu(o.text) : shaper?.can(o.text) ? shaper.shape(o.text) : null; // (none: written in Helvetica, the letters it lacks as "?")
      if (shaped) { out.push(`${hex(o.color)} rg ${outlined(shaped, o.at, o.size, o.anchor, c, s)}`); continue; }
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
/** The title of the file's own information: plain where it can be, else UTF-16 as PDF writes it. */
const infoText = (t: string): string => (inWinAnsi(t) ? `(${textBytes(t)})` : `<FEFF${Array.from({ length: t.length }, (_, i) => t.charCodeAt(i).toString(16).padStart(4, "0")).join("")}>`);
/** The pages as a PDF file (version 1.4). `shaper` draws the words neither Helvetica nor DejaVu Sans can (`pdfscripts.ts`). */
export function pdfOf(pages: readonly PdfPage[], title = "Drawing", shaper?: Shaper): Uint8Array {
  const objs: string[] = [];
  const add = (body: string): number => { objs.push(body); return objs.length; };
  const catalog = add("<< /Type /Catalog /Pages 2 0 R >>"); // (object 1)
  add(""); // (object 2: the page tree, filled in below)
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const info = add(`<< /Title ${infoText(title)} /Producer (CAD) >>`); // i18n:ok the words of the PDF format
  const kids: number[] = [];
  for (const pg of pages) {
    const content = contentOf(pg.ops, shaper);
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
