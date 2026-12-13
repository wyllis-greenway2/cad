// WORKING IN A DRAWING with the app's own interface (`dec_drawings`, `in_2711`): the panel on the left that holds the drawing's set-up (its sheet, views and title block), the ring of the right click that holds the
// tools for working on the sheet (add a view, measure, scale), and the measuring itself. This file says what each shows and what each choice comes to; the windows only draw it and report (`ui/drawingbox.ts`,
// `ui/ring.ts`, `ui/drawingstage.ts`). A change of the drawing is a `setDrawing` command, made by the page from what this gives.
import type { Scene } from "../operation/scene.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Drawing, ViewDir, ViewPieces } from "../operation/drawing.ts";
import { SHEET_SIZES, STANDARD_SCALES, canProject, dirLabel, isSheetSize, scaleText, sheetMm, viewCaption, VIEW_DIRS } from "../operation/drawing.ts";
import type { DrawingAction } from "./drawings.ts";
import { applyAction, applyProperties, withBlock, withHidden, withScale } from "./drawings.ts";
import type { DimRef } from "../operation/drawing.ts";
import type { Picked } from "../operation/drawingdim.ts";
import { dimensionItems, dimensionOverlay, kindOf, pickAt, pickOps, viewPoint } from "../operation/drawingdim.ts";

// ---- the panel ----
export type PanelRow =
  | { kind: "choice"; id: string; label: string; value: string; choices: { value: string; label: string }[]; note?: string }
  | { kind: "text"; id: string; label: string; value: string }
  | { kind: "check"; id: string; label: string; value: boolean }
  | { kind: "sheets"; items: { value: string; label: string; detail: string }[]; value: string }
  | { kind: "list"; id: string; items: { value: string; label: string }[]; value: string; empty: string }
  | { kind: "buttons"; buttons: { id: string; label: string; enabled: boolean; why?: string; primary?: boolean }[] };
export interface PanelDesc { title: string; sections: { title: string; rows: PanelRow[] }[]; warn: string | null; info: string | null }

const sizeLabel = (s: (typeof SHEET_SIZES)[number]): string => `${s}  (${sheetMm({ size: s, portrait: false }).map((n) => +n.toFixed(1)).join(" × ")} mm)`;

