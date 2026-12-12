import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const sel = async () => JSON.parse(await B(p)).sel;
const names = async () => JSON.parse(await B(p)).bodies.map(b => b.match(/\{(.*?)\}/)[1]);
await load(p, 'asm4.cad.json');
// persona: F2 to rename? right-click a body row?
await p.mouse.click(32, 32); await W(p, 700); await clickText(p, 'Bodies'); await W(p, 700);
await p.mouse.click(119, 79); await W(p, 600); console.log('click row1 sel', await sel()); await shot(p, 'h1a.png'); console.log((await titles(p)).slice(0, 500));
await p.keyboard.press('F2'); await W(p, 500); console.log('F2 ->', (await see(p)).inputs);
await rclick(p, 119, 79); await W(p, 700); console.log('rclick row ->', (await titles(p)).slice(0, 200)); await p.keyboard.press('Escape'); await W(p, 300); await shot(p, 'h1b.png');
await p.mouse.dblclick(119, 79, { delay: 100 }); await W(p, 600); console.log('dbl ->', (await see(p)).inputs, (await see(p)).focus);
await p.keyboard.press('Control+a'); await p.keyboard.type('Base plate'); await p.keyboard.press('Enter'); await W(p, 800); console.log(await barText(p));
await p.mouse.dblclick(119, 127, { delay: 100 }); await W(p, 600); await p.keyboard.press('Control+a'); await p.keyboard.type('Post was'); await p.keyboard.press('Enter'); await W(p, 800); console.log(await barText(p));
await shot(p, 'h1c.png');
// row icons
const row = await p.evaluate(() => [...document.querySelectorAll('[title]')].filter(e => { const r = e.getBoundingClientRect(); return r.x < 330 && r.y > 60 && r.width > 0; }).map(e => e.title + '@' + Math.round(e.getBoundingClientRect().x + e.getBoundingClientRect().width / 2) + ',' + Math.round(e.getBoundingClientRect().y + e.getBoundingClientRect().height / 2)));
console.log(row);
console.log(errors);
await browser.close();
