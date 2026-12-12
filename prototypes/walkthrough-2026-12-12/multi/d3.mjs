import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const offers = () => p.evaluate(() => [...document.querySelectorAll('[data-guide-offer]')].map(e => { const r = e.getBoundingClientRect(); return `${e.dataset.guideOffer.slice(0,30)}|${e.title.slice(0,70)}|${e.textContent}|@${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}`; }).join('\n'));
const bb = async () => JSON.parse(await B(p)).bodies[3];
await load(p, 'asm3.cad.json');
let [bx, by] = await P(p, [50, -34, 8]); let [tx, ty] = await P(p, [20, 30, 48]);
await rclick(p, 1200, 250); await W(p, 700); await clickTitle(p, 'Move'); await W(p, 400); await clickTitle(p, 'Align'); await W(p, 900);
await p.mouse.click(bx, by); await W(p, 900); await p.mouse.click(tx, ty); await W(p, 1200);
await p.getByText('Touching').first().hover(); await W(p, 900); await shot(p, 'd3a.png');
await p.getByText('Touching').first().click(); await W(p, 2500); console.log('touching', await bb(), await barText(p)); console.log(await offers()); await shot(p, 'd3b.png');
// typed gap
await type(p, '5'); await W(p, 500); await shot(p, 'd3c.png'); console.log('typed 5', await barText(p)); await p.keyboard.press('Enter'); await W(p, 2500); console.log('gap 5?', await bb(), await barText(p));
await p.keyboard.press('Control+z'); await W(p, 2000); console.log('undo', await bb(), await barText(p)); console.log(await offers()); console.log(JSON.parse(await B(p)).sel, JSON.parse(await B(p)).tool);
await p.keyboard.press('Control+z'); await W(p, 2000); console.log('undo2', await bb(), await barText(p));
console.log(errors);
await browser.close();
