// The Import and Export dialogs (`dec_import_export_menu`, `in_528`): what each asks, from what is selected and what there is, and what is done with the answers. A dialog is a description (fields with their choices); the page draws it and
// hands back the values. Pure: a session in, descriptions and files out.
import type { Kernel, StepSchema } from "./engine.ts";
import { zipStored } from "./enginefiles.ts";
import type { Session } from "./session.ts";
import { scene as sceneOf } from "./session.ts";
import { canExport, selectedBodies } from "./exportstl.ts";
import { exportFile, FORMATS, bodyName } from "./exportfile.ts";
import { leftOutOfFile, withLeftOut } from "./stepwords.ts";
import type { ExportFormat, FileOutcome, Quality, Units } from "./exportfile.ts";
import { exportFlat, canExportFlat, sketchPieces } from "./exportsketch.ts";
import { importAny, IMPORT_DEFAULTS, IMPORT_KINDS } from "./importfile.ts";
import type { ImportOptions, ImportOutcome } from "./importfile.ts";
import { units as numberSystem } from "../shared/units.ts";
import { detectUnits, UNIT_NAMES, UNIT_IN_MM } from "./importunits.ts";
import type { Unit } from "./importunits.ts";

export type FieldValue = string | number | boolean;
export interface Field {
  /** a length (or a length a minute) whose answer is in millimetres: shown and typed in the units setting (`ui/fields.ts`) */
  length?: true;
  id: string;
  label: string;
  type: "choice" | "text" | "number" | "check" | "picture";
  /** a choice can carry a drawing (`image`: inline SVG made by the program), shown as a card when the field's `layout` is "cards" */
  choices?: { value: string; label: string; /** why it cannot be chosen now */ disabled?: string; image?: string }[];
  /** how a choice is laid out: a list of radio buttons (the default), cards with a drawing each, or small chips in a row */
  layout?: "cards" | "chips";
  /** for a picture: the SVG to show (made by the program, never typed by a person) */
  value: FieldValue;
  /** a line under it: what it means or what will happen */
  note?: string;
  /** shown, not edited */
  readonly?: boolean;
  /** a text of several lines (a message): a box that grows */
  multiline?: boolean;
  /** what is wrong with the answer, shown in red under the field (`in_2851`) */
  error?: string;
}
export interface Dialog { title: string; ok: string; fields: Field[]; /** a press outside the window does not close it: only its buttons, the cross and Esc do */ stays?: true }

