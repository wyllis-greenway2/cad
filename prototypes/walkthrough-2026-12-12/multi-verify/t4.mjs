import { open, see, shot, W, P, load, st, text, type, hist, ring, clickText } from './v.mjs';
const { browser, p, errors } = await open('');
await load(p, 'pp.cad.json');
let [x, y] = await P(p, [-30, -30, 25]);
await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 800);
await ring(p, 1150, 300, 'Repeat', 'Round repeat'); await W(p, 1500);
console.log(await text(p), (await see(p)).inputs); await shot(p, 't4a.png');
await clickText(p, 'Independent'); await W(p, 600);
await p.keyboard.press('Enter'); await W(p, 3500); console.log('made', await st(p)); await shot(p, 't4b.png');
await p.keyboard.press('Escape'); await W(p, 300); await p.mouse.click(1250, 150); await W(p, 600);
const s = await st(p); const m = [...s.matchAll(/(b\/\S+) \[([-\d.,]+)\.\.([-\d.,]+)\]/g)].map(a => [a[1], a[2].split(',').map(Number), a[3].split(',').map(Number)]);
const c = m[m.length - 1]; const mid = [(c[1][0] + c[2][0]) / 2, (c[1][1] + c[2][1]) / 2, 30]; console.log('target', c[0], mid);
[x, y] = await P(p, mid);
await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 900); console.log('sel', await st(p)); await shot(p, 't4c.png');
await p.keyboard.press('Delete'); await W(p, 2000); console.log('del1', await st(p), await text(p));
await p.keyboard.press('Delete'); await W(p, 2000); console.log('del2', await st(p)); await shot(p, 't4d.png');
// via bodies list trash
await p.mouse.click(32, 32); await W(p, 900); await clickText(p, 'Bodies'); await W(p, 800); await shot(p, 't4e.png'); console.log(await text(p), (await see(p)).titled.filter(t => /elete|rash|emove/i.test(t)));
console.log(errors); await browser.close();
