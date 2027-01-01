// DRAWINGS, the interaction side (`dec_drawings`): what a person's choices on a sheet come to as drawings and commands, and the asking of the kernel for the lines of each view. The windows (`ui/drawingbox.ts`, `ui/drawingstage.ts`)
// only show and report; the meaning is here (the panel's rows, the ring and the measuring are in `drawingtools.ts`). Everything that changes a drawing is a command (`addDrawing`, `setDrawing`, `deleteDrawing`), so undo, Save and Open work as they do for the rest.
import type { Scene } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import { formatId } from "../shared/ref.ts";
import type { DimRef, Drawing, DrawingView, ProjectionAngle, SheetSize, TitleBlock, ViewDir, ViewPieces, ViewRequest } from "../operation/drawing.ts";
import { frameOfDir, boxPieces, layout, EMPTY_BLOCK, gridOf, borderBox, arrange,  canProject, dirLabel, familyOf, freeName, isSheetSize, newDrawing, requestKey, requestsOf, sheetMm, viewArea, VIEW_GAP, VIEW_DIRS, sideOfParent } from "../operation/drawing.ts";
import { fieldKey, addCell, addRow, anchored, cloneGrid, defaultGrid, findCell, removeCell, removeRow, setCell } from "../operation/titlegrid.ts";
import type { BlockGrid } from "../operation/titlegrid.ts";
import type { Dialog } from "./transfer.ts";
import { BACKUP_CHOICE, BACKUP_NOTE } from "./transfer.ts";
import type { Op } from "../operation/sheetops.ts";
import { opsOfSheet } from "../operation/sheetops.ts";
import { uncovered } from "../operation/hiddenlines.ts";
import { pdfCanWrite, pdfOf } from "../operation/sheetpdf.ts";
import { english, language, t, type Say } from "../shared/i18n.ts";
import { prepareShaper, type FontBytes, type Shaper } from "../operation/pdfscripts.ts";
import { dxfOf } from "../operation/sheetdxf.ts";
import { dimensionItems, dimensionOverlay, dimensionOps, withDimension, withDimensionAt, withNote, withNoteText, withBend, withNoteTip, withoutDimension, withTolerance, withKept, withRepicked } from "../operation/drawingdim.ts";
import type { Kernel } from "./engine.ts";
import { graphOf } from "./engine.ts";
import type { CompileOutcome } from "./engine.ts";
import type { Vec3 } from "../math/vec.ts";
import { outlineOf } from "../operation/outline.ts";
import { drawnApart, explodeMoves } from "./explode.ts";
export { whyNoExplode } from "./explode.ts";
import type { ExplodeKept } from "./explode.ts";
import { settings } from "../shared/settings.ts";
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
/** The bodies' boxes as the model has them now (`boxPieces`). */
const bodyBoxes = (scene: Scene): { id: string; min: readonly number[]; max: readonly number[] }[] => Object.values(scene.parts).flatMap((p) => (p.kind === "body" && typeof p.id === "string" && p.bbox ? [{ id: p.id, min: p.bbox.min, max: p.bbox.max }] : []));
const collect = (scene: Scene, asks: readonly ViewRequest[], kept: ReadonlyMap<string, ViewPieces>): Record<string, ViewPieces> => {
  const boxes = bodyBoxes(scene), out: Record<string, ViewPieces> = {};
  for (const r of asks) { const k = kept.get(requestKey(r)); const got = k ? { ...k, id: r.id } : boxPieces(r, boxes); if (got) out[r.id] = got; }
  return out;
};
/** What can be drawn of each view at once, without asking the kernel: its lines where they are kept for this model, else the outlines of its bodies' boxes (`pending`). */
export const linesNow = (scene: Scene, d: Drawing, kept: ReadonlyMap<string, ViewPieces>, stamp: { graph: string }): Record<string, ViewPieces> =>
  collect(scene, requestsOf(d), stamp.graph === modelStamp(scene) ? kept : new Map());

/** The questions the kernel is working on now, so a view asked for again while it is being made is not made twice. */
const flying = new WeakMap<Map<string, ViewPieces>, Map<string, ReturnType<NonNullable<Kernel["exportViews"]>>>>();
/**
 * The lines of every view of a drawing, from the kernel. The answers are kept for the model and the question they were made for (`kept`): asking again for a drawing whose model and views are the same gives them at once,
 * and a view that was moved or rescaled is not asked again (its lines are the same). The views are asked one at a time, so each can be shown as it comes (`partial`, the others as their boxes), and no more are
 * asked once `stale` says the sheet is no longer the one asked for. Resolves to an error text when the kernel cannot (a model with no body yet).
 */
