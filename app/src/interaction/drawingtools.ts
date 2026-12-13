// WORKING IN A DRAWING with the app's own interface (`dec_drawings`, `in_2711`): the panel on the left that holds the drawing's set-up (its sheet, views and title block), the ring of the right click that holds the
// tools for working on the sheet (add a view, measure, scale), and the measuring itself. This file says what each shows and what each choice comes to; the windows only draw it and report (`ui/drawingbox.ts`,
// `ui/ring.ts`, `ui/drawingstage.ts`). A change of the drawing is a `setDrawing` command, made by the page from what this gives.
import type { Scene } from "../operation/scene.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Drawing, ViewDir, ViewPieces } from "../operation/drawing.ts";
import { SHEET_SIZES, STANDARD_SCALES, canProject, dirLabel, isSheetSize, layout, onSheet, scaleText, sheetMm, viewCaption, VIEW_DIRS } from "../operation/drawing.ts";
import type { DrawingAction } from "./drawings.ts";
import { applyAction, applyProperties, withBlock, withHidden, withScale } from "./drawings.ts";
import { lengthText, lengthWithUnit } from "../shared/units.ts";

// ---- the panel ----
export type PanelRow =
  | { kind: "choice"; id: string; label: string; value: string; choices: { value: string; label: string }[]; note?: string }
  | { kind: "text"; id: string; label: string; value: string }
  | { kind: "check"; id: string; label: string; value: boolean }
  | { kind: "list"; id: string; items: { value: string; label: string }[]; value: string; empty: string }
  | { kind: "buttons"; buttons: { id: string; label: string; enabled: boolean; why?: string; primary?: boolean }[] };
export interface PanelDesc { title: string; sections: { title: string; rows: PanelRow[] }[]; warn: string | null; info: string | null }

const sizeLabel = (s: (typeof SHEET_SIZES)[number]): string => `${s}  (${sheetMm({ size: s, portrait: false }).map((n) => +n.toFixed(1)).join(" × ")} mm)`;

