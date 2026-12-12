import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s9.cad.json'); 
await p.keyboard.press('z'); await p.waitForTimeout(1200); if ((await model(p)).camera.el<0) { await p.keyboard.press('z'); await p.waitForTimeout(1200); }
let rim=null, org=null; for (let x=560;x<800&&!rim;x+=1) { const u = JSON.parse(await under(p,x,400)); if (u[0] && u[0].ref==='b/body/f@0,0,1,25') rim=x; }
console.log('rim x', rim);
await p.mouse.click(rim+3,400); await p.waitForTimeout(500); await M(p,'rim');
await p.keyboard.press('r'); await p.waitForTimeout(1500);
const cm=(await model(p)).camera; const k=1427/cm.dist; const X0=700-cm.target[0]*k, Y0=450+cm.target[1]*k; console.log('origin px',X0,Y0);
await p.mouse.move(X0+5,Y0-5); await p.mouse.move(X0,Y0,{steps:4}); await p.waitForTimeout(400); console.log('hover origin', JSON.stringify((await model(p)).tool));
await p.mouse.click(X0,Y0); await p.waitForTimeout(400);
await p.mouse.move(X0+200,Y0-150,{steps:5}); await p.waitForTimeout(300);
await p.keyboard.type('70'); await p.keyboard.press('Tab'); await p.keyboard.type('45'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await M(p,'lid rect');
await p.keyboard.press('Escape'); await p.waitForTimeout(400); await M(p,'esc');
console.log(await under(p,850,250)); console.log(await under(p,1038,250)); console.log(await under(p,653,250));
await p.mouse.click(850,250); await p.waitForTimeout(500); await M(p,'click inside'); await shot(p,'f43c.png');
await p.keyboard.press('e'); await p.waitForTimeout(600); await M(p,'E'); console.log((await titles(p)).slice(0,8));
await p.keyboard.type('2'); await p.keyboard.press('Enter'); await p.waitForTimeout(3500);
await M(p,'lid');
await iso(p); await shot(p,'f43d.png');
await clickTitle(p,'History'); await p.waitForTimeout(600); await p.getByText('Bodies',{exact:true}).click(); await p.waitForTimeout(600); console.log((await see(p)).text); await shot(p,'f43e.png');
await clickTitle(p,'Close');
console.log(await saveAs(p, D+'s10.cad.json','enc10'));
console.log(o.errors);
await o.browser.close();
