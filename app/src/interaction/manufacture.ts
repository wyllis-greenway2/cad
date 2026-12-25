// Making things with a machine from the app (`in_569`, `in_571`, `dec_manufacturing_contract`, `dec_manufacturing_definitions`): the registry of routes the app holds, the machines (the user's own library and the copies a project keeps),
// the dialogs (made from a route's own schema, so every route gets one the same way), and running a route on the drawing to a file. The G-code dialect is a **generic starting point, not an official one** (`dec_manufacturing_definitions`
// point 10: official ones come from a cited source): plain GRBL-style words. Pure: dialogs are descriptions, answers are values, a run gives bytes and commands.
import { t } from "../shared/i18n.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import { createRegistry, runRoute, builtInRoutes, defaultSettings } from "../manufacturing/index.ts";
import type { Route, MachineDefinition, DialectDefinition, RouteRun, OutputFile, Finding, ParamSpec, PartSnapshot, ManufacturingPlan, SettingsDefinition } from "../manufacturing/index.ts";
import { CONTRACT_VERSION } from "../manufacturing/index.ts";
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import type { Dialog, Field, FieldValue } from "./transfer.ts";
import type { Session } from "./session.ts";
import { flatSnapshot } from "./partsnapshot.ts";
import { drawnOf } from "./exportsketch.ts";
import { scene as sceneOf, selection as selectionOf } from "./session.ts";
import type { Ref } from "../shared/ref.ts";
import type { PersonalLibrary } from "./library.ts";
import { whyBadMachine, slug, nextVersion, NAME_MAX, sameRow, whyBadSettings } from "./library.ts";

/** The registry the app holds: the routes that come with it. */
export const registry = createRegistry();
for (const r of builtInRoutes) registry.register(r);

export const LASER_ROUTE = "laser-outline";
const provenance = { author: "the app (a generic starting point)", date: "2026-11-16", licence: "CC0", origin: "user" as const, trust: "user" as const, source: "plain G-code words as GRBL-style controllers read them; not checked against a manual" };
const userProvenance = { author: "the user", date: "", licence: "personal", origin: "user" as const, trust: "user" as const };

/** Plain GRBL-style words: G21 G90, G0 G1 G2 G3, M4 S for a beam at a power, M5 off. Unchecked: the dialog says to read the first lines against the controller's manual. */
const genericDialect = (powerMax: number): DialectDefinition => ({
  kind: "dialect", id: "generic-grbl-style", version: 1, name: "Generic GRBL-style", provenance, extension: "nc", decimals: 3, comment: { open: "(", close: ")" }, lineNumbers: false,
  start: ["G21", "G90"], end: ["M5", "M2"], words: { rapid: "G0", linear: "G1", arcCw: "G2", arcCcw: "G3" }, dwell: "G4 P{sec}", power: { on: "M4 S{s}", off: "M5", max: powerMax, offOnTravel: true },
});

// ---------- machines ----------
const MACHINE_DEFAULTS = { machineName: "My laser", bedWidth: 400, bedHeight: 400, powerMax: 1000, rapid: 6000 };
export interface MachineFields { machineName: string; bedWidth: number; bedHeight: number; powerMax: number; rapid: number }

