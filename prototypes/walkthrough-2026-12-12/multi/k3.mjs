import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const bs = async (p) => { const j = JSON.parse(await B(p)); return j.n + ' ' + j.bodies.map(b => b.replace(/b\/x_s_0?/, '#').replace('/o{}', '').replace(/ v=.*/, '')).join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor + ' sel=' + j.sel; };
const hist = async (p) => { await p.mouse.click(32, 32); await W(p, 800); const t = await barText(p); await p.mouse.click(32, 32); await W(p, 500); return t.split('Bodies |')[1]; };
const { browser, p, errors } = await open('');
await load(p, 'pp.cad.json');
let [x, y] = await P(p, [-30, -30, 25]); await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 700);
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'Repeat'); await W(p, 400); await clickTitle(p, 'Round repeat'); await W(p, 1800);
await clickText(p, 'Independent'); await W(p, 800); await p.keyboard.press('Enter'); await W(p, 3500);
await p.keyboard.press('Escape'); await p.mouse.click(1250, 200); await W(p, 400);
// select copy #27.1 at (6,-30)
[x, y] = await P(p, [6, -30, 30]); await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 700); console.log('sel', JSON.parse(await B(p)).sel);
await p.keyboard.press('Delete'); await W(p, 2500); console.log('Delete copy:', await bs(p), '|', await barText(p)); await shot(p, 'k3a.png'); console.log('HIST', await hist(p));
await p.keyboard.press('Delete'); await W(p, 2500); console.log('Delete again:', await bs(p), '|', await barText(p));
// move the copy alone
await p.keyboard.press('m'); await W(p, 700); await type(p, '10'); await p.keyboard.press('Enter'); await W(p, 3000); console.log('move copy X10:', await bs(p), '|', await barText(p));
// the original now
await p.keyboard.press('Escape'); await p.mouse.click(1250, 200); await W(p, 400);
[x, y] = await P(p, [-30, -30, 30]); const u = await under(p, x, y); console.log(u.slice(0, 120)); await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 700); console.log('sel', JSON.parse(await B(p)).sel);
await p.keyboard.press('Delete'); await W(p, 2500); console.log('Delete original:', await bs(p), '|', await barText(p)); console.log('HIST', await hist(p));
console.log(errors); await browser.close();
