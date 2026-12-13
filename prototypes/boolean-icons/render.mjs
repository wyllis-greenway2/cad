// Renders preview.html (a static file, not the app) to preview.png. Run: node render.mjs
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = createRequire(join(here, "../../app/package.json"))("playwright"); }
const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1050, height: 800 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(join(here, "preview.html")).href);
await page.screenshot({ path: join(here, "preview.png"), fullPage: true });
if (process.argv[2]) await page.screenshot({ path: process.argv[2], clip: { x: 0, y: 0, width: 1050, height: 800 }, scale: "device" });
await browser.close();