/** A laser machine from the fields of the dialog. Its id is its name as an id; its version is the library's (or the project's) latest of that id, or one more when something about it changed. */
export function machineFrom(f: MachineFields, known: readonly MachineDefinition[] = []): MachineDefinition {
  const id = slug(f.machineName);
  const base: MachineDefinition = {
    kind: "machine", id, version: 1, name: f.machineName.trim(), provenance: { ...userProvenance, date: new Date().toISOString().slice(0, 10) }, process: "laser",
    envelope: { min: [0, 0, 0], max: [f.bedWidth, f.bedHeight, 0] }, origin: "front-left", kinematics: "cartesian", limits: { feed: f.rapid },
    capabilities: { axes: 2, rotary: false, arcs: true, toolChange: "none", coolant: false, probe: false }, dialect: "generic-grbl-style", route: { powerMax: f.powerMax },
  };
  const same = (m: MachineDefinition): boolean => m.name === base.name && m.envelope.max[0] === f.bedWidth && m.envelope.max[1] === f.bedHeight && m.limits.feed === f.rapid && m.route.powerMax === f.powerMax;
  const latest = known.filter((m) => m.id === id).sort((a, b) => b.version - a.version)[0];
  if (latest && same(latest)) return latest; // (nothing changed: the same version, and the project's copy of it is the same copy)
  return { ...base, version: nextVersion(id, ...known) };
}
const fieldsOf = (m: MachineDefinition): MachineFields => ({ machineName: m.name, bedWidth: m.envelope.max[0] - m.envelope.min[0], bedHeight: m.envelope.max[1] - m.envelope.min[1], powerMax: Number(m.route.powerMax), rapid: m.limits.feed });

const keyOf = (m: MachineDefinition): string => `machine/${m.id}@${m.version}`;
/** The machines the project keeps a copy of. */
export function projectMachines(scene: Scene): MachineDefinition[] {
  return Object.entries(scene.manufacturing?.definitions ?? {}).filter(([k, v]) => k.startsWith("machine/") && !whyBadMachine(v as MachineDefinition)).map(([, v]) => v as MachineDefinition);
}
/** The plan last made for this part and route (and machine, when given): the newest is last. */
export function planFor(scene: Scene, part: string, route: string, machine?: string): ManufacturingPlan | undefined {
  const plans = (scene.manufacturing?.plans ?? []) as ManufacturingPlan[];
  return [...plans].reverse().find((p) => p.part === part && p.route === route && (!machine || p.machine === machine));
}

export const NEW_MACHINE = "new";
export interface MachineChoice { id: string; label: string; machine: MachineDefinition | null; /** from the project's copy, or the user's library */ from: "project" | "library" | "new" }
/** The machines to choose from: the one the last plan for this part used (the project's copy of that version first), then the user's, then a new one. */
export function machineChoices(scene: Scene, lib: PersonalLibrary, part: string): MachineChoice[] {
  const out: MachineChoice[] = [];
  const last = planFor(scene, part, LASER_ROUTE);
  const mine = projectMachines(scene);
  const copy = last ? mine.find((m) => m.id === last.machine && m.version === (last.machineVersion ?? m.version)) : undefined;
  if (copy) out.push({ id: `project:${keyOf(copy)}`, label: `${copy.name} (this project's copy, version ${copy.version})`, machine: copy, from: "project" });
  for (const m of lib.machines) out.push({ id: `library:${m.id}`, label: `${m.name} (version ${m.version})`, machine: m, from: "library" });
  out.push({ id: NEW_MACHINE, label: "A new machine", machine: null, from: "new" });
  return out;
}
/** The first question: which machine, and whether to take a machine of the library out instead. */
export function machineDialog(choices: readonly MachineChoice[], values: { machine: string; remove: boolean }): Dialog {
  const chosen = choices.find((c) => c.id === values.machine);
  return {
    title: "Which machine",
    stays: true,
    ok: values.remove ? "Take it out" : "Next",
    fields: [
      { id: "machine", label: "Machine", type: "choice", choices: choices.map((c) => ({ value: c.id, label: c.label })), value: values.machine },
      ...(chosen?.from === "library" ? [{ id: "remove", label: "Take this machine out of my library", type: "check" as const, value: values.remove, note: "Remove this machine from my library. Projects that used it keep their copy." }] : []),
    ],
  };
}

