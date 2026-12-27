// Key binding families (`dec_key_binding_families`, `in_2707`): the app's own, called Default; one for each CAD program the presets know (`presets.ts`); and the sets the person saves under a name.
// A family is a whole set of the Keyboard list's bindings. Which one is the current one is never kept as a mode: it is read off the keys as they are now, so keys changed by hand are "Custom (not saved)"
// the moment they match no family, and are a family's again the moment they match one. Pure: no DOM, no storage (the text that is kept is made and read here; `main.ts` keeps it).
import { PRESETS, type PresetId } from "./presets.ts";
import { AUTO_KINDS, KEY_ACTIONS, keysFromText, keysToText, norm, presetKeys, type Auto, type Keys } from "./preferences.ts";
import { settings } from "../shared/settings.ts";
import { DENOMINATORS, NUMBER_KINDS, type Denominator, type NumberKind, type NumberSystem } from "../shared/units.ts";
import { DECIMAL_CHOICES } from "../shared/numbers.ts";
import { isSheetSize, NO_DRAWING_DEFAULTS, type DrawingDefaults } from "../operation/drawing.ts";

/**
 * A family the app has: Default, or a CAD program. Its keys are those of its line of the presets' table (`preset`). TAKING A FAMILY SETS THE KEYS AND NOTHING ELSE (after review: `in_2707` asks for a "key
 * binding family", and "Nothing of the person's is lost by taking another family"): the other settings of that line are offered beside it, in words, and set only by their own button (`familySettings`).
 */
export interface BuiltInFamily { id: string; label: string; preset: PresetId }
/**
 * The settings of the page other than the keys, as a profile holds them (`dec_settings_profiles`): all of them in a profile the person saved, the few a program has an opinion on in a CAD program's. `kind` and
 * `denom` are the length format (`dec_length_formats`).
 */
export interface ProfileRest {
  units: NumberSystem; decimals: number | null; kind: NumberKind; denom: Denominator; outlines: boolean; meshOutlines: boolean; detailed: boolean; snapSketch: boolean; autoConstraints: Auto;
  scrollMode: "auto" | "pan" | "zoom"; panScale: number; middleButton: "pan" | "orbit"; wheelReversed: boolean; spaceFly: "hold" | "toggle";
  /** the settings of `dec_settings_more`: the angle format, the theme, light graphics, zooming toward the pointer, the grid's spacing and the arrow key step (millimetres; null: the usual), and what a new drawing starts with */
  angle: "decimal" | "dms"; mark: "auto" | "point" | "comma"; theme: "light" | "dark" | "system"; light: boolean; plain: boolean; zoomToCursor: boolean; gridStep: number | null; step: number | null; drawing: DrawingDefaults;
  cuts: boolean; axes: boolean; speedCheck: boolean;
}
/**
 * A profile the person saved: a name, the keys as they were and (since `dec_settings_profiles`) every other setting of the page as it was (`rest`). One saved before then holds the keys only (`rest` absent):
 * taking it changes the keys only.
 */
export interface SavedFamily { id: string; name: string; keys: Keys; rest?: Partial<ProfileRest> }

const isBool = (x: unknown): x is boolean => typeof x === "boolean";
/** The kept settings read back, field by field: a field that is not readable is left out (so it is not changed when the profile is taken). */
export function restFromJSON(x: unknown): Partial<ProfileRest> | undefined {
  if (!x || typeof x !== "object") return undefined;
  const o = x as Record<string, unknown>, out: Partial<ProfileRest> = {};
  if (o.units === "mm" || o.units === "in") out.units = o.units;
  if (o.decimals === null || (typeof o.decimals === "number" && DECIMAL_CHOICES.includes(o.decimals))) out.decimals = o.decimals as number | null;
  if (NUMBER_KINDS.includes(o.kind as NumberKind)) out.kind = o.kind as NumberKind;
  if (DENOMINATORS.includes(o.denom as Denominator)) out.denom = o.denom as Denominator;
  for (const k of ["outlines", "meshOutlines", "detailed", "snapSketch", "wheelReversed", "cuts", "axes", "speedCheck"] as const) if (isBool(o[k])) out[k] = o[k] as boolean;
  if (o.scrollMode === "auto" || o.scrollMode === "pan" || o.scrollMode === "zoom") out.scrollMode = o.scrollMode;
  if (typeof o.panScale === "number" && Number.isFinite(o.panScale) && o.panScale > 0 && o.panScale <= 10) out.panScale = o.panScale;
  if (o.middleButton === "pan" || o.middleButton === "orbit") out.middleButton = o.middleButton;
  if (o.spaceFly === "hold" || o.spaceFly === "toggle") out.spaceFly = o.spaceFly;
  if (o.angle === "decimal" || o.angle === "dms") out.angle = o.angle;
  if (o.mark === "auto" || o.mark === "point" || o.mark === "comma") out.mark = o.mark;
  if (o.theme === "light" || o.theme === "dark" || o.theme === "system") out.theme = o.theme;
  if (isBool(o.light)) out.light = o.light;
  if (isBool(o.plain)) out.plain = o.plain;
  if (isBool(o.zoomToCursor)) out.zoomToCursor = o.zoomToCursor;
  for (const k of ["gridStep", "step"] as const) if (o[k] === null || (typeof o[k] === "number" && Number.isFinite(o[k] as number) && (o[k] as number) > 0)) out[k] = o[k] as number | null;
  const dd = o.drawing as Record<string, unknown> | undefined;
  if (dd && typeof dd === "object") {
    const d: DrawingDefaults = { ...NO_DRAWING_DEFAULTS };
    if (typeof dd.size === "string" && isSheetSize(dd.size)) d.size = dd.size;
    if (dd.angle === "first" || dd.angle === "third") d.angle = dd.angle;
    for (const k of ["textPt", "linePt"] as const) if (typeof dd[k] === "number" && (dd[k] as number) > 0 && (dd[k] as number) < 100) d[k] = dd[k] as number;
    const st = dd.style as Record<string, unknown> | null | undefined;
    if (st && (st.system === "mm" || st.system === "in") && NUMBER_KINDS.includes(st.kind as NumberKind) && DENOMINATORS.includes(st.denom as Denominator)) d.style = { system: st.system, kind: st.kind as NumberKind, denom: st.denom as Denominator };
    out.drawing = d;
  }
  const a = o.autoConstraints as Record<string, unknown> | undefined;
  if (a && typeof a === "object" && AUTO_KINDS.every((k) => isBool(a[k.id]))) out.autoConstraints = Object.fromEntries(AUTO_KINDS.map((k) => [k.id, a[k.id] as boolean])) as Auto;
  return Object.keys(out).length ? out : undefined;
}

