// WORKING IN A DRAWING with the app's own interface (`dec_drawings`, `in_2711`): the panel on the left that holds the drawing's set-up (its sheet, views and title block), the ring of the right click that holds the
// tools for working on the sheet (add a view, measure, scale), and the measuring itself. This file says what each shows and what each choice comes to; the windows only draw it and report (`ui/drawingbox.ts`,
// `ui/ring.ts`, `ui/drawingstage.ts`). A change of the drawing is a `setDrawing` command, made by the page from what this gives.
import type { Scene } from "../operation/scene.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Drawing, ViewDir, ViewPieces } from "../operation/drawing.ts";
import { SHEET_SIZES, gridOf, inkOf, linePoints, textPoints, POINTS, STANDARD_SCALES, canProject, dirLabel, isSheetSize, layout, scaleText, sheetMm, viewCaption, VIEW_DIRS, extentOf } from "../operation/drawing.ts";
import type { DrawingAction } from "./drawings.ts";
import { applyAction, applyProperties, projectFrom, withBlock, withHidden, withScale } from "./drawings.ts";
import { pathOf as piecePath } from "../operation/sheetsvg.ts";
import type { DimRef } from "../operation/drawing.ts";
import type { Picked } from "../operation/drawingdim.ts";
import { dimensionItems, dimensionOverlay, kindOf, pickAt, pickOps, viewPoint } from "../operation/drawingdim.ts";

// ---- the panel ----
export type PanelRow =
  | { kind: "choice"; id: string; label: string; value: string; choices: { value: string; label: string }[]; note?: string }
  | { kind: "text"; id: string; label: string; value: string }
  | { kind: "check"; id: string; label: string; value: boolean }
  | { kind: "sheets"; /** the list of drawings (with the dashed slot for another), or just the open one with its views (`in_2727`: the window has two layers) */ mode: "list" | "sheet"; items: { value: string; label: string; detail: string; /** the views of the drawing open, as rows under it */ views?: { value: string; label: string }[] }[]; value: string; /** the view selected */ view: string }
  | { kind: "list"; id: string; items: { value: string; label: string }[]; value: string; empty: string }
  | { kind: "buttons"; buttons: { id: string; label: string; enabled: boolean; why?: string; primary?: boolean }[] };
export interface PanelDesc { title: string; sections: { title: string; rows: PanelRow[] }[]; warn: string | null }

/** The panel's rows for the title block (`dec_title_block_grid`): the block is worked on where it stands on the sheet (`in_2744`); the panel only has what has no place there. */
function titleBlockRows(d: Drawing): PanelRow[] {
  return [{ kind: "buttons", buttons: [
    { id: "grid:anchor", label: "Block to the corner", enabled: !!gridOf(d).at, why: "the block is in the corner" },
    { id: "grid:reset", label: "Standard block", enabled: true },
  ] }];
}
const sizeLabel = (s: (typeof SHEET_SIZES)[number]): string => `${s}  (${sheetMm({ size: s, portrait: false }).map((n) => +n.toFixed(1)).join(" × ")} mm)`;