// ---------- the layers of a drawing: the laser route's own marks (`in_603`) ----------
// The modeler knows nothing of how a part will be made (`prin_manufacture_agnostic`), so what a line is for (cut through, score, engrave) is not on the line: it is the laser route's mark, kept in the project's manufacturing section by
// the line's ref and used only when the laser route runs.
export const marksKey = (part: string): string => `${part}|${LASER_ROUTE}`;
const ROLES = ["cut", "score", "engrave"] as const;
/** The marks of a drawing: the refs of its lines and what each is for (a line with no mark is cut). */
export const marksFor = (scene: Scene, part: string): Record<string, string> => ({ ...(scene.manufacturing?.marks?.[marksKey(part)] ?? {}) });
/** The marks that still name a line of the drawing (a line that was deleted leaves its mark behind, unused), counted by what they are for: "2 lines score, 1 engrave". Empty when none. */
export function marksSummary(scene: Scene, part: string): string {
  const counts = new Map<string, number>();
  for (const [ref, role] of Object.entries(marksFor(scene, part))) if (scene.parts[ref as Ref] && role !== "cut") counts.set(role, (counts.get(role) ?? 0) + 1);
  return ROLES.filter((r) => counts.has(r)).map((r) => { const n = counts.get(r)!; return r === "score" ? (n === 1 ? t("1 line score") : t("{0} lines score", n)) : n === 1 ? t("1 line engrave") : t("{0} lines engrave", n); }).join(", ");
}
/** The drawn lines selected, and the drawing they are of (its plane): or why there are none to mark. */
export function layersTarget(session: Session): Result<{ part: string; refs: Ref[] }> {
  const sc = sceneOf(session);
  const sel = selectionOf(session).map((r) => sc.parts[r]).filter((p): p is NonNullable<typeof p> => !!p);
  if (!sel.length) return err("select the lines, or a figure, to mark first");
  const refs = [...drawnOf(sc, sel)];
  if (!refs.length) return err("select drawn lines or a figure of the drawing to mark");
  const planes = new Set(refs.map((r) => (sc.parts[r] as { plane: Ref | null }).plane));
  if (planes.size > 1 || planes.has(null)) return err("the lines are on more than one plane: select the lines of one sketch");
  return ok({ part: `sketch/${[...planes][0]}`, refs });
}
export const whyNoLayers = (session: Session): string | null => { const t = layersTarget(session); return t.ok ? null : t.error; };
/** The dialog that says what the selected lines are for in the laser route. */
export function layersDialog(session: Session, values: { role: string }): Dialog {
  const t = layersTarget(session);
  const n = t.ok ? t.value.refs.length : 0;
  return {
    title: n === 1 ? "Laser layers: 1 line" : `Laser layers: ${n} lines`,
    ok: "Set",
    fields: [{ id: "role", label: "The selected lines are", type: "choice", value: values.role, choices: [{ value: "cut", label: "Cut through" }, { value: "score", label: "Scored (a shallow line)" }, { value: "engrave", label: "Engraved" }], note: undefined },
      { id: "why", label: "Where it is kept", type: "text", readonly: true, value: "In this project, for the laser route only: the drawing itself does not change." }],
  };
}
/** The command that marks the selected lines: cut takes a mark off. One step to undo. */
export function layersCommand(session: Session, role: string): Result<Command> {
  if (!ROLES.includes(role as (typeof ROLES)[number])) return err("a line is cut, scored or engraved");
  const t = layersTarget(session);
  if (!t.ok) return err(t.error);
  const marks = marksFor(sceneOf(session), t.value.part);
  for (const r of t.value.refs) { if (role === "cut") delete marks[r]; else marks[r] = role; }
  return ok({ type: "setMarks", key: marksKey(t.value.part), marks });
}

