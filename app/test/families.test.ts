// Key binding families (`dec_key_binding_families`, `in_2707`): Default, each CAD program and the person's own saved sets; which one the keys are now, the name a set to be saved starts with, and
// what is kept with the browser. The page (`ui/settings.ts`) asks and draws; what it asks with is checked here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BUILT_IN_FAMILIES, DEFAULT_FAMILY, CUSTOM_LABEL, familyOfPreset, familySettings, familySettingsChanges, type FamilySettings, sameKeys, familyKeys, familyLabel, currentFamily, nextFamilyName, familyNameProblem, saveFamily, renameFamily, deleteFamily, familiesToText, familiesFromText, type SavedFamily } from "../src/interaction/families.ts";
import { PRESETS } from "../src/interaction/presets.ts";
import { AUTO_KINDS, presetKeys, rebind, type Keys } from "../src/interaction/preferences.ts";
import { settings } from "../src/shared/settings.ts";
import { LAYER } from "../src/shared/style.ts";

const usual = (): Keys => JSON.parse(JSON.stringify(settings.input.keys)) as Keys;
/** keys changed by hand: a key no family gives its action */
const byHand = (): Keys => rebind(usual(), "toolLine", 1, "alt+shift+l").keys;

test("[in_2707] the families the app has are Default, then each CAD program the presets know, in the presets' order", () => {
  assert.deepEqual(BUILT_IN_FAMILIES.map((f) => f.label), ["Default", "SolidWorks", "Fusion 360", "Onshape"]);
  assert.equal(BUILT_IN_FAMILIES[0]!.id, DEFAULT_FAMILY);
  assert.equal(BUILT_IN_FAMILIES[0]!.preset, "none", "Default is the line of the app's own settings");
  for (const p of PRESETS) assert.equal(BUILT_IN_FAMILIES.filter((f) => f.preset === p.id).length, 1, `${p.id} is one family`);
  assert.equal(familyOfPreset("none"), DEFAULT_FAMILY);
  assert.equal(familyOfPreset("fusion"), "fusion");
  assert.equal(new Set(BUILT_IN_FAMILIES.map((f) => f.id)).size, BUILT_IN_FAMILIES.length);
});

test("[in_2707] a family's keys: Default is the app's usual keys, a program's are its preset's, a saved one's are the keys as they were saved", () => {
  assert.ok(sameKeys(familyKeys(DEFAULT_FAMILY, usual(), [])!, usual()));
  for (const f of BUILT_IN_FAMILIES) assert.deepEqual(familyKeys(f.id, usual(), []), presetKeys(usual(), PRESETS.find((p) => p.id === f.preset)!), f.id);
  const { saved, id } = saveFamily([], "Mine", byHand());
  assert.deepEqual(familyKeys(id, usual(), saved), byHand());
  assert.equal(familyKeys("nothing", usual(), saved), null);
  // the copy is the family's own: changing what was given back does not change the family
  familyKeys(id, usual(), saved)!.toolLine!.length = 0;
  assert.deepEqual(familyKeys(id, usual(), saved), byHand());
});

test("[in_2707] the same keys in another order are the same family; one key more or less is not", () => {
  const a = usual(), b = usual();
  b.redo = [...b.redo!].reverse();
  assert.ok(sameKeys(a, b));
  assert.ok(!sameKeys(a, byHand()));
  const fewer = usual(); fewer.toolLine = [];
  assert.ok(!sameKeys(a, fewer));
});

test("[in_2707] which family is current is read off the keys: Default at first, a program's after its keys are taken, none (custom, not saved) once a key is changed by hand", () => {
  assert.equal(currentFamily(usual(), usual(), [], null), DEFAULT_FAMILY);
  // each program's keys differ from Default's and from each other's, so each is told apart by its keys alone
  for (const f of BUILT_IN_FAMILIES) assert.equal(currentFamily(familyKeys(f.id, usual(), [])!, usual(), [], null), f.id, f.id);
  assert.equal(currentFamily(byHand(), usual(), [], null), null);
  assert.equal(currentFamily(byHand(), usual(), [], "fusion"), null, "the family last taken is not the current one once its keys are changed");
  assert.equal(CUSTOM_LABEL, "Custom (not saved)");
  // saved, the changed keys are a family; changed back by hand, they are Default's again
  const { saved, id } = saveFamily([], "Mine", byHand());
  assert.equal(currentFamily(byHand(), usual(), saved, null), id);
  assert.equal(currentFamily(usual(), usual(), saved, id), DEFAULT_FAMILY);
});

