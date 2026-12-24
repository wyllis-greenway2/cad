// A DRAWING SHEET AS DRAWING OPERATIONS (`dec_drawings`): the lines, circles, arcs and words of a sheet in sheet millimetres (y up), before they are written as any file. The PDF writer (`sheetpdf.ts`) and the DXF
// writer (`sheetdxf.ts`) take these; the marks that go over the sheet on the page (the dimensions, `drawingdim.ts`) are made as these too and drawn as SVG by `opsToSvg`. Pure data in, data out.
import type { Drawing, TitleBlock, ViewPiece, ViewPieces } from "./drawing.ts";
import { SHEET } from "../shared/style.ts";
import { cellName, gridCells } from "./titlegrid.ts";
import { t, type Say } from "../shared/i18n.ts";
import { blockBox, borderBox, gridOf, captionDrop, captionSize, inkOf, layout, onSheet, scaleText, viewCaption } from "./drawing.ts";

/** Line widths (ISO 128: a thick line is twice a thin one) and the dash of a hidden line, sheet mm. */
export const LINE = { thick: 0.5, thin: 0.25, border: 0.7, dash: [3, 1.2] as const } as const;
export type P = [number, number];
export type Layer = "border" | "visible" | "hidden" | "text" | "dim";
/** How a line is drawn: its width (mm), its dash, its colour (a hex; the ink when none) and the layer a CAD file puts it on. */
export interface Pen { w: number; dash?: readonly [number, number]; color?: string; layer: Layer; /** drawn faded (a mark that is not placed yet) */ faded?: boolean }
export type Op =
  | ({ k: "line"; a: P; b: P } & Pen)
  | ({ k: "poly"; pts: P[] } & Pen)
  | ({ k: "circle"; c: P; r: number } & Pen)
  /** an arc round `c` from angle `a0` to `a1`, degrees, turning the way the angles grow (counter-clockwise, y up) */
  | ({ k: "arc"; c: P; r: number; a0: number; a1: number } & Pen)
  /** a filled dot (a corner picked, on the page only) */
  | { k: "dot"; c: P; r: number; /** the dot is this many screen pixels across at every zoom, not `r` on the sheet */ px?: number; color?: string; layer: Layer; faded?: boolean }
  /** a filled shape (the tip of an arrow) */
  | { k: "fill"; pts: P[]; color?: string; layer: Layer; faded?: boolean }
  | { k: "text"; at: P; text: string; size: number; anchor: "start" | "middle" | "end"; color?: string; layer: Layer; /** degrees, counter-clockwise */ rot?: number; faded?: boolean; /** a white halo so the words read over lines */ halo?: boolean };

/** The scale the Scale box of the title block says: the views' scale when they all have one, else "As noted". */
const blockScale = (d: Drawing, say: Say): string => (d.views.length && d.views.every((v) => v.scale === d.views[0]!.scale) ? scaleText(d.views[0]!.scale) : d.views.length ? say("As noted") : "");
/** The name the app gave the drawing ("Drawing 2") is said in the language; a name the person typed stays. */
const drawingName = (name: string, say: Say): string => { const m = /^Drawing (\d+)$/.exec(name); return m ? `${say("Drawing")} ${m[1]}` : name; };
/** About how wide a word is, in letter sizes: a Chinese, Japanese or Korean letter takes a whole one, a mark that sits on its letter (Hindi, Bengali, Thai) none. */
const widthInEms = (s: string): number => [...s].reduce((n, c) => n + (/\p{Mn}/u.test(c) ? 0 : /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uff60]/.test(c) ? 1 : 0.55), 0);

