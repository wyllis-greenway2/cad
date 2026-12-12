import { open, see, model, shot, under, menu, st, last, K, w, openFile, THEIR, MY, drag } from './k.mjs';
const { browser, p, errors } = await open('?demo=box');
const cam = async () => { const c = (await model(p)).camera; return `az ${c.az} el ${c.el} d ${c.dist} t ${c.target.map(v => +v.toFixed(1))}`; };
console.log('cam0', await cam());
for (const [name, mods, button] of [['middle', [], 'middle'], ['ctrl+right', ['Control'], 'right'], ['alt+left', ['Alt'], 'left'], ['shift+right', ['Shift'], 'right'], ['left-empty', [], 'left']]) {
  for (const m of mods) await p.keyboard.down(m);
  if (name === 'left-empty') await drag(p, 300, 700, 400, 750, { button }); else await drag(p, 600, 600, 700, 650, { button });
  for (const m of mods) await p.keyboard.up(m);
  await w(p, 700); console.log(name, '=>', await cam()); await p.keyboard.press('Escape'); await w(p, 300);
}
for (const key of ['Shift+S', 'Shift+E', 'n', 'p', 'g', 'Shift+7', 'd', 'Shift+F', 'f']) {
  const b = await st(p); await p.keyboard.press(key); await w(p, 900); const a = await st(p); const s = await see(p);
  console.log('key', key, a === b ? 'NO CHANGE' : a, '|', s.text.slice(0, 160)); await p.keyboard.press('Escape'); await w(p, 300); await p.keyboard.press('Escape'); await w(p, 300);
}
// menu for fit / shortcuts
await p.mouse.click(1368, 32); await w(p, 800); console.log('MENU', (await see(p)).text.slice(0, 700)); await p.keyboard.press('Escape'); await w(p, 300);
await p.mouse.click(300, 700, { button: 'right' }); await w(p, 800); await p.mouse.click((await p.evaluate(() => { const e = [...document.querySelectorAll('[title]')].find(e => e.title === 'View'); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }))[0], (await p.evaluate(() => { const e = [...document.querySelectorAll('[title]')].find(e => e.title === 'View'); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }))[1]); await w(p, 800);
console.log('VIEW RING', JSON.stringify((await see(p)).titled.map(t => t.replace(/ @.*/, ''))));
console.log(errors); await browser.close();
