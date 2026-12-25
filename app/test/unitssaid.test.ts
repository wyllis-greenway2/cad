// With units set to inches every length a person reads or types is in inches (`in_3488`, answer 8); what is kept stays millimetres.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { units, lengthFormat, unitsSaid, asTyped, typedLength, lengthTypedText, lengthExactText } from "../src/shared/units.ts";
import { armTool, camSpecOf, camTyped, editCamTool } from "../src/interaction/tools.ts";
import { entryOf, inUnits } from "../src/interaction/entry.ts";
import { pathRepeatNumbers, pathRepeatStart } from "../src/interaction/pathrepeat.ts";
import { emptyScene } from "../src/operation/scene.ts";
import { worldRef } from "../src/shared/ref.ts";

afterEach(() => { units.system = "mm"; lengthFormat.kind = "decimal"; asTyped.clear(); });

test("in millimetres a sentence is as it was written", () => {
  assert.equal(unitsSaid("the inner radius is at least 5 mm"), "the inner radius is at least 5 mm");
});

test("the lengths of a sentence are said in inches", () => {
  units.system = "in";
  for (const [mm, inch] of [
    ["a countersink is now 2.54 mm under the face", "a countersink is now 0.1 in under the face"],
    ["from 25.4 to 50.8 mm across", "from 1 to 2 in across"],
    ["the drawing is 25.4 × 50.8 mm", "the drawing is 1 × 2 in"],
    ["Volume 16387.064 mm³", "Volume 1 in³"],
    ["cut 80 % at 254 mm/min", "cut 80 % at 10 in/min"],
    ["a DIN keyway: a 5 mm key, 2.3 mm deep in the hole", "a DIN keyway: a 0.1969 in key, 0.0906 in deep in the hole"],
    ["Work area width (mm)", "Work area width (in)"],
    ["for 20 teeth of module 2.54 at 30 degrees", "for 20 teeth of module 0.1 in at 30 degrees"],
    ["touching (nearer than 0.001 mm)", "touching (nearer than 0.000039 in)"],
    ["The shaft's hole, diameter in mm. 0 for none.", "The shaft's hole, diameter in inches. 0 for none."],
    ["How thick the plate is, mm (25.4 if left).", "How thick the plate is, in (1 if left)."],
    ["mm across the round shaft", "in across the round shaft"],
    ["mm; 0: 0.3 of the bore (assumed)", "in; 0: 0.3 of the bore (assumed)"],
    ["mm; 0: 2.54 (assumed)", "in; 0: 0.1 (assumed)"],
    ["mm across; Honda 25.4 to 50.8", "in across; Honda 1 to 2"],
  ]) assert.equal(unitsSaid(mm!), inch!, mm!);
});

test("what names no length is left: screw sizes, counts, a number to be typed as written, the units a box takes", () => {
  units.system = "in";
  for (const s of ["M3 screws, 2 holes", "Click Thickness and type 40mm.", "a unit after the number is mm, cm, m, in", "Millimetres", "mm"]) assert.equal(unitsSaid(s), s);
});

test("a translation is turned by what the English says", () => {
  units.system = "in";
  assert.equal(unitsSaid("from 25.4 to 50.8 mm across", "de 25.4 à 50.8 mm de large"), "de 1 à 2 in de large");
  assert.equal(unitsSaid("2 holes, 2 mm apart", "2 trous, à 2 mm l'un de l'autre"), "2 trous, à 0.0787 in l'un de l'autre");
  assert.equal(unitsSaid("5 mm deep", "深さ 5 ミリ"), "深さ 0.1969 in");
});

test("a fraction format writes the inch mark, and the person's own words are not touched", () => {
  units.system = "in";
  asTyped.add("plate 3 mm");
  assert.equal(unitsSaid("plate 3 mm is 25.4 mm thick"), "plate 3 mm is 1 in thick");
  lengthFormat.kind = "fractional";
  assert.equal(unitsSaid("is 12.7 mm thick"), 'is 1/2" thick');
});

test("a filled box in inches has six decimals at most and reads back as the same size", () => {
  units.system = "in";
  for (const mm of [0.1, 2, 8, 10, 12.3456, 100, 250.25]) {
    const text = lengthTypedText(mm);
    assert.ok((text.split(".")[1] ?? "").length <= 6, text);
    assert.equal(typedLength(text), mm, text);
  }
  assert.ok((lengthExactText(1).split(".")[1] ?? "").length <= 6);
});

test("a cam opened again keeps the sizes of the boxes that are not typed in", () => {
  for (const system of ["mm", "in"] as const) {
    units.system = system;
    const spec = { kind: "eccentric" as const, diameter: 40.123456, lift: 3.000007, hole: 8 };
    const t = editCamTool({ id: "g_1", plane: worldRef("XY"), at: [0, 0, 0], spec: { teeth: 0, module: 0, cam: spec } as never });
    const made = camSpecOf(t)!;
    assert.equal(made.diameter, spec.diameter, system);
    assert.equal(made.lift, spec.lift, system);
    assert.equal(camSpecOf(camTyped(t, 0, "2in"))!.diameter, 50.8);
  }
});

test("the module is shown and typed as a length", () => {
  const t = { ...armTool("gear"), plane: worldRef("XY"), points: [[0, 0, 0] as [number, number, number]], cursor: [20, 0, 0] as [number, number, number], sized: true as const };
  units.system = "in";
  const field = inUnits(entryOf(emptyScene(), t, null))!.fields.find((f) => f.label === "Module")!;
  assert.equal(field.unit, "in");
  assert.ok(Number(field.value) < 0.2, field.value);
});

test("a repeat along a path opened again in inches shows inches and reads the same rule", () => {
  units.system = "in";
  assert.equal(pathRepeatStart().value, lengthTypedText(20));
  const before = { by: "distance", value: "20", ends: "fit", startInset: "0", endInset: "0", corners: "ignore", offset: "0", turn: "keep", reverse: "start", shift: "0" };
  const n = pathRepeatNumbers({ ...before, value: lengthTypedText(20), offset: lengthTypedText(2) });
  assert.ok(n.ok && n.value.rules.spacing.by === "distance" && n.value.rules.spacing.distance === 20 && n.value.rules.offset === 2);
});
