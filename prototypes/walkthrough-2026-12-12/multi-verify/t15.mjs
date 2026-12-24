import { open, see, shot, W, P, load, st, text, type, hist, ring, clickText, under, model } from './v.mjs';
{ const { browser, p } = await open('');
await load(p, 'rep.cad.json');
let [x, y] = await P(p, [-30, -30, 25]); await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 800);
await p.keyboard.press('Delete'); await W(p, 1500); console.log('del1', await st(p));
await p.keyboard.press('Delete'); await W(p, 2000); console.log('del2', await st(p));
await p.keyboard.press('Control+z'); await W(p, 2000); console.log('undo', await st(p));
await browser.close(); }
{ const { browser, p } = await open('');
await load(p, 'asm3.cad.json');
let [bx, by] = await P(p, [60, -34, 8]); let [tx, ty] = await P(p, [20, 30, 48]);
await p.mouse.click(bx, by); await W(p, 800);
await p.keyboard.down('Shift'); await p.mouse.click(tx, ty); await p.keyboard.up('Shift'); await W(p, 1500);
await p.getByText('Touching').first().click(); await W(p, 2500);
await p.keyboard.press('Control+z'); await W(p, 2000); console.log('undo touching', await st(p));
// two whole bodies: offers?
await p.keyboard.press('Escape'); await p.mouse.click(1250, 150); await W(p, 500);
let a = await P(p, [60, -34, 4]); let b = await P(p, [50, 50, 8]);
await p.mouse.dblclick(a[0], a[1], { delay: 90 }); await W(p, 700); await p.keyboard.down('Shift'); await p.mouse.click(b[0], b[1]); await p.keyboard.up('Shift'); await W(p, 1500);
console.log('two bodies', (await st(p)).split('::')[2]);
console.log(await p.evaluate(() => [...document.querySelectorAll('[data-guide-offer]')].map(e => e.dataset.guideOffer.slice(0, 30) + '|' + e.title.slice(0, 60)).join('\n'))); await shot(p, 't15a.png');
console.log((await see(p)).titled.join(' ; '));
// rings listing
const list = async (...n) => { await p.keyboard.press('Escape'); await ring(p, 1200, 300, ...n); const t = (await see(p)).titled.filter(s => !/Look along|Undo|Redo|Settings|History|Put this/.test(s)).map(s => s.split(' @')[0]); await p.keyboard.press('Escape'); await W(p, 300); return t.join(' ; '); };
await p.mouse.click(1250, 150); await W(p, 400);
for (const n of [[], ['Models'], ['Move'], ['View'], ['Repeat'], ['Constraints'], ['Select']]) console.log('RING', n, '=>', await list(...n));
await browser.close(); }
