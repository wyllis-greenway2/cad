import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, F, rows, histOpen, rowIcon, setLen } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, F); const s0 = await st(p,'start'); await histOpen(p);
await rowIcon(p, 'Sketch 1', 'Edit this sketch'); await p.waitForTimeout(1200);
await setLen(p, [5,-20,0], '80', true); await st(p,'w=80 in sketch'); await text(p,'w=80'); await shot(p,'c24a.png');
await clickText(p,'Exit sketch'); await p.waitForTimeout(3000); await st(p,'w=80 exit'); await text(p,'w=80 exit'); await rows(p,'w=80'); await shot(p,'c24b.png');
await p.keyboard.press('Control+z'); await p.waitForTimeout(2500); await st(p,'undo1'); await text(p,'undo1');
await p.keyboard.press('Control+z'); await p.waitForTimeout(2500); await st(p,'undo2'); await text(p,'undo2');
console.log('errors', errors); await browser.close();
