import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, F, rows, histOpen, rowIcon } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, F); await histOpen(p);
await rowIcon(p, 'Sketch 1', 'Edit this sketch'); await p.waitForTimeout(1200);
await st(p,'edit sk1'); await text(p,'edit sk1'); await titles(p,'edit sk1'); await shot(p,'c23a.png');
console.log('errors', errors); await browser.close();
