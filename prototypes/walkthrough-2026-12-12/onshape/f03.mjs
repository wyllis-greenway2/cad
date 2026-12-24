import { open, see, model, shot, rclick, clickTitle, under } from '../lib.mjs';
const { browser, p, errors } = await open('');
console.log('under left pane', await under(p, 640, 400));
await p.mouse.click(640, 400); await p.waitForTimeout(1500);
let m = await model(p); console.log(JSON.stringify({sel:m.selection,tool:m.tool,cam:m.camera,msg:m.message}));
await shot(p, 'f03-a.png');
console.log((await see(p)).text);
// Onshape: L for line
await p.keyboard.press('l'); await p.waitForTimeout(800);
m = await model(p); console.log('after L', JSON.stringify({sel:m.selection,tool:m.tool,cam:m.camera,msg:m.message}));
await shot(p, 'f03-b.png');
console.log((await see(p)).text, (await see(p)).titled);
// draw: click start then move and click
await p.mouse.click(760, 450); await p.waitForTimeout(400);
await p.mouse.move(900, 450, {steps:8}); await p.waitForTimeout(400);
await shot(p, 'f03-c.png');
console.log(JSON.stringify(await see(p)));
await p.mouse.click(900, 450); await p.waitForTimeout(600);
await p.mouse.move(900, 380, {steps:8}); await p.waitForTimeout(400);
await shot(p, 'f03-d.png');
m = await model(p); console.log('after 2 clicks', JSON.stringify({sel:m.selection,tool:m.tool,op:m.op,msg:m.message, hist:m.history}));
console.log(await model(p, true));
console.log('errors', errors);
await browser.close();
