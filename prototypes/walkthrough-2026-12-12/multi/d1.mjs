import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const offers = () => p.evaluate(() => [...document.querySelectorAll('[data-guide-offer]')].map(e => { const r = e.getBoundingClientRect(); return `${e.dataset.guideOffer.slice(0,30)}|${e.title.slice(0,70)}|${e.textContent}|@${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}`; }).join('\n'));
await load(p, 'asm3.cad.json');
let [bx, by] = await P(p, [50, -34, 8]); let [qx, qy] = await P(p, [50, 50, 8]);
await p.mouse.dblclick(bx, by, { delay: 90 }); await W(p, 700);
await p.keyboard.down('Shift'); await p.mouse.click(qx, qy); await W(p, 700); console.log('shift 1 click', JSON.parse(await B(p)).sel); console.log(await offers()); await shot(p, 'd1a.png');
await p.mouse.click(qx, qy); await W(p, 700); console.log('shift 2nd click', JSON.parse(await B(p)).sel); 
await p.mouse.click(qx, qy); await W(p, 700); console.log('shift 3rd click', JSON.parse(await B(p)).sel); await p.keyboard.up('Shift');
await p.keyboard.press('Escape'); await p.mouse.click(1200, 200); await W(p, 400);
// History > Bodies list
await p.mouse.click(32, 32); await W(p, 700); await clickText(p, 'Bodies'); await W(p, 700); console.log(await barText(p)); console.log(await titles(p)); await shot(p, 'd1c.png');
console.log(errors);
await browser.close();
