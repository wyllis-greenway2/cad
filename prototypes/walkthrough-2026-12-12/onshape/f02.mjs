import { open, see, model, shot, rclick, clickTitle } from '../lib.mjs';
const { browser, p, errors } = await open('');
const base = new Set((await see(p)).titled);
const ring = async () => (await see(p)).titled.filter(t => !base.has(t));
await rclick(p, 1000, 300); await p.waitForTimeout(800);
await shot(p, 'f02-ring.png');
const top = await ring(); console.log('TOP', top);
for (const t of top) {
  const name = t.split(' @')[0];
  if (/^Delete/.test(name)) continue;
  try { await clickTitle(p, name.slice(0, 20)); await p.waitForTimeout(600);
    console.log('SUB of', name, '=>', await ring());
    await shot(p, 'f02-' + name.slice(0,6).replace(/\W/g,'') + '.png');
  } catch (e) { console.log('ERR', name, e.message); }
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await rclick(p, 1000, 300); await p.waitForTimeout(700);
}
console.log('errors', errors);
await browser.close();
