import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/E.cad.json');
const c = await scr(p,[22,12,10]);
for (const d of [[0,0],[0,-6],[0,-10],[8,-4],[-8,-4],[0,6]]) console.log(d, (await under(p,c[0]+d[0],c[1]+d[1])).slice(0,160));
await p.mouse.click(c[0], c[1]-6); await p.waitForTimeout(600); await st(p,'wall'); await text(p,'wall'); await shot(p,'c12a.png');
await rclick(p, c[0], c[1]-6); await p.waitForTimeout(600); await clickTitle(p,'Repeat'); await clickTitle(p,'Line repeat'); await p.waitForTimeout(800);
await st(p,'line repeat'); await text(p,'line repeat'); await titles(p,'line repeat'); await shot(p,'c12b.png');
console.log('errors', errors); await browser.close();