/** The cells of the title block as boxes on the sheet (mm, y up) with what each says (`dec_title_block_grid`): a typed cell its value (the title cell, empty, the drawing's name), a computed one what the sheet gives it. */
export interface BlockCellBox { /** the cell's id, whatever it is */ cell: string; /** the id of a cell a person can type in, none for the computed ones */ id?: string; /** what is typed there, as it is */ raw: string; label: string; text: string; x: number; y: number; w: number; h: number; big?: true; /** the sizes of the label and the text (mm), shrunk to the width of the box */ labelSize: number; size: number }
export function blockCells(d: Drawing, sheetNo: [number, number], say: Say = t): BlockCellBox[] {
  return gridCells(gridOf(d), borderBox(d)).map((p) => {
    const c = p.cell, typed = !c.kind || c.kind === "text";
    const text = typed ? (c.id === "title" && !c.value ? drawingName(d.name, say) : c.value) : c.kind === "scale" ? blockScale(d, say) : c.kind === "sheet" ? `${sheetNo[0]} / ${sheetNo[1]}` : c.kind === "units" ? (d.size.startsWith("ANSI") ? say("inch") : "mm") : d.angle === "third" ? say("Third angle") : say("First angle");
    const big = p.h >= 14, base = big ? 6 : Math.min(4, Math.max(2.4, p.h - 6)), fit = (s: string, size: number, room: number): number => Math.max(1.2, Math.min(size, room / Math.max(1, widthInEms(s))));
    const label = cellName(c.name, say);
    return { cell: c.id, ...(typed ? { id: c.id } : {}), raw: typed ? c.value : text, label, text, x: p.x, y: p.y, w: p.w, h: p.h, ...(big ? { big: true as const } : {}), labelSize: fit(label, 2.6, p.w - 1.5), size: fit(text, base, p.w - 3) };
  });
}

/** The circle through three points: centre and radius, or null when they lie in a line. */
export function circleThrough(a: readonly [number, number], b: readonly [number, number], c: readonly [number, number]): { c: [number, number]; r: number } | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return null;
  const [a2, b2, c2] = [a[0] * a[0] + a[1] * a[1], b[0] * b[0] + b[1] * b[1], c[0] * c[0] + c[1] * c[1]];
  const cx = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const cy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { c: [cx, cy], r: Math.hypot(a[0] - cx, a[1] - cy) };
}

const TAU = Math.PI * 2;
const wrap = (a: number): number => ((a % TAU) + TAU) % TAU;
const deg = (r: number): number => (r * 180) / Math.PI;

/** One piece of a view as the operation that draws it, its points taken to the sheet by `to`. */
function opOf(q: ViewPiece, to: (pt: readonly [number, number]) => P, pen: Pen): Op[] {
  if (q.k === "line") return [{ k: "line", a: to(q.a), b: to(q.b), ...pen }];
  if (q.k === "poly") return q.pts.length > 1 ? [{ k: "poly", pts: q.pts.map((p) => to(p)), ...pen }] : [];
  if (q.k === "circle") { const c = to(q.c), e = to([q.c[0] + q.r, q.c[1]]); return [{ k: "circle", c, r: Math.hypot(e[0] - c[0], e[1] - c[1]), ...pen }]; }
  const [a, m, b] = [to(q.a), to(q.mid), to(q.b)];
  const c = circleThrough(a, m, b);
  if (!c) return [{ k: "line", a, b, ...pen }];
  const [ta, tm, tb] = [Math.atan2(a[1] - c.c[1], a[0] - c.c[0]), Math.atan2(m[1] - c.c[1], m[0] - c.c[0]), Math.atan2(b[1] - c.c[1], b[0] - c.c[0])];
  const up = wrap(tm - ta) < wrap(tb - ta); // (from a to b through the middle by growing angle; else b to a)
  return [{ k: "arc", c: c.c, r: c.r, a0: deg(up ? ta : tb), a1: deg(up ? tb : ta), ...pen }];
}

/** The whole sheet as operations: the border, the title block, every view's lines (and its hidden lines when it shows them), a caption under each view, and `extra` (the dimensions) over them. */
export function opsOfSheet(d: Drawing, pieces: Readonly<Record<string, ViewPieces | undefined>>, sheetNo: [number, number], extra: readonly Op[] = [], say: Say = t): Op[] {
  const ops: Op[] = [];
  const rect = (x: number, y: number, w: number, h: number, pen: Pen): void => { ops.push({ k: "poly", pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], ...pen }); };
  const bd = borderBox(d), bb = blockBox(d), kw = inkOf(d).line;
  rect(bd.x, bd.y, bd.w, bd.h, { w: LINE.border, layer: "border" });
  rect(bb.x, bb.y, bb.w, bb.h, { w: LINE.border, layer: "border" });
  for (const c of blockCells(d, sheetNo, say)) {
    rect(c.x, c.y, c.w, c.h, { w: LINE.thin, layer: "border" });
    ops.push({ k: "text", at: [c.x + 1, c.y + c.h - 3], text: c.label, size: c.labelSize, anchor: "start", color: SHEET.label, layer: "text" });
    if (c.text) ops.push({ k: "text", at: [c.x + 2, c.y + 2.4], text: c.text, size: c.size, anchor: "start", layer: "text" });
  }
  for (const p of layout(d, pieces)) {
    const a = pieces[p.view.id];
    if (!a) continue;
    const to = (pt: readonly [number, number]): P => onSheet(p, pt);
    if (p.view.hidden) for (const q of a.hidden) ops.push(...opOf(q, to, { w: LINE.thin * kw, dash: LINE.dash, layer: "hidden" }));
    for (const q of a.visible) ops.push(...opOf(q, to, { w: LINE.thick * kw, layer: "visible" }));
    ops.push({ k: "text", at: [p.at[0], p.box.y - captionDrop(d)], text: viewCaption(p.view, say), size: captionSize(d), anchor: "middle", layer: "text" });
  }
  return [...ops, ...extra];
}

