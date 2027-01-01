// WORKING IN A DRAWING with the app's own interface (`dec_drawings`, `in_2711`): the panel on the left that holds the drawing's set-up (its sheet, views and title block), the ring of the right click that holds the
// tools for working on the sheet (add a view, measure, scale), and the measuring itself. This file says what each shows and what each choice comes to; the windows only draw it and report (`ui/drawingbox.ts`,
// `ui/ring.ts`, `ui/drawingstage.ts`). A change of the drawing is a `setDrawing` command, made by the page from what this gives.
import type { Op } from "../operation/sheetops.ts";
import { t } from "../shared/i18n.ts";
import type { Scene } from "../operation/scene.ts";
import { withMark, typedNumber } from "../shared/numbers.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Drawing, ViewDir, ViewPieces } from "../operation/drawing.ts";
import { SHEET_SIZES, styleOf, inkOf, linePoints, textPoints, POINTS, STANDARD_SCALES, dirLabel, isSheetSize, layout, scaleText, sheetMm, viewCaption, VIEW_DIRS } from "../operation/drawing.ts";
import type { DrawingAction } from "./drawings.ts";
import { applyProperties, refit, withBlock, withHidden } from "./drawings.ts";
import type { DimRef } from "../operation/drawing.ts";
import type { Picked } from "../operation/drawingdim.ts";
import { dimensionItems, dimensionLost, dimensionOverlay, dimensionUnsure, kindOf, pickAt, pickOps, sheetPoint, viewPoint } from "../operation/drawingdim.ts";
import { DENOMINATORS, styleNow, type NumberStyle } from "../shared/units.ts";

// ---- the panel ----
export type PanelRow =
  | { kind: "choice"; id: string; label: string; value: string; choices: { value: string; label: string }[]; note?: string }
  | { kind: "text"; id: string; label: string; value: string }
  | { kind: "check"; id: string; label: string; value: boolean }
  | { kind: "sheets"; /** the views of the selected sheet, a row each; `exploded`: the view can be drawn apart, and is or is not */ views: { value: string; label: string; exploded?: boolean }[]; /** the view selected */ view: string; /** the blocks of the views are open */ adding: boolean; tiles: ViewTile[] }
  | { kind: "list"; id: string; items: { value: string; label: string }[]; value: string; empty: string }
  | { kind: "buttons"; buttons: { id: string; label: string; enabled: boolean; why?: string; primary?: boolean }[] };
export interface PanelDesc { title: string; sections: { title: string; rows: PanelRow[] }[]; warn: string | null }

/** The choice of the sheet's format row: its own style's name, or "same" while it has none. */
const styleChoice = (d: Drawing): string => (!d.style ? "same" : d.style.kind !== "decimal" ? d.style.kind : d.style.system);
const sizeLabel = (s: (typeof SHEET_SIZES)[number]): string => `${s}  (${sheetMm({ size: s, portrait: false }).map((n) => withMark(String(+n.toFixed(1)))).join(" × ")} mm)`;

