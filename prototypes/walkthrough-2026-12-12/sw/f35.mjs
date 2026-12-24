import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { load, ringX, bar, cmds, rels, find, top, clickExact } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/sw/bracket2.cad.json'); await st(p, 'loaded'); await shot(p, 'f35-0.png');
await clickTitle(p, 'History'); await p.waitForTimeout(800); await shot(p, 'f35-hist.png'); await txt(p, 'hist');
// SW: right-click Sketch 1 row, expect Edit Sketch
await rclick(p, 167, 79); await p.waitForTimeout(700); await shot(p, 'f35-rc.png'); await bar(p, 'rclick row');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// SW: double click the sketch row
await p.mouse.dblclick(167, 79); await p.waitForTimeout(900); await bar(p, 'dblclick row'); await shot(p, 'f35-dbl.png'); await st(p, 'dbl');
console.log(errors); await browser.close();
