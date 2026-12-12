import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, F, rows, histOpen, rowIcon, setLen } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, F); await histOpen(p);
for (const v of ['0','-5','40']) {
  await rowIcon(p, 'Extrude 15 mm', 'Change the numbers'); await p.waitForTimeout(1200);
  await st(p,'pencil boss'); await text(p,'pencil boss'); await shot(p,'c26_'+v+'a.png');
  await type(p, v); await text(p,'typed '+v); await shot(p,'c26_'+v+'b.png'); await p.keyboard.press('Enter'); await p.waitForTimeout(3500);
  await st(p,'boss='+v); await text(p,'boss='+v); await shot(p,'c26_'+v+'c.png');
  await p.keyboard.press('Escape'); await p.waitForTimeout(500); await histOpen(p);
  await p.keyboard.press('Control+z'); await p.waitForTimeout(3000); await st(p,'undo'); await text(p,'undo');
}
console.log('errors', errors); await browser.close();
