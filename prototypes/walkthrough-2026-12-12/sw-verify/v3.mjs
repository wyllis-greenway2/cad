import { open, shot, drag, cam, bar, st, w, model, see, ring, rclick, keys, titled, under, cmds, clickExact } from './h.mjs';
import { plate, flangeSketch, sx, sy } from './b.mjs';
const { browser, p, errors } = await open('');
await plate(p); await st(p, 'plate'); await cam(p, 'cam');
await flangeSketch(p); await bar(p, 'flange sketch'); await st(p, 'fs');
await clickExact(p, 'Exit sketch'); await w(p, 1500); await st(p, 'exit'); await cam(p, 'cam'); await shot(p, 'v3-exit.png');
// find strip on screen
let hit = null; for (let y = 380; y <= 560 && !hit; y += 6) for (let x = 600; x <= 900; x += 6) { const u = JSON.parse(await under(p, x, y)); if (u.some(c => /loop@/.test(c.ref))) { hit = [x, y, u.map(c => c.ref + ':' + c.rank).join(' ')]; } }
console.log('loop candidate somewhere:', hit);
console.log('under 760,462:', await under(p, 760, 462));
await p.mouse.click(760, 462); await w(p, 700); await st(p, 'click strip'); await shot(p, 'v3-strip.png'); console.log(await titled(p));
await p.mouse.click(760, 462); await w(p, 700); await st(p, 'click 2');
await p.mouse.click(760, 462); await w(p, 700); await st(p, 'click 3');
await p.keyboard.press('Escape'); await w(p, 300); await p.mouse.click(300, 800); await w(p, 300);
await p.keyboard.press('e'); await w(p, 500); await bar(p, 'E'); await p.mouse.click(760, 462); await w(p, 700); await st(p, 'E click'); await bar(p, 'E click');
console.log(errors); await browser.close();
