import { open, see, model, shot, under, menu, st, last, K, w, openFile, THEIR, MY } from './k.mjs';
const { browser, p, errors } = await open('');
await openFile(p, THEIR + 'flange.cad.json'); await p.keyboard.press('Escape'); await w(p, 800);
await p.keyboard.press('z'); await w(p, 1300); if ((await model(p)).camera.el < 0) { await p.keyboard.press('z'); await w(p, 1300); }
console.log('cam', JSON.stringify((await model(p)).camera), JSON.stringify((await model(p)).selection));
await p.keyboard.press('c'); await w(p, 500);
for (const [dx, d] of [[200, '90'], [100, '40']]) { await p.mouse.click(700, 450); await w(p, 500); await p.mouse.move(700 + dx, 450, { steps: 5 }); await w(p, 400); await p.keyboard.type(d); await p.keyboard.press('Enter'); await w(p, 800); }
await p.keyboard.press('Escape'); await w(p, 500); await p.mouse.click(200, 800); await w(p, 300);
await p.keyboard.press('z'); await w(p, 1500);
console.log('cam2', JSON.stringify((await model(p)).camera), (await under(p, 1013, 279)).slice(0, 300));
await p.mouse.click(1013, 279); await w(p, 500); console.log('sel', JSON.stringify((await model(p)).selection));
await p.keyboard.press('e'); await w(p, 800); let s = await see(p); console.log('E bar', s.text.slice(0, 300), JSON.stringify(s.titled.filter(t => /,8[5-9]\d$/.test(t))));
await shot(p, 'v12-e.png');
await p.keyboard.type('-3'); await w(p, 400); console.log('inputs', JSON.stringify((await see(p)).inputs)); await p.keyboard.press('Enter'); await w(p, 4000);
const full = JSON.parse(await model(p, true));
console.log('after', await st(p), await last(p), JSON.stringify(full.scene?.partsByKind), (await see(p)).text.slice(0, 200)); await shot(p, 'v12-after.png');
console.log(errors); await browser.close();
