// Settings profiles (`dec_settings_profiles`, `in_3021` to `in_3023`): what a profile holds, the rows that taking it would change, taking it with rows left out, and which profile the settings are now.
// The page (`ui/settings.ts`) draws the preview and `main.ts` sets the values; what they are asked with is checked here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { settings } from "../src/shared/settings.ts";
import { AUTO_KINDS, KEY_ACTIONS, type Keys } from "../src/interaction/preferences.ts";
import { BUILT_IN_FAMILIES, DEFAULT_FAMILY, familiesFromText, familiesToText, saveFamily, restFromJSON, type SavedFamily } from "../src/interaction/families.ts";
import { PRESETS } from "../src/interaction/presets.ts";
import { currentProfile, isProfile, patchOf, restOf, rowsOf, targetOf, withKeysOf, type SettingsValues } from "../src/interaction/profiles.ts";

const usual = (): Keys => JSON.parse(JSON.stringify(settings.input.keys)) as Keys;
/** the page as the app has it at first: millimetres, decimal, Standard decimals, no constraint made by itself, the usual keys */
const own = (): SettingsValues => ({
  cuts: false, axes: true, speedCheck: true, units: "mm", decimals: null, kind: "decimal", denom: 16, outlines: true, meshOutlines: false, detailed: false, snapSketch: true,
  autoConstraints: Object.fromEntries(AUTO_KINDS.map((k) => [k.id, false])) as SettingsValues["autoConstraints"],
  scrollMode: "auto", panScale: 1, middleButton: "pan", wheelReversed: false, spaceFly: "hold",
  angle: "decimal", mark: "auto", theme: "light", light: false, plain: false, zoomToCursor: true, gridStep: null, step: null, drawing: { size: null, angle: null, textPt: null, linePt: null, style: null }, keys: usual(),
});
const ids = (v: SettingsValues, id: string, saved: SavedFamily[] = [], keysOnly = false): string[] => rowsOf(targetOf(id, usual(), saved)!, v, keysOnly).map((r) => r.id);

test("[in_3022] a CAD program's profile holds its keys and what its line of the table sets, and never the person's units, decimals, format, edge lines, snapping, scrolling or Space", () => {
  for (const f of BUILT_IN_FAMILIES) {
    const t = targetOf(f.id, usual(), [])!;
    assert.deepEqual(Object.keys(t.rest).sort(), ["autoConstraints", "detailed", "middleButton", "wheelReversed"], f.id);
    assert.ok(t.keys, `${f.id} has keys`);
  }
  // a person in inches, with fractions and their own look: taking any program touches none of that
  const mine: SettingsValues = { ...own(), units: "in", kind: "fractional", decimals: 2, outlines: false, snapSketch: false, scrollMode: "zoom", panScale: 0.3, spaceFly: "toggle" };
  for (const f of BUILT_IN_FAMILIES) {
    const rows = ids(mine, f.id);
    for (const never of ["units", "format", "decimals", "outlines", "snapSketch", "scrollMode", "panScale", "spaceFly"]) assert.ok(!rows.includes(never), `${f.id} leaves ${never}`);
  }
});

test("[in_3022] taking a program lists each setting that would change, one row each, and the keys one row for each group of the Keyboard list", () => {
  const rows = rowsOf(targetOf("solidworks", usual(), [])!, own());
  const sw = PRESETS.find((p) => p.id === "solidworks")!;
  for (const k of sw.autoConstraints) assert.ok(rows.some((r) => r.id === `auto:${k}`), k);
  assert.ok(rows.some((r) => r.id === "detailed" && r.from === "Off" && r.to === "On"));
  assert.ok(rows.some((r) => r.id === "middleButton" && r.to === "Rotates"));
  assert.ok(rows.some((r) => r.id === "wheelReversed" && r.to === "Zooms out"));
  const keyRows = rows.filter((r) => r.id.startsWith("keys:"));
  assert.ok(keyRows.length >= 1);
  for (const r of keyRows) { assert.ok(r.detail.length > 0, r.id); assert.ok(r.detail.every((d) => d.includes(" → ")), r.id); }
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length, "a row is listed once");
});

