import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, flangeSketch, sx, sy, rels, pts, bar, cmds } from './build.mjs';
const { browser, p, errors } = await open('');
await flangeSketch(p, false); await st(p, 'rect, tool still on');
await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(1500); await st(p, 'exit'); await bar(p, 'exit'); await shot(p, 'f12-exit.png');
// user clicks the strip
await p.mouse.click(760, 462); await p.waitForTimeout(700); await st(p, 'click strip'); await bar(p, 'strip'); await shot(p, 'f12-strip.png');
await p.mouse.click(760, 462); await p.waitForTimeout(900); await st(p, 'click strip again (cycle?)'); await bar(p, 'strip2');
console.log(errors); await browser.close();
