// Shared driver for the walkthrough. Interact ONLY with p.mouse / p.keyboard / p.touchscreen (and real file choosers);
// read state with the helpers here. Never change the model through window.__cad.
import { createRequire } from 'module';
export const { chromium, devices } = createRequire(import.meta.url)('playwright');
export const URL = 'http://localhost:5173/';
export async function open(path = '', opts = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true, ...opts });
  const p = await ctx.newPage();
  const errors = [];
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  p.on('pageerror', e => errors.push('PAGEERROR ' + String(e.message).slice(0, 300)));
  await p.goto(URL + path);
  await p.waitForFunction(() => !!window.__cad, null, { timeout: 60000 });
  await p.waitForTimeout(2500);
  return { browser, ctx, p, errors };
}
/** Everything a person could read on the page right now: visible text, and visible elements with a title (tooltip) and where they are. */
export async function see(p) {
  return p.evaluate(() => {
    const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
    const titled = [...document.querySelectorAll('[title]')].filter(vis).map(e => { const r = e.getBoundingClientRect(); return `${e.title.slice(0, 70)} @${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}`; });
    const inputs = [...document.querySelectorAll('input,select,textarea')].filter(vis).map(e => { const r = e.getBoundingClientRect(); return `${e.tagName}[${e.type || ''}]=${JSON.stringify(e.value)} @${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}`; });
    return { text: document.body.innerText.replace(/\n+/g, ' | ').slice(0, 1500), titled, inputs, focus: document.activeElement?.tagName };
  });
}
/** A short summary of what the app holds (read-only): camera, selection, tool, operation, message on screen, the kernel's
 *  bounding box / volume / face and edge counts / errors, and the history (step labels, cursor). Pass full=true for the raw snapshot text. */
export async function model(p, full = false) {
  return p.evaluate((full) => {
    const c = window.__cad; const s = c.snapshot();
    if (full) return JSON.stringify(s).slice(0, 20000);
    const pr = s.project || {}; const cmds = pr.commands || [];
    return { camera: s.camera && { az: +s.camera.azimuth.toFixed(2), el: +s.camera.elevation.toFixed(2), dist: +s.camera.distance.toFixed(1), straight: s.camera.straight, target: s.camera.target },
      selection: s.selection, hover: s.hover, underPointer: s.underPointer, tool: s.tool, op: s.op, panel: s.panel, menuOpen: s.menuOpen, message: s.message, conflict: s.conflict, focus: s.focus,
      kernel: s.kernel && { errors: s.kernel.errors, volume: s.kernel.volume, bbox: s.kernel.bbox, faces: s.kernel.faces, edges: s.kernel.edges },
      history: { count: cmds.length, cursor: pr.cursor, steps: cmds.map((k) => k.type || k.kind || k.op || Object.keys(k)[0]).slice(0, 80) }, snapshotKeys: Object.keys(s) };
  }, full);
}
/** What is under a screen point (what a click there would pick), read-only. */
export const under = (p, x, y) => p.evaluate(([x, y]) => JSON.stringify(window.__cad.candidatesAt(x, y)).slice(0, 1500), [x, y]);
export const shot = (p, name) => p.screenshot({ path: name });
export const rclick = (p, x, y) => p.mouse.click(x, y, { button: 'right' });
export async function drag(p, x1, y1, x2, y2, { button = 'left', steps = 12 } = {}) {
  await p.mouse.move(x1, y1); await p.mouse.down({ button }); await p.mouse.move(x2, y2, { steps }); await p.mouse.up({ button });
}
/** Click the visible element whose title starts with the given words (a ring bubble, a bar button). */
export async function clickTitle(p, starts) {
  const pos = await p.evaluate((starts) => {
    for (const e of document.querySelectorAll('[title]')) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
      if (e.title.startsWith(starts) && r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05) return [r.x + r.width / 2, r.y + r.height / 2]; }
    return null; }, starts);
  if (!pos) throw new Error('no visible element titled ' + starts);
  await p.mouse.click(pos[0], pos[1]); await p.waitForTimeout(500); return pos;
}
/** Click visible text (a button or a row that shows these words). */
export async function clickText(p, text) { await p.getByText(text, { exact: false }).first().click(); await p.waitForTimeout(500); }
