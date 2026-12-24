import { open, st, txt, shot, rclick, drag, clickTitle, type, under } from './h.mjs';
import { ring, plateSketch, sx, sy, rels, pts } from './build.mjs';
const { browser, p, errors } = await open('');
await plateSketch(p);
await p.keyboard.press('Escape'); await p.waitForTimeout(500); await st(p, 'esc after rect'); await shot(p, 'f5-esc.png'); await txt(p, 'esc');
// click the bottom line
await p.mouse.click(sx(40), sy(0)); await p.waitForTimeout(600); await st(p, 'click bottom line'); await shot(p, 'f5-line.png'); await txt(p, 'line sel');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// drag whole rect by its right line: is it free?
await drag(p, sx(80), sy(25), sx(100), sy(40)); await p.waitForTimeout(700); console.log('after drag right line', await pts(p)); await shot(p, 'f5-drag.png'); await st(p,'dragged');
await p.keyboard.press('Control+z'); await p.waitForTimeout(500); console.log('undo', await pts(p));
// Constraints ring
await p.keyboard.press('Escape');
await ring(p, 1100, 200, 'Constraints'); await shot(p, 'f5-cring.png'); await txt(p, 'constraints ring');
console.log(errors); await browser.close();
