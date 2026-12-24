import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, flangeSketch, sx, sy, rels, pts, bar, cmds } from './build.mjs';
const { browser, p, errors } = await open('');
await flangeSketch(p, true);
await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(1500);
await p.mouse.move(765, 468); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(200); }
await p.waitForTimeout(500); await shot(p, 'f17-zoom.png'); await st(p, 'zoomed');
for (const [x, y] of [[765, 468], [740, 470], [790, 470], [765, 440], [765, 500]]) console.log(x, y, (await under(p, x, y)).slice(0, 260));
console.log(errors); await browser.close();
