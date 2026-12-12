import { open, see, model, shot, brief, load, DL, titles, under, S, ring } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, DL + 'flange.cad.json');
await p.keyboard.press('z'); await p.waitForTimeout(1200);
if ((await model(p)).camera.el < 0) { await p.keyboard.press('z'); await p.waitForTimeout(1200); }
console.log(JSON.stringify((await model(p)).selection));
await ring(p, 150, 300, 'Sketch', 'Offset plane'); await p.waitForTimeout(1000);
let s = await see(p); console.log(s.text, JSON.stringify(s.inputs), (await model(p)).message, JSON.stringify((await model(p)).op).slice(0,300));
await shot(p, 'f41-a.png');
await p.keyboard.type('-13'); await p.waitForTimeout(400);
s = await see(p); console.log(s.text, JSON.stringify(s.inputs));
await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
s = await see(p); console.log(s.text, JSON.stringify(s.inputs), JSON.stringify((await model(p)).selection), (await model(p)).message, JSON.stringify((await model(p)).camera));
await shot(p, 'f41-b.png');
const sn = JSON.parse(await model(p, true)); console.log(JSON.stringify(sn.project.commands.slice(-1)).slice(0,500));
console.log('errors', errors);
await browser.close();