/** What the panel shows (`in_2720`): the drawings as a list, the open one with its views under it (each with a bin), a dashed slot for another, and under them the open drawing's sheet settings. Everything else about a view is on the sheet and in the ring. */
export function drawingPanel(drawings: readonly Drawing[], d: Drawing | null, selected: string | null, o: { error: string | null; level?: "list" | "sheet"}): PanelDesc {
  const sheet = !!d && o.level !== "list"; // (the window has two layers: the open drawing with its views and settings, and, one step back, the list of drawings)
  const sheets: PanelRow = { kind: "sheets", mode: sheet ? "sheet" : "list", view: selected ?? "", items: (sheet ? drawings.filter((x) => x.id === d!.id) : drawings).map((x) => ({ value: x.id, label: x.name, detail: `${x.size}${x.portrait ? " portrait" : ""}, ${x.views.length} ${x.views.length === 1 ? "view" : "views"}`, ...(sheet && x.id === d?.id ? { views: x.views.map((v) => ({ value: v.id, label: `${v.from ? "↳ " : ""}${viewCaption(v)}` })) } : {}) })), value: d?.id ?? "" };
  if (!sheet) return { title: "Drawings", sections: [{ title: "", rows: [sheets] }], warn: o.error };
  return {
    title: "Drawings",
    warn: o.error,
    sections: [
      { title: "", rows: [sheets] },
      { title: "Sheet", rows: [
        { kind: "choice", id: "size", label: "Size", value: d.size, choices: SHEET_SIZES.map((s) => ({ value: s, label: sizeLabel(s) })) },
        { kind: "check", id: "portrait", label: "Portrait", value: d.portrait },
        { kind: "text", id: "inkText", label: "Text size (pt)", value: String(textPoints(d)) },
        { kind: "text", id: "inkLine", label: "Line weight (pt)", value: String(linePoints(d)) },
        { kind: "choice", id: "angle", label: "Projection", value: d.angle, choices: [{ value: "first", label: "First angle (ISO)" }, { value: "third", label: "Third angle (ANSI)" }] },
      ] },
      { title: "Title block", rows: titleBlockRows(d) },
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
      const pt = Number(text.replace(/\s*(pt|points?)\s*$/i, "")), [lo, hi] = id === "inkText" ? [4, 72] : [0.2, 8];
      if (!(pt >= lo && pt <= hi)) return err(`${text} is not a size in points (${lo} to ${hi})`);
      const k = inkOf(d); return keep({ ...d, ink: { ...k, [id === "inkText" ? "text" : "line"]: pt / POINTS[id === "inkText" ? "text" : "line"] } });
    }
    case "angle": return keep({ ...d, angle: text === "third" ? "third" : "first" });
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
  if (kind === "scale" && arg !== "fit" && !d.views.some((v) => v.id === selected)) return "select a view first: the scale is a view's own";
  return null;
}

/**
 * The ring of the right click on the sheet (`in_2720`), kept small: **Measure** (the dimension tool, the tool of rest: in hand whenever no other is, `in_2741`) and **Add a view**; with a view selected also its **Scale**, its
 * **Hidden lines** and **Delete view**; with a dimension selected, **Delete dimension**. The rest (the way back, updating, the sheet's settings) is in the ⋯ list, the bar and the panel.
 */
export function drawingRing(d: Drawing | null, selected: string | null, tool: MeasureTool | null, dim: string | null = null): RingNode[] {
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
        ...RING_SCALES.map((s) => ({ id: `drawing:scale:${s}`, label: `Scale ${scaleText(s)}`, icon: `t:${scaleText(s)}`, enabled: true, why: null })),
      ] },
      { id: "drawing:hidden", label: hiddenOn ? "Hide the hidden lines" : "Show the hidden lines", icon: hiddenOn ? "hiddenHide" : "hiddenShow", enabled: true, why: null },
      { id: "drawing:delete", label: "Delete this view", icon: "trash", enabled: true, why: null },
    ] : []),
    ...(dim ? [{ id: "drawing:delete", label: "Delete this dimension", icon: "trash", enabled: true, why: null }] : []),
    ...sheetRing(d),
  ];
}
/** The values the ring offers for the ink, in points (`in_2745`): the text of the notes, dimensions and captions, and the weight of the visible lines. */
export const RING_TEXT_PT: readonly number[] = [8, 10, 12.6, 14, 18];
export const RING_LINE_PT: readonly number[] = [0.7, 1, 1.42, 2, 3];
const here = (on: boolean, label: string): string => (on ? `${label} (now)` : label);
/**
 * The sheet's own settings and its pages, in the ring so that everything can be done from it (`in_2745`): **Sheet** (text size, line weight, paper, turn, projection angle, the title block's corner and reset) and **Pages**
 * (a new one like this, the one before and after, delete this one). The panel and the bottom bar have the same things in other places.
 */
