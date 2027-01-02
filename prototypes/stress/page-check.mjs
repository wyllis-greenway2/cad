// Mesh to CAD in the app itself, by the bottom-bar button: each STL given is imported, made CAD and undone. Against a dev server that is up:
//   OUT=dir URL=http://localhost:5231/ node prototypes/stress/page-check.mjs a.stl b.stl
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const OUT = process.env.OUT ?? ".", failures = [], log = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failures.push(what); };
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on("pageerror", (e) => log.push(String(e).slice(0, 300)));
page.on("console", (m) => { if (m.type() === "error") log.push(m.text().slice(0, 300)); });
const ev = (f, a) => page.evaluate(f, a);
const steps = () => ev(() => window.__cad.state.session.history.scene.steps.map((s) => ({ type: s.type, off: !!s.suppressed })));
const message = () => ev(() => window.__cad.state.session.message);
const bodies = () => ev(() => Object.values(window.__cad.state.session.history.scene.parts).filter((p) => p.kind === "body").length);
for (const file of process.argv.slice(2)) {
  const name = basename(file, ".stl");
  await page.goto(process.env.URL ?? "http://localhost:5231/");
  await page.evaluate(() => { try { localStorage.clear(); indexedDB.deleteDatabase("cad"); } catch {} });
  await page.reload();
  await page.waitForFunction(() => !!window.__cad?.state, null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(200); }
  const had = (await steps()).length;
  await ev(({ bytes }) => { const data = new DataTransfer(); data.items.add(new File([new Uint8Array(bytes)], "scan.stl")); window.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true })); }, { bytes: [...readFileSync(file)] });
  const button = page.locator("button", { hasText: /^Import$/ }).first();
  await button.waitFor({ state: "visible", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(6000); // (the panel reads the file before Import takes)
  if (await button.isVisible().catch(() => false)) await button.click(); else await page.keyboard.press("Enter");
  await page.waitForFunction((n) => window.__cad.state.session.history.scene.steps.length > n, had, { timeout: 90000 });
  await page.waitForTimeout(5000);
  await ev(() => { const b = Object.values(window.__cad.state.session.history.scene.parts).find((p) => p.kind === "body"); window.__cad.select([b.ref]); });
  await page.waitForTimeout(800);
  const mine = page.locator("button[data-mesh-cad]");
  check(await mine.isVisible(), `${name}: the Mesh to CAD button shows with the mesh selected`);
  await page.screenshot({ path: `${OUT}/${name}-1.png` });
  const t0 = Date.now();
  await mine.click();
  await page.waitForFunction(() => document.querySelectorAll("[data-plan]").length > 0, null, { timeout: 180000 });
  console.log(`   plans after ${((Date.now() - t0) / 1000).toFixed(1)} s:`, await ev(() => [...document.querySelectorAll("[data-plan]")].map((r) => r.innerText.replace(/\n+/g, " ")).join(" / ")));
  check(!(await mine.isVisible()), `${name}: the button is gone while the tool is open`);
  await page.waitForTimeout(1200);
  console.log("   message:", await message());
  await page.screenshot({ path: `${OUT}/${name}-2.png` });
  const before = await bodies(), t1 = Date.now();
  await page.locator('button[data-act="make"]').click();
  await page.waitForFunction(() => /CAD|shape|Undo/.test(window.__cad.state.session.message ?? "") && !/preview/.test(window.__cad.state.session.message), null, { timeout: 90000 }).catch(() => {});
  console.log(`   made in ${((Date.now() - t1) / 1000).toFixed(1)} s:`, (await steps()).map((s) => s.type + (s.off ? "(off)" : "")).join("+"), "| message:", await message());
  await page.waitForTimeout(3000);
  check((await steps()).length > 1 && (await bodies()) === before, `${name}: CAD steps added, one body`);
  await page.screenshot({ path: `${OUT}/${name}-3.png` });
  await ev(() => window.__cad.dispatch({ type: "undo" }));
  await page.waitForTimeout(3000);
  check((await steps()).length === 1 && !(await steps())[0].off, `${name}: one Undo brings the mesh back`);
}
check(!log.length, `no errors in the page ${log.join(" | ")}`);
await browser.close();
process.exit(failures.length ? 1 : 0);
