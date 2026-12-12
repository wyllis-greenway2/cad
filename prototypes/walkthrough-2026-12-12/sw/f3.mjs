import { open, st, txt, shot, rclick, drag, clickTitle, type } from './h.mjs';
const { browser, p, errors } = await open('');
await shot(p, 'f3-0.png'); await txt(p, 'empty');
await rclick(p, 1000, 300); await p.waitForTimeout(700); await shot(p, 'f3-ring.png'); await txt(p, 'ring');
await clickTitle(p, 'Sketch'); await p.waitForTimeout(500); await shot(p, 'f3-sketchring.png'); await txt(p, 'sketch ring');
await clickTitle(p, 'Rectangle'); await p.waitForTimeout(800); await st(p, 'rect tool'); await shot(p, 'f3-recttool.png'); await txt(p, 'rect tool');
// click first corner at origin-ish, then type 80 Tab 50 Enter
await p.mouse.click(600, 500); await p.waitForTimeout(500);
await p.mouse.move(800, 380, { steps: 8 }); await p.waitForTimeout(500); await shot(p, 'f3-rect-drawing.png'); await txt(p, 'drawing');
await type(p, '80'); await p.keyboard.press('Tab'); await type(p, '50'); await p.waitForTimeout(300); await shot(p, 'f3-rect-typed.png'); await txt(p, 'typed');
await p.keyboard.press('Enter'); await p.waitForTimeout(1000); await st(p, 'after enter'); await shot(p, 'f3-rect-done.png'); await txt(p, 'done');
console.log(await p.evaluate(() => JSON.stringify(window.__cad.snapshot().project.commands).slice(0, 3000)));
console.log(errors); await browser.close();
