import { open, see, shot, W, P, load, st, text, type, hist, ring, clickText } from './v.mjs';
const { browser, p, errors } = await open('');
await load(p, 'ax.cad.json');
const S = async () => (await st(p)).split('::').slice(1).join('::').replace(/b\/x_s_015\/o \[[^\]]*\] v=[\d.]+ ; /, '');
let [x, y] = await P(p, [20, 30, 12]); await p.mouse.click(x, y); await W(p, 800);
await p.keyboard.press('m'); await W(p, 1000);
const g = await P(p, [-30, -30, 0]); const gx = await P(p, [-10, -30, 0]); const d = [gx[0] - g[0], gx[1] - g[1]]; const L = Math.hypot(...d); const u = [d[0] / L, d[1] / L];
console.log('u', u);
await p.mouse.move(g[0] + u[0] * 50, g[1] + u[1] * 50); await W(p, 500);
await p.mouse.down(); await p.mouse.move(g[0] + u[0] * 130, g[1] + u[1] * 130, { steps: 12 }); await W(p, 700); await shot(p, 't9a.png'); console.log('mid', (await see(p)).inputs, await text(p));
await p.mouse.up(); await W(p, 1500); console.log('released', await S(), await text(p));
await p.keyboard.press('Enter'); await W(p, 2000); console.log('enter', await S(), await text(p)); await shot(p, 't9b.png');
await p.keyboard.press('Escape'); await p.mouse.click(1250, 150); await W(p, 500);
// typed move
[x, y] = await P(p, [20, 30, 12]); await p.mouse.click(x, y); await W(p, 800);
await p.keyboard.press('m'); await W(p, 800); await type(p, '8'); await W(p, 400); console.log('typed', (await see(p)).inputs, await text(p)); await shot(p, 't9c.png'); await p.keyboard.press('Enter'); await W(p, 2000); console.log('m 8', await S());
await p.keyboard.press('Escape'); await p.mouse.click(1250, 150); await W(p, 500);
console.log('HIST', (await hist(p)).split('Bodies |')[1]);
console.log(errors); await browser.close();
