import { open, see, model, shot, rclick, titles, W, bodies, clickTitle, type } from './h.mjs';
const { browser, p, errors } = await open('?demo=box');
const ringT = async () => (await p.evaluate(() => [...document.querySelectorAll('[title]')].filter(e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && r.y < 780 && r.y > 60; }).map(e => e.title).join(' ; ')));
for (const g of ['Shape', 'Models', 'Move', 'Repeat', 'Select', 'View', 'Constraints', 'Delete']) {
  await rclick(p, 300, 300); await W(p, 700);
  try { await clickTitle(p, g); } catch (e) { console.log(g, 'ERR', e.message); continue; }
  await W(p, 500);
  console.log('##', g, '::', await ringT());
  if (g === 'Shape') { await shot(p, 'f3shape.png'); for (const s of ['Boolean', 'Fabricate']) { try { await clickTitle(p, s); await W(p); console.log('  ###', s, '::', await ringT()); await clickTitle(p, 'Back'); } catch (e) { console.log(s, e.message); } } }
  if (g === 'Models') { for (const s of ['Fastener', 'Gear']) { try { await clickTitle(p, s); await W(p); console.log('  ###', s, '::', await ringT(), JSON.stringify((await see(p)).text)); await shot(p, 'f3' + s + '.png'); await p.keyboard.press('Escape'); } catch (e) { console.log(s, e.message); } } }
  await p.keyboard.press('Escape'); await W(p, 300); await p.keyboard.press('Escape'); await W(p, 300);
  await p.mouse.click(300, 700); await W(p, 300);
}
console.log(JSON.stringify(await model(p)));
console.log(errors);
await browser.close();
