// Languages (`q_languages`, `in_3036`): the English text is its own key; `t` gives the text in the language chosen, or the English when that language has no entry for it (never a guess).
// The tables are in `locales/` and `tools/check_i18n.py` keeps them from drifting from the English in the code. `{0}`, `{1}` in a text are filled from the arguments.
import { ES } from "../locales/es.ts";
import { FR } from "../locales/fr.ts";
import { DE } from "../locales/de.ts";

export const LANGUAGES = [{ code: "en", name: "English" }, { code: "es", name: "Español" }, { code: "fr", name: "Français" }, { code: "de", name: "Deutsch" }] as const;
export type LanguageCode = (typeof LANGUAGES)[number]["code"];
const TABLES: Record<string, Record<string, string>> = { es: ES, fr: FR, de: DE };
export const language: { code: LanguageCode } = { code: "en" };
export const isLanguage = (x: unknown): x is LanguageCode => LANGUAGES.some((l) => l.code === x);
/** The text in the language chosen. */
export function t(text: string, ...args: (string | number)[]): string {
  const out = TABLES[language.code]?.[text] ?? text;
  return args.length ? out.replace(/\{(\d+)\}/g, (m, i: string) => String(args[Number(i)] ?? m)) : out;
}
