import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under } from './h.mjs';
import { smallHole } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/D.cad.json');
await smallHole(p); await st(p,'small sketch'); await text(p,'small sketch'); await shot(p,'c11a.png');
const c = await scr(p,[22,12,10]); console.log(c, await under(p,c[0]+12,c[1]), await under(p,c[0]+16,c[1]));
await p.mouse.click(c[0]+13,c[1]); await p.waitForTimeout(500); await st(p,'pick'); await text(p,'pick');
await type(p,'-10'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); await st(p,'small hole'); await text(p,'small hole'); await shot(p,'c11b.png');
await save(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/E.cad.json');
// persona: click the hole wall, then Repeat > Line repeat
const w = await scr(p,[22,10.1,6]); console.log(await under(p,w[0],w[1]));
const w2 = await scr(p,[20.2,12,5]); console.log(await under(p,w2[0],w2[1]));
console.log('errors', errors); await browser.close();
