// The keys on a drawing's sheet (`dec_drawings`, `in_2739`): one system with the model's. What each action of the Keyboard list comes to on a sheet, the sheet's tools as keyboard actions with no key at
// first, the clash rule, and the windows the sheet's keys stand down for. Pure: what the page (`main.ts`, `drawingKeys`, `runFromKey`) does with these is not run here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { KEY_ACTIONS, KEY_GROUPS, KEY_GROUP_NOTES, KEY_LEFT_OUT, KEY_OWN, rebind, takenBy } from "../src/interaction/preferences.ts";
import { ON_SHEET, sheetKeyPlan, sheetKeysStandDown, isListKey, listKeyPlan } from "../src/interaction/sheetkeys.ts";
import { FLY_ACTIONS, keyAction } from "../src/interaction/keymap.ts";
import { keyIntents } from "../src/interaction/input/keys.ts";
import { settings } from "../src/shared/settings.ts";
import { otherContext } from "../src/interaction/context.ts";
import { RING_SCALES, drawingRing, nextRingScale, ringChoice, sheetToolWhy, staleBarBottom } from "../src/interaction/drawingtools.ts";
import { newDrawing } from "../src/operation/drawing.ts";
import type { Drawing } from "../src/operation/drawing.ts";

const none = { shift: false, ctrl: false, alt: false };
const sheet = (views: { id: string; scale: number; hidden?: boolean }[]): Drawing => ({ ...newDrawing("d1", "Drawing 1", false), views: views.map((v) => ({ hidden: false, ...v })) }) as unknown as Drawing;
const SHEET_TOOLS = ["sheetNote", "sheetViews", "sheetScaleFit", "sheetScaleTool", "sheetScaleNext", "sheetHidden", "sheetNew", "sheetExplode"];

test("[in_2739] the sheet's tools are keyboard actions of a group of their own, with no key at first, and none of the sheet's ring is left out", () => {
  assert.ok(KEY_GROUPS.includes("Drawing"));
  assert.deepEqual(KEY_ACTIONS.filter((a) => a.group === "Drawing").map((a) => a.id), SHEET_TOOLS);
  for (const id of SHEET_TOOLS) {
    const a = KEY_ACTIONS.find((x) => x.id === id)!;
    assert.ok(a.run?.startsWith("drawing:"), `${id} runs an item of the sheet's ring`);
    assert.equal(settings.input.keys[id], undefined, `${id} has no key until the person gives one (in_2704)`);
  }
  assert.ok((KEY_GROUP_NOTES["Drawing"] ?? "").length > 20, "the page says where these act");
  // (`in_2748`: the sheet's settings and the pages only open the Drawings window at the sheet or the pages, and are named as left out; every other item of the ring has an action)
  assert.deepEqual(KEY_LEFT_OUT.map((x) => x.id ?? x.under ?? "").filter((id) => id.startsWith("drawing:")).sort(), ["drawing:pages", "drawing:sheet", "drawing:tol"]); // (and the tolerance bubbles that stand together, `in_3125`)
  // every bubble of the sheet's ring, in each of its states, has an action: a row of its own, or one of the keys' own
  const runs = new Set(KEY_ACTIONS.filter((a) => a.run !== undefined).map((a) => a.run!));
  const leaves: string[] = [];
  const walk = (items: readonly { id: string; children?: readonly unknown[] }[]): void => { for (const it of items) { if (it.children) walk(it.children as never); else leaves.push(it.id); } };
  walk(drawingRing(null, null, null)); walk(drawingRing(sheet([{ id: "v1", scale: 1 }]), "v1", null, "dm1"));
  // (the ratios of the Scale ring are gone: the Scale tool is one bubble, `in_2768`; so there are 11 leaves, not 14)
  assert.ok(leaves.length >= 11);
  // (`in_2748`: the sheet's settings and the pages only open the Drawings window, and are named as left out)
  const leftOut = new Set(KEY_LEFT_OUT.map((x) => x.id));
  const leftUnder = KEY_LEFT_OUT.flatMap((x) => (x.under ? [x.under] : [])); // (the tolerance bubbles are left out as a set, `in_3125`)
  for (const id of leaves) assert.ok(runs.has(id) || id in KEY_OWN || leftOut.has(id) || leftUnder.some((u) => id.startsWith(`${u}:`)), `${id} has a keyboard action, or is named as left out`);
});