test("[in_3022] nothing is listed that is already so: Default on the app's own settings has no rows, and a program taken in full has none afterwards", () => {
  assert.deepEqual(rowsOf(targetOf(DEFAULT_FAMILY, usual(), [])!, own()), []);
  for (const f of BUILT_IN_FAMILIES) {
    const t = targetOf(f.id, usual(), [])!, now = own();
    const patch = patchOf(t, now, new Set());
    const after: SettingsValues = { ...now, ...patch };
    assert.deepEqual(rowsOf(t, after), [], `${f.id} taken in full leaves nothing to change`);
    assert.ok(isProfile(t, after), f.id);
  }
});

test("[in_3022] a row left out is left as it is: the others are taken, and the settings are then none of the profiles", () => {
  const t = targetOf("fusion", usual(), [])!, now = own();
  const all = rowsOf(t, now).map((r) => r.id);
  assert.ok(all.includes("wheelReversed"));
  const patch = patchOf(t, now, new Set(["wheelReversed"]));
  assert.equal(patch.wheelReversed, undefined, "the wheel is not set");
  assert.ok(patch.keys, "the keys are");
  const after: SettingsValues = { ...now, ...patch };
  assert.equal(after.wheelReversed, false);
  assert.deepEqual(rowsOf(t, after).map((r) => r.id), ["wheelReversed"], "only what was left out is still different");
  assert.equal(currentProfile(after, usual(), [], "fusion"), null, "Fusion with one row left out is Custom");
  // leaving every row out sets nothing at all
  assert.deepEqual(patchOf(t, now, new Set(all)), {});
});

test("[in_3022] one group of keys can be left out: the keys of another group are set and the left-out group keeps its own", () => {
  const t = targetOf("solidworks", usual(), [])!, now = own();
  const groups = rowsOf(t, now).filter((r) => r.id.startsWith("keys:"));
  assert.ok(groups.length >= 2, "more than one group of keys changes");
  const left = groups[0]!.id, group = left.slice(5);
  const after = patchOf(t, now, new Set([left])).keys!;
  // (a key the taken groups give to another action is taken from the left-out one, as setting it by hand does: no two actions share a key; it never gains a key)
  for (const a of KEY_ACTIONS.filter((x) => x.group === group)) assert.ok((after[a.id] ?? []).every((k) => (now.keys[a.id] ?? []).includes(k)), `${a.id} gains no key`);
  assert.ok(KEY_ACTIONS.some((x) => x.group !== group && JSON.stringify(after[x.id]) !== JSON.stringify(now.keys[x.id])), "another group's keys changed");
  // the whole set of the keys, every group taken, is the profile's keys exactly
  assert.deepEqual(patchOf(t, now, new Set()).keys, t.keys);
  // `withKeysOf`: a key the target gives to a taken action is taken from the action that had it, as setting it by hand does
  const target = usual(); target.toolRect = ["shift+q"]; target.toolCircle = [];
  const mine = usual(); mine.toolCircle = ["shift+q"];
  const out = withKeysOf(mine, target, ["toolRect"]);
  assert.deepEqual(out.toolRect, ["shift+q"]);
  assert.deepEqual(out.toolCircle, [], "no two actions share a key");
});

test("[in_3022] the chooser in Keyboard takes the keys of a profile and nothing else", () => {
  const rows = ids(own(), "solidworks", [], true);
  assert.ok(rows.length > 0 && rows.every((r) => r.startsWith("keys:")), rows.join(" "));
  const patch = patchOf(targetOf("solidworks", usual(), [])!, own(), new Set(), true);
  assert.deepEqual(Object.keys(patch), ["keys"]);
});

