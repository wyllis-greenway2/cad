// DRAWINGS, the interaction side (`dec_drawings`): what a person's choices on a sheet come to as drawings and commands, and the asking of the kernel for the lines of each view. The windows (`ui/drawingbox.ts`, `ui/drawingstage.ts`)
// only show and report; the meaning is here (the panel's rows, the ring and the measuring are in `drawingtools.ts`). Everything that changes a drawing is a command (`addDrawing`, `setDrawing`, `deleteDrawing`), so undo, Save and Open work as they do for the rest.
import type { Scene } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import { formatId } from "../shared/ref.ts";
import type { DimRef, Drawing, DrawingView, ProjectionAngle, SheetSize, TitleBlock, ViewDir, ViewPieces } from "../operation/drawing.ts";
import { EMPTY_BLOCK, SHEET_SIZES, gridOf, borderBox, arrange, defaultSheet, canProject, dirLabel, familyOf, freeName, isSheetSize, newDrawing, requestKey, requestsOf, sheetMm, viewArea, VIEW_GAP, VIEW_DIRS, sideOfParent } from "../operation/drawing.ts";
import { fieldKey, addCell, addRow, anchored, cloneGrid, defaultGrid, findCell, removeCell, removeRow, setCell } from "../operation/titlegrid.ts";
import type { BlockGrid } from "../operation/titlegrid.ts";
import type { Dialog } from "./transfer.ts";
import { BACKUP_CHOICE, BACKUP_NOTE } from "./transfer.ts";
import type { Op } from "../operation/sheetops.ts";
import { opsOfSheet } from "../operation/sheetops.ts";
import { pdfOf } from "../operation/sheetpdf.ts";
import { dxfOf } from "../operation/sheetdxf.ts";
import { dimensionItems, dimensionOverlay, dimensionOps, withDimension, withDimensionAt, withNote, withNoteText, withoutDimension, withTolerance } from "../operation/drawingdim.ts";
import type { Kernel } from "./engine.ts";
import { graphOf } from "./engine.ts";
import { bodyLabel } from "./panels.ts";

/** The bodies a view can show, as the lists name them. */
export const bodiesOf = (scene: Scene): { id: string; label: string }[] => Object.values(scene.parts).flatMap((p) => (p.kind === "body" && typeof p.id === "string" ? [{ id: p.id, label: bodyLabel(scene, p.ref) }] : []));

export const drawingsOf = (scene: Scene): readonly Drawing[] => scene.drawings ?? [];
export const drawingNamed = (scene: Scene, id: string | null): Drawing | null => (id ? drawingsOf(scene).find((d) => d.id === id) ?? null : null);

// ---- the lines of the views ----
/** What the model is, as the views are made from it: the same text `askViews` keeps to know whether what it kept is still true. */
export const modelStamp = (scene: Scene): string => JSON.stringify(graphOf(scene));
/** What the page holds of the lines: the answer for each view by its id, for the model as it stood when they were asked. */
export interface ViewLines { pieces: Record<string, ViewPieces>; /** the kernel has been asked and has not answered */ asking: boolean; error: string | null }
/**
 * The lines of every view of a drawing, from the kernel. The answers are kept for the model and the question they were made for (`kept`): asking again for a drawing whose model and views are the same gives them at once,
 * and a view that was moved or rescaled is not asked again (its lines are the same). Resolves to an error text when the kernel cannot (a model with no body yet).
 */
