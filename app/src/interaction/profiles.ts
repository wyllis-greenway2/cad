// Settings profiles (`dec_settings_profiles`, `in_3028`, `in_3022`): a profile is a named set of the Settings page, taken from a chooser at the top of it. A CAD program's profile (SolidWorks, Fusion 360, Onshape) and the app's own
// (Default) hold only what that program has an opinion on, which is its line of the presets' table (`presets.ts`): the keys, the constraints made by themselves, the detailed display, the middle button and the wheel;
// never the number system, the decimals, the length format or the look of the model. A profile the person saved holds every setting of the page. TAKING A PROFILE IS NEVER BLIND: `rowsOf` lists each setting that would
// change, one row each (the keys one row for each group of the Keyboard list), and the person takes the profile with any of the rows left out (`patchOf`). Pure: no DOM, no storage; `main.ts` keeps and sets the values.
import { AUTO_KINDS, KEY_ACTIONS, KEY_GROUPS, norm, rebind, specText, type Auto, type Keys } from "./preferences.ts";
import { APP_DEFAULTS, BUILT_IN_FAMILIES, DEFAULT_FAMILY, familyKeys, familySettings, sameKeys, type ProfileRest, type SavedFamily } from "./families.ts";
import type { NumberKind } from "../shared/units.ts";
import type { DrawingDefaults } from "../operation/drawing.ts";

/** Everything the page holds that a profile can hold: the keys and the rest. */
export type SettingsValues = Required<ProfileRest> & { keys: Keys };
/** What a profile holds: the keys when it has them, and the settings it has an opinion on. */
export interface Target { keys: Keys | null; rest: Partial<ProfileRest> }
/** One setting a profile would change, as a row of the preview: `from` and `to` are in the page's own words. A row of keys is one group of the Keyboard list, with a line for each action that changes. */
export interface Row { id: string; group: string; label: string; from: string; to: string; detail: string[] }

/** The trackpad's pan speeds, as the Mouse and trackpad section offers them (the last is the default: the view moves as far as the fingers do, `in_2691` question 29). */
export const PAN_CHOICES = [{ v: 0.15, t: "Low" }, { v: 0.3, t: "Medium" }, { v: 0.5, t: "High" }, { v: 1, t: "Follows the fingers" }];
const panText = (v: number): string => PAN_CHOICES.reduce((a, x) => (Math.abs(x.v - v) < Math.abs(a.v - v) ? x : a)).t;
/** The words for a length format on the page: "Decimal", "Fractional inches, to 1/16", "Feet and inches, to 1/16". */
export const formatText = (kind: NumberKind, denom: number): string => (kind === "decimal" ? "Decimal" : `${kind === "feet" ? "Feet and inches" : "Fractional inches"}, to 1/${denom}`);
/** The words for a grid spacing or an arrow key step in millimetres: null is the usual. */
export const stepText = (mm: number | null): string => (mm === null ? "Default" : `${+mm.toFixed(4)} mm`);
const drawingText = (d: DrawingDefaults): string => [d.size ?? "size by number system", d.angle ?? "projection by number system", d.textPt ? `text ${d.textPt} pt` : "", d.linePt ? `lines ${d.linePt} pt` : "", d.style ? formatText(d.style.kind, d.style.denom) : ""].filter(Boolean).join(", ");
const onOff = (b: boolean): string => (b ? "On" : "Off");

/** What the profile `id` holds, or null when there is none of that id. A program's or Default's keys are those of its line of the table; a saved profile's are as they were saved. */
export function targetOf(id: string, usual: Keys, saved: readonly SavedFamily[]): Target | null {
  const keys = familyKeys(id, usual, saved);
  if (!keys) return null;
  if (id === DEFAULT_FAMILY) return { keys, rest: { ...APP_DEFAULTS, autoConstraints: { ...APP_DEFAULTS.autoConstraints }, drawing: { ...APP_DEFAULTS.drawing } } }; // (Default is every setting back as the app comes, `in_3582`)
  if (BUILT_IN_FAMILIES.some((f) => f.id === id)) { const s = familySettings(id); return { keys, rest: s ? { autoConstraints: s.autoConstraints, detailed: s.detailed, middleButton: s.middleButton, wheelReversed: s.wheelReversed } : {} }; }
  return { keys, rest: saved.find((f) => f.id === id)?.rest ?? {} };
}

