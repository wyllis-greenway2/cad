// The Decimals choice of the settings page (`dec_feature_tolerances_decimals`, `in_2703`, `in_2704`): how many decimal places lengths and angles are shown with. Standard is what the app showed before the
// choice existed (2 in mm, 4 in inches, 2 for an angle, zeros at the end not written); it changes what is shown and nothing that is kept or read back.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { decimals, DECIMAL_CHOICES, decimalsToText, decimalsFromText, placesText, boxText, angleText, angleBoxText, roundedText } from "../src/shared/numbers.ts";
import { units, lengthText, lengthBoxText, lengthWithUnit, roughLength, roughLengthText, areaText } from "../src/shared/units.ts";
import { inUnits } from "../src/interaction/entry.ts";
import type { Entry } from "../src/interaction/entry.ts";
import { inUnitsText } from "../src/interaction/measure.ts";

afterEach(() => { units.system = "mm"; decimals.places = null; });

test("[in_2704] Standard is what was shown before: up to 2 places in mm, 4 in inches, 2 for an angle, and zeros at the end are not written", () => {
  assert.equal(decimals.places, null, "Standard unless the person chose");
  assert.equal(lengthText(12.3456), "12.35"); assert.equal(lengthText(12.5), "12.5"); assert.equal(lengthText(12), "12");
  assert.equal(angleText(33.3333), "33.33"); assert.equal(angleText(90), "90");
  assert.equal(areaText(10.006), "10.01");
  units.system = "in";
  assert.equal(lengthText(3), "0.1181"); assert.equal(lengthText(25.4), "1");
  assert.equal(angleText(33.3333), "33.33", "an angle is the same in both number systems");
});

test("[in_2704] a number of places chosen is used for lengths, areas and angles alike, in the number system in use", () => {
  decimals.places = 3;
  assert.equal(lengthText(12.34567), "12.346"); assert.equal(angleText(33.33333), "33.333"); assert.equal(areaText(10.0006), "10.001");
  assert.equal(lengthText(12.5), "12.5", "zeros at the end are still not written");
  decimals.places = 0;
  assert.equal(lengthText(12.5), "13"); assert.equal(angleText(44.4), "44"); assert.equal(lengthText(-0.2), "0", "a small negative is 0, not -0");
  units.system = "in";
  decimals.places = 1;
  assert.equal(lengthText(25.4 * 1.26), "1.3", "the places are of the inch, not of the millimetre");
  decimals.places = 4;
  assert.equal(lengthText(3), "0.1181");
});

test("[in_2704] a number that is neither a length nor an angle keeps its two places", () => {
  decimals.places = 4;
  assert.equal(roundedText(1.23456), "1.23");
  decimals.places = 0;
  assert.equal(roundedText(1.25), "1.25");
});

test("[in_2704] the text of a box that is read back is never coarser than Standard: fewer places are for showing only", () => {
  decimals.places = 0;
  assert.equal(lengthText(12.5), "13"); assert.equal(lengthBoxText(12.5), "12.5", "a box that opened at 13 would make the size 13 by an Enter alone");
  assert.equal(angleBoxText(33.25), "33.25"); assert.equal(boxText(1.234, 2), "1.23"); assert.equal(placesText(1.234, 2), "1");
  decimals.places = 4;
  assert.equal(lengthBoxText(12.34567), "12.3457", "more places are shown in a box too");
  units.system = "in"; decimals.places = 1;
  assert.equal(lengthBoxText(3), "0.1181");
});

test("[in_2704] a length said in a sentence carries the unit in use, and a rough one is a place coarser while the choice is Standard", () => {
  assert.equal(lengthWithUnit(12.346), "12.35 mm"); assert.equal(roughLength(12.346), "12.3 mm"); assert.equal(roughLengthText(4), "4");
  units.system = "in";
  assert.equal(lengthWithUnit(25.4), "1 in"); assert.equal(roughLength(3), "0.118 in");
  decimals.places = 2;
  assert.equal(roughLength(3), "0.12 in", "a chosen number of places is used as it is");
});

test("[in_2704] the choices offered are Standard and 0 to 4, and what is kept in the browser reads back; anything else kept there is Standard", () => {
  assert.deepEqual([...DECIMAL_CHOICES], [null, 0, 1, 2, 3, 4]);
  for (const c of DECIMAL_CHOICES) assert.equal(decimalsFromText(decimalsToText(c)), c);
  for (const t of [null, "", "standard", "7", "-1", "1.5", "x"]) assert.equal(decimalsFromText(t), null, String(t));
});

test("[in_2704] a bubble's live length in inches is rounded once, at the places chosen (it was rounded to two places of a millimetre first)", () => {
  const e: Entry = { unit: "mm", fields: [{ label: "A", value: "12.7", active: true, typed: false }, { label: "B", value: "2", active: false, typed: true }] };
  units.system = "in"; decimals.places = 1;
  assert.deepEqual(inUnits(e).fields.map((f) => f.value), ["0.5", "2"], "what was typed stays as typed");
  decimals.places = null;
  assert.deepEqual(inUnits(e).fields.map((f) => f.value), ["0.5", "2"]);
});

test("[in_2704] the Measure report in inches is written at the places chosen", () => {
  units.system = "in";
  assert.equal(inUnitsText("25.4 mm"), "1 in"); assert.equal(inUnitsText("3 mm"), "0.1181 in");
  decimals.places = 2;
  assert.equal(inUnitsText("3 mm"), "0.12 in");
});