test("[in_2739] every action of the Keyboard list is decided for a sheet: it acts there, or its key says that it is for the 3D model; the flying is neither", () => {
  for (const id of Object.keys(ON_SHEET)) assert.ok(KEY_ACTIONS.some((a) => a.id === id), `${id} is a row of the Keyboard list`);
  for (const a of KEY_ACTIONS) {
    const plan = sheetKeyPlan(a.id);
    if (a.id in ON_SHEET) assert.ok(plan && plan.kind !== "say", `${a.id} acts on a sheet`);
    else assert.deepEqual(plan, { kind: "say", text: `${a.label}: ${otherContext("model")}` }, `${a.id} is the model's, and says so`);
  }
  // the keys that serve both places
  assert.deepEqual(sheetKeyPlan("save"), { kind: "own", what: "save" });
  assert.deepEqual(sheetKeyPlan("open"), { kind: "own", what: "browse" }, "Ctrl+O stays the file picker");
  assert.deepEqual(sheetKeyPlan("projects"), { kind: "run", id: "import" });
  assert.deepEqual(sheetKeyPlan("settings"), { kind: "run", id: "settingspage" });
  assert.deepEqual(sheetKeyPlan("backupAll"), { kind: "run", id: "backupall" });
  assert.deepEqual(sheetKeyPlan("drawings"), { kind: "run", id: "drawings" });
  assert.deepEqual(sheetKeyPlan("dimension"), { kind: "own", what: "measure" });
  assert.deepEqual(sheetKeyPlan("fitAll"), { kind: "own", what: "fit" });
  assert.deepEqual(sheetKeyPlan("ring"), { kind: "own", what: "ring" });
  for (const id of SHEET_TOOLS) assert.deepEqual(sheetKeyPlan(id), { kind: "run", id: KEY_ACTIONS.find((a) => a.id === id)!.run });
  // a model tool does not act on a sheet, and is not swallowed without a word
  for (const id of ["extrude", "toolRect", "copy", "selectAll", "home", "lookX", "viewFront", "viewIsometric", "wireframe", "laserCut", "tutorial", "parameters", "measure"]) assert.equal(sheetKeyPlan(id)?.kind, "say", id);
  assert.match((sheetKeyPlan("extrude") as { text: string }).text, /^Push pull: this is for the 3D model/);
  // the flying is asked only in game mode: on a sheet its keys are never an action (D is Dimension)
  for (const id of FLY_ACTIONS) assert.ok(!(id in ON_SHEET));
  assert.equal(keyAction("d", none, settings.input.keys), "dimension");
  assert.equal(keyAction("w", none, settings.input.keys), null);
  assert.equal(sheetKeyPlan(null), null);
  assert.equal(sheetKeyPlan("nothing"), null);
  // the usual keys: Ctrl+S and Ctrl+O on a sheet
  assert.deepEqual(sheetKeyPlan(keyAction("s", { ...none, ctrl: true }, settings.input.keys)), { kind: "own", what: "save" });
  assert.deepEqual(sheetKeyPlan(keyAction("o", { ...none, ctrl: true }, settings.input.keys)), { kind: "own", what: "browse" });
});

test("[in_2739] a key set on a sheet tool runs its ring item, from the model's keys too (where the page says it is for a drawing)", () => {
  for (const id of SHEET_TOOLS) {
    const run = KEY_ACTIONS.find((a) => a.id === id)!.run!;
    const keys = { ...settings.input.keys, [id]: ["k"] };
    assert.deepEqual(keyIntents({ kind: "key", key: "k", down: true, mods: none, t: 0 }, { ...settings.input, keys }), [{ type: "runAction", id: run, key: true }]);
    assert.deepEqual(sheetKeyPlan(keyAction("k", none, keys)), { kind: "run", id: run });
  }
});

test("[in_2739] a key is one action's on a sheet and in the model alike: a key set on a sheet tool is taken from the model's action that had it (the AI's choice)", () => {
  const keys = JSON.parse(JSON.stringify(settings.input.keys)) as Record<string, string[]>;
  const e = keys.extrude![0]!;
  assert.equal(takenBy(keys, e, "sheetNote"), "extrude");
  const r = rebind(keys, "sheetNote", 0, e);
  assert.equal(r.tookFrom, "extrude");
  assert.ok(!r.keys.extrude!.includes(e));
  assert.deepEqual(r.keys.sheetNote, [e]);
  assert.equal(keyAction(e, none, r.keys), "sheetNote");
});

test("[in_2739] a sheet tool's key says why when the sheet has not what the tool needs", () => {
  const empty = sheet([]), one = sheet([{ id: "v1", scale: 1 }]);
  assert.equal(sheetToolWhy("drawing:new", null, null), null);
  assert.equal(sheetToolWhy("drawing:new", one, null), null);
  for (const id of ["drawing:note", "drawing:views", "drawing:hidden", "drawing:scale:fit", "drawing:scale:next", "drawing:dimension"]) assert.match(sheetToolWhy(id, null, null) ?? "", /no drawing/, id);
  assert.equal(sheetToolWhy("drawing:note", empty, null), null);
  assert.equal(sheetToolWhy("drawing:views", empty, null), null);
  for (const id of ["drawing:hidden", "drawing:scale:fit", "drawing:scale:next", "drawing:dimension"]) assert.match(sheetToolWhy(id, empty, null) ?? "", /no view/, id);
  assert.equal(sheetToolWhy("drawing:hidden", one, null), null);
  assert.equal(sheetToolWhy("drawing:scale:fit", one, null), null);
  assert.equal(sheetToolWhy("drawing:dimension", one, null), null);
  assert.match(sheetToolWhy("drawing:scale:next", one, null) ?? "", /select a view/);
  assert.match(sheetToolWhy("drawing:scale:next", one, "gone") ?? "", /select a view/);
  assert.equal(sheetToolWhy("drawing:scale:next", one, "v1"), null);
});

