import { open, see, shot, W, P, load, st, text, type, hist, ring, clickText } from './v.mjs';
const { browser, p, errors } = await open('');
await load(p, 'ax.cad.json');
const S = async () => (await st(p)).split('::').slice(1).join('::');
let [x, y] = await P(p, [20, 30, 12]); await p.mouse.click(x, y); await W(p, 800);
await p.keyboard.press('m'); await W(p, 800); await type(p, '8'); await p.keyboard.press('Enter'); await W(p, 2000); console.log('m 8', await S());
await p.keyboard.press('Escape'); await p.mouse.click(1250, 150); await W(p, 500);
console.log('HIST', (await hist(p)).split('Bodies |')[1]);
await p.keyboard.press('Control+z'); await W(p, 2000); console.log('undo', await S());
// finding 12 subtract flow
let q = await P(p, [50, 45, 8]); await p.mouse.dblclick(q[0], q[1], { delay: 90 }); await W(p, 800);
[x, y] = await P(p, [20, 30, 30]);
await p.keyboard.down('Shift'); await p.mouse.click(x, y); await p.keyboard.up('Shift'); await W(p, 800); console.log('sel2', (await S()).split('::')[1]);
await ring(p, 1200, 250, 'Shape', 'Boolean', 'Subtract'); await W(p, 1000); console.log('sub', await text(p)); await shot(p, 't10a.png');
await p.keyboard.press('Enter'); await W(p, 1200); console.log('E1', await text(p), (await S()).split('::')[1]);
await p.mouse.click(x, y); await W(p, 1000); console.log('click post', await text(p), (await S()).split('::')[1], (await see(p)).inputs); await shot(p, 't10b.png');
await p.keyboard.press('Enter'); await W(p, 2500); console.log('E2', await S(), await text(p)); await shot(p, 't10c.png');
await p.keyboard.press('Control+z'); await W(p, 2000); console.log('undo', await S(), await text(p));
console.log(errors); await browser.close();