function sheetRing(d: Drawing): RingNode[] {
  const pt = textPoints(d), lw = linePoints(d), mk = (id: string, label: string, icon: string, enabled = true, why: string | null = null): RingNode => ({ id, label, icon, enabled, why });
  const paper = (sizes: readonly string[]): RingNode[] => sizes.map((s) => mk(`drawing:set:size:${s}`, here(d.size === s, `Paper ${s}`), `t:${s.replace("ANSI ", "")}`));
  return [
    { id: "drawing:sheet", label: "Sheet: text, lines, paper, projection, title block", icon: "t:Sheet", enabled: true, why: null, children: [
      { id: "drawing:text", label: "Text size", icon: "t:Aa", enabled: true, why: null, children: RING_TEXT_PT.map((v) => mk(`drawing:set:inkText:${v}`, here(Math.abs(pt - v) < 0.05, `Text ${v} pt`), `t:${v}`)) },
      { id: "drawing:lines", label: "Line weight", icon: "t:pt", enabled: true, why: null, children: RING_LINE_PT.map((v) => mk(`drawing:set:inkLine:${v}`, here(Math.abs(lw - v) < 0.01, `Lines ${v} pt`), `t:${v}`)) },
      { id: "drawing:paper", label: "Paper", icon: "t:Paper", enabled: true, why: null, children: [
        { id: "drawing:iso", label: "ISO paper (A4 to A0)", icon: "t:ISO", enabled: true, why: null, children: paper(SHEET_SIZES.filter((s) => !s.startsWith("ANSI"))) },
        { id: "drawing:ansi", label: "ANSI paper (A to E)", icon: "t:ANSI", enabled: true, why: null, children: paper(SHEET_SIZES.filter((s) => s.startsWith("ANSI"))) },
        mk("drawing:set:portrait:toggle", d.portrait ? "Turn the paper to landscape" : "Turn the paper to portrait", "t:Turn"),
      ] },
      { id: "drawing:angle", label: "Projection angle", icon: "t:1st/3rd", enabled: true, why: null, children: [
        mk("drawing:set:angle:first", here(d.angle === "first", "First angle (ISO)"), "t:1st"),
        mk("drawing:set:angle:third", here(d.angle === "third", "Third angle (ANSI)"), "t:3rd"),
      ] },
      { id: "drawing:block", label: "Title block", icon: "t:Block", enabled: true, why: null, children: [
        mk("drawing:grid:anchor", "Block back to the corner", "t:Corner", !!gridOf(d).at, "the block is in the corner"),
        mk("drawing:grid:reset", "The standard title block", "t:Reset"),
      ] },
    ] },
    { id: "drawing:pages", label: "Pages", icon: "t:Pages", enabled: true, why: null, children: [
      mk("drawing:new", "Add a page like this one", "add"),
      mk("drawing:page:prev", "Previous page", "back"),
      mk("drawing:page:next", "Next page", "forward"),
      mk("drawing:page:delete", "Delete this page", "trash"),
    ] },
  ];
}
/** The why of every item of a ring, by id (a dimmed bubble says it when pressed). */
export const ringWhy = (items: readonly RingNode[]): Map<string, string> => { const m = new Map<string, string>(); const go = (l: readonly RingNode[]): void => { for (const i of l) { if (i.why) m.set(i.id, i.why); if (i.children) go(i.children); } }; go(items); return m; };

