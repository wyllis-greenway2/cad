import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type } from './h.mjs';
export const P = async (p, v) => { const o = await p.evaluate((v) => window.__cad.project(v), v); return [o.x ?? o[0], o.y ?? o[1]]; };
export async function plate(p) {
  await p.mouse.move(700, 450); await p.mouse.wheel(0, 600); await W(p, 800);
  await rclick(p, 400, 300); await W(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Rect'); await W(p, 900);
  await p.mouse.move(700, 450); await W(p, 300); await p.mouse.click(700, 450); await W(p);
  await p.mouse.move(900, 330, { steps: 5 }); await W(p);
  await type(p, '100'); await p.keyboard.press('Tab'); await type(p, '60'); await p.keyboard.press('Enter'); await W(p, 900);
  await clickText(p, 'Exit sketch'); await W(p, 1200);
  await type(p, '8'); await p.keyboard.press('Enter'); await W(p, 2000);
}
export async function holes(p) {
  let [x, y] = await P(p, [50, 30, 8]);
  await p.mouse.click(x, y); await W(p);
  await rclick(p, x, y); await W(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Circle'); await W(p, 1500);
  await p.mouse.move(700, 450); await p.mouse.wheel(0, 500); await W(p, 900);
  for (const cx of [20, 80]) {
    [x, y] = await P(p, [cx, 30, 8]); await p.mouse.move(x, y, { steps: 4 }); await W(p, 300); await p.mouse.click(x, y); await W(p);
    await p.mouse.move(x + 30, y + 10, { steps: 4 }); await W(p, 300); await type(p, '8'); await W(p, 300);
    await p.keyboard.press('Enter'); await W(p, 800);
  }
  await clickText(p, 'Exit sketch'); await W(p, 1500);
  await p.mouse.move(700, 450); await p.mouse.wheel(0, 700); await W(p, 900);
}
export async function cut(p) {
  let [x, y] = await P(p, [20, 30, 8]); await p.mouse.click(x + 17, y); await W(p);
  [x, y] = await P(p, [80, 30, 8]); await p.keyboard.down('Shift'); await p.mouse.click(x + 16, y); await p.keyboard.up('Shift'); await W(p);
  await type(p, '-8'); await W(p, 400); await p.keyboard.press('Enter'); await W(p, 2500);
}
export async function save(p, name) {
  await p.keyboard.press('Control+s'); await W(p, 1200);
  const dl = p.waitForEvent('download', { timeout: 8000 }).catch(e => null);
  await p.getByText('Export', { exact: true }).last().click(); const d = await dl; if (d) await d.saveAs('/home/user/cad/prototypes/walkthrough-2026-12-12/multi/' + name); await W(p, 500); return !!d;
}
export async function load(p, name) {
  const fc = p.waitForEvent('filechooser', { timeout: 8000 }).catch(e => null);
  await p.keyboard.press('Control+o'); const c = await fc; if (!c) { console.log('NO CHOOSER'); return false; }
  await c.setFiles('/home/user/cad/prototypes/walkthrough-2026-12-12/multi/' + name); await W(p, 3500); return true;
}
export async function post(p) {
  await rclick(p, 300, 150); await W(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Circle'); await W(p, 1500);
  await p.mouse.move(700, 450); await p.mouse.wheel(0, 500); await W(p, 900);
  let [x, y] = await P(p, [-30, -30, 0]); await p.mouse.move(x, y, { steps: 4 }); await W(p, 300); await p.mouse.click(x, y); await W(p);
  await p.mouse.move(x + 30, y + 10, { steps: 4 }); await W(p, 300); await type(p, '12'); await p.keyboard.press('Enter'); await W(p, 800);
  await clickText(p, 'Exit sketch'); await W(p, 1500);
  await type(p, '40'); await p.keyboard.press('Enter'); await W(p, 2500);
}