const same = (a: Keys, b: Keys, id: string): boolean => (a[id] ?? []).map(norm).sort().join(" ") === (b[id] ?? []).map(norm).sort().join(" ");
const keysWords = (l: readonly string[]): string => (l.length ? l.map(specText).join(", ") : "no key");
/** The actions of the Keyboard list whose keys differ between `a` and `b`, by group, in the list's order. */
const keyDifferences = (a: Keys, b: Keys): { group: string; actions: string[] }[] =>
  KEY_GROUPS.map((group) => ({ group, actions: KEY_ACTIONS.filter((x) => x.group === group && !same(a, b, x.id)).map((x) => x.id) })).filter((g) => g.actions.length > 0);

/**
 * The settings the target would change, one row each, in the order of the page; none when everything it holds is already so. `keysOnly` leaves out every row but the keys (the chooser in Keyboard takes the keys
 * of a profile and nothing else).
 */
const MARK_NAME = { auto: "Same as the language", point: "Point (12.5)", comma: "Comma (12,5)" } as const;
export function rowsOf(t: Target, now: SettingsValues, keysOnly = false): Row[] {
  const out: Row[] = [], r = t.rest;
  const add = (id: string, group: string, label: string, from: string, to: string): void => { out.push({ id, group, label, from, to, detail: [] }); };
  if (!keysOnly) {
    if (r.units !== undefined && r.units !== now.units) add("units", "Numbers", "Number system", now.units === "in" ? "Inches" : "Millimetres", r.units === "in" ? "Inches" : "Millimetres");
    const kind = r.kind ?? now.kind, denom = r.denom ?? now.denom;
    if (kind !== now.kind || (kind !== "decimal" && denom !== now.denom)) add("format", "Numbers", "Length format", formatText(now.kind, now.denom), formatText(kind, denom));
    if (r.decimals !== undefined && r.decimals !== now.decimals) add("decimals", "Numbers", "Decimals", now.decimals === null ? "Standard" : String(now.decimals), r.decimals === null ? "Standard" : String(r.decimals));
    if (r.outlines !== undefined && r.outlines !== now.outlines) add("outlines", "View", "Edge lines", now.outlines ? "Show" : "Hide", r.outlines ? "Show" : "Hide");
    if (r.meshOutlines !== undefined && r.meshOutlines !== now.meshOutlines) add("meshOutlines", "View", "Mesh edge lines", now.meshOutlines ? "Show" : "Hide", r.meshOutlines ? "Show" : "Hide");
    if (r.cuts !== undefined && r.cuts !== now.cuts) add("cuts", "View", "Show cuts", onOff(now.cuts), onOff(r.cuts));
    if (r.axes !== undefined && r.axes !== now.axes) add("axes", "View", "Axes and planes", now.axes ? "Show" : "Hide", r.axes ? "Show" : "Hide");
    if (r.speedCheck !== undefined && r.speedCheck !== now.speedCheck) add("speedCheck", "View", "Speed check", onOff(now.speedCheck), onOff(r.speedCheck));
    if (r.detailed !== undefined && r.detailed !== now.detailed) add("detailed", "View", "Detailed display", onOff(now.detailed), onOff(r.detailed));
    if (r.snapSketch !== undefined && r.snapSketch !== now.snapSketch) add("snapSketch", "Sketching", "Snapping", onOff(now.snapSketch), onOff(r.snapSketch));
    if (r.autoConstraints) for (const k of AUTO_KINDS) if (r.autoConstraints[k.id] !== now.autoConstraints[k.id]) add(`auto:${k.id}`, "Constraints made automatically", k.label, onOff(now.autoConstraints[k.id]), onOff(r.autoConstraints[k.id]));
    if (r.scrollMode !== undefined && r.scrollMode !== now.scrollMode) add("scrollMode", "Mouse and trackpad", "Scrolling", { auto: "Automatic", pan: "Pans", zoom: "Zooms" }[now.scrollMode], { auto: "Automatic", pan: "Pans", zoom: "Zooms" }[r.scrollMode]);
    if (r.panScale !== undefined && Math.abs(r.panScale - now.panScale) > 1e-9) add("panScale", "Mouse and trackpad", "Trackpad pan speed", panText(now.panScale), panText(r.panScale));
    if (r.middleButton !== undefined && r.middleButton !== now.middleButton) add("middleButton", "Mouse and trackpad", "Middle button drag", now.middleButton === "orbit" ? "Rotates" : "Pans", r.middleButton === "orbit" ? "Rotates" : "Pans");
    if (r.wheelReversed !== undefined && r.wheelReversed !== now.wheelReversed) add("wheelReversed", "Mouse and trackpad", "Wheel forward", now.wheelReversed ? "Zooms out" : "Zooms in", r.wheelReversed ? "Zooms out" : "Zooms in");
    if (r.angle !== undefined && r.angle !== now.angle) add("angle", "Numbers", "Angle format", now.angle === "dms" ? "Degrees, minutes, seconds" : "Decimal degrees", r.angle === "dms" ? "Degrees, minutes, seconds" : "Decimal degrees");
    if (r.mark !== undefined && r.mark !== now.mark) add("mark", "Numbers", "Decimal mark", MARK_NAME[now.mark], MARK_NAME[r.mark]);
    if (r.theme !== undefined && r.theme !== now.theme) add("theme", "View", "Theme", now.theme, r.theme);
    if (r.light !== undefined && r.light !== now.light) add("light", "View", "Light graphics", onOff(now.light), onOff(r.light));
    if (r.plain !== undefined && r.plain !== now.plain) add("plain", "View", "Plain surfaces", onOff(now.plain), onOff(r.plain));
    if (r.zoomToCursor !== undefined && r.zoomToCursor !== now.zoomToCursor) add("zoomToCursor", "Mouse and trackpad", "Zoom toward the pointer", onOff(now.zoomToCursor), onOff(r.zoomToCursor));
    if (r.gridStep !== undefined && r.gridStep !== now.gridStep) add("gridStep", "Sketching", "Grid spacing", stepText(now.gridStep), stepText(r.gridStep));
    if (r.step !== undefined && r.step !== now.step) add("step", "Sketching", "Arrow key step", stepText(now.step), stepText(r.step));
    if (r.drawing !== undefined && JSON.stringify(r.drawing) !== JSON.stringify(now.drawing)) add("drawing", "New drawings", "Starting values", drawingText(now.drawing), drawingText(r.drawing));
    if (r.spaceFly !== undefined && r.spaceFly !== now.spaceFly) add("spaceFly", "Keyboard", "Space (game mode)", now.spaceFly === "toggle" ? "Toggle" : "Hold", r.spaceFly === "toggle" ? "Toggle" : "Hold");
  }
  if (t.keys && !sameKeys(t.keys, now.keys)) for (const g of keyDifferences(now.keys, t.keys)) {
    out.push({ id: `keys:${g.group}`, group: "Keyboard", label: `Keys: ${g.group}`, from: "", to: g.actions.length === 1 ? "1 action" : `${g.actions.length} actions`,
      detail: g.actions.map((a) => `${KEY_ACTIONS.find((x) => x.id === a)?.label ?? a}: ${keysWords(now.keys[a] ?? [])} → ${keysWords(t.keys![a] ?? [])}`) });
  }
  return out;
}

