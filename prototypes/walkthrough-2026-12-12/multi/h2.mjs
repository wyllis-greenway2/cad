import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const sel = async () => JSON.parse(await B(p)).sel;
const hid = () => p.evaluate(() => JSON.stringify(window.__cad.frame().hiddenBodies));
await load(p, 'asm4.cad.json');
await p.mouse.click(32, 32); await W(p, 700); await clickText(p, 'Bodies'); await W(p, 700);
// hide the bar (row 4)
await p.mouse.move(119, 223); await W(p, 300); await p.mouse.click(226, 223); await W(p, 1200); console.log('hide bar', await hid(), await barText(p)); await shot(p, 'h2a.png');
console.log((await titles(p)).slice(0, 1200));
// multi-select rows: click row2, shift+click row3, ctrl+click
await p.mouse.click(119, 127); await W(p, 400); await p.keyboard.down('Shift'); await p.mouse.click(119, 175); await p.keyboard.up('Shift'); await W(p, 500); console.log('shift rows', await sel());
await p.mouse.click(119, 127); await W(p, 400); await p.keyboard.down('Control'); await p.mouse.click(119, 175); await p.keyboard.up('Control'); await W(p, 500); console.log('ctrl rows', await sel());
await p.keyboard.press('Control+g'); await W(p, 900); console.log('ctrl+g', await barText(p), await sel()); await shot(p, 'h2b.png');
await p.mouse.click(32, 32); await W(p, 500); await p.mouse.click(1250, 200); await W(p, 500);
// click one grouped post in view
let [px, py] = await P(p, [20, 30, 30]); await p.mouse.dblclick(px, py, { delay: 90 }); await W(p, 700); console.log('dbl on grouped post', await sel());
await p.mouse.click(1250, 200); await W(p, 400); await p.mouse.click(px, py); await W(p, 700); console.log('click on grouped post', await sel());
await p.keyboard.press('Escape'); await p.mouse.click(1250, 200); await W(p, 400);
await p.keyboard.press('Control+a'); await W(p, 600); console.log('ctrl+a', await sel(), await barText(p));
// hidden body: Show all?
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'View'); await W(p, 500); console.log((await titles(p)).slice(0, 500)); await shot(p, 'h2c.png');
console.log(errors);
await browser.close();