// ---------- the settings table (`in_573`) ----------
/** The numbers of the laser route a table row holds: the cut, the score, the engraving and the kerf. */
export const TABLE_KEYS = ["kerf", "cutPower", "cutSpeed", "cutPasses", "scorePower", "scoreSpeed", "engravePower", "engraveSpeed"] as const;
export const NO_ROW = "none";
/** The rows of the person's table that apply to a machine: those for any machine and those for this one, by material and thickness. */
export function tableRows(rows: readonly SettingsDefinition[], machineId: string): SettingsDefinition[] {
  return rows.filter((d) => d.route === LASER_ROUTE && (!d.machine || d.machine === machineId)).sort((a, b) => a.material.localeCompare(b.material) || a.thickness - b.thickness);
}
const r2 = (n: unknown): string => (typeof n === "number" ? String(Math.round(n * 100) / 100) : String(n));
/** One row as a line to choose it by: "Birch plywood 3 mm: cut 80 % at 400 mm/min, 2 passes (this machine)". */
export function rowLabel(d: SettingsDefinition): string {
  const v = d.values;
  const cut = t("cut {0} % at {1} mm/min", r2(v.cutPower), r2(v.cutSpeed));
  const parts = [Number(v.cutPasses) > 1 ? cut + t(", {0} passes", r2(v.cutPasses)) : cut];
  if (v.scorePower !== undefined) parts.push(t("score {0} % at {1}", r2(v.scorePower), r2(v.scoreSpeed)));
  return `${d.material}${d.thickness ? ` ${r2(d.thickness)} mm` : ""}: ${parts.join("; ")}${d.machine ? t(" (this machine)") : ""}`;
}
/** The row the dialog's "save these numbers" asks for: the dialog's own numbers under the material and thickness it names (for this machine only, or any); the next version of a row it replaces. Null when no material is named. */
export function rowFrom(values: LaserValues, machine: MachineDefinition, rows: readonly SettingsDefinition[]): Result<SettingsDefinition | null> {
  const material = String(values.saveMaterial ?? "").trim();
  if (!material) return ok(null);
  const thickness = typeof values.saveThickness === "number" ? values.saveThickness : Number.NaN;
  const only = values.saveForMachine !== false;
  const vals = Object.fromEntries(TABLE_KEYS.filter((k) => values[k] !== undefined).map((k) => [k, values[k]!]));
  const base: SettingsDefinition = {
    kind: "settings", id: `${LASER_ROUTE}/${slug(material)}/${r2(thickness)}${only ? `/${machine.id}` : ""}`, version: 1, name: `${material} ${r2(thickness)} mm`, route: LASER_ROUTE, material, thickness, ...(only ? { machine: machine.id } : {}), values: vals,
    ...(String(values.saveNote ?? "").trim() ? { note: String(values.saveNote).trim().slice(0, 200) } : {}),
    provenance: { ...userProvenance, date: new Date().toISOString().slice(0, 10), origin: "measured" },
  };
  const why = whyBadSettings(base);
  if (why) return err(why);
  const old = rows.find((d) => sameRow(d, base));
  return ok(old ? { ...base, id: old.id, version: old.version + 1 } : base);
}
/** The dialog for a table row to look at or take out. */
export function tableDialog(rows: readonly SettingsDefinition[], values: { row: string; remove: boolean }): Dialog {
  return {
    title: "Your laser table",
    ok: values.remove ? "Take it out" : "Done",
    fields: [
      { id: "row", label: "Row", type: "choice", choices: rows.map((d) => ({ value: d.id, label: rowLabel(d) })), value: values.row, note: undefined },
      { id: "remove", label: "Take this row out of my table", type: "check", value: values.remove, note: "Remove this row from my table. The rows are only your own numbers." },
    ],
  };
}

