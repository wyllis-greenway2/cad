import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { flangeHoleSketch, ringX, bar, cmds, rels, find } from './build.mjs';
const { browser, p, errors } = await open('');
await flangeHoleSketch(p); await st(p, 'flange circle'); await bar(p, 'fc'); await shot(p, 'f29-sk.png');
console.log((await rels(p)).split('\n').slice(-3).join('\n'));
const cc = JSON.parse(await cmds(p)); const flat = []; const walk = c => { if (c.commands) c.commands.forEach(walk); else flat.push(c); }; cc.forEach(walk);
console.log(JSON.stringify(flat.filter(c => c.type === 'addPart' && /\.c$/.test(c.part.ref)).pop()));
await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(1500); await st(p, 'exit'); await shot(p, 'f29-exit.png');
console.log(errors); await browser.close();
