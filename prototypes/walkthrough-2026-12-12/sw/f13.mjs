import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, flangeSketch, sx, sy, rels, pts, bar, cmds } from './build.mjs';
const { browser, p, errors } = await open('');
await flangeSketch(p, true);
await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(1500);
await p.mouse.click(760, 462); await p.waitForTimeout(700);
await p.keyboard.press('e'); await p.waitForTimeout(800); await st(p, 'face + E'); await bar(p, 'E'); await shot(p, 'f13-E.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
for (let i = 1; i <= 4; i++) { await p.mouse.click(760, 462); await p.waitForTimeout(900); const m = await st(p, 'click ' + i); }
await shot(p, 'f13-loop.png'); await bar(p, 'loop');
await type(p, '34'); await p.waitForTimeout(600); await shot(p, 'f13-typed.png');
await p.keyboard.press('Enter'); await p.waitForTimeout(3000); await st(p, 'flange'); await bar(p, 'fl'); await shot(p, 'f13-flange.png');
console.log(errors); await browser.close();
