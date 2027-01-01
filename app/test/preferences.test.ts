// The settings page's logic and the menu keeping every icon (`in_661`, `dec_settings_page`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chordOf, specText, rebind, unbind, takenBy, sharedWith, keysToText, keysFromText, flyingGivenBack, presetKeys, KEY_ACTIONS, KEY_OWN, KEY_LEFT_OUT } from "../src/interaction/preferences.ts";
import { PRESETS } from "../src/interaction/presets.ts";
import { settings } from "../src/shared/settings.ts";
import { keyIntents } from "../src/interaction/input/keys.ts";
import { keyAction } from "../src/interaction/keymap.ts";
import { STANDARD_VIEWS, standardView, homeCamera, offsetOf, basis } from "../src/interaction/camera.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { createSession } from "../src/interaction/session.ts";
import { ringItemsNow } from "../src/interaction/control/pointer.ts";
import { appRows, settingsRows, fabricateRows, openRows } from "../src/interaction/appmenu.ts";
import { drawingRing } from "../src/interaction/drawingtools.ts";
import { newDrawing } from "../src/operation/drawing.ts";
import type { Drawing } from "../src/operation/drawing.ts";

/** the ring of a drawing's sheet in each of its states (`dec_drawings`): with no drawing open, and with a view and a dimension selected (every bubble it can have) */
const sheetRings = () => { const d = { ...newDrawing("d1", "Drawing 1", false), views: [{ id: "v1", hidden: false }] } as unknown as Drawing; return [...drawingRing(null, null, null), ...drawingRing(d, "v1", null, "dm1")]; };
import { kernel } from "../src/compiler/kernel/index.ts";

const usual = () => JSON.parse(JSON.stringify(settings.input.keys)) as Record<string, string[]>;
const none = { shift: false, ctrl: false, alt: false };

test("a key press becomes a binding, and a key kept for typing is refused with a reason", () => {
  assert.deepEqual(chordOf("z", { ...none, ctrl: true, shift: true }), { ok: true, spec: "mod+shift+z" });
  assert.deepEqual(chordOf("R", { ...none, shift: true }), { ok: true, spec: "shift+r" });
  for (const k of ["5", ".", "-", "Tab", "Enter", "ArrowUp", " ", "Shift", "Control"]) assert.equal(chordOf(k, none).ok, false, k);
  for (const k of ["w", "a", "s", "d"]) assert.deepEqual(chordOf(k, none), { ok: true, spec: k }, `${k} is a key like the others now (\`dec_game_mode_hold_space\`, \`in_2698\`)`);
  assert.equal(chordOf("w", { ...none, ctrl: true }).ok, true);
  assert.equal(specText("mod+shift+z"), "Ctrl+Shift+Z");
  assert.equal(specText("escape"), "Esc");
});

test("every action the keyboard starts is on the page, with the usual keys on the ones that have them", () => {
  const ids = KEY_ACTIONS.map((a) => a.id);
  for (const a of Object.keys(settings.input.keys)) assert.ok(ids.includes(a), `${a} is listed`);
  assert.equal(new Set(ids).size, ids.length);
  // the keys that fly the view in game mode are set on the page as the others are (`dec_game_mode_hold_space`, `in_2698`)
  for (const [a, k] of [["flyForward", "w"], ["flyBack", "s"], ["flyLeft", "a"], ["flyRight", "d"]] as const) {
    assert.ok(ids.includes(a), `${a} is listed`);
    assert.deepEqual(settings.input.keys[a], [k]);
  }
  // Dimension is D (`in_2702`): the one usual key that is on two rows, Fly right's and Dimension's. Within a side (the Game mode actions, and all the others) no key is on two rows.
  assert.deepEqual(settings.input.keys.dimension, ["d"]);
  for (const fly of [true, false]) {
    const all = Object.entries(settings.input.keys).filter(([a]) => /^fly/.test(a) === fly).flatMap(([, l]) => l);
    assert.equal(new Set(all).size, all.length, `no key twice among the ${fly ? "Game mode" : "other"} actions`);
  }
});

