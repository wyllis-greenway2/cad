import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type } from './h.mjs';
import { plate, P } from './build.mjs';
const { browser, p, errors } = await open('');
await plate(p);
let [x, y] = await P(p, [50, 30, 8]);
await p.mouse.click(x, y); await W(p);
await rclick(p, x, y); await W(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Circle'); await W(p, 1500);
await p.mouse.move(700, 450); await p.mouse.wheel(0, 500); await W(p, 900);
for (const cx of [20, 80]) {
  [x, y] = await P(p, [cx, 30, 8]); await p.mouse.move(x, y, { steps: 4 }); await W(p, 300); await p.mouse.click(x, y); await W(p);
  await p.mouse.move(x + 30, y + 10, { steps: 4 }); await W(p, 300); await type(p, '8'); await W(p, 300);
  await p.keyboard.press('Enter'); await W(p, 800);
}
await shot(p, 'b2d.png');
await clickText(p, 'Exit sketch'); await W(p, 1500);
await shot(p, 'b2e.png'); console.log(await barText(p)); console.log(await B(p));
await type(p, '-8'); await W(p, 400); await shot(p, 'b2f.png'); console.log(await barText(p));
await p.keyboard.press('Enter'); await W(p, 2500);
await shot(p, 'b2g.png'); console.log(await barText(p)); console.log(await B(p));
console.log(await p.evaluate(() => { const sc = window.__cad.state.session.outcome.scene; const parts = [...(sc.parts.values ? sc.parts.values() : sc.parts)]; return parts.filter(q => q.kind === 'circle' || q.kind === 'disk' || q.kind==='face').map(q => JSON.stringify(q).slice(0, 200)).join('\n'); }));
console.log(errors);
await browser.close();
