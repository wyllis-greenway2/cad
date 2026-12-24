import { open, shot, drag, cam, bar, st, w, model, see, ring, rclick, keys, titled, under, cmds, clickExact } from './h.mjs';
import { plate, flange, holeSketch, rels, save } from './b.mjs';
const { browser, p, errors } = await open('');
await plate(p); await flange(p); await st(p, 'bracket');
const T = await holeSketch(p); await bar(p, 'hole sketch'); await st(p, 'hs'); await cam(p, 'cam');
await p.mouse.click(300, 750); await w(p, 400); await bar(p, 'blank');
// A: centre + ctrl edge, Constraints > Dimension, type 12
await p.mouse.click(T.X(66), T.Y(14)); await w(p, 500); await st(p, 'centre');
await p.keyboard.down('Control'); await p.mouse.click(T.X(80), T.Y(30)); await p.keyboard.up('Control'); await w(p, 600); await st(p, 'ctrl edge'); console.log(await titled(p)); await shot(p, 'v4-two.png');
// B first: just type 12 Enter
await keys(p, '12'); await w(p, 300); await shot(p, 'v4-B.png'); await p.keyboard.press('Enter'); await w(p, 900); await st(p, 'B typed 12'); console.log('rels B:\n' + await rels(p));
await ring(p, 1150, 700, 'Constraints', 'Dimension'); await w(p, 700); await st(p, 'Dimension'); console.log(await titled(p));
await keys(p, '12'); await w(p, 300); await shot(p, 'v4-A.png'); await p.keyboard.press('Enter'); await w(p, 900); await st(p, 'A typed 12'); await bar(p, 'A'); console.log('rels A:\n' + await rels(p)); await shot(p, 'v4-A2.png');
console.log(errors); await browser.close();