/** What the panel shows for the drawing open (or, with none, how to make one): the sheet, the views with the scale of the one selected, and the title block. */
export function drawingPanel(drawings: readonly Drawing[], d: Drawing | null, selected: string | null, o: { asking: boolean; error: string | null; tool: MeasureTool | null; pending: boolean }): PanelDesc {
  const info = o.tool ? (o.pending ? "Click to set it down, or click another line to measure to it. Esc stops." : "Click a line, a curve or (Shift) a corner. A curve gives its radius, a line its length; two lines give the distance or the angle. Esc stops.") : o.asking ? "Making the views…" : "Click a box of the title block on the sheet to type in it. D dimensions.";
  const sheets: PanelRow = { kind: "sheets", items: drawings.map((x) => ({ value: x.id, label: x.name, detail: `${x.size}${x.portrait ? " portrait" : ""}, ${x.views.length} ${x.views.length === 1 ? "view" : "views"}` })), value: d?.id ?? "" };
  if (!d) return { title: "Drawings", sections: [{ title: "", rows: [sheets] }], warn: o.error, info: "A drawing is a sheet of views of the model: the front, top and right of a part, with its title block." };
  const view = d.views.find((v) => v.id === selected) ?? null;
  const dirs = VIEW_DIRS.map((dir) => ({ dir, ok: view ? (dir === "iso" ? true : canProject(d, view, dir) && !d.views.some((v) => v.from === view.id && v.dir === dir)) : true }));
  return {
    title: "Drawings",
    warn: o.error,
    info,
    sections: [
      { title: "", rows: [sheets] },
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
export function drawingRing(d: Drawing | null, selected: string | null, tool: MeasureTool | null, dim: string | null = null): RingNode[] {
  if (!d) return [{ id: "drawing:new", label: "New drawing", icon: "add", enabled: true, why: null }, { id: "drawing:panel", label: "Show or hide the drawing's panel", icon: "pencil", enabled: true, why: null }, { id: "drawing:close", label: "Back to 3D modeling", icon: "body", enabled: true, why: null }];
  const view = d.views.find((v) => v.id === selected) ?? null;
  const none = d.views.length === 0;
  const picks = (dir: ViewDir): RingNode => {
    const refused = view && dir !== "iso" ? (!canProject(d, view, dir) ? `${dirLabel(dir)} is that view's own direction, or the opposite` : d.views.some((v) => v.from === view.id && v.dir === dir) ? `there is a ${dirLabel(dir).toLowerCase()} view projected from it already` : null) : null;
    return { id: `drawing:add:${dir}`, label: view && dir !== "iso" ? `${dirLabel(dir)} (from ${dirLabel(view.dir)})` : dirLabel(dir), icon: "add", enabled: !refused, why: refused };
  };
  return [
    { id: "drawing:views", label: "Add a view", icon: "eye", enabled: true, why: null, children: VIEW_DIRS.map(picks) },
    { id: "drawing:dimension", label: tool ? "Stop dimensioning" : "Dimension", icon: "dimension", enabled: !none, why: "there are no views to dimension yet" },
    { id: "drawing:scale", label: "Scale", icon: "scale", enabled: !none, why: "there are no views yet", children: [
      { id: "drawing:scale:fit", label: "Fit the views to the sheet", icon: "scale", enabled: true, why: null },
      ...RING_SCALES.map((s) => ({ id: `drawing:scale:${s}`, label: view ? `Scale ${scaleText(s)}` : `Scale ${scaleText(s)} (select a view first)`, icon: "scale", enabled: !!view, why: "select a view first" })),
    ] },
    { id: "drawing:hidden", label: d.views.length > 0 && d.views.every((v) => v.hidden) ? "Hide the hidden lines" : "Show the hidden lines", icon: d.views.length > 0 && d.views.every((v) => v.hidden) ? "eyeOff" : "eye", enabled: !none, why: "there are no views yet" },
    { id: "drawing:delete", label: dim ? "Delete the dimension selected" : "Delete the view selected", icon: "trash", enabled: !!view || !!dim, why: "select a view or a dimension first" },
    { id: "drawing:update", label: "Update the views from the model", icon: "redo", enabled: !none, why: "there are no views yet" },
    { id: "drawing:new", label: "New drawing", icon: "add", enabled: true, why: null },
    { id: "drawing:zoom", label: "Show the whole sheet", icon: "orient", enabled: true, why: null },
    { id: "drawing:panel", label: "Show or hide the drawing's panel", icon: "pencil", enabled: true, why: null },
    { id: "drawing:close", label: "Back to 3D modeling", icon: "body", enabled: true, why: null },
  ];
}
/** The why of every item of a ring, by id (a dimmed bubble says it when pressed). */
export const ringWhy = (items: readonly RingNode[]): Map<string, string> => { const m = new Map<string, string>(); const go = (l: readonly RingNode[]): void => { for (const i of l) { if (i.why) m.set(i.id, i.why); if (i.children) go(i.children); } }; go(items); return m; };

export type RingChoice = { kind: "action"; action: DrawingAction } | { kind: "tool"; tool: MeasureTool | null } | { kind: "ui"; what: "zoom" | "close" | "panel" | "update" | "new" };
/** What a bubble of the ring comes to (null for one that only opens a ring of its own). */
export function ringChoice(id: string, d: Drawing | null, selected: string | null, dim: string | null = null): RingChoice | null {
  const [, kind, arg] = id.split(":");
  if (kind === "add" && arg) return { kind: "action", action: { kind: "addView", dir: arg as ViewDir, from: selected && arg !== "iso" ? selected : null } };
  if (kind === "scale" && arg === "fit") return { kind: "action", action: { kind: "refit" } };
  if (kind === "scale" && arg && selected) return { kind: "action", action: { kind: "scale", view: selected, scale: Number(arg) } };
  if (kind === "dimension") return { kind: "tool", tool: "dimension" };
  if (kind === "hidden" && d) return { kind: "action", action: { kind: "hidden", on: !(d.views.length > 0 && d.views.every((v) => v.hidden)) } };
  if (kind === "delete" && dim) return { kind: "action", action: { kind: "deleteDim", id: dim } };
  if (kind === "delete" && selected) return { kind: "action", action: { kind: "deleteView", view: selected } };
  if (kind === "zoom" || kind === "close" || kind === "panel" || kind === "update" || kind === "new") return { kind: "ui", what: kind };
  return null;
}

// ---- dimensioning (`in_2717`) ----
export type MeasureTool = "dimension";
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
 * A click on the sheet while dimensioning, as the ways of it are (`in_2717`). With nothing picked, it picks (a line, a curve, or with Shift a corner too). With one picked: a curve is set down where the click is;
 * a line is set down there too, unless the click is on another line (then that is the second, and the next click sets it down); with Shift held at the first pick two things are wanted (corners or lines), and the
 * click on empty paper only says so. With two picked, the click sets it down.
 */
export function dimClick(d: Drawing, lines: Record<string, ViewPieces>, draft: DimDraft | null, p: readonly [number, number], shift: boolean): DimStep {
  const here = (view: string): [number, number] | null => viewPoint(d, lines, view, p);
  if (!draft) {
    const pk = pickAt(d, lines, p, shift);
    if (!pk) return { draft: null, say: shift ? "click a line, a curve or a corner of a view" : "click a line or a curve of a view (hold Shift to pick corners)" };
    return { draft: { view: pk.view, picks: [pk], shift } };
  }
  const first = draft.picks[0]!;
  const wantsSecond = draft.picks.length === 1 && first.ref.k !== "curve" && (draft.shift || first.ref.k === "point");
  if (draft.picks.length === 1 && first.ref.k !== "curve") {
    const pk = pickAt(d, lines, p, draft.shift || shift);
    if (pk && !same(pk.ref, first.ref)) {
      if (pk.view !== draft.view) return { draft, say: "pick both things in one view: a distance between two views has no one scale" };
      if (pk.ref.k === "curve") return { draft, say: "a curve is dimensioned on its own: press Esc, then click it" };
      return { draft: { ...draft, picks: [first, pk] } };
    }
    if (wantsSecond) return { draft, say: "pick a second line or corner to measure to" };
  }
  const at = here(draft.view);
  if (!at) return { draft: null };
  const [a, b] = [draft.picks[0]!.ref, draft.picks[1]?.ref];
  const kind = kindOf(a, b);
  if (!kind) return { draft: null, say: "that pair measures nothing" };
  return { draft: null, place: { view: draft.view, a, ...(b ? { b } : {}), at }, say: `${KIND_WORDS[kind]} set down` };
}
/** What the sheet shows while dimensioning: the thing under the pointer lit, the things picked, Shift's corners, and the dimension following the pointer, faded, ready to be set down. */
export function dimOverlay(d: Drawing, lines: Record<string, ViewPieces>, o: { selected: string | null; draft: DimDraft | null; hover: Picked | null; cursor: [number, number] | null; shift: boolean; drag: { id: string; at: [number, number] } | null; tool: boolean }): string {
  const H = sheetMm(d)[1];
  const draft = o.draft && o.cursor && o.draft.picks.length && (o.draft.picks.length === 2 || o.draft.picks[0]!.ref.k === "curve" || (!o.draft.shift && o.draft.picks[0]!.ref.k === "line")) ? { view: o.draft.view, a: o.draft.picks[0]!.ref, ...(o.draft.picks[1] ? { b: o.draft.picks[1].ref } : {}), at: o.cursor } : null;
  const items = dimensionItems(d, lines, { selected: o.selected, draft, drag: o.drag });
  const lit = o.tool ? pickOps(d, lines, o.draft?.picks ?? [], o.shift || !!o.draft?.shift, o.hover) : [];
  return dimensionOverlay(items, lit, H);
}