export async function askViews(kernel: Kernel, scene: Scene, d: Drawing, kept: Map<string, ViewPieces>, stamp: { graph: string }): Promise<Result<Record<string, ViewPieces>>> {
  if (!kernel.exportViews) return err("this kernel cannot make drawing views");
  const graph = graphOf(scene);
  const gkey = JSON.stringify(graph);
  if (gkey !== stamp.graph) { kept.clear(); stamp.graph = gkey; } // (the model changed: nothing kept is true any more)
  const asks = requestsOf(d);
  const missing = asks.filter((r) => !kept.has(requestKey(r)));
  if (missing.length) {
    const a = await kernel.exportViews(graph, missing.filter((r, i) => missing.findIndex((q) => requestKey(q) === requestKey(r)) === i));
    if (!a.ok) return err(a.error);
    for (const v of a.views) { const r = missing.find((q) => q.id === v.id); if (r) kept.set(requestKey(r), v); }
    // (views that ask the same thing share one answer)
    for (const r of missing) if (!kept.has(requestKey(r))) { const same = a.views.find((v) => { const q = missing.find((m) => m.id === v.id); return q && requestKey(q) === requestKey(r); }); if (same) kept.set(requestKey(r), same); }
  }
  const out: Record<string, ViewPieces> = {};
  for (const r of asks) { const k = kept.get(requestKey(r)); if (k) out[r.id] = { ...k, id: r.id }; }
  return ok(out);
}

/**
 * What each direction would show, for the picture of the Add views window (`in_2735`): the kernel is asked for the views a drawing would have with every direction added (lined up as they would be), through the
 * same answers that are kept for the sheet, so a direction asked once is not asked again, and the views then added are made from what is kept. Null when the model cannot answer.
 */
export async function askPreviews(kernel: Kernel, scene: Scene, d: Drawing, from: string | null, kept: Map<string, ViewPieces>, stamp: { graph: string }): Promise<Partial<Record<ViewDir, ViewPieces>> | null> {
  const made = withViews(scene, d, VIEW_DIRS, from);
  const trial = made.ok ? made.value.drawing : d;
  if (!trial.views.length) return null;
  const all = bodiesOf(scene).map((b) => b.id);
  const whole: Drawing = { ...trial, views: trial.views.map((v) => (v.bodies.length ? v : { ...v, bodies: all })) }; // (a drawing with no view yet shows all the bodies)
  const r = await askViews(kernel, scene, whole, kept, stamp);
  if (!r.ok) return null;
  const out: Partial<Record<ViewDir, ViewPieces>> = {};
  for (const v of whole.views) { const p = r.value[v.id]; if (p && !out[v.dir]) out[v.dir] = p; }
  return out;
}

// ---- making a drawing ----
export type FirstViews = "front" | "three" | "four";
export interface NewDrawingChoices { views: FirstViews; /** the bodies to show (their ids); none: all of them */ bodies: string[]; size: SheetSize; portrait: boolean; angle: ProjectionAngle; title: string; company: string; drawnBy: string; material: string }

const nextIds = (scene: Scene, count: number): string[] => Array.from({ length: count }, (_, i) => formatId("dr", scene.counter + 1 + i));
const viewId = (scene: Scene, k: number): string => formatId("v", scene.counter + 1 + k);

/** The views a first set is made of: the front, with the top and the right one projected from it, and for four views the isometric one. */
function firstViews(scene: Scene, first: FirstViews, bodies: string[], firstIndex: number): DrawingView[] {
  const base = (k: number, dir: ViewDir, from?: string): DrawingView => ({ id: viewId(scene, firstIndex + k), bodies: [...bodies], dir, scale: 1, at: [0, 0], hidden: true, ...(from ? { from } : {}) });
  const front = base(0, "front");
  if (first === "front") return [front];
  const out = [front, base(1, "top", front.id), base(2, "right", front.id)];
  return first === "four" ? [...out, base(3, "iso")] : out;
}

