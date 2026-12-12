import { open, see, model, under, shot, ring, type, st, tclick, load, W } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part4.cad.json');
const tryPick = async (tag) => { for (const pt of [[330, 340], [300, 330]]) { await p.mouse.click(1250, 760); await W(p, 500); await p.mouse.move(pt[0] - 6, pt[1] - 6); await W(p, 200); await p.mouse.move(...pt); await W(p, 400); const h = (await model(p)).hover; await p.mouse.click(...pt); await W(p, 1000);
  const el = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + '.' + String(e.className).slice(0, 60) + ' pe=' + getComputedStyle(e).pointerEvents : null; }, pt);
  console.log(tag, pt, 'cand', (await under(p, ...pt)).slice(0, 60), 'hover', JSON.stringify(h), 'sel', JSON.stringify((await model(p)).selection), 'topEl', el); } };
await tryPick('tape off'); await p.mouse.click(1250, 760); await W(p, 400);
await ring(p, 1250, 300, 'View', 'Tape measure'); await W(p, 1500); await p.mouse.click(1250, 760); await W(p, 600);
await shot(p, 'v9a.png'); console.log((await see(p)).text.slice(0, 900));
const panel = await p.evaluate(() => [...document.querySelectorAll('div,aside,section')].filter(e => /The model/.test(e.innerText || '') && e.children.length < 40).map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), String(e.className).slice(0, 40)]; }).slice(-4));
console.log('panel boxes', JSON.stringify(panel));
await tryPick('tape on');
// faces: floor, hole wall
for (const [n, pt] of [['floor', [650, 520]], ['topface', [900, 560]]]) { await p.mouse.click(1250, 760); await W(p, 400); console.log(n, (await under(p, ...pt)).slice(0, 60)); await p.mouse.click(...pt); await W(p, 1200); console.log((await see(p)).text.slice(0, 500)); }
await browser.close();