export type RingChoice = { kind: "action"; action: DrawingAction } | { kind: "set"; id: string; value: string | boolean } | { kind: "grid"; what: "anchor" | "reset" } | { kind: "page"; what: "prev" | "next" | "delete" } | { kind: "tool"; tool: MeasureTool | null } | { kind: "ui"; what: "zoom" | "close" | "panel" | "update" | "new" | "views" };
/** What a bubble of the ring comes to (null for one that only opens a ring of its own). */
export function ringChoice(id: string, d: Drawing | null, selected: string | null, dim: string | null = null): RingChoice | null {
  const [, kind, arg] = id.split(":");
  if (kind === "views") return { kind: "ui", what: "views" };
  if (kind === "set" && arg) { const value = id.split(":").slice(3).join(":"); return { kind: "set", id: arg, value: arg === "portrait" ? !d?.portrait : arg === "angle" || arg === "size" ? value : value }; } // (a setting of the sheet: the panel's row, `in_2745`)
  if (kind === "grid" && (arg === "anchor" || arg === "reset")) return { kind: "grid", what: arg };
  if (kind === "page" && (arg === "prev" || arg === "next" || arg === "delete")) return { kind: "page", what: arg };
  if (kind === "scale" && arg === "fit") return { kind: "action", action: { kind: "refit" } };
  if (kind === "scale" && arg === "next") { const v = d?.views.find((x) => x.id === selected); return v ? { kind: "action", action: { kind: "scale", view: v.id, scale: nextRingScale(v.scale) } } : null; } // (a key's: no bubble of the ring, `in_2739`)
  if (kind === "scale" && arg && selected) return { kind: "action", action: { kind: "scale", view: selected, scale: Number(arg) } };
  if (kind === "dimension") return { kind: "tool", tool: "dimension" };
  if (kind === "note") return { kind: "tool", tool: "note" };
  if (kind === "hidden" && d) return { kind: "action", action: { kind: "hidden", on: !(d.views.length > 0 && d.views.every((v) => v.hidden)) } };
  if (kind === "delete" && dim) return { kind: "action", action: { kind: "deleteDim", id: dim } };
  if (kind === "delete" && selected) return { kind: "action", action: { kind: "deleteView", view: selected } };
  if (kind === "zoom" || kind === "close" || kind === "panel" || kind === "update" || kind === "new" || kind === "views") return { kind: "ui", what: kind };
  return null;
}

// ---- adding views (`in_2733`) ----
/** One tile of the picture of views that can be added: a direction, its name, and whether it can be added (and why not). */
export interface ViewTile { dir: ViewDir; label: string; enabled: boolean; why: string | null }
/** The views offered as tiles for a drawing and the view it would be projected from (the selected one, or the first base view). */
export function viewTiles(d: Drawing, selected: string | null): ViewTile[] {
  return VIEW_DIRS.map((dir): ViewTile => {
    const refused = d.views.some((v) => v.dir === dir) ? `there is ${dir === "iso" ? "an isometric" : `a ${dirLabel(dir).toLowerCase()}`} view already`
      : dir !== "iso" && d.views.length && !projectFrom(d, selected, dir) ? "no view here can show it" : null;
    return { dir, label: dirLabel(dir), enabled: !refused, why: refused };
  });
}
/** A view's lines drawn small, as the paths of an SVG that is `w` by `h` (the lines fitted with `pad` round them, y down): what a tile of Add views shows of the model. */
export function previewPaths(p: ViewPieces, w: number, h: number, pad: number): { visible: string; hidden: string } | null {
  const box = extentOf(p, true);
  if (!box) return null;
  const bw = Math.max(box.max[0] - box.min[0], 1e-6), bh = Math.max(box.max[1] - box.min[1], 1e-6);
  const k = Math.min((w - 2 * pad) / bw, (h - 2 * pad) / bh);
  const ox = (w - bw * k) / 2, oy = (h - bh * k) / 2;
  const to = (q: readonly [number, number]): [number, number] => [ox + (q[0] - box.min[0]) * k, oy + (box.max[1] - q[1]) * k];
  return { visible: p.visible.map((q) => piecePath(q, to)).join(""), hidden: p.hidden.map((q) => piecePath(q, to)).join("") };
}
/** The sets to add with one press: the ones a drawing begins with, all the straight views, and the isometric. */
export const VIEW_SETS: readonly { id: string; label: string; dirs: ViewDir[] }[] = [
  { id: "three", label: "Front, top and right", dirs: ["front", "top", "right"] },
  { id: "six", label: "All six straight views", dirs: ["front", "back", "top", "bottom", "left", "right"] },
  { id: "iso", label: "Isometric", dirs: ["iso"] },
];
/** Where the views chosen will stand, as the words of the picture say it. */
export const viewParentWords = (d: Drawing, selected: string | null): string => { const p = d.views.find((v) => v.id === selected) ?? d.views.find((v) => !v.from && v.dir !== "iso"); return p ? `Lined up with the ${dirLabel(p.dir).toLowerCase()} view (or one that can show it)` : "The first one chosen is the one the others are lined up with"; };

