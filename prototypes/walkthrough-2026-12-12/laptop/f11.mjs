import { open, see, model, shot, rclick, clickTitle, M, drag, find, VEDGE } from './my.mjs';
for (const [dsf,w,h] of [[2,1280,720],[1.25,1024,576]]) {
const { browser, p, errors } = await open('?demo=box', { deviceScaleFactor: dsf, viewport:{width:w,height:h} });
console.log('dsf',dsf, await p.evaluate(()=>{const c=document.querySelector('canvas'); return {dpr:devicePixelRatio, cw:c.width, ch:c.height, css:[c.clientWidth,c.clientHeight]}}));
const top=(await find(p,/f@0,0,1,20$/,30))[0][1]; await p.mouse.click(...top); await p.waitForTimeout(500); await shot(p,`f11-${dsf}-a.png`);
await p.keyboard.type('5'); await p.keyboard.press('Enter'); await p.waitForTimeout(2000); await M(p,'pull 5');
const v=await find(p,VEDGE,8); await p.mouse.click(...v[0][1]); await p.waitForTimeout(400); await p.keyboard.type('3'); await p.keyboard.press('Enter'); await p.waitForTimeout(2000); await M(p,'fillet 3');
await rclick(p, w-40, 300); await p.waitForTimeout(500); await shot(p,`f11-${dsf}-b.png`);
console.log(errors); await browser.close(); }
