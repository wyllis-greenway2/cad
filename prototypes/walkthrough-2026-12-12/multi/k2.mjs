import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const bs = async (p) => { const j = JSON.parse(await B(p)); return j.n + ' ' + j.bodies.map(b => b.replace(/b\/x_s_0?/, '#').replace('/o{}', '')).join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor + ' sel=' + j.sel; };
const hist = async (p) => { await p.mouse.click(32, 32); await W(p, 800); const t = await barText(p); await p.mouse.click(32, 32); await W(p, 500); return t.split('Bodies |')[1]; };
const field = async (p, starts) => { const s = await see(p); const t = s.titled.find(t => t.startsWith(starts)); if (!t) return null; const m = t.match(/@(\d+),(\d+)/); return [+m[1], +m[2]]; };
{ // Round repeat, Independent
  const { browser, p, errors } = await open('');
  await load(p, 'pp.cad.json');
  let [x, y] = await P(p, [-30, -30, 25]); await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 700);
  await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'Repeat'); await W(p, 400); await clickTitle(p, 'Round repeat'); await W(p, 1800);
  console.log('ROUND', await barText(p)); const s = await see(p); console.log(s.titled.filter(t => !/Look along|Undo|Redo|Settings|History|Put this/.test(t)).join(' ; ')); console.log(s.inputs); await shot(p, 'k2a.png');
  await clickText(p, 'Independent'); await W(p, 800); console.log('indep chosen', await barText(p));
  await p.keyboard.press('Enter'); await W(p, 3500); console.log('applied:', await bs(p), '|', await barText(p)); await shot(p, 'k2b.png'); console.log('HIST', await hist(p));
  // delete original
  await p.keyboard.press('Escape'); await p.mouse.click(1250, 200); await W(p, 400);
  await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 700); console.log('sel', JSON.parse(await B(p)).sel); await p.keyboard.press('Delete'); await W(p, 2500); console.log('delete orig:', await bs(p), '|', await barText(p));
  await p.keyboard.press('Control+z'); await W(p, 2500); await p.keyboard.press('Control+z'); await W(p, 2500); console.log('2 undos:', await bs(p), '|', await barText(p));
  console.log(errors); await browser.close();
}
