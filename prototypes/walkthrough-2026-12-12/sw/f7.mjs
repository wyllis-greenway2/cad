import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, plateSketch, sx, sy, rels, pts } from './build.mjs';
const { browser, p, errors } = await open('');
const bar = async l => { const s = await p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ')); console.log(l, 'BAR:', s); };
await plateSketch(p);
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await p.mouse.click(sx(0), sy(0)); await p.waitForTimeout(500); await st(p, 'click corner@origin in sketch'); await bar('c'); await shot(p, 'f7-corner.png');
await ring(p, 1100, 600, 'Constraints', 'Fix'); await p.waitForTimeout(600); await st(p, 'Fix'); await bar('fix'); await shot(p, 'f7-fix.png');
console.log(await rels(p));
await p.mouse.click(300, 700); await p.waitForTimeout(400); await bar('click blank');
await drag(p, sx(80), sy(25), sx(100), sy(40)); await p.waitForTimeout(700); console.log('after drag', await pts(p)); await bar('drag'); await shot(p, 'f7-drag.png');
// exit sketch and extrude 6
await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(1200); await st(p, 'exit'); await bar('exit'); await shot(p, 'f7-exit.png');
await type(p, '6'); await p.waitForTimeout(400); await shot(p, 'f7-typed6.png'); await bar('typed 6');
await p.keyboard.press('Enter'); await p.waitForTimeout(2500); await st(p, 'extruded'); await bar('ext'); await shot(p, 'f7-ext.png');
console.log(errors); await browser.close();