// ---- dimensioning (`in_2717`) ----
export type MeasureTool = "dimension" | "note";
/** A note being set: the place of a view it points at (the view's frame); it follows the pointer, faded, until the click that sets it down. */
export interface NoteDraft { view: string; tip: [number, number]; /** the thing picked (shown in teal while the words are typed) */ pick?: Picked; /** the words typed so far, before the note is set down */ text?: string }
/** The place a click at this point of the sheet notes: the nearest point of the line, curve or corner under it, or the point itself when it is on a view. */
export function noteTarget(d: Drawing, lines: Record<string, ViewPieces>, p: readonly [number, number]): NoteDraft | null {
  const pk = pickAt(d, lines, p, true);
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
export function dimClick(d: Drawing, lines: Record<string, ViewPieces>, draft: DimDraft | null, p: readonly [number, number], shift: boolean): DimStep {
  const here = (view: string): [number, number] | null => viewPoint(d, lines, view, p);
  if (!draft) {
    const pk = pickAt(d, lines, p, true);
    if (!pk) return { draft: null, say: "click a line, a curve or a corner of a view" };
    return { draft: { view: pk.view, picks: [pk], shift } };
  }
  const first = draft.picks[0]!;
  const wantsSecond = draft.picks.length === 1 && first.ref.k !== "curve" && (draft.shift || first.ref.k === "point");
  if (draft.picks.length === 1 && first.ref.k !== "curve") {
    const pk = pickAt(d, lines, p, true);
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
/** What the sheet shows while dimensioning: the thing under the pointer lit, the things picked, Shift's corners, and the dimension following the pointer, faded, ready to be set down. */
export function dimOverlay(d: Drawing, lines: Record<string, ViewPieces>, o: { selected: string | null; draft: DimDraft | null; hover: Picked | null; cursor: [number, number] | null; shift: boolean; drag: { id: string; at: [number, number] } | null; tool: MeasureTool | null; note: NoteDraft | null }): string {
  const H = sheetMm(d)[1];
  const draft = o.draft && o.cursor && o.draft.picks.length && (o.draft.picks.length === 2 || o.draft.picks[0]!.ref.k === "curve" || (!o.draft.shift && o.draft.picks[0]!.ref.k === "line")) ? { view: o.draft.view, a: o.draft.picks[0]!.ref, ...(o.draft.picks[1] ? { b: o.draft.picks[1].ref } : {}), at: o.cursor } : null;
  const noteDraft = o.note && o.cursor ? { view: o.note.view, tip: o.note.tip, at: o.cursor, text: o.note.text ?? "" } : null;
  const items = dimensionItems(d, lines, { selected: o.selected, draft: o.tool === "dimension" ? draft : null, noteDraft, drag: o.drag });
  const lit = o.tool ? pickOps(d, lines, o.tool === "note" ? (o.note?.pick ? [o.note.pick] : []) : o.draft?.picks ?? [], true, o.note ? null : o.hover) : [];
  return dimensionOverlay(items, lit, H);
}
