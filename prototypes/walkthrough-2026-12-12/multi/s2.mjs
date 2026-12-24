import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const bs = async () => { const j = JSON.parse(await B(p)); return j.n + ' ' + j.bodies.map(b => b.replace(/b\/x_s_0?/, '#').replace('/o{}', '').replace(/ v=.*/, '')).join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor + ' sel=' + j.sel; };
const hist = async () => { await p.mouse.click(32, 32); await W(p, 800); const t = await barText(p); await p.mouse.click(32, 32); await W(p, 500); return t.split('Bodies |')[1]; };
const clickOffer = async (pre) => { const pos = await p.evaluate((pre) => { const e = [...document.querySelectorAll('[data-guide-offer]')].find(e => e.dataset.guideOffer.startsWith(pre)); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, pre); if (pos) { await p.mouse.click(pos[0], pos[1]); await W(p, 2000); } return !!pos; };
await load(p, 'asm3.cad.json');
let [bx, by] = await P(p, [50, -34, 8]); await p.mouse.dblclick(bx, by, { delay: 90 }); await W(p, 800);
const g = (await titles(p)).match(/Moving: tap to turn@(\d+),(\d+)/); const gx = +g[1], gy = +g[2];
const c = await P(p, [50, -34, 4]); const cy = await P(p, [50, -14, 4]); const d = [cy[0] - c[0], cy[1] - c[1]]; const L = Math.hypot(...d); const u = [d[0] / L, d[1] / L]; const pxPerMm = L / 20;
await p.mouse.move(gx + u[0] * 40, gy + u[1] * 40); await W(p, 500); await p.mouse.down(); const target = 26.6 * pxPerMm;
for (let i = 1; i <= 20; i++) { await p.mouse.move(gx + u[0] * (40 + target * i / 20), gy + u[1] * (40 + target * i / 20)); await W(p, 60); }
await W(p, 600); await p.mouse.up(); await W(p, 2500); await p.keyboard.press('Enter'); await W(p, 2500);
console.log('lock all clicked:', await clickOffer('align:lockAll'), await bs(), '|', await barText(p)); await shot(p, 's2a.png');
console.log('HIST', await hist());
// now move the bar X 20 with M
await p.keyboard.press('Escape'); await p.mouse.click(1250, 200); await W(p, 400);
[bx, by] = await P(p, [50, -6, 8]); await p.mouse.dblclick(bx, by, { delay: 90 }); await W(p, 800); console.log('sel', JSON.parse(await B(p)).sel); await shot(p, 's2b.png');
await p.keyboard.press('m'); await W(p, 700); await type(p, '20'); await W(p, 400); await shot(p, 's2c.png'); console.log((await see(p)).inputs, (await titles(p)).match(/Move [XYZ][^;]*/)?.[0]); await p.keyboard.press('Enter'); await W(p, 3000); console.log('bar M 20:', await bs(), '|', await barText(p));
await p.keyboard.press('Escape'); await W(p, 300); await p.keyboard.press('Escape'); await p.mouse.click(1250, 200); await W(p, 400);
// select all bodies and move X 30
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'Select'); await W(p, 400); await clickTitle(p, 'All bodies'); await W(p, 900); console.log('all', JSON.parse(await B(p)).sel.length);
await p.keyboard.press('m'); await W(p, 700); await type(p, '30'); await p.keyboard.press('Enter'); await W(p, 3500); console.log('all M 30:', await bs(), '|', await barText(p)); await shot(p, 's2d.png');
console.log(errors);
await browser.close();