/** The drawing to make from the choices: its views are laid out at the scale that fits once the kernel has given their lines. A refusal says why (no body, a body that is not there). */
export async function makeDrawing(scene: Scene, kernel: Kernel, c: NewDrawingChoices, kept: Map<string, ViewPieces>, stamp: { graph: string }): Promise<Result<Command>> {
  if (!bodiesOf(scene).length) return err("nothing to draw yet: make a body first");
  const id = nextIds(scene, 1)[0]!;
  const d0: Drawing = { ...newDrawing(id, freeName(drawingsOf(scene).map((x) => x.name), "Drawing"), false, { title: c.title, company: c.company || sharedBlock(scene).company, drawnBy: c.drawnBy || sharedBlock(scene).drawnBy, material: c.material || sharedBlock(scene).material, revision: sharedBlock(scene).revision, date: today() }), size: c.size, portrait: c.portrait, angle: c.angle, views: firstViews(scene, c.views, c.bodies, 1) };
  const lines = await askViews(kernel, scene, d0, kept, stamp);
  if (!lines.ok) return lines;
  const d = arrange(d0, lines.value);
  return ok({ type: "addDrawing", drawing: d });
}
/** The choices a drawing is made with when nobody has been asked: the front, top and right views of every body, on the sheet the number system gives (A3 and first angle in millimetres, ANSI B and third angle in inches). */
export const defaultChoices = (inches: boolean): NewDrawingChoices => ({ views: "three", bodies: [], ...defaultSheet(inches), portrait: false, title: "", company: "", drawnBy: "", material: "" });
/** A drawing with the sheet and its title block and no views (the model has no body yet): the paper, the border and the boxes can still be set up. */
export const emptyDrawingCommand = (scene: Scene, inches: boolean): Command => ({ type: "addDrawing", drawing: newDrawing(nextIds(scene, 1)[0]!, freeName(drawingsOf(scene).map((x) => x.name), "Drawing"), inches, { ...sharedBlock(scene), date: today() }) });
/** The first views put into a drawing that has none (a drawing made before the model had a body): the front, top and right of every body, at the scale that fits. */
export async function fillViews(scene: Scene, kernel: Kernel, d: Drawing, kept: Map<string, ViewPieces>, stamp: { graph: string }): Promise<Result<Command>> {
  if (!bodiesOf(scene).length) return err("nothing to draw yet: make a body first");
  const d0: Drawing = { ...d, views: firstViews(scene, "three", [], 0) };
  const lines = await askViews(kernel, scene, d0, kept, stamp);
  if (!lines.ok) return lines;
  return ok({ type: "setDrawing", drawing: arrange(d0, lines.value) });
}
/** The boxes of the title block that are the project's, typed once and the same on every sheet (`in_2715`); the title, the date and the sheet's own number are each sheet's. */
const SHARED_FIELDS = ["company", "drawnBy", "material", "revision"] as const;
type SharedField = (typeof SHARED_FIELDS)[number];
/** What the project's sheets say in the shared boxes: the first sheet's (they are kept the same). */
const sharedBlock = (scene: Scene): Pick<TitleBlock, SharedField> => { const b = drawingsOf(scene)[0]?.block; return { company: b?.company ?? "", drawnBy: b?.drawnBy ?? "", material: b?.material ?? "", revision: b?.revision ?? "" }; };
/** A new sheet like this one (`in_2715`): the same paper, turn and projection angle and the shared boxes of the title block, with no views, its own name and the date of today. The views are added on it as on any sheet. */
export function sheetFrom(scene: Scene, d: Drawing): Command {
  const id = nextIds(scene, 1)[0]!;
  const name = freeName(drawingsOf(scene).map((x) => x.name), "Drawing");
  const { dims: _dims, notes: _notes, ...carried } = d; // (the marks belong to the views: a drawing with none carries none)
  return { type: "addDrawing", drawing: { ...carried, id, name, block: { ...EMPTY_BLOCK, ...sharedBlock(scene), date: today() }, ...(d.grid ? { grid: gridForNewSheet(d.grid) } : {}), views: [] } };
}
/** The block of a new sheet (`dec_title_block_grid`): the structure of this one with the shared cells as they are, the date of today and the other typed cells empty. */
export const gridForNewSheet = (g: BlockGrid): BlockGrid => ({ ...cloneGrid(g), rows: g.rows.map((r) => ({ ...r, cells: r.cells.map((c) => ({ ...c, value: c.kind ? "" : c.shared ? c.value : c.id === "date" ? today() : "" })) })) });
/** The command that links a field (every cell with the name of cell `id`, on every sheet) or breaks the link; linking makes them all say what this one says. Null for a cell that shows something computed. */
export function linkCommand(d: Drawing, id: string, on: boolean): Command | null {
  const f = findCell(gridOf(d), id);
  return f && !f.cell.kind ? { type: "linkBlock", key: fieldKey(f.cell.name), on, ...(on ? { value: f.cell.value } : {}) } : null;
}
/** How many sheets have a field of this name (a typed cell). */
export const sheetsWithField = (drawings: readonly Drawing[], name: string): number => drawings.filter((x) => gridOf(x).rows.some((r) => r.cells.some((q) => !q.kind && fieldKey(q.name) === fieldKey(name)))).length;
/** A cell of the title block typed on the sheet: the command that sets it (on every sheet when the cell is the project's), or null when there is nothing to set. */
export function cellValueCommand(d: Drawing, id: string, text: string): Command | null {
  const f = findCell(gridOf(d), id);
  if (!f) return null;
  if (f.cell.kind) { const grid = setCell(gridOf(d), id, { kind: "text", value: text }); return grid ? { type: "setDrawing", drawing: { ...d, grid } } : null; } // (a computed cell typed in becomes a typed one; its kind button brings the computed value back, `in_2754`)
  if (f.cell.shared) return { type: "shareBlock", fields: { [fieldKey(f.cell.name)]: text } }; // (a linked field: every cell of that name on every sheet, `in_2746`)
  const grid = setCell(gridOf(d), id, { value: text });
  return grid ? { type: "setDrawing", drawing: { ...d, grid, block: id in d.block ? { ...d.block, [id]: text } : d.block } } : null;
}
const today = (): string => new Date().toISOString().slice(0, 10);

