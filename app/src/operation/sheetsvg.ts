// A DRAWING SHEET AS PICTURE (`dec_drawings`): the paper, the border, the title block and the views, as the text of an SVG in sheet millimetres (the file's width and height are in mm, so a program that prints it
// prints it to size). Pure data in, text out: the page puts it on screen, and a file of it is one write.
import type { Drawing, Placed, ViewPiece, ViewPieces } from "./drawing.ts";
import { blockBox, borderBox, layout, onSheet, scaleText, sheetMm, viewCaption } from "./drawing.ts";

/** Line widths (ISO 128: a thick line is twice a thin one) and the dash of a hidden line, sheet mm. */
export const LINE = { thick: 0.5, thin: 0.25, border: 0.7, dash: [3, 1.2] as const } as const;
const INK = "#111", PAPER = "#fff", SELECT = "#2b6fd6";

const esc = (t: string): string => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const n = (v: number): string => String(Math.round(v * 1000) / 1000);

/** The circle through three points: centre and radius, or null when they lie in a line. */
function circleThrough(a: readonly [number, number], b: readonly [number, number], c: readonly [number, number]): { c: [number, number]; r: number } | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return null;
  const [a2, b2, c2] = [a[0] * a[0] + a[1] * a[1], b[0] * b[0] + b[1] * b[1], c[0] * c[0] + c[1] * c[1]];
  const cx = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const cy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { c: [cx, cy], r: Math.hypot(a[0] - cx, a[1] - cy) };
}
const TAU = Math.PI * 2;
const wrap = (a: number): number => ((a % TAU) + TAU) % TAU;

/** One piece of a view as an SVG path's text, its points taken to the page by `to` (the sheet's y runs up and the page's down). */
function pathOf(p: ViewPiece, to: (pt: readonly [number, number]) => [number, number]): string {
  if (p.k === "line") { const [a, b] = [to(p.a), to(p.b)]; return `M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}`; }
  if (p.k === "circle") { const c = to(p.c); const r = p.r * Math.hypot(to([1, 0])[0] - to([0, 0])[0], to([1, 0])[1] - to([0, 0])[1]); return `M${n(c[0] - r)} ${n(c[1])}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`; }
  if (p.k === "poly") return p.pts.map((q, i) => { const t = to(q); return `${i ? "L" : "M"}${n(t[0])} ${n(t[1])}`; }).join("");
  const [a, m, b] = [to(p.a), to(p.mid), to(p.b)];
  const c = circleThrough(a, m, b);
  if (!c) return `M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}`;
  const [ta, tm, tb] = [Math.atan2(a[1] - c.c[1], a[0] - c.c[0]), Math.atan2(m[1] - c.c[1], m[0] - c.c[0]), Math.atan2(b[1] - c.c[1], b[0] - c.c[0])];
  const up = wrap(tm - ta) < wrap(tb - ta); // (the arc goes a to b through the middle by growing angle)
  const span = up ? wrap(tb - ta) : wrap(ta - tb);
  return `M${n(a[0])} ${n(a[1])}A${n(c.r)} ${n(c.r)} 0 ${span > Math.PI ? 1 : 0} ${up ? 1 : 0} ${n(b[0])} ${n(b[1])}`;
}

export interface SheetOptions {
  /** the view drawn with a frame round it (the one selected on the page) */
  selected?: string | null;
  /** this drawing's place among the drawings, for the Sheet box: "2 / 3" */
  sheetNo?: [number, number];
  /** leave the paper's white out (the page draws the paper itself) */
  noPaper?: boolean;
  /** marks drawn over the sheet (a measure's line and its number), as SVG in the page's own coordinates: millimetres from the sheet's upper left corner */
  overlay?: string;
  /** the kernel has been asked and has not answered yet: a view with no lines is said to be waiting, else it is said to have nothing to show */
  waiting?: boolean;
}

/** The scale the Scale box of the title block says: the views' scale when they all have one, else "As noted". */
const blockScale = (d: Drawing): string => (d.views.length && d.views.every((v) => v.scale === d.views[0]!.scale) ? scaleText(d.views[0]!.scale) : d.views.length ? "As noted" : "");

