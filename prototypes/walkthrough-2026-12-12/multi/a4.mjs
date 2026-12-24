import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, P } from './build.mjs';
const { browser, p, errors } = await open('');
const st = () => p.evaluate(() => { const s = window.__cad.state; return JSON.stringify({ aligned: s.aligned, alignBodies: s.alignBodies, bodyConstraints: s.bodyConstraints, offersAll: s.offersAll, rel: window.__cad.snapshot().scene.relations }).slice(0, 700); });
await load(p, 'pp.cad.json');
let [px, py] = await P(p, [-30, -30, 20]); let [hx, hy] = await P(p, [20, 30, 8]);
await p.mouse.click(px, py); await W(p);
await p.keyboard.down('Shift'); await p.mouse.click(hx, hy - 3); await p.keyboard.up('Shift'); await W(p, 800);
// first: the "4 more" before applying
await clickTitle(p, '4 more'); await W(p, 800); await shot(p, 'a4a.png'); console.log('MORE-BEFORE', await titles(p));
await p.getByText('Same axis').first().click().catch(e => console.log('no same axis text now')); await W(p, 2000);
console.log(await st()); console.log(await B(p));
await shot(p, 'a4b.png'); console.log('AFTER', await titles(p));
// click the small padlock badge
await p.mouse.move(803, 467); await W(p, 600); await shot(p, 'a4c.png');
await p.mouse.click(803, 467); await W(p, 1000); console.log('after badge click', await st()); console.log(await titles(p)); console.log(await barText(p)); await shot(p, 'a4d.png');
console.log(errors);
await browser.close();
