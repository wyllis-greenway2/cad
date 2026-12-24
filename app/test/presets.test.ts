// The first-setup presets' table (`dec_first_setup_presets`, `in_2693`, `in_2694`; checked against named sources in `in_2702`; the keys made complete in `in_2705`): its shape, that every line of it can be set, and the values as the decision records them.
// A preset is a bundle of ordinary settings: what is checked here is that each names only settings and keys the app has, so that taking one cannot leave a row that does nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PRESETS, type Preset } from "../src/interaction/presets.ts";
import { KEY_ACTIONS, AUTO_KINDS, chordOf, presetKeys, takenBy } from "../src/interaction/preferences.ts";
import { settings } from "../src/shared/settings.ts";
import { keyIntents } from "../src/interaction/input/keys.ts";
import { createRecognizer } from "../src/interaction/recognizer.ts";
import type { RawInput } from "../src/shared/input.ts";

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

test("[in_2705] the values as the decision records them: each program's keys as far as the app has the command, no S for the ring menu, and the Fusion 360 preset turns the wheel round", () => {
  const coincident = ["origin", "coincident", "onLine", "onCircle"];
  const sw = preset("solidworks");
  assert.equal(sw.middleButton, "orbit", "a middle drag rotates in SolidWorks");
  assert.equal(sw.wheelReversed, true, "a notch forward zooms out there");
  assert.deepEqual([...sw.autoConstraints].sort(), [...coincident, "midpoint", "horizontal", "vertical", "perpendicular", "tangent"].sort());
  assert.deepEqual(sw.keys, { fitAll: ["f"], lookN: ["mod+8"], edge: ["shift+f"] }, "SolidWorks gives its tools few keys of its own; Fillet chamfer, whose F is Zoom to fit there, is moved to Shift+F");
  const fu = preset("fusion");
  assert.equal(fu.middleButton, "pan");
  assert.equal(fu.wheelReversed, true, "the owner's choice (`in_2705`): the Fusion 360 preset flips the wheel");
  assert.deepEqual([...fu.autoConstraints].sort(), ["horizontal", "vertical", "parallel", "perpendicular"].sort());
  assert.deepEqual(fu.keys, { extrude: ["q"], trim: ["t"], offset: ["o"], measure: ["i"], construction: ["x"], hideBody: ["v"], fasteners: ["h"], project: ["p"], ring: ["shift+o"], lookX: ["shift+x"] });
  const on = preset("onshape");
  assert.equal(on.middleButton, "pan");
  assert.equal(on.wheelReversed, false, "a notch forward zooms in in Onshape, as here");
  assert.deepEqual([...on.autoConstraints].sort(), [...coincident, "midpoint", "horizontal", "vertical", "parallel", "perpendicular"].sort());
  assert.deepEqual(on.keys, {
    fitAll: ["f"], edge: ["shift+f"], extrude: ["shift+e"], revolve: ["shift+w"], sketchOpen: ["shift+s"], section: ["shift+x"],
    toolRect: ["g"], toolArc: ["a"], trim: ["m"], offset: ["o"], construction: ["q"], project: ["u"], ring: ["k"], move: ["j"],
    cHorizontal: ["h"], cVertical: ["v"], cCoincident: ["i"], cTangent: ["t"], cEqual: ["e"], cParallel: ["b"], cPerpendicular: ["shift+l"], cConcentric: ["shift+o"], cMidpoint: ["shift+m"], cSymmetric: ["shift+q"], cFixed: ["shift+j"],
  });
  // the app's own wheel is not turned round (`in_2705`: "lets keep it how it is"), only SolidWorks' preset turns the middle button, and SolidWorks' and Fusion 360's turn the wheel
  assert.equal(settings.input.wheelReversed, false);
  assert.deepEqual(PRESETS.filter((p) => p.wheelReversed).map((p) => p.id), ["solidworks", "fusion"]);
  assert.deepEqual(PRESETS.filter((p) => p.middleButton !== settings.input.middleButton).map((p) => p.id), ["solidworks"]);
  // S is a flying key and is the ring menu's in no preset (`in_2704`)
  for (const p of PRESETS) {
    assert.ok(!Object.values(p.keys).flat().includes("s"), `${p.id}: S alone is given to nothing`);
    assert.ok(!presetKeys(usual(), p).ring!.includes("s"), p.id);
  }
});

