import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { withFlangeHole, ringX, bar, cmds, rels, find } from './build.mjs';
const { browser, p, errors } = await open('');
await withFlangeHole(p); await st(p, 'holes done'); await shot(p, 'f31-0.png');
const e1 = await find(p, /e@80,0,0~80,0,6|e@80,0,6~80,0,0/, 430, 540, 460, 580, 2); const e2 = await find(p, /e@80,50,0~80,50,6|e@80,50,6~80,50,0/, 580, 635, 605, 670, 2); const e3 = await find(p, /e@0,50,\d+~0,50,\d+/, 835, 400, 862, 480, 2);
console.log(e1, e2, e3);
await p.mouse.click(e1[0], e1[1]); await p.waitForTimeout(600); await st(p, 'edge1'); await bar(p, 'e1'); await shot(p, 'f31-e1.png');
await p.keyboard.down('Control'); await p.mouse.click(e2[0], e2[1]); await p.waitForTimeout(500); await p.mouse.click(e3[0], e3[1]); await p.keyboard.up('Control'); await p.waitForTimeout(600); await st(p, '3 edges');
// orbit with right drag to see the 4th
await drag(p, 1100, 300, 1100 - 330, 300, { button: 'right', steps: 20 }); await p.waitForTimeout(900); await st(p, 'orbited'); await shot(p, 'f31-orbit.png');
console.log(errors); await browser.close();
