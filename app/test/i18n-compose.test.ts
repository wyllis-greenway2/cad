import { test } from "node:test";
import assert from "node:assert/strict";
import { language, loadLanguage, translateText } from "../src/shared/i18n.ts";

const de = async (text: string): Promise<string | null> => { await loadLanguage("de"); language.code = "de"; try { return translateText(text); } finally { language.code = "en"; } };

test("a sentence put together by the page is said whole in the language: no English part is left", async () => {
  assert.equal(await de("Push / pull: Enter or a right click applies, Esc cancels"), "Drücken / Ziehen: Enter oder Rechtsklick wendet an, Esc bricht ab");
  assert.equal(await de("Spiral: how far it advances in a turn (mm): type a number and press Enter"), "Spirale: wie weit sie pro Windung vorrückt (mm): Zahl eingeben und Enter drücken");
  assert.equal(await de("saved part.cad.json"), "part.cad.json gespeichert"); // (an addition that is empty still matches its sentence)
  assert.match((await de("That mate would leave these standing mates unable to hold at once: coincident between Body 1 and Body 2. Take one of them away or change it first, or change something else"))!, /^Diese Verbindung .*deckungsgleich zwischen Körper 1 und Körper 2/);
  assert.equal(await de("Select a closed figure first"), await de("select a closed figure first").then((s) => s![0]!.toUpperCase() + s!.slice(1)));
  assert.equal(await de("Open Sketch"), "Skizze öffnen");
  assert.match((await de("Working the model out…"))!, /…$/);
});
