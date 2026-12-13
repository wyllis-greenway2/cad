// Key binding families (`dec_key_binding_families`, `in_2707`): the app's own, called Default; one for each CAD program the presets know (`presets.ts`); and the sets the person saves under a name.
// A family is a whole set of the Keyboard list's bindings. Which one is the current one is never kept as a mode: it is read off the keys as they are now, so keys changed by hand are "Custom (not saved)"
// the moment they match no family, and are a family's again the moment they match one. Pure: no DOM, no storage (the text that is kept is made and read here; `main.ts` keeps it).
import { PRESETS, type PresetId } from "./presets.ts";
import { AUTO_KINDS, KEY_ACTIONS, keysFromText, keysToText, norm, presetKeys, type Auto, type Keys } from "./preferences.ts";
import { settings } from "../shared/settings.ts";

/**
 * A family the app has: Default, or a CAD program. Its keys are those of its line of the presets' table (`preset`). TAKING A FAMILY SETS THE KEYS AND NOTHING ELSE (after review: `in_2707` asks for a "key
 * binding family", and "Nothing of the person's is lost by taking another family"): the other settings of that line are offered beside it, in words, and set only by their own button (`familySettings`).
 */
export interface BuiltInFamily { id: string; label: string; preset: PresetId }
/** A family the person saved: a name and the keys as they were. It holds keys and nothing else. */
export interface SavedFamily { id: string; name: string; keys: Keys }

/** The name of the app's own family (`in_2707`: "we should have our own called default"). */
export const DEFAULT_FAMILY = "default";
/** The words for keys that match no family. */
export const CUSTOM_LABEL = "Custom (not saved)";
/** The name a family to be saved starts with, before its number (`in_2707`: "it should have default name already maybe Custom Settings 1 etc"). */
export const CUSTOM_NAME = "Custom Settings";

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
/**
 * What setting the family's other settings would change, one line for each row of the Settings page that would be different, in that row's own words (`ui/settings.ts`); none when they are as the
 * family's already, and none for a family the person saved. It is what the offer under the chooser lists, so that nothing is replaced that was not named first.
 */
export function familySettingsChanges(id: string, now: FamilySettings): string[] {
  const s = familySettings(id);
  if (!s) return [];
  const out: string[] = [];
  const on = AUTO_KINDS.filter((k) => s.autoConstraints[k.id] && !now.autoConstraints[k.id]).map((k) => k.label), off = AUTO_KINDS.filter((k) => !s.autoConstraints[k.id] && now.autoConstraints[k.id]).map((k) => k.label);
  if (on.length) out.push(`Constraints made automatically, switched on: ${on.join(", ")}`);
  if (off.length) out.push(`Constraints made automatically, switched off: ${off.join(", ")}`);
  if (s.detailed !== now.detailed) out.push(`Detailed display: ${s.detailed ? "On" : "Off"}`);
  if (s.middleButton !== now.middleButton) out.push(`Middle button drag: ${s.middleButton === "orbit" ? "Rotates" : "Pans"}`);
  if (s.wheelReversed !== now.wheelReversed) out.push(`Wheel forward: ${s.wheelReversed ? "Zooms out" : "Zooms in"}`);
  return out;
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
  if (!n) return "Type a name for the family.";
  if (n.length > settings.input.familyNameMax) return `The name is too long: ${settings.input.familyNameMax} letters at most.`;
  if (BUILT_IN_FAMILIES.some((f) => alike(f.label, n)) || alike(CUSTOM_LABEL, n)) return `"${n}" is a name the app uses. Type another.`;
  if (saved.some((f) => f.id !== except && alike(f.name, n))) return `There is already a family called "${n}". Type another name.`;
  return null;
}
/** The keys saved as a new family called `name` (the name must have no problem: `familyNameProblem`). The new family is last in the list. */
export function saveFamily(saved: readonly SavedFamily[], name: string, keys: Keys): { saved: SavedFamily[]; id: string } {
  let n = 1;
  while (saved.some((f) => f.id === `own${n}`)) n++;
  const id = `own${n}`;
  return { saved: [...saved, { id, name: tidy(name), keys: copy(keys) }], id };
}
export const renameFamily = (saved: readonly SavedFamily[], id: string, name: string): SavedFamily[] => saved.map((f) => (f.id === id ? { ...f, name: tidy(name) } : f));
export const deleteFamily = (saved: readonly SavedFamily[], id: string): SavedFamily[] => saved.filter((f) => f.id !== id);

/**
 * What is kept with the browser: the saved families and the family last taken. A family's keys are kept as the other kept keys are (`keysToText`): only the bindings that differ from the usual ones, so a
 * key the app gives a new command later is in the family too.
 */
export const familiesToText = (saved: readonly SavedFamily[], preferred: string | null, usual: Keys): string =>
  JSON.stringify({ current: preferred, families: saved.map((f) => ({ id: f.id, name: f.name, keys: JSON.parse(keysToText(f.keys, usual)) as unknown })) });
/** The kept text read back; anything unreadable is left out (a family with no name, an id used twice or one of the app's own), and a text that cannot be read at all is no saved family. */
export function familiesFromText(text: string | null, usual: Keys): { saved: SavedFamily[]; preferred: string | null } {
  const saved: SavedFamily[] = [];
  let preferred: string | null = null;
  try {
    const kept = JSON.parse(text ?? "{}") as { current?: unknown; families?: unknown };
    if (Array.isArray(kept.families)) for (const f of kept.families as { id?: unknown; name?: unknown; keys?: unknown }[]) {
      if (!f || typeof f.id !== "string" || typeof f.name !== "string" || !tidy(f.name)) continue;
      if (BUILT_IN_FAMILIES.some((b) => b.id === f.id) || saved.some((s) => s.id === f.id)) continue;
      saved.push({ id: f.id, name: tidy(f.name), keys: keysFromText(JSON.stringify(f.keys ?? {}), usual) });
    }
    if (typeof kept.current === "string" && familyLabel(kept.current, saved) !== null) preferred = kept.current;
  } catch { /* not readable: no saved family */ }
  return { saved, preferred };
}
