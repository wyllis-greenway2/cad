import { open, see, model, shot, rclick, M, titles, under, clickTitle } from './my.mjs';
const { browser, p, errors } = await open('');
await rclick(p, 1000, 600); await p.waitForTimeout(600);
for (const b of ['Sketch','Constraints','Shape','Models','Move','Repeat','Select','View','Delete']) {
  await clickTitle(p, b); await p.waitForTimeout(500);
  const t = (await titles(p)).filter(x=>!/^(Put this|Settings and|History:|Look along|The selected plane|Undo|Redo)/.test(x));
  console.log('##', b, JSON.stringify(t), '|', (await model(p)).message);
  if (b==='Shape') await shot(p,'f05shape.png');
  if (b==='Constraints') await shot(p,'f05cons.png');
  const hasBack = t.some(x=>x.startsWith('Back'));
  if (hasBack) { await clickTitle(p,'Back'); } else { await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await rclick(p,1000,600); await p.waitForTimeout(500); }
}
console.log(errors);
await browser.close();