export async function askViews(kernel: Kernel, scene: Scene, d: Drawing, kept: Map<string, ViewPieces>, stamp: { graph: string }, o: { partial?: (lines: Record<string, ViewPieces>) => void; stale?: () => boolean } = {}): Promise<Result<Record<string, ViewPieces>>> {
  if (!kernel.exportViews) return err("this kernel cannot make drawing views");
  const graph = graphOf(scene);
  const gkey = JSON.stringify(graph);
  if (gkey !== stamp.graph) { kept.clear(); stamp.graph = gkey; } // (the model changed: nothing kept is true any more)
  const asks = requestsOf(d);
  const busy = flying.get(kept) ?? new Map<string, ReturnType<NonNullable<Kernel["exportViews"]>>>();
  flying.set(kept, busy);
  for (const r of asks) {
    if (stamp.graph !== gkey || o.stale?.()) break;
    const key = requestKey(r);
    if (kept.has(key)) continue;
    const mine = gkey + key;
    let p = busy.get(mine);
    if (!p) { p = kernel.exportViews(graph, [r]); busy.set(mine, p); void p.finally(() => busy.delete(mine)).catch(() => {}); }
    const a = await p;
    if (!a.ok) return err(a.error);
    const v = a.views[0];
    if (v && stamp.graph === gkey) { kept.set(key, { ...v, hidden: uncovered(v.hidden, v.visible) }); o.partial?.(collect(scene, asks, kept)); }
  }
  const out: Record<string, ViewPieces> = {};
  for (const r of asks) { const k = kept.get(requestKey(r)); if (k) out[r.id] = { ...k, id: r.id }; }
  return ok(out);
}

// ---- the pictures of the blocks ----
/** The size of a block's picture, in its own pixels (shown at half that). */
export const PICTURE = { w: 144, h: 120 } as const;
const pictured = new WeakMap<object, Partial<Record<ViewDir, Uint8Array>>>();
/** The outline of the model from each direction (`outlineOf`), made once for a mesh; null with no mesh to look at. */
export function viewPictures(outcome: CompileOutcome): Partial<Record<ViewDir, Uint8Array>> | null {
  const mesh = outcome.kernel?.mesh;
  if (!mesh) return null;
  let made = pictured.get(mesh);
  if (!made) {
    made = {};
    for (const dir of VIEW_DIRS) { const p = outlineOf(mesh.vertices, mesh.triangles, frameOfDir(dir), PICTURE.w, PICTURE.h); if (p) made[dir] = p; }
    pictured.set(mesh, made);
  }
  return made;
}

// ---- the bodies drawn apart ----
/** How far each body is drawn from its place in the 3D view's exploded view, as it was left (or as it would open), by body id. Empty when there is nothing to take apart. */
export function apartNow(scene: Scene, outcome: CompileOutcome, left: ExplodeKept | null): Record<string, Vec3> {
  const out: Record<string, Vec3> = {};
  for (const b of drawnApart(scene, outcome, left?.amount || settings.assembly.explodeStart, explodeMoves(left))) {
    const part = scene.parts[b.body];
    if (part?.kind === "body" && typeof part.id === "string" && b.shift.some((x) => Math.abs(x) > 1e-6)) out[part.id] = [+b.shift[0].toFixed(3), +b.shift[1].toFixed(3), +b.shift[2].toFixed(3)];
  }
  return out;
}
/** Whether a view drawn apart no longer says what the exploded view does. */
export const apartChanged = (d: Drawing, now: Record<string, Vec3>): boolean => Object.keys(now).length > 0 && d.views.some((v) => v.apart && JSON.stringify(Object.entries(v.apart).sort()) !== JSON.stringify(Object.entries(now).sort()));
/** The views drawn apart, taken again from how the exploded view stands now. */
export const retaken = (d: Drawing, now: Record<string, Vec3>): Drawing => ({ ...d, views: d.views.map((v) => (v.apart ? { ...v, apart: now } : v)) });

/** A sheet still laid out by the app, laid out again (at its own scale, or the one that fits); one the person has placed is left as it is. */
export const settled = (scene: Scene, d: Drawing, kept: ReadonlyMap<string, ViewPieces>, stamp: { graph: string }): Drawing => (d.auto && d.views.length ? arrange(d, linesNow(scene, d, kept, stamp)) : d);

