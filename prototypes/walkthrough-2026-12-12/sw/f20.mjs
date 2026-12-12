import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, holeSketch, top, rels, pts, bar, cmds } from './build.mjs';
const { browser, p, errors } = await open('');
const T = await holeSketch(p); await st(p, 'circle, esc'); await bar(p, 'esc');
await p.mouse.click(300, 750); await p.waitForTimeout(400);
// select centre, ctrl+click the right edge
await p.mouse.click(T.X(66.03), T.Y(14.01)); await p.waitForTimeout(500); await st(p, 'click centre');
await p.keyboard.down('Control'); await p.mouse.click(T.X(80), T.Y(30)); await p.keyboard.up('Control'); await p.waitForTimeout(500); await st(p, 'ctrl+click right edge'); await shot(p, 'f20-ctrl.png'); await bar(p, 'ctrl');
await p.mouse.click(300, 750); await p.waitForTimeout(400);
await p.mouse.click(T.X(66.03), T.Y(14.01)); await p.waitForTimeout(500);
await p.keyboard.down('Shift'); await p.mouse.click(T.X(80), T.Y(30)); await p.keyboard.up('Shift'); await p.waitForTimeout(500); await st(p, 'shift+click right edge'); await shot(p, 'f20-shift.png'); await txt(p, 'shift');
await ring(p, 1150, 700, 'Constraints', 'Dimension'); await p.waitForTimeout(700); await st(p, 'Dimension'); await txt(p, 'dim'); await shot(p, 'f20-dim.png');
await type(p, '12'); await p.waitForTimeout(300); await shot(p, 'f20-dim12.png'); await p.keyboard.press('Enter'); await p.waitForTimeout(900); await st(p, '12 enter'); await bar(p, 'd12'); await shot(p, 'f20-dim-done.png');
console.log((await rels(p)).split('\n').slice(-4).join('\n')); console.log((await cmds(p)).slice(-600));
console.log(errors); await browser.close();