test("a binding set on the page works as a key: Q starts the rectangle tool; the old key stops", () => {
  const { keys } = rebind(usual(), "toolRect", 0, "q"); // (a key that is not the usual one: R is the rectangle's own since `in_2661`)
  const press = (key: string, ctrl = false) => keyIntents({ kind: "key", key, down: true, mods: { shift: false, ctrl, alt: false }, t: 0 }, { ...settings.input, keys });
  assert.deepEqual(press("q"), [{ type: "begin", name: "rect" }]);
  assert.deepEqual(press("r"), [], "the usual R no longer starts it");
  assert.deepEqual(press("z", true), [{ type: "undo" }]);
  const moved = rebind(keys, "undo", 0, "u").keys;
  const press2 = (key: string, ctrl = false) => keyIntents({ kind: "key", key, down: true, mods: { shift: false, ctrl, alt: false }, t: 0 }, { ...settings.input, keys: moved });
  assert.deepEqual(press2("u"), [{ type: "undo" }]);
  assert.deepEqual(press2("z", true), [], "the old Ctrl+Z no longer undoes");
});

test("a sign that is no key of anything, pressed while a number is typed, is told on as typed, so the box can refuse it in words; with no number typed it is nothing (`view-03`, `in_4151`)", () => {
  const press = (key: string, typing: boolean, ctrl = false) => keyIntents({ kind: "key", key, down: true, mods: { shift: false, ctrl, alt: false }, t: 0 }, settings.input, typing);
  assert.deepEqual(press(";", true), [{ type: "typed", key: ";", shift: false }]);
  assert.deepEqual(press(";", false), []);
  assert.deepEqual(press(";", true, true), [], "not with Ctrl");
  assert.deepEqual(press("z", true, true), [{ type: "undo" }], "a key of an action is still the action's");
});

test("a key another action has is moved to the new one, and said so; remove and add work", () => {
  const k = usual();
  assert.equal(takenBy(k, "mod+z", "redo"), "undo");
  const r = rebind(k, "redo", 2, "mod+z");
  assert.equal(r.tookFrom, "undo");
  assert.deepEqual(r.keys.undo, []);
  assert.ok(r.keys.redo!.includes("mod+z"));
  assert.deepEqual(unbind(k, "redo", 0).redo, ["mod+y"]);
  assert.equal(rebind(k, "save", 5, "mod+s").keys.save!.length, 1, "the same key twice is one");
});

test("only the changed bindings are kept, read back over the usual ones, and rubbish is ignored", () => {
  const u = usual();
  assert.equal(keysToText(u, u), "{}", "nothing changed: nothing kept");
  const changed = rebind(u, "toolRect", 0, "q").keys; // (not the usual R, `in_2661`: the usual key set again is no change)
  const text = keysToText(changed, u);
  assert.deepEqual(JSON.parse(text), { toolRect: ["q"] });
  assert.deepEqual(keysFromText(text, u).toolRect, ["q"]);
  assert.deepEqual(keysFromText(text, u).undo, ["mod+z"]);
  assert.deepEqual(keysFromText("{{not json", u), u);
  assert.deepEqual(keysFromText(JSON.stringify({ nonsense: ["x"], undo: [3] }), u), u);
});

test("a Game mode key and another action's key are two sides: D set on either takes nothing from the other, and within a side a key is still one action's (`in_2702`, `dec_game_mode_hold_space` point 8)", () => {
  const k = usual();
  assert.equal(takenBy(k, "d", "dimension"), null, "Dimension's D is not taken from Fly right");
  assert.equal(takenBy(k, "d", "flyRight"), null, "nor Fly right's from Dimension");
  assert.equal(sharedWith(k, "d", "dimension"), "flyRight", "the page says the key is both");
  assert.equal(sharedWith(k, "d", "flyRight"), "dimension");
  assert.equal(sharedWith(k, "w", "flyForward"), null, "W is the flying's alone");
  assert.equal(sharedWith(k, "m", "move"), null);
  // a flying key set on a tool: the flying keeps it
  const a = rebind(k, "toolLine", 1, "w");
  assert.equal(a.tookFrom, null);
  assert.deepEqual(a.keys.toolLine, ["l", "w"]);
  assert.deepEqual(a.keys.flyForward, ["w"]);
  assert.equal(sharedWith(a.keys, "w", "toolLine"), "flyForward");
  // a tool's key set on a flying: the tool keeps it
  const b = rebind(k, "flyForward", 0, "e");
  assert.equal(b.tookFrom, null);
  assert.deepEqual(b.keys.flyForward, ["e"]);
  assert.deepEqual(b.keys.extrude, ["e"]);
  // within the Game mode side a key is taken as before
  const c = rebind(k, "flyLeft", 0, "d");
  assert.equal(c.tookFrom, "flyRight");
  assert.deepEqual(c.keys.flyRight, []);
  assert.deepEqual(c.keys.flyLeft, ["d"]);
  assert.deepEqual(c.keys.dimension, ["d"], "Dimension, on the other side, is not touched");
  // and within the other side: D set on Move is taken from Dimension, not from Fly right
  const d = rebind(k, "move", 1, "d");
  assert.equal(d.tookFrom, "dimension");
  assert.deepEqual(d.keys.dimension, []);
  assert.deepEqual(d.keys.flyRight, ["d"]);
  // the key works as set: outside game mode D begins Dimension, and a flying action is never what a key press starts there
  const press = (key: string, keys: Record<string, string[]>) => keyIntents({ kind: "key", key, down: true, mods: none, t: 0 }, { ...settings.input, keys });
  assert.deepEqual(press("d", k), [{ type: "begin", name: "dimension" }]);
  assert.deepEqual(press("w", a.keys), [{ type: "begin", name: "line" }]);
  assert.deepEqual(press("d", d.keys), [{ type: "begin", name: "move" }]);
  assert.deepEqual(press("a", k), [], "A is only a flying key: nothing outside game mode");
});

