import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, F, rows, histOpen, rowIcon, setLen, see, barPos, rowY, drag, rollAbove } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, F);
await drag(p, 1100, 600, 1040, 420, {button:'right'}); await p.waitForTimeout(1200);
await p.mouse.move(700,450); await p.mouse.wheel(0, 200); await p.waitForTimeout(800);
await shot(p,'c32a.png'); await st(p,'G');
for (const e of [[30,-20,5],[30,20,5],[-30,20,5],[-30,-20,5],[0,0,25],[20,-12,6],[10,0,20]]) { const s = await scr(p,e); console.log(e, s.map(Math.round), (await under(p,s[0],s[1])).slice(0,110)); }
await save(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/G.cad.json');
console.log('errors', errors); await browser.close();
