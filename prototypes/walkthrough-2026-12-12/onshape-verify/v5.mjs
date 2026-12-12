import { open, see, model, shot, under, menu, at, st, last, K, w, openFile, circleOnDisc, MY, drag } from './k.mjs';
const mode = process.argv[2];
const { browser, p, errors } = await open('');
await openFile(p, MY + 'fl.cad.json'); await p.keyboard.press('Escape'); await w(p, 400);
console.log('loaded', await st(p));
await circleOnDisc(p);
console.log('circle', await st(p), (await see(p)).text.slice(0, 200));
await menu(p, 200, 300, 'Repeat', 'Round repeat'); await w(p, 1200);
let s = await see(p); console.log('RR', await st(p), s.text.slice(0, 300), JSON.stringify(s.inputs), JSON.stringify(s.titled)); await shot(p, 'v5-rr.png');
if (mode === 'six') {
  await p.keyboard.type('6'); await w(p, 400); console.log('typed', JSON.stringify((await see(p)).inputs));
  await p.keyboard.press('Enter'); await w(p, 3000);
  s = await see(p); console.log('after', await st(p), await last(p), s.text.slice(0, 300), JSON.stringify(s.inputs)); await shot(p, 'v5-six.png');
} else if (mode === 'a') {
  await p.mouse.click(700, 450); await w(p, 700); console.log('click origin', await st(p), (await see(p)).text.slice(0, 300)); await shot(p, 'v5-a1.png');
  await p.keyboard.press('Enter'); await w(p, 2000); console.log('enter', await st(p), await last(p, 2)); await shot(p, 'v5-a2.png');
} else if (mode === 'b') {
  await drag(p, 1264, 450, 702, 451, { steps: 20 }); await w(p, 800); s = await see(p); console.log('drag', await st(p), s.text.slice(0, 300), JSON.stringify(s.inputs)); await shot(p, 'v5-b1.png');
  const full = JSON.parse(await model(p, true)); console.log('op', JSON.stringify(full.op).slice(0, 500));
}
console.log(errors); await browser.close();
