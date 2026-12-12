import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, holes, top, rels, pts, bar, cmds } from './build.mjs';
const { browser, p, errors } = await open('');
const T = await holes(p); await st(p, 'two circles'); await bar(p, 'holes'); await shot(p, 'f23-holes.png');
console.log((await rels(p)).split('\n').slice(-6).join('\n'));
// is circle 1 really free? drag it
await drag(p, T.X(68) + 12, T.Y(12), T.X(60), T.Y(20)); await p.waitForTimeout(800); await st(p, 'drag circle1'); await bar(p, 'dragc'); await shot(p, 'f23-drag.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// SW: is there a visible always-on display of dims? select all with box
await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(1500); await st(p, 'exit'); await bar(p, 'exit'); await shot(p, 'f23-exit.png');
console.log(errors); await browser.close();
