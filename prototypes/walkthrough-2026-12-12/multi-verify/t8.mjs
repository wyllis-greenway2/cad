import { open, see, shot, W, P, load, st, text, type, hist, ring, clickText } from './v.mjs';
const { browser, p, errors } = await open('');
await load(p, 'ax.cad.json');
const S = async () => (await st(p)).split('::').slice(1).join('::').replace(/b\/x_s_015\/o \[[^\]]*\] v=[\d.]+ ; /, '');
let [x, y] = await P(p, [20, 30, 20]);
await p.mouse.click(x - 0, y); await W(p, 800); console.log('face sel', await S());
await p.keyboard.press('Control+c'); await W(p, 800); console.log('copy:', await text(p));
await p.keyboard.press('Control+v'); await W(p, 1500); console.log('paste:', await text(p), (await S()).slice(0, 80));
await p.keyboard.press('Escape'); await p.mouse.click(1250, 150); await W(p, 500);
// dblclick mid-height
[x, y] = await P(p, [20, 30, 30]); await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 900); console.log('dbl mid', await S(), (await see(p)).inputs, await text(p)); await shot(p, 't8a.png');
await p.keyboard.press('Escape'); await p.mouse.click(1250, 150); await W(p, 500);
[x, y] = await P(p, [20, 30, 14]); await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 900); console.log('dbl low', await S());
await p.keyboard.press('Escape'); await p.mouse.click(1250, 150); await W(p, 500);
// move handle
[x, y] = await P(p, [20, 30, 12]); await p.mouse.click(x, y); await W(p, 800); console.log('face low', await S());
await p.keyboard.press('m'); await W(p, 1000); await shot(p, 't8b.png');
console.log('titled', (await see(p)).titled.filter(t => /Mov|turn|arrow/i.test(t)), 'old', await P(p, [-30, -30, 0]), 'new', await P(p, [20, 30, 0]), 'newmid', await P(p, [20, 30, 20]));
console.log(errors); await browser.close();
