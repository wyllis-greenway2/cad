import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, F, rows, histOpen, rowIcon, setLen } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, F); await histOpen(p);
await rowIcon(p, 'Sketch 1', 'Edit this sketch'); await p.waitForTimeout(1200);
await setLen(p, [5,-20,0], '20'); await st(p,'w=20 in sketch'); await shot(p,'c25a.png');
await clickText(p,'Exit sketch'); await p.waitForTimeout(4000); await st(p,'w=20 exit'); await text(p,'w=20 exit'); await rows(p,'w=20'); await shot(p,'c25b.png');
await p.mouse.move(170,400); await p.mouse.wheel(0,900); await p.waitForTimeout(600); await shot(p,'c25c.png');
// close history, orbit view to look at the part
await p.keyboard.press('Escape'); await p.waitForTimeout(500); await shot(p,'c25d.png'); await text(p,'closed');
await p.keyboard.press('Control+z'); await p.waitForTimeout(3000); await st(p,'undo1');
console.log('errors', errors); await browser.close();
