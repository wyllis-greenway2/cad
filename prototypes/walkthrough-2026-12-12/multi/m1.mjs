import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, 'ax.cad.json'); console.log(await B(p));
let [px, py] = await P(p, [20, 30, 30]);
await p.mouse.dblclick(px, py, { delay: 80 }); await W(p, 800); console.log('dbl', await B(p)); await shot(p, 'm1a.png'); console.log(await barText(p));
await p.keyboard.press('m'); await W(p, 800); await shot(p, 'm1b.png'); console.log(await barText(p)); console.log(JSON.stringify((await see(p)).inputs), (await titles(p)).slice(0, 900));
// first: try X 10 (should be refused by the lock)
await type(p, '10'); await W(p, 400); await shot(p, 'm1c.png'); await p.keyboard.press('Enter'); await W(p, 2500);
console.log('after X10', await B(p)); console.log(await barText(p)); await shot(p, 'm1d.png');
console.log(errors);
await browser.close();
