import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, plateFixed, sx, sy, rels, pts, bar } from './build.mjs';
const { browser, p, errors } = await open('');
await plateFixed(p);
await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(1200);
await p.mouse.click(640, 560); await p.waitForTimeout(700); await st(p, 'click sketch'); await bar(p, 'sel'); await shot(p, 'f9-sel.png'); await txt(p,'sel');
await type(p, '6'); await p.waitForTimeout(500); await shot(p, 'f9-typed.png'); await bar(p, 'typed');
await p.keyboard.press('Enter'); await p.waitForTimeout(2500); await st(p, 'extruded'); await bar(p, 'ext'); await shot(p, 'f9-ext.png');
// SW habits on the body: F to fit, double middle
await p.keyboard.press('Enter'); await p.waitForTimeout(800); await st(p, 'Enter again (repeat last?)');
console.log(errors); await browser.close();
