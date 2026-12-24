import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { load, ringX, bar, cmds, rels, find, top, clickExact } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/sw/bracket3.cad.json'); await st(p, 'loaded');
await clickTitle(p, 'History'); await p.waitForTimeout(800);
// Edit feature: plate extrude 6 -> 8
await p.mouse.move(167, 127); await p.waitForTimeout(400); await txt(p, 'hover row'); 
await p.mouse.click(167, 127); await p.waitForTimeout(800); await st(p, 'click Extrude 6 row'); await shot(p, 'f37-row.png'); await txt(p, 'row clicked');
console.log(errors); 
globalThis.P = p; globalThis.B = browser;