// ---- making a drawing ----
const nextIds = (scene: Scene, count: number): string[] => Array.from({ length: count }, (_, i) => formatId("dr", scene.counter + 1 + i));
const viewId = (scene: Scene, k: number): string => formatId("v", scene.counter + 1 + k);

/** A drawing with the sheet and its title block and no views (the model has no body yet): the paper, the border and the boxes can still be set up. */
export const emptyDrawingCommand = (scene: Scene, inches: boolean): Command => ({ type: "addDrawing", drawing: { ...newDrawing(nextIds(scene, 1)[0]!, freeName(drawingsOf(scene).map((x) => x.name), "Drawing"), inches, { ...sharedBlock(scene), date: today() }), auto: true } });
/** The boxes of the title block that are the project's, typed once and the same on every sheet (`in_2715`); the title, the date and the sheet's own number are each sheet's. */
const SHARED_FIELDS = ["company", "drawnBy", "material", "revision"] as const;
type SharedField = (typeof SHARED_FIELDS)[number];
/** What the project's sheets say in the shared boxes: the first sheet's (they are kept the same). */
const sharedBlock = (scene: Scene): Pick<TitleBlock, SharedField> => { const b = drawingsOf(scene)[0]?.block; return { company: b?.company ?? "", drawnBy: b?.drawnBy ?? "", material: b?.material ?? "", revision: b?.revision ?? "" }; };
/** A new sheet like this one (`in_2715`): the same paper, turn, projection angle, scale and the shared boxes of the title block, with no views, its own name and the date of today. The views are added on it as on any sheet. */
export function sheetFrom(scene: Scene, d: Drawing): Command {
  const id = nextIds(scene, 1)[0]!;
  const name = freeName(drawingsOf(scene).map((x) => x.name), "Drawing");
  const { dims: _dims, notes: _notes, ...carried } = d; // (the marks belong to the views: a drawing with none carries none)
  const scale = d.scale ?? d.views[0]?.scale;
  return { type: "addDrawing", drawing: { ...carried, auto: true, ...(scale ? { scale } : {}), id, name, block: { ...EMPTY_BLOCK, ...sharedBlock(scene), date: today() }, ...(d.grid ? { grid: gridForNewSheet(d.grid) } : {}), views: [] } };
}
/** The block of a new sheet (`dec_title_block_grid`): the structure of this one with the shared cells as they are, the date of today and the other typed cells empty. */
const gridForNewSheet = (g: BlockGrid): BlockGrid => ({ ...cloneGrid(g), rows: g.rows.map((r) => ({ ...r, cells: r.cells.map((c) => ({ ...c, value: c.kind ? "" : c.shared ? c.value : c.id === "date" ? today() : "" })) })) });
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
function withViews(scene: Scene, d: Drawing, dirs: readonly ViewDir[], from: string | null): Result<{ drawing: Drawing; first: string | null; left: string[] }> {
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
const projectFrom = (d: Drawing, from: string | null, dir: ViewDir): DrawingView | null => {
  const flat = d.views.filter((v) => v.dir !== "iso");
  const order = [...(from ? flat.filter((v) => v.id === from) : []), ...flat.filter((v) => !v.from), ...flat.filter((v) => v.from)];
  return order.find((v) => canProject(d, v, dir)) ?? null;
};
/** `withView`, with the counter of ids moved on by the views made already in this round. */
const withViewNo = (scene: Scene, d: Drawing, dir: ViewDir, from: string | null, made: number): Result<{ drawing: Drawing; added: string }> => withView({ ...scene, counter: scene.counter + made }, d, dir, from);
/** A view and the views projected from it taken away. */
const withoutView = (d: Drawing, id: string): Drawing => { const gone = new Set(familyOf(d, id)); const dims = (d.dims ?? []).filter((m) => !gone.has(m.view)), notes = (d.notes ?? []).filter((m) => !gone.has(m.view)); const { dims: _x, notes: _y, ...rest } = d; return { ...rest, views: d.views.filter((v) => !gone.has(v.id)), ...(dims.length ? { dims } : {}), ...(notes.length ? { notes } : {}) }; };
/** One view taken away, the ones projected from it kept: each is lined up with another that can show it, or stands by itself where it was. */
function removeOne(d: Drawing, id: string, lines: Record<string, ViewPieces>): Drawing {
  const at = new Map(layout(d, lines).map((p) => [p.view.id, p.at]));
  const dims = (d.dims ?? []).filter((m) => m.view !== id), notes = (d.notes ?? []).filter((m) => m.view !== id);
  const { dims: _x, notes: _y, ...rest } = d;
  let cur: Drawing = { ...rest, views: d.views.filter((v) => v.id !== id), ...(dims.length ? { dims } : {}), ...(notes.length ? { notes } : {}) };
  for (const v of d.views.filter((x) => x.from === id)) {
    const { from: _f, gap: _g, ...alone } = v;
    const others = { ...cur, views: cur.views.filter((x) => !familyOf(cur, v.id).includes(x.id)) };
    const p = projectFrom(others, null, v.dir);
    cur = { ...cur, views: cur.views.map((x) => (x.id === v.id ? { ...alone, at: at.get(v.id) ?? v.at, ...(p ? { from: p.id } : {}) } : x)) };
  }
  return cur;
}
/** The views of a sheet the app lays out, lined up afresh as if they had been added together (the front first); each keeps its id, name and marks. */
function relined(d: Drawing): Drawing {
  let cur: Drawing = { ...d, views: [] };
  let pending = [...d.views].sort((x, y) => VIEW_DIRS.indexOf(x.dir) - VIEW_DIRS.indexOf(y.dir));
  const put = (v: DrawingView, from: DrawingView | null): void => { const { from: _f, gap: _g, ...rest } = v; cur = { ...cur, views: [...cur.views, { ...rest, ...(from ? { from: from.id } : {}) }] }; pending = pending.filter((x) => x !== v); };
  while (pending.length) {
    const next = pending.find((v) => !cur.views.length || v.dir === "iso" || projectFrom(cur, null, v.dir));
    put(next ?? pending[0]!, next && next.dir !== "iso" ? projectFrom(cur, null, next.dir) : null);
  }
  return cur;
}
/** One view drawn apart, or assembled again (`null`). */
const withApart = (d: Drawing, id: string, apart: Record<string, Vec3> | null): Drawing => ({ ...d, views: d.views.map((v) => { if (v.id !== id) return v; const { apart: _a, ...rest } = v; return apart ? { ...rest, apart } : rest; }) });
/** A view's block pressed: the view of that direction is added, or taken away when it is there. */
function toggleView(scene: Scene, d: Drawing, dir: ViewDir, from: string | null, lines: Record<string, ViewPieces>, apart: Record<string, Vec3> = {}): Result<{ drawing: Drawing; select: string | null }> {
  const there = d.views.filter((v) => v.dir === dir);
  let next: Drawing, select: string | null = null;
  if (there.length) next = there.reduce((acc, v) => removeOne(acc, v.id, lines), d);
  else {
    const p = dir === "iso" ? null : projectFrom(d, from, dir);
    const r = withView(scene, d, dir, p?.id ?? null);
    if (!r.ok) return r;
    next = r.value.drawing;
    select = r.value.added;
    if (Object.keys(apart).length) next = withApart(next, select, apart); // (made while the 3D view is exploded: the view starts exploded)
    if (d.scale !== undefined) next = { ...next, views: next.views.map((v) => (v.id === select && !v.from ? { ...v, scale: d.scale! } : v)) };
  }
  return ok({ drawing: next.auto ? relined(next) : next, select });
}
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
export const refit = (d: Drawing, lines: Record<string, ViewPieces>): Drawing => { const { scale: _s, ...rest } = d; return arrange({ ...rest, auto: true }, lines); };
/** The app no longer lays the views out: the person has placed or sized one. */
const byHand = (d: Drawing): Drawing => { const { auto: _a, ...rest } = d; return rest; };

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
  if (format === "backup") return { title: "Save", ok: "Save", stays: true, fields: [...fields, BACKUP_NOTE] };
  if (format === "pdf" && drawingsOf(scene).length > 1) fields.push({ id: "what", label: "Sheets", type: "choice", value: String(v.what ?? "open"), choices: [{ value: "open", label: "The open drawing" }, { value: "all", label: `All ${drawingsOf(scene).length} drawings, one page each` }] });
  return { title: "Save", ok: "Save", stays: true, fields };
}
const fileBase = (name: string): string => name.replace(/[^A-Za-z0-9._ -]+/g, "_").trim() || "drawing";
/** The operations of one sheet with everything on it: its lines, its title block and its dimensions. */
const sheetOpsOf = (d: Drawing, lines: Record<string, ViewPieces>, no: [number, number], say: Say = t): Op[] => opsOfSheet(d, lines, no, dimensionOps(d, lines, say), say);
/** A sheet for a PDF: in the app's language, or wholly in English when the PDF cannot write one of the app's words in it (`in_3324`), as when its font could not be fetched. */
function pdfOpsOf(d: Drawing, lines: Record<string, ViewPieces>, no: [number, number], shaper?: Shaper): { ops: Op[]; short: boolean } {
  let short = false;
  const ops = sheetOpsOf(d, lines, no, (text, ...args) => { const said = t(text, ...args); if (!pdfCanWrite(said, shaper)) short = true; return said; });
  return { ops: short ? sheetOpsOf(d, lines, no, english) : ops, short };
}
/** The PDF of the sheets. The fonts its words need beyond the ones at hand are fetched first (`in_3342`); where that fails, or a word is in a script none of them has, the file is still made, and `short` says so. */
export async function drawingPdf(pages: readonly { d: Drawing; lines: Record<string, ViewPieces>; no: [number, number] }[], title: string, fonts?: FontBytes): Promise<{ bytes: Uint8Array; short: boolean }> {
  const words = new Set(pages.flatMap((q) => sheetOpsOf(q.d, q.lines, q.no)).flatMap((o) => (o.k === "text" && !pdfCanWrite(o.text) ? [o.text] : [])));
  let shaper: Shaper | undefined, failed = false;
  if (words.size && fonts) try { shaper = await prepareShaper([...words], language.code, fonts); } catch { failed = true; }
  const unwritten = [...words].some((w) => !pdfCanWrite(w, shaper)); // (a word no font at hand can write, as a note in Arabic or an emoji: it comes out as "?", and that is said, `in_4151`)
  return { bytes: pdfOf(pages.map((q) => ({ size: sheetMm(q.d), ops: pdfOpsOf(q.d, q.lines, q.no, shaper).ops })), title, shaper), short: failed || unwritten };
}
/** The file of a drawing (or of all of them, as a PDF): the kernel is asked for the lines of each (what it answered before is kept). */
export async function exportDrawings(kernel: Kernel, scene: Scene, open: Drawing, format: "pdf" | "svg" | "dxf", all: boolean, kept: Map<string, ViewPieces>, stamp: { graph: string }, fonts?: FontBytes): Promise<Result<{ name: string; bytes: Uint8Array; mime: string; message: string }>> {
  const list = format === "pdf" && all ? [...drawingsOf(scene)] : [open];
  const pages: { d: Drawing; lines: Record<string, ViewPieces>; no: [number, number] }[] = [];
  for (const d of list) {
    const lines = await askViews(kernel, scene, d, kept, stamp);
    if (!lines.ok) return lines;
    pages.push({ d, lines: lines.value, no: [Math.max(1, drawingsOf(scene).findIndex((x) => x.id === d.id) + 1), Math.max(1, drawingsOf(scene).length)] });
  }
  const enc = new TextEncoder();
  // (a sheet with lost dimensions does not go out unnoticed)
  const lost = pages.reduce((n, p) => n + dimensionItems(p.d, p.lines).filter((i) => i.lost).length, 0);
  const told = (message: string): string => (lost ? `${message}. Also: ${english("lost dimensions in it: {0}", lost)}` : message); // (last: its pattern would swallow what follows it, and leave that in English)
  if (format === "pdf") {
    const pdf = await drawingPdf(pages, open.name, fonts);
    const message = pdf.short ? "saved the PDF, but its font was not fetched: some words are English or ?" : list.length > 1 ? `saved the ${list.length} drawings as a PDF` : "saved the drawing as a PDF";
    return ok({ name: `${fileBase(list.length > 1 ? "drawings" : open.name)}.pdf`, bytes: pdf.bytes, mime: "application/pdf", message: told(message) });
  }
  const q = pages[0]!;
  if (format === "dxf") return ok({ name: `${fileBase(open.name)}.dxf`, bytes: enc.encode(dxfOf(sheetOpsOf(q.d, q.lines, q.no))), mime: "application/dxf", message: told("saved the sheet as a DXF, in millimetres") });
  return ok({ name: `${fileBase(open.name)}.svg`, bytes: enc.encode(drawingFile(q.d, q.lines, q.no).text), mime: "image/svg+xml", message: told("saved the sheet as an SVG, in millimetres") });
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
  | { kind: "toggleView"; dir: ViewDir; from: string | null; /** the 3D view is exploded: a view made now is drawn apart too */ apart?: Record<string, Vec3> }
  | { kind: "explode"; view: string; apart: Record<string, Vec3> | null }
  | { kind: "addView"; dir: ViewDir; from: string | null }
  | { kind: "deleteView"; view: string }
  | { kind: "hidden"; on: boolean }
  | { kind: "addDim"; view: string; a: DimRef; b?: DimRef; at: [number, number] }
  | { kind: "moveDim"; id: string; at: [number, number] }
  | { kind: "moveBend"; id: string; bend: [number, number] | null }
  | { kind: "addTip"; id: string; tip: [number, number] }
  | { kind: "deleteDim"; id: string }
  | { kind: "keepDim"; id: string }
  | { kind: "repickDim"; id: string; view: string; a: DimRef; b?: DimRef; at: [number, number] }
  | { kind: "tolerance"; id: string; tol: { plus: number; minus: number } | null }
  | { kind: "addNote"; view: string; tip: [number, number]; at: [number, number]; text: string; more?: [number, number][] }
  | { kind: "setNote"; id: string; text: string }
  | { kind: "refit" }
  | { kind: "nameView"; view: string; name: string };
/** The drawing after an action, and the view to have selected after it; or why it cannot be done. The scene is only for the ids of new views. */
export function applyAction(scene: Scene, d: Drawing, a: DrawingAction, lines: Record<string, ViewPieces>): Result<{ drawing: Drawing; select: string | null }> {
  switch (a.kind) {
    case "scale": return ok({ drawing: byHand(withScale(d, a.view, a.scale)), select: a.view });
    case "toggleView": return toggleView(scene, d, a.dir, a.from, lines, a.apart);
    case "explode": return a.apart && !Object.keys(a.apart).length ? err("an exploded view is of two bodies or more that are shown") : ok({ drawing: withApart(d, a.view, a.apart), select: a.view });
    case "addViews": { const r = withViews(scene, d, a.dirs, a.from); return r.ok ? ok({ drawing: r.value.drawing, select: r.value.first }) : r; }
    case "nameView": return ok({ drawing: { ...d, views: d.views.map((v) => { if (v.id !== a.view) return v; const { name: _n, ...rest } = v; return a.name.trim() ? { ...rest, name: a.name.trim() } : rest; }) }, select: a.view });
    case "slide": return ok({ drawing: byHand({ ...d, views: d.views.map((v) => (v.id === a.view && v.from ? { ...v, gap: Math.max(2, (v.gap ?? VIEW_GAP) + a.by) } : v)) }), select: a.view });
    case "move": return ok({ drawing: byHand(withMovedView(d, a.view, a.at)), select: a.view });
    case "addView": { const r = withView(scene, d, a.dir, a.from); return r.ok ? ok({ drawing: r.value.drawing, select: r.value.added }) : r; }
    case "deleteView": return ok({ drawing: withoutView(d, a.view), select: null });
    case "hidden": return ok({ drawing: withHidden(d, a.on), select: null });
    case "addDim": return ok({ drawing: withDimension(d, a.view, a.a, a.b, a.at, lines), select: null });
    case "moveDim": return ok({ drawing: withDimensionAt(d, a.id, a.at), select: null });
    case "moveBend": return ok({ drawing: withBend(d, a.id, a.bend), select: null });
    case "addTip": return ok({ drawing: withNoteTip(d, a.id, a.tip), select: null });
    case "addNote": return ok({ drawing: withNote(d, a.view, a.tip, a.at, a.text, a.more), select: null });
    case "setNote": return ok({ drawing: a.text.trim() ? withNoteText(d, a.id, a.text) : withoutDimension(d, a.id), select: null });
    case "tolerance": return ok({ drawing: withTolerance(d, a.id, a.tol), select: null });
    case "keepDim": return ok({ drawing: withKept(d, a.id, lines), select: null });
    case "repickDim": return ok({ drawing: withRepicked(d, a.id, a.view, a.a, a.b, a.at, lines), select: null });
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
export const drawingPicture = (d: Drawing, lines: Record<string, ViewPieces>, o: { selected: string | null; sheetNo: [number, number]; asking: boolean; overlay?: string; icon?: (key: string) => string; flash?: string; /** nothing on it to press or type in */ plain?: boolean }): string => sheetSvg(d, lines, { selected: o.selected, sheetNo: o.sheetNo, noPaper: false, ...(o.plain ? {} : { edit: true }), ...(o.icon ? { icon: o.icon } : {}), ...(o.flash ? { flash: o.flash } : {}), waiting: o.asking, ...(o.overlay ? { overlay: o.overlay } : {}) });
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
