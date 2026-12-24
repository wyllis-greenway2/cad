import { open, see, model, under, shot, rclick, drag } from '../lib.mjs';
const { browser, p, errors } = await open('?demo=box');
const cam = async (l) => { const m = await model(p); console.log(l, JSON.stringify(m.camera), 'sel', JSON.stringify(m.selection), 'tool', m.tool, 'op', JSON.stringify(m.op), 'msg', JSON.stringify(m.message), 'steps', m.history.count, 'vol', m.kernel?.volume); };
await shot(p, 'f1-0.png'); await cam('start');
console.log(JSON.stringify(await see(p)));
// middle drag orbit
await drag(p, 700, 450, 800, 400, { button: 'middle' }); await p.waitForTimeout(500); await cam('middle-drag');
// wheel
await p.mouse.move(700, 450); await p.mouse.wheel(0, -300); await p.waitForTimeout(500); await cam('wheel up(-300)');
await p.mouse.wheel(0, 300); await p.waitForTimeout(500); await cam('wheel down(+300)');
// ctrl+middle pan
await p.keyboard.down('Control'); await drag(p, 700, 450, 800, 400, { button: 'middle' }); await p.keyboard.up('Control'); await p.waitForTimeout(500); await cam('ctrl+middle');
await p.keyboard.down('Shift'); await drag(p, 700, 450, 700, 350, { button: 'middle' }); await p.keyboard.up('Shift'); await p.waitForTimeout(500); await cam('shift+middle');
await p.keyboard.down('Alt'); await drag(p, 700, 450, 750, 450, { button: 'middle' }); await p.keyboard.up('Alt'); await p.waitForTimeout(500); await cam('alt+middle');
// double middle click
await p.mouse.click(700, 450, { button: 'middle', clickCount: 2 }); await p.waitForTimeout(800); await cam('dbl middle'); await shot(p, 'f1-1.png');
await p.keyboard.press('f'); await p.waitForTimeout(800); await cam('F'); await shot(p, 'f1-2.png'); console.log(JSON.stringify((await see(p)).text));
await p.keyboard.press('Escape'); await p.waitForTimeout(300); await cam('Esc');
await p.keyboard.press('Space'); await p.waitForTimeout(1200); await cam('Space'); await shot(p, 'f1-3.png'); console.log(JSON.stringify((await see(p)).text));
await p.keyboard.press('Escape'); await p.waitForTimeout(500); await cam('Esc2');
for (const k of ['1','2','3','4','5','6','7','8']) { await p.keyboard.press('Control+'+k); await p.waitForTimeout(600); await cam('Ctrl+'+k); }
await shot(p, 'f1-4.png');
console.log('errors', errors);
await browser.close();
