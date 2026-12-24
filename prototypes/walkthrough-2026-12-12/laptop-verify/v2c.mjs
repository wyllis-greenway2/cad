import { open, see } from '../lib.mjs';
for (const [gap, hold, y] of [[0,0,127],[40,20,127],[90,40,127],[180,60,127],[90,40,79],[0,0,79]]) {
  const { browser, p } = await open('?demo=box');
  await p.mouse.click(32,32); await p.waitForTimeout(700);
  await p.mouse.move(119,y);
  await p.mouse.down({clickCount:1}); await p.waitForTimeout(hold); await p.mouse.up({clickCount:1}); await p.waitForTimeout(gap);
  await p.mouse.down({clickCount:2}); await p.waitForTimeout(hold); await p.mouse.up({clickCount:2}); await p.waitForTimeout(600);
  console.log('gap',gap,'hold',hold,'y',y, JSON.stringify((await see(p)).inputs));
  await browser.close();
}
