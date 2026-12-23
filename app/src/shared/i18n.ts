// Languages (`q_languages`, `in_3036`): the English text is its own key; `t` gives the text in the language chosen, or the English when that language has no entry for it (never a guess).
// Only the chosen language's table is fetched (`loadLanguage`): all of them were most of the app's download.
// The tables are in `locales/` and `tools/check_i18n.py` keeps them from drifting from the English in the code. `{0}`, `{1}` in a text are filled from the arguments.

export const LANGUAGES = [{ code: "en", name: "English" }, { code: "es", name: "Español" }, { code: "fr", name: "Français" }, { code: "de", name: "Deutsch" }, { code: "pt", name: "Português (Brasil)" }, { code: "it", name: "Italiano" }, { code: "zh", name: "简体中文" }, { code: "ja", name: "日本語" }, { code: "ko", name: "한국어" }, { code: "tr", name: "Türkçe" }, { code: "zhtw", name: "繁體中文" }, { code: "nl", name: "Nederlands" }, { code: "pl", name: "Polski" }, { code: "hi", name: "हिन्दी" }, { code: "id", name: "Bahasa Indonesia" }, { code: "vi", name: "Tiếng Việt" }, { code: "th", name: "ไทย" }, { code: "bn", name: "বাংলা" }, { code: "sv", name: "Svenska" }, { code: "da", name: "Dansk" }, { code: "fi", name: "Suomi" }, { code: "cs", name: "Čeština" }] as const;
export type LanguageCode = (typeof LANGUAGES)[number]["code"];
const TABLES: Record<string, Record<string, string>> = {};
const LOADERS: Record<string, () => Promise<Record<string, string>>> = { es: () => import("../locales/es.ts").then((m) => m.ES), fr: () => import("../locales/fr.ts").then((m) => m.FR), de: () => import("../locales/de.ts").then((m) => m.DE), pt: () => import("../locales/pt.ts").then((m) => m.PT), it: () => import("../locales/it.ts").then((m) => m.IT), zh: () => import("../locales/zh.ts").then((m) => m.ZH), ja: () => import("../locales/ja.ts").then((m) => m.JA), ko: () => import("../locales/ko.ts").then((m) => m.KO), tr: () => import("../locales/tr.ts").then((m) => m.TR), zhtw: () => import("../locales/zhtw.ts").then((m) => m.ZHTW), nl: () => import("../locales/nl.ts").then((m) => m.NL), pl: () => import("../locales/pl.ts").then((m) => m.PL), hi: () => import("../locales/hi.ts").then((m) => m.HI), id: () => import("../locales/id.ts").then((m) => m.ID), vi: () => import("../locales/vi.ts").then((m) => m.VI), th: () => import("../locales/th.ts").then((m) => m.TH), bn: () => import("../locales/bn.ts").then((m) => m.BN), sv: () => import("../locales/sv.ts").then((m) => m.SV), da: () => import("../locales/da.ts").then((m) => m.DA), fi: () => import("../locales/fi.ts").then((m) => m.FI), cs: () => import("../locales/cs.ts").then((m) => m.CS) };
export const language: { code: LanguageCode } = { code: "en" };
export const isLanguage = (x: unknown): x is LanguageCode => LANGUAGES.some((l) => l.code === x);
/** The text in the language chosen. */
export function t(text: string, ...args: (string | number)[]): string {
  const out = TABLES[language.code]?.[text] ?? text;
  return args.length ? out.replace(/\{(\d+)\}/g, (m, i: string) => String(args[Number(i)] ?? m)) : out;
}

