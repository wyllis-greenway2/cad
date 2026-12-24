import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const q = o.p;
await load(q, D+'s3.cad.json');
let Y=null; for (let y=215;y<260;y+=1) { const u = JSON.parse(await under(q,900,y)); if (u[0] && u[0].ref.startsWith('b/body/e@3,43,25')) { Y=y; break; } }
console.log('edge y', Y);
await q.mouse.click(900,Y); await q.waitForTimeout(500); await M(q,'edge'); await q.screenshot({path:'f39a.png'});
await q.keyboard.type('30'); await q.waitForTimeout(400);
await q.keyboard.press('Enter'); await q.waitForTimeout(5000); await M(q,'30'); await q.screenshot({path:'f39b.png'});
await clickTitle(q,'History'); await q.waitForTimeout(600); console.log((await see(q)).text.slice(0,500)); await q.screenshot({path:'f39c.png'});
await clickTitle(q,'Close');
await q.keyboard.press('Control+z'); await q.waitForTimeout(2500); await M(q,'undo');
await q.mouse.click(900,Y); await q.waitForTimeout(500); await q.keyboard.type('5'); await q.keyboard.press('Enter'); await q.waitForTimeout(5000); await M(q,'5'); await q.screenshot({path:'f39d.png'});
console.log(o.errors);
await o.browser.close();
