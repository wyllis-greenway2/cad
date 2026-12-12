import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove, rollEnd, model } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, G);
const t = await scr(p,[-26,-14,10]);
await ring(p, t[0], t[1], 'Sketch', 'Rectangle'); await p.waitForTimeout(1500);
const a = await scr(p,[-20,-25,10]), b = await scr(p,[-16,25,10]);
await p.mouse.click(a[0],a[1]); await p.waitForTimeout(300); await p.mouse.move(b[0],b[1],{steps:6}); await p.waitForTimeout(300); await p.mouse.click(b[0],b[1]); await p.waitForTimeout(800);
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// select the rectangle's inside while still in the sketch (top view), then exit and type
const m = await scr(p,[-18,5,10]); console.log((await under(p,m[0],m[1])).slice(0,200));
await p.mouse.click(m[0],m[1]); await p.waitForTimeout(500); await st(p,'picked in sketch');
await clickText(p,'Exit sketch'); await p.waitForTimeout(2000); await st(p,'exit'); await T(p,'exit');
await type(p,'-10'); await p.keyboard.press('Enter'); await p.waitForTimeout(5000);
await st(p,'split cut'); await T(p,'split cut'); await shot(p,'c39b.png');
console.log(await p.evaluate(()=>JSON.stringify(window.__cad.snapshot().scene.partsByKind)));
await histOpen(p); await p.waitForTimeout(500); await T(p,'history'); await clickText(p,'Bodies'); await p.waitForTimeout(600); await T(p,'bodies tab'); await shot(p,'c39c.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
for (const w of [[-25,-10,10],[20,-17,10]]) { const h = await scr(p,w); console.log(w,(await under(p,h[0],h[1])).slice(0,120)); await p.mouse.dblclick(h[0],h[1]); await p.waitForTimeout(900); await st(p,'dbl '+w); await T(p,'dbl'); await shot(p,'c39d'+w[0]+'.png'); await p.keyboard.press('Escape'); await p.mouse.click(1300,150); await p.waitForTimeout(300); }
await save(p,'/home/user/cad/prototypes/walkthrough-2026-12-12/change/split.cad.json');
await p.keyboard.press('Control+z'); await p.waitForTimeout(3000); await st(p,'undo'); await T(p,'undo');
console.log('errors', errors); await browser.close();