test("[in_2705] an action of the app's whose letter a program uses is moved aside, never left with no key (`in_2704`: \"reposition other bindings our app needs\"), and the preset says where it went", () => {
  const before = usual();
  for (const p of PRESETS) {
    const after = presetKeys(usual(), p);
    for (const [action, had] of Object.entries(before)) {
      if (had.length === 0) continue;
      assert.ok(after[action]!.length > 0, `${p.id}: ${action} had ${had.join(", ")} and still has a key`);
    }
  }
  const by = (id: string) => presetKeys(usual(), preset(id));
  assert.deepEqual(by("solidworks").edge, ["shift+f"]);
  assert.deepEqual(by("solidworks").ring, ["o"], "nothing takes O in SolidWorks' preset");
  assert.deepEqual(by("fusion").ring, ["shift+o"]);
  assert.deepEqual(by("fusion").lookX, ["shift+x"]);
  assert.deepEqual(by("onshape").ring, ["k"]);
  assert.deepEqual(by("onshape").move, ["j"]);
  assert.deepEqual(by("onshape").extrude, ["shift+e"], "Onshape's own key for Extrude");
  // the words under the preset name each move
  const said = (id: string, what: RegExp) => assert.ok(preset(id).notSet.some((l) => what.test(l)), `${id} says ${what}`);
  said("solidworks", /Fillet chamfer is Shift\+F/);
  said("fusion", /Shift\+O opens the ring menu and Shift\+X looks along X/);
  said("onshape", /J is Move, K opens the ring menu and Push pull is Shift\+E/);
});

test("[in_2705] a preset's keys work as keys, and a letter the program uses is moved off the app's own action", () => {
  const press = (id: string, key: string, shift = false, ctrl = false, code?: string) => keyIntents({ kind: "key", key, ...(code ? { code } : {}), down: true, mods: { ...none, shift, ctrl }, t: 0 }, { ...settings.input, keys: presetKeys(usual(), preset(id)) });
  const run = (id: string) => [{ type: "runAction", id, key: true }];
  // SolidWorks
  assert.deepEqual(press("solidworks", "f"), [{ type: "fitAll" }]);
  assert.deepEqual(press("solidworks", "8", false, true, "Digit8"), [{ type: "look", plane: "N" }], "Ctrl+8 is normal to");
  assert.deepEqual(press("solidworks", "n"), [{ type: "look", plane: "N" }], "the app's N stays");
  assert.deepEqual(press("solidworks", "o"), [{ type: "runAction", id: "ring:open" }], "the app's O still opens the ring menu");
  assert.deepEqual(press("solidworks", "F", true), [{ type: "begin", name: "edge" }], "Fillet chamfer is moved to Shift+F");
  // Fusion 360
  assert.deepEqual(press("fusion", "f"), [{ type: "begin", name: "edge" }], "F is Fillet in Fusion, as here");
  assert.deepEqual(press("fusion", "q"), [{ type: "begin", name: "extrude" }]);
  assert.deepEqual(press("fusion", "e"), [{ type: "begin", name: "extrude" }], "the usual key stays");
  assert.deepEqual(press("fusion", "t"), run("tool:trim"));
  assert.deepEqual(press("fusion", "o"), run("op:offset"), "O is Offset: it is taken from the ring menu");
  assert.deepEqual(press("fusion", "i"), run("tape:measure"));
  assert.deepEqual(press("fusion", "x"), [{ type: "runAction", id: "construction:toggle" }], "X is Construction: it is taken from Look along X");
  assert.deepEqual(press("fusion", "v"), run("view:hide"));
  assert.deepEqual(press("fusion", "h"), run("tool:fasteners"));
  assert.deepEqual(press("fusion", "p"), run("tool:project"));
  assert.deepEqual(press("fusion", "O", true), [{ type: "runAction", id: "ring:open" }], "the ring menu is moved to Shift+O");
  assert.deepEqual(press("fusion", "X", true), [{ type: "look", plane: "X" }], "Look along X is moved to Shift+X");
  // Onshape
  assert.deepEqual(press("onshape", "f"), [{ type: "fitAll" }]);
  assert.deepEqual(press("onshape", "F", true), [{ type: "begin", name: "edge" }]);
  assert.deepEqual(press("onshape", "E", true), [{ type: "begin", name: "extrude" }]);
  assert.deepEqual(press("onshape", "e"), run("c:equal"), "E is Equal in an Onshape sketch: Push pull keeps Shift+E");
  assert.deepEqual(press("onshape", "g"), [{ type: "begin", name: "rect" }]);
  assert.deepEqual(press("onshape", "r"), [{ type: "begin", name: "rect" }]);
  assert.deepEqual(press("onshape", "a"), run("tool:arc"), "A is Arc while game mode is off (it flies left while it is on)");
  assert.deepEqual(press("onshape", "m"), run("tool:trim"), "M is Trim: it is taken from Move");
  assert.deepEqual(press("onshape", "j"), [{ type: "begin", name: "move" }], "Move is moved to J");
  assert.deepEqual(press("onshape", "k"), [{ type: "runAction", id: "ring:open" }], "the ring menu is moved to K");
  assert.deepEqual(press("onshape", "u"), run("tool:project"));
  assert.deepEqual(press("onshape", "q"), [{ type: "runAction", id: "construction:toggle" }]);
  assert.deepEqual(press("onshape", "W", true), run("op:revolve"));
  assert.deepEqual(press("onshape", "S", true), run("sketch:open"));
  assert.deepEqual(press("onshape", "X", true), run("view:eye"));
  assert.deepEqual(press("onshape", "h"), run("c:horizontal"));
  assert.deepEqual(press("onshape", "L", true), run("c:perpendicular"));
  assert.deepEqual(press("onshape", "x"), [{ type: "look", plane: "X" }], "X is given to nothing in Onshape's preset (the app has no Extend): it stays Look along X");
  for (const id of ["solidworks", "fusion", "onshape", "none"]) {
    assert.deepEqual(press(id, "s"), [], `${id}: S is only Fly back (\`in_2704\`)`);
    assert.deepEqual(press(id, "d"), [{ type: "begin", name: "dimension" }], id);
    assert.deepEqual(press(id, "l"), [{ type: "begin", name: "line" }], id);
    assert.deepEqual(press(id, "!", true, false, "Digit1"), [{ type: "standardView", view: "front" }], `${id}: the standard views are everyone's`);
  }
});

