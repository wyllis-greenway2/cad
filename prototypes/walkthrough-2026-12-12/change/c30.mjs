import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, F, rows, histOpen, rowIcon, setLen, see, barPos, rowY, drag } from './h.mjs';
const { browser, p, errors } = await open('');
const T = async (tag) => { const s = await see(p); console.log(tag+' TEXT: '+s.text.replace(/ \| History \| Sketches \| Bodies/,' || ')); };
await load(p, F); await histOpen(p);
// scroll to the bottom to find the bar
await p.mouse.move(170,400); await p.mouse.wheel(0,1200); await p.waitForTimeout(600);
let b = await barPos(p); console.log('bar', b);
// drag it up toward the top of the panel and hold there to see whether the list scrolls
await p.mouse.move(b[0], b[1]); await p.mouse.down(); await p.mouse.move(b[0], 300, {steps:10}); await p.waitForTimeout(500); await shot(p,'c30a.png');
await p.mouse.move(b[0], 70, {steps:10}); await p.waitForTimeout(1500); await shot(p,'c30b.png'); console.log('bar while held at top', await barPos(p), 'fillet row', await rowY(p,'Fillet 5 mm'));
await p.mouse.move(b[0], 50, {steps:3}); await p.waitForTimeout(1500); console.log('after hold', await barPos(p), await rowY(p,'Fillet 5 mm'));
await p.mouse.up(); await p.waitForTimeout(2500); await st(p,'dropped at top'); await T('dropped'); await shot(p,'c30c.png');
console.log('errors', errors); await browser.close();
