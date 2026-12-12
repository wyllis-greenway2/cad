import { open, see, model, shot, rclick, clickTitle, M, drag, find } from './my.mjs';
const { browser, p, errors } = await open('?demo=box', {viewport:{width:1280,height:720}});
const top=(await find(p,/f@0,0,1,20$/,30))[0][1]; await p.mouse.click(...top); await p.waitForTimeout(500);
console.log(JSON.stringify(await see(p)));
await p.keyboard.press('e'); await p.waitForTimeout(500); await shot(p,'f16a.png'); console.log(JSON.stringify(await see(p)));
await p.keyboard.type('5'); await p.waitForTimeout(800); await shot(p,'f16b.png'); await M(p,'typed 5'); console.log(JSON.stringify(await see(p)));
await p.keyboard.press('Enter'); await p.waitForTimeout(2000); await M(p,'enter'); await shot(p,'f16c.png');
console.log(errors); await browser.close();