/** What the scale row shows: the sheet's own, "fit" while the app chooses, else what the views have. */
const scaleChoice = (d: Drawing): string => (d.scale ? String(d.scale) : d.auto || !d.views[0] ? "fit" : String(d.views[0].scale));
/** What the panel shows: the selected sheet's views (each with a bin) and its settings; with no sheet selected, only how to get one. Everything else about a view is on the sheet and in the ring. */
export function drawingPanel(d: Drawing | null, selected: string | null, o: { error: string | null; adding?: boolean; /** there is a body to show */ bodies?: boolean; /** the bodies can be drawn apart */ apart?: boolean; /** the model's outline from each direction (`viewPictures`) */ pictures?: Partial<Record<ViewDir, Uint8Array>> | null; /** the model has no sheet at all */ none?: boolean }): PanelDesc {
  if (!d) return { title: "Drawings", sections: [{ title: "", rows: [{ kind: "buttons", buttons: [{ id: "new", label: "Add sheet", enabled: true }] }] }], warn: o.error ?? (o.none ? null : "click a sheet to see its settings") };
  const sheet: PanelRow = { kind: "sheets", view: selected ?? "", adding: !!o.adding, tiles: viewTiles(d, o.bodies !== false, o.pictures), views: d.views.map((v) => ({ value: v.id, label: `${v.from ? "↳ " : ""}${viewCaption(v)}`, ...(v.apart || o.apart ? { exploded: !!v.apart } : {}) })) };
  return {
    title: "Drawings",
    warn: o.error ?? (o.adding && o.bodies === false ? "nothing to draw yet: make a body first" : null),
    sections: [
      { title: "", rows: [sheet] },
      { title: "Views", rows: [
        { kind: "choice", id: "scale", label: "Scale", value: scaleChoice(d), choices: [{ value: "fit", label: scaleChoice(d) === "fit" && d.views[0] ? `${scaleText(d.views[0].scale)} · ${t("Fit to sheet")}` : "Fit to sheet" }, ...[...new Set([...STANDARD_SCALES, ...(d.scale ? [d.scale] : []), ...(d.views[0] ? [d.views[0].scale] : [])])].sort((a, b) => a - b).map((s) => ({ value: String(s), label: scaleText(s) }))] },
        ...(d.views.length ? [{ kind: "check" as const, id: "hidden", label: "Hidden lines", value: d.views.every((v) => v.hidden) }] : []),
        { kind: "choice", id: "angle", label: "Projection", value: d.angle, choices: [{ value: "first", label: "First angle (ISO)" }, { value: "third", label: "Third angle (ANSI)" }] },
      ] },
      { title: "Sheet", rows: [
        { kind: "choice", id: "size", label: "Size", value: d.size, choices: SHEET_SIZES.map((s) => ({ value: s, label: sizeLabel(s) })) },
        { kind: "check", id: "portrait", label: "Portrait", value: d.portrait },
        { kind: "text", id: "inkText", label: "Text size (pt)", value: String(textPoints(d)) },
        { kind: "text", id: "inkLine", label: "Line weight (pt)", value: String(linePoints(d)) },
        // how lengths are written on this sheet (`dec_length_formats`): its own, or as Settings has it; the smallest fraction only where the sheet's own format uses fractions
        { kind: "choice", id: "style", label: "Dimension format", value: styleChoice(d), choices: [{ value: "same", label: "Same as Settings" }, { value: "mm", label: "Millimetres" }, { value: "in", label: "Inches (decimal)" }, { value: "fractional", label: "Fractional inches" }, { value: "feet", label: "Feet and inches" }] },
        ...(d.style && d.style.kind !== "decimal" ? [{ kind: "choice" as const, id: "styleDenom", label: "Smallest fraction", value: String(d.style.denom), choices: DENOMINATORS.map((n) => ({ value: String(n), label: `1/${n} inch` })) }] : []),
        { kind: "buttons", buttons: [{ id: "deletesheet", label: "Delete sheet", enabled: true }] },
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
    case "inkText": case "inkLine": { // (typed in points, kept as the multiple of the usual size, `in_2741`)
      const pt = typedNumber(text.replace(/\s*(pt|points?)\s*$/i, "").trim()) ?? NaN/* (a decimal comma is read, as in every number box, `dec_typed_numbers_are_read`, `in_4151`) */, [lo, hi] = id === "inkText" ? [4, 72] : [0.2, 8];
      if (!(pt >= lo && pt <= hi)) return err(`${text} is not a size in points (${lo} to ${hi})`);
      const k = inkOf(d); return keep({ ...d, ink: { ...k, [id === "inkText" ? "text" : "line"]: pt / POINTS[id === "inkText" ? "text" : "line"] } });
    }
    case "style": { // (its own way of writing lengths, or none: Settings', `dec_length_formats`)
      if (text === "same") { const { style: _own, ...rest } = d; return keep(rest); }
      const denom = d.style?.denom ?? styleNow().denom;
      const style: NumberStyle | null = text === "mm" ? { system: "mm", kind: "decimal", denom } : text === "in" ? { system: "in", kind: "decimal", denom } : text === "fractional" || text === "feet" ? { system: "in", kind: text, denom } : null;
      return style ? keep({ ...d, style }) : err(`${text} is not a way of writing lengths`);
    }
    case "styleDenom": { const n = DENOMINATORS.find((x) => String(x) === text); return n && d.style ? keep({ ...d, style: { ...d.style, denom: n } }) : err(`${text} is not a smallest fraction`); }
    case "hidden": return keep(withHidden(d, value === true));
    case "angle": return keep({ ...d, angle: text === "third" ? "third" : "first" });
    case "scale": { // (one scale for every view of the sheet, or the one that fits)
      if (text === "fit") return keep(refit(d, lines));
      const s = Number(text);
      return s > 0 && Number.isFinite(s) ? keep({ ...d, scale: s, views: d.views.map((v) => ({ ...v, scale: s })) }) : err(`${text} is not a scale`);
    }
    case "title": case "company": case "drawnBy": case "date": case "material": case "revision": return keep(withBlock(d, { [id]: text }));
  }
  return err(`${id} is not something the panel changes`);
}
const blockOf = (d: Drawing): Record<string, string> => ({ ...d.block });

// ---- the ring ----
/** The ring's items as the ring has them (`ui/ring.ts`'s `RingItem`; the interaction layer does not import the window). */
export interface RingNode { id: string; label: string; icon: string; enabled: boolean; why: string | null; children?: RingNode[] }
/** The ratios the ring offers for a view, smallest first. */
export const RING_SCALES: readonly number[] = [1 / 20, 1 / 10, 1 / 5, 1 / 2, 1, 2, 5, 10];
/** The scale after `s` among the ring's (a key steps through them, `in_2739`): the next larger one, and after the largest the smallest again. A scale typed in the panel that is none of them goes to the next larger. */
export const nextRingScale = (s: number): number => RING_SCALES.find((x) => x > s * (1 + 1e-9)) ?? RING_SCALES[0]!;
/**
 * Why a tool of the sheet cannot be run by its key now, or null when it can (`in_2739`): what its bubble of the ring needs. `id` is the ring item's ("drawing:note"). The scale of a view needs the view (the ring
 * shows Scale only on one); fitting and the hidden lines are of all the views, so they need only that there is one (the ring shows them on a view; a key has no view under it: the AI's choice).
 */
export function sheetToolWhy(id: string, d: Drawing | null, selected: string | null): string | null {
  const [, kind, arg] = id.split(":");
  if (kind === "new") return null;
  if (!d) return "there is no drawing here: New drawing makes one";
  if (kind === "note" || kind === "views") return null;
  if (!d.views.length) return "there is no view on this sheet yet: Add views makes them";
  if (kind === "scale" && arg !== "fit" && arg !== "tool" && !d.views.some((v) => v.id === selected)) return "select a view first: the scale is a view's own";
  if (kind === "explode" && !d.views.some((v) => v.id === selected)) return "select a view first";
  return null;
}

/**
 * The ring of the right click on the sheet (`in_2720`), kept small: **Measure** (the dimension tool, the tool of rest: in hand whenever no other is, `in_2741`) and **Add a view**; with a view selected also its **Scale**, its
 * **Hidden lines** and **Delete view**; with a dimension selected, **Delete dimension**. The rest (the way back, updating, the sheet's settings) is in the ⋯ list, the bar and the panel.
 */
/** The tolerances the ring offers on a dimension (`dec_dimension_tolerance`), in the sheet's units: none, the same either way, and one way only; the ids carry millimetres. */
const tolChoices = (system: "mm" | "in"): RingNode[] => {
  const sym = system === "in" ? [["0.001", 0.0254], ["0.005", 0.127], ["0.010", 0.254], ["0.030", 0.762]] as const : [["0.05", 0.05], ["0.1", 0.1], ["0.2", 0.2], ["0.5", 0.5]] as const;
  const mark = system === "in" ? '"' : " mm";
  const one = sym[1]!;
  return [
    { id: "drawing:tol:none", label: "No tolerance", icon: "dimension", enabled: true, why: null },
    ...sym.map(([name, mm]) => ({ id: `drawing:tol:${mm}:${mm}`, label: `±${name}${mark}`, icon: "dimension", enabled: true, why: null })),
    { id: `drawing:tol:${one[1]}:0`, label: `+${one[0]} / 0`, icon: "dimension", enabled: true, why: null },
    { id: `drawing:tol:0:${one[1]}`, label: `0 / −${one[0]}`, icon: "dimension", enabled: true, why: null },
  ];
};
export function drawingRing(d: Drawing | null, selected: string | null, tool: MeasureTool | null, dim: string | null = null, apart = false): RingNode[] {
  if (!d) return [{ id: "drawing:new", label: "New drawing", icon: "add", enabled: true, why: null }];
  const view = d.views.find((v) => v.id === selected) ?? null;
  const hiddenOn = d.views.length > 0 && d.views.every((v) => v.hidden);
  return [
    { id: "drawing:dimension", label: tool === "dimension" ? "Measure (the tool when none other is in hand)" : "Measure", icon: "tape", enabled: true, why: null },
    { id: "drawing:note", label: tool === "note" ? "Note (in hand: a right click puts it away)" : "Note", icon: "note", enabled: true, why: null },
    { id: "drawing:views", label: view ? "Add views from this one" : "Add views", icon: "viewAdd", enabled: true, why: null },
    ...(view ? [
      { id: "drawing:scale", label: "Scale", icon: "scale", enabled: true, why: null, children: [
        { id: "drawing:scale:fit", label: "Fit all the views to the sheet", icon: "scale", enabled: true, why: null },
        { id: "drawing:scale:tool", label: tool === "scale" ? "Scale (in hand: a right click puts it away)" : "Scale: drag the view, or type the number", icon: "scale", enabled: true, why: null },
      ] },
      { id: "drawing:hidden", label: hiddenOn ? "Hide the hidden lines" : "Show the hidden lines", icon: hiddenOn ? "hiddenHide" : "hiddenShow", enabled: true, why: null },
      ...(view.apart || apart ? [{ id: "drawing:explode", label: view.apart ? "Assembled view" : "Exploded view", icon: "explode", enabled: true, why: null }] : []),
      { id: "drawing:delete", label: "Delete this view", icon: "trash", enabled: true, why: null },
    ] : []),
    ...(dim ? [{ id: "drawing:tol", label: "Tolerance", icon: "dimension", enabled: true, why: null, children: tolChoices(styleOf(d).system) }] : []),
    ...(dim && dimensionUnsure(d, dim) ? [{ id: "drawing:keep", label: "Keep it: this dimension is right", icon: "dimension", enabled: true, why: null }] : []),
    ...(dim && dimensionLost(d, dim) ? [{ id: "drawing:repick", label: "Pick again", icon: "pointer", enabled: true, why: null }] : []),
    ...(dim ? [{ id: "drawing:delete", label: "Delete this dimension", icon: "trash", enabled: true, why: null }] : []),
    { id: "drawing:pages", label: "All sheets", icon: "insertfile", enabled: true, why: null },
    { id: "drawing:sheet", label: "Sheet: its text, lines, paper and projection", icon: "paint", enabled: true, why: null },
  ];
}
/** The why of every item of a ring, by id (a dimmed bubble says it when pressed). */
export const ringWhy = (items: readonly RingNode[]): Map<string, string> => { const m = new Map<string, string>(); const go = (l: readonly RingNode[]): void => { for (const i of l) { if (i.why) m.set(i.id, i.why); if (i.children) go(i.children); } }; go(items); return m; };

export type RingChoice = { kind: "action"; action: DrawingAction } | { kind: "tool"; tool: MeasureTool | null } | { kind: "repick"; id: string } | { kind: "ui"; what: "zoom" | "close" | "panel" | "update" | "new" | "views" | "pages" | "sheet" | "explode" };
/** What a bubble of the ring comes to (null for one that only opens a ring of its own). */
export function ringChoice(id: string, d: Drawing | null, selected: string | null, dim: string | null = null): RingChoice | null {
  const [, kind, arg] = id.split(":");
  if (kind === "views") return { kind: "ui", what: "views" };
  if (kind === "explode") return { kind: "ui", what: "explode" }; // (the page knows how the exploded view stands)
  if (kind === "scale" && arg === "tool") return { kind: "tool", tool: "scale" }; // (the Scale tool: a view is dragged bigger or smaller, and the number in its bubble is typed over, `in_2768`)
  if (kind === "scale" && arg === "fit") return { kind: "action", action: { kind: "refit" } };
  if (kind === "scale" && arg === "next") { const v = d?.views.find((x) => x.id === selected); return v ? { kind: "action", action: { kind: "scale", view: v.id, scale: nextRingScale(v.scale) } } : null; } // (a key's: no bubble of the ring, `in_2739`)
  if (kind === "scale" && arg && selected && Number.isFinite(Number(arg))) return { kind: "action", action: { kind: "scale", view: selected, scale: Number(arg) } };
  if (kind === "dimension") return { kind: "tool", tool: "dimension" };
  if (kind === "note") return { kind: "tool", tool: "note" };
  if (kind === "hidden" && d) return { kind: "action", action: { kind: "hidden", on: !(d.views.length > 0 && d.views.every((v) => v.hidden)) } };
  if (kind === "tol" && dim) { const [, , p, q] = id.split(":"); return { kind: "action", action: { kind: "tolerance", id: dim, tol: p === "none" ? null : { plus: Number(p), minus: Number(q) } } }; }
  if (kind === "keep" && dim) return { kind: "action", action: { kind: "keepDim", id: dim } };
  if (kind === "repick" && dim) return { kind: "repick", id: dim };
  if (kind === "delete" && dim) return { kind: "action", action: { kind: "deleteDim", id: dim } };
  if (kind === "delete" && selected) return { kind: "action", action: { kind: "deleteView", view: selected } };
  if (kind === "zoom" || kind === "close" || kind === "panel" || kind === "update" || kind === "new" || kind === "views" || kind === "pages" || kind === "sheet") return { kind: "ui", what: kind };
  return null;
}

// ---- adding views (`in_2733`) ----
/** One block of the views: a direction, its name, whether the sheet has it, and whether it can be pressed. */
export interface ViewTile { dir: ViewDir; label: string; on: boolean; enabled: boolean; picture?: Uint8Array }
function viewTiles(d: Drawing, bodies: boolean, pictures?: Partial<Record<ViewDir, Uint8Array>> | null): ViewTile[] {
  return VIEW_DIRS.map((dir): ViewTile => { const on = d.views.some((v) => v.dir === dir); const picture = pictures?.[dir]; return { dir, label: dirLabel(dir), on, enabled: on || bodies, ...(picture ? { picture } : {}) }; });
}

// ---- dimensioning (`in_2717`) ----
export type MeasureTool = "dimension" | "note" | "scale";
/** A note being set: the place of a view it points at (the view's frame); it follows the pointer, faded, until the click that sets it down. */
export interface NoteDraft { view: string; tip: [number, number]; /** the thing picked (shown in teal while the words are typed) */ pick?: Picked; /** the words typed so far, before the note is set down */ text?: string; /** further places noted (shift click) */ more?: [number, number][]; /** where the words stand (the view's frame) */ at?: [number, number] }
/** The place a click at this point of the sheet notes: the nearest point of the line, curve or corner under it, or the point itself when it is on a view. */
export function noteTarget(d: Drawing, lines: Record<string, ViewPieces>, p: readonly [number, number], tol?: number): NoteDraft | null {
  const pk = pickAt(d, lines, p, true, tol);
  if (pk) {
    const r = pk.ref;
    if (r.k === "point") return { view: pk.view, tip: r.p, pick: pk };
    const q = viewPoint(d, lines, pk.view, p);
    if (!q) return null;
    if (r.k === "line") { const ab: [number, number] = [r.b[0] - r.a[0], r.b[1] - r.a[1]]; const t = Math.max(0, Math.min(1, ((q[0] - r.a[0]) * ab[0] + (q[1] - r.a[1]) * ab[1]) / ((ab[0] * ab[0] + ab[1] * ab[1]) || 1))); return { view: pk.view, tip: [r.a[0] + ab[0] * t, r.a[1] + ab[1] * t], pick: pk }; }
    const dist = Math.hypot(q[0] - r.c[0], q[1] - r.c[1]) || 1;
    return { view: pk.view, tip: [r.c[0] + ((q[0] - r.c[0]) / dist) * r.r, r.c[1] + ((q[1] - r.c[1]) / dist) * r.r], pick: pk };
  }
  const pl = layout(d, lines).find((x) => p[0] >= x.box.x - 3 && p[0] <= x.box.x + x.box.w + 3 && p[1] >= x.box.y - 3 && p[1] <= x.box.y + x.box.h + 3);
  const q = pl ? viewPoint(d, lines, pl.view.id, p) : null;
  return pl && q ? { view: pl.view.id, tip: q } : null;
}
/** A dimension being set: the things picked so far (one or two), whether Shift was held at the first pick (then two things are wanted), and where the pointer is on the sheet. */
export interface DimDraft { view: string; picks: Picked[]; shift: boolean }
export interface DimStep {
  draft: DimDraft | null;
  /** the dimension to set down now (a view, what it measures and where, in the view's frame) */
  place?: { view: string; a: DimRef; b?: DimRef; at: [number, number] };
  say?: string;
}
const same = (a: DimRef, b: DimRef): boolean => JSON.stringify(a) === JSON.stringify(b);
/** The words said as a dimension is placed: what it measures. */
const KIND_WORDS = { length: "length", distance: "distance", angle: "angle", radius: "radius", diameter: "diameter" } as const;
/**
 * A click on the sheet while dimensioning, as the ways of it are (`in_2717`). With nothing picked, it picks (a line, a curve or a corner; corners are always on offer, `in_2722`). With one picked: a curve is set down where the click is;
 * a line is set down there too, unless the click is on another line (then that is the second, and the next click sets it down); with Shift held at the first pick two things are wanted (corners or lines), and the
 * click on empty paper only says so. With two picked, the click sets it down.
 */
export function dimClick(d: Drawing, lines: Record<string, ViewPieces>, draft: DimDraft | null, p: readonly [number, number], shift: boolean, tol?: number): DimStep {
  const here = (view: string): [number, number] | null => viewPoint(d, lines, view, p);
  if (!draft) {
    const pk = pickAt(d, lines, p, true, tol);
    if (!pk) return { draft: null, say: "click a line, a curve or a corner of a view" };
    return { draft: { view: pk.view, picks: [pk], shift } };
  }
  const first = draft.picks[0]!;
  const wantsSecond = draft.picks.length === 1 && first.ref.k !== "curve" && (draft.shift || first.ref.k === "point");
  if (draft.picks.length === 1 && first.ref.k !== "curve") {
    const pk = pickAt(d, lines, p, true, tol);
    if (pk && !same(pk.ref, first.ref)) {
      if (pk.view !== draft.view) return { draft, say: "pick both things in one view: a distance between two views has no one scale" };
      if (pk.ref.k === "curve") return { draft, say: "a curve is dimensioned on its own: press Esc, then click it" };
      return { draft: { ...draft, picks: [first, pk] } };
    }
    if (wantsSecond) return pk ? { draft, say: "pick a second line or corner to measure to" } : { draft: null, say: "nothing picked" }; // (a click on empty paper lets go of what was picked)
  }
  const at = here(draft.view);
  if (!at) return { draft: null };
  const [a, b] = [draft.picks[0]!.ref, draft.picks[1]?.ref];
  const kind = kindOf(a, b);
  if (!kind) return { draft: null, say: "that pair measures nothing" };
  return { draft: null, place: { view: draft.view, a, ...(b ? { b } : {}), at }, say: `${KIND_WORDS[kind]} set down` };
}
/** What the sheet shows while dimensioning: the thing under the pointer lit, the things picked (a corner only then), and the dimension following the pointer, faded, ready to be set down. */
export function dimOverlay(d: Drawing, lines: Record<string, ViewPieces>, o: { selected: string | null; draft: DimDraft | null; hover: Picked | null; cursor: [number, number] | null; shift: boolean; drag: { id: string; at: [number, number]; elbow?: boolean } | null; tool: MeasureTool | null; note: NoteDraft | null; editing?: string | null; /** the lines that show what a dragged mark snapped to */ guides?: readonly Op[] }): string {
  const H = sheetMm(d)[1];
  const draft = o.draft && o.cursor && o.draft.picks.length && (o.draft.picks.length === 2 || o.draft.picks[0]!.ref.k === "curve" || (!o.draft.shift && o.draft.picks[0]!.ref.k === "line")) ? { view: o.draft.view, a: o.draft.picks[0]!.ref, ...(o.draft.picks[1] ? { b: o.draft.picks[1].ref } : {}), at: o.cursor } : null;
  const at = o.note?.at ? sheetPoint(d, lines, o.note.view, o.note.at) : null;
  const noteDraft = o.note && at ? { view: o.note.view, tip: o.note.tip, ...(o.note.more ? { more: o.note.more } : {}), at, text: o.note.text ?? "" } : null;
  const items = dimensionItems(d, lines, { selected: o.selected, draft: o.tool === "dimension" ? draft : null, noteDraft, drag: o.drag, editing: o.editing ?? null });
  const lit = o.tool && o.tool !== "scale" ? pickOps(d, lines, o.tool === "note" ? (o.note?.pick ? [o.note.pick] : []) : o.draft?.picks ?? [], o.hover) : [];
  return dimensionOverlay(items, [...lit, ...(o.drag ? o.guides ?? [] : [])], H, o.selected);
}

/** A scale as it is typed (`in_2762`): "1:2" (a half), "2:1" (twice), or one number, the factor the view is drawn at (2 is 2:1, 0.5 is 1:2). Null when it is none of those or not above zero. */
export function parseScale(text: string): number | null {
  const t = text.trim().replace(/\s+/g, "");
  const m = /^([0-9]*\.?[0-9]+):([0-9]*\.?[0-9]+)$/.exec(t);
  const v = m ? Number(m[1]) / Number(m[2]) : /^[0-9]*\.?[0-9]+$/.test(t) ? Number(t) : NaN;
  return Number.isFinite(v) && v > 0 && v < 1000 ? v : null;
}