test("[in_3023] a profile the person saved holds every setting; taking it restores them, units and format included", () => {
  const mine: SettingsValues = { ...own(), units: "in", kind: "feet", denom: 32, decimals: 3, outlines: false, scrollMode: "pan", panScale: 0.5, spaceFly: "toggle", detailed: true };
  const { saved, id } = saveFamily([], "Shop", mine.keys, restOf(mine));
  const t = targetOf(id, usual(), saved)!;
  assert.deepEqual(Object.keys(t.rest).sort(), Object.keys(restOf(mine)).sort());
  const patch = patchOf(t, own(), new Set());
  const after: SettingsValues = { ...own(), ...patch };
  assert.equal(after.units, "in"); assert.equal(after.kind, "feet"); assert.equal(after.denom, 32); assert.equal(after.decimals, 3);
  assert.equal(after.outlines, false); assert.equal(after.scrollMode, "pan"); assert.equal(after.panScale, 0.5); assert.equal(after.spaceFly, "toggle"); assert.equal(after.detailed, true);
  assert.deepEqual(rowsOf(t, after), []);
  assert.equal(currentProfile(after, usual(), saved, null), id);
  // the saved copy is its own: changing what was saved after does not change the profile
  mine.autoConstraints.horizontal = true;
  assert.equal(t.rest.autoConstraints!.horizontal, false);
});

test("[in_3023] a profile saved before the page was widened holds its keys only, and taking it changes nothing else", () => {
  const byHand = usual(); byHand.toolLine = ["alt+shift+l"];
  const { saved, id } = saveFamily([], "Old", byHand);
  assert.equal(saved[0]!.rest, undefined);
  const t = targetOf(id, usual(), saved)!;
  assert.deepEqual(t.rest, {});
  const rows = rowsOf(t, { ...own(), units: "in", detailed: true });
  assert.ok(rows.length > 0 && rows.every((r) => r.id.startsWith("keys:")));
});

test("[in_3022] which profile the settings are is read off them: Default at first, a program once taken, none once anything it holds is changed by hand; the one last taken wins a tie", () => {
  assert.equal(currentProfile(own(), usual(), [], null), DEFAULT_FAMILY);
  for (const f of BUILT_IN_FAMILIES) {
    const after: SettingsValues = { ...own(), ...patchOf(targetOf(f.id, usual(), [])!, own(), new Set()) };
    assert.equal(currentProfile(after, usual(), [], null), f.id, f.id);
    assert.equal(currentProfile({ ...after, wheelReversed: !after.wheelReversed }, usual(), [], null), null, `${f.id} with the wheel changed`);
  }
  // a program's profile does not care about the person's units: it is still taken in inches
  const fusion: SettingsValues = { ...own(), ...patchOf(targetOf("fusion", usual(), [])!, own(), new Set()), units: "in", kind: "fractional" };
  assert.equal(currentProfile(fusion, usual(), [], null), "fusion");
  // two saved profiles that are the same settings: the one last taken is the current one
  const a = saveFamily([], "A", own().keys, restOf(own())), b = saveFamily(a.saved, "B", own().keys, restOf(own()));
  assert.equal(currentProfile(own(), usual(), b.saved, b.id), b.id);
  assert.equal(currentProfile(own(), usual(), b.saved, a.id), a.id);
});

test("[in_3023] what is kept with the browser comes back the same, the other settings of a saved profile included; a field that cannot be read is left out, so it is not changed", () => {
  const mine: SettingsValues = { ...own(), units: "in", kind: "fractional", denom: 8, decimals: 1, panScale: 0.3 };
  const { saved, id } = saveFamily([], "Shop", mine.keys, restOf(mine));
  const read = familiesFromText(familiesToText(saved, id, usual()), usual());
  assert.equal(read.preferred, id);
  assert.deepEqual(read.saved[0]!.rest, saved[0]!.rest);
  // a damaged copy: the unreadable fields go, the readable stay
  const damaged = restFromJSON({ units: "furlongs", kind: "fractional", denom: 7, panScale: -1, autoConstraints: { origin: true }, outlines: false, decimals: 9 });
  assert.deepEqual(damaged, { kind: "fractional", outlines: false });
  assert.equal(restFromJSON(null), undefined);
  assert.equal(restFromJSON({ units: "x" }), undefined);
});