// ---------- the laser dialog ----------
/** One field of a dialog from one setting of a route: the schema is the whole description. */
function fieldOf(p: ParamSpec, value: FieldValue): Field {
  const label = p.unit && p.kind === "number" ? `${p.label} (${p.unit})` : p.label;
  const note = p.help;
  if (p.kind === "boolean") return { id: p.id, label: p.label, type: "check", value: !!value, ...(note ? { note } : { note: p.label }) };
  if (p.kind === "choice") return { id: p.id, label, type: "choice", choices: p.choices!, value, ...(note ? { note } : {}) };
  return { id: p.id, label, type: p.kind === "number" ? "number" : "text", value, ...(p.kind === "number" && (p.unit === "mm" || p.unit === "mm/min") ? { length: true as const } : {}), ...(note ? { note } : {}) };
}
export type LaserValues = Record<string, FieldValue>;
const num = (v: LaserValues, id: string, d: number): number => (typeof v[id] === "number" && Number.isFinite(v[id]) ? (v[id] as number) : d);
const machineFieldsOf = (v: LaserValues): MachineFields => ({ machineName: String(v.machineName ?? MACHINE_DEFAULTS.machineName).trim(), bedWidth: Math.max(1, num(v, "bedWidth", MACHINE_DEFAULTS.bedWidth)), bedHeight: Math.max(1, num(v, "bedHeight", MACHINE_DEFAULTS.bedHeight)), powerMax: Math.max(1, num(v, "powerMax", MACHINE_DEFAULTS.powerMax)), rapid: Math.max(1, num(v, "rapid", MACHINE_DEFAULTS.rapid)) });

/**
 * What the laser dialog starts with: the chosen machine's fields (a new one: the usual), and the settings from the last plan for this part, route and machine, else the last answers the page kept, else each setting's default.
 * A setting the route no longer has is left out; one it has and the saved answers lack gets its default.
 */
export function startValues(scene: Scene, part: string, choice: MachineChoice | null, last: LaserValues = {}): LaserValues {
  const route = registry.get(LASER_ROUTE)!;
  const machine = choice?.machine ?? null;
  const plan = machine ? planFor(scene, part, LASER_ROUTE, machine.id) : undefined;
  // answers typed for this drawing and this machine whose file was never saved are asked again as they were typed: nothing else holds them
  const again = last.unsaved === true && last.forPart === part && last.forChoice === (choice?.id ?? NEW_MACHINE);
  const saved = again ? last : plan?.settings ?? last;
  const settings = Object.fromEntries(route.params.map((p) => [p.id, typeof saved[p.id] === typeof p.default ? saved[p.id]! : p.default]));
  const start: LaserValues = { ...(machine ? fieldsOf(machine) : MACHINE_DEFAULTS), ...settings, tableRow: NO_ROW, saveMaterial: "", saveThickness: 3, saveNote: "", saveForMachine: true, remember: true };
  return again ? Object.fromEntries(Object.entries(start).map(([k, v]) => [k, last[k] ?? v])) : start;
}
export const laserDefaults = (): LaserValues => ({ ...MACHINE_DEFAULTS, ...defaultSettings(registry.get(LASER_ROUTE)!), tableRow: NO_ROW, saveMaterial: "", saveThickness: 3, saveNote: "", saveForMachine: true, remember: true });

