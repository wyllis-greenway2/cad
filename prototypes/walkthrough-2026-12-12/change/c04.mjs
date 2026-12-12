import { open, st, text, titles, scr, clickW, ring, type, save, shot, clickText, clickTitle, rclick } from './h.mjs';
import { base, boss } from './build.mjs';
const { browser, p, errors } = await open('');
await base(p); await boss(p); await st(p,'boss'); await text(p,'boss'); await shot(p,'c04a.png');
// hole sketch on boss top
const t = await scr(p,[3,3,25]);
await ring(p, t[0], t[1], 'Sketch', 'Circle'); await p.waitForTimeout(1200);
await st(p,'on boss top');
const c = await scr(p,[2,1,25]), e = await scr(p,[6,1,25]);
await p.mouse.click(c[0],c[1]); await p.waitForTimeout(300); await p.mouse.move(e[0],e[1],{steps:5}); await p.waitForTimeout(300);
await type(p,'8'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
await st(p,'hole circle'); await shot(p,'c04b.png');
// persona: D for dimension (SolidWorks smart dimension / Fusion D)
await p.keyboard.press('d'); await p.waitForTimeout(500); await st(p,'after D'); await text(p,'after D'); await shot(p,'c04c.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await st(p,'after Esc');
// app's way: ring > Constraints
await rclick(p, 1150, 300); await p.waitForTimeout(600); await titles(p,'ring in sketch'); await clickTitle(p,'Constraints'); await titles(p,'constraints'); await shot(p,'c04d.png');
console.log('errors', errors); await browser.close();