test("kept keys from before `in_2702` are mended: a usual key the person had set elsewhere stays theirs, and a flying left with no key gets its usual one back when another side's action has it", () => {
  const u = usual();
  // D given to Dimension by hand before `in_2702` took it from Fly right: both have it now, and nothing differs from the usual any more
  const old = keysFromText(JSON.stringify({ flyRight: [], dimension: ["d"] }), u);
  assert.deepEqual(old.flyRight, [], "read as kept");
  const mended = flyingGivenBack(old, u);
  assert.deepEqual(mended.flyRight, ["d"]);
  assert.deepEqual(mended.dimension, ["d"]);
  assert.equal(keysToText(mended, u), "{}");
  assert.deepEqual(old.flyRight, [], "what was given is not changed");
  // D set on Move before Dimension had it: the person's stays, the usual D is left off Dimension (no key on two rows of a side), and Fly right gets D back
  const moved = keysFromText(JSON.stringify({ move: ["m", "d"], flyRight: [] }), u);
  assert.deepEqual(moved.move, ["m", "d"]);
  assert.deepEqual(moved.dimension, []);
  assert.equal(takenBy(moved, "d", "move"), null, "D is on one row of its side");
  assert.deepEqual(flyingGivenBack(moved, u).flyRight, ["d"]);
  assert.deepEqual(flyingGivenBack(moved, u).move, ["m", "d"]);
  // two of the person's own that clash (a store written by hand): the first kept has it
  const twice = keysFromText(JSON.stringify({ toolRect: ["q"], toolCircle: ["q", "c"] }), u);
  assert.deepEqual(twice.toolRect, ["q"]);
  assert.deepEqual(twice.toolCircle, ["c"]);
  // nothing of the person's kept: the usual keys, untouched
  assert.deepEqual(keysFromText("{}", u), u);
  assert.deepEqual(flyingGivenBack(u, u), u);
  // not given back: a flying the person gave another key, a flying emptied while nothing else has its key, and a key another flying has
  assert.deepEqual(flyingGivenBack(keysFromText(JSON.stringify({ flyRight: ["k"] }), u), u).flyRight, ["k"]);
  assert.deepEqual(flyingGivenBack(keysFromText(JSON.stringify({ flyForward: [] }), u), u).flyForward, [], "W is no other action's: Fly forward stays as the person left it");
  assert.deepEqual(flyingGivenBack(keysFromText(JSON.stringify({ flyRight: [], dimension: [] }), u), u).flyRight, []);
  const other = flyingGivenBack(keysFromText(JSON.stringify({ flyRight: [], flyLeft: ["d"] }), u), u);
  assert.deepEqual(other.flyRight, [], "D is Fly left's: it is not put on two rows of the Game mode side");
  assert.deepEqual(other.flyLeft, ["d"]);
});

