import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const offers = () => p.evaluate(() => [...document.querySelectorAll('[data-guide-offer]')].map(e => { const r = e.getBoundingClientRect(); return `${e.dataset.guideOffer.slice(0,30)}|${e.title.slice(0,50)}|@${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}`; }).join('\n'));
await load(p, 'ax.cad.json');
let [px, py] = await P(p, [20, 30, 12]);
await p.mouse.click(px, py); await W(p, 500); await p.keyboard.press('m'); await W(p, 700); await type(p, '8'); await p.keyboard.press('Enter'); await W(p, 2500);
[px, py] = await P(p, [20, 30, 20]);
await p.mouse.dblclick(px, py + 30, { delay: 90 }); await W(p, 700);
await p.keyboard.press('Control+c'); await W(p, 600); await p.keyboard.press('Control+v'); await W(p, 3000);
// select copy's round face, then hole 2 rim
[px, py] = await P(p, [35, 30, 30]); console.log(await under(p, px, py));
await p.mouse.click(px, py); await W(p, 600);
let [hx, hy] = await P(p, [80, 30, 8]);
let wall = null; for (let dy = -20; dy <= 20; dy += 1) { const u = await under(p, hx, hy + dy); if (u.startsWith('[{"ref":"b/body/c@2,80')) { wall = hy + dy; break; } } console.log('wall', wall, hy);
await p.keyboard.down('Shift'); await p.mouse.click(hx, wall ?? hy - 3); await p.keyboard.up('Shift'); await W(p, 900);
console.log(JSON.parse(await B(p)).sel); console.log(await offers()); await shot(p, 'c2a.png');
await p.getByText('Same axis').first().hover(); await W(p, 900); await shot(p, 'c2b.png');
await p.getByText('Same axis').first().click(); await W(p, 2500); console.log(await B(p)); console.log(await offers()); await shot(p, 'c2c.png');
const lock = await p.evaluate(() => { const e = [...document.querySelectorAll('[data-guide-offer]')].find(e => e.dataset.guideOffer.startsWith('align:lock')); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
if (lock) { await p.mouse.click(lock[0], lock[1]); await W(p, 2000); console.log('locked', await barText(p)); }
await p.keyboard.press('Escape'); await p.mouse.click(1200, 200); await W(p, 400);
console.log(await B(p)); console.log('saved', await save(p, 'asm2.cad.json'));
console.log(errors);
await browser.close();
