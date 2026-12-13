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
  /** the kernel has been asked and has not answered yet: a view with no lines is said to be waiting, else it is said to have nothing to show */
  waiting?: boolean;
}

/** The sheet as an SVG. `pieces` are the lines the kernel made for each view (by the view's id); a view with none yet is said to be waiting. */
export function sheetSvg(d: Drawing, pieces: Readonly<Record<string, ViewPieces | undefined>>, opts: SheetOptions = {}): string {
  const [W, H] = sheetMm(d);
  const to = (p: Placed) => (pt: readonly [number, number]): [number, number] => { const s = onSheet(p, pt); return [s[0], H - s[1]]; };
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(H)}mm" viewBox="0 0 ${n(W)} ${n(H)}" font-family="${SHEET.face}">`);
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
    
  }
  if (opts.edit) { // (the block worked on where it stands, `in_2744`: a cell lit by the pointer shows its tools, an edge lit shows a plus, a press on a cell drags the block, a click types, a click on the name changes it)
    const cells = blockCells(d, opts.sheetNo ?? [1, 1]), g = gridOf(d), t = 1.8, B = 3.8;
    const y = (v: number, h: number): number => H - v - h;
    const hit = (attrs: string, x: number, yy: number, w: number, h: number, cursor: string): string => `<rect ${attrs} x="${n(x)}" y="${n(y(yy, h))}" width="${n(w)}" height="${n(h)}" fill="transparent" style="cursor:${cursor}"/>`;
    const plus = (act: string, cx: number, cy: number, tip: string): string => `<g class="tb-plus" data-act="${esc(act)}" transform="translate(${n(cx)} ${n(H - cy)})" style="cursor:pointer"><title>${esc(tip)}</title><circle r="${B / 2}" fill="${SELECT}"/><path d="M-1.2 0h2.4M0 -1.2v2.4" stroke="${PAPER}" stroke-width="0.55" stroke-linecap="round"/></g>`;
    const button = (act: string, tip: string, x: number, top: number, glyph: string, fill = SELECT): string => `<g ${act} transform="translate(${n(x)} ${n(top)})" style="cursor:pointer"><title>${esc(tip)}</title><rect width="${B}" height="${B}" rx="0.9" fill="${fill}"/>${glyph}</g>`;
    const ink = `stroke="${PAPER}" stroke-width="0.45" stroke-linecap="round" fill="none"`;
    out.push(`<style>.tb-tools,.tb-plus{opacity:0;pointer-events:none}.tb-cell:hover>rect:first-child{fill:${SHEET.fieldHover}}.tb-cell:hover .tb-tools,.tb-edge:hover .tb-plus,.tb-plus:hover{opacity:1;pointer-events:all}</style>`);
    g.rows.forEach((r, ri) => r.cells.forEach((q, ci) => {
      const c = cells.find((x) => x.cell === q.id)!, top = H - c.y - c.h, typed = !q.kind;
      out.push(`<g class="tb-cell">`);
      out.push(typed ? hit(`data-field="cell:${esc(q.id)}" data-raw="${esc(q.value)}" data-hint="${esc(q.name)}"`, c.x, c.y, c.w, c.h, "text") : hit(`data-blockdrag="1"`, c.x, c.y, c.w, c.h, "move"));
      out.push(hit(`data-field="name:${esc(q.id)}" data-raw="${esc(q.name)}" data-hint="Name"`, c.x, c.y + c.h - 3.4, c.w, 3.4, "text"));
      const room = Math.floor((c.w - 2) / (B + 0.4)); // (the tools that fit in the cell, the first of this list first)
      const tools = [
        button(`data-act="trash:${esc(q.id)}"`, "Delete this cell", 0, 0, `<path d="M1 1.4h1.8M1.6 1.4v-.5h.6v.5M1.2 1.9l.3 1.6h.8l.3-1.6" ${ink} transform="translate(0.45 0.2)"/>`, "#c0392b"),
        button(`data-move="1"`, "Drag the whole title block", 0, 0, `<path d="M1 1.2h1.8M1 1.9h1.8M1 2.6h1.8" ${ink} transform="translate(0.45 0.1)"/>`),
        ...(typed ? [button(`data-act="shared:${esc(q.id)}"`, q.shared ? "Typed once, the same on every sheet: press to make it this sheet's" : "This sheet's: press to make it the same on every sheet", 0, 0, `<text x="${B / 2}" y="${B * 0.76}" font-size="3" text-anchor="middle" fill="${PAPER}" font-weight="${q.shared ? 700 : 400}">∀</text>`, q.shared ? SELECT : "#8a9bb5")] : []),
        button(`data-act="kind:${esc(q.id)}"`, "What this cell shows: typed, scale, sheet n / m, units, projection (press for the next)", 0, 0, `<text x="${B / 2}" y="${B * 0.76}" font-size="3" text-anchor="middle" fill="${PAPER}" font-style="italic">ƒ</text>`, q.kind ? SELECT : "#8a9bb5"),
      ].slice(0, Math.max(0, room));
      tools.forEach((tool, k) => out.push(`<g class="tb-tools" transform="translate(${n(c.x + c.w - 0.6 - (k + 1) * (B + 0.4) + 0.4)} ${n(top + 0.6)})">${tool}</g>`));
      void ri; void ci;
      out.push(`</g>`);
    }));
    // the edges: dragged to stretch, a plus where a cell or a row can be added
    g.rows.forEach((r, ri) => r.cells.forEach((q, ci) => {
      const c = cells.find((x) => x.cell === q.id)!, last = ci === r.cells.length - 1;
      out.push(`<g class="tb-edge">${last ? hit("", c.x + c.w - t / 2, c.y, t, c.h, "default") : hit(`data-split="col:${ri}:${ci}"`, c.x + c.w - t / 2, c.y, t, c.h, "col-resize")}${plus(`addcell:${q.id}`, c.x + c.w, c.y + c.h / 2, "Add a cell here")}</g>`);
    }));
    g.rows.forEach((r, ri) => { const c = cells.find((x) => x.cell === r.cells[0]!.id)!; out.push(`<g class="tb-edge">${hit(`data-split="row:${ri}"`, bb.x, c.y + c.h - t / 2, bb.w, t, "row-resize")}${plus(`addrow:${ri}:above`, bb.x + bb.w / 2, c.y + c.h, "Add a row here")}</g>`); });
    out.push(`<g class="tb-edge">${hit("", bb.x, bb.y - t / 2, bb.w, t, "default")}${plus(`addrow:${g.rows.length - 1}:below`, bb.x + bb.w / 2, bb.y, "Add a row here")}</g>`);
    out.push(hit(`data-split="left"`, bb.x - t / 2, bb.y, t, bb.h, "col-resize"));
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
