import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, 'asm4.cad.json');
await p.mouse.click(32, 32); await W(p, 900); await shot(p, 's3a.png');
console.log(await p.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && /^(Move|Sketch 4|Body 4)/.test(e.textContent.trim())).map(e => { const r = e.getBoundingClientRect(); return e.textContent + '@' + Math.round(r.x) + ',' + Math.round(r.y) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); })));
// click the Align row
await clickText(p, 'Align: same axis'); await W(p, 1200); await shot(p, 's3b.png'); console.log(await barText(p)); console.log((await titles(p)).slice(0, 600));
await p.mouse.click(32, 32); await W(p, 500);
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'View'); await W(p, 400); await clickTitle(p, 'All constraints'); await W(p, 1500); await shot(p, 's3c.png'); console.log(await barText(p)); console.log((await titles(p)).slice(0, 400));
console.log(errors);
await browser.close();
