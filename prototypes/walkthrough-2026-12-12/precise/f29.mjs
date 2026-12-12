import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, load, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part2.cad.json');
await p.mouse.click(32, 32); await W(p, 1000); await shot(p, 'f29a.png'); console.log((await see(p)).text); console.log(await titles(p));
await clickText(p, 'Sketch 1'); await W(p, 1200); await shot(p, 'f29b.png'); console.log((await see(p)).text); console.log(await titles(p)); console.log(await msg(p));
console.log(errors);
await browser.close();
