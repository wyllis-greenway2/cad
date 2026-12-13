// The first-setup presets' table (`dec_first_setup_presets`, `in_2693`, `in_2694`; checked against named sources in `in_2702`): its shape, that every line of it can be set, and the values as the decision records them.
// A preset is a bundle of ordinary settings: what is checked here is that each names only settings and keys the app has, so that taking one cannot leave a row that does nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PRESETS, type Preset } from "../src/interaction/presets.ts";
import { KEY_ACTIONS, AUTO_KINDS, chordOf, presetKeys, takenBy } from "../src/interaction/preferences.ts";
import { settings } from "../src/shared/settings.ts";
import { keyIntents } from "../src/interaction/input/keys.ts";

const usual = () => JSON.parse(JSON.stringify(settings.input.keys)) as Record<string, string[]>;
const preset = (id: string): Preset => PRESETS.find((p) => p.id === id)!;
const none = { shift: false, ctrl: false, alt: false };

test("the table is the three programs and None, in the order the buttons are; each line names only kinds of constraint and Keyboard actions the app has, with keys that can be keys (`in_2693`, `in_2702`)", () => {
  assert.deepEqual(PRESETS.map((p) => p.id), ["solidworks", "fusion", "onshape", "none"]);
  assert.deepEqual(PRESETS.map((p) => p.label), ["SolidWorks", "Fusion 360", "Onshape", "None or another"]);
  const kinds = AUTO_KINDS.map((k) => k.id);
  const actions = KEY_ACTIONS.map((a) => a.id);
  for (const p of PRESETS) {
    assert.equal(new Set(p.autoConstraints).size, p.autoConstraints.length, `${p.id}: no kind twice`);
    for (const k of p.autoConstraints) assert.ok(kinds.includes(k), `${p.id}: ${k} has a switch on the page`);
    assert.ok(p.middleButton === "pan" || p.middleButton === "orbit", p.id);
    assert.equal(typeof p.wheelReversed, "boolean", p.id);
    assert.equal(typeof p.detailed, "boolean", p.id);
    const given: string[] = [];
    for (const [action, specs] of Object.entries(p.keys)) {
      assert.ok(actions.includes(action), `${p.id}: ${action} is on the Keyboard list`);
      assert.ok(specs.length > 0, `${p.id}: ${action} is given a key`);
      for (const spec of specs) {
        // (the spec is what a press of that key would make on the Keyboard page: a key kept for typing, Space among them, cannot be one)
        const parts = spec.split("+");
        const made = chordOf(parts[parts.length - 1]!, { ctrl: parts.includes("mod"), shift: parts.includes("shift"), alt: parts.includes("alt") });
        assert.deepEqual(made, { ok: true, spec }, `${p.id}: ${spec} is a key that can be set, written as the page writes it`);
        given.push(spec);
      }
    }
    assert.equal(new Set(given).size, given.length, `${p.id}: no key given to two actions`);
    // every key given ends up on its action, and on that action alone among the ones that act outside game mode
    const keys = presetKeys(usual(), p);
    for (const [action, specs] of Object.entries(p.keys)) for (const spec of specs) {
      assert.ok(keys[action]!.includes(spec), `${p.id}: ${action} has ${spec}`);
      assert.equal(takenBy(keys, spec, action), null, `${p.id}: ${spec} is ${action}'s only`);
    }
    for (const line of p.notSet) assert.ok(line.trim().length > 20, `${p.id}: what is not set is said in words`);
  }
});

test("None is the app's own defaults, and the three programs say what is not set (`dec_first_setup_presets`: close to, never works like)", () => {
  const p = preset("none");
  assert.deepEqual(p.autoConstraints, []);
  assert.equal(p.detailed, false);
  assert.equal(p.middleButton, settings.input.middleButton);
  assert.equal(p.wheelReversed, settings.input.wheelReversed);
  assert.deepEqual(p.keys, {});
  assert.deepEqual(p.notSet, []);
  assert.deepEqual(presetKeys(usual(), p), usual());
  for (const id of ["solidworks", "fusion", "onshape"]) {
    assert.ok(preset(id).notSet.length > 0, `${id} says what of its habits is not set here`);
    assert.equal(preset(id).detailed, true, `${id}: the detailed display`);
    assert.ok(!preset(id).autoConstraints.includes("equalLength") && !preset(id).autoConstraints.includes("concentric"), `${id}: no source says these are made unasked`);
  }
});