test("[in_2707] two families with the same keys: the one last taken or saved is the one named", () => {
  const fusion = familyKeys("fusion", usual(), [])!;
  const { saved, id } = saveFamily([], "My Fusion", fusion);
  assert.equal(currentFamily(fusion, usual(), saved, id), id);
  assert.equal(currentFamily(fusion, usual(), saved, "fusion"), "fusion");
  assert.equal(currentFamily(fusion, usual(), saved, null), "fusion", "with neither taken, the first in the chooser's order");
});

test("[in_2707] the name already filled in is Custom Settings 1, then the next number no saved family has", () => {
  assert.equal(nextFamilyName([]), "Custom Settings 1");
  let saved: SavedFamily[] = saveFamily([], "Custom Settings 1", byHand()).saved;
  assert.equal(nextFamilyName(saved), "Custom Settings 2");
  saved = saveFamily(saved, "custom  settings 2", byHand()).saved;
  assert.equal(nextFamilyName(saved), "Custom Settings 3", "capitals and spaces do not make another name");
  saved = saveFamily(saved, "Custom Settings 4", byHand()).saved;
  assert.equal(nextFamilyName(saved), "Custom Settings 3", "the first free number");
  assert.equal(nextFamilyName(deleteFamily(saved, saved[0]!.id)), "Custom Settings 1", "a deleted family's number is free again");
});

test("[in_2707] a name is refused with a reason: empty, too long, one the app uses, or one another saved family has; a family being renamed may keep its own", () => {
  const { saved, id } = saveFamily([], "Mine", byHand());
  assert.equal(familyNameProblem("Workshop", saved), null);
  assert.match(familyNameProblem("   ", saved)!, /Type a name/);
  assert.match(familyNameProblem("x".repeat(settings.input.familyNameMax + 1), saved)!, /too long/);
  assert.equal(familyNameProblem("x".repeat(settings.input.familyNameMax), saved), null);
  for (const taken of ["Default", "default", "Fusion 360", "SolidWorks", "Onshape", CUSTOM_LABEL]) assert.match(familyNameProblem(taken, saved)!, /the app uses/, taken);
  assert.match(familyNameProblem(" mine ", saved)!, /already a family/);
  assert.equal(familyNameProblem("Mine", saved, id), null);
  assert.equal(familyNameProblem(nextFamilyName(saved), saved), null, "the name filled in can always be saved as it is");
});

test("[in_2707] saving, renaming and deleting: the saved family is last in the list with its own id, the name is tidied, and the others are untouched", () => {
  const one = saveFamily([], "  First   set ", byHand());
  assert.equal(one.saved[0]!.name, "First set");
  const two = saveFamily(one.saved, "Second", usual());
  assert.deepEqual(two.saved.map((f) => f.name), ["First set", "Second"]);
  assert.notEqual(two.id, one.id);
  assert.ok(!BUILT_IN_FAMILIES.some((f) => f.id === one.id || f.id === two.id), "an id of the person's own is never one of the app's");
  assert.equal(one.saved.length, 1, "the list given is not changed");
  const renamed = renameFamily(two.saved, one.id, " Bench ");
  assert.deepEqual(renamed.map((f) => f.name), ["Bench", "Second"]);
  assert.equal(familyLabel(one.id, renamed), "Bench");
  assert.deepEqual(familyKeys(one.id, usual(), renamed), byHand(), "a rename keeps the keys");
  const left = deleteFamily(renamed, one.id);
  assert.deepEqual(left.map((f) => f.id), [two.id]);
  assert.equal(familyLabel(one.id, left), null);
  // a new family after a delete does not take the id of one that is still there
  assert.notEqual(saveFamily(left, "Third", usual()).id, two.id);
  assert.equal(familyLabel("fusion", left), "Fusion 360");
});

test("[in_2707] what is kept with the browser comes back the same: the saved families, their keys and the family last taken; a text that cannot be read is no saved family", () => {
  const one = saveFamily([], "Mine", byHand());
  const two = saveFamily(one.saved, "Like Onshape", familyKeys("onshape", usual(), [])!);
  const back = familiesFromText(familiesToText(two.saved, two.id, usual()), usual());
  assert.deepEqual(back.saved.map((f) => [f.id, f.name]), two.saved.map((f) => [f.id, f.name]));
  for (const f of two.saved) assert.ok(sameKeys(familyKeys(f.id, usual(), back.saved)!, f.keys), f.name);
  assert.equal(back.preferred, two.id);
  assert.equal(familiesFromText(familiesToText(two.saved, "solidworks", usual()), usual()).preferred, "solidworks");
  assert.deepEqual(familiesFromText(null, usual()), { saved: [], preferred: null });
  assert.deepEqual(familiesFromText("not json", usual()), { saved: [], preferred: null });
  // what is not a family is left out: no name, an id of the app's own, an id twice; a family last taken that is not there is forgotten
  const odd = JSON.stringify({ current: "gone", families: [{ id: "own1", name: " " }, { id: "fusion", name: "Mine" }, { id: "own2", name: "A", keys: {} }, { id: "own2", name: "B", keys: {} }, null, 5] });
  const read = familiesFromText(odd, usual());
  assert.deepEqual(read.saved.map((f) => f.name), ["A"]);
  assert.ok(sameKeys(read.saved[0]!.keys, usual()), "a family kept with no changed key is the usual keys");
  assert.equal(read.preferred, null);
});

