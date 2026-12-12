import { open, see, model, shot, rclick } from '../lib.mjs';
const { browser, p, errors } = await open('');
await shot(p, 'f01a.png');
console.log(JSON.stringify(await see(p)));
// F360 habit: S shortcut box
await p.mouse.move(700,450);
await p.keyboard.press('s'); await p.waitForTimeout(1200);
await shot(p, 'f01b.png');
console.log('after S', JSON.stringify((await model(p)).camera), (await model(p)).message);
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
// R with nothing: rectangle?
await p.keyboard.press('r'); await p.waitForTimeout(1000);
await shot(p, 'f01c.png');
let m = await model(p); console.log('after R', m.tool, m.op, m.message, JSON.stringify(m.camera));
console.log(JSON.stringify(await see(p)));
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
await rclick(p, 700, 450); await p.waitForTimeout(800);
await shot(p, 'f01d.png');
console.log(JSON.stringify((await see(p)).titled));
console.log(errors);
await browser.close();