/** What the panel shows for the drawing open (or, with none, how to make one): the sheet, the views with the scale of the one selected, and the title block. */
export function drawingPanel(drawings: readonly Drawing[], d: Drawing | null, selected: string | null, o: { asking: boolean; error: string | null; tool: MeasureTool | null; pending: boolean }): PanelDesc {
  const info = o.tool ? (o.pending ? "Click the second point. Esc stops measuring." : o.tool === "distance" ? "Click two points of a view to measure the distance between them. Esc stops measuring." : "Click a circle of a view to read its diameter and radius. Esc stops measuring.") : o.asking ? "Making the views…" : null;
  if (!d) return { title: "Drawings", sections: [{ title: "", rows: [{ kind: "buttons", buttons: [{ id: "new", label: "New drawing…", enabled: true, primary: true }] }] }], warn: o.error, info: "A drawing is a sheet of views of the model: the front, top and right of a part, with its title block." };
  const view = d.views.find((v) => v.id === selected) ?? null;
  const dirs = VIEW_DIRS.map((dir) => ({ dir, ok: view ? (dir === "iso" ? true : canProject(d, view, dir) && !d.views.some((v) => v.from === view.id && v.dir === dir)) : true }));
  return {
    title: d.name,
    warn: o.error,
    info,
    sections: [
      { title: "Drawing", rows: [
        ...(drawings.length > 1 ? [{ kind: "choice" as const, id: "drawing", label: "Open", value: d.id, choices: drawings.map((x) => ({ value: x.id, label: x.name })) }] : []),
        { kind: "text", id: "name", label: "Name", value: d.name },
        { kind: "buttons", buttons: [{ id: "new", label: "New…", enabled: true }, { id: "sheet", label: "New sheet like this", enabled: true }, { id: "delete", label: "Delete drawing", enabled: true }, { id: "save", label: "Save SVG", enabled: d.views.length > 0, why: "there are no views to save" }] },
      ] },
      { title: "Views", rows: [
        { kind: "list", id: "pick", items: d.views.map((v) => ({ value: v.id, label: `${v.from ? "↳ " : ""}${viewCaption(v)}` })), value: selected ?? "", empty: "No views yet: add one." },
        { kind: "choice", id: "addview", label: view ? `Add view from ${dirLabel(view.dir)}` : "Add view", value: "", choices: [{ value: "", label: "Choose…" }, ...dirs.filter((x) => x.ok).map((x) => ({ value: x.dir, label: dirLabel(x.dir) }))] },
        ...(view ? [{ kind: "choice" as const, id: "scale", label: "Scale", value: String(view.scale), choices: (STANDARD_SCALES.includes(view.scale) ? [...STANDARD_SCALES] : [...STANDARD_SCALES, view.scale].sort((a, b) => a - b)).map((s) => ({ value: String(s), label: scaleText(s) })), note: "The scale of this view and the views projected from it." }] : []),
        { kind: "check", id: "hidden", label: "Hidden lines (dashed)", value: d.views.length > 0 && d.views.every((v) => v.hidden) },
        { kind: "buttons", buttons: [{ id: "update", label: "Update from model", enabled: true }, { id: "fit", label: "Fit scale", enabled: d.views.length > 0, why: "there are no views yet" }, { id: "deleteview", label: "Delete view", enabled: !!view, why: "select a view first" }] },
      ] },
      { title: "Sheet", rows: [
        { kind: "choice", id: "size", label: "Size", value: d.size, choices: SHEET_SIZES.map((s) => ({ value: s, label: sizeLabel(s) })) },
        { kind: "check", id: "portrait", label: "Portrait", value: d.portrait },
        { kind: "choice", id: "angle", label: "Projection", value: d.angle, choices: [{ value: "first", label: "First angle (ISO)" }, { value: "third", label: "Third angle (ANSI)" }], note: "Third angle puts the top view above the front view, first angle below it." },
      ] },
      { title: "Title block", rows: [
        { kind: "text", id: "title", label: "Title", value: d.block.title },
        { kind: "text", id: "company", label: "Company (all sheets)", value: d.block.company },
        { kind: "text", id: "drawnBy", label: "Drawn by (all sheets)", value: d.block.drawnBy },
        { kind: "text", id: "date", label: "Date", value: d.block.date },
        { kind: "text", id: "material", label: "Material (all sheets)", value: d.block.material },
        { kind: "text", id: "revision", label: "Revision (all sheets)", value: d.block.revision },
      ] },
    ],
  };
}

/** A change of one row of the panel: the drawing after it (and the view to have selected), or why not. `lines` fit the views again when the sheet changes. */
export function panelChange(scene: Scene, d: Drawing, selected: string | null, id: string, value: string | boolean | number, lines: Record<string, ViewPieces>): Result<{ drawing: Drawing; select: string | null }> {
  const text = String(value);
  const keep = (drawing: Drawing): Result<{ drawing: Drawing; select: string | null }> => ok({ drawing, select: selected });
  switch (id) {
    case "name": return keep({ ...d, name: text.trim() || d.name });
    case "size": return isSheetSize(text) ? keep(applyProperties(d, { name: d.name, size: text, portrait: d.portrait, angle: d.angle, ...blockOf(d) }, lines)) : err(`${text} is not a sheet size`);
    case "portrait": return keep(applyProperties(d, { name: d.name, size: d.size, portrait: value === true, angle: d.angle, ...blockOf(d) }, lines));
    case "angle": return keep({ ...d, angle: text === "third" ? "third" : "first" });
    case "title": case "company": case "drawnBy": case "date": case "material": case "revision": return keep(withBlock(d, { [id]: text }));
    case "hidden": return keep(withHidden(d, value === true));
    case "scale": { if (!selected) return err("select a view first"); const s = Number(text); return s > 0 ? ok({ drawing: withScale(d, selected, s), select: selected }) : err("that is not a scale"); }
    case "addview": return text ? applyAction(scene, d, { kind: "addView", dir: text as ViewDir, from: selected && text !== "iso" ? selected : null }, lines) : err("choose a direction");
  }
  return err(`${id} is not something the panel changes`);
}
const blockOf = (d: Drawing): Record<string, string> => ({ ...d.block });

