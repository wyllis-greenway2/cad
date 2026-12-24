import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, plate, sx, sy, rels, pts, bar } from './build.mjs';
const { browser, p, errors } = await open('');
await plate(p); await st(p, 'plate');
await p.mouse.click(650, 540); await p.waitForTimeout(700); await st(p, 'click top face'); await bar(p, 'face'); await shot(p, 'f10-face.png');
await rclick(p, 650, 540); await p.waitForTimeout(600); await txt(p, 'ring on face'); await shot(p, 'f10-ring.png');
await clickTitle(p, 'Sketch'); await p.waitForTimeout(1500); await st(p, 'sketch on face'); await bar(p, 'sk'); await shot(p, 'f10-sk.png');
console.log(errors); await browser.close();
