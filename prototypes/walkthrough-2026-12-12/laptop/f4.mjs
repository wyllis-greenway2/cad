import { open, see, model, shot, rclick, clickTitle, under, M, sketchPart } from './my.mjs';
const { browser, p, errors } = await open('');
await sketchPart(p);
// probe px/mm: find right edge of rect along y=cy-50
let last=null; for (let x=700; x<1400; x+=20){ const u=await under(p,x,400); if(u!==last){console.log(x,u.slice(0,120)); last=u;} }
await shot(p,'f4a.png');
console.log(JSON.stringify((await see(p)).text));
await browser.close();
