import { open, see, shot, W, P, load, st, text, type, hist, ring, clickText, under, model } from './v.mjs';
const { browser, p, errors } = await open('');
await p.mouse.move(700, 450); await p.mouse.wheel(0, 600); await W(p, 800);
await ring(p, 400, 300, 'Sketch', 'Rect'); await W(p, 900);
await p.mouse.click(700, 450); await W(p); await p.mouse.move(900, 330, { steps: 5 }); await W(p);
await type(p, '100'); await p.keyboard.press('Tab'); await type(p, '60'); await p.keyboard.press('Enter'); await W(p, 900); await shot(p, 't14a.png');
await clickText(p, 'Exit sketch'); await W(p, 1200); await type(p, '8'); await p.keyboard.press('Enter'); await W(p, 2500);
console.log('plate', await st(p)); console.log('cam before', (await model(p)).camera);
let [x, y] = await P(p, [50, 30, 8]); await p.mouse.click(x, y); await W(p);
await ring(p, x, y, 'Sketch', 'Circle'); await W(p, 2000);
console.log('cam in sketch', (await model(p)).camera, 'x=80 at', await P(p, [80, 30, 8]), 'x=100 at', await P(p, [100, 30, 8]), 'origin', await P(p, [0, 0, 8])); await shot(p, 't14b.png');
await p.mouse.move(700, 450); await p.mouse.wheel(0, 500); await W(p, 900);
for (const cx of [20, 80]) { [x, y] = await P(p, [cx, 30, 8]); await p.mouse.move(x, y, { steps: 4 }); await W(p, 300); await p.mouse.click(x, y); await W(p);
  await p.mouse.move(x + 30, y + 10, { steps: 4 }); await W(p, 300); await type(p, '8'); await W(p, 300); await p.keyboard.press('Enter'); await W(p, 800); }
await shot(p, 't14c.png');
await clickText(p, 'Exit sketch'); await W(p, 1500); console.log('exit', (await st(p)).split('::')[2], await text(p)); await shot(p, 't14d.png');
await p.mouse.click(1250,150); await W(p,500); let c1 = await P(p,[20,30,8]), c2 = await P(p,[80,30,8]); console.log('u1', (await under(p,c1[0],c1[1])).slice(0,160)); await p.mouse.click(c1[0],c1[1]); await W(p,500); await p.keyboard.down('Shift'); await p.mouse.click(c2[0],c2[1]); await p.keyboard.up('Shift'); await W(p,700); console.log('selB', (await st(p)).split('::')[2], await text(p)); await type(p, '-8'); await W(p, 500); console.log('typed', (await see(p)).inputs, await text(p)); await p.keyboard.press('Enter'); await W(p, 3000);
console.log('after -8', await st(p), await text(p)); await shot(p, 't14e.png');
console.log(errors); await browser.close();
