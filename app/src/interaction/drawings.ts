// DRAWINGS, the interaction side (`dec_drawings`): what a person's choices on the Drawings page come to as drawings and commands, and the asking of the kernel for the lines of each view. The page (`ui/drawingpage.ts`)
// only shows and reports; the meaning is here. Everything that changes a drawing is a command (`addDrawing`, `setDrawing`, `deleteDrawing`), so undo, Save and Open work as they do for the rest.
import type { Scene } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import { formatId } from "../shared/ref.ts";
import type { Drawing, DrawingView, ProjectionAngle, SheetSize, TitleBlock, ViewDir, ViewPieces } from "../operation/drawing.ts";
import { SHEET_SIZES, arrange, canProject, dirLabel, familyOf, freeName, isSheetSize, newDrawing, requestKey, requestsOf, scaleText, sheetMm, viewArea, STANDARD_SCALES } from "../operation/drawing.ts";
import type { Dialog } from "./transfer.ts";
import type { Kernel } from "./engine.ts";
import { graphOf } from "./engine.ts";
import { bodyLabel } from "./panels.ts";

/** The bodies a view can show, as the lists name them. */
export const bodiesOf = (scene: Scene): { id: string; label: string }[] => Object.values(scene.parts).flatMap((p) => (p.kind === "body" && typeof p.id === "string" ? [{ id: p.id, label: bodyLabel(scene, p.ref) }] : []));

export const drawingsOf = (scene: Scene): readonly Drawing[] => scene.drawings ?? [];
export const drawingNamed = (scene: Scene, id: string | null): Drawing | null => (id ? drawingsOf(scene).find((d) => d.id === id) ?? null : null);

// ---- the lines of the views ----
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
  const d0: Drawing = { ...newDrawing(id, freeName(drawingsOf(scene).map((x) => x.name), "Drawing"), false, { title: c.title, company: c.company, drawnBy: c.drawnBy, material: c.material, date: today() }), size: c.size, portrait: c.portrait, angle: c.angle, views: firstViews(scene, c.views, c.bodies, 1) };
  const lines = await askViews(kernel, scene, d0, kept, stamp);
  if (!lines.ok) return lines;
  const d = arrange(d0, lines.value);
  return ok({ type: "addDrawing", drawing: d });
}
const today = (): string => new Date().toISOString().slice(0, 10);

