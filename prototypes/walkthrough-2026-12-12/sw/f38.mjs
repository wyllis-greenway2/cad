import { open, shot, rclick, drag, clickTitle, type } from './h.mjs';
import { load, s2, b2 } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/sw/bracket3.cad.json');
await clickTitle(p, 'History'); await p.waitForTimeout(800);
await p.mouse.move(167, 127); await p.waitForTimeout(300); await p.mouse.click(258, 127); await p.waitForTimeout(1200); await s2(p, 'pencil on Extrude 6'); await b2(p, 'pencil'); await shot(p, 'f38-edit.png');
await type(p, '8'); await p.waitForTimeout(600); await shot(p, 'f38-typed.png'); await p.keyboard.press('Enter'); await p.waitForTimeout(6000); await s2(p, 'after 8'); await b2(p, 'after 8'); await shot(p, 'f38-8.png');
await p.keyboard.press('Control+z'); await p.waitForTimeout(4000); await s2(p, 'undo'); await b2(p, 'undo');
// flange height: Extrude 34 -> 44
await p.mouse.move(167, 223); await p.waitForTimeout(300); await p.mouse.click(258, 223); await p.waitForTimeout(1200); await type(p, '44'); await p.keyboard.press('Enter'); await p.waitForTimeout(6000); await s2(p, 'flange 44'); await b2(p, '44'); await shot(p, 'f38-44.png');
console.log(errors); await browser.close();
