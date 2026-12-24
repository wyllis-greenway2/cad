import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const sel = async () => JSON.parse(await B(p)).sel;
const bs = async () => { const j = JSON.parse(await B(p)); return j.n + ' ' + j.bodies.map(b => b.replace(/b\/x_s_0?/, '#').replace('/o{}', '')).join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor; };
await load(p, 'asm4.cad.json');
// Move the plate (posts are coaxial-locked to its holes): what follows?
let [qx, qy] = await P(p, [50, 50, 8]); await p.mouse.dblclick(qx, qy, { delay: 90 }); await W(p, 700); console.log('sel', await sel());
await p.keyboard.press('m'); await W(p, 800); await type(p, '30'); await W(p, 600); await shot(p, 'h3a.png'); await p.keyboard.press('Enter'); await W(p, 3500);
console.log('plate X+30:', await bs(), await barText(p)); await shot(p, 'h3b.png');
await p.keyboard.press('Control+z'); await W(p, 3000); console.log('undo:', await bs(), await barText(p));
// group two posts
await p.keyboard.press('Escape'); await p.mouse.click(1250, 200); await W(p, 400);
let [ax, ay] = await P(p, [20, 30, 25]); let [bx, by] = await P(p, [80, 30, 25]);
await p.mouse.dblclick(ax, ay, { delay: 90 }); await W(p, 600); await p.keyboard.down('Shift'); await p.mouse.click(bx, by); await p.keyboard.up('Shift'); await W(p, 600); console.log('two posts', await sel());
await p.keyboard.press('Control+g'); await W(p, 900); console.log('ctrl+g:', await barText(p), await sel()); await shot(p, 'h3c.png');
await p.mouse.click(1250, 200); await W(p, 400); await p.mouse.click(ax, ay); await W(p, 700); console.log('click one grouped', await sel());
await p.mouse.click(1250, 200); await W(p, 400); await p.mouse.dblclick(ax, ay, { delay: 90 }); await W(p, 700); console.log('dbl one grouped', await sel());
await p.keyboard.press('Control+Shift+g'); await W(p, 900); console.log('ungroup:', await barText(p));
console.log(errors);
await browser.close();
