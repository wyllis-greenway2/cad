import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, F, rows, histOpen, rowIcon, setSk1 } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, F); await histOpen(p);
await rowIcon(p, 'Sketch 1', 'Edit this sketch'); await p.waitForTimeout(1200);
const o = await scr(p,[5,-20,0]); console.log(o, await under(p,o[0],o[1]));
await p.mouse.click(o[0],o[1]); await p.waitForTimeout(800); await st(p,'picked'); await shot(p,'c24x.png');
const s = await (await import('./h.mjs')).see(p); console.log(s.titled.filter(t=>!/rename|Choose this|Select what|Select this|Hidden/.test(t)).join(' | '));
console.log('errors', errors); await browser.close();
