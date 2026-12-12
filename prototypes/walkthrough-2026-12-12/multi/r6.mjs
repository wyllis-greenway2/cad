import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const bs = async () => { const j = JSON.parse(await B(p)); return j.n + ' ' + j.bodies.slice(1).join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor + ' sel=' + j.sel; };
const hist = async () => { await p.mouse.click(32, 32); await W(p, 800); const t = await barText(p); await p.mouse.click(32, 32); await W(p, 500); return t.split('Bodies |')[1]; };
await load(p, 'rep.cad.json'); console.log(await bs());
// change the original: push top +10 -> copies follow?
let [tx, ty] = await P(p, [-30, -30, 40]); await p.mouse.click(tx, ty); await W(p, 700); console.log(JSON.parse(await B(p)).sel, await barText(p)); await shot(p, 'r6a.png');
await type(p, '50'); await p.keyboard.press('Enter'); await W(p, 3000); console.log('typed 50 on top face', await bs());
// try to edit a copy
[tx, ty] = await P(p, [30, -30, JSON.parse(await B(p)).bodies[2].includes('..36,-24,50') ? 50 : 40]); await p.mouse.click(tx, ty); await W(p, 700); console.log('copy face sel', JSON.parse(await B(p)).sel, await barText(p));
await type(p, '5'); await p.keyboard.press('Enter'); await W(p, 3000); console.log('typed 5 on copy top', await bs(), await barText(p)); await shot(p, 'r6b.png');
await p.keyboard.press('Escape'); await p.mouse.click(1250, 250); await W(p, 400);
// Make independent
await rclick(p, 1150, 300); await W(p, 800); await clickTitle(p, 'Repeat'); await W(p, 400); await clickTitle(p, 'Make independent'); await W(p, 3000);
console.log('make independent', await bs(), await barText(p)); console.log('HIST', await hist()); await shot(p, 'r6c.png');
await p.keyboard.press('Control+z'); await W(p, 2500); console.log('undo', await bs(), await barText(p)); console.log('HIST', await hist());
await p.keyboard.press('Control+y'); await W(p, 2500); console.log('redo', await bs(), await barText(p));
// delete original now
let [px, py] = await P(p, [-30, -30, 25]); await p.mouse.dblclick(px, py, { delay: 90 }); await W(p, 700); await p.keyboard.press('Delete'); await W(p, 2500); console.log('delete orig', await bs(), await barText(p)); console.log('HIST', await hist());
console.log(errors);
await browser.close();
