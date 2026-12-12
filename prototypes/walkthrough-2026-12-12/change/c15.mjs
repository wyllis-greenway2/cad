import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under } from './h.mjs';
import { smallHole, repeatHoles, mirrorHoles, pickDisks, HP } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/D.cad.json');
await smallHole(p); await repeatHoles(p); await mirrorHoles(p);
await st(p,'mirrored'); await text(p,'mirrored'); await titles(p,'mirrored'); await shot(p,'c15a.png');
console.log(await p.evaluate(()=>JSON.stringify(window.__cad.snapshot().project.commands.slice(-1)).slice(0,1500)));
await p.keyboard.press('Enter'); await p.waitForTimeout(1200); await st(p,'enter again'); await shot(p,'c15b.png');
console.log('errors', errors); await browser.close();
