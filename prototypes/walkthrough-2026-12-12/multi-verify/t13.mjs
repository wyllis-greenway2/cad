import { open, see, shot, W, P, load, st, text, type, hist, ring, clickText, under } from './v.mjs';
const { browser, p, errors } = await open('');
await load(p, 'pp.cad.json');
const offers = () => p.evaluate(() => [...document.querySelectorAll('[data-guide-offer]')].map(e => { const r = e.getBoundingClientRect(); return `${e.dataset.guideOffer.slice(0,40)}|${e.title.slice(0,90)}|${e.textContent}|@${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}`; }).join('\n'));
let [x, y] = await P(p, [-30, -30, 20]); await p.mouse.click(x, y); await W(p, 800);
let rim = null;
for (const a of [0, 45, 90, 135, 180, 225, 270, 315]) { const q = await P(p, [20 + 4 * Math.cos(a * Math.PI / 180), 30 + 4 * Math.sin(a * Math.PI / 180), 8]); const u = await under(p, q[0], q[1]); console.log(a, q.map(Math.round), u.slice(0, 120)); if (!rim && /"kind":"(line|circle|edge)"/.test(u.slice(0, 80))) rim = q; }
let [hx, hy] = await P(p, [20, 30, 8]); console.log('centre', [hx, hy].map(Math.round), (await under(p, hx, hy)).slice(0, 100));
if (rim) { await p.keyboard.down('Shift'); await p.mouse.click(rim[0], rim[1]); await p.keyboard.up('Shift'); await W(p, 1500);
console.log('sel', (await st(p)).split('::')[2]); console.log(await offers()); await shot(p, 't13a.png');
await p.getByText('Same axis').first().click(); await W(p, 2500); console.log('applied', await st(p)); console.log(await offers()); await shot(p, 't13b.png'); }
console.log(errors); await browser.close();
