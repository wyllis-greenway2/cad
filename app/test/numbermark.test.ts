// The decimal mark (`dec_number_marks`, `in_3057`): the point or comma a number is shown with. Written to be run in a testing session, not run when written.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { decimalMark, markNow, withMark, toPlaces, typedNumber } from "../src/shared/numbers.ts";
import { language } from "../src/shared/i18n.ts";

afterEach(() => { decimalMark.choice = "auto"; language.code = "en"; });

test("[in_3057] Auto follows the language: a comma in German, a point in English and Japanese", () => {
  decimalMark.choice = "auto";
  language.code = "de"; assert.equal(markNow(), ","); assert.equal(toPlaces(12.5, 2), "12,5");
  language.code = "en"; assert.equal(markNow(), "."); assert.equal(toPlaces(12.5, 2), "12.5");
  language.code = "ja"; assert.equal(markNow(), ".");
});

test("[in_3057] Point and Comma are the person's own choice, whatever the language", () => {
  language.code = "de"; decimalMark.choice = "point"; assert.equal(toPlaces(12.5, 2), "12.5");
  language.code = "en"; decimalMark.choice = "comma"; assert.equal(toPlaces(12.5, 2), "12,5");
});

test("[in_3057] a shown number is read back as the same number, and whole numbers are untouched", () => {
  decimalMark.choice = "comma";
  assert.equal(typedNumber(toPlaces(12.25, 2)), 12.25);
  assert.equal(toPlaces(7, 2), "7");
  assert.equal(withMark("12.5 × 3.25 mm"), "12,5 × 3,25 mm");
});
