import { open, see, model, shot, flange, hole, brief, titles, drag, under, ring, S, clickExact } from './h.mjs';
const { browser, p, errors } = await open('');
await flange(p); await hole(p, false);
await ring(p, 200, 300, 'Repeat', 'Round repeat'); await p.waitForTimeout(1200);
await p.mouse.click(1264, 450); await p.waitForTimeout(800);
await p.mouse.click(700, 450); await p.waitForTimeout(800);
console.log((await titles(p)).slice(0,5));
await p.mouse.move(500, 700); await p.waitForTimeout(300);
await p.keyboard.press('Enter'); await p.waitForTimeout(1000);
let s = await see(p); console.log('enter:', s.text, JSON.stringify(s.inputs), 'h', (await model(p)).history.count);
await shot(p, 'f33-a.png');
if (s.inputs.length) { const m = /@(\d+),(\d+)/.exec(s.inputs[0]); await p.mouse.click(+m[1], +m[2]); await p.waitForTimeout(400); await p.keyboard.press('Control+A'); await p.keyboard.type('6'); await p.waitForTimeout(300);
  await shot(p, 'f33-b.png'); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  s = await see(p); console.log('field 6 enter:', s.text, JSON.stringify(s.inputs), 'h', (await model(p)).history.count); await shot(p, 'f33-c.png');
  await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  s = await see(p); console.log('enter2:', s.text, JSON.stringify(s.inputs), 'h', (await model(p)).history.count); await shot(p, 'f33-d.png'); }
const sn = JSON.parse(await model(p, true)); console.log(JSON.stringify(sn.scene.partsByKind)); console.log(JSON.stringify(sn.project.commands.slice(-1)).slice(0,600));
console.log('errors', errors);
await browser.close();