// ---- changing a drawing: each gives the drawing as it should be, the page puts it in a `setDrawing` ----
/** A view added: projected from `from` (it takes that view's scale and stands where the alignment puts it), or a base view of its own (it stands in the middle of the room, to be dragged where it should be). */
function withView(scene: Scene, d: Drawing, dir: ViewDir, from: string | null): Result<{ drawing: Drawing; added: string }> {
  const id = viewId(scene, 1);
  const parent = from ? d.views.find((v) => v.id === from) : undefined;
  if (from && !parent) return err("that view is not there any more");
  if (parent && !canProject(d, parent, dir)) return err(`${dirLabel(dir)} cannot be projected from ${dirLabel(parent.dir)}: it is that view's own direction, or the opposite`);
  if (parent && d.views.some((v) => v.from === parent.id && v.dir === dir)) return err(`there is a ${dirLabel(dir).toLowerCase()} view projected from that view already`);
  const room = viewArea(d);
  const scale = parent?.scale ?? d.views[0]?.scale ?? 1;
  const bodies = parent ? [...parent.bodies] : d.views[0] ? [...d.views[0].bodies] : [];
  const view: DrawingView = { id, bodies, dir, scale, at: [room.x + room.w / 2, room.y + room.h / 2], hidden: parent?.hidden ?? d.views[0]?.hidden ?? true, ...(parent ? { from: parent.id } : {}) };
  return ok({ drawing: { ...d, views: [...d.views, view] }, added: id });
}
/**
 * Several views added at once (`in_2733`), so they are lined up with one another as they were when the drawing began: the first of them stands by itself when the drawing has no view (or is the isometric one), the others
 * are projected from the view `from`, or from the first view of the drawing, or from the first one added. One that cannot be (the parent's own direction or its opposite, or one that is there already) is left out and said.
 */
