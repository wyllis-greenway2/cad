import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const sel = async (p) => JSON.parse(await B(p)).sel;
const bs = async (p) => { const j = JSON.parse(await B(p)); return j.n + ' ' + j.bodies.map(b => b.replace(/b\/x_s_0?/, '#').replace('/o{}', '')).join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor; };
const hist = async (p) => { await p.mouse.click(32, 32); await W(p, 800); const t = await barText(p); await p.mouse.click(32, 32); await W(p, 500); return t.split('Bodies |')[1]; };
for (const kind of ['Subtract', 'Add', 'Intersect']) {
  const { browser, p, errors } = await open('');
  await load(p, 'ax.cad.json');
  let [qx, qy] = await P(p, [60, 45, 8]); let [ax, ay] = await P(p, [20, 30, 14]);
  await p.mouse.dblclick(qx, qy, { delay: 90 }); await W(p, 600);
  if (kind !== 'Subtract') { await p.keyboard.down('Shift'); await p.mouse.click(ax, ay); await p.keyboard.up('Shift'); await W(p, 600); }
  console.log(kind, 'sel', await sel(p));
  await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'Shape'); await W(p, 400); await clickTitle(p, 'Boolean'); await W(p, 400); await clickTitle(p, kind); await W(p, 2500);
  console.log(' ->', await bs(p), '|', await barText(p));
  if (kind === 'Subtract') {
    await p.keyboard.press('Enter'); await W(p, 1500); console.log(' Enter ->', await barText(p));
    await p.mouse.click(ax, ay); await W(p, 1200); await shot(p, 'x2a.png'); console.log(' click post', await sel(p), (await titles(p)).slice(0, 300));
    await p.keyboard.press('Enter'); await W(p, 3500); console.log(' Enter2 ->', await bs(p), '|', await barText(p)); await shot(p, 'x2b.png');
  }
  console.log(' HIST', await hist(p));
  await p.keyboard.press('Control+z'); await W(p, 3000); console.log(' undo:', await bs(p));
  console.log(errors); await browser.close();
}
