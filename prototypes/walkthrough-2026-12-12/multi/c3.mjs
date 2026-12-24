import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const offers = () => p.evaluate(() => [...document.querySelectorAll('[data-guide-offer]')].map(e => { const r = e.getBoundingClientRect(); return `${e.dataset.guideOffer.slice(0,30)}|${e.title.slice(0,60)}|@${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}`; }).join('\n'));
await load(p, 'asm2.cad.json');
// bar sketch on ground plane beside the plate
await rclick(p, 1250, 150); await W(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Rect'); await W(p, 1500);
await p.mouse.move(700, 450); await p.mouse.wheel(0, 700); await W(p, 900); await shot(p, 'c3a.png');
let [x, y] = await P(p, [0, -40, 0]); await p.mouse.move(x, y, { steps: 3 }); await W(p, 300); await p.mouse.click(x, y); await W(p);
let [x2, y2] = await P(p, [60, -30, 0]); await p.mouse.move(x2, y2, { steps: 5 }); await W(p);
await type(p, '100'); await p.keyboard.press('Tab'); await type(p, '12'); await p.keyboard.press('Enter'); await W(p, 900);
await shot(p, 'c3b.png');
await clickText(p, 'Exit sketch'); await W(p, 1500); console.log(await barText(p));
await type(p, '8'); await p.keyboard.press('Enter'); await W(p, 2500);
console.log(await B(p)); await p.mouse.move(700, 450); await p.mouse.wheel(0, 500); await W(p, 900); await shot(p, 'c3c.png');
console.log('saved', await save(p, 'asm3.cad.json'));
console.log(errors);
await browser.close();
