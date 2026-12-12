import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const sel = async () => JSON.parse(await B(p)).sel;
await load(p, 'asm4.cad.json');
let [ax, ay] = await P(p, [20, 30, 25]); let [bx, by] = await P(p, [80, 30, 25]);
// measure between two posts: select both bodies then Tape measure
await p.mouse.dblclick(ax, ay, { delay: 90 }); await W(p, 600); await p.keyboard.down('Shift'); await p.mouse.click(bx, by); await p.keyboard.up('Shift'); await W(p, 600);
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'View'); await W(p, 400); await clickTitle(p, 'Tape measure'); await W(p, 1500);
console.log('two bodies:', await barText(p)); await shot(p, 't1a.png');
await p.keyboard.press('Escape'); await W(p, 300); await p.mouse.click(1250, 200); await W(p, 400);
// two faces: post A round face + post B round face
await p.mouse.click(ax, ay); await W(p, 500); await p.keyboard.down('Shift'); await p.mouse.click(bx, by); await p.keyboard.up('Shift'); await W(p, 700);
console.log('two round faces sel:', await sel(), await barText(p)); await shot(p, 't1b.png');
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'View'); await W(p, 400); await clickTitle(p, 'Tape measure'); await W(p, 1500);
console.log('two round faces tape:', await barText(p)); await shot(p, 't1c.png'); console.log((await titles(p)).slice(0, 400));
await p.keyboard.press('Escape'); await W(p, 300); await p.mouse.click(1250, 200); await W(p, 400);
// plate top & bar top (parallel faces): distance?
let [qx, qy] = await P(p, [50, 50, 8]); let [rx, ry] = await P(p, [50, 30, 56]);
await p.mouse.click(qx, qy); await W(p, 500); await p.keyboard.down('Shift'); await p.mouse.click(rx, ry); await p.keyboard.up('Shift'); await W(p, 700);
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'View'); await W(p, 400); await clickTitle(p, 'Tape measure'); await W(p, 1500);
console.log('plate top/bar top tape:', await barText(p)); await shot(p, 't1d.png');
console.log(errors);
await browser.close();