test("the values as checked against the sources on 2026-12-13 (`in_2702`): a value differs from the app's default only where a named source says the program does it", () => {
  const coincident = ["origin", "coincident", "onLine", "onCircle"];
  const sw = preset("solidworks");
  assert.equal(sw.middleButton, "orbit", "a middle drag rotates in SolidWorks");
  assert.equal(sw.wheelReversed, true, "a notch forward zooms out there");
  assert.deepEqual([...sw.autoConstraints].sort(), [...coincident, "midpoint", "horizontal", "vertical", "perpendicular", "tangent"].sort());
  assert.deepEqual(sw.keys, { fitAll: ["f"], ring: ["s"] });
  const fu = preset("fusion");
  assert.equal(fu.middleButton, "pan");
  assert.equal(fu.wheelReversed, false, "not sure of Fusion's wheel: the app's default stands");
  assert.deepEqual([...fu.autoConstraints].sort(), ["horizontal", "vertical", "parallel", "perpendicular"].sort());
  assert.deepEqual(fu.keys, { extrude: ["q"], ring: ["s"] });
  const on = preset("onshape");
  assert.equal(on.middleButton, "pan");
  assert.equal(on.wheelReversed, false, "a notch forward zooms in in Onshape, as here");
  assert.deepEqual([...on.autoConstraints].sort(), [...coincident, "midpoint", "horizontal", "vertical", "parallel", "perpendicular"].sort());
  assert.deepEqual(on.keys, { fitAll: ["f"], edge: ["shift+f"], extrude: ["shift+e"], toolRect: ["g"], ring: ["s"] });
  // only SolidWorks turns the middle button and the wheel away from the app's own
  for (const p of PRESETS) if (p.id !== "solidworks") { assert.equal(p.middleButton, settings.input.middleButton, p.id); assert.equal(p.wheelReversed, settings.input.wheelReversed, p.id); }
});

test("a preset's keys work as keys: F fits the view and S opens the ring in SolidWorks', Q pulls in Fusion's, G is the rectangle and Shift+F the fillet in Onshape's; D stays Dimension in all (`in_2702`)", () => {
  const press = (id: string, key: string, shift = false) => keyIntents({ kind: "key", key, down: true, mods: { ...none, shift }, t: 0 }, { ...settings.input, keys: presetKeys(usual(), preset(id)) });
  assert.deepEqual(press("solidworks", "f"), [{ type: "fitAll" }]);
  assert.deepEqual(press("fusion", "f"), [{ type: "begin", name: "edge" }], "F is Fillet in Fusion, as here");
  assert.deepEqual(press("fusion", "q"), [{ type: "begin", name: "extrude" }]);
  assert.deepEqual(press("fusion", "e"), [{ type: "begin", name: "extrude" }], "the usual key stays");
  assert.deepEqual(press("onshape", "f"), [{ type: "fitAll" }]);
  assert.deepEqual(press("onshape", "F", true), [{ type: "begin", name: "edge" }]);
  assert.deepEqual(press("onshape", "E", true), [{ type: "begin", name: "extrude" }]);
  assert.deepEqual(press("onshape", "g"), [{ type: "begin", name: "rect" }]);
  assert.deepEqual(press("onshape", "r"), [{ type: "begin", name: "rect" }]);
  for (const id of ["solidworks", "fusion", "onshape"]) {
    assert.deepEqual(press(id, "s"), [{ type: "runAction", id: "ring:open" }], `${id}: S opens the ring menu while game mode is off`);
    assert.deepEqual(press(id, "o"), [{ type: "runAction", id: "ring:open" }], id);
    assert.deepEqual(press(id, "d"), [{ type: "begin", name: "dimension" }], id);
    assert.deepEqual(press(id, "l"), [{ type: "begin", name: "line" }], id);
  }
  assert.deepEqual(press("none", "s"), [], "S is only Fly back in the app's own keys");
});