// ---- the ring ----
/** The ring's items as the ring has them (`ui/ring.ts`'s `RingItem`; the interaction layer does not import the window). */
export interface RingNode { id: string; label: string; icon: string; enabled: boolean; why: string | null; children?: RingNode[] }
const RING_SCALES: readonly number[] = [1 / 20, 1 / 10, 1 / 5, 1 / 2, 1, 2, 5, 10];

/** The ring of the right click on the sheet: views, measuring, scale, hidden lines, deleting the view selected, saving, the whole sheet in view, and the panel, the views made again from the model, and the way back to 3D modeling. */
export function drawingRing(d: Drawing | null, selected: string | null, tool: MeasureTool | null): RingNode[] {
  if (!d) return [{ id: "drawing:new", label: "New drawing…", icon: "add", enabled: true, why: null }, { id: "drawing:panel", label: "Show or hide the drawing's panel", icon: "pencil", enabled: true, why: null }, { id: "drawing:close", label: "Back to 3D modeling", icon: "body", enabled: true, why: null }];
  const view = d.views.find((v) => v.id === selected) ?? null;
  const none = d.views.length === 0;
  const picks = (dir: ViewDir): RingNode => {
    const refused = view && dir !== "iso" ? (!canProject(d, view, dir) ? `${dirLabel(dir)} is that view's own direction, or the opposite` : d.views.some((v) => v.from === view.id && v.dir === dir) ? `there is a ${dirLabel(dir).toLowerCase()} view projected from it already` : null) : null;
    return { id: `drawing:add:${dir}`, label: view && dir !== "iso" ? `${dirLabel(dir)} (from ${dirLabel(view.dir)})` : dirLabel(dir), icon: "add", enabled: !refused, why: refused };
  };
  return [
    { id: "drawing:views", label: "Add a view", icon: "eye", enabled: true, why: null, children: VIEW_DIRS.map(picks) },
    { id: "drawing:measure", label: "Measure", icon: "dimension", enabled: !none, why: "there are no views to measure yet", children: [
      { id: "drawing:measure:distance", label: tool === "distance" ? "Distance (on)" : "Distance between two points", icon: "hdistance", enabled: true, why: null },
      { id: "drawing:measure:radius", label: tool === "radius" ? "Circle (on)" : "Diameter and radius of a circle", icon: "radius", enabled: true, why: null },
      ...(tool ? [{ id: "drawing:measure:off", label: "Stop measuring", icon: "cross", enabled: true, why: null }] : []),
    ] },
    { id: "drawing:scale", label: "Scale", icon: "scale", enabled: !none, why: "there are no views yet", children: [
      { id: "drawing:scale:fit", label: "Fit the views to the sheet", icon: "scale", enabled: true, why: null },
      ...RING_SCALES.map((s) => ({ id: `drawing:scale:${s}`, label: view ? `Scale ${scaleText(s)}` : `Scale ${scaleText(s)} (select a view first)`, icon: "scale", enabled: !!view, why: "select a view first" })),
    ] },
    { id: "drawing:hidden", label: d.views.length > 0 && d.views.every((v) => v.hidden) ? "Hide the hidden lines" : "Show the hidden lines", icon: d.views.length > 0 && d.views.every((v) => v.hidden) ? "eyeOff" : "eye", enabled: !none, why: "there are no views yet" },
    { id: "drawing:delete", label: "Delete the view selected", icon: "trash", enabled: !!view, why: "select a view first" },
    { id: "drawing:update", label: "Update the views from the model", icon: "redo", enabled: !none, why: "there are no views yet" },
    { id: "drawing:sheet", label: "New sheet like this one", icon: "add", enabled: true, why: null },
    { id: "drawing:save", label: "Save the sheet as SVG", icon: "copy", enabled: !none, why: "there are no views to save" },
    { id: "drawing:zoom", label: "Show the whole sheet", icon: "orient", enabled: true, why: null },
    { id: "drawing:panel", label: "Show or hide the drawing's panel", icon: "pencil", enabled: true, why: null },
    { id: "drawing:close", label: "Back to 3D modeling", icon: "body", enabled: true, why: null },
  ];
}
/** The why of every item of a ring, by id (a dimmed bubble says it when pressed). */
export const ringWhy = (items: readonly RingNode[]): Map<string, string> => { const m = new Map<string, string>(); const go = (l: readonly RingNode[]): void => { for (const i of l) { if (i.why) m.set(i.id, i.why); if (i.children) go(i.children); } }; go(items); return m; };

