import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, plateSketch, sx, sy, rels, pts } from './build.mjs';
const { browser, p, errors } = await open('');
await plateSketch(p);
console.log((await model(p)).snapshotKeys.join(','));
const bar = async l => { const s = await p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ')); console.log(l, 'BAR:', s); };
await p.keyboard.press('Escape'); await p.waitForTimeout(400); await bar('esc1');
await p.keyboard.press('Escape'); await p.waitForTimeout(400); await bar('esc2');
await p.keyboard.press('Escape'); await p.waitForTimeout(400); await bar('esc3'); await st(p, 'after 3 esc');
// click corner at origin
await p.mouse.click(sx(0), sy(0)); await p.waitForTimeout(500); await st(p, 'click corner@origin'); await txt(p, 'corner'); await shot(p, 'f6-corner.png');
console.log('under origin', await under(p, sx(0), sy(0)));
await ring(p, 1100, 600, 'Constraints', 'Fix'); await p.waitForTimeout(600); await st(p, 'Fix'); await bar('fix'); await shot(p, 'f6-fix.png');
console.log(await rels(p));
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await drag(p, sx(80), sy(25), sx(100), sy(40)); await p.waitForTimeout(700); console.log('after drag', await pts(p)); await bar('drag'); await shot(p, 'f6-drag.png');
console.log(errors); await browser.close();
