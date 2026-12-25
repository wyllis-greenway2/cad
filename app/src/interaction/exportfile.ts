// Export in the formats the app writes (`dec_export_stl`, `dec_export_formats`): STL and 3MF from the kernel's fine mesh, STEP from the kernel's exact solid. One place that says what each is called and what it says when done.
import type { Scene } from "../operation/scene.ts";
import { fileWithClearances, hasClearances } from "./fitexport.ts";
import type { Kernel, StepSchema } from "./engine.ts";
import { withMark } from "../shared/numbers.ts";
import { graphOf, ZERO_WALL } from "./engine.ts";
import { leftOutOfFile, withLeftOut } from "./stepwords.ts";
import { stlBytes, openEdges, pinchedEdges } from "./enginefiles.ts";
import { objBytes } from "./enginefiles.ts";
import { threeMfBytes, threeMfObjects } from "./enginefiles.ts";
import { originalsOf, originalFor } from "./originalmesh.ts";
import type { Original } from "./originalmesh.ts";
import type { Session } from "./session.ts";
import { EXPORT_QUALITY, EXPORT_NOTHING, canExport } from "./exportstl.ts";
import { bodyLabel } from "./panels.ts";

/** What a body is called in the lists (its own name, or "Body 2"), for a file to carry in place of its internal id (`files-08`): a slicer or a CAD program lists the parts by it. */
export const bodyName = (s: Session, id: string): string => { const b = Object.values(s.history.scene.parts).find((p) => p.kind === "body" && p.id === id); return b ? bodyLabel(s.history.scene, b.ref) : id; };

export type ExportFormat = "stl" | "3mf" | "obj" | "step" | "iges" | "brep";
export const FORMATS: Record<ExportFormat, { ext: string; mime: string; label: string }> = {
  stl: { ext: "stl", mime: "model/stl", label: "STL" },
  "3mf": { ext: "3mf", mime: "model/3mf", label: "3MF" },
  obj: { ext: "obj", mime: "model/obj", label: "OBJ" },
  iges: { ext: "igs", mime: "model/iges", label: "IGES" },
  brep: { ext: "brep", mime: "application/octet-stream", label: "BREP" },
  step: { ext: "step", mime: "model/step", label: "STEP" },
};
/** The choices every export has (`dec_import_export_menu`): the units the numbers are in and, for the meshes, how fine they are. */
export type Units = "mm" | "in";
export type Quality = "fine" | "medium" | "coarse";
const QUALITY: Record<Quality, { tolerance: number; angular: number }> = { fine: EXPORT_QUALITY, medium: { tolerance: 0.05, angular: 0.25 }, coarse: { tolerance: 0.2, angular: 0.5 } };
export interface ExportChoices { units?: Units; quality?: Quality; /** an IGES file: the faces as trimmed surfaces (the usual: nearly every program reads them), or the solids as B-rep solids (the better programs only) */ iges?: "surfaces" | "solids"; /** a STEP file's schema (`dec_export_more`) */ schema?: StepSchema }
export type FileOutcome = { ok: true; name: string; bytes: Uint8Array; mime: string; message: string; /** what is said of meshes reduced on import, also part of `message` */ meshNote?: string } | { ok: false; error: string };

const clearanceNote = (missed: number): string => (missed ? "; some clearances could not be applied: check the file" : "; with the clearances");
const boxOfPoints = (v: Float32Array): { min: [number, number, number]; max: [number, number, number] } => {
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < v.length; i++) { const k = i % 3; if (v[i]! < min[k]!) min[k] = v[i]!; if (v[i]! > max[k]!) max[k] = v[i]!; }
  return { min, max };
};
/** the scene with the faces of one body only (with one body, its faces name none) */
const onlyBody = (scene: Scene, id: string): Scene => ({ ...scene, parts: Object.fromEntries(Object.entries(scene.parts).filter(([, p]) => { if (p.kind !== "plane" || !p.of) return true; const b = scene.parts[p.of]; return !b || b.kind !== "body" || b.id === id; })) });

const kb = (n: number) => withMark(n < 1e6 ? `${(n / 1e3).toFixed(1)} KB` : `${(n / 1e6).toFixed(1)} MB`);

