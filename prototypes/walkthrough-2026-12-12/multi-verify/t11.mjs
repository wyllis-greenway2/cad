import { open, see, shot, W, P, load, st, text, type, hist, ring, clickText } from './v.mjs';
const { browser, p, errors } = await open('');
await load(p, 'ax.cad.json');
const S = async () => (await st(p)).split('::').slice(1).join('::');
let q = await P(p, [50, 45, 8]); await p.mouse.dblclick(q[0], q[1], { delay: 90 }); await W(p, 800);
await ring(p, 1200, 250, 'Shape', 'Boolean', 'Subtract'); await W(p, 1000);
console.log((await see(p)).titled.join(' ; '));
await p.keyboard.press('Enter'); await W(p, 1200);
let [x, y] = await P(p, [20, 30, 14]); await p.mouse.click(x, y); await W(p, 1000); console.log('picked', (await S()).split('::')[1], await text(p)); await shot(p, 't11a.png');
console.log((await see(p)).titled.join(' ; '));
await p.keyboard.press('Enter'); await W(p, 3000); console.log('done', await S(), '\n', await text(p)); await shot(p, 't11b.png');
await p.keyboard.press('Control+z'); await W(p, 2000); console.log('undo', await S());
console.log(errors); await browser.close();
// paste twice
{ const { browser, p } = await open('?demo=box');
await p.mouse.move(700, 450); await p.mouse.wheel(0, 500); await W(p, 800);
let [x, y] = await P(p, [0, 0, 20]); await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 800); console.log('sel', (await st(p)).split('::')[2]);
await p.keyboard.press('Control+c'); await W(p, 700); console.log('copy', await text(p));
for (let i = 0; i < 3; i++) { await p.keyboard.press('Control+v'); await W(p, 2000); console.log('paste', i + 1, await st(p)); }
await shot(p, 't11c.png'); await browser.close(); }