// ---- text that is already on the page ----
// The English text is the key, so a text of the page, as it is drawn, is looked up as it stands: the whole text, or, when the key has pieces ({0}, {1}), a pattern whose pieces are the numbers and names in it.
// This is what `ui/translate.ts` uses for every text node and tooltip of the page (`dec_languages`): nothing has to be wrapped in `t` for it to be shown in the language chosen, it only has to be in the tables.
type Pattern = { re: RegExp; order: number[]; to: string; fixed: number; pieces: boolean };
/** the lesson sentences made from a menu name (`dec_mini_lessons`): the names put into them are translated too. Only these: a piece of another text may be a name the person typed. */
const NAMED = new Set(["Choose {0}", "Open {0}", "Pick {0}", "Pick the {0}", "Pick the keyed {0}", "Click {0} in the menu.", "Click {0}, then {1}.", "Click Models, Gears, then {0}.", "Click the gear icon, then {0}.", "Click the top of the {0}."]);
/** a name, or a list of names with commas (a menu's own name may have one: the longest run that is in the table is taken) */
const named = (table: Record<string, string>, text: string): string | null => {
  const parts = text.split(", "), out: string[] = [];
  for (let i = 0; i < parts.length; ) {
    let j = parts.length;
    while (j > i + 1 && table[parts.slice(i, j).join(", ")] === undefined) j--;
    const run = parts.slice(i, j).join(", ");
    const to = table[run];
    if (to === undefined) return null; // (not a menu's name: the sentence is not this one)
    out.push(to);
    i = j;
  }
  return out.join(", ");
};
/** a line as a device says it (a tap for a click) that has no entry of its own is shown as the translation of the line it was made from */
const sources = new Map<string, string>();
export function alias(shown: string, source: string): void { if (shown !== source) sources.set(shown, source); }
const compiled = new Map<string, Pattern[]>();
const cache = new Map<string, string | null>();
const patternsOf = (code: string): Pattern[] => {
  let list = compiled.get(code);
  if (list) return list;
  list = [];
  for (const [key, to] of Object.entries(TABLES[code] ?? {})) {
    if (!/\{\d+\}/.test(key)) continue;
    const order: number[] = []; let src = "", last = 0;
    for (const m of key.matchAll(/\{(\d+)\}/g)) { src += key.slice(last, m.index).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(.+?)"; order.push(Number(m[1])); last = m.index + m[0].length; }
    src += key.slice(last).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    list.push({ re: new RegExp(`^${src}$`, "s"), order, to, fixed: key.replace(/\{\d+\}/g, "").length, pieces: NAMED.has(key) });
  }
  list.sort((a, b) => b.fixed - a.fixed);
  compiled.set(code, list);
  return list;
};
const lookup = (text: string): string | null => {
  const table = TABLES[language.code];
  if (!table) return null;
  const hit = table[text];
  if (hit !== undefined) return hit;
  if (text.length < 4 || !/[A-Za-z]{3}/.test(text)) return null;
  for (const p of patternsOf(language.code)) {
    const m = p.re.exec(text);
    if (!m) continue;
    const got = m.slice(1).map((piece) => (p.pieces ? named(table, piece) : defaultName(piece)));
    if (got.includes(null)) continue;
    return p.to.replace(/\{(\d+)\}/g, (x, i: string) => { const at = p.order.indexOf(Number(i)); return at < 0 ? x : got[at]!; });
  }
  const from = sources.get(text);
  return from === undefined ? numbered(text) : lookup(from);
};
/** A word the app has with a number after it, the name it gives a sketch, a body or a History row ("Sketch 1", "Extrude 20 mm"): the word in the language, the number as it is. Null when it is not one. */
const numbered = (text: string): string | null => {
  const m = /^([A-Z][A-Za-z]*(?: \/ [a-z]+)?)( -?\d+(?:[.,]\d+)?(?: ?(?:mm|in|°|"))?(?: [XYZ])?)$/.exec(text);
  if (!m || (/^ -?\d+(?:[.,]\d+)?$/.test(m[2]!) && m[1] !== "Sketch" && m[1] !== "Body")) return null; // (a bare number after any other word is a name the person typed, "Box 2", and stays as typed)
  const table = TABLES[language.code]!;
  const word = table[`${m[1]} {0}`]?.replace("{0}", m[2]!.slice(1)) ?? (table[m[1]!] === undefined ? undefined : table[m[1]!] + m[2]!);
  return word ?? null;
};
/** A name the app gave ("Sketch 1", "Body 2") inside a longer text is shown in the language too; a name the person typed is left alone. */
const defaultName = (piece: string): string => (/^(Sketch|Body) \d+$/.test(piece) ? numbered(piece) ?? piece : piece);
/** A History row's two parts ("Body 1 · Extrude 20 mm"), each on its own. */
const joined = (text: string): string | null => {
  if (!text.includes(" · ")) return null;
  let found = false;
  const out = text.split(" · ").map((part) => { const to = lookup(part); if (to !== null) found = true; return to ?? part; });
  return found ? out.join(" · ") : null;
};
/** Fetches a language's table, once. Until it is here its texts show in English. */
export async function loadLanguage(code: LanguageCode): Promise<void> {
  const load = LOADERS[code];
  if (!load || TABLES[code]) return;
  TABLES[code] = await load();
  compiled.delete(code);
  cache.clear(); // (what was looked up before the table came has no translation kept)
}
/** A text of the page in the language chosen, or null when it has no translation (a text that starts with a capital where its key does not, or the reverse, is found too). */
export function translateText(text: string): string | null {
  if (language.code === "en") return null;
  const key = language.code + "|" + text;
  const kept = cache.get(key);
  if (kept !== undefined) return kept;
  let out = lookup(text) ?? joined(text);
  if (out === null && /^[A-Z]/.test(text)) { const low = lookup(text[0]!.toLowerCase() + text.slice(1)); if (low !== null) out = low[0]!.toUpperCase() + low.slice(1); }
  else if (out === null && /^[a-z]/.test(text)) { const up = lookup(text[0]!.toUpperCase() + text.slice(1)); if (up !== null) out = up[0]!.toLowerCase() + up.slice(1); }
  if (cache.size > 4000) cache.clear();
  cache.set(key, out);
  return out;
}