const names = (of: readonly Original[]) => [...new Set(of.map((o) => o.name))].join(", ");
/** STEP, IGES and BREP are solids, and the solid of a reduced mesh is made of its simplified copy (`in_3488`). */
const exactNote = (s: Session): string => { const all = originalsOf(s.history.scene); return all.length ? `; ${names(all)} was reduced on import: this solid comes from the simplified mesh, not the original` : ""; };
/** What a mesh file says of the meshes reduced on import: whose originals it has, and whose it has not because a step changed the body (`lost`: no body of the model is its copy any more). */
const meshNoteOf = (used: ReadonlySet<Original>, lost: readonly Original[]): string =>
  `${used.size ? `; with the original triangles of ${names([...used])}, not the simplified ones` : ""}${lost.length ? `; ${names(lost)} was changed after import: what the file has of it comes from the simplified mesh, not the original` : ""}`;

/** The mesh of one body for a file: the kernel's, with the clearances, or the original of a reduced import where the body is still its copy. */
async function bodyMesh(s: Session, kernel: Kernel, id: string | undefined, q: { tolerance: number; angular: number }, originals: readonly Original[], taken?: ReadonlySet<Original>): Promise<{ ok: false; error: string } | { ok: true; vertices: Float32Array; triangles: Uint32Array; bbox: { min: [number, number, number] | readonly number[]; max: [number, number, number] | readonly number[] }; missed: number; fitted: boolean; used: Original | null }> {
  const whole = await kernel.exportMesh(graphOf(s.history.scene), id ? { ...q, bodies: [id] } : q);
  if (!whole.ok) return { ok: false, error: whole.error };
  // (only this body's faces: those of the others would be counted as not found)
  const fitted = fileWithClearances(id ? onlyBody(s.history.scene, id) : s.history.scene, whole);
  const vertices = fitted ? fitted.vertices : whole.vertices;
  const found = originals.length && whole.triangles.length ? originalFor(originals, { vertices, triangles: whole.triangles }, taken) : null;
  if (found) return { ok: true, vertices: found.mesh.vertices, triangles: found.mesh.triangles, bbox: boxOfPoints(found.mesh.vertices), missed: 0, fitted: false, used: found.of };
  return { ok: true, vertices, triangles: whole.triangles, bbox: fitted ? boxOfPoints(fitted.vertices) : whole.bbox, missed: fitted?.missed ?? 0, fitted: !!fitted, used: null };
}
/** The originals that no body of the model is the copy of any more. (The bodies not written are looked at too: leaving a body out is not changing it.) */
async function lostOriginals(s: Session, kernel: Kernel, q: { tolerance: number; angular: number }, originals: readonly Original[], used: ReadonlySet<Original>, written: readonly string[]): Promise<Original[]> {
  let lost = originals.filter((o) => !used.has(o));
  for (const id of bodyIds(s)) {
    if (!lost.length) break;
    if (written.includes(id)) continue;
    const m = await bodyMesh(s, kernel, id, q, lost);
    if (m.ok && m.used) lost = lost.filter((o) => o !== m.used);
  }
  return lost;
}
/** Said of a mesh file that has the wall with no thickness a step was said to leave (a hole touching a line). */
const wallNote = (s: Session, meshes: readonly { vertices: ArrayLike<number>; triangles: ArrayLike<number> }[]): string =>
  Object.values(s.outcome.notes ?? {}).some((n) => n.includes(ZERO_WALL)) && meshes.some((m) => pinchedEdges(m.vertices, m.triangles)) ? "; a wall has no thickness where a hole touches a line: the file is not watertight" : "";
const bodyIds = (s: Session): string[] => Object.values(s.history.scene.parts).flatMap((p) => (p.kind === "body" && p.id ? [p.id] : []));

/** The file name for a format: `name` (or `model`, or `model-<bodies>`) with the format's own ending. */
export const fileName = (format: ExportFormat, only?: string[], base = "model"): string => `${only ? `${base}-${only.join("-")}` : base}.${FORMATS[format].ext}`;

