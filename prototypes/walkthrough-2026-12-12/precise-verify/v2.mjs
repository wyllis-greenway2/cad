import { open, see, model, under, shot, type, st, tclick, W } from './h.mjs';
const kind = process.argv[2], vals = process.argv.slice(3);
for (const v of vals) {
  const { browser, p, errors } = await open('?demo=box');
  const at = kind === 'push' ? [624, 200] : [588, 200];
  console.log('under', (await under(p, at[0], at[1])).slice(0, 160));
  await p.mouse.click(at[0], at[1]); await W(p, 700);
  if (kind === 'chamfer') { const s = await see(p); console.log(s.titled.filter(t => /hamfer|bevel|illet|ound/i.test(t))); await tclick(p, 'Chamfer', false).catch(async () => { await p.getByText('Chamfer').first().click(); }); await W(p, 400); }
  await type(p, v); await W(p, 500); const s0 = await see(p); console.log(v, 'field', JSON.stringify(s0.inputs), s0.titled.filter(t => /Size|mm\)/.test(t)));
  await shot(p, `v2_${kind}_${v.replace(/\W/g, '_')}.png`);
  await p.keyboard.press('Enter'); await W(p, 2500); await st(p, kind + ' ' + v);
  await shot(p, `v2_${kind}_${v.replace(/\W/g, '_')}_after.png`);
  await browser.close();
}