export type RingChoice = { kind: "action"; action: DrawingAction } | { kind: "tool"; tool: MeasureTool | null } | { kind: "ui"; what: "save" | "zoom" | "close" | "panel" | "update" | "new" | "sheet" };
/** What a bubble of the ring comes to (null for one that only opens a ring of its own). */
export function ringChoice(id: string, d: Drawing | null, selected: string | null): RingChoice | null {
  const [, kind, arg] = id.split(":");
  if (kind === "add" && arg) return { kind: "action", action: { kind: "addView", dir: arg as ViewDir, from: selected && arg !== "iso" ? selected : null } };
  if (kind === "scale" && arg === "fit") return { kind: "action", action: { kind: "refit" } };
  if (kind === "scale" && arg && selected) return { kind: "action", action: { kind: "scale", view: selected, scale: Number(arg) } };
  if (kind === "measure" && (arg === "distance" || arg === "radius")) return { kind: "tool", tool: arg };
  if (kind === "measure" && arg === "off") return { kind: "tool", tool: null };
  if (kind === "hidden" && d) return { kind: "action", action: { kind: "hidden", on: !(d.views.length > 0 && d.views.every((v) => v.hidden)) } };
  if (kind === "delete" && selected) return { kind: "action", action: { kind: "deleteView", view: selected } };
  if (kind === "save" || kind === "zoom" || kind === "close" || kind === "panel" || kind === "update" || kind === "new" || kind === "sheet") return { kind: "ui", what: kind };
  return null;
}

// ---- measuring ----
export type MeasureTool = "distance" | "radius";
/** A place a measure can be taken from: the end of a line or an arc, or the centre of a circle, on the sheet (millimetres, y up) and the view it belongs to. */
export interface Snap { view: string; at: [number, number]; kind: "end" | "centre" }
export interface Measure { kind: MeasureTool; view: string; a: [number, number]; b?: [number, number]; r?: number; /** what is written on the sheet */ label: string; /** what is said in the notice */ said: string }

/** Every place on the sheet a distance can be measured from. */
export function snapsOf(d: Drawing, lines: Record<string, ViewPieces>): Snap[] {
  const out: Snap[] = [];
  for (const p of layout(d, lines)) {
    const l = lines[p.view.id];
    if (!l) continue;
    for (const q of p.view.hidden ? [...l.visible, ...l.hidden] : l.visible) {
      if (q.k === "line" || q.k === "arc") out.push({ view: p.view.id, at: onSheet(p, q.a), kind: "end" }, { view: p.view.id, at: onSheet(p, q.b), kind: "end" });
      else if (q.k === "circle") out.push({ view: p.view.id, at: onSheet(p, q.c), kind: "centre" });
      else if (q.pts.length) out.push({ view: p.view.id, at: onSheet(p, q.pts[0]!), kind: "end" }, { view: p.view.id, at: onSheet(p, q.pts[q.pts.length - 1]!), kind: "end" });
    }
  }
  return out;
}
/** The place nearest a point of the sheet, within `tol` millimetres of it. */
export function nearestSnap(snaps: readonly Snap[], p: readonly [number, number], tol = 4): Snap | null {
  let best: Snap | null = null, bd = tol;
  for (const s of snaps) { const dd = Math.hypot(s.at[0] - p[0], s.at[1] - p[1]); if (dd <= bd) { best = s; bd = dd; } }
  return best;
}
/** The distance between two places, in the model's own size (the scale undone); both must be in one view. */
export function distanceBetween(d: Drawing, a: Snap, b: Snap): Result<Measure> {
  if (a.view !== b.view) return err("pick both points in one view: a distance between two views has no one scale");
  const v = d.views.find((x) => x.id === a.view);
  if (!v) return err("that view is not there any more");
  const [dx, dy] = [(b.at[0] - a.at[0]) / v.scale, (b.at[1] - a.at[1]) / v.scale];
  const len = Math.hypot(dx, dy);
  return ok({ kind: "distance", view: a.view, a: a.at, b: b.at, label: lengthWithUnit(len), said: `${lengthWithUnit(len)} (across ${lengthText(Math.abs(dx))}, up ${lengthText(Math.abs(dy))})` });
}
/** The circle of a view the point is on (within `tol` of its line) or at the centre of, nearest first. */
export function circleNear(d: Drawing, lines: Record<string, ViewPieces>, p: readonly [number, number], tol = 3): { view: string; at: [number, number]; r: number; model: number } | null {
  let best: { view: string; at: [number, number]; r: number; model: number } | null = null, bd = tol;
  for (const pl of layout(d, lines)) {
    for (const q of lines[pl.view.id]?.visible ?? []) {
      if (q.k !== "circle") continue;
      const at = onSheet(pl, q.c), r = q.r * pl.view.scale;
      const dd = Math.min(Math.abs(Math.hypot(p[0] - at[0], p[1] - at[1]) - r), Math.hypot(p[0] - at[0], p[1] - at[1]));
      if (dd <= bd) { best = { view: pl.view.id, at, r, model: q.r }; bd = dd; }
    }
  }
  return best;
}
export const radiusOf = (c: { view: string; at: [number, number]; r: number; model: number }): Measure => ({ kind: "radius", view: c.view, a: c.at, r: c.r, label: `Ø ${lengthWithUnit(2 * c.model)}`, said: `Ø ${lengthWithUnit(2 * c.model)}, radius ${lengthWithUnit(c.model)}` });

