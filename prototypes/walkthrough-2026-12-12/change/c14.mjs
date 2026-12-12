import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under } from './h.mjs';
import { smallHole, repeatHoles } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/D.cad.json');
await smallHole(p); await repeatHoles(p); await shot(p,'c14a.png');
// select the three disks: click, shift-click
const pts = [[21.46,11.46,10],[15.46,11.46,10],[9.46,11.46,10]];
for (let i=0;i<3;i++){ const s = await scr(p,pts[i]); console.log((await under(p,s[0]+13,s[1])).slice(0,120)); if(i) await p.keyboard.down('Shift'); await p.mouse.click(s[0]+13,s[1]); if(i) await p.keyboard.up('Shift'); await p.waitForTimeout(400); }
await st(p,'3 disks'); await text(p,'3 disks'); await shot(p,'c14b.png');
const s0 = await scr(p,pts[0]);
await rclick(p, s0[0]+13, s0[1]); await p.waitForTimeout(600); await clickTitle(p,'Repeat'); await clickTitle(p,'Mirror copy'); await p.waitForTimeout(800);
await st(p,'mirror'); await text(p,'mirror'); await titles(p,'mirror'); await shot(p,'c14c.png');
console.log('errors', errors); await browser.close();