test("[in_2707] the question stands over the Settings page", () => {
  assert.ok(Number(LAYER.pageQuestion) > Number(LAYER.page));
});

// ---- after review: a family is keys only; its line's other settings are offered, named one by one, and never taken with it ----
/** the other settings as the app has them at first: no constraint made automatically, the simple display, the middle button pans, the wheel forward zooms in */
const appsOwn = (): FamilySettings => familySettings(DEFAULT_FAMILY)!;

test("[in_2707] the settings that go with a family of the app's own are its line of the presets' table; a saved family has none, it holds keys only", () => {
  for (const f of BUILT_IN_FAMILIES) {
    const p = PRESETS.find((x) => x.id === f.preset)!, s = familySettings(f.id)!;
    assert.deepEqual(AUTO_KINDS.filter((k) => s.autoConstraints[k.id]).map((k) => k.id).sort(), [...p.autoConstraints].sort(), f.id);
    assert.equal(Object.keys(s.autoConstraints).length, AUTO_KINDS.length, "every kind is said, on or off");
    assert.deepEqual([s.detailed, s.middleButton, s.wheelReversed], [p.detailed, p.middleButton, p.wheelReversed], f.id);
  }
  const { saved, id } = saveFamily([], "Mine", byHand());
  assert.equal(familySettings(id), null);
  assert.equal(familySettings("nothing"), null);
  assert.deepEqual(Object.keys(saved[0]!).sort(), ["id", "keys", "name"], "a saved family is a name and keys");
});

test("[in_2707] what a family's other settings would change is named row by row before anything is set, and nothing is offered when they are the family's already", () => {
  // settings that are the family's already: nothing to offer
  for (const f of BUILT_IN_FAMILIES) assert.deepEqual(familySettingsChanges(f.id, familySettings(f.id)!), [], f.id);
  // from the app's own to SolidWorks: each row of the page that differs is one line, in the row's words
  const sw = PRESETS.find((p) => p.id === "solidworks")!;
  const lines = familySettingsChanges("solidworks", appsOwn());
  const label = (id: string): string => AUTO_KINDS.find((k) => k.id === id)!.label;
  assert.equal(lines[0], `Constraints made automatically, switched on: ${AUTO_KINDS.filter((k) => sw.autoConstraints.includes(k.id)).map((k) => k.label).join(", ")}`);
  assert.ok(lines.includes("Detailed display: On") && lines.includes("Middle button drag: Rotates") && lines.includes("Wheel forward: Zooms out"), lines.join(" | "));
  assert.equal(lines.length, 4);
  // a person with the usual keys who set their own switches and display: Default would replace exactly those, and says which (the reviewer's case; before, a press on Default replaced them unasked)
  const own: FamilySettings = { ...appsOwn(), autoConstraints: { ...appsOwn().autoConstraints, horizontal: true, tangent: true }, detailed: true };
  assert.deepEqual(familySettingsChanges(DEFAULT_FAMILY, own), [`Constraints made automatically, switched off: ${label("horizontal")}, ${label("tangent")}`, "Detailed display: Off"]);
  // kinds that go on and kinds that go off are said apart
  const mixed = familySettingsChanges("fusion", { ...familySettings("fusion")!, autoConstraints: { ...appsOwn().autoConstraints, tangent: true } });
  assert.equal(mixed.length, 2);
  assert.match(mixed[0]!, /switched on: /);
  assert.equal(mixed[1], `Constraints made automatically, switched off: ${label("tangent")}`);
  // a family the person saved changes no other setting
  const { saved, id } = saveFamily([], "Mine", byHand());
  assert.equal(saved.length, 1);
  assert.deepEqual(familySettingsChanges(id, own), []);
});

test("[in_2707] taking a family and its other settings are two things: the settings given back are a copy, and reading them changes nothing of the app's", () => {
  const before = JSON.stringify(settings.sketch.autoConstraints);
  const s = familySettings("solidworks")!;
  s.autoConstraints.horizontal = false; s.detailed = false;
  assert.equal(familySettings("solidworks")!.autoConstraints.horizontal, true);
  assert.equal(familySettings("solidworks")!.detailed, true);
  assert.equal(JSON.stringify(settings.sketch.autoConstraints), before);
});
