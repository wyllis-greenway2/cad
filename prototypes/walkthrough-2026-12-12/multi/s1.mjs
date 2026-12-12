import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const bs = async () => { const j = JSON.parse(await B(p)); return j.bodies[3].replace('/o{}', '') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor + ' sel=' + j.sel; };
const offers = () => p.evaluate(() => [...document.querySelectorAll('[data-guide-offer]')].map(e => { const r = e.getBoundingClientRect(); return `${e.dataset.guideOffer.slice(0,40)}|${e.title.slice(0,60)}|@${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}`; }).join('\n'));
await load(p, 'asm3.cad.json');
let [bx, by] = await P(p, [50, -34, 8]); await p.mouse.dblclick(bx, by, { delay: 90 }); await W(p, 800);
const g = (await titles(p)).match(/Moving: tap to turn@(\d+),(\d+)/); const gx = +g[1], gy = +g[2]; console.log('gizmo', gx, gy, 'bar centre', await P(p, [50, -34, 4]));
// direction of +Y on screen
const c = await P(p, [50, -34, 4]); const cy = await P(p, [50, -14, 4]); const d = [cy[0] - c[0], cy[1] - c[1]]; const L = Math.hypot(...d); const u = [d[0] / L, d[1] / L]; const pxPerMm = L / 20;
await p.mouse.move(gx + u[0] * 40, gy + u[1] * 40); await W(p, 500); await shot(p, 's1a.png');
await p.mouse.down(); const target = 26.6 * pxPerMm;
for (let i = 1; i <= 20; i++) { await p.mouse.move(gx + u[0] * (40 + target * i / 20), gy + u[1] * (40 + target * i / 20)); await W(p, 60); }
await W(p, 800); await shot(p, 's1b.png'); console.log('during drag:', await barText(p), (await see(p)).inputs);
await p.mouse.up(); await W(p, 2500); console.log('after drop:', await bs(), '|', await barText(p)); console.log(await offers()); await shot(p, 's1c.png');
await p.keyboard.press('Enter'); await W(p, 2500); console.log('after Enter:', await bs(), '|', await barText(p)); console.log(await offers()); await shot(p, 's1d.png');
console.log(errors);
await browser.close();
