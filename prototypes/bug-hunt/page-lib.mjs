// scratch harness: drive the app in a headless page as a person would
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
export const OUT = process.env.OUT ?? "/tmp/";
export async function open(url = process.env.URL ?? "http://localhost:5210/", { init = null } = {}) {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 687 }, deviceScaleFactor: 1 });
  const log = [];
  page.on("console", (m) => { const t = m.text(); if (m.type() === "error" || m.type() === "warning" || /\[tool region\]/.test(t)) log.push(`[${m.type()}] ${t.slice(0, 400)}`); });
  page.on("pageerror", (e) => log.push("[pageerror] " + String(e).slice(0, 400) + " @ " + (e.stack ?? "").split("\n").slice(1, 4).join(" | ")));
  if (init) await page.addInitScript(init); // (run in the page before the app starts: to watch its threads, say)
  await page.goto(url);
  await page.waitForFunction(() => !!window.__cad?.state, null, { timeout: 60000 });
  const ev = (f, a) => page.evaluate(f, a);
  const h = {
    browser, page, log, ev,
    shot: (name) => page.screenshot({ path: OUT + name + ".png" }),
    wait: (ms) => page.waitForTimeout(ms),
    load: async (file) => { const text = readFileSync(file, "utf8"); const r = await ev((t) => window.__cad.openText(t), text); await h.settle(); return r; },
    proj: (p) => ev((p) => { const r = window.__cad.project(p); return r; }, p),
    kernel: () => ev(() => { const s = window.__cad.snapshot(); return { k: s.kernel, msg: s.message, op: s.op, tool: s.tool, sel: s.selection, steps: s.scene?.steps, conflict: s.conflict }; }),
    snap: () => ev(() => window.__cad.snapshot()),
    // wait until the kernel has answered and nothing is animating
    settle: async (ms = 400) => { for (let i = 0; i < 80; i++) { await page.waitForTimeout(150); const s = await ev(() => { const s = window.__cad.snapshot(); return { lag: s.lagging, an: s.animating, op: window.__cad.opening }; }); if (!s.an && !s.op && i > 2) break; } await page.waitForTimeout(ms); },
    orbit: async (dx, dy, from = [900, 500]) => { await page.mouse.move(from[0], from[1]); await page.mouse.down({ button: "right" }); const n = 12; for (let i = 1; i <= n; i++) { await page.mouse.move(from[0] + dx * i / n, from[1] + dy * i / n); await page.waitForTimeout(16); } await page.mouse.up({ button: "right" }); await page.waitForTimeout(250); },
    click: async (x, y) => { await page.mouse.move(x, y); await page.waitForTimeout(120); await page.mouse.click(x, y); await page.waitForTimeout(350); },
    click3: async (p) => { const r = await h.proj(p); await h.click(r.x ?? r[0], r.y ?? r[1]); return r; },
    drag: async (a, b, { steps = 20, pause = 30, hold = 0, shots = null } = {}) => { await page.mouse.move(a[0], a[1]); await page.waitForTimeout(150); await page.mouse.down(); for (let i = 1; i <= steps; i++) { await page.mouse.move(a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps); await page.waitForTimeout(pause); if (shots && i % shots.every === 0) await h.shot(`${shots.name}_${String(i).padStart(2, "0")}`); } if (hold) await page.waitForTimeout(hold); if (shots) await h.shot(`${shots.name}_held`); await page.mouse.up(); await page.waitForTimeout(300); },
    close: () => browser.close(),
  };
  return h;
}
