// A DRAWING SHEET AS PICTURE (`dec_drawings`): the paper, the border, the title block and the views, as the text of an SVG in sheet millimetres (the file's width and height are in mm, so a program that prints it
// prints it to size). Pure data in, text out: the page puts it on screen, and a file of it is one write.
import type { Drawing, Placed, ViewPiece, ViewPieces } from "./drawing.ts";
import { blockBox, borderBox, gridOf, captionDrop, captionSize, inkOf, viewName, layout, onSheet, sheetMm, viewCaption } from "./drawing.ts";
import { SHEET } from "../shared/style.ts";
import { LINE, blockCells, circleThrough } from "./sheetops.ts";
export { LINE } from "./sheetops.ts";

const INK: string = SHEET.ink, PAPER: string = SHEET.paper, SELECT: string = SHEET.select;

const esc = (t: string): string => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const n = (v: number): string => String(Math.round(v * 1000) / 1000);

const TAU = Math.PI * 2;
const wrap = (a: number): number => ((a % TAU) + TAU) % TAU;

/** One piece of a view as an SVG path's text, its points taken to the page by `to` (the sheet's y runs up and the page's down). */
export function pathOf(p: ViewPiece, to: (pt: readonly [number, number]) => [number, number]): string {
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
  /** the boxes of the title block that can be typed in are pressable (the page, not a file): `data-field` on each */
  edit?: boolean;
  /** the title block is being built (`dec_title_block_grid`): its cells are picked (`data-cell`) in place of typed, its edges and the grip are handles to drag (`data-split`, `data-move`); `selected` is the cell picked */
  grid?: { selected: string | null };
  /** the kernel has been asked and has not answered yet: a view with no lines is said to be waiting, else it is said to have nothing to show */
  waiting?: boolean;
}

