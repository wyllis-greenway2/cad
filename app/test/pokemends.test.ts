// Mends found by using the app in a browser on a desktop and a phone size.
import { test } from "node:test";
import assert from "node:assert/strict";
import { capitalFirst, loadLanguage, language, translateText } from "../src/shared/i18n.ts";
import { restoredSaid } from "../src/ui/doctorbar.ts";

test("a message starts with a capital, but a file's name it starts with is left as it is", () => {
  assert.equal(capitalFirst("imported a.stl: a body"), "Imported a.stl: a body");
  assert.equal(capitalFirst("dk-model.stl importiert: ein Körper"), "dk-model.stl importiert: ein Körper");
  assert.equal(capitalFirst("bracket.cad.json: opened"), "bracket.cad.json: opened");
  assert.equal(capitalFirst("nothing selected. Pick a face."), "Nothing selected. Pick a face.");
});

test("a translated import message keeps the file's name as the person has it", async () => {
  await loadLanguage("de");
  language.code = "de";
  try {
    for (const name of ["dk-model.stl", "dk-model.3mf", "my part.stl"]) {
      const shown = translateText(capitalFirst(`imported ${name}: 1 piece as a sketch`))!; // (as the page does it: capital first, then the watcher)
      assert.ok(shown.startsWith(`${name} importiert`), shown);
    }
    assert.match(translateText("Imported a.stl: 1 piece as a sketch") ?? "", /^a\.stl importiert/);
  } finally { language.code = "en"; }
});

test("one restored surface is said as one", () => {
  assert.equal(restoredSaid(1, 0.0123), "1 curved surface restored, edges move up to 0.012 mm");
  assert.equal(restoredSaid(3, 0.5), "3 curved surfaces restored, edges move up to 0.5 mm");
});
