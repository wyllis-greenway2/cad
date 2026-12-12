import { open, see, model, under, shot, ring, type, st, tclick, load, W } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part4.cad.json');
const find = {}; for (let y = 300; y < 800; y += 14) for (let x = 340; x < 1050; x += 14) { const u = JSON.parse(await under(p, x, y)); if (!u[0]) continue; const r = u[0].ref.replace(/^b\/body\//, ''); if (u[0].kind !== 'line' && !find[r]) find[r] = [x + 4, y + 4]; }
console.log(JSON.stringify(find));
await ring(p, 1250, 300, 'View', 'Tape measure'); await W(p, 1500);
for (const [r, pt] of Object.entries(find)) { if (!/f@0,0,1,7$|f@0,0,1,15$|cyl|f@c|f@r|,6|,5/.test(r) ) continue; await p.mouse.click(1250, 760); await W(p, 400); await p.mouse.click(...pt); await W(p, 1200); const t = (await see(p)).text; console.log(r, JSON.stringify((await model(p)).selection), '=>', t.slice(t.indexOf('Measure'), t.indexOf('Measure') + 260)); }
await browser.close();