/** The sheet as an SVG. `pieces` are the lines the kernel made for each view (by the view's id); a view with none yet is said to be waiting. */
export function sheetSvg(d: Drawing, pieces: Readonly<Record<string, ViewPieces | undefined>>, opts: SheetOptions = {}): string {
  const [W, H] = sheetMm(d);
  const to = (p: Placed) => (pt: readonly [number, number]): [number, number] => { const s = onSheet(p, pt); return [s[0], H - s[1]]; };
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(H)}mm" viewBox="0 0 ${n(W)} ${n(H)}" font-family="${SHEET.face}">`);
  if (opts.edit) out.push(`<style>[data-field]:hover{fill:${SHEET.fieldHover}}</style>`);
  if (!opts.noPaper) out.push(`<rect x="0" y="0" width="${n(W)}" height="${n(H)}" fill="${PAPER}"/>`);
  const bd = borderBox(d);
  out.push(`<rect x="${n(bd.x)}" y="${n(H - bd.y - bd.h)}" width="${n(bd.w)}" height="${n(bd.h)}" fill="none" stroke="${INK}" stroke-width="${LINE.border}"/>`);
  // the title block
  const bb = blockBox(d);
  out.push(`<rect x="${n(bb.x)}" y="${n(H - bb.y - bb.h)}" width="${n(bb.w)}" height="${n(bb.h)}" fill="none" stroke="${INK}" stroke-width="${LINE.border}"/>`);
  for (const c of blockCells(d, opts.sheetNo ?? [1, 1])) {
    const top = H - c.y - c.h;
    out.push(`<rect x="${n(c.x)}" y="${n(top)}" width="${n(c.w)}" height="${n(c.h)}" fill="none" stroke="${INK}" stroke-width="${LINE.thin}"/>`);
    out.push(`<text x="${n(c.x + 1)}" y="${n(top + 2.6)}" font-size="${n(c.labelSize)}" fill="${SHEET.label}">${esc(c.label)}</text>`);
    out.push(`<text x="${n(c.x + 2)}" y="${n(top + c.h - 2.4)}" font-size="${n(c.size)}" fill="${INK}">${esc(c.text)}</text>`);
    if (opts.edit && !opts.grid && c.id) out.push(`<rect data-field="cell:${esc(c.id)}" data-raw="${esc(c.raw)}" data-hint="${esc(c.label)}" x="${n(c.x)}" y="${n(top)}" width="${n(c.w)}" height="${n(c.h)}" fill="transparent" style="cursor:text"/>`);
  }
  if (opts.grid) { // (the block being built: a cell is picked by a click, an edge is dragged to stretch, the grip above the block moves it)
    const cells = blockCells(d, opts.sheetNo ?? [1, 1]), g = gridOf(d), t = 1.6;
    const hit = (cls: string, v: string, x: number, y: number, w: number, h: number, cursor: string): string => `<rect ${cls}="${v}" x="${n(x)}" y="${n(H - y - h)}" width="${n(w)}" height="${n(h)}" fill="transparent" style="cursor:${cursor}"/>`;
    out.push(`<style>[data-cell]:hover,[data-split]:hover,[data-move]:hover{fill:${SHEET.fieldHover}}</style>`);
    g.rows.forEach((r, ri) => r.cells.forEach((q, ci) => { const c = cells.find((x) => x.cell === q.id)!; out.push(`<rect data-cell="${esc(q.id)}" x="${n(c.x)}" y="${n(H - c.y - c.h)}" width="${n(c.w)}" height="${n(c.h)}" fill="transparent" stroke="${opts.grid!.selected === q.id ? SELECT : "none"}" stroke-width="0.6" style="cursor:pointer"/>`); if (ci < r.cells.length - 1) out.push(hit("data-split", `col:${ri}:${ci}`, c.x + c.w - t / 2, c.y, t, c.h, "col-resize")); }));
    cells.filter((c) => c.x === bb.x).forEach((c) => out.push(hit("data-split", `row:${cells.filter((q) => q.x === bb.x).indexOf(c)}`, bb.x, c.y + c.h - t / 2, bb.w, t, "row-resize")));
    out.push(hit("data-split", "left", bb.x - t / 2, bb.y, t, bb.h, "col-resize"));
    out.push(`<g data-move="1" style="cursor:move"><rect x="${n(bb.x)}" y="${n(H - bb.y - bb.h - 5)}" width="10" height="5" fill="${SELECT}" fill-opacity="0.85" rx="1"/><path d="M${n(bb.x + 2)} ${n(H - bb.y - bb.h - 3.8)}h6M${n(bb.x + 2)} ${n(H - bb.y - bb.h - 2.5)}h6M${n(bb.x + 2)} ${n(H - bb.y - bb.h - 1.2)}h6" stroke="${PAPER}" stroke-width="0.5"/></g>`);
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
    if (v.hidden && answer.hidden.length) out.push(`<path d="${answer.hidden.map((q) => pathOf(q, map)).join("")}" fill="none" stroke="${INK}" stroke-width="${LINE.thin * inkOf(d).line}" stroke-dasharray="${LINE.dash.join(" ")}"/>`);
    out.push(`<path d="${answer.visible.map((q) => pathOf(q, map)).join("")}" fill="none" stroke="${INK}" stroke-width="${LINE.thick * inkOf(d).line}" stroke-linecap="round" stroke-linejoin="round"/>`);
    out.push(`<text data-caption="${esc(v.id)}" data-name="${esc(viewName(v))}" x="${n(p.at[0])}" y="${n(H - p.box.y + captionDrop(d))}" font-size="${n(captionSize(d))}" text-anchor="middle" fill="${INK}">${esc(viewCaption(v))}</text>`);
    out.push("</g>");
  }
  const waiting = d.views.filter((v) => !made.has(v.id));
  if (waiting.length) out.push(`<text x="${n(bd.x + 5)}" y="${n(H - bd.y - bd.h + 8)}" font-size="3.5" fill="${SHEET.waiting}">${esc(opts.waiting ? "Waiting for the model: " + waiting.map(viewCaption).join(", ") : waiting.map(viewCaption).join(", ") + ": nothing to show")}</text>`);
  if (opts.overlay) out.push(opts.overlay);
  out.push("</svg>");
  return out.join("");
}
