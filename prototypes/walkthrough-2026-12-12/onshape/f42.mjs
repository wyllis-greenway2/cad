import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, DL + 'flange.cad.json');
await p.keyboard.press('z'); await p.waitForTimeout(1200);
if ((await model(p)).camera.el < 0) { await p.keyboard.press('z'); await p.waitForTimeout(1200); }
await ring(p, 150, 300, 'Sketch', 'Offset plane'); await p.waitForTimeout(1000);
await p.keyboard.type('-13'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
await p.keyboard.press('c'); await p.waitForTimeout(500);
for (const d of ['90', '40']) { await p.mouse.click(700, 450); await p.waitForTimeout(500); await p.mouse.move(850, 450, {steps:5}); await p.waitForTimeout(400); await p.keyboard.type(d); await p.keyboard.press('Enter'); await p.waitForTimeout(800); }
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
let sn = JSON.parse(await model(p, true)); console.log(JSON.stringify(sn.project.commands.slice(-4).map(c => (c.commands||[c]).map(k => k.part ? k.part.kind + JSON.stringify(k.part.at||'') : k.type))));
await p.mouse.click(150, 800); await p.waitForTimeout(400);
await p.keyboard.press('z'); await p.waitForTimeout(1500);
console.log(JSON.stringify((await model(p)).camera));
const rx = 700 + 30*S*Math.cos(0.5), ry = 450 - 30*S*Math.sin(0.5);
console.log('under', await under(p, rx, ry));
await p.mouse.click(rx, ry); await p.waitForTimeout(700);
await shot(p, 'f42-a.png');
await p.keyboard.type('3'); await p.keyboard.press('Enter'); await p.waitForTimeout(4000);
console.log(await brief(p), (await see(p)).text);
sn = JSON.parse(await model(p, true)); console.log(JSON.stringify(sn.project.commands.slice(-1)).slice(0,300), JSON.stringify(sn.scene.partsByKind));
await shot(p, 'f42-b.png');
console.log(await save(p, 'two.cad.json'));
console.log('errors', errors);
await browser.close();
