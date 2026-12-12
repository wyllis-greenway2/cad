import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, load, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part4.cad.json');
await p.mouse.click(1368, 32); await W(p, 800); await clickText(p, 'Settings'); await W(p, 800); await clickText(p, 'Settings page'); await W(p, 1500);
let s = await see(p); console.log(p.url()); console.log(s.text); console.log(JSON.stringify(s.inputs)); await shot(p, 'f41a.png');
console.log(errors);
await browser.close();
