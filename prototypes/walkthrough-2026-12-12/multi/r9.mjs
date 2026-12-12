import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const bs = async () => { const j = JSON.parse(await B(p)); return j.n + ' ' + j.bodies.slice(1).join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor + ' sel=' + j.sel; };
const hist = async () => { await p.mouse.click(32, 32); await W(p, 800); const t = await barText(p); await p.mouse.click(32, 32); await W(p, 500); return t.split('Bodies |')[1]; };
await load(p, 'rep.cad.json');
let [px, py] = await P(p, [30, -30, 25]);
await p.mouse.dblclick(px, py, { delay: 90 }); await W(p, 700);
await rclick(p, 1150, 300); await W(p, 800); await clickTitle(p, 'Repeat'); await W(p, 400); await clickTitle(p, 'Make independent'); await W(p, 3500);
console.log('made:', await bs());
await p.keyboard.press('Control+z'); await W(p, 2500); console.log('undo1', await bs()); console.log('HIST', await hist());
await p.keyboard.press('Control+y'); await W(p, 2500); console.log('redo1', await bs()); console.log('HIST', await hist());
// click copy top face and type
[px, py] = await P(p, [30, -30, 40]); await p.mouse.click(px, py); await W(p, 700); console.log('sel', JSON.parse(await B(p)).sel); await shot(p, 'r9a.png');
await type(p, '20'); await W(p, 500); await shot(p, 'r9b.png'); console.log(await barText(p), (await see(p)).inputs);
await p.keyboard.press('Enter'); await W(p, 3000); console.log('copy top typed 20:', await bs(), await barText(p)); await shot(p, 'r9c.png'); console.log('HIST', await hist());
console.log(errors);
await browser.close();
