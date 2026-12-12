import { open, st, txt, shot, rclick, drag, clickTitle, type, under } from './h.mjs';
import { ring } from './build.mjs';
const { browser, p, errors } = await open('');
await ring(p, 1100, 200, 'Sketch'); await st(p, 'in sketch');
await p.mouse.move(900, 300); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(150); }
await st(p, 'zoomed'); await shot(p, 'f4-zoom.png');
await ring(p, 1100, 200, 'Sketch'); await txt(p, 'ring in sketch');await shot(p, 'f4-ring2.png');
await clickTitle(p, 'Rectangle');
await p.mouse.move(702, 452, { steps: 5 }); await p.waitForTimeout(400); await shot(p, 'f4-hover-origin.png');
await p.mouse.click(702, 452); await p.waitForTimeout(400);
await p.mouse.move(900, 350, { steps: 8 }); await p.waitForTimeout(300);
await type(p, '80'); await p.keyboard.press('Tab'); await type(p, '50'); await p.keyboard.press('Enter'); await p.waitForTimeout(1000);
await st(p, 'rect'); await shot(p, 'f4-rect.png'); await txt(p, 'after rect');
const cmds = await p.evaluate(() => JSON.stringify(window.__cad.snapshot().project.commands)); console.log(cmds.match(/"at":\[[^\]]*\]/g), cmds.match(/"kind":"[a-z]+","parts"[^}]*/g));
console.log('snapshot keys sample', await p.evaluate(() => { const s = window.__cad.snapshot(); return JSON.stringify({ sk: s.sketch, dof: s.dof, solve: s.solve }).slice(0, 600); }));
console.log(errors); await browser.close();