/** THE APP AS IT COMES, every setting of the page a profile holds (`in_3582`): what "Default" puts back. The language, the usage statistics and what goes into a saved file are choices about the person, not looks: not here. */
export const APP_DEFAULTS: ProfileRest = {
  units: "mm", decimals: null, kind: "decimal", denom: 16, outlines: true, meshOutlines: false, detailed: false, snapSketch: true, autoConstraints: Object.fromEntries(AUTO_KINDS.map((k) => [k.id, false])) as Auto,
  scrollMode: "auto", panScale: 1, middleButton: "pan", wheelReversed: false, spaceFly: "hold", angle: "decimal", mark: "auto", theme: "system", light: false, plain: false, zoomToCursor: true,
  gridStep: null, step: null, drawing: NO_DRAWING_DEFAULTS, cuts: false, axes: true, speedCheck: true,
};

/** The name of the app's own family (`in_2707`: "we should have our own called default"). */
export const DEFAULT_FAMILY = "default";
/** The words for keys that match no family. */
export const CUSTOM_LABEL = "Custom (not saved)";
/** The name a family to be saved starts with, before its number (`in_2707`: "it should have default name already maybe Custom Settings 1 etc"). */
const CUSTOM_NAME = "Custom Settings";

/** Default first, then each CAD program in the order of the presets' table. Default is the table's line of the app's own settings ("None or another" on the first visit's card). */
export const BUILT_IN_FAMILIES: BuiltInFamily[] = [
  { id: DEFAULT_FAMILY, label: "Default", preset: "none" },
  ...PRESETS.filter((p) => p.id !== "none").map((p) => ({ id: p.id as string, label: p.label, preset: p.id })),
];
/** The family that taking a preset is (the first visit's card takes one too). */
export const familyOfPreset = (preset: PresetId): string => BUILT_IN_FAMILIES.find((f) => f.preset === preset)!.id;

/** The settings that go with a family of the app's own beside its keys (its line of the presets' table): offered when the family is taken, never set with it. */
export interface FamilySettings { autoConstraints: Auto; detailed: boolean; middleButton: "pan" | "orbit"; wheelReversed: boolean }
/** Those settings for the family `id`, or null for a family the person saved (it holds keys only) and for an id that is no family. */
export function familySettings(id: string): FamilySettings | null {
  const p = PRESETS.find((x) => x.id === BUILT_IN_FAMILIES.find((f) => f.id === id)?.preset);
  if (!p) return null;
  return { autoConstraints: Object.fromEntries(AUTO_KINDS.map((k) => [k.id, p.autoConstraints.includes(k.id)])) as Auto, detailed: p.detailed, middleButton: p.middleButton, wheelReversed: p.wheelReversed };
}
const copy = (keys: Keys): Keys => Object.fromEntries(Object.entries(keys).map(([a, l]) => [a, [...l]]));
/** The same bindings: every action of the Keyboard list has the same keys in both, in whatever order they are listed. */
export function sameKeys(a: Keys, b: Keys): boolean {
  const of = (k: Keys, id: string): string => (k[id] ?? []).map(norm).sort().join(" ");
  return KEY_ACTIONS.every((x) => of(a, x.id) === of(b, x.id));
}
/** The keys of the family `id`, or null when there is none of that id. */
export function familyKeys(id: string, usual: Keys, saved: readonly SavedFamily[]): Keys | null {
  const built = BUILT_IN_FAMILIES.find((f) => f.id === id);
  if (built) return presetKeys(usual, PRESETS.find((p) => p.id === built.preset)!);
  const own = saved.find((f) => f.id === id);
  return own ? copy(own.keys) : null;
}
/** What a family is called on the page, or null when there is none of that id. */
export const familyLabel = (id: string, saved: readonly SavedFamily[]): string | null => BUILT_IN_FAMILIES.find((f) => f.id === id)?.label ?? saved.find((f) => f.id === id)?.name ?? null;
/**
 * The family the keys are now, or null when they match none (custom and not saved). `preferred` is the family last taken or saved: when two families hold the same keys (a set saved while the keys
 * were a program's) it is the one named, as long as the keys still match it. Otherwise the first that matches, in the order of the chooser.
 */
