import { open, see, model, shot, rclick, M, titles, under, clickTitle } from './my.mjs';
const { browser, p, errors } = await open('');
await rclick(p, 1000, 600); await p.waitForTimeout(600);
await clickTitle(p,'Sketch'); await clickTitle(p,'Rectangle'); await p.waitForTimeout(800);
console.log(JSON.stringify((await model(p)).camera), JSON.stringify((await model(p)).tool));
console.log('under', await under(p,700,450));
await p.mouse.move(690,440); await p.mouse.move(700,450,{steps:3}); await p.waitForTimeout(300);
await p.mouse.click(700,450); await p.waitForTimeout(600);
let m = await model(p); console.log(JSON.stringify(m.tool), m.message);
await shot(p,'f06a.png');
await p.mouse.move(800,380,{steps:4}); await p.waitForTimeout(300);
await p.keyboard.type('70'); await p.keyboard.press('Tab'); await p.keyboard.type('45'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
await M(p,'rect'); await shot(p,'f06b.png');
// D for dimension (F360)
await p.keyboard.press('d'); await p.waitForTimeout(800); console.log('D:', JSON.stringify((await model(p)).camera), (await model(p)).message);
await shot(p,'f06c.png');
console.log(errors);
await browser.close();