test("a preset's keys are added to the usual ones as if set by hand: a flying key can be given and the flying keeps it, Space and an unknown action are left out (`dec_first_setup_presets`, `in_2693`, `in_2702`)", () => {
  const u = usual();
  const by = (id: string) => presetKeys(u, PRESETS.find((p) => p.id === id)!);
  assert.deepEqual(by("none"), u, "None is the app's own keys");
  // S is a flying key and is the ring menu's in no preset (`in_2704`: "We can't really use S for menu because it is one of the WASD keys"); the ring menu keeps O unless the program uses O (Offset, `in_2705`)
  assert.deepEqual(by("solidworks").ring, ["o"]);
  assert.deepEqual(by("fusion").ring, ["shift+o"], "O is Offset in Fusion: the ring menu is moved aside, not left with no key (`in_2704`)");
  assert.deepEqual(by("onshape").ring, ["k"], "O is Offset in Onshape");
  // a flying key given by a preset stays the flying's too: A is Arc in Onshape's and still Fly left
  assert.deepEqual(by("onshape").toolArc, ["a"]);
  assert.deepEqual(by("onshape").flyLeft, ["a"]);
  for (const id of ["solidworks", "fusion", "onshape"]) {
    const k = by(id);
    assert.deepEqual(k.flyBack, ["s"], id);
    assert.deepEqual(k.flyForward, ["w"], id);
    assert.deepEqual(k.save, ["mod+s"], `${id}: Ctrl+S is another key`);
    assert.deepEqual(k.dimension, ["d"], id);
    assert.deepEqual(k.flyRight, ["d"], id);
    for (const fly of [true, false]) {
      const all = Object.entries(k).filter(([a]) => /^fly/.test(a) === fly).flatMap(([, l]) => l);
      assert.equal(new Set(all).size, all.length, `${id}: no key on two rows of a side`);
    }
  }
  // a key another action of the same side has moves to the preset's action
  assert.deepEqual(by("solidworks").fitAll, ["home", "f"]);
  assert.deepEqual(by("solidworks").edge, ["shift+f"], "F is taken from Fillet chamfer, which is moved to Shift+F (the preset's words say so)");
  assert.deepEqual(by("fusion").extrude, ["e", "q"]);
  assert.deepEqual(by("fusion").edge, ["f"]);
  assert.deepEqual(by("onshape").fitAll, ["home", "f"]);
  assert.deepEqual(by("onshape").edge, ["shift+f"]);
  assert.deepEqual(by("onshape").extrude, ["shift+e"], "E is Equal in an Onshape sketch (`in_2705`): Push pull keeps Shift+E");
  assert.deepEqual(by("onshape").cEqual, ["e"]);
  assert.deepEqual(by("onshape").move, ["j"], "M is Trim there: Move is moved to J");
  assert.deepEqual(by("fusion").lookX, ["shift+x"], "X is Construction in Fusion: Look along X is moved to Shift+X");
  assert.deepEqual(by("solidworks").lookN, ["n", "mod+8"]);
  assert.deepEqual(by("onshape").toolRect, ["r", "g"]);
  // the lines that are left out, and the usual keys are not changed by the call
  const odd = presetKeys(u, { keys: { toolLine: [" ", "space", "a"], nonsense: ["j"], flyLeft: ["shift+space"] } });
  assert.deepEqual(odd.toolLine, ["l", "a"], "Space is never given; A, a flying key, is");
  assert.deepEqual(odd.flyLeft, ["a"]);
  assert.equal("nonsense" in odd, false);
  assert.deepEqual(u, usual());
});

