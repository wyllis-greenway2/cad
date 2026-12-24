import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, P } from './build.mjs';
const { browser, p, errors } = await open('');
const offers = () => p.evaluate(() => [...document.querySelectorAll('[data-guide-offer]')].map(e => { const r = e.getBoundingClientRect(); return `${e.dataset.guideOffer.slice(0,40)}|${e.title}|${e.textContent}|@${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)} ${Math.round(r.width)}x${Math.round(r.height)}`; }).join('\n'));
const st = () => p.evaluate(() => { const s = window.__cad.state; return JSON.stringify({ aligned: s.aligned.map(a => a.row), bodyConstraints: s.bodyConstraints, rel: window.__cad.snapshot().scene.relations }); });
await load(p, 'pp.cad.json');
let [px, py] = await P(p, [-30, -30, 20]); await p.mouse.click(px, py); await W(p);
let [hx, hy] = await P(p, [20, 30, 8]); await p.mouse.move(hx, hy); await p.mouse.wheel(0, -500); await W(p, 1200);
[hx, hy] = await P(p, [20, 30, 8]); let wall = null;
for (let dy = -30; dy <= 30; dy += 3) { const u = await under(p, hx, hy + dy); if (u.startsWith('[{"ref":"b/body/c@')) { wall = hy + dy; break; } }
console.log('wall at', hx, wall);
await p.keyboard.down('Shift'); await p.mouse.click(hx, wall); await p.keyboard.up('Shift'); await W(p, 800);
console.log(await B(p)); console.log(await offers()); await shot(p, 'a6a.png');
await p.getByText('Same axis').first().click(); await W(p, 2500);
console.log(await B(p)); console.log(await offers()); console.log(await st()); await shot(p, 'a6b.png');
const lock = await p.evaluate(() => { const e = [...document.querySelectorAll('[data-guide-offer]')].find(e => e.dataset.guideOffer.startsWith('align:lock')); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
if (lock) { await p.mouse.click(lock[0], lock[1]); await W(p, 2000); console.log('LOCKED?', await st()); console.log(await B(p)); console.log(await offers()); console.log(await barText(p)); await shot(p, 'a6c.png'); }
await save(p);
async function save() { const { save } = await import('./build.mjs'); console.log('saved', await save(p, 'ax.cad.json')); }
console.log(errors);
await browser.close();
