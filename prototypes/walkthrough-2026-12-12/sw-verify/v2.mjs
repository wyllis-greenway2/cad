import { open, shot, drag, cam, bar, st, w, model, see, ring, rclick, keys, titled, under, cmds, clickExact } from './h.mjs';
const { browser, p, errors } = await open('');
await rclick(p, 700, 450); await w(p, 800); console.log('RC origin:', await titled(p)); await shot(p, 'v2-rc-origin.png');
await p.keyboard.press('Escape'); await w(p, 300); await p.mouse.click(300, 300); await w(p, 300);
await rclick(p, 1100, 200); await w(p, 800); console.log('RC elsewhere:', await titled(p)); await shot(p, 'v2-ring.png');
await clickExact(p, 'Sketch'); await w(p, 800); await bar(p, 'after Sketch'); await cam(p, 'cam');
await p.mouse.move(900, 600); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 100); await w(p, 150); }
await ring(p, 1100, 200, 'Sketch', 'Rectangle'); await bar(p, 'rect tool');
await p.mouse.click(702, 452); await w(p, 400); await p.mouse.move(900, 350, { steps: 8 }); await w(p, 300);
await keys(p, '80'); await p.keyboard.press('Tab'); await keys(p, '50'); await p.keyboard.press('Enter'); await w(p, 900);
await bar(p, 'rect done'); await shot(p, 'v2-rect.png');
await p.keyboard.press('Escape'); await w(p, 400); await bar(p, 'esc1'); await st(p, 'esc1');
const c = await cmds(p); console.log('relations:', (c.match(/"kind":"[a-zA-Z]+"/g) || []).join(' ')); console.log('at:', (c.match(/"at":\[[^\]]*\]/g) || []).join(' '));
console.log('under 700,450:', await under(p, 700, 450));
await p.mouse.click(700, 450); await w(p, 600); await st(p, 'click corner'); console.log(await titled(p)); await shot(p, 'v2-corner.png');
// bring axes back if hidden
try { await clickExact(p, 'Show the axes'); } catch (e) { console.log('no show-axes button'); }
await w(p, 400); await p.mouse.click(300, 750); await w(p, 300);
await drag(p, 700 + 80 * 3.735, 450 - 25 * 3.735, 700 + 100 * 3.735, 450 - 40 * 3.735); await w(p, 700); console.log('after drag at:', ((await cmds(p)).match(/"at":\[[^\]]*\]/g) || []).slice(-6).join(' ')); await bar(p, 'drag'); await shot(p, 'v2-drag.png');
await p.mouse.click(300, 750); await w(p, 300); await st(p, 'blank');
await p.keyboard.press('Escape'); await w(p, 400); await bar(p, 'escA');
await p.keyboard.press('Escape'); await w(p, 400); await bar(p, 'escB');
console.log(errors); await browser.close();
