import { open, see, model, shot, rclick, clickTitle, clickExact, W, ringx, msg, dimLeft, titles, under, sx, sy, rels, titlePos } from './b.mjs';
const { browser, p, errors } = await open('');
await dimLeft(p);
const tryv = async (v) => {
  const pos = await titlePos(p, 'Type a new number'); if (!pos) { console.log(v, 'NO BUBBLE', (await see(p)).text); return; }
  await p.mouse.click(pos[0], pos[1]); await W(p, 400);
  const before = (await see(p)).inputs;
  await p.keyboard.press('Control+a'); await p.keyboard.type(v); await W(p, 300);
  const typed = (await see(p)).inputs;
  if (v === '10') await shot(p, 'f08a.png');
  await p.keyboard.press('Enter'); await W(p, 900);
  const s = await see(p); const m = await model(p);
  console.log(JSON.stringify(v), 'field before', before, 'typed', typed, '=> rel', (await rels(p)).slice(-1)[0], '| msg', m.message, '| inputs after', s.inputs, '| focus', s.focus);
  if (s.inputs.length) { await shot(p, 'f08_' + v.replace(/\W/g,'_') + '.png'); await p.keyboard.press('Escape'); await W(p, 400); }
};
for (const v of ['10', '12/2', '1in', '0', '-5', '0.001', '5,5', '', 'abc', '10 mm', '2*5', '(4+6)', '1e3']) await tryv(v);
await shot(p, 'f08z.png');
console.log(await msg(p));
console.log(errors);
await browser.close();