/** Make the file of the final body (or only the bodies named) in `format`; the message says what was made, and which steps are not in it (`dec_skip_broken_step`). */
export async function exportFile(s: Session, kernel: Kernel, format: ExportFormat, only?: string[], name = fileName(format, only), choices: ExportChoices = {}): Promise<FileOutcome> {
  const made = await fileOf(s, kernel, format, only, name, choices);
  const without = leftOutOfFile(s.history.scene, s.outcome);
  return made.ok ? { ...made, message: withLeftOut(made.message, without) } : made;
}
async function fileOf(s: Session, kernel: Kernel, format: ExportFormat, only?: string[], name = fileName(format, only), choices: ExportChoices = {}): Promise<FileOutcome> {
  const units = choices.units ?? "mm";
  const k = units === "in" ? 1 / 25.4 : 1;
  if (!canExport(s)) return { ok: false, error: EXPORT_NOTHING };
  const label = FORMATS[format].label;
  if (format === "step" || format === "brep" || format === "iges") {
    const exact = format === "brep" ? "brep" : format === "iges" ? (choices.iges === "solids" ? "iges-solids" : "iges") : choices.schema;
    const names: Record<string, string> = {}; // (a product of the file is called what the Bodies list calls the body, not its internal id, `in_2689`, `f360-export-names`, `onshape-step-product-names-internal-ids`)
    for (const p of Object.values(s.history.scene.parts)) if (p.kind === "body" && p.id) names[p.id] = bodyLabel(s.history.scene, p.ref);
    const r = await kernel.exportStep(graphOf(s.history.scene), only, format === "brep" ? undefined : units === "in" ? "in" : undefined, exact, names);
    if (!r.ok) return { ok: false, error: r.error };
    const kk = format === "brep" ? 1 : k; // (a BREP has no unit: millimetres)
    const dims = [0, 1, 2].map((i) => withMark(String(+((r.bbox.max[i]! - r.bbox.min[i]!) * kk).toFixed(units === "in" && format !== "brep" ? 3 : 2)))).join(" × ");
    return { ok: true, name, bytes: r.bytes, mime: FORMATS[format].mime, message: `exported ${name}: the exact body (not a mesh), ${dims} ${format === "brep" ? "mm (a BREP has no unit)" : units}, ${format === "brep" ? "OpenCASCADE BREP" : format === "iges" ? (choices.iges === "solids" ? "IGES, B-rep solids" : "IGES, trimmed surfaces") : (choices.schema ?? "ap214").toUpperCase()}, ${kb(r.bytes.length)}${hasClearances(s.history.scene) ? "; the clearances are not in this file" : ""}${exactNote(s)}`, meshNote: exactNote(s) };
  }
  const q = QUALITY[choices.quality ?? "fine"];
  const ids = only ?? bodyIds(s);
  if (format === "3mf" && ids.length > 1) return exportObjects3mf(s, kernel, ids, q, name, units, k);
  const originals = originalsOf(s.history.scene);
  // (with originals to put in, each body is meshed on its own: it is the body that is or is not still the copy)
  const parts: Extract<Awaited<ReturnType<typeof bodyMesh>>, { ok: true }>[] = [];
  if (originals.length && ids.length) {
    for (const id of ids) { const r = await bodyMesh(s, kernel, id, q, originals, new Set(parts.flatMap((p) => (p.used ? [p.used] : [])))); if (!r.ok) return r; parts.push(r); }
  } else {
    const whole = await kernel.exportMesh(graphOf(s.history.scene), only ? { ...q, bodies: only } : q);
    if (!whole.ok) return { ok: false, error: whole.error };
    const fitted = fileWithClearances(s.history.scene, whole);
    parts.push({ ok: true, vertices: fitted ? fitted.vertices : whole.vertices, triangles: whole.triangles, bbox: fitted ? boxOfPoints(fitted.vertices) : whole.bbox, missed: fitted?.missed ?? 0, fitted: !!fitted, used: null });
  }
  const m = parts.length === 1 ? parts[0]! : joined(parts);
  const fitted = parts.some((p) => p.fitted), missed = parts.reduce((a, p) => a + p.missed, 0);
  const triangles = m.triangles.length / 3;
  if (!triangles) return { ok: false, error: EXPORT_NOTHING };
  const used = new Set(parts.flatMap((p) => (p.used ? [p.used] : [])));
  const meshNote = (originals.length ? meshNoteOf(used, await lostOriginals(s, kernel, q, originals, used, ids)) : "") + wallNote(s, parts);
  const title = name.replace(/\.[^.]*$/, "");
  const open = parts.reduce((a, p) => a + openEdges(p.vertices, p.triangles), 0);
  const vertices = k === 1 ? m.vertices : m.vertices.map((x) => x * k); // (in inches the numbers are the millimetres over 25.4)
  const bytes = format === "stl" ? stlBytes(vertices, m.triangles, title, units) : format === "obj" ? objBytes(vertices, m.triangles, title, units) : threeMfBytes(vertices, m.triangles, title, units);
  const dims = [0, 1, 2].map((i) => withMark(String(+((m.bbox.max[i]! - m.bbox.min[i]!) * k).toFixed(units === "in" ? 3 : 2)))).join(" × ");
  return { ok: true, name, bytes, mime: FORMATS[format].mime, meshNote, message: `exported ${name} (${label}): ${triangles.toLocaleString("en-US")} triangles, ${dims} ${units}, ${kb(bytes.length)}${fitted ? clearanceNote(missed) : ""}${meshNote}${open ? (open === 1 ? "; the mesh has 1 open edge: check it in the slicer" : `; the mesh has ${open} open edges: check it in the slicer`) : ""}` }; // words:ok an export message as it was, its two plural forms now written whole for translation
}

