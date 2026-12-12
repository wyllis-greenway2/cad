import { open, see, model, shot, rclick, clickTitle, clickExact, W, ringx, msg, load, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part2.cad.json');
await shot(p, 'f27a.png');
// top view: click the 4 outline edges
await p.mouse.click(sx(30), sy(0)); await W(p, 600); console.log(JSON.stringify((await model(p)).selection)); console.log((await see(p)).text); console.log(await titles(p));
await p.keyboard.down('Shift'); for (const [X, Y] of [[60, 20], [30, 40], [0, 20]]) { await p.mouse.click(sx(X), sy(Y)); await W(p, 500); } await p.keyboard.up('Shift');
console.log(JSON.stringify((await model(p)).selection)); console.log((await see(p)).text);
await shot(p, 'f27b.png');
await clickTitle(p, 'A bevel'); await W(p, 600); console.log(await msg(p));
await p.keyboard.type('2'); await W(p, 800); await shot(p, 'f27c.png'); console.log(JSON.stringify((await see(p)).inputs), await titles(p));
await p.keyboard.press('Enter'); await W(p, 3000);
const m = await model(p); console.log(JSON.stringify(m.kernel), m.message); console.log((await see(p)).text);
await shot(p, 'f27d.png');
console.log(errors);
await browser.close();
