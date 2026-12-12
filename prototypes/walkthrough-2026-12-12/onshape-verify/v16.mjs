import { open, see, model, shot, under, menu, st, w, openFile, THEIR, MY, drag } from './k.mjs';
const { browser, p, errors } = await open('');
await openFile(p, MY + 'fl.cad.json'); await p.keyboard.press('Escape'); await w(p, 800);
await p.keyboard.press('z'); await w(p, 1300);
await drag(p, 300, 700, 300, 600, { button: 'right' }); await w(p, 1200);
// hub bore wall is a hole wall too: grey region near (620,330) in the tilted view
let hit = null; for (const pt of [[620,330],[700,300],[780,330],[600,400]]) { const u = await under(p, ...pt); console.log(pt, u.slice(0,200)); if (u.includes('b/body/c@') && !hit) hit = [...pt]; }
console.log('hit', hit);
if (hit) { await p.mouse.click(hit[0], hit[1]); await w(p, 500); console.log('sel', JSON.stringify((await model(p)).selection));
  await menu(p, 200, 700, 'Repeat', 'Round repeat'); await w(p, 1000); console.log('RR', (await model(p)).message, '|', (await see(p)).text.slice(0, 400)); await shot(p, 'v16-rr.png'); }
await browser.close();
