import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, holeSketch, top, rels, pts, bar, cmds } from './build.mjs';
const { browser, p, errors } = await open('');
const T = await holeSketch(p);
await p.mouse.click(300, 750); await p.waitForTimeout(400);
const lastRel = async l => console.log(l, (await rels(p)).split('\n').slice(-3).join(' || '));
await p.mouse.click(T.X(66.03), T.Y(14.01)); await p.waitForTimeout(500);
await p.keyboard.down('Control'); await p.mouse.click(T.X(80), T.Y(30)); await p.keyboard.up('Control'); await p.waitForTimeout(500);
// way A: type straight away with the measured bubble showing
await type(p, '12'); await p.waitForTimeout(400); await shot(p, 'f21-a.png'); await txt(p, 'A typed'); await p.keyboard.press('Enter'); await p.waitForTimeout(900); await lastRel('A'); await bar(p, 'A');
await shot(p, 'f21-a2.png');
// second dimension: centre to bottom edge
await p.mouse.click(300, 750); await p.waitForTimeout(400);
await p.mouse.click(T.X(68), T.Y(14.01)); await p.waitForTimeout(500); await st(p, 'centre again');
await p.keyboard.down('Control'); await p.mouse.click(T.X(40), T.Y(0)); await p.keyboard.up('Control'); await p.waitForTimeout(500); await st(p, '+bottom edge'); await txt(p, 'B');
await shot(p, 'f21-b.png');
console.log(errors); await browser.close();
