// A DRAWING SHEET AS PICTURE (`dec_drawings`): the paper, the border, the title block and the views, as the text of an SVG in sheet millimetres (the file's width and height are in mm, so a program that prints it
// prints it to size). Pure data in, text out: the page puts it on screen, and a file of it is one write.
import type { Drawing, Placed, ViewPiece, ViewPieces } from "./drawing.ts";
import { CELL_KINDS, KIND_ICON, cellName, fieldKey } from "./titlegrid.ts";
import { t as said } from "../shared/i18n.ts";
import { blockBox, borderBox, gridOf, captionDrop, captionSize, inkOf, shownViewName, layout, onSheet, sheetMm, viewCaption } from "./drawing.ts";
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
  /** the icons of the app's own set, by key (`ui/icons.ts`), for what is drawn on the page only (a file has none of the title block's tools) */
  icon?: (key: string) => string;
  /** the key of the field whose link icon flashes (a linked field was just typed, `in_2746`) */
  flash?: string;
  /** the kernel has been asked and has not answered yet: a view with no lines is said to be waiting, else it is said to have nothing to show */
  waiting?: boolean;
}

/** A turning ring at a place of the page: something is being made there. */
const turning = (cx: number, cy: number, r: number): string => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="none" stroke="${SHEET.label}" stroke-opacity=".25" stroke-width="${n(r * 0.18)}"/><path d="M ${n(cx + r)} ${n(cy)} A ${n(r)} ${n(r)} 0 0 0 ${n(cx)} ${n(cy - r)}" fill="none" stroke="${SHEET.teal}" stroke-width="${n(r * 0.18)}" stroke-linecap="round" pointer-events="none"><animateTransform attributeName="transform" type="rotate" from="0 ${n(cx)} ${n(cy)}" to="360 ${n(cx)} ${n(cy)}" dur="0.9s" repeatCount="indefinite"/></path>`;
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
    out.push(`<text translate="no" x="${n(c.x + 1)}" y="${n(top + 3)}" font-size="${n(c.labelSize)}" fill="${SHEET.label}">${esc(c.label)}</text>`);
    out.push(`<text translate="no" x="${n(c.x + 2)}" y="${n(top + c.h - 2.4)}" font-size="${n(c.size)}" fill="${INK}">${esc(c.text)}</text>`);
    
  }
  if (opts.edit) { // (the block worked on where it stands, `in_2744`, `in_2746`: a cell lit by the pointer shows its four tools, the grab handle of the whole block shows over any part of it, the edges stretch)
    const cells = blockCells(d, opts.sheetNo ?? [1, 1]), g = gridOf(d), t = 1.8, B = 4, icon = opts.icon ?? ((): string => "");
    const hit = (attrs: string, x: number, yy: number, w: number, h: number, cursor: string): string => `<rect ${attrs} x="${n(x)}" y="${n(H - yy - h)}" width="${n(w)}" height="${n(h)}" fill="transparent" style="cursor:${cursor}"/>`;
    /** an icon of the app's own set (`ui/icons.ts`, passed in) at a place of the sheet, `size` mm across, in the colour `color` */
    const glyph = (key: string, cx: number, cy: number, size: number, color: string, turn = 0): string => `<g style="color:${color}"${turn ? ` transform="rotate(${turn} ${n(cx)} ${n(H - cy)})"` : ""}>${icon(key).replace(/ width="\d+" height="\d+"/, "").replace("<svg ", `<svg x="${n(cx - size / 2)}" y="${n(H - cy - size / 2)}" width="${size}" height="${size}" `)}</g>`;
    /** a round button of the interface's look (paper, a hair line, the ink icon) that does `act` when pressed */
    const button = (attrs: string, tip: string, key: string, cx: number, cy: number, turn = 0): string => `<g class="tb-btn" ${attrs} style="cursor:pointer"><title>${esc(tip)}</title><circle cx="${n(cx)}" cy="${n(H - cy)}" r="${B / 2}" fill="${PAPER}" stroke="${SHEET.label}" stroke-width="0.25"/>${glyph(key, cx, cy, B * 0.7, INK, turn)}</g>`;
    out.push(`<style>.tb-tools,.tb-grip{opacity:0;pointer-events:none}.tb-cell:hover>rect:first-child{fill:${SHEET.fieldHover}}.tb:hover .tb-grip{opacity:1;pointer-events:all}.tb-btn:hover circle{fill:${SHEET.buttonHover}}.tb-link{pointer-events:none;opacity:.85;transform-box:fill-box;transform-origin:center}.tb-link.flash{animation:tbflash 1.5s ease-out}@keyframes tbflash{0%{color:${SHEET.flash};opacity:1;transform:scale(2.4)}60%{color:${SHEET.flash};transform:scale(1.5)}100%{opacity:.85;transform:scale(1)}}</style>`);
    out.push(`<g class="tb">`);
    const toolsOf: string[] = [], rules: string[] = [];
    let k = 0;
    g.rows.forEach((r, ri) => r.cells.forEach((q) => {
      const c = cells.find((x) => x.cell === q.id)!, top = c.y + c.h, typed = !q.kind, key = fieldKey(q.name), me = k++;
      out.push(`<g class="tb-cell tc${me}">`);
      // a press on a cell types in it (a computed one too: what is typed replaces it); a drag from it moves the block (`in_2754`)
      out.push(hit(`data-field="cell:${esc(q.id)}" data-raw="${esc(typed ? q.value : c.text)}" data-hint="${esc(cellName(q.name))}"`, c.x, c.y, c.w, c.h, "text"));
      out.push(hit(`data-field="name:${esc(q.id)}" data-raw="${esc(cellName(q.name))}" data-hint="Name"${typed ? ` data-linked="${q.shared ? 1 : 0}"` : ""}`, c.x, top - 3.4, c.w, 3.4, "text"));
      if (typed && q.shared) out.push(`<g class="tb-link${opts.flash === key ? " flash" : ""}" style="color:${SHEET.teal}">${glyph("link", c.x + c.w - 2.4, top - 1.9, 2.8, SHEET.teal)}</g>`);
      const kindTip = said("What this cell shows: {0} (press for the next)", said(CELL_KINDS.find((k2) => k2.kind === (q.kind ?? "text"))!.label));
      // the tools sit ON the lines of the cell: the bin on its left line, the plus on its right and bottom lines, the kind on its top line; they are drawn over the edges, shown while the cell (or a tool) is under the pointer
      toolsOf.push(`<g class="tb-tools tt${me}">${[
        button(`data-act="trash:${esc(q.id)}"`, "Delete this cell", "trash", c.x, c.y + c.h / 2),
        button(`data-act="addcell:${esc(q.id)}"`, "Add a cell to the right", "cross", c.x + c.w, c.y + c.h / 2, 45),
        button(`data-act="addrow:${ri}:below"`, "Add a row below", "cross", c.x + c.w / 2, c.y, 45),
        button(`data-act="kind:${esc(q.id)}"`, kindTip, KIND_ICON[q.kind ?? "text"], c.x + c.w / 2, top),
      ].join("")}</g>`);
      rules.push(`.tb:has(.tc${me}:hover) .tt${me},.tt${me}:hover{opacity:1;pointer-events:all}`);
      out.push(`</g>`);
    }));
    // the edges: dragged to stretch
    g.rows.forEach((r, ri) => { r.cells.forEach((q, ci) => { if (ci < r.cells.length - 1) { const c = cells.find((x) => x.cell === q.id)!; out.push(`<g class="tb-edge">${hit(`data-split="col:${ri}:${ci}"`, c.x + c.w - t / 2, c.y, t, c.h, "col-resize")}</g>`); } }); const c = cells.find((x) => x.cell === r.cells[0]!.id)!; out.push(`<g class="tb-edge">${hit(`data-split="row:${ri}"`, bb.x, c.y + c.h - t / 2, bb.w, t, "row-resize")}</g>`); });
    out.push(hit(`data-split="left"`, bb.x - t / 2, bb.y, t, bb.h, "col-resize"));
    out.push(...toolsOf);
    out.push(`<style>${rules.join("")}</style>`);
    out.push(`<g class="tb-grip">${button(`data-move="1"`, "Drag the whole title block", "move", bb.x + B / 2 + 0.4, bb.y + bb.h + B / 2 + 0.6).replace("cursor:pointer", "cursor:move")}</g>`);
    out.push(`</g>`);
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
    if (answer.pending) { // (the view's place and size from its bodies' boxes while its lines are made: it can be moved and scaled already)
      const r = Math.max(2.5, Math.min(p.box.w, p.box.h) * 0.07);
      out.push(`<path d="${answer.visible.map((q) => pathOf(q, map)).join("")}" fill="none" stroke="${SHEET.label}" stroke-opacity=".45" stroke-width="${LINE.thin}"/>`);
      out.push(turning(p.box.x + p.box.w / 2, H - p.box.y - p.box.h / 2, Math.min(8, r)));
    }
    else if (v.hidden && answer.hidden.length) out.push(`<path d="${answer.hidden.map((q) => pathOf(q, map)).join("")}" fill="none" stroke="${INK}" stroke-width="${LINE.thin * inkOf(d).line}" stroke-dasharray="${LINE.dash.join(" ")}"/>`);
    if (!answer.pending) out.push(`<path d="${answer.visible.map((q) => pathOf(q, map)).join("")}" fill="none" stroke="${INK}" stroke-width="${LINE.thick * inkOf(d).line}" stroke-linecap="round" stroke-linejoin="round"/>`);
    out.push(`<text translate="no" data-caption="${esc(v.id)}" data-name="${esc(shownViewName(v))}" x="${n(p.at[0])}" y="${n(H - p.box.y + captionDrop(d))}" font-size="${n(captionSize(d))}" text-anchor="middle" fill="${INK}">${esc(viewCaption(v))}</text>`);
    out.push("</g>");
  }
  const waiting = d.views.filter((v) => !made.has(v.id));
  if (waiting.length && opts.waiting) { // (the kernel has been asked: a turning arc in the middle of the paper, and a few words, in place of a line of names, `in_2773`)
    const cx = bd.x + bd.w / 2, cy = H - bd.y - bd.h / 2, r = Math.max(4, Math.min(bd.w, bd.h) * 0.04);
    out.push(`<g data-waiting="1">${turning(cx, cy, r)}<text x="${n(cx)}" y="${n(cy + r * 2.2)}" font-size="${n(r * 0.7)}" text-anchor="middle" fill="${SHEET.label}">Making the views from the model</text></g>`);
  } else if (waiting.length) out.push(`<text x="${n(bd.x + 5)}" y="${n(H - bd.y - bd.h + 8)}" font-size="3.5" fill="${SHEET.waiting}">${esc(waiting.map((v) => viewCaption(v)).join(", ") + said(": nothing to show"))}</text>`);
  if (opts.overlay) out.push(opts.overlay);
  out.push("</svg>");
  return out.join("");
}
