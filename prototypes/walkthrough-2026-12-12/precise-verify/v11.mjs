import { open, see, model, under, shot, ring, type, st, tclick, W } from './h.mjs';
{ const { browser, p } = await open('?demo=box');
await p.mouse.click(1368, 32); await W(p, 800); console.log((await see(p)).text.slice(0, 300)); await p.getByText('Settings', { exact: true }).first().click(); await W(p, 700); console.log((await see(p)).text.slice(0, 300));
await p.getByText('Settings page').first().click(); await W(p, 1200); await shot(p, 'v11a.png'); await p.getByText('Inches').first().click(); await W(p, 600); await p.getByText('Done').first().click(); await W(p, 1000);
await p.mouse.click(588, 200); await W(p, 700); await type(p, '.25'); await W(p, 400); console.log(JSON.stringify((await see(p)).inputs), (await see(p)).titled.filter(t => /type a number/.test(t))); await p.keyboard.press('Enter'); await W(p, 2500); await st(p, 'fillet .25in');
await p.mouse.click(32, 32); await W(p, 1000); console.log('HISTORY:', (await see(p)).text.slice(0, 300)); await shot(p, 'v11b.png'); await browser.close(); }
{ const { browser, p } = await open('');
await ring(p, 1000, 300, 'Sketch', 'Rectangle'); await p.mouse.click(700, 450); await W(p, 300); await p.mouse.move(850, 350, { steps: 5 }); await W(p, 300); await type(p, '60 Tab 40 Enter'); await W(p, 1200); await shot(p, 'v11c.png'); console.log(JSON.stringify((await model(p)).camera));
await tclick(p, 'Exit sketch', false); await W(p, 1800); await type(p, '15 Enter'); await W(p, 3000); await shot(p, 'v11d.png'); console.log(JSON.stringify((await model(p)).camera));
// offset plane tooltip
await p.mouse.click(400, 800); await W(p, 400); const f = JSON.parse(await under(p, 700, 380)); console.log(JSON.stringify(f).slice(0, 100)); await p.mouse.click(700, 380); await W(p, 600);
await rclick2(p); async function rclick2(p) { await p.mouse.click(700, 380, { button: 'right' }); await W(p, 700); await tclick(p, 'Sketch'); console.log((await see(p)).titled.filter(t => /ffset|plane/i.test(t))); await tclick(p, 'Offset plane', false).catch(e => console.log(String(e))); await W(p, 800); }
const s = await see(p); console.log('OFFSET', s.text.slice(0, 300)); console.log(s.titled.filter(t => !/^(Put this|Settings and|History:|Look along|Undo|Redo)/.test(t))); await shot(p, 'v11e.png');
await browser.close(); }
