// The PDF of a drawing in the scripts Helvetica and DejaVu Sans lack (`dec_drawings`, `in_3341`, `in_3342`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { prepareShaper, runsOf, type FontBytes, type FontId } from "../src/operation/pdfscripts.ts";
import { pdfCanWrite, pdfOf } from "../src/operation/sheetpdf.ts";
import { drawingPdf } from "../src/interaction/drawings.ts";
import { newDrawing } from "../src/operation/drawing.ts";
import { language, loadLanguage, t } from "../src/shared/i18n.ts";

const FILES: Record<FontId, string> = { latin: "NotoSans", sc: "NotoSansSC", tc: "NotoSansTC", jp: "NotoSansJP", kr: "NotoSansKR", deva: "NotoSansDevanagari", beng: "NotoSansBengali", thai: "NotoSansThai" };
const asked: FontId[] = [];
const fonts: FontBytes = async (id) => { asked.push(id); return gunzipSync(readFileSync(new URL(`../vendor/fonts/${FILES[id]}.ttf.gz`, import.meta.url))); };
const text = (b: Uint8Array): string => Buffer.from(b).toString("latin1");
const page = (words: string) => [{ size: [210, 297] as [number, number], ops: [{ k: "text" as const, at: [20, 20] as [number, number], text: words, size: 5, anchor: "start" as const, layer: "text" as const }] }];

test("a sign no font has fetches one of the big fonts at most, not all four", async () => {
  const got: FontId[] = [];
  const shaper = await prepareShaper(["⌀5"], "de", async (id) => { got.push(id); return fonts(id); });
  assert.equal(shaper.can("⌀5"), false);
  assert.ok(got.every((id) => id === "latin" || id === "sc"), got.join());
});

test("the sheet says its words in Japanese, and in English with a note when the font cannot be fetched", async () => {
  await loadLanguage("ja");
  language.code = "ja";
  const pages = [{ d: newDrawing("d1", "図面", false), lines: {}, no: [1, 1] as [number, number] }];
  const bad = await drawingPdf(pages, "図面", async () => { throw new Error("offline"); }); // (first: a font once fetched is kept)
  const good = await drawingPdf(pages, "図面", fonts);
  const company = t("Company");
  language.code = "en";
  assert.equal(bad.short, true);
  assert.ok(text(bad.bytes).includes("(Company)"));
  assert.equal(good.short, false);
  assert.ok(!text(good.bytes).includes("(Company)") && company !== "Company");
});

test("a run of one font each: digits and spaces go with their neighbours, Chinese characters follow the language", () => {
  const all = (): boolean => true;
  assert.deepEqual(runsOf("ab 中 12", "zh", all)!.map((r) => r.font), ["latin", "sc"]);
  assert.equal(runsOf("図", "ja", all)![0]!.font, "jp");
  assert.equal(runsOf("圖", "zhtw", all)![0]!.font, "tc");
  assert.equal(runsOf("漢かな", "de", all)!.length, 1); // (kana says Japanese)
  assert.equal(runsOf("漢", "de", all)![0]!.font, "sc");
  assert.equal(runsOf("x", "en", () => false), null);
});

test("each script is drawn as outlines, only its own fonts are fetched, and the file stays small", async () => {
  for (const [lang, words, own] of [["zh", "图纸 12", "sc"], ["zhtw", "圖紙", "tc"], ["ja", "図面の尺度", "jp"], ["ko", "도면 척도", "kr"], ["hi", "हिन्दी क्षेत्र", "deva"], ["bn", "বাংলা ক্ষেত্র", "beng"], ["th", "ภาษาไทย ที่นี่", "thai"], ["vi", "Tiếng Việt", "latin"]] as const) {
    assert.equal(pdfCanWrite(words), false, lang);
    const shaper = await prepareShaper([words], lang, fonts);
    assert.ok(pdfCanWrite(words, shaper), lang);
    assert.ok(shaper.shape(words).glyphs.length > 1, lang);
    assert.ok(asked.includes(own), lang);
    const pdf = text(pdfOf(page(words), words, shaper));
    assert.doesNotMatch(pdf, /\(\?+[ )]/, lang);
    assert.match(pdf, / c\n| c /, lang);
    assert.match(pdf, /\/Title <FEFF/, lang);
    assert.ok(pdf.length < 60_000, `${lang} ${pdf.length}`);
  }
});

test("Hindi is shaped: the vowel sign i is drawn before its consonant, and a conjunct is one shape", async () => {
  const shaper = await prepareShaper(["कि क्ष"], "hi", fonts);
  const [ka, i] = [shaper.shape("क").glyphs[0]!.path, shaper.shape("कि").glyphs];
  assert.equal(i.at(-1)!.path, ka);
  assert.equal(shaper.shape("क्ष").glyphs.length, 1);
});
