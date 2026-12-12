import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const bs = async () => { const j = JSON.parse(await B(p)); return j.n + ' ' + j.bodies.slice(1).join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor; };
const hist = async () => { await p.mouse.click(32, 32); await W(p, 800); const t = await barText(p); await p.mouse.click(32, 32); await W(p, 500); return t.split('Bodies |')[1]; };
await load(p, 'ax.cad.json');
let [px, py] = await P(p, [20, 30, 25]);
await p.mouse.dblclick(px, py + 40, { delay: 90 }); await W(p, 700);
await rclick(p, 1150, 300); await W(p, 800); await clickTitle(p, 'Repeat'); await W(p, 400); await clickTitle(p, 'Line repeat'); await W(p, 1500);
// type distance: which field is active? just type 60
await type(p, '60'); await W(p, 500); console.log((await see(p)).inputs); await shot(p, 'r2a.png');
await p.keyboard.press('Enter'); await W(p, 3000); console.log('linked repeat', await bs()); await shot(p, 'r2b.png');
console.log('HIST', await hist());
// edit original: click its top face, type 10
let [tx, ty] = await P(p, [20, 30, 40]); await p.mouse.click(tx, ty); await W(p, 600); console.log(JSON.parse(await B(p)).sel); await type(p, '10'); await p.keyboard.press('Enter'); await W(p, 3000);
console.log('pushed original top +10', await bs());
// edit the copy: click its top face
[tx, ty] = await P(p, [80, 30, 50]); await p.mouse.click(tx, ty); await W(p, 600); console.log(JSON.parse(await B(p)).sel); await type(p, '5'); await p.keyboard.press('Enter'); await W(p, 3000);
console.log('pushed copy top +5', await bs(), await barText(p));
console.log('HIST', await hist());
console.log('saved', await save(p, 'rep.cad.json'));
console.log(errors);
await browser.close();