/** The boxes of the title block, as (label, text, x, y, w, h) from the block's lower left corner, y up: the title across the top, then the owner, the author and the date, then the material, revision, scale and sheet. */
function blockCells(d: Drawing, sheetNo: [number, number]): { label: string; text: string; x: number; y: number; w: number; h: number; big?: true }[] {
  const b = blockBox(d);
  const k = b.w / 180; // (a block narrower than 180 mm is squeezed, not cut off)
  const row = (top: number, h: number, cells: [string, string, number, number][]): ReturnType<typeof blockCells> => cells.map(([label, text, x, w]) => ({ label, text, x: b.x + x * k, y: b.y + b.h - top - h, w: w * k, h }));
  return [
    ...row(0, 14, [["Title", d.block.title || d.name, 0, 180]]).map((c) => ({ ...c, big: true as const })),
    ...row(14, 11, [["Company", d.block.company, 0, 90], ["Drawn by", d.block.drawnBy, 90, 45], ["Date", d.block.date, 135, 45]]),
    ...row(25, 11, [["Material", d.block.material, 0, 70], ["Revision", d.block.revision, 70, 30], ["Scale", blockScale(d), 100, 45], ["Sheet", `${sheetNo[0]} / ${sheetNo[1]}`, 145, 35]]),
  ];
}

/** The sheet as an SVG. `pieces` are the lines the kernel made for each view (by the view's id); a view with none yet is said to be waiting. */
export function sheetSvg(d: Drawing, pieces: Readonly<Record<string, ViewPieces | undefined>>, opts: SheetOptions = {}): string {
  const [W, H] = sheetMm(d);
  const to = (p: Placed) => (pt: readonly [number, number]): [number, number] => { const s = onSheet(p, pt); return [s[0], H - s[1]]; };
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(H)}mm" viewBox="0 0 ${n(W)} ${n(H)}" font-family="sans-serif">`);
  if (!opts.noPaper) out.push(`<rect x="0" y="0" width="${n(W)}" height="${n(H)}" fill="${PAPER}"/>`);
  const bd = borderBox(d);
  out.push(`<rect x="${n(bd.x)}" y="${n(H - bd.y - bd.h)}" width="${n(bd.w)}" height="${n(bd.h)}" fill="none" stroke="${INK}" stroke-width="${LINE.border}"/>`);
  // the title block
  const bb = blockBox(d);
  out.push(`<rect x="${n(bb.x)}" y="${n(H - bb.y - bb.h)}" width="${n(bb.w)}" height="${n(bb.h)}" fill="none" stroke="${INK}" stroke-width="${LINE.border}"/>`);
  for (const c of blockCells(d, opts.sheetNo ?? [1, 1])) {
    const top = H - c.y - c.h;
    out.push(`<rect x="${n(c.x)}" y="${n(top)}" width="${n(c.w)}" height="${n(c.h)}" fill="none" stroke="${INK}" stroke-width="${LINE.thin}"/>`);
    out.push(`<text x="${n(c.x + 1)}" y="${n(top + 2.6)}" font-size="2" fill="#555">${esc(c.label)}</text>`);
    out.push(`<text x="${n(c.x + 2)}" y="${n(top + c.h - 2.4)}" font-size="${c.big ? 6 : 4}" fill="${INK}">${esc(c.text)}</text>`);
  }
  // the views
  const placed = layout(d, pieces);
  const made = new Set(placed.map((p) => p.view.id));
  for (const p of placed) {
    const v = p.view;
    const map = to(p);
    const answer = pieces[v.id]!;
    out.push(`<g data-view="${esc(v.id)}">`);
    out.push(`<rect data-hit="${esc(v.id)}" x="${n(p.box.x - 3)}" y="${n(H - p.box.y - p.box.h - 3)}" width="${n(p.box.w + 6)}" height="${n(p.box.h + 6)}" fill="transparent" stroke="${opts.selected === v.id ? SELECT : "none"}" stroke-width="0.4" stroke-dasharray="2 1.5"/>`);
    if (v.hidden && answer.hidden.length) out.push(`<path d="${answer.hidden.map((q) => pathOf(q, map)).join("")}" fill="none" stroke="${INK}" stroke-width="${LINE.thin}" stroke-dasharray="${LINE.dash.join(" ")}"/>`);
    out.push(`<path d="${answer.visible.map((q) => pathOf(q, map)).join("")}" fill="none" stroke="${INK}" stroke-width="${LINE.thick}" stroke-linecap="round" stroke-linejoin="round"/>`);
    out.push(`<text x="${n(p.at[0])}" y="${n(H - p.box.y + 6)}" font-size="3.5" text-anchor="middle" fill="${INK}">${esc(viewCaption(v))}</text>`);
    out.push("</g>");
  }
  const waiting = d.views.filter((v) => !made.has(v.id));
  if (waiting.length) out.push(`<text x="${n(bd.x + 5)}" y="${n(H - bd.y - bd.h + 8)}" font-size="3.5" fill="#a33">${esc(opts.waiting ? "Waiting for the model: " + waiting.map(viewCaption).join(", ") : waiting.map(viewCaption).join(", ") + ": nothing to show")}</text>`);
  if (opts.overlay) out.push(opts.overlay);
  out.push("</svg>");
  return out.join("");
}
