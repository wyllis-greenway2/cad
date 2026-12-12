export * from '../lib.mjs';
import { model, see } from '../lib.mjs';
export const K = 11.885;
export const at = (r, z) => [700 + r * K, 450 - z * K];
export const w = (p, ms) => p.waitForTimeout(ms);
export const MY = '/home/user/cad/prototypes/walkthrough-2026-12-12/onshape-verify/dl/';
export const THEIR = '/home/user/cad/prototypes/walkthrough-2026-12-12/onshape/dl/';
export async function bubble(p, name) {
  const pos = await p.evaluate((name) => { for (const e of document.querySelectorAll('[title]')) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
    if (e.title === name && r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05) return [r.x + r.width / 2, r.y + r.height / 2]; } return null; }, name);
  if (!pos) throw new Error('no bubble ' + name);
  await p.mouse.click(pos[0], pos[1]); await w(p, 700);
}
export async function menu(p, x, y, ...names) { await p.mouse.click(x, y, { button: 'right' }); await w(p, 800); for (const n of names) await bubble(p, n); }
export async function lines(p) {
  await p.mouse.click(640, 400); await w(p, 1500);
  await p.keyboard.press('l'); await w(p, 600);
  const P = [[10,0],[45,0],[45,10],[20,10],[20,25],[10,25]], L = [35,10,25,15,10];
  for (let i = 0; i < 6; i++) {
    const a = at(...P[i]), b = at(...P[(i + 1) % 6]);
    await p.mouse.move(a[0], a[1], { steps: 4 }); await w(p, 250);
    await p.mouse.click(a[0], a[1]); await w(p, 350);
    await p.mouse.move(b[0], b[1], { steps: 6 }); await w(p, 350);
    if (i < 5) { await p.keyboard.type(String(L[i])); await w(p, 200); await p.keyboard.press('Enter'); }
    else await p.mouse.click(b[0], b[1]);
    await w(p, 500);
  }
  await p.keyboard.press('Escape'); await w(p, 500); await p.mouse.click(300, 600); await w(p, 400);
}
export async function dim10(p) {
  await menu(p, 300, 250, 'Constraints', 'Dimension'); await w(p, 600);
  await p.mouse.click(...at(10, 0)); await w(p, 600);
  await p.keyboard.down('Shift'); await p.mouse.click(700, 450); await p.keyboard.up('Shift'); await w(p, 700);
  await p.mouse.click(758, 450); await w(p, 600);
  await p.keyboard.press('Control+A'); await p.keyboard.type('10'); await p.keyboard.press('Enter'); await w(p, 1000);
  await p.mouse.click(300, 600); await w(p, 400);
}
export async function hv(p) {
  for (const [name, mids] of [['Horizontal', [[27.5,0],[32.5,10],[15,25]]], ['Vertical', [[45,5],[20,17.5],[10,12.5]]]]) for (const m of mids) {
    await p.mouse.click(...at(...m)); await w(p, 300);
    await menu(p, 300, 250, 'Constraints', name);
    await p.keyboard.press('Escape'); await p.mouse.click(300, 600); await w(p, 300);
  }
}
export async function startRevolve(p) { await p.mouse.click(...at(30, 5)); await w(p, 600); await menu(p, 300, 250, 'Shape', 'Revolve'); await w(p, 800); }
export async function endRevolve(p) { await p.mouse.click(700, 250); await w(p, 800); await p.keyboard.type('360'); await w(p, 300); await p.keyboard.press('Enter'); await w(p, 4000); }
export const st = async (p) => { const m = await model(p); return JSON.stringify({ sel: m.selection, tool: m.tool && m.tool.kind, op: m.op && (m.op.kind || m.op), msg: m.message, vol: m.kernel && m.kernel.volume, bbox: m.kernel && m.kernel.bbox, err: m.kernel && m.kernel.errors, h: m.history.count + '/' + m.history.cursor, straight: m.camera.straight }); };
export const last = async (p, n = 1) => JSON.stringify(JSON.parse(await model(p, true)).project.commands.slice(-n)).slice(0, 700);
export async function saveAs(p, file) {
  await p.keyboard.press('Control+S'); await w(p, 1200);
  const dl = p.waitForEvent('download', { timeout: 15000 });
  await p.getByRole('button', { name: 'Export', exact: true }).click();
  const d = await dl; await d.saveAs(file); await w(p, 800); return d.suggestedFilename();
}
export async function openFile(p, file) { const fc = p.waitForEvent('filechooser', { timeout: 8000 }); await p.keyboard.press('Control+O'); (await fc).setFiles(file); await w(p, 6000); }
export async function circleOnDisc(p) {
  await p.keyboard.press('Escape'); await p.mouse.click(200, 700); await w(p, 400);
  await p.keyboard.press('z'); await w(p, 1500);
  const x = 700 + 34 * K;
  await p.mouse.click(x, 450); await w(p, 500); await p.keyboard.press('c'); await w(p, 500);
  await p.mouse.click(x, 450); await w(p, 500); await p.mouse.move(x + 40, 450, { steps: 5 }); await w(p, 500);
  await p.keyboard.type('9'); await p.keyboard.press('Enter'); await w(p, 1000); await p.keyboard.press('Escape'); await w(p, 500);
}
