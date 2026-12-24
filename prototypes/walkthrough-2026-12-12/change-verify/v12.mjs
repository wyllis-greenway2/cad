import { open, info, txt, shot, w, see, cw, typ, clickText, clickTitle, rclick, px, under, loadFile, hist, rowBtn, rowBox, model } from './v.mjs';
const { browser, p, errors } = await open('');
const T = async (tag) => { const s = await see(p); console.log('-- ' + tag + ' TEXT: ' + s.text.replace(/\| History \| Sketches.*as drawn/, '[list]') + ' INPUTS ' + s.inputs.join(';')); };
const bar = () => p.evaluate(() => { for (const e of document.querySelectorAll('[title]')) if (e.title.startsWith('Drag up or down')) { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; } return null; });
await loadFile(p, 'G.cad.json'); await hist(p);
await rowBtn(p, 'Sketch 5', 'Edit this sketch'); await w(p, 1500); await p.keyboard.press('Escape'); await w(p, 700); await info(p, 'sk5 open');
let t = await px(p, [23.4645, 11.4645, 10]); console.log(await under(p, t[0], t[1]));
await p.mouse.click(t[0], t[1]); await w(p, 800); await T('rim'); await clickTitle(p, 'Type a new number'); await p.keyboard.press('Control+a'); await typ(p, '6'); await T('typed 6'); await p.keyboard.press('Enter'); await w(p, 4000); await info(p, 'dia 6'); await T('dia 6'); await shot(p, 'v12a.png');
await p.keyboard.press('Escape'); await w(p, 500); await p.keyboard.press('Escape'); await w(p, 500);
const s = await see(p); if (s.text.includes('Exit sketch')) { await clickText(p, 'Exit sketch'); await w(p, 3000); } await info(p, 'exited');
// bar drag
await hist(p); await p.mouse.move(170, 400); await p.mouse.wheel(0, 2000); await w(p, 600); let b = await bar(); console.log('bar', b);
await p.mouse.move(b[0], b[1]); await p.mouse.down(); await p.mouse.move(b[0], 300, { steps: 6 }); await w(p, 500); await p.mouse.move(b[0], 72, { steps: 6 }); await w(p, 3000);
for (let i = 0; i < 12; i++) { const r = await p.locator('.cad-window').getByText('Extrude 4 mm', { exact: true }).boundingBox(); const tt = r.y + r.height / 2 + 6; if (tt < 90) { await p.mouse.move(b[0], 72, { steps: 3 }); await w(p, 500); continue; } await p.mouse.move(b[0], tt, { steps: 4 }); await w(p, 500); break; }
await p.mouse.up(); await w(p, 2500); await info(p, 'rolled up'); console.log('badge', (await see(p)).text.match(/\| (-\d+) \|/)?.[1]);
const faded = await p.evaluate(() => [...document.querySelectorAll('.cad-window *')].filter(e => e.children.length === 0 && (e.textContent || '').trim() && e.getBoundingClientRect().width > 0 && +getComputedStyle(e).opacity < 0.9 || false).length); 
await p.mouse.move(170, 400); await p.mouse.wheel(0, 2000); await w(p, 600); b = await bar(); console.log('bar after scroll', b); await shot(p, 'v12b.png');
if (b) { await p.mouse.move(b[0], b[1]); await p.mouse.down(); await p.mouse.move(b[0], 500, { steps: 8 }); await w(p, 500); await p.mouse.move(b[0], 632, { steps: 6 }); await w(p, 2500); console.log('bar held', await bar()); await shot(p, 'v12c.png'); await p.mouse.up(); await w(p, 3000); await info(p, 'dragged down'); console.log('bar end', await bar()); await shot(p, 'v12d.png'); }
console.log(errors); await browser.close();
