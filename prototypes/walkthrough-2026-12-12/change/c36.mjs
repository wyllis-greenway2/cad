import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove, rollEnd } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, G); await histOpen(p);
// reorder: drag the Chamfer row above the fillets
const a = await rowY(p,'Chamfer 1 mm'), b = await rowY(p,'Fillet 5 mm');
await p.mouse.move(a[0]+30,a[1]); await p.mouse.down(); await p.mouse.move(a[0]+30,a[1]-40,{steps:6}); await p.waitForTimeout(400); await shot(p,'c36a.png'); await p.mouse.move(b[0]+30,b[1]-20,{steps:8}); await p.waitForTimeout(500); await p.mouse.up(); await p.waitForTimeout(1500);
await st(p,'row drag'); await T(p,'row drag');
// right click a row: suppress?
await p.mouse.click(a[0]+30,a[1],{button:'right'}); await p.waitForTimeout(800); await st(p,'row rclick'); await T(p,'row rclick'); await shot(p,'c36b.png'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
// fillet too big by the row's pencil
await histOpen(p); await rowIcon(p,'Fillet 3 mm','Change the numbers'); await st(p,'pencil fillet3'); await T(p,'pencil fillet3'); await shot(p,'c36c.png');
await type(p,'50'); await T(p,'typed 50'); await p.keyboard.press('Enter'); await p.waitForTimeout(4000); await st(p,'fillet 50'); await T(p,'fillet 50'); await shot(p,'c36d.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(500); await shot(p,'c36e.png'); await st(p,'esc');
await p.keyboard.press('Control+z'); await p.waitForTimeout(3000); await st(p,'undo');
console.log('errors', errors); await browser.close();
