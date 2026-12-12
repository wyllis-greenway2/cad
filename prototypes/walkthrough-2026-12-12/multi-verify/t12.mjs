import { open, see, shot, W, P, load, st, text, type, hist, ring, clickText, under } from './v.mjs';
const { browser, p, errors } = await open('');
await load(p, 'pp.cad.json');
const offers = () => p.evaluate(() => [...document.querySelectorAll('[data-guide-offer]')].map(e => { const r = e.getBoundingClientRect(); return `${e.dataset.guideOffer.slice(0,40)}|${e.title.slice(0,90)}|${e.textContent}|@${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}`; }).join('\n'));
let [x, y] = await P(p, [-30, -30, 20]); await p.mouse.click(x, y); await W(p, 800);
let [hx, hy] = await P(p, [20, 30, 8]); console.log('under hole', await under(p, hx, hy));
await p.keyboard.down('Shift'); await p.mouse.click(hx, hy); await p.keyboard.up('Shift'); await W(p, 1500);
console.log('sel', (await st(p)).split('::')[2]); console.log(await offers()); await shot(p, 't12a.png');
await p.getByText('Same axis').first().click(); await W(p, 2500); console.log('applied', await st(p)); console.log(await offers()); await shot(p, 't12b.png');
// the ... chip
const more = await p.evaluate(() => { const e = document.querySelector('[data-guide-offer="offers:all"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, e.title]; });
console.log('more', more);
if (more) { await p.mouse.click(more[0], more[1]); await W(p, 1000); console.log(await offers()); console.log(await text(p)); await shot(p, 't12c.png'); }
await p.keyboard.press('Escape'); await p.mouse.click(1250, 150); await W(p, 500);
// repeat fields
const s = await st(p); const m = s.match(/x_s_025\/o \[([-\d.]+),([-\d.]+)/); [x, y] = await P(p, [+m[1] + 6, +m[2] + 6, 25]);
await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 800); console.log('sel', (await st(p)).split('::')[2]);
await ring(p, 1150, 300, 'Repeat', 'Line repeat'); await W(p, 1500); await shot(p, 't12d.png');
console.log((await see(p)).inputs, (await see(p)).titled.slice(0, 8));
const pos = await p.evaluate(() => [...document.querySelectorAll('input')].filter(e => e.value === '15').map(e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })[0]);
await p.mouse.click(pos[0], pos[1]); await W(p, 400); await p.keyboard.press('Control+a'); await type(p, '60'); await W(p, 400); console.log('typed', (await see(p)).inputs, (await see(p)).focus);
await p.keyboard.press('Tab'); await W(p, 500); console.log('after Tab', (await see(p)).focus, await p.evaluate(() => document.activeElement?.value), (await see(p)).inputs);
console.log(errors); await browser.close();