// ---- changing a drawing: each gives the drawing as it should be, the page puts it in a `setDrawing` ----
/** A view added: projected from `from` (it takes that view's scale and stands where the alignment puts it), or a base view of its own (it stands in the middle of the room, to be dragged where it should be). */
export function withView(scene: Scene, d: Drawing, dir: ViewDir, from: string | null): Result<{ drawing: Drawing; added: string }> {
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
/** A view and the views projected from it taken away. */
export const withoutView = (d: Drawing, id: string): Drawing => { const gone = new Set(familyOf(d, id)); return { ...d, views: d.views.filter((v) => !gone.has(v.id)) }; };
/** The scale of a view and of what is projected from it, and of the view it is projected from (a family keeps one scale, or its edges would not line up). */
export function withScale(d: Drawing, id: string, scale: number): Drawing {
  let root = d.views.find((v) => v.id === id);
  for (let i = 0; root?.from && i < 8; i++) root = d.views.find((v) => v.id === root!.from) ?? root;
  const ids = new Set(root ? familyOf(d, root.id) : [id]);
  return { ...d, views: d.views.map((v) => (ids.has(v.id) ? { ...v, scale } : v)) };
}
/** A base view moved to where it was dragged; what is projected from it goes with it. */
export const withMovedView = (d: Drawing, id: string, at: [number, number]): Drawing => ({ ...d, views: d.views.map((v) => (v.id === id && !v.from ? { ...v, at } : v)) });
export const withHidden = (d: Drawing, on: boolean): Drawing => ({ ...d, views: d.views.map((v) => ({ ...v, hidden: on })) });
export const withName = (d: Drawing, name: string): Drawing => ({ ...d, name: name.trim() || d.name });
export const withSheet = (d: Drawing, size: SheetSize, portrait: boolean, angle: ProjectionAngle): Drawing => ({ ...d, size, portrait, angle });
export const withBlock = (d: Drawing, block: Partial<TitleBlock>): Drawing => ({ ...d, block: { ...d.block, ...block } });
/** The views fitted to the sheet again, at the scale that fits (after the sheet or the views changed). */
export const refit = (d: Drawing, lines: Record<string, ViewPieces>): Drawing => arrange(d, lines);

// ---- the questions (the same dialog as the file dialogs, `ui/dialog.ts`) ----
const sizeChoices = SHEET_SIZES.map((s) => ({ value: s, label: `${s}  (${sheetMm({ size: s, portrait: false }).map((n) => +n.toFixed(1)).join(" × ")} mm)` }));
const angleChoices = [{ value: "first", label: "First angle (ISO): the top view stands below the front" }, { value: "third", label: "Third angle (ANSI): the top view stands above the front" }];
/** The question that makes a drawing. */
export function newDrawingDialog(scene: Scene, v: Record<string, string | number | boolean>, inches: boolean): Dialog {
  const bodies = bodiesOf(scene);
  const size = isSheetSize(v.size) ? v.size : inches ? "ANSI B" : "A3";
  return { title: "New drawing", ok: "Make drawing", fields: [
    { id: "views", label: "First views", type: "choice", value: String(v.views ?? "three"), choices: [{ value: "front", label: "Front only" }, { value: "three", label: "Front, top and right" }, { value: "four", label: "Front, top, right and isometric" }], note: "More views can be added, and the scale changed, on the sheet." },
    ...(bodies.length > 1 ? [{ id: "body", label: "Show", type: "choice" as const, value: String(v.body ?? ""), choices: [{ value: "", label: "All bodies" }, ...bodies.map((b) => ({ value: b.id, label: b.label }))] }] : []),
    { id: "size", label: "Sheet", type: "choice", value: size, choices: sizeChoices },
    { id: "portrait", label: "Portrait", type: "check", value: v.portrait === true },
    { id: "angle", label: "Projection", type: "choice", value: String(v.angle ?? (size.startsWith("ANSI") ? "third" : "first")), choices: angleChoices },
    { id: "title", label: "Title", type: "text", value: String(v.title ?? "") },
    { id: "company", label: "Company", type: "text", value: String(v.company ?? "") },
    { id: "drawnBy", label: "Drawn by", type: "text", value: String(v.drawnBy ?? "") },
    { id: "material", label: "Material", type: "text", value: String(v.material ?? "") },
  ] };
}
/** The choices of an answered new-drawing dialog. */
export function newDrawingChoices(a: Record<string, string | number | boolean>): NewDrawingChoices {
  return { views: a.views === "front" || a.views === "four" ? a.views : "three", bodies: a.body ? [String(a.body)] : [], size: isSheetSize(a.size) ? a.size : "A3", portrait: a.portrait === true, angle: a.angle === "third" ? "third" : "first", title: String(a.title ?? ""), company: String(a.company ?? ""), drawnBy: String(a.drawnBy ?? ""), material: String(a.material ?? "") };
}
/** The question that changes a drawing's sheet and title block. */
export function propertiesDialog(d: Drawing, v: Record<string, string | number | boolean>): Dialog {
  const size = isSheetSize(v.size) ? v.size : d.size;
  return { title: `${d.name}: sheet and title block`, ok: "Apply", fields: [
    { id: "name", label: "Name", type: "text", value: String(v.name ?? d.name) },
    { id: "size", label: "Sheet", type: "choice", value: size, choices: sizeChoices },
    { id: "portrait", label: "Portrait", type: "check", value: v.portrait === undefined ? d.portrait : v.portrait === true },
    { id: "angle", label: "Projection", type: "choice", value: String(v.angle ?? d.angle), choices: angleChoices },
    { id: "title", label: "Title", type: "text", value: String(v.title ?? d.block.title) },
    { id: "company", label: "Company", type: "text", value: String(v.company ?? d.block.company) },
    { id: "drawnBy", label: "Drawn by", type: "text", value: String(v.drawnBy ?? d.block.drawnBy) },
    { id: "date", label: "Date", type: "text", value: String(v.date ?? d.block.date) },
    { id: "material", label: "Material", type: "text", value: String(v.material ?? d.block.material) },
    { id: "revision", label: "Revision", type: "text", value: String(v.revision ?? d.block.revision) },
  ] };
}
/** The drawing a properties dialog's answers make of `d`; the views are laid out again when the sheet changed. */
export function applyProperties(d: Drawing, a: Record<string, string | number | boolean>, lines: Record<string, ViewPieces>): Drawing {
  const sheet = withSheet(withName(d, String(a.name ?? d.name)), isSheetSize(a.size) ? a.size : d.size, a.portrait === true, a.angle === "third" ? "third" : "first");
  const block = withBlock(sheet, { title: String(a.title ?? ""), company: String(a.company ?? ""), drawnBy: String(a.drawnBy ?? ""), date: String(a.date ?? ""), material: String(a.material ?? ""), revision: String(a.revision ?? "") });
  return block.size !== d.size || block.portrait !== d.portrait ? refit(block, lines) : block;
}

/** The scales the Scale list offers, as text. */
export const scaleChoices = (current: number): { value: number; label: string }[] => { const all = STANDARD_SCALES.includes(current) ? [...STANDARD_SCALES] : [...STANDARD_SCALES, current].sort((a, b) => a - b); return all.map((s) => ({ value: s, label: scaleText(s) })); };
export const DIR_CHOICES: readonly ViewDir[] = ["front", "back", "top", "bottom", "left", "right", "iso"];

// ---- what the page can ask for ----
/** What a person can do on the sheet that is one step of the history (the ones that ask a question or make a drawing are flows of their own). */
export type DrawingAction =
  | { kind: "scale"; view: string; scale: number }
  | { kind: "move"; view: string; at: [number, number] }
  | { kind: "addView"; dir: ViewDir; from: string | null }
  | { kind: "deleteView"; view: string }
  | { kind: "hidden"; on: boolean }
  | { kind: "refit" };
/** The drawing after an action, and the view to have selected after it; or why it cannot be done. The scene is only for the ids of new views. */
export function applyAction(scene: Scene, d: Drawing, a: DrawingAction, lines: Record<string, ViewPieces>): Result<{ drawing: Drawing; select: string | null }> {
  switch (a.kind) {
    case "scale": return ok({ drawing: withScale(d, a.view, a.scale), select: a.view });
    case "move": return ok({ drawing: withMovedView(d, a.view, a.at), select: a.view });
    case "addView": { const r = withView(scene, d, a.dir, a.from); return r.ok ? ok({ drawing: r.value.drawing, select: r.value.added }) : r; }
    case "deleteView": return ok({ drawing: withoutView(d, a.view), select: null });
    case "hidden": return ok({ drawing: withHidden(d, a.on), select: null });
    case "refit": return ok({ drawing: refit(d, lines), select: null });
  }
}

// ---- what the page shows (the page may import only this layer) ----
export type { Drawing, DrawingView, ViewPieces, ViewDir } from "../operation/drawing.ts";
import { sheetSvg } from "../operation/sheetsvg.ts";
import { sheetMm as sheetSizeMm, viewCaption as captionOf, dirLabel as labelOf, VIEW_DIRS, scaleFrom, canProject as canProjectFrom, SHEET_SIZES as SIZES } from "../operation/drawing.ts";
export { VIEW_DIRS, scaleFrom, scaleText };
export const dirName = labelOf;
export const viewName = captionOf;
export const sheetSize = sheetSizeMm;
export const sheetSizes = SIZES;
/** The directions that can be projected from a view of this drawing: not its own, not its opposite, not one that is projected from it already. */
export const projectableDirs = (d: Drawing, from: string | null): ViewDir[] => {
  const parent = from ? d.views.find((v) => v.id === from) : undefined;
  return VIEW_DIRS.filter((dir) => (parent ? canProjectFrom(d, parent, dir) && !d.views.some((v) => v.from === parent.id && v.dir === dir) : true));
};
/** The sheet as an SVG's text (the same the file has), with the view selected framed. */
export const drawingPicture = (d: Drawing, lines: Record<string, ViewPieces>, o: { selected: string | null; sheetNo: [number, number]; asking: boolean }): string => sheetSvg(d, lines, { selected: o.selected, sheetNo: o.sheetNo, noPaper: false, waiting: o.asking });
/** The file name a drawing is saved under, and its text: the sheet as an SVG, sized in millimetres. */
export const drawingFile = (d: Drawing, lines: Record<string, ViewPieces>, sheetNo: [number, number]): { name: string; text: string } => ({ name: `${d.name.replace(/[^A-Za-z0-9._ -]+/g, "_").trim() || "drawing"}.svg`, text: `<?xml version="1.0" encoding="UTF-8"?>\n${sheetSvg(d, lines, { sheetNo })}` });