test("[in_2705] in game mode W A S D fly with Shift held too, whatever a preset gives Shift with the letter: Onshape's Shift+W (Revolve) and Shift+S (Sketch) act only while game mode is off (`in_2702`)", () => {
  const input = { ...settings.input, keys: presetKeys(usual(), preset("onshape")) };
  const shift = { ...none, shift: true };
  const ticks = (n: number): RawInput[] => Array.from({ length: n }, (_, i) => ({ kind: "tick", t: (i + 1) * 16 }) as RawInput);
  for (const [key, action] of [["W", "op:revolve"], ["S", "sketch:open"]] as const) {
    const off = createRecognizer({ input });
    assert.deepEqual(off.feed({ kind: "key", key, down: true, mods: shift, t: 0 }), [{ type: "runAction", id: action, key: true }], `outside game mode Shift+${key} is the preset's command`);
    const on = createRecognizer({ input });
    on.feed({ kind: "game", on: true, t: 0 });
    const out = [on.feed({ kind: "key", key, down: true, mods: shift, t: 0 }), ...ticks(12).map((e) => on.feed(e))].flat();
    assert.ok(!out.some((i) => i.type === "runAction"), `in game mode Shift+${key} begins nothing`);
    assert.ok(out.some((i) => i.type === "walk"), `in game mode Shift+${key} flies`);
  }
  // a key the person set by hand is the same: Shift+D on an action does not stop D flying with Shift held
  const own = createRecognizer({ input: { ...settings.input, keys: { ...usual(), toolLine: ["l", "shift+d"] } } });
  own.feed({ kind: "game", on: true, t: 0 });
  const out = [own.feed({ kind: "key", key: "D", down: true, mods: shift, t: 0 }), ...ticks(12).map((e) => own.feed(e))].flat();
  assert.ok(out.some((i) => i.type === "walk") && !out.some((i) => i.type === "begin"));
});
