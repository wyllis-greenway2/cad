import { open, see, model, shot, ring, type, st, rels, rclick, W } from './h.mjs';
const { browser, p } = await open('');
await ring(p, 1000, 200, 'Sketch', 'Rectangle'); await p.mouse.click(300, 450); await W(p, 300); await p.mouse.move(360, 400, { steps: 5 }); await W(p, 300); await type(p, '20 Tab 10 Enter'); await W(p, 1000);
await p.mouse.click(600, 450); await W(p, 300); await p.mouse.move(660, 400, { steps: 5 }); await W(p, 300); await type(p, '0.001 Tab 5 Enter'); await W(p, 1000); await st(p, 'rect 0.001'); console.log((await see(p)).text.slice(0, 200));
await p.keyboard.press('Escape'); await W(p, 300); await p.keyboard.press('Escape'); await W(p, 300); await rclick(p, 900, 700); await W(p, 500); await p.keyboard.press('Escape'); await p.mouse.click(900, 750); await W(p, 500);
const m = await model(p); console.log(m.tool, m.selection);
// find the bottom line of rect 1: it starts at 300,450, 20 wide
const sc = 1400 / 117; let pt = [300 + 5 * sc, 450];
await p.mouse.click(...pt); await W(p, 700); await st(p, 'line sel');
const pos = await p.evaluate(() => { const n = [...document.querySelectorAll('[title="Type a new number"]')].find(e => e.getBoundingClientRect().width > 0); if (!n) return null; const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
console.log('bubble', pos);
for (const v of ['0.001', '-5']) { await p.mouse.click(...pos); await W(p, 400); await p.keyboard.press('Control+a'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await W(p, 1000);
  const info = await p.evaluate(() => [...document.querySelectorAll('input')].filter(e => e.getBoundingClientRect().width > 0).map(e => ({ v: e.value, title: e.title, border: getComputedStyle(e).borderColor, color: getComputedStyle(e).color, bg: getComputedStyle(e).backgroundColor })));
  console.log(v, JSON.stringify(info), '| msg', (await model(p)).message, '| text', (await see(p)).text.slice(0, 200)); await shot(p, 'v13_' + v.replace(/\W/g, '_') + '.png'); await p.keyboard.press('Escape'); await W(p, 500); }
await browser.close();
