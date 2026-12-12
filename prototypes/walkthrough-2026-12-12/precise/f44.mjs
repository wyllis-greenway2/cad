import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, load, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save } from './b.mjs';
const { browser, p, errors } = await open('?demo=box');
await p.mouse.click(1368, 32); await W(p, 800); await clickText(p, 'Settings'); await W(p, 600); await clickText(p, 'Settings page'); await W(p, 1200); await clickText(p, 'Inches'); await W(p, 600); await clickText(p, 'Done'); await W(p, 1000);
const kb = async () => { const k = (await model(p)).kernel; return k.bbox ? JSON.stringify([k.bbox.min.map(v => +v.toFixed(3)), k.bbox.max.map(v => +v.toFixed(3))]) + ' vol ' + (+k.volume.toFixed(2)) : 'none'; };
await p.mouse.click(624, 200); await W(p, 700); console.log((await see(p)).text, await titles(p)); await shot(p, 'f44a.png');
await p.keyboard.type('1'); await W(p, 500); console.log(JSON.stringify((await see(p)).inputs), (await see(p)).titled.filter(t => /type a number/i.test(t))); await shot(p, 'f44b.png'); await p.keyboard.press('Enter'); await W(p, 2200); console.log('push 1 (inch mode):', await kb(), (await model(p)).message);
await p.keyboard.press('Control+z'); await W(p, 1500);
// edge: fillet .25
await p.mouse.click(400, 800); await W(p, 300); await p.mouse.click(588, 200); await W(p, 600); console.log((await see(p)).text);
await p.keyboard.type('.25'); await W(p, 500); console.log(JSON.stringify((await see(p)).inputs), (await see(p)).titled.filter(t => /type a number/i.test(t))); await p.keyboard.press('Enter'); await W(p, 2500); console.log('fillet .25:', await kb(), (await model(p)).message, 'expect removed', (1 - Math.PI / 4) * 6.35 * 6.35 * 40);
await shot(p, 'f44c.png');
// history wording
await p.mouse.click(32, 32); await W(p, 1000); console.log((await see(p)).text); await p.mouse.click(32, 32); await W(p, 500);
// sketch in inch mode
await ringx(p, 1100, 700, 'Sketch', 'Rectangle'); await W(p, 1500);
await p.mouse.move(900, 600); await p.mouse.click(900, 600); await W(p, 300); await p.mouse.move(1000, 500, { steps: 5 }); await W(p, 400); console.log(JSON.stringify((await see(p)).inputs), (await see(p)).titled.filter(t => /type a number/i.test(t)));
await p.keyboard.type('2'); await p.keyboard.press('Tab'); await p.keyboard.type('1/2'); await p.keyboard.press('Enter'); await W(p, 900); console.log((await rels(p)).slice(-2));
await shot(p, 'f44d.png');
console.log(errors);
await browser.close();
