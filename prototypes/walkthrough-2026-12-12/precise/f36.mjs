import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, load, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part3.cad.json');
console.log(JSON.stringify((await model(p)).camera)); await shot(p, 'f36a.png');
const pts = [[880, 386], [800, 612], [270, 694], [580, 362]];
for (const [x, y] of pts) console.log(x, y, (await under(p, x, y)).slice(0, 120));
await p.mouse.click(...pts[0]); await W(p, 500); await p.keyboard.down('Shift'); for (const q of pts.slice(1)) { await p.mouse.click(...q); await W(p, 500); } await p.keyboard.up('Shift');
console.log(JSON.stringify((await model(p)).selection));
// persona: is the angle offered? look at the bar
await clickTitle(p, 'A bevel'); await W(p, 600);
await p.keyboard.type('2'); await W(p, 1200); await shot(p, 'f36b.png'); console.log((await see(p)).text, JSON.stringify((await see(p)).inputs));
await p.keyboard.press('Enter'); await W(p, 3500);
const m = await model(p); console.log(m.message, JSON.stringify(m.kernel), 'expect', 31552.291267001554 - 389.33333); console.log((await see(p)).text);
await shot(p, 'f36c.png');
await save(p, 'part4.cad.json');
console.log(errors);
await browser.close();
