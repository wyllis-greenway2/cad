import { open, see, model, shot, flange, brief, titles, drag, under } from './h.mjs';
const { browser, p, errors } = await open('');
await flange(p);
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
await p.mouse.click(200, 700); await p.waitForTimeout(400);
await drag(p, 900, 600, 800, 500, {button:'right'}); await p.waitForTimeout(1200);
console.log('orbit', await brief(p));
await shot(p, 'f14-a.png');
await p.keyboard.press('z'); await p.waitForTimeout(1500);
console.log('z', await brief(p));
await shot(p, 'f14-b.png');
// find disc top face: hover positions
for (const [x,y] of [[700,450],[700,150],[1000,450],[400,450],[700,250]]) console.log(x,y, await under(p,x,y));
console.log('errors', errors);
await browser.close();
