import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove, rollEnd, model } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, G); await histOpen(p);
await rowIcon(p, 'Sketch 5', 'Edit this sketch'); await p.waitForTimeout(1500); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
const c0 = await scr(p,[21.46+1,11.46+1,10]); console.log((await under(p,c0[0],c0[1])).slice(0,200));
await p.mouse.click(c0[0],c0[1]); await p.waitForTimeout(500); await st(p,'orig');
await rclick(p,c0[0],c0[1]); await p.waitForTimeout(700); await titles(p,'ring'); await shot(p,'c46a.png');
await clickTitle(p,'Repeat').catch(e=>console.log('ERR no Repeat')); await clickTitle(p,'Line repeat').catch(e=>console.log('ERR no Line repeat')); await p.waitForTimeout(900); await st(p,'line repeat again'); await T(p,'line repeat again'); await shot(p,'c46b.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// Delete one copy: select copy disk, Delete
const c1 = await scr(p,[15.46+1,11.46+1,10]); await p.mouse.click(c1[0],c1[1]); await p.waitForTimeout(500); await st(p,'copy sel'); await p.keyboard.press('Delete'); await p.waitForTimeout(2500); await st(p,'copy deleted?'); await T(p,'copy deleted?'); await shot(p,'c46c.png');
console.log('errors', errors); await browser.close();
