import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s11.cad.json'); await shot(p,'f46a.png');
let P=null; for (let y=420;y<800&&!P;y+=12) for (let x=500;x<1100;x+=20) { const u = JSON.parse(await under(p,x,y)); if (u[0] && u[0].ref.includes('f@0,0,1,2') && !u[0].ref.endsWith(',25') && !u[0].ref.endsWith(',23')) { P=[x,y,u[0].ref]; break; } }
console.log(P);
await p.mouse.dblclick(P[0],P[1]+6); await p.waitForTimeout(700); await M(p,'dbl lid');
await p.keyboard.press('m'); await p.waitForTimeout(800); await M(p,'M'); await shot(p,'f46b.png'); let s = await see(p); console.log(s.text); console.log(s.titled.slice(0,14).join('\n')); console.log(s.inputs.join('\n'));
await o.browser.close();
