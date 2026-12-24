import { open, st, txt, shot, rclick, drag } from './h.mjs';
const { browser, p, errors } = await open('?demo=box');
await drag(p, 300, 700, 400, 650, { button: 'middle' }); await p.waitForTimeout(500); await st(p, 'middle-drag on empty');
await drag(p, 700, 400, 800, 350, { button: 'middle' }); await p.waitForTimeout(500); await st(p, 'middle-drag on body');
await drag(p, 300, 700, 400, 650, { button: 'right' }); await p.waitForTimeout(500); await st(p, 'right-drag');
await drag(p, 300, 700, 400, 650, { button: 'left' }); await p.waitForTimeout(500); await st(p, 'left-drag empty');
await txt(p);
// Space tap
await p.mouse.move(900, 300);
await p.keyboard.down('Space'); await p.waitForTimeout(80); await p.keyboard.up('Space'); await p.waitForTimeout(1500); await st(p, 'space tap'); await shot(p, 'f2-space.png'); await txt(p);
await p.mouse.move(950, 320, {steps:5}); await p.waitForTimeout(500); await st(p, 'mouse move after space');
await p.keyboard.press('Escape'); await p.waitForTimeout(500); await st(p, 'esc');
await p.mouse.move(700, 420, {steps:5}); await p.waitForTimeout(500); await st(p, 'mouse move after esc'); await shot(p, 'f2-esc.png');
await p.keyboard.press('Tab'); await p.waitForTimeout(500); await st(p, 'Tab'); await txt(p);
await p.keyboard.press('Enter'); await p.waitForTimeout(500); await st(p, 'Enter');
await p.keyboard.press('Control+b'); await p.waitForTimeout(500); await st(p, 'Ctrl+B');
await p.keyboard.press('s'); await p.waitForTimeout(900); await st(p, 's key'); await shot(p, 'f2-s.png'); await txt(p);
console.log(errors); await browser.close();
