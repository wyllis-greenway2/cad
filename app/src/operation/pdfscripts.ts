// THE LETTERS A PDF HAS NO FONT OF ITS OWN FOR (`dec_drawings`, `in_3341`, `in_3342`): Chinese, Japanese, Korean, Hindi, Bengali, Thai, Vietnamese and whatever else Noto Sans holds, shaped by HarfBuzz (conjuncts,
// vowel reordering, mark placement) into glyph outlines that `sheetpdf.ts` fills. The fonts' bytes are asked of the caller (`platform/fonts.ts` in the page, the files in a test) and only for the letters in the
// words given; HarfBuzz itself is loaded then too.

export type FontId = "latin" | "sc" | "tc" | "jp" | "kr" | "deva" | "beng" | "thai";
export type FontBytes = (id: FontId) => Promise<Uint8Array>;
/** One glyph of a word: its outline (`M x y`, `L`, `Q`, `C`, `Z`, y up) and where it stands, the path's units and the place both times `scale` in letter sizes. */
export interface Glyph { path: string; x: number; y: number; scale: number }
export interface Shaped { /** how far the pen moves over the word, in letter sizes */ width: number; glyphs: Glyph[] }
export interface Shaper { /** every letter of the word is in a font that was fetched */ can(text: string): boolean; shape(text: string): Shaped }

const CJK: readonly FontId[] = ["sc", "tc", "jp", "kr"];
/** The language tag HarfBuzz is told, for the forms a font has per language. */
const TAGS: Readonly<Record<string, string>> = { zh: "zh-Hans", zhtw: "zh-Hant" };
/** The font of the Chinese characters and the punctuation of those scripts, by the app's language; kana or Hangul in the same word say it better. */
const hanFont = (word: string, lang: string): FontId => (/[\u3040-\u30ff\u31f0-\u31ff\uff66-\uff9f]/.test(word) ? "jp" : /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(word) ? "kr" : lang === "ja" ? "jp" : lang === "zhtw" ? "tc" : lang === "ko" ? "kr" : "sc");
/** The font a letter asks for by its script, or null for one that goes with its neighbours (a space, a digit, punctuation, a joiner, the danda of Hindi and Bengali). */
function scriptOf(c: number, han: FontId): FontId | null {
  if (c === 0x964 || c === 0x965 || c === 0x200c || c === 0x200d || c < 0x41 || (c > 0x5a && c < 0x61) || (c > 0x7a && c < 0xc0) || (c >= 0x2000 && c < 0x2e80)) return null;
  if ((c >= 0x900 && c <= 0x97f) || (c >= 0xa8e0 && c <= 0xa8ff)) return "deva";
  if (c >= 0x980 && c <= 0x9ff) return "beng";
  if (c >= 0xe00 && c <= 0xe7f) return "thai";
  if ((c >= 0x1100 && c <= 0x11ff) || (c >= 0x3130 && c <= 0x318f) || (c >= 0xac00 && c <= 0xd7af)) return "kr";
  if ((c >= 0x3040 && c <= 0x30ff) || (c >= 0x31f0 && c <= 0x31ff) || (c >= 0xff66 && c <= 0xff9f)) return "jp";
  if ((c >= 0x2e80 && c <= 0x9fff) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xffef) || (c >= 0x20000 && c <= 0x3ffff)) return han;
  return "latin";
}
/** The fonts to try for a letter, the best first. */
function wanted(c: number, word: string, lang: string, before: FontId | null): FontId[] {
  const han = hanFont(word, lang), own = scriptOf(c, han);
  const first: FontId[] = own ? [own] : before ? [before, "latin"] : ["latin", han];
  if (!own && c >= 0x2000) return [...new Set<FontId>([...first, han])]; // (a sign no font may have, "⌀": one of the big fonts is tried for it, not all four)
  return CJK.includes(first[0]!) ? [...new Set<FontId>([...first, han, ...CJK])] : first;
}

type Hb = typeof import("harfbuzzjs");
interface Loaded { font: InstanceType<Hb["Font"]>; upem: number; paths: Map<number, string> }
const loaded = new Map<FontId, Promise<Loaded>>();
let harfbuzz: Promise<Hb> | null = null;
function load(id: FontId, bytes: FontBytes): Promise<Loaded> {
  let p = loaded.get(id);
  if (!p) {
    p = (async () => {
      harfbuzz ??= import("harfbuzzjs");
      const hb = await harfbuzz;
      const face = new hb.Face(new hb.Blob(await bytes(id)));
      return { font: new hb.Font(face), upem: face.upem, paths: new Map<number, string>() };
    })();
    loaded.set(id, p);
    p.catch(() => loaded.delete(id)); // (asked for again next time: the connection may be back)
  }
  return p;
}

/** The word cut into runs of one font each; null when a letter is in none. `has` says whether a font holds a letter. */
export function runsOf(text: string, lang: string, has: (id: FontId, c: number) => boolean): { font: FontId; text: string }[] | null {
  const word = text.normalize("NFC"), out: { font: FontId; text: string }[] = [];
  for (const ch of word) {
    const c = ch.codePointAt(0)!, last = out.at(-1);
    const font = c === 0x200c || c === 0x200d ? last?.font ?? "latin" : wanted(c, word, lang, last?.font ?? null).find((id) => has(id, c));
    if (!font) return null;
    if (last && last.font === font) last.text += ch; else out.push({ font, text: ch });
  }
  return out;
}

/** A shaper for these words: the fonts their letters ask for are fetched (a fallback only when the first lacks a letter). Rejects when a font or HarfBuzz cannot be fetched. */
export async function prepareShaper(words: readonly string[], lang: string, bytes: FontBytes): Promise<Shaper> {
  const fonts = new Map<FontId, Loaded>();
  const has = (id: FontId, c: number): boolean => fonts.get(id)?.font.nominalGlyph(c) !== undefined;
  for (const text of words) {
    const word = text.normalize("NFC");
    let before: FontId | null = null;
    for (const ch of word) {
      const c = ch.codePointAt(0)!;
      if (c === 0x200c || c === 0x200d) continue;
      for (const id of wanted(c, word, lang, before)) {
        if (!fonts.has(id)) fonts.set(id, await load(id, bytes));
        if (has(id, c)) { before = id; break; }
      }
    }
  }
  const hb = fonts.size ? await harfbuzz! : null;
  return {
    can: (text) => runsOf(text, lang, has) !== null,
    shape(text) {
      const glyphs: Glyph[] = [];
      let pen = 0;
      for (const run of runsOf(text, lang, has) ?? []) {
        const f = fonts.get(run.font)!, k = 1 / f.upem;
        const buffer = new hb!.Buffer();
        buffer.addText(run.text);
        buffer.guessSegmentProperties();
        buffer.setLanguage(TAGS[lang] ?? lang);
        hb!.shape(f.font, buffer);
        for (const g of buffer.getGlyphInfosAndPositions()) {
          let path = f.paths.get(g.codepoint);
          if (path === undefined) f.paths.set(g.codepoint, (path = f.font.glyphToPath(g.codepoint)));
          if (path) glyphs.push({ path, x: pen + g.xOffset! * k, y: g.yOffset! * k, scale: k });
          pen += g.xAdvance! * k;
        }
      }
      return { width: pen, glyphs };
    },
  };
}