/** The keys of `now` with the given actions given the target's keys, and every other action as it is (a key the target gives to one of them is taken from another action that has it, as setting it by hand does). */
export function withKeysOf(now: Keys, target: Keys, actions: readonly string[]): Keys {
  const out: Keys = Object.fromEntries(Object.entries(now).map(([a, l]) => [a, [...l]]));
  for (const a of actions) out[a] = [];
  let keys = out;
  for (const a of actions) for (const spec of target[a] ?? []) {
    keys = rebind(keys, a, (keys[a] ?? []).length, spec).keys; // (`rebind` takes a key from another action that has it, as setting it by hand does)
  }
  return keys;
}

/**
 * What taking the target does when the rows in `skip` are left as they are: the values to set, and only those. Every row not in `skip` is taken; a row that is not in `rowsOf` (nothing to change there) is no
 * value at all.
 */
export function patchOf(t: Target, now: SettingsValues, skip: ReadonlySet<string>, keysOnly = false): Partial<SettingsValues> {
  const rows = rowsOf(t, now, keysOnly).filter((x) => !skip.has(x.id)), has = (id: string): boolean => rows.some((x) => x.id === id), r = t.rest, out: Partial<SettingsValues> = {};
  if (has("units")) out.units = r.units!;
  if (has("format")) { out.kind = r.kind ?? now.kind; out.denom = r.denom ?? now.denom; }
  if (has("decimals")) out.decimals = r.decimals!;
  for (const k of ["outlines", "meshOutlines", "detailed", "snapSketch", "scrollMode", "panScale", "middleButton", "wheelReversed", "spaceFly", "angle", "mark", "theme", "light", "plain", "zoomToCursor", "gridStep", "step", "drawing", "cuts", "axes", "speedCheck"] as const) if (has(k)) (out as Record<string, unknown>)[k] = r[k];
  const auto = AUTO_KINDS.filter((k) => has(`auto:${k.id}`));
  if (auto.length) { const a: Auto = { ...now.autoConstraints }; for (const k of auto) a[k.id] = r.autoConstraints![k.id]; out.autoConstraints = a; }
  const groups = rows.filter((x) => x.id.startsWith("keys:")).map((x) => x.id.slice(5));
  if (groups.length && t.keys) {
    const actions = KEY_ACTIONS.filter((x) => groups.includes(x.group) && !same(now.keys, t.keys!, x.id)).map((x) => x.id);
    const all = keyDifferences(now.keys, t.keys).every((g) => groups.includes(g.group));
    out.keys = all ? Object.fromEntries(Object.entries(t.keys).map(([a, l]) => [a, [...l]])) : withKeysOf(now.keys, t.keys, actions);
  }
  return out;
}

/** Whether the settings are the profile's: nothing it holds would change. */
export const isProfile = (t: Target, now: SettingsValues): boolean => rowsOf(t, now).length === 0;
/**
 * The profile the settings are now, or null when they are none (custom and not saved). `preferred` is the profile last taken or saved: when two profiles are the same settings it is the one named, as long as the
 * settings still match it. Otherwise the first that matches, in the order of the chooser (Default, the programs, the person's own).
 */
export function currentProfile(now: SettingsValues, usual: Keys, saved: readonly SavedFamily[], preferred: string | null): string | null {
  const matches = (id: string): boolean => { const t = targetOf(id, usual, saved); return t !== null && isProfile(t, now); };
  if (preferred !== null && matches(preferred)) return preferred;
  return [...BUILT_IN_FAMILIES.map((f) => f.id), ...saved.map((f) => f.id)].find(matches) ?? null;
}
/** What a profile saved now holds: every setting of the page, as it is. */
export const restOf = (v: SettingsValues): ProfileRest => { const { keys: _keys, ...rest } = v; return { ...rest, autoConstraints: { ...rest.autoConstraints }, drawing: { ...rest.drawing } }; };