const BLUE = "#2b6fd6";
const num = (v: number): string => String(Math.round(v * 1000) / 1000);
/** The marks of the measures, the first point waiting for its second and the place under the pointer, as SVG over the sheet (the page's coordinates: millimetres from the upper left corner). */
export function measureOverlay(d: Drawing, ms: readonly Measure[], pending: Snap | null, hover: Snap | null, circleHover: { at: [number, number]; r: number } | null): string {
  const H = sheetMm(d)[1];
  const P = (p: readonly [number, number]): string => `${num(p[0])} ${num(H - p[1])}`;
  const out: string[] = [];
  const text = (at: readonly [number, number], t: string): string => `<text x="${num(at[0])}" y="${num(H - at[1])}" font-size="3.6" text-anchor="middle" fill="${BLUE}" stroke="#fff" stroke-width="1.1" paint-order="stroke">${t.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`;
  const cross = (at: readonly [number, number], big = false): string => { const k = big ? 2.2 : 1.4; return `<path d="M${num(at[0] - k)} ${num(H - at[1] - k)}l${num(2 * k)} ${num(2 * k)}M${num(at[0] - k)} ${num(H - at[1] + k)}l${num(2 * k)} ${num(-2 * k)}" stroke="${BLUE}" stroke-width="0.35" fill="none"/>`; };
  for (const m of ms) {
    if (m.kind === "distance" && m.b) {
      out.push(`<path d="M${P(m.a)}L${P(m.b)}" stroke="${BLUE}" stroke-width="0.35" fill="none"/>`, cross(m.a), cross(m.b), text([(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2 + 3], m.label));
    } else if (m.kind === "radius" && m.r !== undefined) {
      out.push(`<circle cx="${num(m.a[0])}" cy="${num(H - m.a[1])}" r="${num(m.r)}" stroke="${BLUE}" stroke-width="0.5" fill="none"/>`, cross(m.a), text([m.a[0], m.a[1] + m.r + 4], m.label));
    }
  }
  if (pending) out.push(cross(pending.at, true));
  if (hover) out.push(`<circle cx="${num(hover.at[0])}" cy="${num(H - hover.at[1])}" r="1.8" stroke="${BLUE}" stroke-width="0.35" fill="none"/>`);
  if (circleHover) out.push(`<circle cx="${num(circleHover.at[0])}" cy="${num(H - circleHover.at[1])}" r="${num(circleHover.r)}" stroke="${BLUE}" stroke-width="0.6" stroke-dasharray="1.5 1" fill="none"/>`);
  return out.length ? `<g pointer-events="none">${out.join("")}</g>` : "";
}
