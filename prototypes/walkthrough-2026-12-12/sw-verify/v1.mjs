import { open, shot, drag, cam, bar, st, w, model, see } from './h.mjs';
const { browser, p, errors } = await open('?demo=box');
await cam(p, 'start');
await drag(p, 300, 700, 400, 650, { button: 'middle' }); await w(p, 400); await cam(p, 'middle drag');
await p.keyboard.down('Shift'); await drag(p, 700, 450, 700, 350, { button: 'middle' }); await p.keyboard.up('Shift'); await w(p, 400); await cam(p, 'shift+middle');
await p.mouse.move(700, 450); await p.mouse.wheel(0, -300); await w(p, 500); await cam(p, 'wheel -300');
await p.mouse.dblclick(700, 450, { button: 'middle' }); await w(p, 600); await cam(p, 'dbl middle');
await p.keyboard.press('f'); await w(p, 500); await bar(p, 'F'); await shot(p, 'v1-f.png'); await p.keyboard.press('Escape'); await w(p, 300);
for (const k of ['Control+1', 'Control+7', 'Control+8']) { await p.keyboard.press(k); await w(p, 400); await cam(p, k); }
await p.keyboard.press('Tab'); await w(p, 300); await st(p, 'Tab');
// space
await p.mouse.move(900, 300); await p.keyboard.down('Space'); await w(p, 80); await p.keyboard.up('Space'); await w(p, 1500); await cam(p, 'space'); await shot(p, 'v1-space.png'); await bar(p, 'space');
console.log((await see(p)).titled.join(' ; '));
const pos = await p.evaluate(() => { const e = [...document.querySelectorAll('*')].find(e => e.children.length === 0 && /Reset camera/.test(e.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
console.log('reset chip', pos);
if (pos) { await p.mouse.move(pos[0], pos[1], { steps: 8 }); await w(p, 300); await cam(p, 'moved to chip'); await p.mouse.click(pos[0], pos[1]); await w(p, 1200); await cam(p, 'click1'); await shot(p, 'v1-click1.png');
  await p.keyboard.press('Escape'); await w(p, 500); await bar(p, 'esc');
  const pos2 = await p.evaluate(() => { const e = [...document.querySelectorAll('*')].find(e => e.children.length === 0 && /Reset camera/.test(e.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  console.log('chip2', pos2); if (pos2) { await p.mouse.click(pos2[0], pos2[1]); await w(p, 1500); await cam(p, 'click2'); } }
console.log(errors); await browser.close();
