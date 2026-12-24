import { open, info, txt, shot, w, see, cw, typ, clickText, clickTitle, rclick, px, under, loadFile, hist, rowBtn } from './v.mjs';
const { browser, p, errors } = await open('');
await loadFile(p, 'G.cad.json'); await hist(p);
let t = await cw(p, [20, -12, 6]); await info(p, 'floor picked'); await txt(p, 'floor'); await shot(p, 'v09a.png');
await typ(p, '6'); await txt(p, 'typed 6'); await shot(p, 'v09b.png'); await p.keyboard.press('Enter'); await w(p, 2500); await info(p, 'floor 6'); await txt(p, 'floor 6');
await p.keyboard.press('Escape'); await w(p, 600); await p.keyboard.press('Escape'); await w(p, 600); await info(p, 'esc');
t = await px(p, [-4, -5, 25]); await p.mouse.dblclick(t[0], t[1]); await w(p, 900); await info(p, 'dbl boss top'); await txt(p, 'dbl');
await p.keyboard.press('Escape'); await w(p, 600);
await cw(p, [-4, -5, 25]); await info(p, 'boss top'); await typ(p, '20'); await w(p, 1500); await info(p, 'typed 20'); await txt(p, 'typed 20'); await shot(p, 'v09c.png');
await p.keyboard.press('Enter'); await w(p, 2500); await info(p, 'enter 20'); await txt(p, 'enter 20');
await p.keyboard.press('Escape'); await w(p, 600); await p.keyboard.press('Escape'); await w(p, 600); await info(p, 'esc');
// rim
t = await px(p, [-7.07, -7.07, 25]); console.log(await under(p, t[0], t[1]));
for (const pt of [[-7.07,-7.07,25],[-6.36,-6.36,25],[-9,0,25],[0,-9,25],[0,-10,24]]) { const q = await px(p, pt); console.log(pt, (await under(p, q[0], q[1])).slice(0,200)); }
console.log(errors); await browser.close();
