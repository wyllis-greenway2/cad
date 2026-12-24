import { open, st, text, titles, scr, type, save, shot, clickText, clickTitle, ring, rclick, clickW, under } from './h.mjs';
import { base, boss, holeSketch, holeCut, pocket } from './build.mjs';
const { browser, p, errors } = await open('');
await base(p); await boss(p); await holeSketch(p); await holeCut(p);
await st(p,'hole cut'); await text(p,'hole cut'); await shot(p,'c08a.png');
await pocket(p); await st(p,'pocket sketch'); await text(p,'pocket sketch'); await shot(p,'c08b.png');
await type(p,'-4'); await shot(p,'c08c.png'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
await st(p,'pocket'); await text(p,'pocket'); await shot(p,'c08d.png');
await save(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/C.cad.json');
// explore fillet: click a vertical edge
for (const e of [[30,-20,5],[-30,-20,5],[30,20,5],[-30,20,5]]) { const s = await scr(p,e); console.log(e, s.map(Math.round), (await under(p,s[0],s[1])).slice(0,200)); }
console.log('errors', errors); await browser.close();
