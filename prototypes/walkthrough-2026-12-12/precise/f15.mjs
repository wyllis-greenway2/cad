import { open, see, model, shot, rclick, clickTitle, clickExact, W, ringx, msg, holeSketch, titles, under, sx, sy, rels, titlePos, drag, sel, partsOf } from './b.mjs';
const { browser, p, errors } = await open('');
await holeSketch(p);
console.log('before', (await see(p)).text, JSON.stringify((await model(p)).selection));
const where = process.argv[2] === 'in' ? [sx(36), sy(13)] : [400, 650];
await rclick(p, ...where); await W(p, 700); await clickExact(p, 'Sketch'); await W(p, 800);
console.log('after Sketch bubble', (await see(p)).text, JSON.stringify((await model(p)).selection), (await model(p)).message);
await clickExact(p, 'Line'); await W(p, 1000);
console.log('after Line', (await see(p)).text);
await p.mouse.move(sx(10), sy(10), {steps:5}); await W(p, 400); await p.mouse.click(sx(10), sy(10)); await W(p, 400);
await p.mouse.move(sx(40), sy(30), {steps:8}); await W(p, 500); await p.mouse.click(sx(40), sy(30)); await W(p, 800);
console.log((await see(p)).text);
console.log((await partsOf(p)).slice(-5)); console.log((await rels(p)).slice(-3));
await shot(p, 'f15_' + (process.argv[2]||'out') + '.png');
// History list
await p.mouse.click(32, 32); await W(p, 1000); console.log((await see(p)).text); await shot(p, 'f15h_' + (process.argv[2]||'out') + '.png');
console.log(errors);
await browser.close();
