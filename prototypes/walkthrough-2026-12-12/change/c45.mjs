import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove, rollEnd, model } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, G); await histOpen(p);
await rowIcon(p, 'Sketch 5', 'Edit this sketch'); await p.waitForTimeout(1500); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
const f = (s) => s.titled.filter(t=>!/rename|Choose this|Select what|Select this|Hidden|Look along|Undo|Redo|Cross section|Offset plane|Normal to|Exit sketch|Put this|Settings|History|lies across/.test(t)).join(' | ');
// copy's centre, copy's rim
for (const w of [[15.46,11.46,10],[15.46+2,11.46,10],[9.46,11.46+2,10]]) { const c = await scr(p,w); console.log(w, (await under(p,c[0],c[1])).slice(0,260)); await p.mouse.click(c[0],c[1]); await p.waitForTimeout(700); await st(p,'pick'); console.log('  titles:', f(await see(p))); await T(p,'  '); await p.mouse.dblclick(c[0],c[1]); await p.waitForTimeout(800); await st(p,'dbl'); console.log('  titles:', f(await see(p))); await shot(p,'c45_'+w[0]+'.png'); await p.keyboard.press('Escape'); await p.mouse.click(1300,150); await p.waitForTimeout(300); }
// original selected then Repeat > Line repeat again: does it reopen the existing repeat?
const c0 = await scr(p,[21.46+1,11.46+1,10]); await p.mouse.click(c0[0],c0[1]); await p.waitForTimeout(500); await st(p,'orig');
await rclick(p,c0[0],c0[1]); await p.waitForTimeout(600); await clickTitle(p,'Repeat'); await clickTitle(p,'Line repeat'); await p.waitForTimeout(900); await st(p,'line repeat again'); await T(p,'line repeat again'); await shot(p,'c45z.png');
console.log('errors', errors); await browser.close();
