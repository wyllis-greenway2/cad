import { open, st, text, titles, scr, clickW, ring, type, save, shot, clickText, clickTitle, rclick } from './h.mjs';
const { browser, p, errors } = await open('');
await ring(p, 1000, 650, 'Sketch', 'Rectangle'); await p.waitForTimeout(800);
const a = await scr(p, [-30,-20,0]), b = await scr(p, [30,20,0]); console.log(a,b);
await p.mouse.click(a[0], a[1]); await p.waitForTimeout(300);
await p.mouse.move(b[0]-40, b[1]+30, {steps:5}); await type(p,'60'); await p.keyboard.press('Tab'); await type(p,'40'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
await clickText(p, 'Exit sketch'); await p.waitForTimeout(1200);
await type(p,'10'); await p.keyboard.press('Enter'); await p.waitForTimeout(2000);
await st(p,'base');
// persona: Ctrl+S
try { await save(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/A.cad'); } catch(e){ console.log('save failed', e.message); await text(p,'aftersave'); await shot(p,'c03s.png'); }
await shot(p,'c03a.png');
// boss: right click top face > Sketch > Circle
const t = await scr(p,[10,5,10]);
await ring(p, t[0], t[1], 'Sketch'); await titles(p,'sketchring'); await clickTitle(p,'Circle'); await p.waitForTimeout(1200);
await shot(p,'c03b.png'); await st(p,'circle tool');
const c = await scr(p,[0,0,10]), e = await scr(p,[10,0,10]); console.log(c,e);
await p.mouse.click(c[0],c[1]); await p.waitForTimeout(300); await p.mouse.move(e[0]+15,e[1]+3,{steps:5}); await p.waitForTimeout(300);
await text(p,'circle drawing'); await type(p,'20'); await shot(p,'c03c.png'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
await st(p,'circle'); await text(p,'after circle'); await shot(p,'c03d.png');
console.log('errors', errors); await browser.close();
