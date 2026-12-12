import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove, rollEnd, model } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, G);
// persona: double click the boss top face to edit the boss feature
const t = await scr(p,[-4,-5,25]); console.log((await under(p,t[0],t[1])).slice(0,120));
await p.mouse.dblclick(t[0],t[1]); await p.waitForTimeout(900); await st(p,'dbl boss top'); await T(p,'dbl boss top'); await shot(p,'c43a.png');
await p.keyboard.press('Escape'); await p.mouse.click(1300,150); await p.waitForTimeout(400);
// app way: click the face, type the new height
await p.mouse.click(t[0],t[1]); await p.waitForTimeout(700); await st(p,'boss top'); await T(p,'boss top'); await shot(p,'c43b.png');
await type(p,'20'); await T(p,'typed 20'); await shot(p,'c43c.png'); await p.keyboard.press('Enter'); await p.waitForTimeout(4000); await st(p,'boss 20'); await T(p,'boss 20');
await histOpen(p); await T(p,'list'); await shot(p,'c43d.png'); await p.keyboard.press('Escape');
await p.keyboard.press('Control+z'); await p.waitForTimeout(3000); await st(p,'undo'); 
// pocket floor: make the pocket 6 deep
const f = await scr(p,[20,-12,6]); await p.mouse.click(f[0],f[1]); await p.waitForTimeout(700); await st(p,'pocket floor'); await T(p,'pocket floor'); await shot(p,'c43e.png');
await type(p,'6'); await p.keyboard.press('Enter'); await p.waitForTimeout(4000); await st(p,'pocket 6?'); await T(p,'pocket 6?'); await shot(p,'c43f.png');
await histOpen(p); await T(p,'list2'); await p.keyboard.press('Escape');
await p.keyboard.press('Control+z'); await p.waitForTimeout(3000); await st(p,'undo');
console.log('errors', errors); await browser.close();
