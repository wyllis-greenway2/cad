import { open, info, txt, shot, w, see, cw, typ, clickText, clickTitle, rclick, px, under } from './v.mjs';
const { browser, p, errors } = await open('');
await rclick(p, 1000, 650); await w(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Rectangle'); await w(p, 800);
await cw(p, [-30, -20, 0]); await p.mouse.move(900, 300, { steps: 5 }); await typ(p, '60'); await p.keyboard.press('Tab'); await typ(p, '40'); await p.keyboard.press('Enter'); await w(p, 800);
await clickText(p, 'Exit sketch'); await w(p, 1500); await typ(p, '10'); await p.keyboard.press('Enter'); await w(p, 2500);
let t = await px(p, [10, 5, 10]); await rclick(p, t[0], t[1]); await w(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Circle'); await w(p, 1500);
await cw(p, [0, 0, 10]); t = await px(p, [12, 2, 10]); await p.mouse.move(t[0], t[1], { steps: 5 }); await typ(p, '20'); await p.keyboard.press('Enter'); await w(p, 800);
await clickText(p, 'Exit sketch'); await w(p, 1500); await typ(p, '15'); await p.keyboard.press('Enter'); await w(p, 2500); await info(p, 'boss');
t = await px(p, [5, 5, 25]); await rclick(p, t[0], t[1]); await w(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Circle'); await w(p, 1500);
await cw(p, [3, 2, 25]); t = await px(p, [7, 2, 25]); await p.mouse.move(t[0], t[1], { steps: 5 }); await typ(p, '8'); await p.keyboard.press('Enter'); await w(p, 800);
await p.keyboard.press('Escape'); await w(p, 400); await clickText(p, 'Exit sketch'); await w(p, 2500); await info(p, 'exited'); await p.mouse.click(1250, 200); await w(p, 500);
const c = await px(p, [3, 2, 25]); const r1 = await px(p, [7, 2, 25]), r2 = await px(p, [3, 6, 25]); console.log('centre', c, 'rim+x', r1, 'rim+y', r2);
for (const pt of [[5, 4, 25], [3, 2, 25], [5, 2, 25], [3, 4, 25], [4.5, 2, 25], [1.5, 2, 25], [3, 0.5, 25]]) { const q = await px(p, pt); console.log(pt, q.map(Math.round), (await under(p, q[0], q[1])).slice(0, 130)); }
await shot(p, 'v13a.png');
await cw(p, [5, 4, 25]); await info(p, 'inside click'); await typ(p, '-25'); await txt(p, 'typed -25'); await shot(p, 'v13b.png'); await p.keyboard.press('Enter'); await w(p, 2500); await info(p, 'enter'); await txt(p, 'enter');
await p.keyboard.press('Escape'); await w(p, 500); await p.keyboard.press('Escape'); await w(p, 500); await p.mouse.click(1250, 200); await w(p, 500);
await cw(p, [3, 2, 25]); await info(p, 'centre click'); await typ(p, '-25'); await txt(p, 'c typed'); await p.keyboard.press('Enter'); await w(p, 2500); await info(p, 'c enter'); await txt(p, 'c enter');
console.log(errors); await browser.close();
