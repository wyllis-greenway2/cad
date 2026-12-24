import { open, see, model, shot, rclick } from '../lib.mjs';
const { browser, p, errors } = await open('');
console.log('title', await p.title(), 'url', p.url());
await shot(p, 'f01-a.png');
console.log(JSON.stringify(await see(p)));
// Onshape muscle memory: Shift+S for sketch
await p.keyboard.press('Shift+S'); await p.waitForTimeout(800);
let m = await model(p); console.log('after Shift+S', JSON.stringify({tool:m.tool,op:m.op,msg:m.message,cam:m.camera}));
await shot(p, 'f01-b.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
await rclick(p, 700, 450); await p.waitForTimeout(800);
await shot(p, 'f01-c.png');
console.log(JSON.stringify((await see(p)).titled));
console.log('errors', errors);
await browser.close();