test("[in_2705] every tool and command of the ring and of the ⋯ list has a keyboard action, most with no key at first; the app's own keys stay few", () => {
  const ids = KEY_ACTIONS.map((a) => a.id);
  // the ones the task names, and the rest of the ring's Sketch, Shape, Move, Repeat, Select and View
  for (const id of ["toolArc", "trim", "revolve", "mirror", "section", "sketchOpen", "fasteners", "construction", "suppress", "toolPolygon", "toolSpline", "offset", "offsetPlane", "hollow", "loft", "sweep", "booleanAdd", "booleanSubtract", "booleanIntersect", "booleanParts", "play", "linkJoints", "pivot", "glue", "linearRepeat", "circularRepeat", "pathRepeat", "makeIndependent", "selectSimilar", "selectSurface", "selectFaces", "selectEdges", "selectVertices", "wireframe", "hideBody", "showHidden", "allConstraints", "showCuts", "detailedDisplay", "measure", "worldToggle", "groupsList", "projects", "parameters", "settings", "tutorial", "cHorizontal", "cVertical", "cParallel", "cPerpendicular", "cAngle", "cCoincident", "cCollinear", "cTangent", "cConcentric", "cEqual", "cMidpoint", "cSymmetric", "cFixed", "collide"]) assert.ok(ids.includes(id), `${id} is on the Keyboard list`);
  // a row that is a command of the ring or of the ⋯ list names an item that is there, so a key set on it cannot be a key that does nothing
  const ring: string[] = [];
  const walk = (items: readonly { id: string; children?: readonly unknown[] }[]): void => { for (const it of items) { ring.push(it.id); if (it.children) walk(it.children as never); } };
  walk(ringItemsNow(createSession(kernel)));
  walk(sheetRings());
  const lists = [...appRows(), ...settingsRows(), ...fabricateRows({ laserTable: true }), ...openRows()].map((r) => r.id); // (the list under Open… begins with `openRows`, `in_2728`, `in_2737`)
  // (Show cuts, Detailed display, the axes and Groups left the ring for the Settings page and the History list, `in_3131`: a key set on one does what the item did, in `runFromKey` of main.ts)
  const moved = ["view:cuts", "view:detailed", "world:toggle", "groups"];
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  for (const id of moved) assert.ok(main.includes(`id0 === "${id}"`), `${id}: the key's way in main.ts`);
  // (no Full screen row in the ⋯ list, `in_3354`: the button at the lower left and the key stay)
  assert.ok(main.includes(`id === "fullscreen"`) && /const MENU_KEYS = new Set\([^\n]*"fullscreen"/.test(main), "fullscreen: the key's way in main.ts");
  const elsewhere = [...moved, "fullscreen", "sketch:open", "view:showhidden", "drawing:scale:next", "backupall", "drawing:explode"]; // (the ring's pencil, a row the View ring has only while a body is hidden, the one action that steps through the ratios of the sheet's Scale ring, `in_2739`, and Back up all projects, which is no row of the lists any more but a format of the Save window that its key opens at, `in_2748`/`in_2749`: the ⋯ list's row was taken out)
  for (const a of KEY_ACTIONS.filter((x) => x.run !== undefined)) {
    assert.ok(ring.includes(a.run!) || lists.includes(a.run!) || elsewhere.includes(a.run!), `${a.id}: ${a.run} is an item of the ring or of the ⋯ list`);
    assert.equal(settings.input.keys[a.id], undefined, `${a.id} has no key until a preset or the person gives one`);
    const keys = { ...settings.input.keys, [a.id]: ["k"] };
    assert.deepEqual(keyIntents({ kind: "key", key: "k", down: true, mods: none, t: 0 }, { ...settings.input, keys }), [{ type: "runAction", id: a.run, key: true }], `${a.id}: a key set on it runs ${a.run}`);
  }
  assert.equal(new Set(KEY_ACTIONS.filter((x) => x.run).map((x) => x.run)).size, KEY_ACTIONS.filter((x) => x.run).length, "no command on two rows");
  // the default set otherwise as it was: the letters are the ones it had, and the only keys added are the standard views
  const letters = Object.entries(settings.input.keys).filter(([, l]) => l.some((k) => /^[a-z]$/.test(k))).map(([a]) => a).sort();
  assert.deepEqual(letters, ["dimension", "edge", "extrude", "flyBack", "flyForward", "flyLeft", "flyRight", "lookN", "lookX", "lookY", "lookZ", "move", "ring", "toolCircle", "toolLine", "toolRect"].sort());
  assert.deepEqual(settings.input.keys.ring, ["o"]);
});

test("[in_2705] nothing of the ring or of the ⋯ list is without a keyboard action unless it is named as left out, with its reason (after review: the Fabricate rows, New project and Clear cache had none)", () => {
  const rows = new Set(KEY_ACTIONS.map((a) => a.id));
  const runs = new Set(KEY_ACTIONS.filter((a) => a.run !== undefined).map((a) => a.run!));
  const out = new Set(KEY_LEFT_OUT.filter((x) => x.id !== undefined).map((x) => x.id!));
  const under = new Set(KEY_LEFT_OUT.filter((x) => x.under !== undefined).map((x) => x.under!));
  for (const x of KEY_LEFT_OUT) assert.ok((x.id === undefined) !== (x.under === undefined) && x.why.length > 10, "each thing left out is one item or one ring, and says why");
  for (const [item, row] of Object.entries(KEY_OWN)) assert.ok(rows.has(row), `${item}: ${row} is a row of the Keyboard list`);
  // every item of the ring that is a command (an item with a ring under it only opens it)
  type Item = { id: string; children?: readonly Item[] };
  const commands: string[] = [];
  const seen: string[] = [];
  const walk = (items: readonly Item[], skipped: boolean): void => {
    for (const it of items) {
      const skip = skipped || under.has(it.id);
      seen.push(it.id);
      if (it.children) walk(it.children, skip); else if (!skip) commands.push(it.id);
    }
  };
  walk(ringItemsNow(createSession(kernel)) as readonly Item[], false);
  // every row of the ⋯ list and of the lists under it (Fabricate with a laser table kept, Settings, the rows above the projects)
  // and the ring of a drawing's sheet, which the model's ring does not hold (`dec_drawings`, `in_2737`)
  walk(sheetRings() as readonly Item[], false);
  // every row of the ⋯ list and of the lists under it (Fabricate with a laser table kept, Settings, the rows of the list under Open… above the projects)
  const listed = [...appRows(), ...appRows("", { drawing: true }), ...fabricateRows({ laserTable: true }), ...settingsRows(), ...openRows()].map((r) => r.id);
  commands.push(...listed);
  seen.push(...listed);
  assert.ok(commands.length > 60, "the ring and the lists were read");
  for (const id of commands) assert.ok(runs.has(id) || id in KEY_OWN || out.has(id), `${id} has a keyboard action, or is named as left out`);
  // what is named as left out is there to be left out, and has no action after all
  const fingerOnly = ["select:drag"]; // (in the ring only on a touch screen, which the ring read here is not)
  for (const id of out) { assert.ok(seen.includes(id) || fingerOnly.includes(id), `${id} is an item of the ring or a row of the lists`); assert.ok(!runs.has(id) && !(id in KEY_OWN), `${id} is left out and has no action`); }
  for (const id of under) assert.ok(seen.includes(id), `${id} is a ring of the ring`);
  // the ones the review named
  for (const id of ["laser", "laserLayers", "laserTable", "hard:clearance", "projectnew", "clearAnswers"]) assert.ok(runs.has(id), `${id} has a keyboard action`);
  // the ones the other branch brought (`in_2737`): the rows Open…, Drawings / 3D modeling and Back up all projects have an action; Browse files… and Save… are the keys' own Ctrl+O and Ctrl+S
  for (const id of ["import", "drawings", "backupall"]) assert.ok(runs.has(id), `${id} has a keyboard action`);
  assert.equal(KEY_OWN.browse, "open"); assert.equal(KEY_OWN.export, "save"); assert.equal(KEY_OWN["drawing:dimension"], "dimension"); assert.equal(KEY_OWN["drawing:delete"], "delete");
  // the tools of the sheet's ring have their own rows and none is left out (`in_2739`); each ratio of its Scale ring is the one action that steps through them
  for (const id of ["drawing:note", "drawing:views", "drawing:scale:fit", "drawing:hidden", "drawing:new"]) assert.ok(runs.has(id), `${id} has a keyboard action`);
  // (`in_2748`: the sheet's settings and the pages are items of the ring that only open the Drawings window at the sheet or the pages; those two are named as left out, each with its reason, and the Scale tool is a row of its own)
  assert.deepEqual([...out, ...under].filter((id) => id.startsWith("drawing:")).sort(), ["drawing:pages", "drawing:sheet", "drawing:tol"], "of the sheet's ring only the two items that open the Drawings window and the tolerance bubbles are left out (`in_3125`)");
  assert.ok(runs.has("drawing:scale:tool"), "the Scale tool of the sheet's ring has a keyboard action");
  assert.ok(!("import" in KEY_OWN), "the row Open… is the list of projects, which the key of Browse files does not open");
});

test("[in_2705][in_2728] the Keyboard list calls the File actions what the ⋯ list calls their rows: Save, Open, Browse files, Drawings / 3D modeling, Back up all projects", () => {
  const label = (id: string): string => KEY_ACTIONS.find((a) => a.id === id)!.label;
  const row = (rows: { id: string; label: string }[], id: string): string => rows.find((r) => r.id === id)!.label.replace(/…$/, "");
  assert.equal(label("save"), row(appRows(), "export"));
  assert.equal(label("open"), row(openRows(), "browse"));
  assert.ok(label("projects").startsWith(row(appRows(), "import")), "the row Open…");
  assert.equal(KEY_ACTIONS.find((a) => a.id === "projects")!.run, "import");
  assert.equal(label("drawings"), `${row(appRows(), "drawings")} / ${row(appRows("", { drawing: true }), "drawings")}`);
  assert.equal(label("backupAll"), "Back up all projects"); // (a format of the Save window now, `in_2748`; its key opens that window at it)
  for (const a of KEY_ACTIONS) assert.ok(!/^(Import|Export|Projects)$/.test(a.label), `${a.id}: a word the ⋯ list no longer has`);
  assert.deepEqual(openRows().map((r) => [r.id, r.enabled]), [["projectnew", true], ["browse", true], ["recents", true]]); // (Open: New project, Browse files, Recents; the name and the deleting are under Settings, `in_2751`)
  // a key set on Drawings / 3D modeling runs the row, and none is set at first
  assert.deepEqual(keyIntents({ kind: "key", key: "k", down: true, mods: none, t: 0 }, { ...settings.input, keys: { ...settings.input.keys, drawings: ["k"] } }), [{ type: "runAction", id: "drawings", key: true }]);
});

test("[in_2705] a digit is a key only with a modifier held; alone it stays a typed number, and so does Shift with it where that types the digit", () => {
  assert.equal(chordOf("1", none, "Digit1").ok, false, "a bare digit is typed");
  assert.equal(chordOf("1", none).ok, false);
  assert.deepEqual(chordOf("1", { ...none, ctrl: true }, "Digit1"), { ok: true, spec: "mod+1" });
  assert.deepEqual(chordOf("!", { ...none, shift: true }, "Digit1"), { ok: true, spec: "shift+1" }, "the binding names the digit, whatever Shift makes the key type");
  assert.deepEqual(chordOf("/", { ...none, shift: true }, "Digit7"), { ok: true, spec: "shift+7" }, "a German keyboard's Shift+7");
  assert.deepEqual(chordOf("¡", { ...none, alt: true }, "Digit1"), { ok: true, spec: "alt+1" });
  assert.equal(chordOf("1", { ...none, shift: true }, "Digit1").ok, false, "a French keyboard: Shift with the key types the digit, which is a typed number");
  assert.deepEqual(chordOf("1", { ...none, ctrl: true, shift: true }, "Digit1"), { ok: true, spec: "mod+shift+1" });
  assert.equal(specText("mod+1"), "Ctrl+1");
  assert.equal(specText("shift+7"), "Shift+7");
  // found again by the key's place, not by the character
  const keys = { viewTop: ["shift+5"], other: ["mod+5"] };
  assert.equal(keyAction("%", { ...none, shift: true }, keys, "Digit5"), "viewTop");
  assert.equal(keyAction("5", { ...none, ctrl: true }, keys, "Digit5"), "other");
  assert.equal(keyAction("5", { ...none, ctrl: true }, keys, "Numpad5"), null, "the number pad is for typing numbers");
  assert.equal(keyAction("5", { ...none, ctrl: true }, keys), "other", "an input that tells no place: the digit typed");
  assert.equal(keyAction("5", none, keys, "Digit5"), null);
});

test("[in_2705] Ctrl+1 to Ctrl+7 and Shift+1 to Shift+7 are the standard views by default, in the order front, back, left, right, top, bottom, isometric", () => {
  const order = ["front", "back", "left", "right", "top", "bottom", "isometric"] as const;
  assert.deepEqual(STANDARD_VIEWS, [...order]);
  const rows = ["viewFront", "viewBack", "viewLeft", "viewRight", "viewTop", "viewBottom", "viewIsometric"];
  const press = (key: string, code: string, mods: typeof none, typing = false) => keyIntents({ kind: "key", key, code, down: true, mods, t: 0 }, settings.input, typing);
  const shifted = "!@#$%^&"; // (what Shift with 1 to 7 types on a US keyboard)
  for (const [n, view] of order.entries()) {
    const d = String(n + 1);
    assert.deepEqual(settings.input.keys[rows[n]!], [`mod+${d}`, `shift+${d}`]);
    assert.deepEqual(KEY_ACTIONS.find((a) => a.id === rows[n])?.view, view);
    assert.deepEqual(press(d, `Digit${d}`, { ...none, ctrl: true }), [{ type: "standardView", view }], `Ctrl+${d}`);
    assert.deepEqual(press(shifted[n]!, `Digit${d}`, { ...none, shift: true }), [{ type: "standardView", view }], `Shift+${d}`);
    assert.deepEqual(press(d, `Digit${d}`, { ...none, ctrl: true }, true), [{ type: "standardView", view }], `Ctrl+${d} while a number is typed`);
    assert.deepEqual(press(d, `Digit${d}`, none), [{ type: "typed", key: d, shift: false }], `${d} alone is a typed number`);
    assert.deepEqual(press(d, `Digit${d}`, { ...none, shift: true }), [{ type: "typed", key: d, shift: true }], `Shift+${d} that types the digit (AZERTY) is a typed number`);
    assert.deepEqual(press(shifted[n]!, `Digit${d}`, { ...none, shift: true }, true), [], `Shift+${d} turns no view while a number is being typed`);
  }
  // where Shift with a digit types a sign of a sum (a German keyboard's Shift+7 is "/"): the view with no number open, the sign while one is typed
  assert.deepEqual(press("/", "Digit7", { ...none, shift: true }), [{ type: "standardView", view: "isometric" }]);
  assert.deepEqual(press("/", "Digit7", { ...none, shift: true }, true), [{ type: "typed", key: "/", shift: true }]);
  // the signs of a sum on keys that are no action's are typed as before
  assert.deepEqual(press("*", "Digit8", { ...none, shift: true }), [{ type: "typed", key: "*", shift: true }]);
  assert.deepEqual(press("(", "Digit9", { ...none, shift: true }, true), [{ type: "typed", key: "(", shift: true }]);
  // the number pad types
  assert.deepEqual(press("1", "Numpad1", none), [{ type: "typed", key: "1", shift: false }]);
});

test("[in_2705] a standard view turns the view and nothing else: where the eye stands for each, and what stays", () => {
  const near = (a: readonly number[], b: readonly number[], what: string) => a.forEach((x, k) => assert.ok(Math.abs(x - b[k]!) < 1e-9, `${what}: ${a.join(",")} is ${b.join(",")}`));
  const cam = { ...homeCamera(), target: [3, 4, 5] as [number, number, number], distance: 77 };
  const eye = (v: (typeof STANDARD_VIEWS)[number]) => offsetOf(standardView(cam, v));
  near(eye("front"), [0, -1, 0], "the front is seen from -Y");
  near(eye("back"), [0, 1, 0], "back");
  near(eye("right"), [1, 0, 0], "right");
  near(eye("left"), [-1, 0, 0], "left");
  near(eye("top"), [0, 0, 1], "top");
  near(eye("bottom"), [0, 0, -1], "bottom");
  const iso = eye("isometric");
  near([iso[0], -iso[1], iso[2]], [Math.sqrt(1 / 3), Math.sqrt(1 / 3), Math.sqrt(1 / 3)], "the isometric view looks down the corner of the front, the right and the top");
  // X runs to the right on the screen in the front, top and bottom views, and Z is up in the four side views
  for (const v of ["front", "top", "bottom"] as const) near(basis(standardView(cam, v)).right, [1, 0, 0], `${v}: X to the right`);
  for (const v of ["front", "back", "left", "right"] as const) near(basis(standardView(cam, v)).up, [0, 0, 1], `${v}: Z up`);
  near(basis(standardView(cam, "top")).up, [0, 1, 0], "top: Y up the screen");
  for (const v of STANDARD_VIEWS) {
    const c = standardView(cam, v);
    assert.equal(c.straight, v !== "isometric", `${v}: the six straight views are orthographic, the isometric one keeps the perspective`);
    assert.deepEqual(c.target, [3, 4, 5]);
    assert.equal(c.distance, 77);
  }
  // through the controller: the camera is sent there, and the selection, the tool and the sketch are as they were
  const s0 = createState(createSession(kernel));
  const s1 = reduce(s0, { type: "standardView", view: "top" }, { w: 800, h: 600, now: 0 });
  assert.deepEqual(s1.anim?.to.elevation, Math.PI / 2);
  assert.equal(s1.session.history, s0.session.history, "nothing of the model changes");
  assert.deepEqual(s1.session.click.selection, s0.session.click.selection, "nor of the selection");
  assert.equal(s1.tool, s0.tool);
  assert.equal(s1.world, s0.world, "no world plane is switched");
});
