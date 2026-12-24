import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, load, titles, under } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, process.argv[2]); if (process.argv[3]) { await ringx(p, 1250, 300, 'View', 'Tape measure'); await W(p, 1500); }
for (const pt of [[330, 340], [300, 330], [372, 636], [330, 340]]) { await p.mouse.click(1250, 760); await W(p, 500); await p.mouse.move(pt[0] - 5, pt[1] - 5); await W(p, 200); await p.mouse.move(...pt); await W(p, 300); const h = (await model(p)).hover; await p.mouse.click(...pt); await W(p, 1000); const m = await model(p); console.log('SEL', pt, 'hover', JSON.stringify(h), 'sel', JSON.stringify(m.selection), '| msg', m.message, '|', (await see(p)).text.slice(0, 120)); }
await shot(p, 'f47a.png');
await p.mouse.dblclick(330, 340); await W(p, 1000); console.log('SEL dbl', JSON.stringify((await model(p)).selection));
console.log(errors);
await browser.close();
