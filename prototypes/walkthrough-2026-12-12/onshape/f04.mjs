import { open, see, model, shot, rclick, clickTitle, under } from '../lib.mjs';
const { browser, p, errors } = await open('');
await p.mouse.click(640, 400); await p.waitForTimeout(1500);
await p.keyboard.press('l'); await p.waitForTimeout(600);
const S = 11.885, ox = 700, oy = 450;
const px = (r, z) => [ox + r * S, oy - z * S];
const pts = [[10,0],[45,0],[45,10],[20,10],[20,25],[10,25]];
const lens = [35,10,25,15,10,25];
for (let i = 0; i < 6; i++) {
  const a = px(...pts[i]), b = px(...pts[(i+1)%6]);
  await p.mouse.move(a[0], a[1], {steps:4}); await p.waitForTimeout(250);
  await p.mouse.click(a[0], a[1]); await p.waitForTimeout(350);
  await p.mouse.move(b[0], b[1], {steps:6}); await p.waitForTimeout(350);
  if (i < 5) { await p.keyboard.type(String(lens[i])); await p.waitForTimeout(200);
    if (i==0) { await shot(p, 'f04-typing.png'); console.log(JSON.stringify((await see(p)).inputs)); }
    await p.keyboard.press('Enter'); }
  else await p.mouse.click(b[0], b[1]);
  await p.waitForTimeout(500);
}
await shot(p, 'f04-a.png');
const s = JSON.parse(await model(p, true));
console.log(JSON.stringify(s.scene), s.project.commands.length);
const parts = s.project.commands.flatMap(c => c.commands || [c]).filter(c=>c.part).map(c => c.part.kind + ' ' + c.part.ref + ' ' + JSON.stringify(c.part.at || [c.part.a, c.part.b]));
console.log(parts.join('\n'));
console.log(JSON.stringify(s.project.commands.flatMap(c => c.commands || [c]).filter(c=>!c.part)).slice(0,1500));
console.log('errors', errors);
await browser.close();
