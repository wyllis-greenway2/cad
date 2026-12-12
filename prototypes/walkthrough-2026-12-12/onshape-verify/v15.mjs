import { open, see, model, shot, under, menu, st, last, K, w, openFile, THEIR, MY, drag, saveAs } from './k.mjs';
const { browser, p, errors } = await open('');
await openFile(p, THEIR + 'two-holes.cad.json'); await p.keyboard.press('Escape'); await w(p, 800);
console.log(await st(p));
await drag(p, 1000, 640, 900, 720, { button: 'right' }); await w(p, 1200); await shot(p, 'v15-view.png');
// find a hole wall
let hit = null; for (let x = 300; x < 1300 && !hit; x += 12) for (let y = 200; y < 750 && !hit; y += 12) { const u = await under(p, x, y); if (/CYL/.test(u.slice(0, 60)) && /curved|round/.test(u) ) hit = [x, y, u.slice(0, 200)]; }
console.log('hit', hit);
if (hit) { await p.mouse.click(hit[0], hit[1]); await w(p, 500); console.log('sel', JSON.stringify((await model(p)).selection));
  await menu(p, 200, 300, 'Repeat', 'Round repeat'); await w(p, 1000); console.log('RR', (await model(p)).message, '|', (await see(p)).text.slice(0, 400)); await shot(p, 'v15-rr.png'); await p.keyboard.press('Escape'); await w(p, 300); await p.keyboard.press('Escape'); }
console.log('saved as', await saveAs(p, MY + 'b.cad.json')); await w(p, 2000); console.log((await see(p)).text.slice(0, 200));
await p.reload(); await p.waitForFunction(() => !!window.__cad, null, { timeout: 60000 }); await w(p, 3500);
console.log('RELOAD AFTER PROJECT SAVE', (await see(p)).text.slice(0, 400), (await model(p)).history.count); await shot(p, 'v15-reload.png');
console.log(errors); await browser.close();
