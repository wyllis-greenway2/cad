import { open, shot, drag, cam, bar, st, w, model, see, ring, rclick, keys, titled, under, cmds, clickExact, load, SW } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, SW + 'bracket3.cad.json');
await clickExact(p, 'History'); await w(p, 800);
const before = await titled(p);
await rclick(p, 167, 79); await w(p, 800); const after = await titled(p); console.log('right click row changed titled list:', before !== after, after.split(' ; ').filter(t => !before.includes(t)).join(' ; ')); await shot(p, 'v11-rc.png'); await st(p, 'rc');
await p.keyboard.press('Escape'); await w(p, 300);
await p.mouse.dblclick(167, 79); await w(p, 1500); await bar(p, 'dblclick row'); await st(p, 'dbl'); await cam(p, 'cam'); await shot(p, 'v11-dbl.png');
await p.keyboard.press('Escape'); await w(p, 400); await p.keyboard.press('Escape'); await w(p, 400); await bar(p, 'esc');
let t = await titled(p); if (!/Close @32,32/.test(t)) { await clickExact(p, 'History'); await w(p, 800); }
await p.mouse.click(167, 127); await w(p, 800); await st(p, 'click extrude row'); await keys(p, '8'); await w(p, 400); console.log((await see(p)).inputs.join(';'), (await titled(p)).split(' ; ').filter(t => /mm\)/.test(t)).join(' ; ')); await shot(p, 'v11-8.png');
await p.keyboard.press('Enter'); await w(p, 2500); await st(p, 'enter');
await p.keyboard.press('Escape'); await w(p, 400); await p.keyboard.press('Escape'); await w(p, 400);
t = await titled(p); if (!/Close @32,32/.test(t)) { await clickExact(p, 'History'); await w(p, 800); }
await p.mouse.move(167, 127); await w(p, 400); await p.mouse.click(258, 127); await w(p, 1800); await st(p, 'pencil Extrude 6'); await keys(p, '8'); await w(p, 400); await shot(p, 'v11-edit8.png'); await p.keyboard.press('Enter'); await w(p, 7000); await st(p, 'after 8'); await bar(p, 'after 8'); await shot(p, 'v11-after8.png');
console.log(errors); await browser.close();