// ---------- export ----------
/** `project`: the model and its history as one file to open again, with what the page knew when it was saved (`in_1083`: a file to send when something is to be looked into). */
export type ExportKind = ExportFormat | "svg" | "dxf" | "project" | "backup";
export interface ExportOptions { format: ExportKind; what: "all" | "selected"; units: Units; quality: Quality; perBody: boolean; /** a DXF with the pieces that meet joined into one path each */ joined: boolean; /** a STEP file's schema */ schema: StepSchema; /** an IGES file's faces as surfaces or solids */ iges: "surfaces" | "solids"; name: string }
export const EXPORT_DEFAULTS: ExportOptions = { format: "project", what: "all", units: "mm", quality: "fine", perBody: false, joined: true, schema: "ap214", iges: "surfaces", name: "" };
const FLAT_KINDS = new Set<ExportKind>(["svg", "dxf"]);
const NOTHING_3D = "nothing to export yet: make a body";
const NOTHING_FLAT = "nothing to export yet: draw something, or select a sketch or a flat face of a body";
/** Why SVG and DXF cannot be chosen now: the reason the drawing itself gives ("the drawing is on 5 planes: select the sketch to export"), and with a body but no drawing not "nothing to export yet", which read as an empty model (`in_2689`, `sw-export-panel-clipped-and-default-name`). */
const whyNotFlat = (s: Session, can3d: boolean): string => {
  const r = sketchPieces(sceneOf(s), s.click.selection);
  if (r.ok) return "";
  return r.error !== NOTHING_FLAT ? r.error : can3d ? "there is no drawing to export: draw something, or select a sketch or a flat face of a body" : NOTHING_FLAT;
};
/** The file name the dialog proposes and the file gets when none is typed (`in_2689`, `f360-export-names`): the one selected body's name when only it is exported, else the project's name (`project`: empty when it has none of its own), else "model" (a drawing: "sketch"). */
export function suggestedName(s: Session, o: ExportOptions, project = ""): string {
  const clean = (n: string): string => n.trim().replace(/[\\/:*?"<>|]+/g, "-");
  const flat = FLAT_KINDS.has(o.format);
  const sel = !flat && o.format !== "project" && o.what === "selected" ? selectedBodies(s) : null;
  if (sel && sel.length === 1) return clean(bodyName(s, sel[0]!)) || "model";
  return clean(project) || (flat ? "sketch" : "model");
}

/** The names of the bodies of the model. */
const bodyIds = (s: Session): string[] => Object.values(sceneOf(s).parts).flatMap((p) => (p.kind === "body" && p.id ? [p.id] : []));

/** Every project kept in this browser as one file (`dec_backup`, `in_2748`: it is a file going out, so it is a format of Save, not a row of Open). */
export const BACKUP_CHOICE = (can = true): { value: string; label: string; disabled?: string } => ({ value: "backup", label: "All projects (zip): every project kept in this browser, as one file", ...(can ? {} : { disabled: "no project kept yet" }) });
export const BACKUP_NOTE: Field = { id: "about", label: "What", type: "text", readonly: true, value: "Every project kept here", note: "one .zip with a file per project, named by date and time" };
/** The options made to fit what there is: a format that has nothing to export is not kept, `selected` only with a selection, the file name has no path in it. */
export function fitExport(s: Session, given: Partial<ExportOptions>): ExportOptions {
  const o: ExportOptions = { ...EXPORT_DEFAULTS, ...given }; // (what is not given, or was never kept, is the usual)
  const ok = (k: ExportKind): boolean => (k === "project" || k === "backup" ? true : FLAT_KINDS.has(k) ? canExportFlat(s) : canExport(s));
  const format = ok(o.format) ? o.format : (["stl", "3mf", "obj", "step", "iges", "brep", "svg", "dxf", "project"] as const).find(ok) ?? o.format;
  const what = o.what === "selected" && selectedBodies(s) ? "selected" : "all";
  const count = what === "selected" ? selectedBodies(s)!.length : bodyIds(s).length;
  return { ...o, format, what, perBody: o.perBody && count > 1 && !FLAT_KINDS.has(format) && format !== "project" && format !== "backup", name: o.name.trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\.(stl|3mf|obj|step|stp|iges|igs|brep|svg|dxf|json|cad)$/i, "") }; // (only a file ending of ours is taken off: plate-1.5mm and bracket rev.B stay as typed, `files-06`)
}

export function exportDialog(s: Session, o0: Partial<ExportOptions>, project = "", can: { /** a project is kept here to back up */ backup?: boolean } = {}): Dialog {
  const o = fitExport(s, o0);
  const flat = FLAT_KINDS.has(o.format);
  const [can3d, canFlat] = [canExport(s), canExportFlat(s)];
  const sel = selectedBodies(s);
  const noFlat = canFlat ? "" : whyNotFlat(s, can3d) || NOTHING_FLAT;
  const fields: Field[] = [
    { id: "format", label: "Format", type: "choice", value: o.format, choices: [
      { value: "project", label: "Project (.cad.json): the whole model, to open again" },
      { value: "stl", label: "STL: for slicers and printers", ...(can3d ? {} : { disabled: NOTHING_3D }) },
      { value: "3mf", label: "3MF: for slicers (units, one file)", ...(can3d ? {} : { disabled: NOTHING_3D }) },
      { value: "obj", label: "OBJ: a mesh, for Blender and other mesh programs", ...(can3d ? {} : { disabled: NOTHING_3D }) },
      { value: "step", label: "STEP: for other CAD programs and shops (exact)", ...(can3d ? {} : { disabled: NOTHING_3D }) },
      { value: "iges", label: "IGES: for older CAD, CAM and CNC systems", ...(can3d ? {} : { disabled: NOTHING_3D }) },
      { value: "brep", label: "BREP: exact, for FreeCAD and other OpenCASCADE programs", ...(can3d ? {} : { disabled: NOTHING_3D }) },
      { value: "svg", label: "SVG: a flat drawing, for laser and vinyl", ...(canFlat ? {} : { disabled: noFlat }) },
      { value: "dxf", label: "DXF: a flat drawing, for CAD and CNC", ...(canFlat ? {} : { disabled: noFlat }) },
      BACKUP_CHOICE(can.backup),
    ] },
  ];
  if (o.format === "backup") return { title: "Save", ok: "Save", stays: true, fields: [...fields, BACKUP_NOTE] };
  if (o.format === "project") {
    fields.push({ id: "name", label: "File name", type: "text", value: o.name || suggestedName(s, o, project), note: ".cad.json is added: history and page state, so a problem can be traced from this file" });
    return { title: "Save", ok: "Save", stays: true, fields };
  }
  const behind = stepsBehind(s);
  if (behind) fields.push({ id: "behind", label: "Rolled back", type: "text", readonly: true, value: behind === 1 ? "1 later step is not in this file" : `${behind} later steps are not in this file`, note: "history is rewound: the file has the model as shown. Go to the last step for all" });
  if (!flat) {
    const total = bodyIds(s).length;
    fields.push({ id: "what", label: "What", type: "choice", value: o.what, choices: [
      { value: "all", label: total === 1 ? "Everything (1 body)" : `Everything (${total} bodies)` },
      { value: "selected", label: sel ? (sel.length === 1 ? "Only the selected body (1)" : `Only the selected bodies (${sel.length})`) : "Only the selected bodies", ...(sel ? {} : { disabled: total < 2 ? "there is only one body" : "select a body first" }) },
    ] });
  } else {
    const r = sketchPieces(sceneOf(s), s.click.selection);
    fields.push({ id: "about", label: "What", type: "text", readonly: true, value: r.ok ? `${r.what}: ${r.pieces.length === 1 ? "1 piece" : `${r.pieces.length} pieces`}` : "", note: "the selected sketch or flat face; else the whole drawing (one plane only)" });
  }
  if (o.format !== "brep") fields.push({ id: "units", label: "Units", type: "choice", value: o.units, choices: [{ value: "mm", label: "Millimetres" }, { value: "in", label: "Inches" }] }); // (a BREP has no unit)
  if (o.format === "iges") fields.push({ id: "iges", label: "IGES body as", type: "choice", value: o.iges, choices: [{ value: "surfaces", label: "Trimmed surfaces: nearly every program reads them" }, { value: "solids", label: "B-rep solids: only the better programs read them" }] });
  if (o.format === "step") fields.push({ id: "schema", label: "STEP version", type: "choice", value: o.schema, choices: [{ value: "ap214", label: "AP214: the one nearly every program reads" }, { value: "ap203", label: "AP203: the oldest, for old CAM and CAD" }, { value: "ap242", label: "AP242: the current one" }] });
  if (o.format === "dxf") fields.push({ id: "joined", label: "Outlines", type: "check", value: o.joined, note: "joined into one path each (a cutter follows it without lifting); off: separate lines and arcs" });
  if (o.format === "stl" || o.format === "3mf" || o.format === "obj") fields.push({ id: "quality", label: "Mesh quality", type: "choice", value: o.quality, choices: [{ value: "fine", label: "Fine (0.01 mm from the true surface)" }, { value: "medium", label: "Medium (0.05 mm)" }, { value: "coarse", label: "Coarse (0.2 mm: small files)" }] });
  if (!flat) {
    const count = o.what === "selected" ? sel?.length ?? 0 : bodyIds(s).length;
    if (count > 1) fields.push({ id: "perBody", label: "Files", type: "check", value: o.perBody, note: `a file for each of the ${count} bodies, together in one zip` }); // (with one body there is nothing to choose)
  }
  fields.push({ id: "name", label: "File name", type: "text", value: o.name || suggestedName(s, o, project), note: `.${flat ? o.format : FORMATS[o.format as ExportFormat].ext} is added` });
  return { title: "Save", ok: "Save", stays: true, fields };
}

/** The file (or the zip of files) the options ask for. */
export async function exportWith(s: Session, kernel: Kernel, o0: Partial<ExportOptions>, project = ""): Promise<FileOutcome> {
  const r = await exportMade(s, kernel, o0, project);
  const behind = stepsBehind(s);
  // a model that is rolled back is exported as it is shown: said, so that a part that is not the whole one is not sent on unknowingly (`gaps-11`) // words:ok an export message as it was, its two plural forms now written whole for translation
  return r.ok && behind && fitExport(s, o0).format !== "project" ? { ...r, message: `${r.message}. ${behind === 1 ? "Careful: the history is rolled back, 1 later step is not in this file" : `Careful: the history is rolled back, ${behind} later steps are not in this file`}` } : r;
}
/** How many steps lie after the cursor of the history (undone or gone back from): what a file of the model as it is shown leaves out. */
const stepsBehind = (s: Session): number => Math.max(0, s.history.commands.length - s.history.cursor);
async function exportMade(s: Session, kernel: Kernel, o0: Partial<ExportOptions>, project = ""): Promise<FileOutcome> {
  const o = fitExport(s, o0);
  const base = o.name || suggestedName(s, o, project); // (the name the dialog showed when none was typed)
  if (o.format === "project") return { ok: false, error: "a project is written by the page, which knows its own state" } as FileOutcome;
  if (o.format === "svg" || o.format === "dxf") return exportFlat(s, o.format, `${base}.${o.format}`, o.units, o.joined);
  const format = o.format as ExportFormat;
  const only = o.what === "selected" ? selectedBodies(s) : undefined;
  const choices = { units: o.units, quality: o.quality, schema: o.schema, iges: o.iges };
  if (!o.perBody) return exportFile(s, kernel, format, only, `${base}.${FORMATS[format].ext}`, choices);
  const ids = only ?? bodyIds(s);
  const files: { name: string; data: Uint8Array }[] = [];
  const used = new Set<string>(), notes = new Set<string>();
  for (const id of ids) {
    let label = bodyName(s, id).replace(/[\\/:*?"<>|\s]+/g, "-"), n = 1; // (named as the Bodies list names it, `files-08`; two of one name are told apart by a number)
    while (used.has(label)) label = `${bodyName(s, id).replace(/[\\/:*?"<>|\s]+/g, "-")}-${++n}`;
    used.add(label);
    const r = await exportFile(s, kernel, format, [id], `${base}-${label}.${FORMATS[format].ext}`, choices);
    if (!r.ok) return r;
    files.push({ name: r.name, data: r.bytes });
    for (const n of (r.meshNote ?? "").split("; ")) if (n) notes.add(n);
  }
  const bytes = zipStored(files);
  const without = leftOutOfFile(s.history.scene, s.outcome);
  const message = `exported ${files.length} files (${FORMATS[format].label}, ${o.units}) in ${base}.zip: ${files.map((f) => f.name).join(", ")}${[...notes].map((n) => `; ${n}`).join("")}`;
  return { ok: true, name: `${base}.zip`, bytes, mime: "application/zip", message: withLeftOut(message, without) };
}

// ---------- import ----------
export const KIND_OF = (name: string): "step" | "iges" | "stl" | "3mf" | "obj" | "brep" | "fcstd" | "svg" | "dxf" | null => {
  const e = /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase();
  return e === "step" || e === "stp" ? "step" : e === "igs" || e === "iges" ? "iges" : e === "brp" ? "brep" : e === "stl" || e === "3mf" || e === "obj" || e === "brep" || e === "fcstd" || e === "svg" || e === "dxf" ? e : null;
};

/** Fit a number the person typed: more than nothing. */
const fitImport = (given: Partial<ImportOptions>): ImportOptions => ({ ...IMPORT_DEFAULTS, ...given, repair: given.repair ?? true, reduce: given.reduce ?? true, scale: Number.isFinite(given.scale) && given.scale! > 1e-6 && given.scale! < 1e4 ? given.scale! : 1 });

/** What the import dialog knows besides the file (`in_2664`): the units the file says (null: none), whether there is a model already and the kinds of file it was made from. */
export interface ImportContext { detected: Unit | null; hasModel: boolean; kinds: readonly string[] }
/** The kinds of imported file a model holds, from its import steps (a name's ending; an IGES is told by the step's format). */
export function importedKinds(scene: ReturnType<typeof sceneOf>): string[] {
  const out = new Set<string>();
  for (const st of scene.steps) if (st.type === "import" || st.type === "importMesh") { const k = String(st.params.format ?? "") === "iges" ? "iges" : KIND_OF(String(st.params.name ?? "")); if (k) out.add(k); }
  return [...out];
}
/** Whether the session holds anything an import could be added to or could replace. */
export const hasModel = (s: Session): boolean => { const sc = sceneOf(s); return sc.steps.length > 0 || Object.values(sc.parts).some((p) => p.origin === "drawn" || p.kind === "body"); };
const FAMILY: Record<string, string> = { step: "solid", iges: "solid", brep: "solid", fcstd: "solid", stl: "mesh", "3mf": "mesh", obj: "mesh", svg: "drawing", dxf: "drawing" };
/** A word of caution when this file is of another kind than what is in the model already (`in_2664`): a mesh and an exact solid do not mix well, and each format has its own units. */
function mixWarning(kind: string | null, kinds: readonly string[]): string | null {
  if (!kind || !kinds.length || kinds.every((k) => k === kind)) return null;
  const others = kinds.filter((k) => k !== kind).map((k) => k.toUpperCase());
  const fam = FAMILY[kind], mixed = kinds.some((k) => FAMILY[k] !== fam);
  return `The model already holds ${others.join(", ")}: this is ${kind.toUpperCase()}.${mixed ? " A mesh (STL, 3MF, OBJ) is only a skin of triangles: it cannot be filleted or edited like a solid (STEP, IGES, BREP), and cutting one with the other is slow and may fail." : ""} Check that the units agree, or import it into a new project instead (Replace).`;
}

export function importDialog(name: string, o0: Partial<ImportOptions> & { existing?: "add" | "replace" }, ctx: ImportContext = { detected: null, hasModel: false, kinds: [] }): Dialog {
  const o = fitImport(o0);
  const kind = KIND_OF(name);
  const fields: Field[] = [{ id: "file", label: "File", type: "text", readonly: true, value: name }];
  if (ctx.hasModel) {
    fields.push({ id: "existing", label: "What is there", type: "choice", value: o0.existing ?? "add", choices: [{ value: "add", label: "Add to the parts that are there" }, { value: "replace", label: "Replace them (the project now open is kept in Projects, a new one begins)" }] });
    const warn = mixWarning(kind, ctx.kinds);
    if (warn) fields.push({ id: "mix", label: "Careful", type: "text", readonly: true, value: warn });
  }
  const said = ctx.detected ? `As the file says: ${UNIT_NAMES[ctx.detected]}` : "";
  const units = (fileSays: string): Field => ({ id: "units", label: "Units", type: "choice", value: o.units, choices: [{ value: "file", label: ctx.detected ? said : fileSays }, { value: "mm", label: "Millimetres" }, { value: "cm", label: "Centimetres" }, { value: "in", label: "Inches" }, { value: "m", label: "Metres" }] });
  if (kind === "stl" || kind === "obj" || kind === "brep" || kind === "fcstd") fields.push({ id: "units", label: "Units", type: "choice", value: o.units === "file" ? numberSystem.system : o.units, choices: [{ value: "mm", label: kind === "fcstd" ? "Millimetres (FreeCAD keeps millimetres)" : "Millimetres (an STL, OBJ or BREP has no units of its own)" }, { value: "cm", label: "Centimetres" }, { value: "in", label: "Inches" }, { value: "m", label: "Metres" }] });
  else if (kind === "3mf") fields.push(units("As the file says"));
  else if (kind === "svg") fields.push(units("As the file says (its size, or 96 to the inch)"));
  else if (kind === "dxf") fields.push(units("As the file says (its INSUNITS, else millimetres)"));
  else if (kind === "step" || kind === "iges") fields.push(units("As the file says (not found in it: millimetres)")); // (a solid file carries its units: another choice scales it, `importWith`)
  fields.push({ id: "scale", label: "Scale by", type: "number", value: o.scale, note: "1 keeps the size; 2 makes it twice as big" });
  if (kind === "svg" || kind === "dxf") {
    fields.push({ id: "place", label: "Where", type: "choice", value: o.place === "floor" || o.place === "click" ? "center" : o.place, choices: [{ value: "file", label: "As in the file" }, { value: "center", label: "Its middle at the origin" }] });
    fields.push({ id: "plane", label: "On", type: "choice", value: o.plane, choices: [{ value: "selected", label: "The selected plane or face (else XY)" }, { value: "XY", label: "The XY plane (floor)" }, { value: "XZ", label: "The XZ plane (front)" }, { value: "YZ", label: "The YZ plane (side)" }] });
  } else {
    // (a body can be put where the next click is, `dec_feature_assembly_aids`, `in_2704`: it came in where the file says, on top of what was there)
    fields.push({ id: "place", label: "Where", type: "choice", value: o.place, choices: [{ value: "file", label: "As in the file" }, { value: "center", label: "Its middle at the origin" }, { value: "floor", label: "Standing on the XY plane, centred" }, { value: "click", label: "Where I click next (standing on that point)" }] });
  }
  if (kind === "stl" || kind === "3mf" || kind === "obj") {
    fields.push({ id: "as", label: "Bring in as", type: "choice", value: o.as, choices: [{ value: "auto", label: "Chosen for the file" }, { value: "solid", label: "Solid (faces to push and fillet)" }, { value: "mesh", label: "Mesh (every triangle kept)" }] });
    fields.push({ id: "repair", label: "Repair", type: "check", value: o.repair, note: "fill small holes in the surface (64 edges or fewer)" });
    fields.push({ id: "reduce", label: "Reduce big meshes", type: "check", value: o.reduce, note: "over 12,000 triangles: edited as about 5,400; the original is kept for export; off: refused" });
  }
  return { title: `Import ${kind ? kind.toUpperCase() : ""}`.trim(), ok: "Import", stays: true, fields };
}

/** The units a file says, for the dialog to open on (`in_2664`). */
export const unitsOf = (name: string, bytes: Uint8Array): Unit | null => detectUnits(KIND_OF(name), bytes);

/** Bring the file in with the options. */
export function importWith(s: Session, name: string, bytes: Uint8Array, o: Partial<ImportOptions>): Promise<ImportOutcome> {
  const fit = fitImport(o), kind = KIND_OF(name);
  if ((kind === "step" || kind === "iges") && fit.units !== "file") { // a solid file carries its units and the kernel reads them: another choice is the same shape scaled by what the two units are to each other
    const said = detectUnits(kind, bytes) ?? "mm";
    return importAny(s, name, bytes, { ...fit, units: "file", scale: fit.scale * (UNIT_IN_MM[fit.units] / UNIT_IN_MM[said]) });
  }
  return importAny(s, name, bytes, fit);
}

export { IMPORT_DEFAULTS, IMPORT_KINDS };
