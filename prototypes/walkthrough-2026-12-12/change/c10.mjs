import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under } from './h.mjs';
import { fillets, chamfer } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/C.cad.json'); await st(p,'loaded'); await text(p,'loaded'); await shot(p,'c10a.png');
await fillets(p, true); await shot(p,'c10b.png');
await chamfer(p, true); await st(p,'chamfer'); await text(p,'chamfer'); await shot(p,'c10c.png');
await save(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/D.cad.json');
await rclick(p, 1250, 300); await p.waitForTimeout(600); await clickTitle(p,'Repeat'); await titles(p,'repeat'); await shot(p,'c10d.png');
console.log('errors', errors); await browser.close();