test("[in_2739] Scale: next steps the view selected through the ring's ratios, and after the largest comes the smallest", () => {
  assert.equal(nextRingScale(1), 2);
  assert.equal(nextRingScale(0.5), 1);
  assert.equal(nextRingScale(10), RING_SCALES[0]);
  assert.equal(nextRingScale(3), 5, "a scale typed in the panel goes to the next larger of the ring");
  let s = RING_SCALES[0]!;
  const seen = [s];
  for (let i = 1; i < RING_SCALES.length; i++) { s = nextRingScale(s); seen.push(s); }
  assert.deepEqual(seen, [...RING_SCALES]);
  const d = sheet([{ id: "v1", scale: 1 }, { id: "v2", scale: 0.5 }]);
  assert.deepEqual(ringChoice("drawing:scale:next", d, "v2"), { kind: "action", action: { kind: "scale", view: "v2", scale: 1 } });
  assert.equal(ringChoice("drawing:scale:next", d, null), null);
  // the ring's own bubbles as they were
  assert.deepEqual(ringChoice("drawing:scale:2", d, "v1"), { kind: "action", action: { kind: "scale", view: "v1", scale: 2 } });
  assert.deepEqual(ringChoice("drawing:scale:fit", d, "v1"), { kind: "action", action: { kind: "refit" } });
});

test("[in_2739] the sheet's keys stand down behind a question, the Save window, the Settings page and the Add views window; a list open over the sheet keeps only its own keys", () => {
  const shut = { dialog: false, save: false, settings: false };
  assert.equal(sheetKeysStandDown(shut), false);
  for (const k of ["dialog", "save", "settings"] as const) assert.equal(sheetKeysStandDown({ ...shut, [k]: true }), true, k);
  for (const k of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Escape", "Tab"]) assert.ok(isListKey(k), k);
  for (const k of ["d", "e", "Delete", "Backspace", "z", " ", "Shift"]) assert.ok(!isListKey(k), k);
});

test("[in_2739] a list open over a sheet is worked by its own keys and none of them is left for the model: the ⋯ list steps by Up and Down only, the ring by all four arrows, Enter chooses, Esc closes, Tab is nothing", () => {
  for (const list of ["menu", "ring"] as const) {
    assert.deepEqual(listKeyPlan("ArrowDown", list), { kind: "step", dir: 1 }, list);
    assert.deepEqual(listKeyPlan("ArrowUp", list), { kind: "step", dir: -1 }, list);
    assert.deepEqual(listKeyPlan("Enter", list), { kind: "choose" }, list);
    assert.deepEqual(listKeyPlan("Escape", list), { kind: "close" }, list);
    assert.deepEqual(listKeyPlan("Tab", list), { kind: "none" }, list);
    assert.deepEqual(listKeyPlan("d", list), { kind: "none" }, list);
  }
  assert.deepEqual(listKeyPlan("ArrowRight", "ring"), { kind: "step", dir: 1 });
  assert.deepEqual(listKeyPlan("ArrowLeft", "ring"), { kind: "step", dir: -1 });
  assert.deepEqual(listKeyPlan("ArrowRight", "menu"), { kind: "none" });
  assert.deepEqual(listKeyPlan("ArrowLeft", "menu"), { kind: "none" });
});

test("the Update drawing bar stands above the bottom line and the Undo and Redo buttons, not under them (`in_2740`)", () => {
  // (a window 900 high: the bottom line begins at 852, the round buttons at 800. The bar's bottom edge is then 12 above 800; at 12 from the bottom, as it was, it lay from 846 to 888, under the line)
  assert.equal(staleBarBottom(900, [852, 800]), 112);
  assert.equal(staleBarBottom(900, [852, null]), 60, "no round buttons placed yet: above the bottom line");
  assert.equal(staleBarBottom(900, [804, 800]), 112, "a bottom line grown taller with its words: still above whichever begins higher");
  assert.equal(staleBarBottom(900, [null, undefined]), 12, "nothing over the bottom of the window: the gap alone");
  assert.equal(staleBarBottom(900, [950]), 12, "something below the window is not over it");
});
