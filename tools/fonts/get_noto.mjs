#!/usr/bin/env node
// Makes app/vendor/fonts/: the Noto fonts a drawing's PDF writes Chinese, Japanese, Korean, Hindi, Bengali, Thai and Vietnamese with (`dec_drawings`, `in_3330`, `in_3331`), each the whole Regular TTF packed with gzip.
//
//   node tools/fonts/get_noto.mjs      (fetches the font packages from the npm registry into a temporary folder; nothing is installed into the app)
//
// The fonts are under the SIL Open Font Licence 1.1, recorded in docs/licenses.md; their copyright notices and the licence are written to app/vendor/fonts/OFL.txt.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const out = resolve(dirname(fileURLToPath(import.meta.url)), "../../app/vendor/fonts");
/** The package, its version and the name the file is kept under. */
const FONTS = [
  ["noto-sans", "0.4.2", "NotoSans"], ["noto-sans-sc", "0.4.4", "NotoSansSC"], ["noto-sans-tc", "0.4.4", "NotoSansTC"], ["noto-sans-jp", "0.4.4", "NotoSansJP"], ["noto-sans-kr", "0.4.4", "NotoSansKR"],
  ["noto-sans-devanagari", "0.4.2", "NotoSansDevanagari"], ["noto-sans-bengali", "0.4.4", "NotoSansBengali"], ["noto-sans-thai", "0.4.2", "NotoSansThai"],
];
mkdirSync(out, { recursive: true });
const notices = [];
let licence = "";
for (const [name, version, target] of FONTS) {
  const dir = mkdtempSync(join(tmpdir(), "noto-"));
  execFileSync("npm", ["pack", `@expo-google-fonts/${name}@${version}`], { cwd: dir, stdio: "ignore" });
  execFileSync("tar", ["xzf", readdirSync(dir).find((f) => f.endsWith(".tgz"))], { cwd: dir });
  const folder = join(dir, "package", "400Regular");
  writeFileSync(join(out, `${target}.ttf.gz`), gzipSync(readFileSync(join(folder, readdirSync(folder).find((f) => f.endsWith(".ttf")))), { level: 9 }));
  const text = readFileSync(join(dir, "package", "LICENSE_FONT"), "utf8").replace(/\r/g, "");
  const at = text.indexOf("This Font Software is licensed");
  notices.push(`${target}: ${text.slice(0, at).trim()}`);
  licence = text.slice(at);
  rmSync(dir, { recursive: true, force: true });
}
writeFileSync(join(out, "OFL.txt"), `The fonts in this folder (Google Fonts' Noto Sans, Regular, unchanged, packed with gzip).\n\n${notices.join("\n")}\n\n${licence}`);