/** The laser dialog: the machine's name, work area, power scale and rapid speed, then every setting the route declares, then whether to keep the machine. */
export function laserDialog(values: LaserValues, rows: readonly SettingsDefinition[] = [], layers = "", errors: Readonly<Record<string, string>> = {}): Dialog {
  const route = registry.get(LASER_ROUTE)!;
  const d: Dialog = {
    title: "Laser cut",
    ok: "Make the file",
    stays: true,
    fields: [
      ...(layers ? [{ id: "layers", label: "Layers", type: "text" as const, readonly: true, value: layers, note: undefined }] : []),
      { id: "machineName", label: "Machine name", type: "text", value: values.machineName ?? MACHINE_DEFAULTS.machineName, note: `Up to ${NAME_MAX} letters. A kept machine is offered next time; changes make a new version.` },
      { id: "bedWidth", length: true, label: "Work area width (mm)", type: "number", value: values.bedWidth ?? MACHINE_DEFAULTS.bedWidth, note: "Your machine's travel in x. The drawing is checked against it." },
      { id: "bedHeight", length: true, label: "Work area height (mm)", type: "number", value: values.bedHeight ?? MACHINE_DEFAULTS.bedHeight },
      { id: "powerMax", label: "Power scale (S)", type: "number", value: values.powerMax ?? MACHINE_DEFAULTS.powerMax, note: "Your controller's full-power number (GRBL: 1000). The file is plain GRBL G-code: check it before cutting." },
      { id: "rapid", length: true, label: "Rapid speed (mm/min)", type: "number", value: values.rapid ?? MACHINE_DEFAULTS.rapid, note: "How fast the head travels with the beam off (used for the time estimate)." },
      ...route.params.map((p) => fieldOf(p, values[p.id] ?? p.default)),
      ...(rows.length ? [{ id: "tableRow", label: "Numbers from your table", type: "choice" as const, choices: [{ value: NO_ROW, label: "The numbers above" }, ...rows.map((d) => ({ value: d.id, label: rowLabel(d) }))], value: values.tableRow ?? NO_ROW, note: "A row of your table replaces the kerf, power, speed and passes above." }] : []),
      { id: "saveMaterial", label: "Save these numbers as material", type: "text", value: values.saveMaterial ?? "", note: "Empty saves nothing. Otherwise the numbers above are kept for this material and thickness: use ones tried on scrap." },
      { id: "saveThickness", length: true, label: "Thickness (mm)", type: "number", value: values.saveThickness ?? 3 },
      { id: "saveNote", label: "Note", type: "text", value: values.saveNote ?? "", note: "Optional: what you used, what it did." },
      { id: "saveForMachine", label: "Only for this machine", type: "check", value: values.saveForMachine !== false, note: "Only for this machine" },
      { id: "remember", label: "Keep this machine", type: "check", value: values.remember !== false, note: "Keep this machine" },
    ],
  };
  return { ...d, fields: d.fields.map((f) => (errors[f.id] ? { ...f, error: errors[f.id]! } : f)) };
}

/** The answers no machine could work with, by field: a size or a speed of nothing, a number below nothing, no number at all. A large one that could work stays allowed (the findings say it). A row of the table takes the place of the numbers it holds. */
export function laserFaults(values0: LaserValues, rows: readonly SettingsDefinition[] = []): Record<string, string> {
  const values: LaserValues = { ...values0, ...rows.find((d) => d.id === values0.tableRow)?.values };
  const out: Record<string, string> = {};
  const check = (id: string, zero: boolean): void => {
    const v = values[id];
    if (typeof v !== "number" || !Number.isFinite(v)) out[id] = "Type a number";
    else if (v < 0) out[id] = zero ? "Cannot be below 0" : "Must be above 0";
    else if (v === 0 && !zero) out[id] = "Must be above 0";
  };
  if (!String(values.machineName ?? "").trim()) out.machineName = "Give the machine a name";
  for (const id of ["bedWidth", "bedHeight", "powerMax", "rapid"]) check(id, false);
  for (const p of registry.get(LASER_ROUTE)!.params) if (p.kind === "number" && values[p.id] !== undefined) check(p.id, !(p.min !== undefined && p.min > 0));
  return out;
}

export interface LaserRun { /** the laser route's marks the run used (`in_603`) */ marks: Record<string, string>; run: RouteRun; file: OutputFile | null; machine: MachineDefinition; part: PartSnapshot; summary: string; /** the answers as the run used them: a row of the table in place of the numbers it holds */ values: LaserValues }
const minutes = (s: number): string => (s < 90 ? t("{0} s", Math.round(s)) : t("{0} min", Math.round(s / 6) / 10));
/** How many moves each of the route's three layers has, each a whole text so it can be translated (`dec_languages`). */
const movesWords = (layer: string, n: number): string => (layer === "Score" ? (n === 1 ? t("1 score move") : t("{0} score moves", n)) : layer === "Engrave" ? (n === 1 ? t("1 engrave move") : t("{0} engrave moves", n)) : n === 1 ? t("1 cut move") : t("{0} cut moves", n));

