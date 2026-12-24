import { open, see, model, shot, rclick, clickTitle, under, M, sketchAll, scan, mid, find, extrudePlate, drag } from './my.mjs';
const { browser, p, errors } = await open('');
await sketchAll(p); await extrudePlate(p);
let v = await find(p, /^b\/body\/e@(\d+),(\d+),(0|10)~\1,\2,(0|10)~/, 8); console.log(JSON.stringify(v));
// fillet 1: Fusion habit: select edge, press F
await p.mouse.click(...v[0][1]); await p.waitForTimeout(500); await M(p,'edge sel'); await shot(p,'f8a.png');
console.log(JSON.stringify(await see(p)));
await p.keyboard.press('f'); await p.waitForTimeout(500); await M(p,'F'); 
await p.keyboard.type('5'); await p.waitForTimeout(500); await shot(p,'f8b.png'); console.log(JSON.stringify(await see(p)));
await p.keyboard.press('Enter'); await p.waitForTimeout(2500); await M(p,'fillet1'); await shot(p,'f8c.png');
console.log(JSON.stringify((await see(p)).text));
v = await find(p, /^b\/body\/e@(\d+),(\d+),(0|10)~\1,\2,(0|10)~/, 8); console.log(JSON.stringify(v));
await p.mouse.click(...v[0][1]); await p.waitForTimeout(500); await p.keyboard.type('5'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); await M(p,'fillet2');
await shot(p,'f8d.png');
console.log(errors); await browser.close();
