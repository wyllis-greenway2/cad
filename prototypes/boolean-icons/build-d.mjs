// Set D (in_2702): lines only, the same two circles in all four; dashed = cut away, solid = kept.
// Run: node build-d.mjs   (writes set-d/*.svg, icons-paste-d.ts.txt, preview-d.html and preview-d.png; a static page, not the app)
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
// circles of radius 4.4 at (5.6, 8) and (10.4, 8); they cross at x = 8, y = 8 -/+ 3.69
const R = 4.4, T = "8 4.31", B = "8 11.69", D = 'stroke-dasharray="1.5 1.7"';
const arc = (from, to, large, sweep) => `M${from}A${R} ${R} 0 ${large} ${sweep} ${to}`;
const leftOuter = arc(T, B, 1, 0), rightOuter = arc(T, B, 1, 1); // the big arcs outside the overlap
const leftInner = arc(T, B, 0, 1), rightInner = arc(T, B, 0, 0); // left circle's arc inside the right one; right circle's inside the left
const p = (d, dash = "") => `<path d="${d}"${dash ? " " + dash : ""}/>`;
const icons = {
  union: p(leftOuter) + p(rightOuter),                                  // one merged outline
  subtract: p(rightOuter) + p(rightInner) + p(leftOuter, D),            // in_2703, solid and dashed swapped: the whole right circle solid, over the left one, which is dashed
  "subtract-bite": p(rightOuter) + p(leftInner) + p(leftOuter, D),      // variant, swapped too: the bite out of the right circle solid, the left dashed
  intersect: p(leftInner) + p(rightInner) + p(leftOuter, D) + p(rightOuter, D), // the lens solid, the rest dashed
  parts: p(leftOuter) + p(leftInner) + p(rightOuter) + p(rightInner),  // two whole circles, both drawn through
};
const svg = (inner, px = 15) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="${px}" height="${px}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
for (const [k, v] of Object.entries(icons)) writeFileSync(join(here, "set-d", k + ".svg"), svg(v) + "\n");
writeFileSync(join(here, "icons-paste-d.ts.txt"), Object.entries(icons).map(([k, v]) => `  ${JSON.stringify(k)}: svg('${v}'),`).join("\n") + "\n");
const names = { union: "Add", subtract: "Subtract", "subtract-bite": "Subtract (variant)", intersect: "Intersect", parts: "Parts" };
const row = (px, bg, fg) => `<div class="row" style="background:${bg};color:${fg}">${Object.entries(icons).map(([k, v]) => `<div class="cell">${svg(v, px)}<span>${names[k]}</span></div>`).join("")}</div>`;
writeFileSync(join(here, "preview-d.html"), `<!doctype html><meta charset="utf-8"><style>body{font:13px system-ui;margin:20px;background:#fff;color:#222}.row{display:flex;gap:28px;padding:16px 20px;border-radius:8px;margin:10px 0;align-items:flex-end}.cell{display:flex;flex-direction:column;align-items:center;gap:8px;min-width:110px}span{font-size:12px;opacity:.8}</style>
<h3>Set D: lines only, dashed = cut away (in_2702)</h3><p>Top: the menu's real size (15 px). Below: 3x and 8x, light and dark.</p>
${row(15, "#f4f4f2", "#222")}${row(15, "#2a2d33", "#e8e8e8")}${row(45, "#f4f4f2", "#222")}${row(120, "#f4f4f2", "#222")}${row(120, "#2a2d33", "#e8e8e8")}`);
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = createRequire(join(here, "../../app/package.json"))("playwright"); }
const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(join(here, "preview-d.html")).href);
await page.screenshot({ path: join(here, "preview-d.png"), fullPage: true });
await browser.close();