export function withViews(scene: Scene, d: Drawing, dirs: readonly ViewDir[], from: string | null): Result<{ drawing: Drawing; first: string | null; left: string[] }> {
  let cur = d, first: string | null = null;
  const left: string[] = [];
  let pending = [...new Set(dirs)].sort((x, y) => VIEW_DIRS.indexOf(x) - VIEW_DIRS.indexOf(y)); // (the front first, the isometric view last: it stands by itself)
  for (let more = true; more && pending.length;) { // (one that no view can show yet waits for those made after it: the back is lined up with the top)
    more = false;
    for (const dir of [...pending]) {
      if (cur.views.some((v) => v.dir === dir)) { left.push(`${dirLabel(dir)}: it is there already`); pending = pending.filter((x) => x !== dir); continue; }
      const p = dir === "iso" ? null : projectFrom(cur, from, dir);
      if (dir !== "iso" && cur.views.length && !p) continue;
      const r = withViewNo(scene, cur, dir, p?.id ?? null, cur.views.length - d.views.length);
      pending = pending.filter((x) => x !== dir);
      more = true;
      if (!r.ok) { left.push(`${dirLabel(dir)}: ${r.error}`); continue; }
      cur = r.value.drawing;
      first ??= r.value.added;
    }
  }
  for (const dir of pending) left.push(`${dirLabel(dir)}: no view here can show it`);
  if (cur === d) return err(left.join("; ") || "nothing to add");
  return ok({ drawing: cur, first, left });
}
/** The view a new direction is lined up with: the one asked for if it can show it, else the first base view, else any other that can (the back is lined up with the top, as it cannot be with the front). */
export const projectFrom = (d: Drawing, from: string | null, dir: ViewDir): DrawingView | null => {
  const flat = d.views.filter((v) => v.dir !== "iso");
  const order = [...(from ? flat.filter((v) => v.id === from) : []), ...flat.filter((v) => !v.from), ...flat.filter((v) => v.from)];
  return order.find((v) => canProject(d, v, dir)) ?? null;
};
/** `withView`, with the counter of ids moved on by the views made already in this round. */
const withViewNo = (scene: Scene, d: Drawing, dir: ViewDir, from: string | null, made: number): Result<{ drawing: Drawing; added: string }> => withView({ ...scene, counter: scene.counter + made }, d, dir, from);
/** A view and the views projected from it taken away. */
const withoutView = (d: Drawing, id: string): Drawing => { const gone = new Set(familyOf(d, id)); const dims = (d.dims ?? []).filter((m) => !gone.has(m.view)), notes = (d.notes ?? []).filter((m) => !gone.has(m.view)); const { dims: _x, notes: _y, ...rest } = d; return { ...rest, views: d.views.filter((v) => !gone.has(v.id)), ...(dims.length ? { dims } : {}), ...(notes.length ? { notes } : {}) }; };
/** The scale of a view and of what is projected from it, and of the view it is projected from (a family keeps one scale, or its edges would not line up). */
export function withScale(d: Drawing, id: string, scale: number): Drawing {
  let root = d.views.find((v) => v.id === id);
  for (let i = 0; root?.from && i < 8; i++) root = d.views.find((v) => v.id === root!.from) ?? root;
  const ids = new Set(root ? familyOf(d, root.id) : [id]);
  return { ...d, views: d.views.map((v) => (ids.has(v.id) ? { ...v, scale } : v)) };
}
/** A base view moved to where it was dragged; what is projected from it goes with it. */
const withMovedView = (d: Drawing, id: string, at: [number, number]): Drawing => ({ ...d, views: d.views.map((v) => (v.id === id && !v.from ? { ...v, at } : v)) });
export const withHidden = (d: Drawing, on: boolean): Drawing => ({ ...d, views: d.views.map((v) => ({ ...v, hidden: on })) });
const withName = (d: Drawing, name: string): Drawing => ({ ...d, name: name.trim() || d.name });
const withSheet = (d: Drawing, size: SheetSize, portrait: boolean, angle: ProjectionAngle): Drawing => ({ ...d, size, portrait, angle });
export const withBlock = (d: Drawing, block: Partial<TitleBlock>): Drawing => ({ ...d, block: { ...d.block, ...block } });
/** The views fitted to the sheet again, at the scale that fits (after the sheet or the views changed). */
export const refit = (d: Drawing, lines: Record<string, ViewPieces>): Drawing => arrange(d, lines);

