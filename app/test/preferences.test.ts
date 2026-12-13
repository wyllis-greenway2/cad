// The settings page's logic and the menu keeping every icon (`in_661`, `dec_settings_page`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { chordOf, specText, rebind, unbind, takenBy, sharedWith, keysToText, keysFromText, flyingGivenBack, presetKeys, KEY_ACTIONS } from "../src/interaction/preferences.ts";
import { PRESETS } from "../src/interaction/presets.ts";
import { settings } from "../src/shared/settings.ts";
import { keyIntents } from "../src/interaction/input/keys.ts";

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
  // S, the shortcut bar of the three programs, opens the ring menu: Fly back keeps S (`in_2702`; a flying key was left out before)
  for (const id of ["solidworks", "fusion", "onshape"]) {
    const k = by(id);
    assert.deepEqual(k.ring, ["o", "s"], id);
    assert.deepEqual(k.flyBack, ["s"], id);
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
  assert.deepEqual(by("solidworks").edge, [], "F is taken from Fillet chamfer, which the preset's words say");
  assert.deepEqual(by("fusion").extrude, ["e", "q"]);
  assert.deepEqual(by("fusion").edge, ["f"]);
  assert.deepEqual(by("onshape").fitAll, ["home", "f"]);
  assert.deepEqual(by("onshape").edge, ["shift+f"]);
  assert.deepEqual(by("onshape").extrude, ["e", "shift+e"]);
  assert.deepEqual(by("onshape").toolRect, ["r", "g"]);
  // the lines that are left out, and the usual keys are not changed by the call
  const odd = presetKeys(u, { keys: { toolLine: [" ", "space", "a"], nonsense: ["j"], flyLeft: ["shift+space"] } });
  assert.deepEqual(odd.toolLine, ["l", "a"], "Space is never given; A, a flying key, is");
  assert.deepEqual(odd.flyLeft, ["a"]);
  assert.equal("nonsense" in odd, false);
  assert.deepEqual(u, usual());
});