/** The meshes of several bodies as one. */
function joined(parts: readonly { vertices: Float32Array; triangles: Uint32Array; bbox: { min: readonly number[]; max: readonly number[] } }[]) {
  const vertices = new Float32Array(parts.reduce((a, p) => a + p.vertices.length, 0)), triangles = new Uint32Array(parts.reduce((a, p) => a + p.triangles.length, 0));
  let v = 0, t = 0;
  for (const p of parts) { vertices.set(p.vertices, v); triangles.set(p.triangles.map((i) => i + v / 3), t); v += p.vertices.length; t += p.triangles.length; }
  return { vertices, triangles, bbox: boxOfPoints(vertices) };
}

/** A 3MF of several bodies: an object for each, named for the body (`dec_export_more_3mf`), so a slicer lists them apart; the mesh of each is made on its own and they stand where they are in the model. */
async function exportObjects3mf(s: Session, kernel: Kernel, ids: string[], q: { tolerance: number; angular: number }, name: string, units: Units, k: number): Promise<FileOutcome> {
  const objects: { name: string; vertices: ArrayLike<number>; triangles: ArrayLike<number> }[] = [];
  const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  let triangles = 0, open = 0;
  let missed = 0, fittedAny = false;
  const originals = originalsOf(s.history.scene), used = new Set<Original>();
  for (const id of ids) {
    const m = await bodyMesh(s, kernel, id, q, originals, used);
    if (!m.ok) return { ok: false, error: `${bodyName(s, id)}: ${m.error}` };
    if (m.fitted) { fittedAny = true; missed += m.missed; }
    if (m.used) used.add(m.used);
    if (!m.triangles.length) continue; // (a body with nothing to show: left out)
    objects.push({ name: bodyName(s, id), vertices: k === 1 ? m.vertices : m.vertices.map((x) => x * k), triangles: m.triangles });
    triangles += m.triangles.length / 3;
    open += openEdges(m.vertices, m.triangles);
    for (let i = 0; i < 3; i++) { box.min[i] = Math.min(box.min[i]!, m.bbox.min[i]!); box.max[i] = Math.max(box.max[i]!, m.bbox.max[i]!); }
  }
  if (!objects.length) return { ok: false, error: EXPORT_NOTHING };
  const bytes = threeMfObjects(objects, name.replace(/\.[^.]*$/, ""), units);
  const meshNote = (originals.length ? meshNoteOf(used, await lostOriginals(s, kernel, q, originals, used, ids)) : "") + wallNote(s, objects);
  const dims = [0, 1, 2].map((i) => withMark(String(+((box.max[i]! - box.min[i]!) * k).toFixed(units === "in" ? 3 : 2)))).join(" × ");
  return { ok: true, name, bytes, mime: FORMATS["3mf"].mime, meshNote, message: `exported ${name} (3MF): ${objects.length} objects (${objects.map((o) => o.name).join(", ")}), ${triangles.toLocaleString("en-US")} triangles, ${dims} ${units}, ${kb(bytes.length)}${fittedAny ? clearanceNote(missed) : ""}${meshNote}${open ? (open === 1 ? "; 1 open edge in the meshes: check them in the slicer" : `; ${open} open edges in the meshes: check them in the slicer`) : ""}` }; // words:ok an export message as it was, its two plural forms now written whole for translation
}
