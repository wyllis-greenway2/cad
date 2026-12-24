import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, 'ax.cad.json');
let [px, py] = await P(p, [20, 30, 12]);
await p.mouse.click(px, py); await W(p, 500); await p.keyboard.press('m'); await W(p, 700); await type(p, '8'); await p.keyboard.press('Enter'); await W(p, 2500);
console.log('Z+8', await B(p));
[px, py] = await P(p, [20, 30, 20]);
await p.mouse.click(px, py); await W(p, 500); await p.keyboard.press('Control+c'); await W(p, 600); console.log('copy with face sel:', await barText(p));
await p.keyboard.press('Control+v'); await W(p, 2500); console.log('paste:', await barText(p)); console.log(await B(p)); await shot(p, 'c1a.png');
await p.keyboard.press('Escape'); await p.mouse.click(1200, 200); await W(p, 400);
// body select via dblclick lower on post
await p.mouse.dblclick(px, py + 30, { delay: 90 }); await W(p, 700); console.log('dbl low', JSON.parse(await B(p)).sel);
await p.keyboard.press('Control+c'); await W(p, 600); console.log('copy body:', await barText(p));
await p.keyboard.press('Control+v'); await W(p, 3000); console.log('paste:', await barText(p)); console.log(await B(p)); await shot(p, 'c1b.png');
await p.keyboard.press('Control+v'); await W(p, 3000); console.log('paste2:', await barText(p)); console.log(await B(p)); await shot(p, 'c1c.png');
await p.mouse.click(32, 32); await W(p, 900); console.log(await barText(p)); await shot(p, 'c1d.png');
console.log(errors);
await browser.close();
