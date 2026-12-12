import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, load, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part2.cad.json');
await p.mouse.click(32, 32); await W(p, 1000);
await clickText(p, 'Sketch 1'); await W(p, 800); await clickTitle(p, 'Edit this sketch'); await W(p, 2000);
await free(p, 'sketch 1'); console.log((await see(p)).text); await shot(p, 'f30a.png');
await p.mouse.click(32, 32); await W(p, 600); // close history
await p.mouse.click(400, 700); await W(p, 400);
await drag(p, sx(30), sy(0), sx(26), sy(-4)); await W(p, 1500); const m1 = await model(p); console.log('drag base line:', m1.message, JSON.stringify(m1.kernel)); await shot(p, 'f30b.png'); console.log((await see(p)).text);
await p.keyboard.press('Control+z'); await W(p, 1500); console.log('undo', JSON.stringify((await model(p)).kernel));
console.log(errors);
await browser.close();