// ---- the questions (the same dialog as the file dialogs, `ui/dialog.ts`) ----
/** The question of Export while a drawing is open (`in_2717`): only what a drawing can be made into (the model's own formats are for the model: `dec_contexts`). */
export function drawingExportDialog(scene: Scene, d: Drawing | null, v: Record<string, string | number | boolean>, can: { backup?: boolean } = {}): Dialog {
  const none = d && d.views.length ? undefined : "there are no views on the sheet to export";
  const format = String(v.format ?? "pdf");
  const fields: Dialog["fields"] = [
    { id: "format", label: "Format", type: "choice", value: format, choices: [
      { value: "pdf", label: "PDF: to print and send (vector, the sheet's real size)", ...(none ? { disabled: none } : {}) },
      { value: "svg", label: "SVG: a picture in millimetres (a browser, Inkscape, Illustrator)", ...(none ? { disabled: none } : {}) },
      { value: "dxf", label: "DXF: the lines for CAD and CNC programs, in millimetres", ...(none ? { disabled: none } : {}) },
      { value: "project", label: "Project (.cad.json): the model and its drawings, to open again" },
      BACKUP_CHOICE(can.backup),
    ] },
  ];
  if (format === "backup") return { title: "Export", ok: "Export", fields: [...fields, BACKUP_NOTE] };
  if (format === "pdf" && drawingsOf(scene).length > 1) fields.push({ id: "what", label: "Sheets", type: "choice", value: String(v.what ?? "open"), choices: [{ value: "open", label: "The open drawing" }, { value: "all", label: `All ${drawingsOf(scene).length} drawings, one page each` }] });
  return { title: "Export", ok: "Export", fields };
}
const fileBase = (name: string): string => name.replace(/[^A-Za-z0-9._ -]+/g, "_").trim() || "drawing";
/** The operations of one sheet with everything on it: its lines, its title block and its dimensions. */
const sheetOpsOf = (d: Drawing, lines: Record<string, ViewPieces>, no: [number, number]): Op[] => opsOfSheet(d, lines, no, dimensionOps(d, lines));
/** The file of a drawing (or of all of them, as a PDF): the kernel is asked for the lines of each (what it answered before is kept). */
export async function exportDrawings(kernel: Kernel, scene: Scene, open: Drawing, format: "pdf" | "svg" | "dxf", all: boolean, kept: Map<string, ViewPieces>, stamp: { graph: string }): Promise<Result<{ name: string; bytes: Uint8Array; mime: string; message: string }>> {
  const list = format === "pdf" && all ? [...drawingsOf(scene)] : [open];
  const pages: { d: Drawing; lines: Record<string, ViewPieces>; no: [number, number] }[] = [];
  for (const d of list) {
    const lines = await askViews(kernel, scene, d, kept, stamp);
    if (!lines.ok) return lines;
    pages.push({ d, lines: lines.value, no: [Math.max(1, drawingsOf(scene).findIndex((x) => x.id === d.id) + 1), Math.max(1, drawingsOf(scene).length)] });
  }
  const enc = new TextEncoder();
  if (format === "pdf") return ok({ name: `${fileBase(list.length > 1 ? "drawings" : open.name)}.pdf`, bytes: pdfOf(pages.map((q) => ({ size: sheetMm(q.d), ops: sheetOpsOf(q.d, q.lines, q.no) })), open.name), mime: "application/pdf", message: `saved the ${list.length > 1 ? `${list.length} drawings` : "drawing"} as a PDF` });
  const q = pages[0]!;
  if (format === "dxf") return ok({ name: `${fileBase(open.name)}.dxf`, bytes: enc.encode(dxfOf(sheetOpsOf(q.d, q.lines, q.no))), mime: "application/dxf", message: "saved the sheet as a DXF, in millimetres" });
  return ok({ name: `${fileBase(open.name)}.svg`, bytes: enc.encode(drawingFile(q.d, q.lines, q.no).text), mime: "image/svg+xml", message: "saved the sheet as an SVG, in millimetres" });
}
/** The drawing the answers of the sheet's rows make of `d` (the name, the size, portrait, the angle and the title block); the views are laid out again when the sheet's size changed. */
export function applyProperties(d: Drawing, a: Record<string, string | number | boolean>, lines: Record<string, ViewPieces>): Drawing {
  const sheet = withSheet(withName(d, String(a.name ?? d.name)), isSheetSize(a.size) ? a.size : d.size, a.portrait === true, a.angle === "third" ? "third" : "first");
  const block = withBlock(sheet, { title: String(a.title ?? ""), company: String(a.company ?? ""), drawnBy: String(a.drawnBy ?? ""), date: String(a.date ?? ""), material: String(a.material ?? ""), revision: String(a.revision ?? "") });
  return block.size !== d.size || block.portrait !== d.portrait ? refit(block, lines) : block;
}

