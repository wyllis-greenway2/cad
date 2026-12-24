import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, load, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part4.cad.json');
await p.mouse.click(1368, 32); await W(p, 800); console.log((await see(p)).text); await shot(p, 'f40a.png');
await p.keyboard.press('Escape'); await W(p, 400);
for (const r of ['Models', 'Select', 'View']) { await rclick(p, 250, 300); await W(p, 600); await clickExact(p, r); await W(p, 600); console.log(r, await titles(p)); await p.keyboard.press('Escape'); await W(p, 400); await p.keyboard.press('Escape'); await W(p, 300); }
console.log(errors);
await browser.close();
