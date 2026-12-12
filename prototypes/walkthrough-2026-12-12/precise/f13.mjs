import { open, see, model, shot, rclick, clickTitle, clickExact, W, ringx, msg, holeSketch, titles, under, sx, sy, rels, titlePos, drag, sel, centre } from './b.mjs';
const { browser, p, errors } = await open('');
await holeSketch(p);
const cpos = async () => { const m = JSON.parse(await model(p, true)); return JSON.stringify(m.world).slice(0, 200); };
const attempt = async (name, pts, c) => {
  await p.mouse.click(400, 700); await W(p, 400);
  await sel(p, pts); const s0 = (await model(p)).selection;
  await rclick(p, 400, 650); await W(p, 700); await clickExact(p, 'Constraints'); await W(p, 500); await clickExact(p, c); await W(p, 1000);
  const m = await model(p); console.log(name, '| sel', JSON.stringify(s0), '| msg', m.message, '| text', (await see(p)).text.slice(0, 300), '| last', (await rels(p)).slice(-1)[0]);
  await shot(p, 'f13_' + name + '.png'); if (m.message) { await p.keyboard.press('Escape'); await W(p, 300); }
};
await attempt('mid', [[22, 18], [30, 10]], 'Midpoint');
console.log('centre under (25,10)?', await under(p, sx(25), sy(10)));
await p.keyboard.press('Control+z'); await W(p, 800);
await attempt('vert', [[22, 18], [25, 10]], 'Vertical');
await attempt('equal', [[10, 27], [40, 27]], 'Equal');
console.log(errors);
await browser.close();