// ---- what the page can ask for ----
/** What a person can do on the sheet that is one step of the history (the ones that ask a question or make a drawing are flows of their own). */
export type DrawingAction =
  | { kind: "scale"; view: string; scale: number }
  | { kind: "move"; view: string; at: [number, number] }
  | { kind: "slide"; view: string; by: number }
  | { kind: "addViews"; dirs: ViewDir[]; from: string | null }
  | { kind: "addView"; dir: ViewDir; from: string | null }
  | { kind: "deleteView"; view: string }
  | { kind: "hidden"; on: boolean }
  | { kind: "addDim"; view: string; a: DimRef; b?: DimRef; at: [number, number] }
  | { kind: "moveDim"; id: string; at: [number, number] }
  | { kind: "deleteDim"; id: string }
  | { kind: "tolerance"; id: string; tol: { plus: number; minus: number } | null }
  | { kind: "addNote"; view: string; tip: [number, number]; at: [number, number]; text: string }
  | { kind: "setNote"; id: string; text: string }
  | { kind: "refit" }
  | { kind: "nameView"; view: string; name: string };
/** The drawing after an action, and the view to have selected after it; or why it cannot be done. The scene is only for the ids of new views. */
export function applyAction(scene: Scene, d: Drawing, a: DrawingAction, lines: Record<string, ViewPieces>): Result<{ drawing: Drawing; select: string | null }> {
  switch (a.kind) {
    case "scale": return ok({ drawing: withScale(d, a.view, a.scale), select: a.view });
    case "addViews": { const r = withViews(scene, d, a.dirs, a.from); return r.ok ? ok({ drawing: r.value.drawing, select: r.value.first }) : r; }
    case "nameView": return ok({ drawing: { ...d, views: d.views.map((v) => { if (v.id !== a.view) return v; const { name: _n, ...rest } = v; return a.name.trim() ? { ...rest, name: a.name.trim() } : rest; }) }, select: a.view });
    case "slide": return ok({ drawing: { ...d, views: d.views.map((v) => (v.id === a.view && v.from ? { ...v, gap: Math.max(2, (v.gap ?? VIEW_GAP) + a.by) } : v)) }, select: a.view });
    case "move": return ok({ drawing: withMovedView(d, a.view, a.at), select: a.view });
    case "addView": { const r = withView(scene, d, a.dir, a.from); return r.ok ? ok({ drawing: r.value.drawing, select: r.value.added }) : r; }
    case "deleteView": return ok({ drawing: withoutView(d, a.view), select: null });
    case "hidden": return ok({ drawing: withHidden(d, a.on), select: null });
    case "addDim": return ok({ drawing: withDimension(d, a.view, a.a, a.b, a.at), select: null });
    case "moveDim": return ok({ drawing: withDimensionAt(d, a.id, a.at), select: null });
    case "addNote": return ok({ drawing: withNote(d, a.view, a.tip, a.at, a.text), select: null });
    case "setNote": return ok({ drawing: a.text.trim() ? withNoteText(d, a.id, a.text) : withoutDimension(d, a.id), select: null });
    case "tolerance": return ok({ drawing: withTolerance(d, a.id, a.tol), select: null });
    case "deleteDim": return ok({ drawing: withoutDimension(d, a.id), select: null });
    case "refit": return ok({ drawing: refit(d, lines), select: null });
  }
}