export function currentFamily(keys: Keys, usual: Keys, saved: readonly SavedFamily[], preferred: string | null): string | null {
  const matches = (id: string): boolean => { const k = familyKeys(id, usual, saved); return k !== null && sameKeys(keys, k); };
  if (preferred !== null && matches(preferred)) return preferred;
  return [...BUILT_IN_FAMILIES.map((f) => f.id), ...saved.map((f) => f.id)].find(matches) ?? null;
}

const tidy = (name: string): string => name.trim().replace(/\s+/g, " ");
const alike = (a: string, b: string): boolean => tidy(a).toLowerCase() === tidy(b).toLowerCase();
/** "Custom Settings 1", or the first number after it that no saved family has. */
export function nextFamilyName(saved: readonly SavedFamily[]): string {
  for (let n = 1; ; n++) { const name = `${CUSTOM_NAME} ${n}`; if (!saved.some((f) => alike(f.name, name))) return name; }
}
/** Why a family cannot be called `name`, in words for the page, or null when it can. `except`: the family being renamed, which may keep its own name. */
export function familyNameProblem(name: string, saved: readonly SavedFamily[], except: string | null = null): string | null {
  const n = tidy(name);
  if (!n) return "Type a name for the preset.";
  if (n.length > settings.input.familyNameMax) return `The name is too long: ${settings.input.familyNameMax} letters at most.`;
  if (BUILT_IN_FAMILIES.some((f) => alike(f.label, n)) || alike(CUSTOM_LABEL, n)) return `"${n}" is a name the app uses. Type another.`;
  if (saved.some((f) => f.id !== except && alike(f.name, n))) return `There is already a preset called "${n}". Type another name.`;
  return null;
}
/** The keys saved as a new family called `name` (the name must have no problem: `familyNameProblem`). The new family is last in the list. */
export function saveFamily(saved: readonly SavedFamily[], name: string, keys: Keys, rest?: Partial<ProfileRest>): { saved: SavedFamily[]; id: string } {
  let n = 1;
  while (saved.some((f) => f.id === `own${n}`)) n++;
  const id = `own${n}`;
  return { saved: [...saved, { id, name: tidy(name), keys: copy(keys), ...(rest ? { rest: { ...rest, ...(rest.autoConstraints ? { autoConstraints: { ...rest.autoConstraints } } : {}) } } : {}) }], id };
}
export const renameFamily = (saved: readonly SavedFamily[], id: string, name: string): SavedFamily[] => saved.map((f) => (f.id === id ? { ...f, name: tidy(name) } : f));
export const deleteFamily = (saved: readonly SavedFamily[], id: string): SavedFamily[] => saved.filter((f) => f.id !== id);

/**
 * What is kept with the browser: the saved families and the family last taken. A family's keys are kept as the other kept keys are (`keysToText`): only the bindings that differ from the usual ones, so a
 * key the app gives a new command later is in the family too.
 */
export const familiesToText = (saved: readonly SavedFamily[], preferred: string | null, usual: Keys): string =>
  JSON.stringify({ current: preferred, families: saved.map((f) => ({ id: f.id, name: f.name, keys: JSON.parse(keysToText(f.keys, usual)) as unknown, ...(f.rest ? { rest: f.rest } : {}) })) });
/** The kept text read back; anything unreadable is left out (a family with no name, an id used twice or one of the app's own), and a text that cannot be read at all is no saved family. */
export function familiesFromText(text: string | null, usual: Keys): { saved: SavedFamily[]; preferred: string | null } {
  const saved: SavedFamily[] = [];
  let preferred: string | null = null;
  try {
    const kept = JSON.parse(text ?? "{}") as { current?: unknown; families?: unknown };
    if (Array.isArray(kept.families)) for (const f of kept.families as { id?: unknown; name?: unknown; keys?: unknown; rest?: unknown }[]) {
      if (!f || typeof f.id !== "string" || typeof f.name !== "string" || !tidy(f.name)) continue;
      if (BUILT_IN_FAMILIES.some((b) => b.id === f.id) || saved.some((s) => s.id === f.id)) continue;
      const rest = restFromJSON(f.rest);
      saved.push({ id: f.id, name: tidy(f.name), keys: keysFromText(JSON.stringify(f.keys ?? {}), usual), ...(rest ? { rest } : {}) });
    }
    if (typeof kept.current === "string" && familyLabel(kept.current, saved) !== null) preferred = kept.current;
  } catch { /* not readable: no saved family */ }
  return { saved, preferred };
}
