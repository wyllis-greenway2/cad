import { open, info, txt, loadFile, hist, rowBtn, rowBox, shot, w, see, cw, typ, clickText, px, under } from './v.mjs';
const { browser, p, errors } = await open('');
const bar = () => p.evaluate(() => { for (const e of document.querySelectorAll('[title]')) if (e.title.startsWith('Drag up or down')) { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; } return null; });
await loadFile(p, 'G.cad.json'); await hist(p);
await p.mouse.move(170, 400); await p.mouse.wheel(0, 2000); await w(p, 600);
let b = await bar(); console.log('bar', b);
await p.mouse.move(b[0], b[1]); await p.mouse.down(); await p.mouse.move(b[0], b[1] - 40, { steps: 4 });
for (let i = 0; i < 30; i++) { const r = await p.locator('.cad-window').getByText('Extrude 4 mm', { exact: true }).boundingBox(); const t = r.y + r.height / 2 + 6;
  if (t < 90) { await p.mouse.move(b[0], 72, { steps: 3 }); await w(p, 400); continue; }
  await p.mouse.move(b[0], t, { steps: 4 }); await w(p, 400); const r2 = await p.locator('.cad-window').getByText('Extrude 4 mm', { exact: true }).boundingBox(); if (Math.abs(r2.y - r.y) < 3) break; }
await p.mouse.up(); await w(p, 3000); await info(p, 'rolled'); await shot(p, 'v03a.png');
const e = await px(p, [30, -20, 5]); console.log(await under(p, e[0], e[1]));
await p.mouse.click(e[0], e[1]); await w(p, 700); await txt(p, 'edge'); await p.getByText("Chamfer", { exact: true }).last().click(); await w(p,500); await txt(p,"chamfer mode"); await typ(p, '8'); await p.keyboard.press('Enter'); await w(p, 3500);
await info(p, 'chamfer in'); await txt(p, 'chamfer in');
await p.mouse.move(170, 400); await p.mouse.wheel(0, 2000); await w(p, 600);
const last = await p.locator('.cad-window').getByText('Extrude 10 mm', { exact: true }).last().boundingBox();
await p.mouse.click(last.x + 10, last.y + last.height / 2); await w(p, 4500); await info(p, 'to end'); await txt(p, 'end'); await shot(p, 'v03b.png');
const red = p.locator('.cad-window').getByText('Fillet 5 mm', { exact: true }).first(); await red.scrollIntoViewIfNeeded(); const rb = await red.boundingBox();
await p.mouse.move(rb.x + 20, rb.y + rb.height / 2); await w(p, 900); await txt(p, 'hover red'); await shot(p, 'v03c.png');
await p.mouse.click(rb.x + 20, rb.y + rb.height / 2); await w(p, 900); await info(p, 'click red'); await txt(p, 'click red'); await shot(p, 'v03d.png');
const s = await see(p); console.log(s.titled.filter(t => Math.abs(+t.split(',').pop() - (rb.y + rb.height / 2)) < 14).join(' | '));
await p.keyboard.press('Escape'); await w(p, 800); await info(p, 'esc closed'); await txt(p, 'closed'); await shot(p, 'v03e.png');
await hist(p); await rowBtn(p, 'Fillet 5 mm', 'Change the numbers', 0); await info(p, 'pencil broken'); await txt(p, 'pencil'); await shot(p, 'v03f.png');
await typ(p, '2'); await p.keyboard.press('Enter'); await w(p, 2500); await info(p, 'typed 2'); await txt(p, 'typed 2');
await p.keyboard.press('Escape'); await w(p, 2500); await info(p, 'esc'); await txt(p, 'esc'); await shot(p, 'v03g.png');
await p.keyboard.press('Escape'); await w(p, 2500); await info(p, 'esc2');
console.log(errors); await browser.close();
