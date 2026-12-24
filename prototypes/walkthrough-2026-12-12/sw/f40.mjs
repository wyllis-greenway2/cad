import { open, shot, rclick, drag, clickTitle, type, see, under } from './h.mjs';
import { load, s2, b2, top } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/sw/bracket3.cad.json'); await shot(p, 'f40-0.png');
const hold = async (x1, y1, x2, y2) => { await p.mouse.move(x1, y1); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.move(x2, y2, { steps: 15 }); await p.waitForTimeout(300); await shot(p, `f40-box-${x1}.png`); await p.mouse.up(); await p.waitForTimeout(700); };
await hold(520, 330, 900, 620); const a = await s2(p, 'hold-drag L->R'); console.log('n', a.selection.length);
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await hold(900, 620, 520, 330); const b = await s2(p, 'hold-drag R->L'); console.log('n', b.selection.length); await b2(p, 'box');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// Tab with a body selected (SW: hide)
await p.mouse.dblclick(800, 480); await p.waitForTimeout(700); await s2(p, 'dblclick body'); await p.keyboard.press('Tab'); await p.waitForTimeout(600); await s2(p, 'Tab'); await b2(p, 'tab');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// Delete with a hole wall selected
console.log(await under(p, 712, 466));
await p.mouse.click(712, 466); await p.waitForTimeout(600); await s2(p, 'click in hole'); await p.keyboard.press('Delete'); await p.waitForTimeout(2500); await s2(p, 'Delete'); await b2(p, 'del'); await shot(p, 'f40-del.png');
await p.keyboard.press('Control+z'); await p.waitForTimeout(2500); await s2(p, 'undo');
console.log(errors); await browser.close();