// ---- what the page shows (the page may import only this layer) ----
export type { Drawing, DrawingView, ViewPieces, ViewDir } from "../operation/drawing.ts";
export { VIEW_DIRS } from "../operation/drawing.ts";
import { sheetSvg } from "../operation/sheetsvg.ts";
import { sheetMm as sheetSizeMm } from "../operation/drawing.ts";
export const sheetSize = sheetSizeMm;
/** The view that stands by itself which a view belongs to (the view itself when it is one), and the views projected from it: what a drag of the view moves together. */
export const viewGroup = (d: Drawing, id: string): { id: string; family: string[]; slide?: { axis: [number, number]; family: string[] } } => {
  const own = d.views.find((v) => v.id === id), side = own ? sideOfParent(d, own) : null; // (a projected view slides along the axis it stands away from its parent on, with the views projected from it)
  const slide = own?.from && side ? { slide: { axis: side, family: familyOf(d, id) } } : {};
  let root = d.views.find((v) => v.id === id);
  for (let i = 0; root?.from && i < 8; i++) root = d.views.find((v) => v.id === root!.from) ?? root;
  const r = root?.id ?? id;
  return { id: r, family: familyOf(d, r).filter((x) => x !== r), ...slide };
};
/** The sheet as an SVG's text (the same the file has), with the view selected framed. */
export const drawingPicture = (d: Drawing, lines: Record<string, ViewPieces>, o: { selected: string | null; sheetNo: [number, number]; asking: boolean; overlay?: string; icon?: (key: string) => string; flash?: string }): string => sheetSvg(d, lines, { selected: o.selected, sheetNo: o.sheetNo, noPaper: false, edit: true, ...(o.icon ? { icon: o.icon } : {}), ...(o.flash ? { flash: o.flash } : {}), waiting: o.asking, ...(o.overlay ? { overlay: o.overlay } : {}) });
/** The file name a drawing is saved under, and its text: the sheet as an SVG, sized in millimetres. */
export const drawingFile = (d: Drawing, lines: Record<string, ViewPieces>, sheetNo: [number, number]): { name: string; text: string } => ({ name: `${d.name.replace(/[^A-Za-z0-9._ -]+/g, "_").trim() || "drawing"}.svg`, text: `<?xml version="1.0" encoding="UTF-8"?>\n${sheetSvg(d, lines, { sheetNo, overlay: dimensionOverlay(dimensionItems(d, lines), [], sheetMm(d)[1]) })}` });

/** A change of the title block's structure (`dec_title_block_grid`), made by the panel's buttons and rows while the block is being built. */
export type GridAction =
  | { kind: "cell"; id: string; patch: Parameters<typeof setCell>[2] }
  | { kind: "addCell"; after: string | null }
  | { kind: "removeCell"; id: string }
  | { kind: "addRow"; at: number; where: "above" | "below" }
  | { kind: "removeRow"; at: number }
  | { kind: "reset" }
  | { kind: "anchor" }
  | { kind: "set"; grid: BlockGrid };
/** The drawing after a change of its block, and the cell to have picked after it (null: none); null when it cannot be done. The grid is kept whole in the drawing from the first change on. */
export function gridAct(d: Drawing, a: GridAction, cell: string | null): { drawing: Drawing; cell: string | null } | null {
  const g = gridOf(d), keep = (grid: BlockGrid | null, pick: string | null = cell): { drawing: Drawing; cell: string | null } | null => (grid ? { drawing: { ...d, grid }, cell: pick } : null);
  switch (a.kind) {
    case "cell": { // (a renamed field leaves the link of its old name: a field is linked by its name, `in_2746`)
      const old = findCell(g, a.id)?.cell, patch = a.patch.name !== undefined && old && fieldKey(a.patch.name) !== fieldKey(old.name) ? { ...a.patch, shared: false } : a.patch;
      return keep(setCell(g, a.id, patch));
    }
    case "addCell": { const r = addCell(g, a.after ?? cell); return keep(r.grid, r.id); }
    case "removeCell": return keep(removeCell(g, a.id), null);
    case "addRow": { const r = addRow(g, a.at, a.where); return keep(r.grid, r.id); }
    case "removeRow": return keep(removeRow(g, a.at), null);
    case "reset": return { drawing: { ...d, grid: defaultGrid(d.block, borderBox(d).w) }, cell: null };
    case "anchor": return keep(anchored(g));
    case "set": return keep(a.grid);
  }
}