/** Run the laser route on the drawing the selection stands for (or all that is drawn): the file, the findings and a line saying what was made. `known` are the machines already kept (the library's and the project's), so a machine that has not changed keeps its version. */
export function runLaser(session: Session, values0: LaserValues, known: readonly MachineDefinition[] = [], rows: readonly SettingsDefinition[] = []): Result<LaserRun> {
  const row = rows.find((d) => d.id === values0.tableRow);
  const values: LaserValues = row ? { ...values0, ...row.values } : values0; // (a row of the person's table takes the place of the numbers in the dialog)
  const part = flatSnapshot(session);
  if (!part.ok) return err(part.error);
  const route = registry.get(LASER_ROUTE) as Route;
  const f = machineFieldsOf(values);
  if (!f.machineName) return err(`a machine needs a name of up to ${NAME_MAX} letters`);
  const machine = machineFrom(f, known);
  const why = whyBadMachine(machine);
  if (why) return err(why);
  const settings = Object.fromEntries(route.params.map((p) => [p.id, values[p.id] ?? p.default]));
  const marks = marksFor(sceneOf(session), part.value.id);
  const ran = runRoute(route, part.value, { machine, settings, marks }, genericDialect(Number(machine.route.powerMax)));
  const run: RouteRun = { ...ran, findings: [...(row ? [{ id: "table", severity: "info" as const, message: `Using your table: ${rowLabel(row)}`, refs: [] }] : []), ...ran.findings, ...ran.warnings.map((message, i): Finding => ({ id: `emit:${i}`, severity: "caution", message, refs: [] }))] }; // (what the file writer could not write is shown with the rest)
  const file = run.files[0] ?? null;
  const cuts = run.toolpath?.operations.map((o) => movesWords(o.label, o.moves.filter((m) => m.op === "cut" || m.op === "arc").length)).join(", ") ?? t("nothing planned");
  return ok({ marks, run, file, machine, part: part.value, values, summary: run.toolpath?.seconds ? t("{0}: {1}, about {2} on {3}", file?.name ?? t("no file"), cuts, minutes(run.toolpath.seconds), machine.name) : t("{0}: {1} on {2}", file?.name ?? t("no file"), cuts, machine.name) });
}

/** What the project keeps of a run (`dec_manufacturing_definitions` point 4, `in_546`): a copy of the machine used, by its version, and the plan (part, route, machine and settings), which a later dialog for the same part starts from. */
export function recordCommands(result: LaserRun): Command[] {
  const values = result.values;
  const route = registry.get(LASER_ROUTE)!;
  const plan: ManufacturingPlan = {
    contract: CONTRACT_VERSION, id: `${result.part.id}|${LASER_ROUTE}|${result.machine.id}`, part: result.part.id, route: LASER_ROUTE, machine: result.machine.id, machineVersion: result.machine.version,
    settings: Object.fromEntries(route.params.map((p) => [p.id, values[p.id] ?? p.default])),
    ...(Object.keys(result.marks).length ? { marks: result.marks } : {}),
  };
  return [{ type: "useDefinition", key: keyOf(result.machine), value: result.machine }, { type: "setPlan", plan }];
}

/** The findings of a run as a dialog to read before the file is saved (the file is saved only on OK). */
export function findingsDialog(findings: readonly Finding[], summary: string): Dialog {
  const rank = { warning: 0, caution: 1, info: 2 } as const;
  const sorted = [...findings].sort((a, b) => rank[a.severity] - rank[b.severity]);
  return {
    title: "Before you cut",
    stays: true,
    ok: "Save the file",
    fields: [
      { id: "summary", label: "The file", type: "text", readonly: true, value: summary },
      ...sorted.map((f, i): Field => ({ id: `f${i}`, label: f.severity === "warning" ? "Warning" : f.severity === "caution" ? "Note" : "For your information", type: "text", readonly: true, value: f.message })),
    ],
  };
}
