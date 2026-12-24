export * from '../lib.mjs';
import { open as o, model, see, rclick, clickTitle, shot } from '../lib.mjs';
export const W = (p, ms) => p.waitForTimeout(ms);
export async function start(path = '') {
  const r = await o(path); const { p } = r;
  const t = await p.evaluate(() => document.body.innerText);
  if (t.includes('Restore your last')) { console.log('RESTORE PROMPT:', t.slice(t.indexOf('Restore'), t.indexOf('Restore') + 260).replace(/\n+/g, ' | ')); await shot(p, 'restore_' + (path.replace(/\W/g, '') || 'empty') + '.png'); await p.getByText('Cancel', { exact: true }).first().click(); await p.waitForTimeout(600); }
  return r;
}
export const type = async (p, s) => { for (const ch of s) { await p.keyboard.press(ch === '-' ? 'Minus' : ch); await p.waitForTimeout(80); } };
export const K = async (p) => { const m = await model(p); return JSON.stringify({ v: m.kernel?.volume, bb: m.kernel?.bbox, err: m.kernel?.errors, sel: m.selection, msg: m.message, n: m.history.count, cur: m.history.cursor }); };
export const cmds = (p, n = 3) => p.evaluate((n) => JSON.stringify(window.__cad.snapshot().project.commands.slice(-n)).slice(0, 1500), n);
export async function ring(p, x, y, ...titles) { await p.mouse.move(x, y); await p.waitForTimeout(200); await rclick(p, x, y); await p.waitForTimeout(700); for (const t of titles) { await clickTitle(p, t); await p.waitForTimeout(500); } }
export async function plate(p, { hole = true } = {}) {
  await ring(p, 300, 650, 'Sketch', 'Rectangle'); await p.waitForTimeout(500);
  await p.mouse.click(500, 500); await W(p, 400); await p.mouse.move(600, 450, { steps: 5 }); await W(p, 400); await type(p, '60'); await p.keyboard.press('Tab'); await type(p, '20'); await p.keyboard.press('Enter'); await W(p, 1200);
  await rclick(p, 300, 700); await W(p, 600);
  if (hole) { await ring(p, 300, 650, 'Sketch', 'Circle'); await p.mouse.click(560, 380); await W(p, 300); await p.mouse.move(580, 380, { steps: 4 }); await W(p, 300); await type(p, '4'); await p.keyboard.press('Enter'); await W(p, 1000); await rclick(p, 300, 700); await W(p, 600); }
  await p.getByText('Exit sketch').click(); await W(p, 1500);
}
export async function importFile(p, f) {
  await p.mouse.click(1368, 32); await W(p, 500); const fc = p.waitForEvent('filechooser'); await p.getByText('Import…', { exact: true }).click(); await (await fc).setFiles('/home/user/cad/prototypes/walkthrough-2026-12-12/print/files/' + f); await W(p, 1200);
}
export const doImport = async (p) => { await p.locator('button:visible', { hasText: /^Import$/ }).last().click(); await W(p, 3500); };