const esc = (t: string): string => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const n = (v: number): string => String(Math.round(v * 1000) / 1000);
/** Operations as the text of SVG elements, the sheet's y turned over (`H`: the sheet's height); drawn over the sheet on the page. */
export function opsToSvg(ops: readonly Op[], H: number): string {
  const y = (v: number): string => n(H - v);
  const out: string[] = [];
  for (const o of ops) {
    const op = o.faded ? ' opacity="0.45"' : "";
    if (o.k === "text") {
      const rot = o.rot ? ` transform="rotate(${n(-o.rot)} ${n(o.at[0])} ${y(o.at[1])})"` : "";
      out.push(`<text translate="no" x="${n(o.at[0])}" y="${y(o.at[1])}" font-size="${o.size}" text-anchor="${o.anchor}" fill="${o.color ?? SHEET.ink}"${o.halo ? ` stroke="${SHEET.paper}" stroke-width="1" paint-order="stroke"` : ""}${rot}${op}>${esc(o.text)}</text>`);
      continue;
    }
    if (o.k === "dot" && o.px) { out.push(`<path d="M${n(o.c[0])} ${y(o.c[1])}h0" stroke="${o.color ?? SHEET.ink}" stroke-width="${o.px}" stroke-linecap="round" vector-effect="non-scaling-stroke"${op}/>`); continue; } // (a dot of the page: the same size on the screen at every zoom)
    if (o.k === "dot") { out.push(`<circle cx="${n(o.c[0])}" cy="${y(o.c[1])}" r="${n(o.r)}" fill="${o.color ?? SHEET.ink}"${op}/>`); continue; }
    if (o.k === "fill") { out.push(`<path d="${o.pts.map((p, i) => `${i ? "L" : "M"}${n(p[0])} ${y(p[1])}`).join("")}Z" fill="${o.color ?? SHEET.ink}"${op}/>`); continue; }
    const st = `fill="none" stroke="${o.color ?? SHEET.ink}" stroke-width="${o.w}"${o.dash ? ` stroke-dasharray="${o.dash.join(" ")}"` : ""}${op}`;
    if (o.k === "line") out.push(`<path d="M${n(o.a[0])} ${y(o.a[1])}L${n(o.b[0])} ${y(o.b[1])}" ${st}/>`);
    else if (o.k === "poly") out.push(`<path d="${o.pts.map((p, i) => `${i ? "L" : "M"}${n(p[0])} ${y(p[1])}`).join("")}" ${st} stroke-linejoin="round"/>`);
    else if (o.k === "circle") out.push(`<circle cx="${n(o.c[0])}" cy="${y(o.c[1])}" r="${n(o.r)}" ${st}/>`);
    else {
      const [s, e] = [(o.a0 * Math.PI) / 180, (o.a1 * Math.PI) / 180];
      const span = wrap(e - s);
      out.push(`<path d="M${n(o.c[0] + o.r * Math.cos(s))} ${y(o.c[1] + o.r * Math.sin(s))}A${n(o.r)} ${n(o.r)} 0 ${span > Math.PI ? 1 : 0} 0 ${n(o.c[0] + o.r * Math.cos(e))} ${y(o.c[1] + o.r * Math.sin(e))}" ${st}/>`);
    }
  }
  return out.join("");
}
